/**
 * ftp-bridge — FTP/FTPS client engine for the file panel (PARITY A6).
 *
 * basic-ftp (pure JS) wrapped in a host-side connection registry with the
 * same shape as the SFTP panel: list/read/write/delete/rename/mkdir. The
 * renderer's dual-pane file browser can switch between SFTP (SSH tab) and
 * FTP (standalone connection) transparently.
 */
import * as fs from 'fs'
import * as path from 'path'
import * as tls from 'tls'
import { Client } from 'basic-ftp'
import { ptyDebugLog } from './pty'

const TAG = 'ftp'
function L(msg: string): void {
  ptyDebugLog(TAG, msg)
}

export interface FtpConnectOpts {
  host: string
  port: number
  user: string
  password: string
  secure: boolean /* FTPS */
}

export interface FtpEntry {
  name: string
  isDir: boolean
  size: number
  mtime: number
}

interface FtpConn {
  id: number
  client: Client
  info: string
}

let seq = 300000
const conns = new Map<number, FtpConn>()

export async function ftpConnect(opts: FtpConnectOpts): Promise<{ ok: boolean; connId?: number; error?: string; cwd?: string }> {
  const client = new Client(15000)
  try {
    await client.access({
      host: opts.host,
      port: opts.port || 21,
      user: opts.user || 'anonymous',
      password: opts.password || '',
      secure: opts.secure || false,
      secureOptions: { rejectUnauthorized: false } as tls.ConnectionOptions
    })
    const id = ++seq
    conns.set(id, { id, client, info: `ftp ${opts.user}@${opts.host}:${opts.port || 21}` })
    const cwd = client.closed ? '/' : (await client.pwd()).replace(/^"|"$/g, '')
    L(`connected ${id} ${opts.host} cwd=${cwd}`)
    return { ok: true, connId: id, cwd }
  } catch (err) {
    try { client.close() } catch { /* noop */ }
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export async function ftpList(connId: number, dirPath: string): Promise<{ ok: boolean; entries?: FtpEntry[]; error?: string; cwd?: string }> {
  const c = conns.get(connId)
  if (!c) return { ok: false, error: 'connection not found' }
  try {
    const list = await c.client.list(dirPath || '.')
    const entries: FtpEntry[] = list.map((f: { name: string; isDirectory: boolean; size: number; modifiedAt?: Date }) => ({
      name: f.name,
      isDir: f.isDirectory,
      size: f.size || 0,
      mtime: f.modifiedAt ? f.modifiedAt.getTime() : 0
    }))
    /* 路径归一化（`//文档`→`/文档`，`.`→`/`）——basic-ftp 的 list 不改变工作目录，
       pwd() 返回的是连接的旧目录而非所列目录，直接以请求路径为准 */
    let norm = String(dirPath || '.').replace(/\/+/g, '/')
    if (norm === '.' || norm === './') norm = '/'
    if (!norm.startsWith('/')) norm = '/' + norm
    if (norm.length > 1) norm = norm.replace(/\/$/, '')
    L(`list ${connId} path=${dirPath} n=${entries.length} cwd=${norm}`)
    return { ok: true, entries, cwd: norm }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export async function ftpDownload(connId: number, remotePath: string, localPath: string): Promise<{ ok: boolean; error?: string }> {
  const c = conns.get(connId)
  if (!c) return { ok: false, error: 'connection not found' }
  try {
    const ws = fs.createWriteStream(localPath)
    await c.client.downloadTo(ws, remotePath)
    L(`download ${connId} ${remotePath} -> ${localPath}`)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export async function ftpUpload(connId: number, localPath: string, remotePath: string): Promise<{ ok: boolean; error?: string }> {
  const c = conns.get(connId)
  if (!c) return { ok: false, error: 'connection not found' }
  try {
    await c.client.uploadFrom(localPath, remotePath)
    L(`upload ${connId} ${localPath} -> ${remotePath}`)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export async function ftpDelete(connId: number, remotePath: string, isDir: boolean): Promise<{ ok: boolean; error?: string }> {
  const c = conns.get(connId)
  if (!c) return { ok: false, error: 'connection not found' }
  try {
    if (isDir) await c.client.removeDir(remotePath)
    else await c.client.remove(remotePath)
    L(`delete ${connId} ${remotePath} dir=${isDir}`)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export async function ftpRename(connId: number, fromPath: string, toPath: string): Promise<{ ok: boolean; error?: string }> {
  const c = conns.get(connId)
  if (!c) return { ok: false, error: 'connection not found' }
  try {
    await c.client.rename(fromPath, toPath)
    L(`rename ${connId} ${fromPath} -> ${toPath}`)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export async function ftpMkdir(connId: number, dirPath: string): Promise<{ ok: boolean; error?: string }> {
  const c = conns.get(connId)
  if (!c) return { ok: false, error: 'connection not found' }
  try {
    await c.client.ensureDir(dirPath)
    L(`mkdir ${connId} ${dirPath}`)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export function ftpClose(connId: number): void {
  const c = conns.get(connId)
  if (!c) return
  try { c.client.close() } catch { /* gone */ }
  conns.delete(connId)
  L(`closed ${connId}`)
}

export function ftpStatus(): Array<{ id: number; info: string }> {
  return [...conns.values()].map((c) => ({ id: c.id, info: c.info }))
}
