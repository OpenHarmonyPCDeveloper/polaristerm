// M4-SESS 会话管理器存储层。profiles/groups 持久化到 userData/sessions.json,
// 凭据不入此文件——只存 secretRef, 明文走 vault.ts。
// 埋点 [sess] 供 E2E 断言。

const fs = require('node:fs') as typeof import('node:fs')
const path = require('node:path')
const crypto = require('node:crypto') as typeof import('node:crypto')
import { app } from 'electron'
import { vaultPut, vaultGet, vaultDelete, vaultList } from './vault'
import { ptyDebugLog } from './pty'

export interface SessionGroup {
  id: string
  name: string
  parentId: string | null
  order: number
}

/* 会话协议全集（新建连接统一引导窗：SSH/SFTP/FTP/VNC/RDP/Telnet/串口） */
export type SessProto = 'ssh' | 'sftp' | 'ftp' | 'vnc' | 'rdp' | 'telnet' | 'serial'
export const SESS_PROTOS: SessProto[] = ['ssh', 'sftp', 'ftp', 'vnc', 'rdp', 'telnet', 'serial']

export interface SessionProfile {
  id: string
  name: string
  proto: SessProto
  host: string
  port: number
  username: string
  auth: 'password' | 'key'
  secretRef?: string
  keyPath?: string
  favorite?: boolean
  groupId: string | null
  order: number
  notes?: string
  createdAt: number
  lastUsed?: number
  baud?: number              /* serial：波特率（默认 115200） */
  /* W30-32 wizard extras (all optional, pre-wizard records unaffected) */
  color?: string            /* sidebar left-edge marker (4 swatches) */
  termType?: string         /* xterm-256color */
  encoding?: string
  execCmd?: string          /* run after login (not risk-screened, audited) */
  envStr?: string           /* KEY=V space-separated */
  keepalive?: number        /* 0 = off */
  compress?: boolean
  autoReconnect?: boolean
  jumpProfileId?: string    /* saved profile used as jump host */
  forwardL?: string         /* "8080:localhost:80" */
  forwardR?: string
  /* 连接档案 v1：FTP 凭证（可能与 SSH 不同）+ 转发规则（持久化，启动恢复） */
  ftp?: { port: number; username: string; secretRef?: string }
  fwdRules?: Array<{ kind: 'local' | 'socks' | 'remote'; localPort?: number; remotePort?: number; bindAddr?: string; destHost: string; destPort: number }>
}

interface SessionsFile {
  v: 1
  groups: SessionGroup[]
  profiles: SessionProfile[]
}

function log(msg: string): void {
  ptyDebugLog('sess', msg)
}

let filePath = ''
let cache: SessionsFile = { v: 1, groups: [], profiles: [] }

export function sessionsInit(): void {
  filePath = path.join(app.getPath('userData'), 'sessions.json')
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as SessionsFile
    if (raw && Array.isArray(raw.groups) && Array.isArray(raw.profiles)) {
      cache = { v: 1, groups: raw.groups, profiles: raw.profiles }
    }
  } catch {
    /* first boot */
  }
  log(`loaded n=${cache.profiles.length} g=${cache.groups.length}`)
}

function save(): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = filePath + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(cache), 'utf8')
  fs.renameSync(tmp, filePath)
  log(`saved n=${cache.profiles.length} g=${cache.groups.length}`)
}

export function sessionsList(): SessionsFile {
  return cache
}

function nextId(prefix: string): string {
  return prefix + '-' + crypto.randomBytes(4).toString('hex')
}

export function sessSaveGroup(g: Partial<SessionGroup>): SessionGroup {
  if (g.id) {
    const cur = cache.groups.find((x) => x.id === g.id)
    if (cur) {
      if (typeof g.name === 'string') cur.name = g.name
      if (g.parentId !== undefined) cur.parentId = g.parentId
      if (typeof g.order === 'number') cur.order = g.order
      save()
      log('group-update id=' + cur.id)
      return cur
    }
  }
  const ng: SessionGroup = {
    id: nextId('grp'),
    name: String(g.name ?? '新建分组'),
    parentId: g.parentId ?? null,
    order: typeof g.order === 'number' ? g.order : cache.groups.length
  }
  cache.groups.push(ng)
  save()
  log('group-create id=' + ng.id + ' name=' + ng.name)
  return ng
}

export function sessDeleteGroup(id: string): void {
  // 组删除: 子组挂到根, 组内会话 groupId 置 null (M4-SESS-02 不做级联删除)
  for (const g of cache.groups) if (g.parentId === id) g.parentId = null
  for (const p of cache.profiles) if (p.groupId === id) p.groupId = null
  cache.groups = cache.groups.filter((g) => g.id !== id)
  save()
  log('group-delete id=' + id)
}

export function sessSaveProfile(p: Partial<SessionProfile>, password?: string, passphrase?: string, ftpPassword?: string): SessionProfile {
  let cur = p.id ? cache.profiles.find((x) => x.id === p.id) : undefined
  const isNew = !cur
  if (!cur) {
    cur = {
      id: nextId('sess'),
      name: String(p.name ?? '新会话'),
      proto: SESS_PROTOS.includes(p.proto as SessProto) ? (p.proto as SessProto) : 'ssh',
      host: String(p.host ?? ''),
      port: Number(p.port ?? 22),
      username: String(p.username ?? 'root'),
      auth: p.auth === 'key' ? 'key' : 'password',
      groupId: p.groupId ?? null,
      order: typeof p.order === 'number' ? p.order : cache.profiles.length,
      createdAt: Date.now()
    }
    cache.profiles.push(cur)
  } else {
    if (typeof p.name === 'string') cur.name = p.name
    if (SESS_PROTOS.includes(p.proto as SessProto)) cur.proto = p.proto as SessProto
    if (typeof p.host === 'string') cur.host = p.host
    if (p.port !== undefined) cur.port = Number(p.port)
    if (typeof p.username === 'string') cur.username = p.username
    if (p.auth !== undefined) cur.auth = p.auth === 'key' ? 'key' : 'password'
    if (p.keyPath !== undefined) cur.keyPath = p.keyPath
    if (p.favorite !== undefined) cur.favorite = !!p.favorite
    if (p.groupId !== undefined) cur.groupId = p.groupId
    if (typeof p.order === 'number') cur.order = p.order
    if (p.notes !== undefined) cur.notes = p.notes
  }
  /* W30-32 wizard extras: pass through whichever optional fields arrived
     (covers both the create and the update path - the old per-field ifs
     silently dropped every wizard-only field) */
  const EXTRAS: Array<keyof SessionProfile> = [
    'color', 'termType', 'encoding', 'execCmd', 'envStr', 'keepalive',
    'compress', 'autoReconnect', 'jumpProfileId', 'forwardL', 'forwardR', 'baud'
  ]
  for (const k of EXTRAS) {
    const v = p[k]
    if (v !== undefined) {
      ;(cur as unknown as Record<string, unknown>)[k] = v
    }
  }
  cur.secretRef = 'sess:' + cur.id
  if (typeof password === 'string' && password.length > 0) vaultPut(cur.secretRef, password)
  if (typeof passphrase === 'string' && passphrase.length > 0) vaultPut(cur.secretRef + ':pp', passphrase)
  save()
  log((isNew ? 'create ' : 'update ') + 'id=' + cur.id)
  return cur
}

export function sessDeleteProfile(id: string): void {
  const cur = cache.profiles.find((x) => x.id === id)
  if (!cur) return
  cache.profiles = cache.profiles.filter((x) => x.id !== id)
  /* 档案保存的密码、密钥口令和 FTP 密码随档案一起从 vault 删除；没有存的删不到东西 */
  if (cur.secretRef) {
    vaultDelete(cur.secretRef)
    vaultDelete(cur.secretRef + ':pp')
  }
  if (cur.ftp?.secretRef) vaultDelete(cur.ftp.secretRef)
  save()
  log('delete id=' + id)
}

/** 档案在 vault 里存了哪几样凭证。只回答有没有，不带出内容 */
export interface SessSecretKinds {
  password: boolean
  keyPassphrase: boolean
  ftp: boolean
}

export function sessProfileSecretKinds(id: string): SessSecretKinds {
  const cur = cache.profiles.find((x) => x.id === id)
  const kinds: SessSecretKinds = { password: false, keyPassphrase: false, ftp: false }
  if (!cur) return kinds
  const refs = new Set(vaultList().map((x) => x.ref))
  if (cur.secretRef) {
    kinds.password = refs.has(cur.secretRef)
    kinds.keyPassphrase = refs.has(cur.secretRef + ':pp')
  }
  if (cur.ftp?.secretRef) kinds.ftp = refs.has(cur.ftp.secretRef)
  return kinds
}

export function sessGetSecret(id: string): string | null {
  const cur = cache.profiles.find((x) => x.id === id)
  if (!cur || !cur.secretRef) return null
  return vaultGet(cur.secretRef)
}

export function sessMarkUsed(id: string): void {
  const cur = cache.profiles.find((x) => x.id === id)
  if (!cur) return
  cur.lastUsed = Date.now()
  save()
  log('used id=' + id)
}


/* ===== 连接档案 v1：转发规则持久化 ===== */

/** 提取某档案的转发规则（用于 fwd.ts 启动恢复） */
export function sessGetFwdRules(profileId: string): NonNullable<SessionProfile['fwdRules']> {
  const p = cache.profiles.find((x) => x.id === profileId)
  return p?.fwdRules || []
}

/** 按主机匹配档案的转发规则（无 profileId 时用 host 查找） */
export function sessGetFwdRulesByHost(host: string): NonNullable<SessionProfile['fwdRules']> {
  const p = cache.profiles.find((x) => x.host === host)
  return p?.fwdRules || []
}

/** FTP 凭证读取 */
export function sessGetFtpSecret(profileId: string): string | null {
  const p = cache.profiles.find((x) => x.id === profileId)
  if (!p?.ftp?.secretRef) return null
  return vaultGet(p.ftp.secretRef)
}
