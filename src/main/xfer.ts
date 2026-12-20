// T20 SFTP 双栏：本地 FS 操作 + 远程 SFTP 操作 + 传输队列引擎。
// [sfx] 埋点供 E2E 断言。传输为流式管道，暂停=销毁流保留偏移，
// 恢复=按偏移重建流（上传 append / 下载 r+start）。

import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { app } from 'electron'
import { ptyDebugLog } from './pty'
import { dvHome } from './devenv'
import { isRunnerDataPath } from './runner-policy'

type SFTPWrapper = import('ssh2').SFTPWrapper

function log(m: string): void {
  ptyDebugLog('sfx', m)
}

function watchdog<T>(p: Promise<T>, ms: number, tag: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(tag + ' timeout')), ms)
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      }
    )
  })
}

/* ---------------- local FS ---------------- */

export interface FsEntry {
  name: string
  dir: boolean
  size: number
}

/** Runner 数据目录里有票据、工位令牌和配置：本地文件面板与文件传输都不得触达。
    每个路径按写法与真实路径（符号链接解析后）各判一次 */
function runnerDataHit(...paths: string[]): boolean {
  let realUserData = ''
  try { realUserData = fs.realpathSync(app.getPath('userData')) } catch { /* 按应用数据目录的原路径判 */ }
  for (const p of paths) {
    if (typeof p !== 'string' || !p) continue
    const cands = [p]
    try { cands.push(fs.realpathSync(p)) } catch { /* 目标不存在：只按写法判 */ }
    for (const c of cands) {
      if (isRunnerDataPath(c, app.getPath('userData'))) return true
      if (realUserData && isRunnerDataPath(c, realUserData)) return true
    }
  }
  return false
}

export function localRoots(): Array<{ name: string; path: string }> {
  /* 用户 HOME 排首位：鸿蒙 / 根目录无权限，浏览从用户目录开始 */
  const home = dvHome(app.getPath('userData')).home
  const roots: Array<{ name: string; path: string }> = [{ name: '用户目录', path: home }]
  /* 'cache' 不在 getPath 的参数类型里 */
  for (const r of [
    { name: '数据目录', path: app.getPath('userData') },
    { name: '缓存', path: app.getPath('cache' as Parameters<typeof app.getPath>[0]) },
    { name: '临时', path: os.tmpdir() }
  ]) {
    if (r.path !== home) roots.push(r)
  }
  return roots
}

export function localList(dir: string): FsEntry[] {
  if (runnerDataHit(dir)) throw new Error('path-denied')
  const out = fs
    .readdirSync(dir, { withFileTypes: true })
    .map((d): FsEntry => {
      let size = 0
      try {
        size = d.isDirectory() ? 0 : fs.statSync(path.join(dir, d.name)).size
      } catch {
        /* dangling link */
      }
      return { name: d.name, dir: d.isDirectory(), size }
    })
    .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
  log(`local-list path=${dir} entries=${out.length}`)
  return out
}

export function localMkdir(dir: string, name: string): void {
  if (runnerDataHit(dir, path.join(dir, name))) throw new Error('path-denied')
  fs.mkdirSync(path.join(dir, name))
  log(`local-mkdir dir=${dir} name=${name}`)
}

export function localRename(dir: string, oldName: string, newName: string): void {
  if (runnerDataHit(path.join(dir, oldName), path.join(dir, newName))) throw new Error('path-denied')
  fs.renameSync(path.join(dir, oldName), path.join(dir, newName))
  log(`local-rename dir=${dir} old=${oldName} new=${newName}`)
}

export function localDelete(dir: string, name: string): void {
  if (runnerDataHit(path.join(dir, name))) throw new Error('path-denied')
  fs.rmSync(path.join(dir, name), { recursive: true, force: true })
  log(`local-delete dir=${dir} name=${name}`)
}

/* test support: deterministic 1MB file for the roundtrip case */
export function localTestFile(): string {
  const p = path.join(app.getPath('userData'), 'xfer-test-1mb.bin')
  const chunk = Buffer.alloc(1024, 0x41)
  const fh = fs.openSync(p, 'w')
  for (let i = 0; i < 1024; i++) fs.writeSync(fh, chunk, 0, chunk.length)
  fs.writeSync(fh, Buffer.from('XFER1MBEND'))
  fs.closeSync(fh)
  log(`test-file path=${p} size=${fs.statSync(p).size}`)
  return p
}

/* ---------------- remote SFTP ops ---------------- */

export async function sftpLs(sftp: SFTPWrapper, dir: string): Promise<FsEntry[]> {
  const list = await watchdog(
    new Promise<Array<{ filename: string; attrs: { mode: number; size: number } }>>((resolve, reject) => {
      sftp.readdir(dir, (err, l) => (err ? reject(err) : resolve(l as never)))
    }),
    8000,
    'sftp list'
  )
  const out = list
    .map((e) => ({
      name: e.filename,
      dir: !!((e.attrs?.mode ?? 0) & 0o040000),
      size: e.attrs?.size ?? 0
    }))
    .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
  log(`remote-list path=${dir} entries=${out.length}`)
  return out
}

export async function sftpMkdir(sftp: SFTPWrapper, p: string): Promise<void> {
  await watchdog(
    new Promise<void>((resolve, reject) => {
      sftp.mkdir(p, (err) => (err ? reject(err) : resolve()))
    }),
    8000,
    'sftp mkdir'
  )
  log(`remote-mkdir path=${p}`)
}

export async function sftpRename(sftp: SFTPWrapper, oldP: string, newP: string): Promise<void> {
  await watchdog(
    new Promise<void>((resolve, reject) => {
      sftp.rename(oldP, newP, (err) => (err ? reject(err) : resolve()))
    }),
    8000,
    'sftp rename'
  )
  log(`remote-rename old=${oldP} new=${newP}`)
}

export async function sftpDelete(sftp: SFTPWrapper, p: string): Promise<void> {
  const st = await sftpStat(sftp, p)
  if ((st.mode ?? 0) & 0o040000) {
    const kids = await sftpLs(sftp, p)
    for (const k of kids) await sftpDelete(sftp, p.replace(/\/$/, '') + '/' + k.name)
    await watchdog(
      new Promise<void>((resolve, reject) => {
        sftp.rmdir(p, (err) => (err ? reject(err) : resolve()))
      }),
      8000,
      'sftp rmdir'
    )
  } else {
    await watchdog(
      new Promise<void>((resolve, reject) => {
        sftp.unlink(p, (err) => (err ? reject(err) : resolve()))
      }),
      8000,
      'sftp unlink'
    )
  }
  log(`remote-delete path=${p}`)
}

export async function sftpStat(sftp: SFTPWrapper, p: string): Promise<{ mode: number; size: number }> {
  return watchdog(
    new Promise<{ mode: number; size: number }>((resolve, reject) => {
      sftp.stat(p, (err, st) =>
        err ? reject(err) : resolve({ mode: (st as { mode: number }).mode ?? 0, size: (st as { size: number }).size ?? 0 })
      )
    }),
    8000,
    'sftp stat'
  )
}

/* ---------------- inline edit (SFTP-08) ---------------- */

export async function sftpReadText(sftp: SFTPWrapper, p: string): Promise<{ content: string; size: number }> {
  const st = await sftpStat(sftp, p)
  if (st.size > 1048576) throw new Error('file too large for inline edit (max 1MB)')
  const chunks: Buffer[] = []
  await new Promise<void>((resolve, reject) => {
    const rs = sftp.createReadStream(p)
    rs.on('data', (c: Buffer) => chunks.push(c))
    rs.on('end', () => resolve())
    rs.on('error', reject)
  })
  const buf = Buffer.concat(chunks)
  log(`edit-fetch path=${p} bytes=${buf.length}`)
  return { content: buf.toString('utf8'), size: buf.length }
}

export async function sftpWriteText(sftp: SFTPWrapper, p: string, content: string): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    const ws = sftp.createWriteStream(p, { flags: 'w' })
    ws.on('close', () => resolve())
    ws.on('error', reject)
    ws.end(content)
  })
  const n = Buffer.byteLength(content)
  log(`edit-save path=${p} bytes=${n}`)
  return n
}

export async function sftpChmod(sftp: SFTPWrapper, p: string, mode: number): Promise<number> {
  await watchdog(
    new Promise<void>((resolve, reject) => {
      sftp.setstat(p, { mode }, (err) => (err ? reject(err) : resolve()))
    }),
    8000,
    'sftp chmod'
  )
  const st = await sftpStat(sftp, p)
  log(`chmod path=${p} mode=${(mode & 0o7777).toString(8)} stat=${(st.mode & 0o7777).toString(8)}`)
  return st.mode & 0o7777
}

/* ---------------- transfer engine ---------------- */

export interface XferJob {
  id: number
  kind: 'upload' | 'download'
  state: 'queued' | 'running' | 'paused' | 'done' | 'error' | 'canceled'
  localPath: string
  remotePath: string
  bytes: number
  total: number
  speed: number
  error?: string
}

interface JobInternals {
  job: XferJob
  abort: () => void
  resumeFn?: () => Promise<unknown>
}

const jobs = new Map<number, JobInternals>()
let nextTid = 1
let sink: ((j: XferJob) => void) | null = null
let lastEmit = 0

function emit(force = false): void {
  const now = Date.now()
  if (!force && now - lastEmit < 250) return
  lastEmit = now
  if (sink) jobs.forEach((x) => sink!(x.job))
}

export function xferSetSink(fn: (j: XferJob) => void): void {
  sink = fn
}

export function xferList(): XferJob[] {
  return [...jobs.values()].map((x) => x.job)
}

/* ---------------- global throttle (SFTP-06) ---------------- */

/* token bucket, bytes/sec; 0 = unlimited */
let limitBps = 0

export function xferSetLimit(bps: number): void {
  limitBps = Math.max(0, Math.floor(bps) || 0)
  log(`limit=${limitBps}`)
}

export function xferGetLimit(): number {
  return limitBps
}

/* pauses the readable while the bucket is empty, refills on a timer */
function attachThrottle(rs: NodeJS.ReadableStream): void {
  if (limitBps <= 0) return
  const stream = rs as NodeJS.ReadableStream & { pause?: () => void; resume?: () => void }
  if (typeof stream.pause !== 'function' || typeof stream.resume !== 'function') return
  let tokens = limitBps
  let last = Date.now()
  let timer: NodeJS.Timeout | null = null
  const refill = (): void => {
    const now = Date.now()
    tokens = Math.min(limitBps, tokens + ((now - last) / 1000) * limitBps)
    last = now
  }
  rs.on('data', (c: Buffer) => {
    if (limitBps <= 0) return
    refill()
    if (c.length > tokens) {
      stream.pause!()
      if (!timer) {
        timer = setTimeout(() => {
          timer = null
          refill()
          stream.resume!()
        }, 200)
      }
    } else {
      tokens -= c.length
    }
  })
}

export async function xferStart(
  kind: 'upload' | 'download',
  sftp: SFTPWrapper,
  localPath: string,
  remotePath: string,
  resumeJobId?: number
): Promise<XferJob> {
  const prev = resumeJobId ? jobs.get(resumeJobId) : undefined
  const job: XferJob = {
    id: prev ? prev.job.id : nextTid++,
    kind,
    state: 'queued',
    localPath,
    remotePath,
    bytes: prev ? prev.job.bytes : 0,
    total: 0,
    speed: 0
  }
  if (!prev) jobs.set(job.id, { job, abort: () => {} })
  else jobs.set(job.id, { job, abort: () => {} })
  emit(true)
  log(`start kind=${kind} id=${job.id} local=${localPath} remote=${remotePath} resume=${prev ? job.bytes : 0}`)
  /* 上传会把本地文件内容发到远端：Runner 数据目录里的文件（工位令牌、票据）不能传，也不能被下载覆盖 */
  if (runnerDataHit(localPath)) {
    job.state = 'error'
    job.error = 'path-denied'
    emit(true)
    return job
  }
  try {
    job.total =
      kind === 'upload'
        ? fs.statSync(localPath).size
        : (await sftpStat(sftp, remotePath)).size
  } catch (err) {
    job.state = 'error'
    job.error = String((err as Error).message)
    emit(true)
    return job
  }
  if (job.bytes >= job.total && job.total > 0) {
    job.state = 'done'
    emit(true)
    return job
  }
  const offset = job.bytes
  const t0 = Date.now()
  const b0 = job.bytes
  let rs: NodeJS.ReadableStream
  let ws: NodeJS.WritableStream
  if (kind === 'upload') {
    rs = fs.createReadStream(localPath, { start: offset })
    ws = sftp.createWriteStream(remotePath, { flags: offset > 0 ? 'a' : 'w' })
  } else {
    rs = sftp.createReadStream(remotePath, { start: offset })
    ws = fs.createWriteStream(localPath, { flags: offset > 0 ? 'r+' : 'w', start: offset })
  }
  const entry = jobs.get(job.id)!
  entry.abort = () => {
    try {
      ;(rs as { destroy?: () => void }).destroy?.()
    } catch {
      /* noop */
    }
    try {
      ;(ws as { destroy?: () => void }).destroy?.()
    } catch {
      /* noop */
    }
  }
  entry.resumeFn = () => xferStart(kind, sftp, localPath, remotePath, job.id)
  attachThrottle(rs)
  ;(rs as NodeJS.ReadableStream).on('data', (c: Buffer) => {
    job.bytes += c.length
    const dt = (Date.now() - t0) / 1000
    if (dt > 0) job.speed = (job.bytes - b0) / dt
    job.state = 'running'
    emit()
  })
  ;(ws as NodeJS.WritableStream).on('close', () => {
    if (job.state === 'paused' || job.state === 'canceled') return
    /* F2 fix: verify the remote file actually has data — the ssh2 write
       stream can close with 0 bytes flushed (libuv freeze family, seen on
       real-server drag-drop uploads). Check and retry once. */
    if (kind === 'upload' && job.bytes > 0) {
      const checkRemote = async (): Promise<void> => {
        try {
          const st = await sftpStat(sftp, remotePath)
          if (st.size === 0) {
            log(`retry-0byte id=${job.id} remote=0 local=${job.bytes}`)
            job.state = 'queued'
            job.bytes = 0
            emit(true)
            void xferStart('upload', sftp, localPath, remotePath)
            return
          }
        } catch {
          /* stat may fail on some servers — trust the pipe close */
        }
        job.state = 'done'
        job.speed = 0
        emit(true)
        log(`done id=${job.id} bytes=${job.bytes}/${job.total}`)
      }
      void checkRemote()
    } else {
      job.state = 'done'
      job.speed = 0
      emit(true)
      log(`done id=${job.id} bytes=${job.bytes}/${job.total}`)
    }
  })
  const onErr = (e: Error): void => {
    if (job.state === 'paused' || job.state === 'canceled') return
    job.state = 'error'
    job.error = String(e.message)
    emit(true)
    log(`error id=${job.id} ${e.message}`)
  }
  ;(rs as NodeJS.ReadableStream).on('error', onErr)
  ;(ws as NodeJS.WritableStream).on('error', onErr)
  job.state = 'running'
  ;(rs as NodeJS.ReadableStream).pipe(ws as NodeJS.WritableStream)
  emit(true)
  return job
}

export function xferPause(id: number): void {
  const e = jobs.get(id)
  if (!e || (e.job.state !== 'running' && e.job.state !== 'queued')) return
  e.job.state = 'paused'
  e.abort()
  emit(true)
  log(`pause id=${id} bytes=${e.job.bytes}`)
}

export function xferResume(id: number): void {
  const e = jobs.get(id)
  if (!e || e.job.state !== 'paused') return
  void e.resumeFn?.()
}

export function xferCancel(id: number): void {
  const e = jobs.get(id)
  if (!e) return
  e.job.state = 'canceled'
  e.abort()
  emit(true)
  log(`cancel id=${id} bytes=${e.job.bytes}`)
}
