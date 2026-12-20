/**
 * session-log — per-session output recorder (PARITY-BACKLOG C3).
 *
 * MobaXterm's "session logging": every terminal pane can optionally record
 * all output to a timestamped .log file. The tee lives in MAIN at the
 * onData boundary (single choke point for pty/ssh/telnet/serial), the
 * renderer toggles it per-session and gets the file path back.
 *
 * Files: userData/session-logs/<session-id>-<yyyyMMdd-HHmmss>.log
 * Each line prefixed [HH:mm:ss] like MobaXterm's printable output mode.
 * Rotation: none in v1 (user-managed); files are plain UTF-8.
 */
import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import { ptyDebugLog } from './pty'

interface SessionLogger {
  file: string
  stream: fs.WriteStream
  startedAt: number
  bytes: number
}

const loggers = new Map<number, SessionLogger>()
let dir = ''

function logDir(): string {
  if (!dir) {
    dir = path.join(app.getPath('userData'), 'session-logs')
    try { fs.mkdirSync(dir, { recursive: true }) } catch { /* exists */ }
  }
  return dir
}

export function sessionLogStart(sessionId: number): { ok: boolean; file?: string; error?: string } {
  if (loggers.has(sessionId)) {
    return { ok: true, file: loggers.get(sessionId)!.file }
  }
  try {
    const ts = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    const stamp =
      ts.getFullYear() + pad(ts.getMonth() + 1) + pad(ts.getDate()) + '-' +
      pad(ts.getHours()) + pad(ts.getMinutes()) + pad(ts.getSeconds())
    const file = path.join(logDir(), `sess-${sessionId}-${stamp}.log`)
    const stream = fs.createWriteStream(file, { flags: 'a', encoding: 'utf8' })
    const logger: SessionLogger = { file, stream, startedAt: Date.now(), bytes: 0 }
    loggers.set(sessionId, logger)
    stream.write(`# PolarisTerm session log — session ${sessionId} — started ${ts.toISOString()}\n`)
    ptyDebugLog('sesslog', `start id=${sessionId} file=${path.basename(file)}`)
    return { ok: true, file }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export function sessionLogWrite(sessionId: number, chunk: string | Buffer | Uint8Array): void {
  /* node-pty 在部分平台回 Buffer（本机实测 OHOS arm64 是 Buffer）——归一化为 string */
  const text: string = typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
  const lg = loggers.get(sessionId)
  if (!lg) return
  try {
    const ts = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    const prefix = `[${pad(ts.getHours())}:${pad(ts.getMinutes())}:${pad(ts.getSeconds())}] `
    /* strip ANSI escapes for readability (MobaXterm printable mode) */
    const clean = text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\x1b\][^\x07]*\x07/g, '')
    lg.stream.write(prefix + clean)
    lg.bytes += text.length
  } catch (e) {
    ptyDebugLog('sesslog', `W-ERR id=${sessionId} ${String((e as Error).message || e).slice(0, 140)}`)
  }
}

export function sessionLogStop(sessionId: number): void {
  const lg = loggers.get(sessionId)
  if (!lg) return
  loggers.delete(sessionId)
  try {
    lg.stream.write(`\n# ended ${new Date().toISOString()} — ${lg.bytes} bytes\n`)
    lg.stream.end()
  } catch {
    /* already closed */
  }
  ptyDebugLog('sesslog', `stop id=${sessionId} bytes=${lg.bytes}`)
}

export function sessionLogStatus(): Array<{ id: number; file: string; bytes: number }> {
  return [...loggers.entries()].map(([id, lg]) => ({
    id, file: path.basename(lg.file), bytes: lg.bytes
  }))
}

export function sessionLogStopAll(): void {
  for (const id of [...loggers.keys()]) sessionLogStop(id)
}

/* W51: list log files on disk + read one */
export function sessionLogFiles(): Array<{ file: string; size: number; mtime: number }> {
  try {
    const dir = logDir()
    return fs.readdirSync(dir)
      .filter((f) => f.endsWith('.log'))
      .map((f) => {
        const fp = path.join(dir, f)
        const st = fs.statSync(fp)
        return { file: f, size: st.size, mtime: st.mtimeMs }
      })
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 50)
  } catch {
    return []
  }
}

export function sessionLogRead(file: string, maxBytes: number = 64 * 1024): { ok: boolean; content?: string; error?: string } {
  try {
    const safe = path.basename(String(file || ''))
    const fp = path.join(logDir(), safe)
    const stat = fs.statSync(fp)
    const read = stat.size > maxBytes ? fs.readFileSync(fp).subarray(stat.size - maxBytes).toString('utf-8') : fs.readFileSync(fp, 'utf-8')
    return { ok: true, content: read }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export function sessionLogDelete(file: string): void {
  try {
    const safe = path.basename(String(file || ''))
    fs.unlinkSync(path.join(logDir(), safe))
    ptyDebugLog('sesslog', `file-deleted ${safe}`)
  } catch { /* not found */ }
}

/** 录像重命名（保扩展名 .cast） */
export function sessionLogRename(file: string, newName: string): { ok: boolean; error?: string } {
  try {
    const safe = String(newName || '').replace(/[\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'rec'
    const dir = file.slice(0, file.lastIndexOf('/'))
    const ext = file.endsWith('.cast') ? '.cast' : ''
    const to = `${dir}/${safe}${ext}`
    require('node:fs').renameSync(file, to)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String((e as Error).message) }
  }
}
