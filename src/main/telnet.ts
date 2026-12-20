/**
 * M5 Telnet client (RFC 854). Reuses the shared session IPC surface: the
 * renderer writes/resizes/kills by session id through the same channels and
 * output arrives on `pty:data` - index.ts dispatches by kind.
 *
 * Negotiation is deliberately minimal: accept ECHO/SGA/BINARY from the
 * server, answer WILL NAWS and push window size whenever the pane resizes.
 * Loopback test server: `telnet:create` with the numeric sentinel host
 * "3333" lazily starts a local echo server (banner + echo, like the ssh one).
 */
import * as net from 'net'
import { ptyDebugLog } from './pty'

/* ---------------- RFC2217 serial-over-telnet (M5) ---------------- */

const COM_PORT = 44

export interface SerialConfig {
  baud: number
  dataSize: number /* 5-8 */
  parity: number /* 0 none, 1 odd, 2 even */
  stopBits: number /* 1 or 2 */
}

function serialSetCmds(cfg: SerialConfig): Buffer[] {
  const be = (n: number): number[] => {
    const b = Buffer.alloc(4)
    b.writeUInt32BE(n)
    return [...b]
  }
  return [
    Buffer.from([IAC, SB, COM_PORT, 1, ...be(cfg.baud), IAC, SE]),
    Buffer.from([IAC, SB, COM_PORT, 2, cfg.dataSize, IAC, SE]),
    Buffer.from([IAC, SB, COM_PORT, 3, cfg.parity, IAC, SE]),
    Buffer.from([IAC, SB, COM_PORT, 4, cfg.stopBits, IAC, SE])
  ]
}

export interface SerialSession {
  id: number
  kind: 'telnet' /* serial rides the telnet session shape */
  socket: net.Socket
  label: string
  onData: (chunk: string) => void
  onEnd: (code: number) => void
  cols: number
  rows: number
  iacBuf: Buffer
  serial: SerialConfig
}

export interface TelnetSession {
  id: number
  kind: 'telnet'
  socket: net.Socket
  label: string
  onData: (chunk: string) => void
  onEnd: (code: number) => void
  cols: number
  rows: number
  /** pending partial IAC sequence across chunk boundaries */
  iacBuf: Buffer
}

let nextTelnetId = 200000

export function telnetLog(msg: string): void {
  ptyDebugLog('telnet', msg)
}

/* ---------------- loopback test server ---------------- */

let lbServer: net.Server | null = null
let lbPort = 0
let lbStarting: Promise<number> | null = null

function ensureTelnetLoopback(): Promise<number> {
  if (lbServer && lbPort) return Promise.resolve(lbPort)
  if (lbStarting) return lbStarting
  lbStarting = new Promise((resolve, reject) => {
    try {
      lbServer = net.createServer((sock) => {
        /* ask the client for NAWS, then verify the window it pushes back */
        sock.write(Buffer.from([IAC, DO, 31]))
        sock.write('TELNET-E2E-BANNER-OK\r\ntype anything, it echoes; `exit` closes\r\n')
        sock.on('data', (d: Buffer) => {
          /* IAC SB NAWS w-hi w-lo h-hi h-lo IAC SE */
          const bin = d.toString('binary')
          const mm = /\xff\xfa\x1f(.)(.)(.)(.)\xff\xf0/s.exec(bin)
          if (mm) {
            const cols = mm[1].charCodeAt(0) * 256 + mm[2].charCodeAt(0)
            const rows = mm[3].charCodeAt(0) * 256 + mm[4].charCodeAt(0)
            telnetLog(`srv-naws-received cols=${cols} rows=${rows}`)
          }
          const t = d.toString()
          if (/^exit\r?\n?$/.test(t.trim())) {
            sock.end('bye\r\n')
            return
          }
          sock.write(t)
        })
      })
      lbServer.listen(0, '127.0.0.1', () => {
        lbPort = (lbServer!.address() as net.AddressInfo).port
        telnetLog(`loopback listening port=${lbPort}`)
        resolve(lbPort)
      })
      lbServer.on('error', (err) => {
        lbStarting = null
        reject(err)
      })
    } catch (err) {
      lbStarting = null
      reject(err as Error)
    }
  })
  return lbStarting
}

let serServer: net.Server | null = null
let serPort = 0
let serStarting: Promise<number> | null = null

function ensureSerialLoopback(): Promise<number> {
  if (serServer && serPort) return Promise.resolve(serPort)
  if (serStarting) return serStarting
  serStarting = new Promise((resolve, reject) => {
    try {
      serServer = net.createServer((sock) => {
        sock.write('SERIAL-E2E-BANNER-OK' + String.fromCharCode(13, 10))
        sock.on('data', (d: Buffer) => {
          /* parse RFC2217 SET commands and echo the negotiated params once */
          const bin = d.toString('binary')
          const mm = /ÿú,(....)ÿð/s.exec(bin)
          if (mm) {
            const baud = ((mm[1].charCodeAt(0) << 24) | (mm[1].charCodeAt(1) << 16) | (mm[1].charCodeAt(2) << 8) | mm[1].charCodeAt(3)) >>> 0
            telnetLog(`srv-serial-params baud=${baud}`)
          }
          const t = d.toString()
          if (/^exit\r?\n?$/.test(t.trim())) {
          sock.end('bye' + String.fromCharCode(13, 10))
            return
          }
          sock.write(t)
        })
      })
      serServer.listen(0, '127.0.0.1', () => {
        serPort = (serServer!.address() as net.AddressInfo).port
        telnetLog(`serial-loopback port=${serPort}`)
        resolve(serPort)
      })
      serServer.on('error', (err) => {
        serStarting = null
        reject(err)
      })
    } catch (err) {
      serStarting = null
      reject(err as Error)
    }
  })
  return serStarting
}

/* ---------------- client ---------------- */

const IAC = 255
const DONT = 254
const DO = 253
const WONT = 252
const WILL = 251
const SB = 250
const SE = 240

function nawsPayload(cols: number, rows: number): Buffer {
  const b = Buffer.alloc(9)
  b[0] = IAC
  b[1] = SB
  b[2] = 31 /* NAWS */
  b[3] = (cols >> 8) & 0xff
  b[4] = cols & 0xff
  b[5] = (rows >> 8) & 0xff
  b[6] = rows & 0xff
  b[7] = IAC
  b[8] = SE
  return b
}

export function telnetWrite(s: TelnetSession, data: string): void {
  if (!s.socket.destroyed) s.socket.write(data)
}

export function telnetResize(s: TelnetSession, cols: number, rows: number): void {
  s.cols = cols
  s.rows = rows
  try {
    s.socket.write(nawsPayload(cols, rows))
    telnetLog(`naws id=${s.id} cols=${cols} rows=${rows}`)
  } catch {
    /* socket may be gone */
  }
}

export function telnetClose(s: TelnetSession): void {
  try {
    s.socket.end()
  } catch {
    /* noop */
  }
  try {
    s.socket.destroy()
  } catch {
    /* noop */
  }
}

/**
 * Strip/respond-to IAC sequences. Returns the printable payload.
 * Handles commands split across chunks via s.iacBuf.
 */
/* 数据泵注册表：绕开对象属性 rewire 在打包时被优化的坑 */
const telnetPumps = new Map<number, (chunk: string) => void>()
export function telnetSetPump(id: number, fn: (chunk: string) => void): void { telnetPumps.set(id, fn) }
export function telnetClearPump(id: number): void { telnetPumps.delete(id) }

function feed(s: TelnetSession, chunk: Buffer): string {
  let buf = Buffer.concat([s.iacBuf, chunk])
  s.iacBuf = Buffer.alloc(0)
  const out: number[] = []
  let i = 0
  while (i < buf.length) {
    const b = buf[i]
    if (b !== IAC) {
      out.push(b)
      i++
      continue
    }
    if (i + 1 >= buf.length) {
      /* dangling IAC - wait for more */
      s.iacBuf = buf.subarray(i)
      break
    }
    const cmd = buf[i + 1]
    if (cmd === IAC) {
      out.push(IAC) /* escaped 0xFF */
      i += 2
      continue
    }
    if (cmd === SB) {
      const se = buf.indexOf(SE, i + 2)
      if (se < 0) {
        s.iacBuf = buf.subarray(i)
        break
      }
      telnetLog(`sub-negotiate id=${s.id} opt=${buf[i + 2]}`)
      i = se + 1
      continue
    }
    if (cmd === WILL || cmd === WONT || cmd === DO || cmd === DONT) {
      if (i + 2 >= buf.length) {
        s.iacBuf = buf.subarray(i)
        break
      }
      const opt = buf[i + 2]
      const resp: number[] = [IAC]
      if (cmd === WILL) {
        /* accept ECHO(1) SGA(3) BINARY(0); refuse the rest */
        if (opt === 1 || opt === 3 || opt === 0) resp.push(DO)
        else resp.push(DONT)
      } else if (cmd === DO) {
        if (opt === 31) {
          /* NAWS: agree + push size */
          resp.push(WILL)
          s.socket.write(Buffer.from(resp))
          s.socket.write(nawsPayload(s.cols, s.rows))
          telnetLog(`negotiate id=${s.id} naws-on cols=${s.cols} rows=${s.rows}`)
          i += 3
          continue
        }
        resp.push(WONT)
      } else {
        i += 3
        continue /* WONT/DONT need no answer */
      }
      resp.push(opt)
      s.socket.write(Buffer.from(resp))
      telnetLog(`negotiate id=${s.id} cmd=${cmd} opt=${opt} -> ${resp[1]}`)
      i += 3
      continue
    }
    /* 2-byte commands (AYT/GA/...) - skip */
    i += 2
  }
  return Buffer.from(out).toString('utf8')
}

export function connectSerial(opts: {
  host: string
  port: number
  serial: SerialConfig
  onData: (chunk: string) => void
  onEnd: (code: number) => void
}): Promise<SerialSession> {
  return new Promise((resolve, reject) => {
    const start = async (): Promise<void> => {
      let host = opts.host
      let port = opts.port || 2217
      if (host === '4444') {
        port = await ensureSerialLoopback()
        host = '127.0.0.1'
      }
      const session: SerialSession = {
        id: ++nextTelnetId,
        kind: 'telnet',
        socket: null as unknown as net.Socket,
        label: `serial://${host}:${port}`,
        onData: opts.onData,
        onEnd: opts.onEnd,
        cols: 80,
        rows: 24,
        iacBuf: Buffer.alloc(0),
        serial: opts.serial
      }
      let settled = false
      let firstData = true
      const failTimer = setTimeout(() => {
        if (settled) return
        settled = true
        try { session.socket?.destroy() } catch { /* noop */ }
        reject(new Error('serial connect timeout (10s)'))
      }, 10000)
      let ended = false
      const endOnce = (code: number): void => {
        if (ended) return
        ended = true
        telnetLog(`serial-closed id=${session.id}`)
        session.onEnd(code)
      }
      const sock = net.connect({ host, port }, () => {
        clearTimeout(failTimer)
        if (!settled) {
          settled = true
          telnetLog(`serial-connected ${session.label} id=${session.id}`)
          /* push RFC2217 SET commands right after connect */
          for (const b of serialSetCmds(opts.serial)) sock.write(b)
          telnetLog(`serial-set id=${session.id} baud=${opts.serial.baud} data=${opts.serial.dataSize} parity=${opts.serial.parity} stop=${opts.serial.stopBits}`)
          resolve(session)
        }
      })
      session.socket = sock
      sock.on('data', (d: Buffer) => {
        const payload = feed(session as unknown as TelnetSession, d)
        if (firstData && payload) {
          firstData = false
          telnetLog(`serial-data-start id=${session.id} len=${payload.length}`)
        }
        const __pumpS = telnetPumps.get(session.id)
        if (payload && __pumpS) __pumpS(payload)
      })
      sock.on('close', () => {
        clearTimeout(failTimer)
        if (settled) endOnce(0)
        else {
          settled = true
          reject(new Error('serial closed before connect'))
        }
      })
      sock.on('error', (err) => {
        clearTimeout(failTimer)
        telnetLog(`serial-error ${session.label} ${String(err)}`)
        if (!settled) {
          settled = true
          reject(err)
        }
      })
    }
    start().catch(reject)
  })
}

export function connectTelnet(opts: {
  host: string
  port: number
  cols: number
  rows: number
  onData: (chunk: string) => void
  onEnd: (code: number) => void
}): Promise<TelnetSession> {
  return new Promise((resolve, reject) => {
    const start = async (): Promise<void> => {
      let host = opts.host
      let port = opts.port || 23
      if (host === '3333') {
        /* IME-safe numeric sentinel for the loopback test server */
        port = await ensureTelnetLoopback()
        host = '127.0.0.1'
      }
      const session: TelnetSession = {
        id: ++nextTelnetId,
        kind: 'telnet',
        socket: null as unknown as net.Socket,
        label: `telnet://${host}:${port}`,
        onData: opts.onData,
        onEnd: opts.onEnd,
        cols: opts.cols,
        rows: opts.rows,
        iacBuf: Buffer.alloc(0)
      }
      let settled = false
      const failTimer = setTimeout(() => {
        if (settled) return
        settled = true
        try {
          session.socket?.destroy()
        } catch {
          /* noop */
        }
        reject(new Error('telnet connect timeout (10s)'))
      }, 10000)
      let ended = false
      const endOnce = (code: number): void => {
        if (ended) return
        ended = true
        telnetLog(`closed id=${session.id}`)
        telnetPumps.delete(session.id)
        session.onEnd(code)
      }
      let firstData = true
      const sock = net.connect({ host, port }, () => {
        clearTimeout(failTimer)
        if (!settled) {
          settled = true
          telnetLog(`connected ${session.label} id=${session.id}`)
          resolve(session)
        }
      })
      session.socket = sock
      sock.on('data', (d: Buffer) => {
        const payload = feed(session, d)
        const __pump = telnetPumps.get(session.id)
        if (payload && __pump) __pump(payload)
        if (firstData && payload) {
          firstData = false
          telnetLog(`data-start id=${session.id} len=${payload.length}`)
        }
      })
      sock.on('close', () => {
        clearTimeout(failTimer)
        if (settled) endOnce(0)
        else {
          settled = true
          reject(new Error('telnet closed before connect'))
        }
      })
      sock.on('error', (err) => {
        clearTimeout(failTimer)
        telnetLog(`error ${session.label} ${String(err)}`)
        if (!settled) {
          settled = true
          reject(err)
        }
      })
    }
    start().catch(reject)
  })
}
