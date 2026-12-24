/**
 * SSH session management (M2).
 *
 * Sessions share the local-pty IPC surface: renderer writes/resizes/kills by
 * the same session id through the same channels, and output arrives on the
 * same `pty:data` / `pty:exit` push channels. index.ts dispatches by kind.
 *
 * Loopback test server: `ssh:create` with host "2222" (numeric sentinel, IME
 * friendly for E2E) or "__loopback__" lazily starts an ssh2 server bound to
 * 127.0.0.1 (ephemeral port, throwaway host key, credentials 1000/"" or
 * test/test, echo-shell). Production builds only reach it if a user literally
 * types one of those sentinels as the host; no listener exists otherwise.
 */
import * as fs from 'fs'
import * as os from 'os'
import * as net from 'net'
import * as path from 'path'
import { app, BrowserWindow } from 'electron'
import Zmodem from 'zmodem.js'
import { keysReadPriv } from './keys'
import { getVaultAgent } from './ssh-agent'
import { BaseAgent } from 'ssh2'
import { reconnectOptions, sshEndAction } from './sshEnd'
import { hostKeyAlgo } from './ssh-hostkey'

/* minimal structural types for the zmodem.js offer/session surface we use */
type ZmodemOffer = {
  get_details?: () => { name?: string }
  on: {
    (evt: 'input', fn: (buf: Uint8Array) => void): void
    (evt: string, fn: (arg?: unknown) => void): void
  }
  accept: () => void
}
type ZmodemSession = {
  type?: string
  on: {
    (evt: 'offer', fn: (xfer: ZmodemOffer) => void): void
    (evt: string, fn: (arg?: unknown) => void): void
  }
  start: () => Promise<unknown>
}
type ZmodemSendOffer = {
  name: string
  size: number
  mtime: number
  files_remaining: number
  bytes_remaining: number
  mode: number
}
type ZmodemSendXfer = {
  send: (p: Uint8Array) => void
  end: (p: Uint8Array) => Promise<unknown>
}
type ZmodemSendSession = {
  send_offer: (o: ZmodemSendOffer) => Promise<ZmodemSendXfer>
  close: () => Promise<unknown>
}
import { ptyDebugLog } from './pty'

/* eslint-disable @typescript-eslint/no-require-imports */
type Ssh2Module = typeof import('ssh2')
const ssh2: Ssh2Module = require('ssh2')


/** P0-GBK：按会话字符集解码接收数据（默认 UTF-8；TextDecoder 依赖 full-icu，缺失时回退） */
function sshDecode(session: { charset?: string }, d: Buffer): string {
  if (session.charset === 'gbk') {
    try { return new TextDecoder('gbk').decode(d) } catch { /* 无 icu 回退 utf8 */ }
  }
  return d.toString('utf8')
}

export interface SshSession {
  id: number
  kind: 'ssh'
  client: import('ssh2').Client
  stream: import('ssh2').ClientChannel | null
  sftp: import('ssh2').SFTPWrapper | null
  label: string
  onData: (chunk: string) => void
  onEnd: (code: number) => void
  /* P0-GBK（2026-10-20）：网络设备常见 GBK 输出——'gbk' 时接收向转码后走原 UTF-8 通道 */
  charset?: string
  /* M4-SSH-02/03: original connect opts (for auto-reconnect) + state */
  origin?: ConnectOpts
  /* F3 send direction: files staged for the next `rz` on the remote */
  zmPending?: Array<{ name: string; bytes: Buffer }>
  reconnect?: { attempts: number; timer: NodeJS.Timeout | null; stopped: boolean }
  onStatus?: (state: string, attempt: number) => void
}

export interface ConnectOpts {
  host: string
  port: number
  username: string
  password: string
  /* G1/C23 private-key auth: keyName resolves under userData/keys/ main-side;
     the renderer never sees key file contents or paths */
  keyName?: string
  keyPassphrase?: string
  cols: number
  rows: number
  keepaliveInterval: number /* 0 = off; ms */
  jump?: { host: string; port: number; username: string; password: string }
  /* C24: ssh2 zlib compression */
  compress?: boolean
  /* C25: execute a command instead of an interactive shell; keepOpen = don't
     close the session when the command finishes */
  remoteCommand?: string
  /* SFTP v3: 仅文件传输会话——ready 后不开 shell/pty，供 SFTP 直连 */
  headless?: boolean
  keepOpen?: boolean
  /* C26: environment variables to inject into the remote session */
  setEnv?: Record<string, string>
  /* W32: terminal type advertised in the pty request (default xterm-256color) */
  termType?: string
  onData: (chunk: string) => void
  onEnd: (code: number) => void
  onStatus?: (state: string, attempt: number) => void
  /* 重连的记录（已试的次数、定时器、是否已停止）：重连的每一次尝试沿用同一份，次数才会在几次之后用完。
     带着它的连接就是一次重连的尝试（见 sshEnd.ts） */
  reconnectState?: SshSession['reconnect']
}

export function sshKeysDir(): string {
  return path.join(app.getPath('userData'), 'keys')
}

export function sshReadKey(keyName: string): { ok: boolean; pem?: string; error?: string } {
  const safe = String(keyName || '').replace(/[/\\]/g, '_').replace(/^\.+/, '_')
  try {
    /* v2 key storage: transparent decrypt (+ legacy plaintext migration) */
    const pem = keysReadPriv(safe)
    if (!pem || !pem.includes('PRIVATE KEY')) throw new Error('not a private key file')
    return { ok: true, pem }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

let nextId = 100000

export function sshLog(tag: string, detail?: unknown): void {
  ptyDebugLog(tag, detail)
}

function sendToast(text: string): void {
  try {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('plugin:toast', text)
  } catch {
    /* window gone */
  }
}

function dbgPath(): string {
  try {
    return path.join(os.tmpdir(), 'pty-debug.log')
  } catch {
    return 'pty-debug.log'
  }
}

/* ---------------- loopback test server ---------------- */

let loopbackServer: import('ssh2').Server | null = null
let loopbackPort = 0
let loopbackStarting: Promise<number> | null = null

/* 回环测试服务的 SFTP 回复用的状态码（SSH_FXP_STATUS）。ssh2 没有导出这组常量，它的 status() 只接受数字 */
const SFTP_OK = 0
const SFTP_EOF = 1
const SFTP_NO_SUCH_FILE = 2
const SFTP_FAILURE = 4

/* persisted host key: known_hosts (T22) needs a fingerprint that is stable
   across app restarts; a throwaway key would look like a rotation */
function loopbackHostKeyPem(): string {
  const file = path.join(app.getPath('userData'), 'loopback-hostkey.pem')
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    /* first boot: generate + persist */
  }
  const { generateKeyPairSync } = require('crypto')
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const pem = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString()
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, pem)
  } catch {
    /* best effort */
  }
  return pem
}

/* test hook: simulate a server-side key rotation (mismatch path, T22.6) */
export function loopbackRotateHostKey(): void {
  const file = path.join(app.getPath('userData'), 'loopback-hostkey.pem')
  try {
    fs.rmSync(file, { force: true })
    sshLog('[kh] loopback-key-rotated')
  } catch {
    sshLog('[kh] loopback-key-rotate-failed')
  }
}

function ensureLoopbackServer(): Promise<number> {
  if (loopbackServer && loopbackPort) return Promise.resolve(loopbackPort)
  if (loopbackStarting) return loopbackStarting
  loopbackStarting = new Promise((resolve, reject) => {
    try {
      const hostKey = loopbackHostKeyPem()
      loopbackServer = new ssh2.Server({ hostKeys: [hostKey] }, (client) => {
        client.on('authentication', (ctx) => {
          // E2E fills fields through the device IME, where letters/underscores
          // get mangled (pinyin composition). Numeric sentinels survive IME:
          // user "1000" + empty password, or the original test/test pair.
          const u = ctx.username
          const ok = ctx.method === 'password' && (u === '1000' || u === 'test') && (ctx.password === '' || ctx.password === 'test')
          if (ok) ctx.accept()
          else ctx.reject(['password'])
        })
        client.on('ready', () => {
          /* direct-tcpip (local -L forwarding target): pipe the channel to
             the requested local destination (M5 port-forward E2E loop).
             ssh2 reports this channel as a `tcpip` event */
          client.on('tcpip', (accept, _reject, info) => {
            sshLog('[ssh] srv direct-tcpip dest=' + info.destIP + ':' + info.destPort)
            const chan = accept()
            const dest = net.connect(info.destPort, info.destIP, () => {
              sshLog('[ssh] srv fwd-connected dest=' + info.destIP + ':' + info.destPort)
            })
            chan.pipe(dest)
            dest.pipe(chan)
            const bye = () => {
              try { chan.close() } catch { /* noop */ }
              try { dest.destroy() } catch { /* noop */ }
            }
            chan.on('close', bye)
            dest.on('close', bye)
            dest.on('error', () => {
              sshLog('[ssh] srv fwd-error dest=' + info.destIP + ':' + info.destPort)
              bye()
            })
          })
          /* tcpip-forward (-R): server-side listener; each inbound connection
             is delivered to the client as a forwarded-tcpip channel. ssh2
             reports global requests as `request` events (the request name is
             the third argument). The listener is keyed by the address and
             port the client asked for, which is also what it matches inbound
             connections by. It closes when the client cancels the request,
             asks again for the same port, or disconnects */
          const remoteListeners = new Map<string, net.Server>()
          const closeRemote = (key: string): boolean => {
            const listener = remoteListeners.get(key)
            if (!listener) return false
            remoteListeners.delete(key)
            try { listener.close() } catch { /* noop */ }
            return true
          }
          client.on('request', (accept, reject, name, info) => {
            const key = info.bindAddr + ':' + info.bindPort
            if (name === 'cancel-tcpip-forward') {
              sshLog('[ssh] srv tcpip-forward-cancel addr=' + info.bindAddr + ' port=' + info.bindPort)
              if (closeRemote(key)) accept && accept()
              else reject && reject()
              return
            }
            if (name !== 'tcpip-forward') {
              reject && reject()
              return
            }
            closeRemote(key)
            let settled = false
            const server = net.createServer((sock) => {
              client.forwardOut(info.bindAddr, info.bindPort, sock.remoteAddress || '127.0.0.1', sock.remotePort || 0, (err, chan) => {
                if (err) {
                  sshLog('[ssh] srv tcpip-forward-out failed ' + String(err))
                  sock.destroy()
                  return
                }
                sshLog('[ssh] srv rconn port=' + info.bindPort)
                chan.pipe(sock)
                sock.pipe(chan)
                const bye = () => {
                  try { chan.close() } catch { /* noop */ }
                  try { sock.destroy() } catch { /* noop */ }
                }
                chan.on('close', bye)
                sock.on('close', bye)
                chan.on('error', bye)
                sock.on('error', bye)
              })
            })
            server.on('error', (err) => {
              sshLog('[ssh] srv tcpip-forward failed addr=' + info.bindAddr + ' port=' + info.bindPort + ' ' + String(err))
              if (settled) return
              settled = true
              reject && reject()
            })
            /* listens on the loopback interface only, whatever address was asked for */
            server.listen(info.bindPort, '127.0.0.1', () => {
              if (settled) return
              settled = true
              remoteListeners.set(key, server)
              sshLog('[ssh] srv tcpip-forward addr=' + info.bindAddr + ' port=' + info.bindPort + ' bound=' + (server.address() as net.AddressInfo).port)
              accept && accept((server.address() as net.AddressInfo).port)
            })
          })
          client.on('close', () => {
            remoteListeners.forEach((listener) => {
              try { listener.close() } catch { /* noop */ }
            })
            remoteListeners.clear()
          })
          client.on('session', (accept) => {
            const session = accept()
            session.on('sftp', (acceptSftp) => {
              /* full local-FS-backed SFTP subsystem (T20 dual-pane E2E) */
              sshLog('[ssh] srv sftp-subsystem')
              const respond = acceptSftp()
              respond.on('error', (err: Error) => sshLog('[ssh] srv sftp-error ' + String(err)))
              const testDir = os.tmpdir()
              let dirEntries: Array<{ filename: string }> = []
              let dirPath = testDir
              /* open file handles: handle-string -> { fd, path } */
              const fileHandles = new Map<string, number>()
              let hSeq = 0
              /* 属性里的 mode 带文件类型位（客户端靠它区分目录和文件） */
              const attrsOf = (st: fs.Stats) => ({
                mode: st.mode,
                uid: st.uid,
                gid: st.gid,
                size: st.size,
                atime: Math.floor(st.atimeMs / 1000),
                mtime: Math.floor(st.mtimeMs / 1000)
              })
              respond.on('OPENDIR', (reqid: number, path: string) => {
                sshLog('[ssh] srv OPENDIR reqid=' + reqid + ' path=' + path)
                try {
                  dirPath = path || testDir
                  dirEntries = fs.readdirSync(dirPath).map((f) => ({ filename: f }))
                  respond.handle(reqid, Buffer.from('d1'))
                } catch (err) {
                  sshLog('[ssh] srv OPENDIR failed ' + String(err))
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('READDIR', (reqid: number) => {
                if (dirEntries.length === 0) {
                  respond.status(reqid, SFTP_EOF)
                  return
                }
                const list: import('ssh2').FileEntry[] = dirEntries.map((e) => {
                  const attrs = { mode: 0o100644, uid: 0, gid: 0, size: 1, atime: 0, mtime: 0 }
                  try {
                    Object.assign(attrs, attrsOf(fs.statSync(dirPath + '/' + e.filename)))
                  } catch {
                    /* 取不到属性的条目按普通文件列出 */
                  }
                  return { filename: e.filename, longname: e.filename, attrs }
                })
                dirEntries = []
                respond.name(reqid, list)
              })
              respond.on('STAT', (reqid: number, path: string) => {
                try {
                  respond.attrs(reqid, attrsOf(fs.statSync(path)))
                } catch {
                  respond.status(reqid, SFTP_NO_SUCH_FILE)
                }
              })
              respond.on('MKDIR', (reqid: number, path: string) => {
                try {
                  fs.mkdirSync(path)
                  respond.status(reqid, SFTP_OK)
                } catch {
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('RMDIR', (reqid: number, path: string) => {
                try {
                  fs.rmdirSync(path)
                  respond.status(reqid, SFTP_OK)
                } catch {
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('REMOVE', (reqid: number, path: string) => {
                try {
                  fs.rmSync(path, { force: true })
                  respond.status(reqid, SFTP_OK)
                } catch {
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('RENAME', (reqid: number, oldPath: string, newPath: string) => {
                try {
                  fs.renameSync(oldPath, newPath)
                  respond.status(reqid, SFTP_OK)
                } catch {
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('SETSTAT', (reqid: number, path: string, attrs: { mode?: number }) => {
                try {
                  if (typeof attrs?.mode === 'number') fs.chmodSync(path, attrs.mode & 0o7777)
                  respond.status(reqid, SFTP_OK)
                } catch {
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('OPEN', (reqid: number, filename: string, pflags: number) => {
                sshLog('[ssh] srv OPEN reqid=' + reqid + ' path=' + filename + ' pflags=0x' + pflags.toString(16))
                try {
                  let flags = 'r'
                  const W = (pflags & 0x2) !== 0
                  const A = (pflags & 0x8) !== 0
                  const C = (pflags & 0x10) !== 0
                  const T = (pflags & 0x20) !== 0
                  if (W && A) flags = 'a'
                  else if (W && C && T) flags = 'w'
                  else if (W && C) flags = 'wx'
                  else if (W) flags = 'r+'
                  const fd = fs.openSync(filename, flags)
                  const h = 'f' + ++hSeq
                  fileHandles.set(h, fd)
                  respond.handle(reqid, Buffer.from(h))
                } catch (err) {
                  sshLog('[ssh] srv OPEN failed ' + String(err))
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('READ', (reqid: number, handle: Buffer, offset: number, len: number) => {
                const fd = fileHandles.get(handle.toString())
                if (fd === undefined) {
                  respond.status(reqid, SFTP_FAILURE)
                  return
                }
                try {
                  const buf = Buffer.alloc(len)
                  const n = fs.readSync(fd, buf, 0, len, offset)
                  if (n === 0) respond.status(reqid, SFTP_EOF)
                  else respond.data(reqid, buf.subarray(0, n))
                } catch {
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('WRITE', (reqid: number, handle: Buffer, offset: number, data: Buffer) => {
                const fd = fileHandles.get(handle.toString())
                if (fd === undefined) {
                  respond.status(reqid, SFTP_FAILURE)
                  return
                }
                try {
                  fs.writeSync(fd, data, 0, data.length, offset)
                  respond.status(reqid, SFTP_OK)
                } catch {
                  respond.status(reqid, SFTP_FAILURE)
                }
              })
              respond.on('CLOSE', (reqid: number, handle: Buffer) => {
                const key = handle.toString()
                const fd = fileHandles.get(key)
                if (fd !== undefined) {
                  fileHandles.delete(key)
                  try {
                    fs.closeSync(fd)
                  } catch {
                    /* already closed */
                  }
                }
                respond.status(reqid, SFTP_OK)
              })
            })
            session.on('pty', (accept) => accept())
            session.on('shell', (accept) => {
              const stream = accept()
              stream.write('SSH-E2E-BANNER-OK\r\ntype anything, it echoes; `exit` closes\r\n')
              stream.on('data', (d: Buffer) => {
                const text = d.toString()
                if (/^exit\r?$/.test(text) || text === 'exit') {
                  stream.end('bye\r\n')
                  return
                }
                stream.write(text)
              })
            })
          })
        })
      })
      loopbackServer.listen(0, '127.0.0.1', () => {
        const addr = loopbackServer?.address() as { port: number } | null
        loopbackPort = addr?.port ?? 0
        sshLog('[ssh] loopback listening port=' + loopbackPort)
        resolve(loopbackPort)
      })
      loopbackServer.on('error', (err: Error) => {
        sshLog('[ssh] loopback error ' + String(err))
        loopbackStarting = null
        reject(err)
      })
    } catch (err) {
      loopbackStarting = null
      sshLog('[ssh] loopback init-failed ' + String(err))
      reject(err as Error)
    }
  })
  return loopbackStarting
}

/* ---------------- known_hosts (T22.5-7) ---------------- */

export interface KhEntry {
  key: string /* '__loopback__' or 'host' or 'host:port' */
  algo: string /* 密钥的类型，取自主机公钥的开头，例如 ssh-ed25519、ssh-rsa */
  fp: string /* SHA256 base64 (no prefix) */
  ts: number
}

let khFile = ''
let khCache: KhEntry[] = []
let khReqSeq = 0
const khWaiters = new Map<number, { verify: (ok: boolean) => void; key: string; algo: string; fp: string }>()

export function khInit(): void {
  khFile = path.join(app.getPath('userData'), 'known_hosts.json')
  try {
    khCache = JSON.parse(fs.readFileSync(khFile, 'utf8')) || []
  } catch {
    khCache = []
  }
  sshLog('[kh] loaded n=' + khCache.length)
}

function khSave(): void {
  try {
    fs.mkdirSync(path.dirname(khFile), { recursive: true })
    fs.writeFileSync(khFile, JSON.stringify(khCache), 'utf8')
  } catch {
    /* best effort */
  }
}

export function khList(): KhEntry[] {
  return khCache
}

export function khDelete(key: string): void {
  khCache = khCache.filter((e) => e.key !== key)
  khSave()
  sshLog('[kh] delete key=' + key + ' left=' + khCache.length)
}

export function khAnswer(reqId: number, ok: boolean): void {
  const w = khWaiters.get(reqId)
  if (!w) return
  khWaiters.delete(reqId)
  sshLog('[kh] answer req=' + reqId + ' ok=' + (ok ? 1 : 0))
  if (ok) {
    khCache = khCache.filter((e) => e.key !== w.key)
    khCache.push({ key: w.key, algo: w.algo, fp: w.fp, ts: Date.now() })
    khSave()
    sshLog('[kh] saved key=' + w.key)
  }
  try {
    w.verify(ok)
  } catch {
    /* connection may already be gone */
  }
}

/* ---------------- client connect ---------------- */

export function connectSsh(opts: ConnectOpts): Promise<SshSession> {
  return new Promise((resolve, reject) => {
    const start = async (): Promise<void> => {
      let host = opts.host
      let port = opts.port || 22
      let username = opts.username
      let password = opts.password
      // "2222" is the IME-safe numeric sentinel for the loopback test server
      // (underscores/letters get mangled by the device IME during E2E fill).
      if (host === '__loopback__' || host === '2222') {
        port = await ensureLoopbackServer()
        host = '127.0.0.1'
        username = '1000'
        password = ''
      }
      const client = new ssh2.Client()
      const session: SshSession = {
        id: ++nextId,
        kind: 'ssh',
        client,
        stream: null,
        sftp: null,
        label: username + '@' + host + ':' + port,
        onData: opts.onData,
        onEnd: opts.onEnd,
        origin: opts,
        reconnect: opts.reconnectState || { attempts: 0, timer: null, stopped: false },
        onStatus: opts.onStatus
      }
      /* M4-SSH-01 jump chain: connect over the jumphost's direct-tcpip channel */
      let sock: import('net').Socket | undefined
      const dial = async (): Promise<void> => {
        if (!opts.jump) return
        const jh = opts.jump
        let jHost = jh.host
        let jPort = jh.port || 22
        if (jh.host === '__loopback__' || jh.host === '2222') {
          jPort = await ensureLoopbackServer()
          jHost = '127.0.0.1'
        }
        await new Promise<void>((res, rej) => {
          const jc = new ssh2.Client()
          const t = setTimeout(() => rej(new Error('jumphost connect timeout')), 15000)
          jc.on('ready', () => {
            jc.forwardOut('127.0.0.1', 0, host, port, (err, chan) => {
              clearTimeout(t)
              if (err || !chan) {
                rej(err ?? new Error('jumphost forward failed'))
                return
              }
              sshLog('[ssh] jump-ready via ' + jHost + ':' + jPort + ' -> ' + host + ':' + port + ' id=' + session.id)
              sock = chan as unknown as import('net').Socket
              res()
            })
          })
          jc.on('error', (e) => { clearTimeout(t); rej(e) })
          jc.connect({ host: jHost, port: jPort, username: jh.username, password: jh.password, readyTimeout: 15000 })
        })
      }
      try {
        await dial()
      } catch (e) {
        /* 标明是跳板机这一步没有连上（而不是目标主机）：界面据此提示检查跳板机 */
        throw new Error('跳板机连接失败：' + String((e as Error)?.message ?? e))
      }
      let settled = false
      let ended = false
      let askArmed = false
      /* 连上过（远程开出了终端）；远程的终端自己退出了（exit、Ctrl+D）。会话结束时据此决定要不要重连（sshEnd.ts） */
      let connected = false
      let exited = false
      const retry = !!opts.reconnectState
      const fail = (msg: string): void => {
        if (settled) return
        settled = true
        try { client.end() } catch { /* noop */ }
        reject(new Error(msg))
      }
      let failTimer = setTimeout(() => fail('ssh connect timeout (10s)'), 10000)
      /* a first-connect fingerprint confirm may wait for the user: re-arm to
         65s (must outlive the 30s kh ask-timeout) */
      const armAskTimer = (): void => {
        if (askArmed) return
        askArmed = true
        clearTimeout(failTimer)
        failTimer = setTimeout(() => fail('ssh connect timeout (65s, hostkey confirm)'), 65000)
      }
      /* single-shot end notification: stream 'close' is unreliable when the
         client force-drops the socket (sshClose), connection 'close' always fires.
         连上过之后断线才自动重连；终端自己退出的、第一次连接就没有连上的，不重连（sshEnd.ts） */
      const endOnce = (code: number): void => {
        if (ended) return
        ended = true
        sshLog('[ssh] closed id=' + session.id)
        const rc = session.reconnect
        const action = sshEndAction({ connected, exited, stopped: !rc || rc.stopped, retry })
        if (action === 'nothing') return
        if (action === 'reconnect') { scheduleReconnect(session); return /* keep the session object alive; onEnd is NOT fired yet */ }
        session.onEnd(code)
      }
      client
        .on('ready', () => {
          sshLog('[ssh] connected ' + session.label)
          /* SFTP v3 headless: 不开 shell——会话只作 SFTP 通道（无终端标签） */
          if (opts.headless) {
            clearTimeout(failTimer)
            connected = true
            if (!settled) { settled = true; resolve(session) }
            return
          }
          /* C25: remoteCommand set -> exec instead of shell; C26: setEnv
             passes environment variables (server must AcceptEnv them) */
          const shellOpts: Record<string, unknown> = {
            cols: opts.cols,
            rows: opts.rows,
            term: (opts.termType as string) || 'xterm-256color',
            ...(opts.setEnv && Object.keys(opts.setEnv).length ? { env: opts.setEnv } : {})
          }
          if (opts.remoteCommand) {
            sshLog('[ssh] exec mode cmd=' + opts.remoteCommand.slice(0, 60) + ' env=' + Object.keys(opts.setEnv || {}).length)
            client.exec(opts.remoteCommand, shellOpts, (err, stream) => {
              if (err) {
                clearTimeout(failTimer)
                if (!settled) { settled = true; reject(err) }
                return
              }
              /* C25: exec mode is a one-shot pipeline (no zmodem/pty resize);
                 keepOpen delays the end until the user closes the tab */
              session.stream = stream
              stream.on('data', (d: Buffer) => {
                session.onData(sshDecode(session, d))
              })
              stream.on('close', (code: number | null) => {
                sshLog('[ssh] exec-done code=' + code)
                if (opts.keepOpen) {
                  session.onData('\r\n\x1b[90m[命令已结束，exit=' + (code ?? '?') + '。关闭标签断开连接]\x1b[0m\r\n')
                  return /* keep the session alive for reading */
                }
                clearTimeout(failTimer)
                if (settled) { session.onEnd(code ?? 0); return }
                settled = true
                resolve(session)
                /* deliver the end after the renderer has mounted the pane */
                setTimeout(() => session.onEnd(code ?? 0), 300)
              })
              stream.stderr?.on('data', (d: Buffer) => {
                session.onData(sshDecode(session, d))
              })
              connected = true
              clearTimeout(failTimer)
              if (!settled) { settled = true; resolve(session) }
            })
            return
          }
          client.shell(shellOpts, (err, stream) => {
            if (err) {
              clearTimeout(failTimer)
              if (!settled) { settled = true; reject(err) }
              return
            }
            session.stream = stream
            /* 远程的终端报告了退出状态（exit、Ctrl+D）：会话结束了，不是断线。被信号结束的不算 */
            stream.on('exit', (_code: number | null | undefined, signal: string | null | undefined) => { exited = !signal })
            let first = true
            /* F3: zmodem receive (remote `sz`) - a Sentry inspects every
               chunk; non-zmodem bytes pass through to the terminal as before
               (utf8), zmodem frames drive a receive session that lands files
               in userData/recv. The zmodem path itself is binary-clean. */
            const zmSentry = new Zmodem.Sentry({
              to_terminal: (octets: number[]) => {
                if (first) { first = false; sshLog('[ssh] data-start id=' + session.id) }
                session.onData(Buffer.from(octets).toString('utf8'))
              },
              sender: (octets: number[]) => {
                try { stream.write(Buffer.from(octets)) } catch { /* stream gone */ }
              },
              on_retract: () => { sshLog('[zm] retract') },
              on_detect: (detection: { confirm: () => ZmodemSession; get_session_role: () => string }) => {
                sshLog('[zm] detect role=' + detection.get_session_role())
                if (detection.get_session_role() !== 'receive') {
                  /* not a receive offer: fall through to the send branch below */
                } else {
                const zs = detection.confirm()
                const recvDir = path.join(app.getPath('userData'), 'recv')
                try { fs.mkdirSync(recvDir, { recursive: true }) } catch { /* exists */ }
                zs.on('offer', (xfer: ZmodemOffer) => {
                  const details = (xfer.get_details && xfer.get_details()) || {}
                  const name = String(details.name || 'zmodem-file').replace(/[/\\]/g, '_')
                  const parts: Buffer[] = []
                  xfer.on('input', (buf: Uint8Array) => parts.push(Buffer.from(buf)))
                  xfer.on('complete', () => {
                    const blob = Buffer.concat(parts)
                    try {
                      fs.writeFileSync(path.join(recvDir, name), blob)
                      sshLog('[zm] saved name=' + name + ' bytes=' + blob.length)
                      sendToast('ZMODEM 已接收 ' + name + '（' + blob.length + 'B）')
                    } catch (err) {
                      sshLog('[zm] save-failed ' + String((err as Error).message || err))
                    }
                  })
                  xfer.accept()
                  sendToast('ZMODEM 接收中：' + name)
                })
                void zs.start().then(() => {
                  sshLog('[zm] session ended')
                }, (err: unknown) => {
                  sshLog('[zm] session-err ' + String((err as Error)?.message || err))
                })
                return
                }
              /* F3 send direction: the remote ran `rz` (ZRINIT seen). If files
                 were staged (zm:send), drive a send session through the
                 confirmed detection; otherwise let the bytes pass through. */
              if (session.zmPending && session.zmPending.length) {
                const zs = detection.confirm() as unknown as ZmodemSendSession
                const queue = session.zmPending
                session.zmPending = []
                sshLog('[zm] send-start files=' + queue.length)
                sendToast('ZMODEM 发送中：' + queue.length + ' 个文件')
                const total = queue.reduce((n, f) => n + f.bytes.length, 0)
                void (async () => {
                  try {
                    let sent = 0
                    for (let i = 0; i < queue.length; i++) {
                      const f = queue[i]
                      const xfer = await zs.send_offer({
                        name: f.name,
                        size: f.bytes.length,
                        mtime: Math.floor(Date.now() / 1000),
                        files_remaining: queue.length - i,
                        bytes_remaining: total - sent,
                        mode: 0o644
                      })
                      await xfer.end(new Uint8Array(f.bytes))
                      sent += f.bytes.length
                      sshLog('[zm] sent name=' + f.name + ' bytes=' + f.bytes.length)
                    }
                    await zs.close()
                    sshLog('[zm] send-done')
                    sendToast('ZMODEM 发送完成（' + queue.length + ' 个文件）')
                  } catch (err) {
                    sshLog('[zm] send-err ' + String((err as Error)?.message || err))
                    sendToast('ZMODEM 发送失败')
                  }
                })()
              }
              }
            })
            stream.on('data', (d: Buffer) => {
              try {
                zmSentry.consume(d)
              } catch (err) {
                /* sentry parse noise must never kill the terminal feed */
                sshLog('[zm] consume-err ' + String((err as Error)?.message || err))
                session.onData(sshDecode(session, d))
              }
            })
            stream.on('close', () => endOnce(0))
            connected = true
            clearTimeout(failTimer)
            if (!settled) { settled = true; resolve(session) }
          })
        })
        .on('error', (err) => {
          clearTimeout(failTimer)
          sshLog('[ssh] error ' + session.label + ' ' + String(err))
          if (!settled) { settled = true; reject(err) }
        })
        .on('close', () => {
          clearTimeout(failTimer)
          if (settled) endOnce(0)
          else {
            settled = true
            reject(new Error('ssh closed before ready'))
          }
        })
        .connect({
          host,
          port,
          sock,
          username,
          /* 用密钥登录、没有填密码时不把空密码交给连接库：它先试密码再试密钥，空密码会让服务器多记一次失败的登录。
             不带密钥名称时照旧传下去（回环测试服务用空密码登录） */
          ...(opts.keyName && !password ? {} : { password }),

          /* G1/C23: keyName set -> private-key auth (password stays as a
             fallback some servers want after the key);
             B4: when key auth is available, also offer the vault agent so
             passphrase-protected keys sign without prompting */
          ...(opts.keyName
            ? (() => {
                const k = sshReadKey(opts.keyName as string)
                if (!k.ok) { sshLog('[ssh] key-read-failed ' + (k.error || '')); }
                return k.ok
                  ? { privateKey: k.pem, passphrase: opts.keyPassphrase || undefined, agent: getVaultAgent() }
                  : { agent: getVaultAgent() }
              })()
            : (() => {
                const a = getVaultAgent()
                /* diagnostic: does the runtime instanceof check (ssh2's
                 * isAgent) see our subclass in the flattened bundle? */
                sshLog('[ssh] auth-agent attached=' + (a instanceof BaseAgent))
                return { agent: a }
              })()),
          tryKeyboard: false,
          /* C24: ssh2 zlib@openssh.com compression */
          compress: !!opts.compress,
          /* M4-SSH-02: configurable keepalive; countMax=3 = three consecutive
             missed keepalives declare the connection dead (spec wording) */
          keepaliveInterval: opts.keepaliveInterval > 0 ? opts.keepaliveInterval : 0,
          keepaliveCountMax: 3,
          /* long enough for an interactive first-connect fingerprint confirm
             (T22); genuine failures die on socket errors, not this timer */
          readyTimeout: 45000,
          /* T22 known_hosts: return undefined + async verify() so the
             renderer can confirm first-connect fingerprints interactively */
          hostVerifier: (key: Buffer, verify: (ok: boolean) => void) => {
            const crypto = require('crypto') as typeof import('crypto')
            const fp = crypto.createHash('sha256').update(key).digest('base64')
            const algo = hostKeyAlgo(key)
            const khKey = host === '127.0.0.1' ? '__loopback__' : port === 22 ? host : host + ':' + port
            const entry = khCache.find((e) => e.key === khKey)
            if (entry && entry.fp === fp) {
              /* 指纹对得上：记录里的算法写成这次看到的密钥类型 */
              if (algo && entry.algo !== algo) {
                entry.algo = algo
                khSave()
              }
              sshLog('[kh] accept key=' + khKey)
              verify(true)
              return
            }
            /* the loopback sshd is OUR embedded test server - its key is
               generated by us and rotated freely, so auto-trust + persist
               (fresh installs used to wedge every loopback e2e on the ask) */
            if (khKey === '__loopback__') {
              khCache = khCache.filter((e) => e.key !== khKey)
              khCache.push({ key: khKey, algo, fp, ts: Date.now() })
              khSave()
              sshLog('[kh] auto-trust loopback')
              verify(true)
              return
            }
            if (entry) {
              /* mismatch is fatal and must NOT be overridable from the dialog */
              sshLog('[kh] MISMATCH key=' + khKey + ' known=' + entry.fp.slice(0, 12) + ' got=' + fp.slice(0, 12))
              verify(false)
              return
            }
            const reqId = ++khReqSeq
            khWaiters.set(reqId, { verify, key: khKey, algo, fp })
            armAskTimer()
            sshLog('[kh] ask req=' + reqId + ' key=' + khKey + ' fp=SHA256:' + fp.slice(0, 16))
            const { BrowserWindow } = require('electron') as typeof import('electron')
            for (const w of BrowserWindow.getAllWindows()) {
              try {
                w.webContents.send('ssh:hostkey', reqId, host, port, 'SHA256:' + fp)
              } catch {
                /* window may be closing */
              }
            }
            /* renderer never answered (crashed/tab closed): fail closed */
            setTimeout(() => {
              if (khWaiters.has(reqId)) {
                khWaiters.delete(reqId)
                sshLog('[kh] ask-timeout req=' + reqId)
                try {
                  verify(false)
                } catch {
                  /* gone */
                }
              }
            }, 30000)
          }
        })
    }
    start().catch(reject)
  })
}

export function sshWrite(s: SshSession, data: string): void {
  s.stream?.write(data)
}

export function sshResize(s: SshSession, cols: number, rows: number): void {
  try {
    s.stream?.setWindow(rows, cols, 0, 0)
  } catch { /* stream may be gone */ }
}

export function sshClose(s: SshSession): void {
  if (s.reconnect) s.reconnect.stopped = true
  if (s.reconnect?.timer) clearTimeout(s.reconnect.timer)
  try { s.stream?.end() } catch { /* noop */ }
  try { s.client.end() } catch { /* noop */ }
}

/* ---------------- M4-SSH-03 reconnect engine ---------------- */

const MAX_ATTEMPTS = 5

function scheduleReconnect(session: SshSession): void {
  const rc = session.reconnect
  if (!rc || rc.stopped) return
  if (rc.attempts >= MAX_ATTEMPTS) {
    sshLog('[ssh] reconnect-gave-up id=' + session.id + ' attempts=' + rc.attempts)
    session.onStatus?.('failed', rc.attempts)
    session.onEnd(1)
    return
  }
  rc.attempts++
  const delay = Math.pow(2, rc.attempts - 1) * 1000 /* 1/2/4/8s */
  sshLog('[ssh] reconnect id=' + session.id + ' attempt=' + rc.attempts + ' in=' + delay + 'ms')
  session.onStatus?.('reconnecting', rc.attempts)
  rc.timer = setTimeout(() => {
    /* 这一次尝试没有连上：失败的原因只记进日志，下一次尝试由这次尝试的连接结束时安排 */
    void reconnectNow(session).catch((e: unknown) => {
      sshLog('[ssh] reconnect-attempt-failed id=' + session.id + ' ' + String((e as Error)?.message ?? e))
    })
  }, delay)
}

export async function reconnectNow(session: SshSession): Promise<boolean> {
  const rc = session.reconnect
  const origin = session.origin
  if (!rc || !origin) return false
  if (rc.timer) { clearTimeout(rc.timer); rc.timer = null }
  try { session.client.end() } catch { /* already dead */ }
  const fresh = await connectSsh(reconnectOptions(origin, session, rc))
  /* adopt the fresh connection into the SAME session id so the renderer's
     ptyId keeps working unchanged */
  session.client = fresh.client
  session.stream = fresh.stream
  session.sftp = null
  session.label = fresh.label
  /* carry over the reconnect bookkeeping */
  fresh.reconnect = rc
  fresh.origin = origin
  fresh.id = session.id
  /* replace the map entry callers hold: callers re-set sessions.set, but the
     object identity they captured is `session` - swap fields, keep shell */
  sshLog('[ssh] reconnected id=' + session.id + ' (was attempt ' + rc.attempts + ')')
  session.onStatus?.('reconnected', rc.attempts)
  rc.attempts = 0
  return true
}

export function sshReconnectStop(s: SshSession): void {
  if (s.reconnect) {
    s.reconnect.stopped = true
    if (s.reconnect.timer) clearTimeout(s.reconnect.timer)
  }
}

/* memoized SFTP channel for the dual-pane (T20) */
export function ensureSftp(s: SshSession): Promise<import('ssh2').SFTPWrapper> {
  if (s.sftp) return Promise.resolve(s.sftp)
  return new Promise((resolve, reject) => {
    s.client.sftp((err, sftp) => {
      if (err) reject(err)
      else {
        s.sftp = sftp
        resolve(sftp)
      }
    })
  })
}

export function sftpList(s: SshSession, dir: string): Promise<Array<{ name: string; dir: boolean; size: number }>> {
  return new Promise((resolve, reject) => {
    /* watchdog: a stalled sftp subsystem handshake must not hang the dialog */
    let done = false
    const watchdog = setTimeout(() => {
      if (done) return
      done = true
      sshLog('[sftp] timeout dir=' + dir)
      reject(new Error('sftp list timeout (8s)'))
    }, 8000)
    const ok = (v: Array<{ name: string; dir: boolean; size: number }>): void => {
      if (done) return
      done = true
      clearTimeout(watchdog)
      resolve(v)
    }
    const fail = (e: Error): void => {
      if (done) return
      done = true
      clearTimeout(watchdog)
      reject(e)
    }
    const doList = (sftp: import('ssh2').SFTPWrapper): void => {
      sftp.readdir(dir, (err, list) => {
        if (err) { sshLog('[sftp] list-failed ' + dir + ' ' + String(err)); fail(err); return }
        const entries = (list as Array<{ filename: string; attrs: { mode: number; size: number } }>).map((e) => ({
          name: e.filename,
          dir: !!(e.attrs.mode & 0o040000),
          size: e.attrs.size ?? 0
        }))
        sshLog('[sftp] list path=' + dir + ' entries=' + entries.length)
        ok(entries)
      })
    }
    if (!s.sftp) {
      s.client.sftp((err, sftp) => {
        if (err) { sshLog('[sftp] open-failed ' + String(err)); fail(err); return }
        s.sftp = sftp
        doList(sftp)
      })
    } else {
      doList(s.sftp)
    }
  })
}

export function dbg(): string {
  return dbgPath()
}
