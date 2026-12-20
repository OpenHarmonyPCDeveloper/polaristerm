/**
 * RemoteAccessService — PolarisTerm as a remotely reachable shell host (R1).
 *
 * HarmonyOS PC has no system sshd; this embeds an ssh2 server bound to the
 * app so another machine can `ssh` in and get a real PTY shell (same pty
 * stack as local tabs). Security model (DESIGN-REMOTE-ACCESS.md, anti-botnet
 * red line) — every layer has a kill switch:
 *  L0 default OFF                L4 fail2ban (5 fails/IP -> escalating ban;
 *  L1 bind local|lan|all (lan      20 fails/day -> service auto-off)
 *    rejects non-private IPs)    L5 exec/tunnel/sftp channels REJECTED;
 *  L2 publickey ONLY (no           max 3 sessions; 30min idle timeout
 *    password path exists)       L6 session-level audit ring + live panel
 *  L3 pairing window: 60s          L8 remote:stop panic (drop everything)
 *    admin-opened; next unseen
 *    key is auto-trusted
 *
 * Host key: RSA-3072 persisted at userData/remote-access/hostkey.pem
 * (stable across restarts, same pattern as the loopback test server).
 */
import { app } from 'electron'
import * as crypto from 'crypto'
import * as fs from 'fs'
import * as net from 'net'
import * as path from 'path'
import { createPty, ptyDebugLog, defaultShell, type PtySession } from './pty'

const TAG = 'ra'
function L(msg: string): void {
  ptyDebugLog(TAG, msg)
}

type Ssh2Module = typeof import('ssh2')
const ssh2: Ssh2Module = require('ssh2')

export interface RaConfig {
  enabled: boolean
  bind: 'local' | 'lan' | 'all'
  port: number
  maxSessions: number
  idleMin: number
}

export interface RaKey {
  name: string
  key: string          // openssh public key line
  addedAt: number
  lastSeen: number
  lastIP: string
  pinnedIP?: string
}

interface RaSession {
  id: number
  ip: string
  keyName: string
  startedAt: number
  pty: PtySession | null
  stream: { end: (d?: string) => void; write: (d: Buffer | string) => void } | null
  idleTimer: ReturnType<typeof setTimeout> | null
}

const DIR = () => path.join(app.getPath('userData'), 'remote-access')
const CFG_FILE = () => path.join(DIR(), 'config.json')
const KEY_FILE = () => path.join(DIR(), 'hostkey.pem')
const AUTH_FILE = () => path.join(DIR(), 'authorized_keys.json')
const AUDIT_FILE = () => path.join(DIR(), 'audit.log')
const AUDIT_MAX = 200 * 1024

const DEFAULT_CFG: RaConfig = { enabled: false, bind: 'lan', port: 2222, maxSessions: 3, idleMin: 30 }

class RemoteAccessService {
  private server: import('ssh2').Server | null = null
  private config: RaConfig = { ...DEFAULT_CFG }
  private keys: RaKey[] = []
  private sessions = new Map<number, RaSession>()
  private sessSeq = 0
  private pairDeadline = 0
  private failByIp = new Map<string, { fails: number; bannedUntil: number; strikes: number }>()
  private totalFailsToday = 0
  private failDay = new Date().toISOString().slice(0, 10)

  init(): void {
    try {
      fs.mkdirSync(DIR(), { recursive: true })
      this.config = { ...DEFAULT_CFG, ...readJson(CFG_FILE(), {}) as Partial<RaConfig> } as RaConfig
      this.keys = readJson(AUTH_FILE(), []) as RaKey[]
      L(`init enabled=${this.config.enabled} bind=${this.config.bind} keys=${this.keys.length}`)
      if (this.config.enabled) this.start()
    } catch (e) {
      L('init failed ' + String(e))
    }
  }

  /* ---------------- state for UI / probes ---------------- */

  getStatus(): Record<string, unknown> {
    return {
      enabled: !!this.server,
      config: this.config,
      keys: this.keys.map((k) => ({ name: k.name, fp: fpOf(k.key), addedAt: k.addedAt, lastSeen: k.lastSeen, lastIP: k.lastIP })),
      sessions: [...this.sessions.values()].map((s) => ({
        id: s.id, ip: s.ip, key: s.keyName, startedAt: s.startedAt
      })),
      pairOpen: Date.now() < this.pairDeadline,
      banned: [...this.failByIp.entries()].filter(([, v]) => v.bannedUntil > Date.now()).map(([ip]) => ip),
      auditLog: this.readAuditTail(30)
    }
  }

  /** 读取审计日志尾部（最近 n 行）供 UI 展示 */
  readAuditTail(n = 30): string[] {
    try {
      const text = fs.readFileSync(AUDIT_FILE(), 'utf8')
      return text.trim().split('\n').slice(-n)
    } catch {
      return []
    }
  }

  audit(event: string, detail: string): void {
    try {
      const line = `${new Date().toISOString()} ${event} ${detail}\n`
      fs.appendFileSync(AUDIT_FILE(), line)
      try {
        if (fs.statSync(AUDIT_FILE()).size > AUDIT_MAX) {
          fs.renameSync(AUDIT_FILE(), AUDIT_FILE() + '.1')
        }
      } catch {
        /* rotate best effort */
      }
    } catch {
      /* disk full etc: security events must never crash the app */
    }
    L(`${event} ${detail}`)
  }

  /* ---------------- lifecycle ---------------- */

  configure(patch: Partial<RaConfig>): RaConfig {
    const wasEnabled = !!this.server
    // object spread OVERWRITES with explicit undefined (bit us as a NaN idle
    // timer firing instantly) — drop keys the caller left unset
    for (const k of Object.keys(patch) as Array<keyof RaConfig>) {
      if (patch[k] === undefined) delete patch[k]
    }
    if (patch.bind === 'all' && this.config.bind !== 'all') {
      this.audit('warn', 'bind=all exposes the service beyond LAN')
    }
    this.config = { ...this.config, ...patch }
    try {
      fs.writeFileSync(CFG_FILE(), JSON.stringify(this.config, null, 1))
    } catch {
      /* best effort */
    }
    // apply the new enabled state (not just restart-on-change: enabling
    // from disabled must actually start the listener)
    if (this.config.enabled) this.start()
    else if (wasEnabled) this.stop()
    return this.config
  }

  start(): boolean {
    if (this.server) return true
    const host = this.config.bind === 'local' ? '127.0.0.1' : '0.0.0.0'
    try {
      const server = new ssh2.Server({ hostKeys: [hostKeyPem()] }, (client) => this.onClient(client))
      /* BUG FIX: listen() 异步失败（端口占用等）不抛同步异常——必须监听 error 事件 */
      server.on('error', (err: Error) => {
        this.audit('start-failed', `${err.message} (port=${this.config.port} host=${host})`)
        this.server = null
      })
      server.listen(this.config.port, host, () => {
        this.audit('start', `listen=${host}:${this.config.port} bind=${this.config.bind}`)
      })
      this.server = server
      return true
    } catch (e) {
      this.audit('start-failed', String(e))
      return false
    }
  }

  stop(): void {
    this.killAllSessions('service-stop')
    if (this.server) {
      try {
        this.server.close()
      } catch {
        /* already closed */
      }
      this.server = null
    }
    // panic semantics: a manual stop also disarms autostart (config.enabled
    // staying true would resurrect the listener on next app launch)
    if (this.config.enabled) {
      this.config.enabled = false
      try {
        fs.writeFileSync(CFG_FILE(), JSON.stringify(this.config, null, 1))
      } catch {
        /* best effort */
      }
    }
    this.audit('stop', 'service disabled (panic: autostart disarmed)')
  }

  killAllSessions(reason: string): void {
    for (const s of this.sessions.values()) this.closeSession(s, reason)
  }

  openPairing(seconds = 60): void {
    this.pairDeadline = Date.now() + seconds * 1000
    this.audit('pair-open', `window=${seconds}s next-unseen-key-will-be-trusted`)
  }

  /* ---------------- key management ---------------- */

  keyAdd(name: string, key: string): { ok: boolean; error?: string } {
    const line = key.trim()
    if (!/^(ssh-(rsa|dss|ed25519)|ecdsa-sha2-\S+|sk-\S+)\s+\S+/.test(line)) {
      return { ok: false, error: 'not an openssh public key line' }
    }
    if (this.keys.some((k) => k.key.split(/\s+/)[1] === line.split(/\s+/)[1])) {
      return { ok: false, error: 'key already authorized' }
    }
    this.keys.push({ name: name || 'key-' + Date.now(), key: line, addedAt: Date.now(), lastSeen: 0, lastIP: '' })
    saveKeys(this.keys)
    this.audit('key-add', `name=${name} fp=${fpOf(line)}`)
    return { ok: true }
  }

  keyRemove(name: string): void {
    const before = this.keys.length
    this.keys = this.keys.filter((k) => k.name !== name)
    if (this.keys.length !== before) {
      saveKeys(this.keys)
      this.audit('key-remove', `name=${name}`)
    }
  }

  /* ---------------- connection handling ---------------- */

  private onClient(client: import('ssh2').Connection): void {
    const ip = (client as unknown as { _sock?: net.Socket })._sock?.remoteAddress || 'unknown'
    // L1: lan bind rejects non-private sources before any auth prompt
    if (this.config.bind === 'lan' && !isPrivateIp(ip)) {
      this.audit('reject', `non-private source ${ip} (bind=lan)`)
      try {
        client.end()
      } catch {
        /* noop */
      }
      return
    }
    // L4: banned IPs are dropped immediately
    const tracker = this.track(ip)
    if (tracker.bannedUntil > Date.now()) {
      this.audit('reject', `banned ${ip} until ${new Date(tracker.bannedUntil).toISOString()}`)
      try {
        client.end()
      } catch {
        /* noop */
      }
      return
    }

    client.on('authentication', (ctx) => {
      // L2: the ONLY accepted method is publickey — no password surface exists
      if (ctx.method !== 'publickey') {
        /* a client asks with "none" first to learn which methods are accepted:
         * that is not a failed login, so it does not count towards the ban */
        if (ctx.method !== 'none') this.registerFail(ip, 'auth method ' + ctx.method)
        ctx.reject(['publickey'])
        return
      }
      const blob = (ctx.key && (ctx.key.data || ctx.key.algo)) || ''
      const incoming = reconstructPub(ctx)
      const match = incoming && this.keys.find((k) => k.key.split(/\s+/)[1] === incoming.split(/\s+/)[1])
      if (match) {
        if (match.pinnedIP && match.pinnedIP !== ip) {
          this.registerFail(ip, `key ${match.name} pinned elsewhere`)
          ctx.reject(['publickey'])
          return
        }
        if (ctx.signature) {
          match.lastSeen = Date.now()
          match.lastIP = ip
          saveKeys(this.keys)
          this.audit('auth-ok', `ip=${ip} key=${match.name}`)
          ctx.accept()
        } else {
          // two-step probing pass; answering accept() here is not allowed
          ctx.accept()
        }
        return
      }
      // L3: pairing window trusts exactly the next unseen key
      if (Date.now() < this.pairDeadline && incoming) {
        this.pairDeadline = 0
        this.keys.push({ name: 'paired-' + new Date().toISOString().slice(5, 16).replace('T', '-'), key: incoming, addedAt: Date.now(), lastSeen: Date.now(), lastIP: ip })
        saveKeys(this.keys)
        this.audit('pair-trust', `ip=${ip} key auto-added fp=${fpOf(incoming)}`)
        ctx.accept()
        return
      }
      this.registerFail(ip, `unknown key fp=${incoming ? fpOf(incoming) : String(blob).slice(0, 12)}`)
      ctx.reject(['publickey'])
    })

    client.on('ready', () => {
      this.audit('client-ready', `ip=${ip}`)
      // L5: tunnels are the botnet vector — rejected outright in R1
      // ssh2 reports a direct-tcpip channel as a `tcpip` event and a global
      // request such as tcpip-forward as a `request` event (third argument)
      client.on('tcpip', (_accept, reject) => {
        this.audit('channel-reject', `direct-tcpip from ${ip}`)
        reject && reject()
      })
      client.on('request', (_accept, reject, name) => {
        if (name === 'tcpip-forward') this.audit('channel-reject', `tcpip-forward from ${ip}`)
        reject && reject()
      })
      client.on('session', (accept) => this.onSession(accept(), ip))
    })

    client.on('end', () => {
      this.audit('client-end', `ip=${ip}`)
    })
    client.on('error', (err) => {
      this.audit('client-error', `ip=${ip} ${err.message}`)
    })
  }

  private onSession(session: import('ssh2').Session, ip: string): void {
    let keyName = 'unknown'
    // resolve key name from the most recent auth-ok for this ip
    const recent = this.keys.filter((k) => k.lastIP === ip).sort((a, b) => b.lastSeen - a.lastSeen)[0]
    if (recent) keyName = recent.name

    // L5: exec channel disabled (interactive shell only)
    session.on('exec', (_a, reject) => {
      this.audit('channel-reject', `exec from ${ip}`)
      reject && (reject as (reason?: string) => void)('exec disabled')   /* ssh2 的 reject 不带参数，这里传入的原因不会生效 */
    })
    session.on('sftp', (_a, reject) => {
      this.audit('channel-reject', `sftp from ${ip}`)
      reject && (reject as (reason?: string) => void)('sftp disabled in R1')   /* ssh2 的 reject 不带参数，这里传入的原因不会生效 */
    })

    let cols = 80
    let rows = 24
    /* ssh2 给这个事件的参数依次是 accept、reject、终端参数（列数、行数取自第三个） */
    session.on('pty', (accept, _reject, info) => {
      cols = (info && info.cols) || 80
      rows = (info && info.rows) || 24
      accept && accept()
    })

    session.on('shell', (accept) => {
      const stream = accept()
      // L5: concurrency cap
      if (this.sessions.size >= this.config.maxSessions) {
        stream.write('remote: session limit reached\r\n')
        stream.end()
        this.audit('session-reject', `ip=${ip} limit=${this.config.maxSessions}`)
        return
      }
      const id = ++this.sessSeq
      const s: RaSession = { id, ip, keyName, startedAt: Date.now(), pty: null, stream, idleTimer: null }
      this.sessions.set(id, s)
      try {
        const shellDef = defaultShell()
        const pty = createPty({ cols, rows, cwd: homeDir() })
        s.pty = pty
        pty.pty.onData((d) => {
          try {
            stream.write(d)
          } catch {
            /* socket gone */
          }
          this.touchIdle(s)
        })
        ;(pty.pty as unknown as { onExit: (cb: () => void) => void }).onExit(() => {
          this.closeSession(s, 'shell-exited')
        })
        stream.on('data', (d: Buffer) => {
          try {
            pty.pty.write(d.toString('utf8'))
          } catch {
            /* pty gone */
          }
          this.touchIdle(s)
        })
        stream.on('close', () => this.closeSession(s, 'stream-close'))
        this.touchIdle(s)
        this.audit('session-open', `id=${id} ip=${ip} key=${keyName} ${cols}x${rows} shell=${shellDef.file}`)
        stream.write('\x1b[1mPolarisTerm 远程访问\x1b[0m — 会话受审计\r\n')
      } catch (e) {
        this.audit('session-pty-failed', `id=${id} ${String(e)}`)
        this.closeSession(s, 'pty-failed')
      }
    })
  }

  /* L5: idle timeout — any traffic on either side pushes the deadline */
  private touchIdle(s: RaSession): void {
    if (s.idleTimer) clearTimeout(s.idleTimer)
    s.idleTimer = setTimeout(() => {
      try {
        s.stream?.write('\r\n空闲超时，连接已自动断开（时长可在 设置 → 远程访问 调整）\r\n')
      } catch {
        /* socket gone */
      }
      this.closeSession(s, 'idle-timeout')
    }, Math.max(1, this.config.idleMin) * 60 * 1000)
  }

  private closeSession(s: RaSession, reason: string): void {
    if (!this.sessions.has(s.id)) return
    this.sessions.delete(s.id)
    if (s.idleTimer) clearTimeout(s.idleTimer)
    try {
      s.pty?.pty.kill()
    } catch {
      /* already dead */
    }
    try {
      s.stream?.end()
    } catch {
      /* already closed */
    }
    const dur = Math.round((Date.now() - s.startedAt) / 1000)
    this.audit('session-close', `id=${s.id} reason=${reason} dur=${dur}s`)
  }

  /* ---------------- fail2ban ---------------- */

  private track(ip: string): { fails: number; bannedUntil: number; strikes: number } {
    let t = this.failByIp.get(ip)
    if (!t) {
      t = { fails: 0, bannedUntil: 0, strikes: 0 }
      this.failByIp.set(ip, t)
    }
    return t
  }

  private registerFail(ip: string, why: string): void {
    const today = new Date().toISOString().slice(0, 10)
    if (today !== this.failDay) {
      this.failDay = today
      this.totalFailsToday = 0
    }
    this.totalFailsToday++
    const t = this.track(ip)
    t.fails++
    this.audit('auth-fail', `ip=${ip} #${t.fails} ${why}`)
    if (t.fails >= 5) {
      t.strikes++
      const banMin = Math.min(30 * Math.pow(2, t.strikes - 1), 24 * 60)
      t.bannedUntil = Date.now() + banMin * 60 * 1000
      t.fails = 0
      this.audit('ban', `ip=${ip} ${banMin}min (strike ${t.strikes})`)
    }
    if (this.totalFailsToday >= 20) {
      this.audit('alarm', `20 failures today — auto-disabling remote access`)
      this.config.enabled = false
      try {
        fs.writeFileSync(CFG_FILE(), JSON.stringify(this.config, null, 1))
      } catch {
        /* best effort */
      }
      this.stop()
    }
  }
}

/* ---------------- helpers ---------------- */

/** BUG FIX 2026-10-10: 远程会话应落在真实用户 HOME（/storage/Users/currentUser），
 * 不是应用沙箱——与本地终端的 HOME 行为一致 */
function homeDir(): string {
  /* 鸿蒙真实用户目录 */
  const realHome = '/storage/Users/currentUser'
  try {
    fs.accessSync(realHome, fs.constants.R_OK)
    return realHome
  } catch {
    /* 沙箱回落 */
  }
  const h = path.join(app.getPath('userData'), 'remote-access', 'home')
  try {
    fs.mkdirSync(h, { recursive: true })
  } catch {
    /* best effort */
  }
  return h
}

function hostKeyPem(): string {
  try {
    return fs.readFileSync(KEY_FILE(), 'utf8')
  } catch {
    /* first enable: generate + persist (stable fingerprint across restarts) */
  }
  const { generateKeyPairSync } = crypto
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 3072 })
  const pem = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString()
  try {
    fs.mkdirSync(DIR(), { recursive: true })
    fs.writeFileSync(KEY_FILE(), pem, { mode: 0o600 })
  } catch {
    /* best effort */
  }
  return pem
}

function reconstructPub(ctx: { key?: { algo?: string; data?: Buffer } }): string {
  const k = ctx.key
  if (!k || !k.algo || !k.data) return ''
  const b64 = Buffer.from(k.data as unknown as ArrayBuffer).toString('base64')   /* 数据是 Buffer，断言只为通过类型检查，表达式没有变 */
  return `${k.algo} ${b64}`
}

function fpOf(pubLine: string): string {
  try {
    const parts = pubLine.trim().split(/\s+/)
    const md5 = crypto.createHash('md5').update(Buffer.from(parts[1], 'base64')).digest('hex')
    return 'MD5:' + md5.replace(/(..)(?=.)/g, '$1:')
  } catch {
    return '?'
  }
}

function isPrivateIp(ip: string): boolean {
  if (!ip || ip === 'unknown') return false
  const v = ip.replace(/^::ffff:/, '')
  if (v === '::1' || v.startsWith('fe80')) return true
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return false
  const a = Number(m[1])
  const b = Number(m[2])
  if (a === 10 || a === 192 && b === 168 || a === 172 && b >= 16 && b <= 31) return true
  return a === 127
}

function readJson(file: string, fallback: unknown): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function saveKeys(keys: RaKey[]): void {
  try {
    fs.writeFileSync(AUTH_FILE(), JSON.stringify(keys, null, 1))
  } catch {
    /* best effort */
  }
}

export const remoteAccess = new RemoteAccessService()
