/* M10 开发环境与包管理 — 共享基建
 *
 * 三件事，四个模块（Conan / Python / Harmonybrew / 环境变量）共用：
 *  1) 流式命令执行 devenv:exec —— 行级事件推送（stdout/stderr 分流），可取消，带退出码与耗时
 *  2) 受控文件访问 devenv:fs-* —— 仅限用户 HOME 与 userData 两个根内的读写，写前滚动备份
 *  3) 环境检测 devenv:detect —— zsh / brew / python / conan 存在性（brew 以 --version 实跑判定）
 *
 * 环境变量编辑器直接读写真实用户 HOME 的 shell 配置（/storage/Users/currentUser/.zshrc 等）；
 * 沙箱不可直读时返回 readable=false，由渲染层降级引导（W95 的 D4 情形三）。
 */
import { BrowserWindow, ipcMain } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import * as zlib from 'zlib'
import { ptyDebugLog } from './pty'
import { SEED_AT, SEED_RAW } from './discovery-seed'
import { createHash } from 'crypto'
import { isRunnerDataPath } from './runner-policy'

let getWin: () => BrowserWindow | null = () => null

export interface DvExecOptions {
  cwd?: string
  timeoutMs?: number
  env?: Record<string, string>
}

interface DvJob {
  proc: ChildProcess
  started: number
  killed: boolean
  outRem: string
  errRem: string
  timeout?: ReturnType<typeof setTimeout>
  collector?: { line: (kind: DvLineEvent['kind'], line: string) => void; done: (code: number | null, ms: number, killed: boolean) => void }
}

const jobs = new Map<number, DvJob>()
let jobSeq = 700000

export interface DvLineEvent {
  id: number
  kind: 'cmd' | 'out' | 'err' | 'info'
  line: string
}
export interface DvExitEvent {
  id: number
  code: number | null
  ms: number
  killed: boolean
}

function dvSend(event: string, payload: unknown): void {
  const w = getWin()
  if (w && !w.isDestroyed()) w.webContents.send(event, payload)
}

/** 执行壳：OHOS 用 /system/bin/sh；开发机 win32 用 cmd；其余 /bin/sh */
function dvShell(cmd: string): { file: string; args: string[] } {
  if (process.platform === 'win32') return { file: process.env.ComSpec || 'cmd.exe', args: ['/c', cmd] }
  if ((process.platform as string) === 'openharmony' || (process.platform as string) === 'ohos')   /* 'openharmony' 不在 Node 的 Platform 类型里 */
    return { file: '/system/bin/sh', args: ['-c', cmd] }
  return { file: '/bin/sh', args: ['-c', cmd] }
}

/** 真实用户 HOME（OHOS=/storage/Users/currentUser），不可读时回落沙箱并标记 */
export interface DvHomeInfo {
  home: string
  readable: boolean
  sandboxed: boolean
}
let homeCache: DvHomeInfo | null = null

export function dvHome(userData: string): DvHomeInfo {
  if (homeCache) return homeCache
  const cand = process.platform === 'win32'
    ? (process.env.USERPROFILE || userData)
    : (process.env.HOME && process.env.HOME !== '/' ? process.env.HOME : '/storage/Users/currentUser')
  let info: DvHomeInfo = { home: cand, readable: false, sandboxed: true }
  try {
    // OHOS 应用沙箱里 HOME 常指沙箱内路径；真实用户目录以 /storage/Users/currentUser 为准
    const realHome = process.platform === 'win32' ? null : '/storage/Users/currentUser'
    const target = realHome && fs.existsSync(realHome) ? realHome : cand
    fs.accessSync(target, fs.constants.R_OK)
    info = { home: target, readable: true, sandboxed: target === cand ? false : true }
  } catch {
    try { fs.accessSync(cand, fs.constants.R_OK); info = { home: cand, readable: true, sandboxed: false } } catch { /* keep */ }
  }
  homeCache = info
  return info
}

function isOhos(): boolean {
  return (process.platform as string) === 'openharmony' || (process.platform as string) === 'ohos'   /* 'openharmony' 不在 Node 的 Platform 类型里 */
}

/** 路径准入：HOME 或 userData 根内（realpath 防符号链接逃逸，不存在时用 resolve 规范化） */
function dvAllowed(p: string, userData: string): string | null {
  if (!p || typeof p !== 'string') return null
  const norm = path.resolve(p.trim())
  if (norm.includes('\0')) return null
  let real = norm
  try { real = fs.realpathSync(norm) } catch { /* 目标可能尚不存在 */ }
  /* Runner 数据目录里有票据和工位令牌：页面一侧的文件通道不得读写。按原路径和真实路径各判一次，
     指向目录里面的符号链接也算 */
  if (isRunnerDataPath(norm, userData)) return null
  try { if (isRunnerDataPath(real, fs.realpathSync(userData))) return null } catch { /* userData 解析不了时只按原路径判 */ }
  const roots: string[] = []
  for (const r of [dvHome(userData).home, userData]) {
    try { roots.push(fs.realpathSync(r)) } catch { roots.push(path.resolve(r)) }
  }
  for (const root of roots) {
    if (real === root || real.startsWith(root + path.sep) || norm === root || norm.startsWith(root + path.sep)) return real
  }
  return null
}

/* ---------------- 1) 流式命令执行 ---------------- */

function emitLine(id: number, kind: DvLineEvent['kind'], line: string): void {
  const job = jobs.get(id)
  if (job?.collector) job.collector.line(kind, line)
  dvSend('devenv:data', { id, kind, line } satisfies DvLineEvent)
}

/** 行拆分：返回完整行数组，余量留在 rem */
function splitLines(rem: string, chunk: string): { lines: string[]; rem: string } {
  const data = rem + chunk
  const parts = data.split(/\r?\n/)
  const rest = parts.pop() ?? ''
  return { lines: parts, rem: rest }
}

export function dvExec(command: string, opts: DvExecOptions, userData: string): { ok: boolean; id?: number; err?: string } {
  if (!command || typeof command !== 'string' || command.length > 65536) return { ok: false, err: 'bad-command' }
  const sh = dvShell(command)
  return dvSpawnJob(sh.file, sh.args, opts, userData, command)
}

/** 工具直跑（argv 形态，引号/管道/转义等 shell 解析面归零）。
 * OHOS：经 /usr/bin/zsh -ic 中转——交互 shell 自动加载 ~/.zshrc（我们写入的
 * PATH/环境变量生效，pip3/brew/npm 等才可解析）；exec "$0" "$@" 形态参数
 * 原样透传零注入。无 zsh（开发机）时 argv 直跑。 */
export function dvRun(file: string, args: string[], opts: DvExecOptions, userData: string): { ok: boolean; id?: number; err?: string } {
  if (!file || typeof file !== 'string') return { ok: false, err: 'bad-file' }
  const zsh = '/usr/bin/zsh'
  if (((process.platform as string) === 'openharmony' || (process.platform as string) === 'ohos') && fsExists(zsh)) {   /* 'openharmony' 不在 Node 的 Platform 类型里 */
    return dvSpawnJob(zsh, ['-ic', 'exec "$0" "$@"', file, ...args.map(String)], opts, userData, `zsh→ ${file} ${args.join(' ')}`)
  }
  return dvSpawnJob(file, args.map(String), opts, userData, `${file} ${args.join(' ')}`)
}

function dvSpawnJob(file: string, args: string[], opts: DvExecOptions, userData: string, displayCmd: string): { ok: boolean; id?: number; err?: string } {
  const id = ++jobSeq
  let proc: ChildProcess
  try {
    const env: Record<string, string> = { ...process.env, ...(opts.env || {}) } as Record<string, string>
    if (isOhos() && !env.HOME?.startsWith('/storage/Users')) {
      // 让子命令看见真实用户目录（brew/pip 都活在那里）
      env.HOME = dvHome(userData).home
    }
    if (isOhos()) {
      // 用户目录工具链 PATH 前置兜底：brew 安装器非交互模式不写 rc，zsh 桥解析不到
      // （brew doctor/outdated/install 等面板命令全走本函数，注入后不再依赖 rc 文件）。
      // 动态收编 ~/usr/local/*/current/bin（node/npm、python 等全部运行时），
      // 解 tarball 符号链接缺失/版本切换导致的目录漂移
      const h = dvHome(userData).home
      const extraDirs: string[] = [path.join(h, '.harmonybrew', 'bin'), path.join(h, 'usr', 'local', 'bin')]
      const extraLibs: string[] = []
      try {
        for (const fam of fs.readdirSync(path.join(h, 'usr', 'local'))) {
          const cb = path.join(h, 'usr', 'local', fam, 'current', 'bin')
          if (fsExists(cb)) extraDirs.push(cb)
          /* 运行时 lib 目录（libpython 等）：C 扩展 wheel（numpy 等）DT_NEEDED libpythonX.so，
             无 LD_LIBRARY_PATH 时 dlopen 必败——与 PATH 同源动态收编 */
          const cl = path.join(h, 'usr', 'local', fam, 'current', 'lib')
          if (fsExists(cl)) extraLibs.push(cl)
        }
        /* commandline-tools 深层工具链（llvm/clang、hvigor、ohpm）：conan --build=missing
           等任务需编译器；布局 current/sdk/<ver>/openharmony/native/llvm/bin 动态探测 */
        try {
          const sdk = path.join(h, 'usr', 'local', 'commandline-tools', 'current', 'sdk')
          for (const sv of fs.readdirSync(sdk)) {
            const llvm = path.join(sdk, sv, 'openharmony', 'native', 'llvm', 'bin')
            if (fsExists(llvm)) extraDirs.push(llvm)
          }
        } catch { /* 未装忽略 */ }
      } catch { /* 目录不存在忽略 */ }
      env.PATH = [...Array.from(new Set(extraDirs)), env.PATH || ''].join(':')
      /* 制品仓/hnp curl 的 CA 修复（linux-gnu 编译无 CA 路径）：bundle 由 dvDetect 维护 */
      if (!env.CURL_CA_BUNDLE && caBundleOk && fsExists(caBundleOk)) env.CURL_CA_BUNDLE = caBundleOk
      if (extraLibs.length) env.LD_LIBRARY_PATH = [...extraLibs, env.LD_LIBRARY_PATH || ''].filter(Boolean).join(':')
      // brew 7 信任库属主检查：用户存储目录属主为 file_manager（应用仅组写），
      // brew 拒写并报 "insecure trust store"（操作已成功但退出码非 0）——
      // 重定向到应用沙箱内自属目录；对非 brew 命令无副作用
      const brewCfg = path.join(userData, 'brew-config')
      try { fs.mkdirSync(brewCfg, { recursive: true }) } catch { /* 尽力 */ }
      if (!env.HOMEBREW_USER_CONFIG_HOME) env.HOMEBREW_USER_CONFIG_HOME = brewCfg
    }
    proc = spawn(file, args, { cwd: opts.cwd || dvHome(userData).home, env, stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (e) {
    return { ok: false, err: String(e) }
  }
  const job: DvJob = { proc, started: Date.now(), killed: false, outRem: '', errRem: '' }
  jobs.set(id, job)
  emitLine(id, 'cmd', displayCmd)
  const onChunk = (stream: NodeJS.ReadableStream, key: 'outRem' | 'errRem', kind: 'out' | 'err') => {
    stream.setEncoding('utf8')
    stream.on('data', (d: string) => {
      const split = splitLines(job[key], d)
      job[key] = split.rem
      for (const ln of split.lines) emitLine(id, kind, ln)
    })
  }
  onChunk(proc.stdout!, 'outRem', 'out')
  onChunk(proc.stderr!, 'errRem', 'err')
  proc.on('error', (e) => {
    emitLine(id, 'err', String(e))
    finishJob(id, null)
  })
  proc.on('close', (code) => finishJob(id, code))
  if (opts.timeoutMs && opts.timeoutMs > 0) {
    job.timeout = setTimeout(() => dvKill(id, 'timeout'), Math.min(opts.timeoutMs, 15 * 60 * 1000))
  }
  ptyDebugLog('devenv', `exec id=${id} cmd=${displayCmd.slice(0, 120)}`)
  return { ok: true, id }
}

function finishJob(id: number, code: number | null): void {
  const job = jobs.get(id)
  if (!job) return
  if (job.timeout) clearTimeout(job.timeout)
  // 余量行（无换行结尾的尾行）也要送达
  if (job.outRem) { emitLine(id, 'out', job.outRem); job.outRem = '' }
  if (job.errRem) { emitLine(id, 'err', job.errRem); job.errRem = '' }
  const ev: DvExitEvent = { id, code, ms: Date.now() - job.started, killed: job.killed }
  jobs.delete(id)
  dvSend('devenv:exit', ev)
  if (job.collector) job.collector.done(code, ev.ms, ev.killed)
  ptyDebugLog('devenv', `exit id=${id} code=${code} ms=${ev.ms}`)
}

/** 直连收集执行（不经事件通道）：探针/自动化用 */
export function dvExecCollect(cmd: string, timeoutMs: number, userData: string): Promise<{ code: number | null; ms: number; out: string; err: string; killed: boolean }> {
  return new Promise((resolve) => {
    let out = '', err = ''
    const r = dvExec(cmd, {
      timeoutMs,
      env: undefined,
    }, userData)
    if (!r.ok || r.id == null) { resolve({ code: -1, ms: 0, out: '', err: 'spawn-failed: ' + r.err, killed: false }); return }
    const job = jobs.get(r.id)
    if (!job) { resolve({ code: -1, ms: 0, out: '', err: 'job-lost', killed: false }); return }
    job.collector = {
      line: (kind: DvLineEvent['kind'], line: string) => { if (kind === 'err') err += line + '\n'; else if (kind !== 'cmd') out += line + '\n' },
      done: (code: number | null, ms: number, killed: boolean) => resolve({ code, ms, out, err, killed }),
    }
  })
}

export function dvKill(id: number, reason = 'user'): boolean {
  const job = jobs.get(id)
  if (!job) return false
  job.killed = true
  try { job.proc.kill('SIGTERM') } catch { /* already gone */ }
  setTimeout(() => { try { job.proc.kill('SIGKILL') } catch { /* already gone */ } }, 2000)
  ptyDebugLog('devenv', `kill id=${id} reason=${reason}`)
  return true
}

/* ---------------- 2) 受控文件访问（备份轮转） ---------------- */

export interface DvFsResult {
  ok: boolean
  exists?: boolean
  content?: string
  size?: number
  mtime?: number
  err?: string
}

export function dvFsRead(p: string, userData: string): DvFsResult {
  const real = dvAllowed(p, userData)
  if (!real) return { ok: false, err: 'path-denied' }
  try {
    const st = fs.statSync(real)
    if (!st.isFile()) return { ok: true, exists: true, size: st.size, mtime: st.mtimeMs, err: 'not-file' }
    const content = fs.readFileSync(real, 'utf8')
    return { ok: true, exists: true, content, size: st.size, mtime: st.mtimeMs }
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return { ok: true, exists: false }
    return { ok: false, err: code || String(e) }
  }
}

/** 滚动备份：file → file.bak（最近）→ .bak.1 → .bak.2（最旧），共 keep 份；keep=0 关闭 */
function rotateBackup(real: string, keep: number): void {
  if (keep <= 0 || !fs.existsSync(real)) return
  const b2 = `${real}.bak.2`, b1 = `${real}.bak.1`, b0 = `${real}.bak`
  try {
    if (fs.existsSync(b2)) fs.unlinkSync(b2)
    if (fs.existsSync(b1)) fs.renameSync(b1, b2)
    if (fs.existsSync(b0)) fs.renameSync(b0, b1)
    fs.copyFileSync(real, b0)
  } catch (e) {
    ptyDebugLog('devenv', `backup-rotate failed: ${String(e)}`)
  }
}

export function dvFsWrite(p: string, content: string, backupKeep: number, userData: string): DvFsResult {
  const real = dvAllowed(p, userData)
  if (!real) return { ok: false, err: 'path-denied' }
  if (typeof content !== 'string' || content.length > 4 * 1024 * 1024) return { ok: false, err: 'bad-content' }
  try {
    fs.mkdirSync(path.dirname(real), { recursive: true })
    rotateBackup(real, backupKeep)
    const tmp = `${real}.dvtmp`
    fs.writeFileSync(tmp, content, 'utf8')
    fs.renameSync(tmp, real)
    const st = fs.statSync(real)
    ptyDebugLog('devenv', `fs-write ${real} bytes=${content.length} backup=${backupKeep}`)
    return { ok: true, exists: true, size: st.size, mtime: st.mtimeMs }
  } catch (e) {
    return { ok: false, err: (e as NodeJS.ErrnoException).code || String(e) }
  }
}

export function dvFsStat(p: string, userData: string): DvFsResult {
  const real = dvAllowed(p, userData)
  if (!real) return { ok: false, err: 'path-denied' }
  try {
    const st = fs.statSync(real)
    return { ok: true, exists: true, size: st.size, mtime: st.mtimeMs }
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return { ok: true, exists: false }
    return { ok: false, err: code || String(e) }
  }
}

export function dvFsDelete(p: string, userData: string): DvFsResult {
  const real = dvAllowed(p, userData)
  if (!real) return { ok: false, err: 'path-denied' }
  try {
    const st = fs.statSync(real)
    if (!st.isFile()) return { ok: false, err: 'not-file' }
    fs.unlinkSync(real)
    return { ok: true, exists: false }
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return { ok: true, exists: false }
    return { ok: false, err: code || String(e) }
  }
}

/* ---------------- 3) 环境检测 ---------------- */

export interface DvDetect {
  home: string
  homeReadable: boolean
  sandboxed: boolean
  zsh: boolean
  brewPath: string | null
  brewVersion: string | null
  python: string | null
  conan: string | null
  curl: boolean
  git: boolean
  tar: boolean
}

/** CA bundle 自愈：制品仓/hnp 的 curl 均为 linux-gnu 编译（CA 路径编译期不存在），
 * 对 https 站点恒 V=20（atomgit 证书案）；系统 CA 在 /system/etc/security/certificates
 * （OpenSSL 哈希目录）。合并为单 bundle + dvSpawn 注入 CURL_CA_BUNDLE 全局修复。 */
let caBundleOk = ''
function ensureCaBundle(): void {
  if (caBundleOk) return
  try {
    const src = '/system/etc/security/certificates'
    const dst = '/storage/Users/currentUser/.ohpcd-ca-bundle.pem'
    let need = true
    try {
      const cur = fs.statSync(dst)
      const cnt = fs.readdirSync(src).filter((f) => f.endsWith('.0')).length
      /* 粗略新鲜度：源证书数变化或目标缺失则重建 */
      if (cur.size > 10000) need = false
    } catch { /* 不存在则建 */ }
    if (need) {
      let out = ''
      for (const f of fs.readdirSync(src).sort()) {
        if (!f.endsWith('.0')) continue
        try { out += fs.readFileSync(path.join(src, f), 'utf8') + '\n' } catch { /* 单证跳过 */ }
      }
      fs.writeFileSync(dst, out)
    }
    caBundleOk = dst
  } catch { /* 尽力 */ }
}

/** conan2 环境自愈（幂等）：鸿蒙不在内置 settings（os=HarmonyOS 报 Invalid）+
 *  默认 profile 缺失 + ohpcd remote 未加——三件套缺一 conan install 即失败（2048.c 实测） */
function ensureConanEnv(home: string): void {
  try {
    const c2 = path.join(home, '.conan2')
    const conanBin = path.join(home, 'usr', 'local', 'bin', 'conan')
    fs.mkdirSync(path.join(c2, 'profiles'), { recursive: true })
    const su = path.join(c2, 'settings_user.yml')
    if (!fsExists(su)) fs.writeFileSync(su, 'os:\n  HarmonyOS: null\n')
    const def = path.join(c2, 'profiles', 'default')
    if (!fsExists(def)) fs.writeFileSync(def, '[settings]\nos=HarmonyOS\narch=armv8\ncompiler=clang\ncompiler.version=12\nbuild_type=Release\n')
    try {
      const cp = require('child_process') as typeof import('child_process')
      const ls = cp.spawnSync(conanBin, ['remote', 'list'], { timeout: 10000, encoding: 'utf8', cwd: home })
      if (!((ls.stdout || '') + (ls.stderr || '')).includes('ohpcd')) {
        /* remote URL 来自发现文档（live/种子，服务端产物）——不再手写 cnb.cool 地址 */
        const remote = conanRemoteUrlSync()
        if (remote) cp.spawnSync(conanBin, ['remote', 'add', 'ohpcd', remote], { timeout: 20000, encoding: 'utf8', cwd: home })
      }
    } catch { /* remote 尽力 */ }
  } catch { /* 尽力 */ }
}

export async function dvDetect(userData: string): Promise<DvDetect> {
  const info = dvHome(userData)
  const det: DvDetect = {
    home: info.home, homeReadable: info.readable, sandboxed: info.sandboxed,
    zsh: false, brewPath: null, brewVersion: null, python: null, conan: null,
    curl: false, git: false, tar: false,
  }
  det.zsh = fs.existsSync('/usr/bin/zsh')
  /* 原生化探测（纯 fs + 直 spawn，零 shell）：nav 点与页头徽章的数据源 */
  const findBin = (c: string): string | null => {
    const cands = [
      path.join(info.home, '.harmonybrew', 'bin', c),
      path.join(info.home, 'usr', 'local', 'bin', c),
      path.join('/usr', 'bin', c),
    ]
    for (const p of cands) { try { fs.accessSync(p, fs.constants.X_OK); return p } catch { /* 下一处 */ } }
    return null
  }
  /* git/curl/tar：系统路径或用户目录二选一命中（原生安装器落 ~/usr/local/bin——
     此前只查系统路径，git 装完仍报缺，brew 前置判断失真） */
  det.curl = fs.existsSync('/system/bin/curl') || !!findBin('curl')
  det.git = fs.existsSync('/system/bin/git') || !!findBin('git')
  det.tar = fs.existsSync('/system/bin/tar') || !!findBin('tar')
  det.brewPath = findBin('brew')
  det.python = findBin('python3')
  if (det.python) {
    /* pip console-scripts 自愈链接：pip 装 conan 等工具落在 python 版本 bin 目录，
       而 PATH 只收 usr/local/bin——命令不可达。realpath 解析真实 bin（别名链接在
       usr/local/bin 自身），幂等只补缺失（node shim 同模式） */
    try {
      const pyBin = path.dirname(fs.realpathSync(det.python))
      const ulBin = path.join(info.home, 'usr', 'local', 'bin')
      if (pyBin !== ulBin && fsExists(pyBin)) {
        fs.mkdirSync(ulBin, { recursive: true })
        for (const f of fs.readdirSync(pyBin)) {
          const src = path.join(pyBin, f)
          try {
            if (!fs.lstatSync(src).isFile()) continue
            const link = path.join(ulBin, f)
            if (!fsExists(link)) fs.symlinkSync(src, link)
          } catch { /* 单文件跳过 */ }
        }
      }
    } catch { /* 忽略 */ }
  }
  det.conan = findBin('conan')
  if (det.conan) ensureConanEnv(info.home)
  ensureCaBundle()
  if (det.brewPath) {
    /* brew 安装器非交互模式不写 rc——检测到已装即幂等补 PATH 行
       （用户自己的 zsh 终端 + zsh 桥都靠它解析 brew） */
    ensureBrewPathLine(info.home)
    try {
      /* cwd 必须落在用户目录：brew 启动检查 cwd 可读性，应用进程默认 cwd 会报
         "The current working directory must be readable" */
      const r = require('child_process').spawnSync(det.brewPath, ['--version'], { timeout: 8000, encoding: 'utf8', cwd: info.home })
      const v = ((r.stdout || '') + (r.stderr || '')).split('\n')[0].trim()
      if (v) det.brewVersion = v
    } catch { /* 版本探测失败保持 null */ }
  }
  if (!det.python) {
    const alt = path.join(info.home, '.ohpcd', 'python', 'bin', 'python3')
    if (fsExists(alt)) det.python = alt
  }
  /* node 运行时自愈：tarball 的 bin/npm|npx 是符号链接，解压链会丢——
     npm 实体在 lib/node_modules；补 shim（绝对路径写死——toybox sh 经 PATH
     调用时 $0 只是命令名，$(dirname $0) 相对路径不可用）。每次 detect 幂等覆写 */
  const nodePfx = path.join(info.home, 'usr', 'local', 'node', 'current')
  const nodeBin = path.join(nodePfx, 'bin')
  if (fsExists(path.join(nodeBin, 'node')) && fsExists(path.join(nodePfx, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'))) {
    const shim = (cli: string): string => `#!/system/bin/sh\nexec "${path.join(nodeBin, 'node')}" "${path.join(nodePfx, 'lib', 'node_modules', 'npm', 'bin', cli)}" "$@"\n`
    try {
      fs.writeFileSync(path.join(nodeBin, 'npm'), shim('npm-cli.js'), { mode: 0o755 })
      fs.writeFileSync(path.join(nodeBin, 'npx'), shim('npx-cli.js'), { mode: 0o755 })
    } catch { /* 只读态尽力 */ }
  }
  /* pip 全局命令（conan 等）落在 python prefix 的 bin——按 det.python 解析
     （可能是 ~/usr/local/bin/python3 软链 → realpath 还原真实 prefix bin 再找） */
  if (det.python && !det.conan) {
    const cands = [path.dirname(det.python)]
    try { cands.push(path.dirname(fs.realpathSync(det.python))) } catch { /* 链接失效忽略 */ }
    for (const d of cands) {
      const cand = path.join(d, 'conan')
      if (fsExists(cand)) { det.conan = cand; break }
    }
  }
  return det
}

/** 内部：跑一条命令收全部输出（有超时），供 detect 用 */
function dvCollect(cmd: string, timeoutMs: number, cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const sh = dvShell(cmd)
    let out = ''
    try {
      const proc = spawn(sh.file, sh.args, { cwd, env: { ...process.env, HOME: cwd } as Record<string, string>, stdio: ['ignore', 'pipe', 'pipe'] })
      const timer = setTimeout(() => { try { proc.kill('SIGKILL') } catch { /* gone */ }; reject(new Error('timeout')) }, timeoutMs)
      proc.stdout!.setEncoding('utf8')
      proc.stderr!.setEncoding('utf8')
      proc.stdout!.on('data', (d: string) => { out += d })
      proc.stderr!.on('data', (d: string) => { out += d })
      proc.on('error', (e) => { clearTimeout(timer); reject(e) })
      proc.on('close', () => { clearTimeout(timer); resolve(out) })
    } catch (e) { reject(e) }
  })
}

/* ---------------- 5) 生态端点发现（Discovery Protocol v2，dev/DISCOVERY-PROTOCOL-SPEC.md） ---------------- */

/** v2 文档（仅本客户端认识的字段子集；未知字段/kind/条目一律忽略——协议 §4/§5.3） */
export interface DvDiscRepo {
  id: string
  kind: string
  role?: string /* v2 源角色：adapted=平台适配 / general=官方 / mirror=镜像（源管理 UI 分组） */
  scope?: string /* npm 适配包 scope（如 @ohos-ports——公共包与适配包同源时的区分依据） */
  languages: string[]
  recommended?: boolean
  url?: string /* kind 专属 URL 归一：pip=index / npm=registry / conan=remote / brew=site */
  catalog?: string /* brew 专属：formula 目录清单端点（接入指导 §7） */
  searchApi?: string
  installScript?: string
  trustedHost?: string
}
export interface DvDiscDoc {
  artifactRepo?: { base?: string; manifest: string; manifestSchema: number; bootstrap?: string } /* 2026-11-13 base 下线：manifest/bootstrap 为绝对地址，base 仅旧文档兼容 */
  repositories: DvDiscRepo[]
  runtimes: Record<string, { bootstrap: string; packageRepos: string[] }>
  catalogs?: Record<string, string> /* 生态清单相对路径（拼 artifactRepo.base——软件中心列表页数据面，CDN 直连） */
  catalogFingerprints?: Record<string, { sha256?: string; blobSha?: string }> /* 清单指纹：键=文件名（2026-11-06 迁移期键带 .gz 后缀，兼容两种）；sha256=解压后内容（manifest 判定实证）；blob_sha=git 内容寻址哈希→raw.atomgit.com 直链（快 100 倍）+天然缓存键 */
  platformApis?: { base: string; paths: Record<string, string> } /* 平台数据 API：base（https 绝对）+ 相对路径表 */
  updatedAt?: string /* 服务端 updated_at——cache/seed 态 UI 露「数据可能过期」的依据 */
  updateCheck?: { url: string }
}
export interface DvDiscoveryResult {
  src: 'live' | 'cache' | 'seed' | 'offline'
  doc: DvDiscDoc
}

const DISCOVERY_URL = 'https://ohpcd.atomgit.com/api/discovery'
/** host 后缀白名单 = 协议 §4.2 客户端强制（防劫持最后防线）。
 *  平台自有域 + 语言包公共源域（服务端 v2 repositories 本就发布 pypi.org/npmmirror 等公网源，
 *  白名单只防发现端点被劫持指向任意源，不排除平台自己配置的公共仓）。
 *  客户端永久硬编码仅此两样（端点 URL + 白名单）——平台新增域名需发版同步（接入指导 §治理） */
const DISCOVERY_HOST_ALLOW = /(^|\.)(volces\.com|cnb\.cool|atomgit\.com|npmmirror\.com|npmjs\.org|pypi\.org|tsinghua\.edu\.cn|aliyun\.com|huaweicloud\.com|tencent\.com)$/i

function discUrlOk(u: unknown): u is string {
  if (typeof u !== 'string' || !/^https:\/\//i.test(u)) return false
  try { return DISCOVERY_HOST_ALLOW.test(new URL(u).hostname) } catch { return false }
}

/** 递归收集对象内全部非法 URL 的字段路径（空数组=合法） */
function discBadUrls(v: unknown, prefix: string): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => discBadUrls(x, `${prefix}[${i}]`))
  if (v && typeof v === 'object') {
    return Object.entries(v).flatMap(([k, x]) => discBadUrls(x, `${prefix}.${k}`))
  }
  if (typeof v === 'string' && /^https?:\/\//i.test(v)) return discUrlOk(v) ? [] : [prefix]
  return []
}

/** 解析+校验 v2 文档：非法 URL 的条目整体剥除（repositories 按条目，其余按顶层 key） */
function discParse(raw: unknown): DvDiscDoc | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  if (typeof d.protocol_version !== 'number' || d.protocol_version < 2) return null
  const out: DvDiscDoc = { repositories: [], runtimes: {} }
  const ar = d.artifact_repo as Record<string, unknown> | undefined
  if (ar) {
    const manifest = typeof ar.manifest === 'string' ? ar.manifest : ''
    const base = typeof ar.base === 'string' && discUrlOk(ar.base)
      ? (ar.base as string).replace(/\/+$/, '') : ''
    /* 2026-11-13 裁决：base+path 拼接下线——manifest 字段为绝对地址（唯一形态）；
     * 旧文档相对 manifest 仅在带 base 时兼容 */
    if ((manifest && /^https:\/\//i.test(manifest) && discUrlOk(manifest)) || base) {
      out.artifactRepo = {
        base: base || undefined,
        manifest: manifest || 'manifest.json',
        manifestSchema: typeof ar.manifest_schema === 'number' ? ar.manifest_schema : 1,
        bootstrap: typeof ar.bootstrap === 'string' ? ar.bootstrap : undefined,
      }
    }
  }
  if (Array.isArray(d.repositories)) {
    for (const it of d.repositories) {
      if (!it || typeof it !== 'object') continue
      const r = it as Record<string, unknown>
      if (typeof r.id !== 'string' || typeof r.kind !== 'string') continue
      if (discBadUrls(it, `repositories.${r.id}`).length) continue /* 条目内任一 URL 非法 → 整条剥除 */
      const kindUrl: Record<string, string | undefined> = { pip: 'index', npm: 'registry', conan: 'remote', brew: 'site' }
      out.repositories.push({
        id: r.id,
        kind: r.kind,
        role: typeof r.role === 'string' ? r.role : undefined,
        scope: typeof r.scope === 'string' ? r.scope : undefined,
        languages: Array.isArray(r.languages) ? r.languages.map(String) : [],
        recommended: r.recommended === true,
        url: typeof r[kindUrl[r.kind] ?? ''] === 'string' ? (r[kindUrl[r.kind] ?? ''] as string) : undefined,
        catalog: typeof r.catalog === 'string' ? r.catalog : undefined,
        searchApi: typeof r.search_api === 'string' ? r.search_api : undefined,
        installScript: typeof r.install_script === 'string' ? r.install_script : undefined,
        trustedHost: typeof r.trusted_host === 'string' ? r.trusted_host : undefined,
      })
    }
  }
  if (d.catalogs && typeof d.catalogs === 'object') {
    const cat: Record<string, string> = {}
    for (const [k, v] of Object.entries(d.catalogs as Record<string, unknown>)) {
      if (typeof v !== 'string' || !v) continue
      if (/^https?:\/\//i.test(v)) { if (discUrlOk(v)) cat[k] = v } /* 绝对值须过白名单 */
      else if (!v.includes('://')) cat[k] = v /* 协议约定为相对路径（拼 artifactRepo.base） */
    }
    if (Object.keys(cat).length) out.catalogs = cat
  }
  if (d.catalog_fingerprints && typeof d.catalog_fingerprints === 'object') {
    const fp: Record<string, { sha256?: string; blobSha?: string }> = {}
    for (const [fn, v] of Object.entries(d.catalog_fingerprints as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue
      const r = v as Record<string, unknown>
      const e: { sha256?: string; blobSha?: string } = {}
      if (typeof r.sha256 === 'string' && r.sha256) e.sha256 = r.sha256 /* 迁移期平台已置空——非空才可用作比对 */
      if (typeof r.blob_sha === 'string' && r.blob_sha) e.blobSha = r.blob_sha
      if (e.sha256 || e.blobSha) fp[fn] = e
    }
    if (Object.keys(fp).length) out.catalogFingerprints = fp
  }
  if (d.platform_apis && typeof d.platform_apis === 'object') {
    const pa = d.platform_apis as Record<string, unknown>
    if (typeof pa.base === 'string' && discUrlOk(pa.base)) {
      const paths: Record<string, string> = {}
      for (const [k, v] of Object.entries(pa)) {
        if (k === 'base' || typeof v !== 'string') continue
        if (v.startsWith('/') && !v.includes('://')) paths[k] = v
      }
      out.platformApis = { base: pa.base, paths }
    }
  }
  if (typeof d.updated_at === 'string') out.updatedAt = d.updated_at
  if (d.runtimes && typeof d.runtimes === 'object') {
    for (const [name, val] of Object.entries(d.runtimes as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue
      const rv = val as Record<string, unknown>
      if (typeof rv.bootstrap !== 'string') continue
      out.runtimes[name] = {
        bootstrap: rv.bootstrap,
        packageRepos: Array.isArray(rv.package_repos) ? rv.package_repos.map(String) : [],
      }
    }
  }
  const uc = d.update_check as Record<string, unknown> | undefined
  if (uc && discUrlOk(uc.url)) out.updateCheck = { url: uc.url as string }
  if (!out.artifactRepo && !out.repositories.length && !Object.keys(out.runtimes).length) return null
  return out
}

function discCachePath(userData: string): string {
  return path.join(userData, 'dev-env.json')
}

/* 发现结果进程内备忘（60s）：面板/生态组件/自愈链多处调用，避免每次都打 5s 超时请求 */
let discMemo: { at: number; r: DvDiscoveryResult } | null = null

/** 两级降级链（接入指导 §8 契约）：live（5s 超时）→ 上次缓存（终点层，过期也用，UI 露过期态）
 *  → 种子缓存（构建期服务端快照，首启无缓存兜底；首次联网即被真实文档覆盖）
 *  → offline（种子损坏时理论不可达，保留类型完备）。无出厂内容硬编码——唯一事实源=服务端。 */
export async function dvDiscovery(userData: string): Promise<DvDiscoveryResult> {
  if (discMemo && Date.now() - discMemo.at < 60_000) return discMemo.r
  const cacheFile = discCachePath(userData)
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), 5000)
  try {
    const r = await fetch(DISCOVERY_URL, { signal: ac.signal })
    if (r.ok) {
      const d = discParse(await r.json())
      if (d) {
        try { fs.writeFileSync(cacheFile, JSON.stringify({ at: Date.now(), doc: d })) } catch { /* 缓存写失败不阻塞 */ }
        const res = { src: 'live' as const, doc: d }
        discMemo = { at: Date.now(), r: res }
        return res
      }
    }
  } catch { /* 网络失败 → 缓存 → 种子 */ } finally { clearTimeout(timer) }
  try {
    const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as { doc?: unknown }
    const d = c?.doc ? discParse(c.doc) : null
    if (d) { const res = { src: 'cache' as const, doc: d }; discMemo = { at: Date.now(), r: res }; return res }
  } catch { /* 无缓存 */ }
  const s = discParse(SEED_RAW)
  if (s) return { src: 'seed', doc: { ...s, updatedAt: s.updatedAt || SEED_AT } }
  return { src: 'offline', doc: { repositories: [], runtimes: {} } }
}

/** 同步取 conan remote（ensureConanEnv 在 dvDetect 链路里同步调用，等不起 5s 发现请求）：
 *  优先上次发现结果里的 kind=conan 推荐源，退构建期种子——两处都是服务端产物，无手写 URL */
function conanRemoteUrlSync(): string | undefined {
  const fromDoc = (doc: DvDiscDoc | null): string | undefined => {
    if (!doc) return undefined
    const rs = doc.repositories.filter((r) => r.kind === 'conan' && r.url)
    return (rs.find((r) => r.recommended) || rs[0])?.url
  }
  return fromDoc(discMemo?.r.doc ?? null) ?? fromDoc(discParse(SEED_RAW))
}

/* ---------------- 6) 本地安装账本（pkg-registry） ----------------
 * 安装成功即落账（manifest 快照：版本/provides/大小/仓库来源），解决三件事：
 *  1) manifest 变更/条目下架后卸载仍有据（provides 清单在手）
 *  2) 离网时仍能看到已装清单并支持卸载
 *  3) 与最新 manifest 对比可感知"可更新"
 */
export interface PkgRegEntry {
  name: string
  ver: string
  provides: string[]
  installedAt: number
  repoBase: string
  size?: number
}

function pkgRegPath(userData: string): string {
  return path.join(userData, 'pkg-registry.json')
}

export function pkgRegGet(userData: string): Record<string, PkgRegEntry> {
  try {
    return JSON.parse(fs.readFileSync(pkgRegPath(userData), 'utf8')) as Record<string, PkgRegEntry>
  } catch { return {} }
}

export function pkgRegOp(userData: string, op: 'put' | 'del', name: string, entry?: PkgRegEntry): Record<string, PkgRegEntry> {
  const m = pkgRegGet(userData)
  if (op === 'put' && entry && name) m[name] = entry
  else if (op === 'del' && name) delete m[name]
  try { fs.writeFileSync(pkgRegPath(userData), JSON.stringify(m, null, 1)) } catch { /* 账本写失败不阻塞 */ }
  return m
}

/* ---------------- 7) 制品操作原生化（装卸/切换全代码执行，环境差异兜底） ----------------
 * shell 脚本路线的历史包袱（引号转义/curl·sha256sum·grep 行为差异）在此终结：
 * 下载=Node fetch 流（带字节进度与 abort）、校验=crypto、布局归一化/链接/PATH=fs。
 * 仅保留两个子进程：系统 tar 解压（格式复杂不自研）与安装后 --version 验证。
 * 事件协议与 dvExec 完全一致（devenv:data/devenv:exit），渲染层无感切换。 */

export interface PkgOpInstall {
  kind: 'install'; name: string; ver: string
  url: string; sha256: string; size: number; provides: string[]
}
export interface PkgOpUninstall {
  kind: 'uninstall'; name: string; ver: string
  remaining: string[]; provides: string[]
}
export interface PkgOpSwitch {
  kind: 'switch'; name: string; ver: string; provides: string[]
}
export type PkgOp = PkgOpInstall | PkgOpUninstall | PkgOpSwitch

const nativeJobs = new Map<number, { cancelled: boolean; ac: AbortController }>()
let lastPctEmit = 0

function fsExists(p: string): boolean { try { fs.statSync(p); return true } catch { return false } }

/** tarball 布局归一化（代码版）：外壳目录上提 + usr/ 前缀上提，保证 prefix/bin 存在 */
function normalizeLayout(prefix: string): void {
  if (fsExists(path.join(prefix, 'bin'))) return
  try {
    const subs = fs.readdirSync(prefix, { withFileTypes: true }).filter((d) => d.isDirectory())
    if (subs.length === 1 && fsExists(path.join(prefix, subs[0].name, 'bin'))) {
      const shell = path.join(prefix, subs[0].name)
      for (const f of fs.readdirSync(shell)) fs.renameSync(path.join(shell, f), path.join(prefix, f))
      fs.rmdirSync(shell)
      return
    }
  } catch { /* 尝试下一种形态 */ }
  const usrBin = path.join(prefix, 'usr')
  if (fsExists(path.join(usrBin, 'bin'))) {
    for (const f of fs.readdirSync(usrBin)) fs.renameSync(path.join(usrBin, f), path.join(prefix, f))
    try { fs.rmdirSync(usrBin) } catch { /* 残留无害 */ }
  }
}

/* ---------------- zshrc 受管 PATH 标记块 ----------------
 * 旧写法每装一个工具追加一行 export PATH（重复段多）；现全部目录收进
 * 一个标记块内的唯一 PATH 行（去重+固定序），迁移时自动清理旧散行。
 * UI 侧按目录段标注归属（brew / Python / 通用工具 / 具体工具名）。 */
const ENV_BLOCK_BEGIN = '# >>> ohpcd devenv >>>'
const ENV_BLOCK_END = '# <<< ohpcd devenv <<<'

function zshrcPath(home: string): string {
  return path.join(home, '.zshrc')
}

function envBlockRe(): RegExp {
  const b = ENV_BLOCK_BEGIN.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&')
  const e = ENV_BLOCK_END.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&')
  return new RegExp(`${b}\\n([\\s\\S]*?)${e}`)
}

/** 现有块内目录集合（无块返回空） */
function envBlockDirs(home: string): string[] {
  try {
    const cur = fs.readFileSync(zshrcPath(home), 'utf8')
    const m = envBlockRe().exec(cur)
    if (!m) return []
    const pm = /export PATH=([^\n]+)/.exec(m[1])
    if (!pm) return []
    return pm[1].split(':').map((s) => s.trim()).filter((s) => s && s !== '$PATH')
  } catch { return [] }
}

/** 旧散行特征（受管目录出现在任意 export 行里） */
function legacyManagedLine(l: string): boolean {
  const t = l.trim()
  if (!t.startsWith('export ')) return false
  return /usr\/local\/[\w.-]+\/current\/bin/.test(t) || /\.harmonybrew\/bin/.test(t)
}

/** 重写标记块：目录去重 + 固定序（通用 bin → 工具 → 运行时 → brew），
 *  并收编/清除旧散行（迁移即去重）。注意：先收编+清散行+删旧块，再插入新块
 *  （清理过滤器不能作用于新块自身）。
 *  exclude：收编后强制剔除的目录（卸载场景）——legacyDirs 收编包含旧块内行，
 *  若在 dirsIn 里先滤掉，收编又会加回来（卸载工具 PATH 残留根因），必须收编后统一滤除 */
function rewriteEnvBlock(home: string, dirsIn: string[], exclude: string[] = []): void {
  const z = zshrcPath(home)
  let cur = ''
  try { cur = fs.readFileSync(z, 'utf8') } catch { /* 尚不存在 */ }
  /* 旧散行（含旧块内行）里的目录一并收编 */
  const legacyDirs = cur.split('\n').filter(legacyManagedLine)
    .flatMap((l) => (l.replace(/^.*?PATH=/, '')).split(':').map((s) => s.trim()))
  const dirs = Array.from(new Set([...dirsIn, ...legacyDirs]))
    .filter((d) => d && d !== '$PATH' && !exclude.includes(d))
    /* 死段自愈：目录已不存在（历史卸载残留/手动删除）的段剔除——
     * 此前从不校验存在性，死段会一直随块重写（bind/perl 等六段残留实例） */
    .filter((d) => !d.startsWith('$HOME/usr/local/') || fsExists(d.replace('$HOME', home)))
  const rank = (d: string): number => {
    if (d.endsWith('usr/local/bin')) return 0
    if (d.includes('.harmonybrew')) return 3
    if (/python|BiShengJDK|node|lua|perl|php|rust/i.test(d)) return 2
    return 1
  }
  dirs.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  /* 1) 删旧块（若有） 2) 清受管散行 3) 尾部插新块 */
  let base = cur.replace(new RegExp(envBlockRe().source + '\\n?'), '')
  base = base.split('\n').filter((l) => !legacyManagedLine(l)).join('\n')
  /* 运行时 lib 目录同步导出（libpython 等）：C 扩展 wheel 在 zsh 会话里 import
     也需要 LD_LIBRARY_PATH（dvSpawnJob 注入只覆盖 GUI 任务通道） */
  const libDirs = Array.from(new Set(dirs
    .filter((d) => d.includes('/current/bin'))
    .map((d) => d.replace(/\/current\/bin$/, '/current/lib'))
    .filter((d) => fsExists(d.replace('$HOME', home)))))
  const libLine = libDirs.length ? `\nexport LD_LIBRARY_PATH=${libDirs.join(':')}\${LD_LIBRARY_PATH:+:\$LD_LIBRARY_PATH}` : ''
  const block = `${ENV_BLOCK_BEGIN}\nexport PATH=${dirs.join(':')}:$PATH${libLine}\n${ENV_BLOCK_END}`
  const next = (base.endsWith('\n') || base === '' ? base : base + '\n') + '\n' + block + '\n'
  try { fs.writeFileSync(z, next) } catch { /* 只读态尽力 */ }
}

/** 安装/切换的目录维护入口（幂等，顺带迁移去重旧散行） */
function ensurePathLine(home: string, name: string): void {
  const dir = `$HOME/usr/local/${name}/current/bin`
  const dirs = envBlockDirs(home)
  rewriteEnvBlock(home, dirs.includes(dir) ? dirs : [...dirs, dir])
}

/** zshrc 幂等维护 harmonybrew 目录（brew 安装器非交互模式不写 rc；并入标记块） */
function ensureBrewPathLine(home: string): void {
  const dir = '$HOME/.harmonybrew/bin'
  const dirs = envBlockDirs(home)
  rewriteEnvBlock(home, dirs.includes(dir) ? dirs : [...dirs, dir])
}

/** zshrc 剔除该工具 PATH 目录（先备份，块内其余保留） */
function stripPathLine(home: string, name: string): void {
  const z = zshrcPath(home)
  if (!fsExists(z)) return
  try { fs.copyFileSync(z, z + '.bak-devenv') } catch { /* 备份尽力 */ }
  /* exclude 语义：见 rewriteEnvBlock 注释——旧块行收编会把已滤目录带回来 */
  rewriteEnvBlock(home, envBlockDirs(home), [`$HOME/usr/local/${name}/current/bin`])
}

function verCmpJs(a: string, b: string): number {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0)
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return a.localeCompare(b)
}

/* 解压绑定：@ohos-ports/napi-rs-tar（Rust tar + 鸿蒙 arm64 预编译），dlopen 加载；
 * 失败/缺失 → 系统 tar 兜底（native→tar 双保险，出问题自动回退零发版） */
interface TarBinding {
  Archive: new (input: string) => { unpack: (to: string) => void; setOverwrite: (b: boolean) => void }
}
let tarBinding: TarBinding | null | undefined
function loadTarBinding(): TarBinding | null {
  if (tarBinding !== undefined) return tarBinding
  tarBinding = null
  /* .node 从 resfile dlopen 解析不到系统 libc（linker namespace 限制）——
   * 必须放 HAP libs/arm64-v8a（老规则），设备路径 /data/storage/el1/bundle/libs/arm64/ */
  const candidates = [
    '/data/storage/el1/bundle/libs/arm64/libtarnative.so',
    '/data/storage/el1/bundle/libs/arm64-v8a/libtarnative.so',
  ]
  for (const p of candidates) {
    if (!fsExists(p)) continue
    try {
      /* napi 插件需先 RTLD_GLOBAL 预载 node 桥（rdp-bridge 同款解法；
       * "did not self-register" 可容忍——符号已映入进程） */
      const bridges = [
        '/data/storage/el1/bundle/libs/arm64/libnapi_bridge.so',
        '/data/storage/el1/bundle/libs/arm64-v8a/libnapi_bridge.so',
        '/data/storage/el1/bundle/libs/libnapi_bridge.so',
        '/data/storage/el1/bundle/electron/libs/arm64-v8a/libnapi_bridge.so',
      ]
      const dlGlobal = ((require('os').constants.dlopen || {}) as { RTLD_GLOBAL?: number }).RTLD_GLOBAL || 0x100
      for (const b of bridges) {
        if (!fsExists(b)) continue
        try {
          process.env.ELECTRON_LIB_PATH = b.replace('libnapi_bridge.so', 'libelectron.so')
          process.dlopen({ exports: {} } as never, b, dlGlobal)
          ptyDebugLog('devenv', 'tar-native bridge-preloaded ' + b)
          break
        } catch (berr) {
          ptyDebugLog('devenv', 'tar-native bridge-preload-tolerated ' + String(berr).slice(0, 60))
        }
      }
      const mod = { exports: {} as Record<string, unknown> }
      process.dlopen(mod as never, p)
      tarBinding = mod.exports as unknown as TarBinding
      ptyDebugLog('devenv', 'tar-native dlopen-ok ' + p)
      break
    } catch (e) {
      ptyDebugLog('devenv', 'tar-native dlopen-fail ' + p + ' ' + String(e).slice(0, 200))
    }
  }
  return tarBinding
}

/** 解压 .tar.gz 三链：native（napi-rs，若集成）→ isaacs tar（纯 JS 零环境依赖）→ 系统 tar；
 *  isaacs tar 保留符号链接/权限位且 strip:1 直接剥外壳目录。返回实际使用的引擎 */
async function extractTarball(tarGz: string, prefix: string, line: (t: string) => void): Promise<'native' | 'js-tar' | 'system-tar'> {
  const b = loadTarBinding()
  if (b) {
    try {
      const tarPath = tarGz.replace(/\.gz$/, '')
      await new Promise<void>((resolve, reject) => {
        const inp = fs.createReadStream(tarGz)
        const out = fs.createWriteStream(tarPath)
        inp.on('error', reject)
        out.on('error', reject)
        out.on('finish', () => resolve())
        inp.pipe(zlib.createGunzip()).pipe(out)
      })
      const arc = new b.Archive(tarPath)
      arc.setOverwrite(true)
      arc.unpack(prefix)
      fs.rmSync(tarPath, { force: true })
      return 'native'
    } catch (e) {
      line('  native 解压失败，转纯 JS：' + String((e as Error).message || e).slice(0, 80))
    }
  }
  /* isaacs tar：纯 JS（npm 官方解包同款），保留 symlink/权限，strip:1 剥外壳目录 */
  try {
    const tar = await import('tar')
    await tar.extract({ file: tarGz, cwd: prefix, strip: 1 })
    return 'js-tar'
  } catch (e1) {
    line('  纯 JS 解压失败，转系统 tar：' + String((e1 as Error).message || e1).slice(0, 80))
  }
  await new Promise<void>((resolve, reject) => {
    const tar = spawn('tar', ['-xzf', tarGz, '-C', prefix], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    tar.stderr?.on('data', (d: Buffer) => { err += d.toString() })
    tar.on('error', reject)
    tar.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`tar 退出 ${c}: ${err.trim().slice(0, 120)}`))))
  })
  return 'system-tar'
}

async function nativeInstall(op: PkgOpInstall, home: string, id: number, job: { cancelled: boolean; ac: AbortController }): Promise<number> {
  const line = (t: string): void => { dvSend('devenv:data', { id, kind: 'info', line: t } satisfies DvLineEvent) }
  const bad = (t: string): void => { dvSend('devenv:data', { id, kind: 'err', line: t } satisfies DvLineEvent) }
  const root = path.join(home, 'usr', 'local')
  const prefix = path.join(root, op.name, op.ver)
  const cur = path.join(root, op.name, 'current')
  const binDir = path.join(root, 'bin')
  const tmp = path.join(home, 'tmp', `ophcd-${op.name}-${op.ver}.tar.gz`)
  fs.mkdirSync(path.dirname(tmp), { recursive: true })
  fs.mkdirSync(binDir, { recursive: true })
  const mb = op.size >= 1048576 ? (op.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(op.size / 1024)) + ' KB'

  line(`[1/6] 下载中… 0%`)
  /* 下载域白名单（协议 §4.2 同款防线）：manifest url 直连字段（迁移期 AtomGit Release）与
   * base+path 旧路径都必须落在平台自有域/公共源域——被篡改的 manifest 无法指向任意源 */
  try {
    if (!DISCOVERY_HOST_ALLOW.test(new URL(op.url).hostname)) {
      bad(`✗ 下载地址域不在白名单：${new URL(op.url).hostname}`)
      return 1
    }
  } catch {
    bad(`✗ 下载地址非法：${String(op.url).slice(0, 80)}`)
    return 1
  }
  const res = await fetch(op.url, { signal: job.ac.signal })
  if (!res.ok || !res.body) throw new Error(`下载失败 HTTP ${res.status}`)
  const total = parseInt(res.headers.get('content-length') || '0', 10) || op.size
  const { createHash } = await import('crypto')
  const h = createHash('sha256')
  await new Promise<void>((resolve, reject) => {
    const out = fs.createWriteStream(tmp)
    let got = 0
    out.on('error', reject)
    const pump = async (): Promise<void> => {
      const reader = res.body!.getReader() /* 主进程 fetch body 为 web ReadableStream（无 .on） */
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        got += value.byteLength
        h.update(value)
        out.write(Buffer.from(value))
        const now = Date.now()
        if (total && now - lastPctEmit > 400) {
          lastPctEmit = now
          line(`[1/6] 下载中… ${Math.min(99, Math.round((got / total) * 100))}%`)
        }
      }
      out.end(() => resolve())
    }
    pump().catch(reject)
  })
  if (job.cancelled) throw new Error('已取消')

  line('[2/6] 校验 sha256…')
  const got = h.digest('hex')
  if (got !== op.sha256) {
    fs.rmSync(tmp, { force: true })
    throw new Error(`sha256 不匹配（期望 ${op.sha256.slice(0, 12)}… 实得 ${got.slice(0, 12)}…）`)
  }

  line(`[3/6] 解压中…`)
  fs.rmSync(prefix, { recursive: true, force: true })
  fs.mkdirSync(prefix, { recursive: true })
  const tx0 = Date.now()
  const engine = await extractTarball(tmp, prefix, line)
  line(`  解压完成（${engine}，${((Date.now() - tx0) / 1000).toFixed(1)}s）`)
  normalizeLayout(prefix)

  line('[4/6] 创建 current 版本链接…')
  fs.rmSync(cur, { force: true })
  fs.symlinkSync(prefix, cur)

  line('[5/6] 链接命令到 ~/usr/local/bin…')
  const curBin = path.join(cur, 'bin')
  if (fsExists(curBin)) {
    for (const f of fs.readdirSync(curBin)) {
      const src = path.join(curBin, f)
      try {
        const st = fs.lstatSync(src)
        if (!st.isFile()) continue
        fs.chmodSync(src, st.mode | 0o111) /* 执行位兜底 */
        const link = path.join(binDir, f)
        fs.rmSync(link, { force: true })
        fs.symlinkSync(src, link)
      } catch { /* 单文件失败不阻塞 */ }
    }
    /* 裸名别名补链：manifest python 的 provides 只带版本后缀（python3.12）——裸名 python3
       缺失会同时废掉 dvDetect 探测与「python3 -m pip install」命令（PATH 找不到 python3） */
    if (op.name === 'python') {
      const alias: Array<[string, RegExp]> = [['python3', /^python3(\.\d+)+$/], ['pip3', /^pip3(\.\d+)+$/]]
      for (const [bare, re] of alias) {
        const barePath = path.join(binDir, bare)
        let staleLink = false
        try { staleLink = fs.lstatSync(barePath).isSymbolicLink() } catch { /* 不存在 */ }
        if (fsExists(barePath)) continue
        /* 悬空链接：多版本重装后 current 已切新版本，旧别名指向 current/bin/pythonX.Y
           失效——fsExists 为 false 但链接实体在，直接 symlink 撞 EEXIST，先清再建 */
        if (staleLink) fs.rmSync(barePath, { force: true })
        const hit = fs.readdirSync(curBin).filter((f) => re.test(f)).sort().pop()
        if (hit) {
          fs.symlinkSync(path.join(curBin, hit), barePath)
          line(`  别名 ${bare} → ${hit}`)
        }
      }
    }
  }

  line('[6/6] 配置 PATH 并验证…')
  ensurePathLine(home, op.name)
  const chk = op.provides[0] || op.name
  await new Promise<void>((resolve) => {
    const p = spawn(path.join(binDir, chk), ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    p.stdout?.on('data', (d: Buffer) => { out += d.toString() })
    p.on('error', () => resolve())
    p.on('close', () => { if (out.trim()) line(out.trim().split('\n')[0].slice(0, 80)); resolve() })
  })
  fs.rmSync(tmp, { force: true })
  line(`✓ 安装完成`)
  return 0
}

async function nativeUninstall(op: PkgOpUninstall, home: string, id: number): Promise<number> {
  const line = (t: string): void => { dvSend('devenv:data', { id, kind: 'info', line: t } satisfies DvLineEvent) }
  const root = path.join(home, 'usr', 'local')
  const rtRoot = path.join(root, op.name)
  line(`[1/3] 卸载中…`)
  fs.rmSync(path.join(rtRoot, op.ver), { recursive: true, force: true })
  if (op.remaining.length) {
    const next = [...op.remaining].sort((a, b) => verCmpJs(b, a))[0]
    line(`[2/3] current → 残留最新 ${next}…`)
    fs.rmSync(path.join(rtRoot, 'current'), { force: true })
    fs.symlinkSync(path.join(rtRoot, next), path.join(rtRoot, 'current'))
    line(`[3/3] 完成`)
    line(`✓ 已卸载（当前 → ${next}）`)
  } else {
    line('[2/3] 清理 current/命令链接/PATH…')
    fs.rmSync(path.join(rtRoot, 'current'), { force: true })
    for (const c of op.provides) fs.rmSync(path.join(root, 'bin', c), { force: true })
    stripPathLine(home, op.name)
    try { fs.rmdirSync(rtRoot) } catch { /* 非空残留无害 */ }
    line('[3/3] 完成')
    line(`✓ 已卸载`)
  }
  return 0
}

async function nativeSwitch(op: PkgOpSwitch, home: string, id: number): Promise<number> {
  const line = (t: string): void => { dvSend('devenv:data', { id, kind: 'info', line: t } satisfies DvLineEvent) }
  const root = path.join(home, 'usr', 'local')
  const prefix = path.join(root, op.name, op.ver)
  if (!fsExists(prefix)) throw new Error(`版本 ${op.ver} 不存在`)
  line(`[1/3] 切换中…`)
  fs.rmSync(path.join(root, op.name, 'current'), { force: true })
  fs.symlinkSync(prefix, path.join(root, op.name, 'current'))
  line('[2/3] 确保 PATH…')
  ensurePathLine(home, op.name)
  line('[3/3] 验证…')
  const chk = op.provides[0] || op.name
  await new Promise<void>((resolve) => {
    const p = spawn(path.join(root, 'bin', chk), ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    p.stdout?.on('data', (d: Buffer) => { out += d.toString() })
    p.on('error', () => resolve())
    p.on('close', () => { if (out.trim()) line(out.trim().split('\n')[0].slice(0, 80)); resolve() })
  })
  line(`✓ 已切换到 ${op.ver}`)
  return 0
}

export function dvPkgOpRun(op: PkgOp, userData: string): { ok: boolean; id?: number; err?: string } {
  if (!op || typeof op !== 'object' || !op.kind) return { ok: false, err: 'bad-op' }
  const id = ++jobSeq
  const job = { cancelled: false, ac: new AbortController() }
  nativeJobs.set(id, job)
  const home = dvHome(userData).home
  const started = Date.now()
  void (async () => {
    let code = 0
    try {
      if (op.kind === 'install') code = await nativeInstall(op, home, id, job)
      else if (op.kind === 'uninstall') code = await nativeUninstall(op, home, id)
      else code = await nativeSwitch(op, home, id)
    } catch (e) {
      dvSend('devenv:data', { id, kind: 'err', line: String((e as Error).message || e) } satisfies DvLineEvent)
      code = 1
    }
    dvSend('devenv:exit', { id, code, ms: Date.now() - started, killed: job.cancelled } satisfies DvExitEvent)
    nativeJobs.delete(id)
  })()
  return { ok: true, id }
}

export function dvPkgOpCancel(id: number): boolean {
  const j = nativeJobs.get(id)
  if (!j) return false
  j.cancelled = true
  j.ac.abort()
  return true
}

/* ---------------- IPC 注册 ---------------- */

/* ---------------- 4) 服务端 HTTP（绕开渲染层 CORS） ---------------- */

export interface DvFetchResult {
  ok: boolean
  status?: number
  text?: string
  err?: string
}

/** 白名单外的 http(s) 一律拒绝；体积上限 8MB；超时默认 20s */
const DV_FETCH_ALLOW = /^https?:\/\/(?:[a-z0-9.-]+\.)?(cnb\.cool|atomgit\.com|volces\.com|pypi\.org|npmmirror\.com|npmjs\.org|tuna\.tsinghua\.edu\.cn|aliyun\.com|huaweicloud\.com|tencent\.com)(:\d+)?(\/|$)/i

export async function dvFetch(url: string, timeoutMs = 20000): Promise<DvFetchResult> {
  if (typeof url !== 'string' || url.length > 2048) return { ok: false, err: 'bad-url' }
  if (!/^https?:\/\//i.test(url)) return { ok: false, err: 'scheme-denied' }
  if (!DV_FETCH_ALLOW.test(url)) return { ok: false, err: 'host-denied' }
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), Math.min(timeoutMs, 60000))
  try {
    const r = await fetch(url, { signal: ac.signal, redirect: 'follow' })
    const text = await r.text()
    if (text.length > 8 * 1024 * 1024) return { ok: false, status: r.status, err: 'too-large' }
    return { ok: r.ok, status: r.status, text }
  } catch (e) {
    return { ok: false, err: String((e as Error).message || e) }
  } finally {
    clearTimeout(timer)
  }
}

/* npm 全局包扫描（纯 fs：node 安装前缀下 lib/node_modules 逐包读 package.json，零 shell） */
export function dvNpmGlobals(userData: string): Array<{ name: string; ver: string }> {
  const home = dvHome(userData).home
  const roots = [
    path.join(home, 'usr', 'local', 'node'),           /* manifest 版本前缀（多版本目录） */
    path.join(home, '.harmonybrew'),                     /* brew node */
  ]
  const out: Array<{ name: string; ver: string }> = []
  const seen = new Set<string>()
  for (const root of roots) {
    let nodeDirs: string[] = []
    try { nodeDirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) } catch { continue }
    /* manifest node/<ver>/lib/node_modules；brew 布局 lib/node_modules 直挂 */
    const prefixes = root.endsWith('.harmonybrew')
      ? [root]
      : nodeDirs.filter((v) => /^\d+\./.test(v)).map((v) => path.join(root, v))
    for (const pre of prefixes) {
      const nm = path.join(pre, 'lib', 'node_modules')
      try {
        for (const d of fs.readdirSync(nm, { withFileTypes: true })) {
          if (!d.isDirectory() || d.name.startsWith('.') || d.name.startsWith('@')) continue
          if (seen.has(d.name)) continue
          seen.add(d.name)
          let ver = ''
          try { ver = (JSON.parse(fs.readFileSync(path.join(nm, d.name, 'package.json'), 'utf8')) as { version?: string }).version || '' } catch { /* 无 package.json */ }
          out.push({ name: d.name, ver })
        }
      } catch { /* 该前缀无 node_modules */ }
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name))
  return out
}

/* ---------------- 8) 环境探测原生化（纯 fs，零 shell——toybox 差异免疫） ---------------- */

export interface DvPkgState {
  runtimes: Record<string, { versions: string[]; current: string }>
  /** probeCmd → 实际命中路径（local=~/usr/local/bin / brew / system=/usr/bin），空=未装 */
  bins: Record<string, string>
  /** 存在 ~/usr/local/<name>/current 的制品名（本地渠道已装标记） */
  localCh: string[]
}

export function dvPkgStateScan(userData: string, probeCmds: string[], versionCmds: string[] = []): DvPkgState {
  const home = dvHome(userData).home
  const root = path.join(home, 'usr', 'local')
  const rtNames = ['BiShengJDK', 'lua', 'node', 'perl', 'php', 'python', 'rust']
  const runtimes: Record<string, { versions: string[]; current: string }> = {}
  const localCh: string[] = []
  for (const n of rtNames) {
    const dir = path.join(root, n)
    const st: { versions: string[]; current: string } = { versions: [], current: '' }
    try {
      for (const e of fs.readdirSync(dir)) {
        if (e === 'current') {
          localCh.push(n)
          try { st.current = path.basename(fs.readlinkSync(path.join(dir, 'current'))) } catch { /* 非链接 */ }
          continue
        }
        try { if (fs.statSync(path.join(dir, e)).isDirectory()) st.versions.push(e) } catch { /* 跳过 */ }
      }
    } catch { /* 未安装 */ }
    runtimes[n] = st
  }
  const bins: Record<string, string> = {}
  for (const c of probeCmds) {
    if (!c) continue
    const localBin = path.join(root, 'bin', c)
    if (fsExists(localBin)) { bins[c] = localBin; continue }
    const brewBin = path.join(home, '.harmonybrew', 'bin', c)
    if (fsExists(brewBin)) { bins[c] = brewBin; continue }
    const sysBin = path.join('/usr', 'bin', c)
    if (fsExists(sysBin)) { bins[c] = sysBin; continue }
    bins[c] = ''
  }
  /* 可选：对已命中的命令直跑 --version 取首行（Go 页等版本回显；spawnSync 无 shell） */
  for (const c of versionCmds) {
    const p = bins[c]
    if (!p) continue
    try {
      const r = require('child_process').spawnSync(p, ['--version'], { timeout: 8000, encoding: 'utf8' })
      const line = ((r.stdout || '') + (r.stderr || '')).split('\n')[0].trim()
      if (line) (runtimes as Record<string, unknown>)['__ver__' + c] = line
    } catch { /* 版本取不到不阻塞 */ }
  }
  return { runtimes, bins, localCh }
}

/* ---------------- 7) 生态清单仓（catalogs + catalog_fingerprints，blob 双轨） ----------------
 * 平台接入指导 §2：清单拉一次本地秒搜（平台带宽 0）。双轨下载（2026-11-06 迁移，dev/APP-MIGRATION-GUIDE.md）：
 *   有 blob_sha → https://raw.atomgit.com/OpenHarmonyPCDeveloper/distro/blobs/{sha}/{file}.gz
 *   （内容寻址：git blob 哈希即版本号即缓存键——实测 ~650KB/s，比 volces 快 100 倍，且无指纹滞后问题）
 *   无 blob_sha → 旧 volces CDN base+path+.gz（.gz 拼接回退仅旧路径需要）
 * 旧指纹协议：catalog_fingerprints[文件名].sha256 = **解压后 JSON 内容**的 sha256（manifest 判定实证）；
 * 迁移期键名带 .gz 后缀且 sha256 置空——键形双兼容、空值不参与比对。清单小时级再生成、
 * 指纹是快照——CDN 文件可新于指纹，故指纹只作跳过提示不作完整性闸：不等即下载，数据以 CDN 为准。 */
interface DvCatLoaded {
  ready: boolean
  at: number
  statusRows: number
  versionPkgs: number
  files: Record<string, { src: 'net' | 'cache' | 'fp-match'; sha: string }>
}
const dvCatIdx = {
  status: new Map<string, { status: string; category?: string; version?: string }>(), /* python-status：name → 适配态+版本（51,117 行全带 version） */
  versions: new Map<string, string[]>(), /* python-packages：name → 全部可选版本（同名多行，6,790 包/9,926 行） */
}
let dvCatLoaded: DvCatLoaded = { ready: false, at: 0, statusRows: 0, versionPkgs: 0, files: {} }
let dvCatJob: Promise<DvCatLoaded> | null = null

async function dvCatalogFetchGz(urls: string[]): Promise<{ buf: Buffer; url: string } | null> {
  /* 候选按序试（blob 直链单候选；旧 volces 路径 .gz → 原样两候选）——命中即回 */
  for (const u of urls) {
    try {
      const r = await fetch(u)
      if (!r.ok) continue
      const buf = Buffer.from(await r.arrayBuffer())
      return { buf: u.endsWith('.gz') ? zlib.gunzipSync(buf) : buf, url: u }
    } catch { /* 试下一个形态 */ }
  }
  return null
}

async function dvCatalogLoad(userData: string, forceNet = false): Promise<DvCatLoaded> {
  const dir = path.join(userData, 'catalogs')
  const metaFile = path.join(dir, 'meta.json')
  const readMeta = (): Record<string, { sha?: string; blobSha?: string; at: number }> => {
    try { return JSON.parse(fs.readFileSync(metaFile, 'utf8')) } catch { return {} }
  }
  const disc = await dvDiscovery(userData)
  const base = disc.doc.artifactRepo?.base?.replace(/\/+$/, '') /* 旧文档兼容（新文档无 base） */
  const catPaths = disc.doc.catalogs || {}
  const fps = disc.doc.catalogFingerprints || {}
  if (!catPaths.python_status) return dvCatLoaded /* 发现链全挂且无缓存索引 */
  try { fs.mkdirSync(dir, { recursive: true }) } catch { /* 已存在 */ }
  const meta = readMeta()
  const files: DvCatLoaded['files'] = {}
  for (const key of ['python_status', 'python_packages'] as const) {
    const rel = catPaths[key]
    if (!rel) continue
    const fn = path.basename(rel)
    const fnGz = fn.endsWith('.gz') ? fn : `${fn}.gz`
    const cacheFile = path.join(dir, fn)
    /* 迁移期键形兼容：指纹键可带 .gz 后缀（2026-11-06 起）或不带（旧） */
    const fp = fps[fn] || fps[fnGz] || {}
    const fpSha = fp.sha256
    const blobSha = fp.blobSha
    let text: string | null = null
    let sha = ''
    /* 新缓存键：blob_sha（内容寻址——git blob 哈希即版本号，命中即零流量且无指纹滞后问题） */
    if (!forceNet && blobSha && meta[fn]?.blobSha === blobSha) {
      files[fn] = { src: 'fp-match', sha: blobSha }
      continue
    }
    /* 旧缓存键：解压内容 sha256 与指纹相等 */
    if (!forceNet && fpSha && meta[fn]?.sha && meta[fn].sha === fpSha) {
      files[fn] = { src: 'fp-match', sha: meta[fn].sha! }
      continue
    }
    if (fsExists(cacheFile)) {
      try { text = fs.readFileSync(cacheFile, 'utf8') } catch { text = null }
      if (text) sha = createHash('sha256').update(text).digest('hex')
      /* 缓存内容 sha 已与指纹相等（上次下载后平台指纹追平）→ 也算命中 */
      if (!forceNet && fpSha && sha === fpSha) { files[fn] = { src: 'fp-match', sha }; continue }
    }
    /* 双轨下载：blob_sha → raw.atomgit.com（~650KB/s，快 100 倍）；无 → 旧 volces CDN */
    const urls = blobSha
      ? [`https://raw.atomgit.com/OpenHarmonyPCDeveloper/distro/blobs/${blobSha}/${fnGz}`]
      : base ? [`${base}/${rel}.gz`, `${base}/${rel}`] : [] /* base 下线后无 blob_sha 不可达（新文档指纹恒带 blob_sha） */
    const got = await dvCatalogFetchGz(urls)
    if (got) {
      text = got.buf.toString('utf8')
      sha = createHash('sha256').update(got.buf).digest('hex')
      try { fs.writeFileSync(cacheFile, text); meta[fn] = { sha, blobSha: blobSha || meta[fn]?.blobSha, at: Date.now() } } catch { /* 缓存写失败不阻塞内存索引 */ }
      files[fn] = { src: 'net', sha }
    } else if (text) {
      files[fn] = { src: 'cache', sha } /* 网络失败回退旧缓存（stale 也比没有强） */
    } else {
      continue /* 两头皆空：本清单不可用 */
    }
  }
  try { fs.writeFileSync(metaFile, JSON.stringify(meta)) } catch { /* 尽力 */ }
  /* 重建内存索引 */
  const st = catPaths.python_status ? path.join(dir, path.basename(catPaths.python_status)) : ''
  const vp = catPaths.python_packages ? path.join(dir, path.basename(catPaths.python_packages)) : ''
  const status = new Map<string, { status: string; category?: string; version?: string }>()
  const versions = new Map<string, string[]>()
  try {
    if (st && fsExists(st)) {
      const d = JSON.parse(fs.readFileSync(st, 'utf8')) as { packages?: Array<{ name?: string; status?: string; category?: string; version?: string }> }
      for (const p of d.packages || []) if (p.name) status.set(p.name, { status: p.status || '', category: p.category, version: p.version })
    }
  } catch { /* 坏清单不阻塞另一份 */ }
  try {
    if (vp && fsExists(vp)) {
      const d = JSON.parse(fs.readFileSync(vp, 'utf8')) as { packages?: Array<{ name?: string; version?: string }> }
      for (const p of d.packages || []) {
        if (!p.name || !p.version) continue
        const arr = versions.get(p.name) || []
        arr.push(p.version)
        versions.set(p.name, arr)
      }
    }
  } catch { /* 同上 */ }
  for (const arr of versions.values()) arr.sort((a, b) => verCmpJs(b, a)) /* 版本降序——选择器默认最新在前 */
  dvCatIdx.status = status
  dvCatIdx.versions = versions
  dvCatLoaded = { ready: status.size > 0 || versions.size > 0, at: Date.now(), statusRows: status.size, versionPkgs: versions.size, files }
  return dvCatLoaded
}

/** 清单仓统一入口：ensure（幂等加载）/ refresh（强制联网）/ lookup / versions / stats */
async function dvCatalog(userData: string, op: string, name?: string): Promise<unknown> {
  if (op === 'stats') return dvCatLoaded
  if (op === 'ensure' || op === 'refresh') {
    if (op === 'refresh' || !dvCatJob) dvCatJob = dvCatalogLoad(userData, op === 'refresh').finally(() => { dvCatJob = null })
    return dvCatJob
  }
  if (!dvCatLoaded.ready && !dvCatJob) {
    dvCatJob = dvCatalogLoad(userData).finally(() => { dvCatJob = null })
    await dvCatJob
  }
  const n = (name || '').trim().toLowerCase()
  if (op === 'lookup') return n ? (dvCatIdx.status.get(n) || null) : null
  if (op === 'versions') return n ? [...new Set(dvCatIdx.versions.get(n) || [])] : []
  return null
}

/* ---------------- IPC 注册 ---------------- */

export function devenvInit(winGetter: () => BrowserWindow | null, userData: string): void {
  getWin = winGetter
  const regs: Array<[string, () => void]> = [
    ['devenv:exec', () => { ipcMain.handle('devenv:exec', (_e, cmd: string, opts: DvExecOptions) => dvExec(cmd, opts || {}, userData)) }],
    ['devenv:exec-collect', () => { ipcMain.handle('devenv:exec-collect', (_e, cmd: string, timeoutMs?: number) => dvExecCollect(cmd, timeoutMs ?? 15000, userData)) }],
    ['devenv:kill', () => { ipcMain.handle('devenv:kill', (_e, id: number) => dvKill(id)) }],
    ['devenv:fs-read', () => { ipcMain.handle('devenv:fs-read', (_e, p: string) => dvFsRead(p, userData)) }],
    ['devenv:fs-write', () => { ipcMain.handle('devenv:fs-write', (_e, p: string, content: string, backupKeep: number) => dvFsWrite(p, content, backupKeep ?? 3, userData)) }],
    ['devenv:fs-stat', () => { ipcMain.handle('devenv:fs-stat', (_e, p: string) => dvFsStat(p, userData)) }],
    ['devenv:fs-delete', () => { ipcMain.handle('devenv:fs-delete', (_e, p: string) => dvFsDelete(p, userData)) }],
    ['devenv:home', () => { ipcMain.handle('devenv:home', () => dvHome(userData)) }],
    ['devenv:detect', () => { ipcMain.handle('devenv:detect', () => dvDetect(userData)) }],
    ['devenv:fetch', () => { ipcMain.handle('devenv:fetch', (_e, url: string, timeoutMs?: number) => dvFetch(url, timeoutMs)) }],
    ['devenv:discovery', () => { ipcMain.handle('devenv:discovery', () => dvDiscovery(userData)) }],
    ['devenv:pkg-registry', () => {
      ipcMain.handle('devenv:pkg-registry', (_e, op: 'get' | 'put' | 'del', name?: string, entry?: PkgRegEntry) => {
        if (op === 'get' || !name) return pkgRegGet(userData)
        return pkgRegOp(userData, op, name, entry)
      })
    }],
    ['devenv:pkg-state', () => {
      ipcMain.handle('devenv:pkg-state', (_e, probeCmds: string[], versionCmds?: string[]) =>
        dvPkgStateScan(userData, Array.isArray(probeCmds) ? probeCmds : [], Array.isArray(versionCmds) ? versionCmds : []))
    }],
    ['devenv:run', () => { ipcMain.handle('devenv:run', (_e, file: string, args: string[], opts?: DvExecOptions) => dvRun(String(file || ''), (args || []).map(String), opts || {}, userData)) }],
    ['devenv:npm-globals', () => { ipcMain.handle('devenv:npm-globals', () => dvNpmGlobals(userData)) }],
    ['devenv:pkgop', () => {
      ipcMain.handle('devenv:pkgop', (_e, op: PkgOp) => dvPkgOpRun(op, userData))
      ipcMain.handle('devenv:pkgop-cancel', (_e, id: number) => dvPkgOpCancel(id))
    }],
    ['devenv:catalog', () => {
      ipcMain.handle('devenv:catalog', (_e, op: string, name?: string) => dvCatalog(userData, op, name))
    }],
  ]
  for (const [chan, reg] of regs) {
    try { reg() } catch (e) { ptyDebugLog('devenv', `handle-failed ${chan}: ${String(e)}`) }
  }
  ptyDebugLog('devenv', `init userData=${userData}`)
}
