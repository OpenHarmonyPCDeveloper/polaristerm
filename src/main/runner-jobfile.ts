/**
 * Runner 作业的实时记录（给界面看的作业输出）：读状态目录下 jobs/<任务编号>.ndjson 的纯函数，只用 node:fs 与 node:path。
 * 记录的格式见 ohpcd-runner 的 README「实时记录」一节：一行一条 JSON，按发生的先后写；每条开头是格式版本 v、时间 t、种类 event。
 * 读到不认识的种类与字段原样交给页面，由页面决定忽略什么；这里只负责按字节位置接着读、跳过坏的行。
 *
 *   validTaskId    页面给来的任务编号能不能当作文件名（只许字母、数字、下划线、点、横线，不许路径）
 *   readJobFile    从某个字节位置起读文件里新增的完整记录
 *   listJobFiles   目录里最近的几份记录，各带第一条与最后一条（最近运行列表用）
 */
import * as fs from 'fs'
import * as path from 'path'

export type JobRecord = { event: string } & Record<string, unknown>

export interface JobRead {
  /** 这一段里完整的记录 */
  records: JobRecord[]
  /** 读到了哪个字节（下一次从这里接着读） */
  offset: number
  /** 文件现在一共多长 */
  size: number
  /** 文件还不存在（任务刚开始，或者编号不对） */
  exists: boolean
}

export interface JobFileHead {
  id: string
  size: number
  mtimeMs: number
  first: JobRecord | null
  last: JobRecord | null
}

/** 一次最多带回的字节数：单个任务的输出至多 2 MiB，留一倍余量；再多分几次读 */
const MAX_READ = 4 * 1024 * 1024
/** 单条记录的上限：一段输出至多 16 KiB，转义之后再加步骤清单等字段也远到不了这里 */
const MAX_LINE = 256 * 1024

export function validTaskId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(id)
}

function parseLine(line: string): JobRecord | null {
  const s = line.trim()
  if (!s || s.length > MAX_LINE) return null
  try {
    const j = JSON.parse(s) as unknown
    return j && typeof j === 'object' && !Array.isArray(j) && typeof (j as JobRecord).event === 'string' ? (j as JobRecord) : null
  } catch {
    return null
  }
}

/**
 * 从 offset 起读任务记录文件里新增的部分，只返回完整的行——最后一段还没有换行的留给下一次。
 * offset 比文件还长，说明文件被换掉重新写了（任务重试时接着同一个文件写，不会变短），从头读。
 */
export function readJobFile(file: string, offset = 0, maxBytes = MAX_READ): JobRead {
  let size: number
  try {
    size = fs.statSync(file).size
  } catch {
    return { records: [], offset: 0, size: 0, exists: false }
  }
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > size) offset = 0
  let fd: number
  try {
    fd = fs.openSync(file, 'r')
  } catch {
    return { records: [], offset, size, exists: true }
  }
  try {
    const len = Math.min(size - offset, maxBytes)
    if (len <= 0) return { records: [], offset, size, exists: true }
    const buf = Buffer.alloc(len)
    const n = fs.readSync(fd, buf, 0, len, offset)
    const text = buf.subarray(0, n).toString('utf8')
    const cut = text.lastIndexOf('\n')
    if (cut < 0) return { records: [], offset, size, exists: true }
    const body = text.slice(0, cut)
    const records: JobRecord[] = []
    for (const line of body.split('\n')) {
      const r = parseLine(line)
      if (r) records.push(r)
    }
    return { records, offset: offset + Buffer.byteLength(body) + 1, size, exists: true }
  } finally {
    fs.closeSync(fd)
  }
}

/* 文件开头与结尾各读一段，取出第一条、最后一条完整的记录 */
function headAndTail(file: string, size: number): { first: JobRecord | null; last: JobRecord | null } {
  const WINDOW = 64 * 1024
  let fd: number
  try {
    fd = fs.openSync(file, 'r')
  } catch {
    return { first: null, last: null }
  }
  try {
    const take = (pos: number, len: number): string => {
      if (len <= 0) return ''
      const buf = Buffer.alloc(len)
      return buf.subarray(0, fs.readSync(fd, buf, 0, len, pos)).toString('utf8')
    }
    const head = take(0, Math.min(size, WINDOW))
    const headLines = head.split('\n')
    const first = parseLine(headLines[0]) ?? (headLines.length > 1 ? parseLine(headLines[1]) : null)
    /* 结尾：最后一条记录可能很长（比如带着一大段错误信息），读到的那一段开头把它切断了就往前再多读一些 */
    let last: JobRecord | null = null
    let tailStart = Math.max(0, size - WINDOW)
    for (let tries = 0; ; tries++) {
      const tail = take(tailStart, size - tailStart)
      /* 这一段的开头不是文件的开头、也不是紧跟在换行后面：第一条是被切断的，去掉 */
      const cut = tailStart > 0 && take(tailStart - 1, 1) !== '\n'
      const tailLines = tail.split('\n').filter((l, i) => l.trim() !== '' && !(cut && i === 0))
      /* 剩下的都是完整的行（被切断的那一条已经去掉）；一段里连一行完整的都没有就往前再多读一些 */
      if (tailLines.length) {
        last = parseLine(tailLines[tailLines.length - 1])
        break
      }
      if (tailStart === 0 || tries >= 3) break
      tailStart = Math.max(0, tailStart - WINDOW * 8 * (tries + 1))
    }
    return { first, last }
  } finally {
    fs.closeSync(fd)
  }
}

/** 目录里最近的几份记录（按修改时间从新到旧），每份带第一条与最后一条记录。目录还没有建时返回空数组 */
export function listJobFiles(dir: string, limit = 20): JobFileHead[] {
  let names: string[]
  try {
    names = fs.readdirSync(dir)
  } catch {
    return []
  }
  const out: JobFileHead[] = []
  for (const name of names) {
    const id = name.endsWith('.ndjson') ? name.slice(0, -'.ndjson'.length) : ''
    if (!validTaskId(id)) continue
    const file = path.join(dir, name)
    try {
      const st = fs.statSync(file)
      if (!st.isFile()) continue
      const { first, last } = headAndTail(file, st.size)
      out.push({ id, size: st.size, mtimeMs: st.mtimeMs, first, last })
    } catch {
      /* 这一份读不了就先不列它 */
    }
  }
  return out.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit)
}
