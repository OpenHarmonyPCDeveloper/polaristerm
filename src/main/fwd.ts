/**
 * M5 端口转发: -L local forwards bound to an active ssh session.
 * Each rule listens locally and pipes every accepted connection through a
 * direct-tcpip channel of that session (ssh2 openssh_forwardOut).
 * [fwd] 埋点供 E2E；selftest() runs the whole loop INSIDE main (loopback
 * sshd + echo listener) so the UI-level first-connect wedge never applies.
 */
import * as net from 'net'
import type { Client } from 'ssh2'
import { ptyDebugLog } from './pty'

function log(m: string): void {
  ptyDebugLog('fwd', m)
}

export interface FwdRule {
  id: number
  localPort: number
  destHost: string
  destPort: number
  enabled: boolean
  conns: number
  bytes: number
  /* 扩展：-R 远程转发的远端监听端口；kind 标识规则类型（缺省 = 本地 -L） */
  remotePort?: number
  kind?: 'remote' | 'socks' | 'local'
}

interface RuleInternals {
  rule: FwdRule
  server: net.Server
  client: Client
}

const rules = new Map<number, RuleInternals>()
let nextId = 1

export function fwdList(): FwdRule[] {
  return [...rules.values()].map((r) => r.rule)
}

export function fwdAdd(client: Client, localPort: number, destHost: string, destPort: number): FwdRule {
  fwdRemoveByPort(localPort)
  const rule: FwdRule = { id: nextId++, localPort, destHost, destPort, kind: 'local', enabled: true, conns: 0, bytes: 0 }
  const server = net.createServer((sock) => {
    rule.conns++
    const open = (client as unknown as {
      forwardOut?: (srcIP: string, srcPort: number, dstIP: string, dstPort: number, cb: (err?: Error, chan?: net.Socket) => void) => void
    }).forwardOut
    if (typeof open !== 'function') {
      log(`error id=${rule.id} no-forward-out`)
      sock.destroy()
      return
    }
    open.call(client, '127.0.0.1', 0, destHost, destPort, (err, chan) => {
      if (err || !chan) {
        log(`conn-failed id=${rule.id} ${String(err)}`)
        sock.destroy()
        return
      }
      log(`conn id=${rule.id} -> ${destHost}:${destPort}`)
      sock.pipe(chan)
      chan.pipe(sock)
      const tally = (d: Buffer | string): void => {
        rule.bytes += typeof d === 'string' ? Buffer.byteLength(d) : d.length
      }
      sock.on('data', tally)
      chan.on('data', tally)
      const bye = () => {
        try { sock.destroy() } catch { /* noop */ }
        try { chan.destroy() } catch { /* noop */ }
      }
      sock.on('close', bye)
      chan.on('close', bye)
      chan.on('error', bye)
    })
  })
  server.listen(localPort, '127.0.0.1')
  rules.set(rule.id, { rule, server, client })
  log(`add id=${rule.id} 127.0.0.1:${localPort} -> ${destHost}:${destPort}`)
  return rule
}

export function fwdRemove(id: number): void {
  const r = rules.get(id)
  if (!r) return
  try {
    r.server.close()
  } catch {
    /* noop */
  }
  rules.delete(id)
  log(`remove id=${id} port=${r.rule.localPort}`)
}

function fwdRemoveByPort(localPort: number): void {
  rules.forEach((r) => {
    if (r.rule.localPort === localPort) fwdRemove(r.rule.id)
  })
}

/* ---------------- -R remote forward ---------------- */

/**
 * -R: ask the server to listen on remotePort; inbound connections arrive as
 * forwarded-tcpip channels on THIS client and are piped to the local
 * destHost:destPort. One -R per client+remotePort (tracked in a WeakMap).
 */
const remoteFwds = new WeakMap<Client, Map<number, { destHost: string; destPort: number; conns: number; bytes: number }>>()

export function fwdAddRemote(client: Client, remotePort: number, destHost: string, destPort: number, bindAddr = '127.0.0.1'): FwdRule {
  let per = remoteFwds.get(client)
  if (!per) {
    per = new Map()
    remoteFwds.set(client, per)
  }
  /* 连接数与字节数记在规则本身上（转发列表里显示的就是规则上的这两个数） */
  const rule: FwdRule = { id: nextId++, localPort: 0, remotePort, destHost, destPort, kind: 'remote', enabled: true, conns: 0, bytes: 0 }
  fwdRemoveRemote(client, remotePort)
  per.set(remotePort, rule)
  const c = client as unknown as {
    forwardIn?: (bindAddr: string, remotePort: number, cb: (err?: Error) => void) => void
    on: (ev: string, fn: (info: { destIP?: string; destPort?: number; srcIP?: string; srcPort?: number }, accept: () => import('ssh2').ClientChannel, reject: (r?: string) => void) => void) => Client
  }
  /* ssh2 Client 端入站转发事件是 'tcp connection'（'tcpip' 是 Server 端），
     签名 (info, accept, reject)；且 forwardIn 的 bindAddr 必须与入站 destIP 一致，
     否则 _forwarding 注册表 key 不匹配 → 通道被静默丢弃（2026-10-28 实测） */
  c.on('tcp connection', (info, accept, _reject) => {
    const cfg = per!.get(info.destPort ?? remotePort)
    if (!cfg) { log(`rtcpip no-cfg dest=${info.destIP}:${info.destPort}`); return }
    cfg.conns++
    const chan = accept()
    log(`rconn port=${remotePort} -> ${cfg.destHost}:${cfg.destPort}`)
    const dest = net.connect(cfg.destPort, cfg.destHost)
    const tally = (d: Buffer | string): void => {
      cfg.bytes += typeof d === 'string' ? Buffer.byteLength(d) : d.length
    }
    chan.on('data', tally)
    dest.on('data', tally)
    chan.pipe(dest)
    dest.pipe(chan)
    const bye = () => {
      try { chan.close() } catch { /* noop */ }
      try { dest.destroy() } catch { /* noop */ }
    }
    chan.on('close', bye)
    dest.on('close', bye)
    dest.on('error', bye)
  })
  c.forwardIn?.(bindAddr, remotePort, (err?: Error) => {
    if (err) log(`radd-failed port=${remotePort} ${String(err)}`)
    else log(`radd port=${remotePort} -> ${destHost}:${destPort}`)
  })
  /* 入册使其可列出/可移除（server 字段复用为假服务器：close 即 unforward） */
  rules.set(rule.id, {
    rule,
    server: {
      close: () => {
        fwdRemoveRemote(client, remotePort, bindAddr)
      },
    } as unknown as import('net').Server,
    client,
  })
  return rule
}

export function fwdRemoveRemote(client: Client, remotePort: number, bindAddr = '127.0.0.1'): void {
  const per = remoteFwds.get(client)
  if (!per || !per.has(remotePort)) return
  const c = client as unknown as { unforwardIn?: (addr: string, port: number) => void }
  try {
    c.unforwardIn?.(bindAddr, remotePort)
  } catch {
    /* noop */
  }
  per.delete(remotePort)
  log(`rremove port=${remotePort}`)
}

/* ---------------- SOCKS5 dynamic forward ---------------- */

type ForwardOut = (srcIP: string, srcPort: number, dstIP: string, dstPort: number, cb: (err?: Error, chan?: net.Socket) => void) => void

function clientForwardOut(client: Client): ForwardOut | null {
  const c = client as unknown as { forwardOut?: ForwardOut }
  return typeof c.forwardOut === 'function' ? c.forwardOut.bind(client) : null
}

export function fwdAddSocks(client: Client, localPort: number): FwdRule {
  fwdRemoveByPort(localPort)
  const rule: FwdRule = { id: nextId++, localPort, destHost: 'socks5', destPort: 0, kind: 'socks', enabled: true, conns: 0, bytes: 0 }
  const forwardOut = clientForwardOut(client)
  const server = net.createServer((sock) => {
    rule.conns++
    let buf = Buffer.alloc(0)
    let chan: net.Socket | null = null
    let greeted = false
    const fail = () => {
      try { sock.destroy() } catch { /* noop */ }
      if (chan) { try { chan.destroy() } catch { /* noop */ } }
    }
    const tally = (d: Buffer | string): void => {
      rule.bytes += typeof d === 'string' ? Buffer.byteLength(d) : d.length
    }
    sock.on('data', (d0: Buffer) => {
      tally(d0)
      if (chan) return
      buf = Buffer.concat([buf, d0])
      /* greeting 只处理一次：CONNECT 请求同样以 0x05 开头，
         无状态位时第二个 data 事件会把 CMD 误当 NMETHODS 再剥 3 字节（实测挂死根因） */
      if (!greeted) {
        if (buf.length >= 2 && buf[0] === 5) {
          const n = buf[1]
          if (buf.length < 2 + n) return
          if (!sock.write(Buffer.from([5, 0]))) return /* no-auth */
          greeted = true
          buf = buf.subarray(2 + n)
        } else {
          fail()
          return
        }
      }
      /* request: VER CMD RSV ATYP ADDR PORT */
      if (buf.length >= 4 && buf[0] === 5 && buf[1] === 1) {
        const atyp = buf[3]
        let host = ''
        let off = 4
        if (atyp === 1 && buf.length >= 10) {
          host = `${buf[4]}.${buf[5]}.${buf[6]}.${buf[7]}`
          off = 8
        } else if (atyp === 3 && buf.length >= 5 + buf[4] + 2) {
          host = buf.subarray(5, 5 + buf[4]).toString('ascii')
          off = 5 + buf[4]
        } else if (atyp === 4 && buf.length >= 22) {
          const h = []
          for (let i = 4; i < 20; i += 2) h.push(buf.readUInt16BE(i).toString(16))
          host = h.join(':')
          off = 20
        } else {
          return /* incomplete or unsupported */
        }
        const port = buf.readUInt16BE(off)
        /* 请求之后跟着的数据才转给目标（请求本身不转） */
        buf = buf.subarray(off + 2)
        const go = (fwdFn: ForwardOut): void => {
          fwdFn('127.0.0.1', 0, host, port, (err, c2) => {
            if (err || !c2) {
              log(`socks conn-failed ${host}:${port} ${String(err)}`)
              sock.write(Buffer.from([5, 1, 0, 1, 0, 0, 0, 0, 0, 0]))
              fail()
              return
            }
            chan = c2
            log(`socks conn ${host}:${port}`)
            sock.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]))
            if (buf.length) {
              chan.write(buf)
              tally(buf)
              buf = Buffer.alloc(0)
            }
            sock.pipe(chan)
            chan.pipe(sock)
            chan.on('data', tally)
            chan.on('close', fail)
            chan.on('error', fail)
            sock.on('close', fail)
          })
        }
        if (forwardOut) {
          /* ssh2 forwardOut 是原型方法，必须绑定 this（-L 路径用 open.call；
             此处未绑定会抛错被全局兜底吞掉 → SOCKS 无响应超时，2026-10-28 实测） */
          go((...a: Parameters<ForwardOut>) => forwardOut.apply(client, a as unknown as Parameters<ForwardOut>))
        } else {
          log('socks error no-forward-out')
          fail()
        }
      }
    })
    sock.on('error', fail)
  })
  server.listen(localPort, '127.0.0.1')
  rules.set(rule.id, { rule, server, client })
  log(`add-socks id=${rule.id} 127.0.0.1:${localPort}`)
  return rule
}

/**
 * SOCKS5 protocol selftest with a MOCK channel: the socks server, greeting,
 * CONNECT parse and piping all run for real; only the ssh channel is
 * replaced by a direct connection to a local echo listener. No ssh involved
 * -> the first-connect wedge can never apply.
 */
export async function fwdSocksSelftest(): Promise<string> {
  const echo = await new Promise<number>((resolve) => {
    const srv = net.createServer((s) => s.on('data', (d: Buffer) => s.write(d)))
    srv.listen(0, '127.0.0.1', () => resolve((srv.address() as net.AddressInfo).port))
  })
  const localPort = await new Promise<number>((resolve) => {
    const probe = net.createServer()
    probe.listen(0, '127.0.0.1', () => {
      const p = (probe.address() as net.AddressInfo).port
      probe.close(() => resolve(p))
    })
  })
  /* mock ssh client whose forwardOut dials the echo listener directly */
  const mockClient = {
    forwardOut: (srcIP: string, srcPort: number, dstIP: string, dstPort: number, cb: (err?: Error, chan?: net.Socket) => void) => {
      log(`socks-selftest forward -> ${dstIP}:${dstPort}`)
      const c = net.connect(dstPort, dstIP)
      c.on('connect', () => cb(undefined, c))
      c.on('error', (e) => cb(e))
    }
  } as unknown as Client
  fwdAddSocks(mockClient, localPort)
  /* raw socks5 handshake + CONNECT(domain) + payload roundtrip */
  const payload = 'SOCKS5-E2E-OK' + String.fromCharCode(13, 10)
  const back = await new Promise<string>((resolve, reject) => {
    const sock = net.connect(localPort, '127.0.0.1')
    const timer = setTimeout(() => reject(new Error('socks selftest timeout')), 8000)
    let stage = 0
    let got = ''
    sock.on('data', (d: Buffer) => {
      if (stage === 0 && d.length >= 2 && d[0] === 5 && d[1] === 0) {
        stage = 1
        /* CONNECT echo-port via DOMAIN (127.0.0.1 as ascii to exercise ATYP=3) */
        const dom = Buffer.from('127.0.0.1', 'ascii')
        const req = Buffer.alloc(7 + dom.length)
        req[0] = 5
        req[1] = 1
        req[3] = 3
        req[4] = dom.length
        dom.copy(req, 5)
        req.writeUInt16BE(echo, 5 + dom.length)
        sock.write(req)
        return
      }
      if (stage === 1 && d.length >= 10 && d[0] === 5 && d[1] === 0) {
        stage = 2
        sock.write(payload)
        return
      }
      if (stage === 2) {
        got += d.toString()
        if (got.length >= payload.length) {
          clearTimeout(timer)
          sock.destroy()
          resolve(got)
        }
      }
    })
    sock.on('connect', () => {
      sock.write(Buffer.from([5, 1, 0])) /* greet: no-auth */
    })
    sock.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
  })
  const ok = back === payload
  log(`socks-selftest roundtrip ok=${ok ? 1 : 0} bytes=${back.length}`)
  fwdRemoveByPort(localPort)
  return `ok=${ok ? 1 : 0} local=${localPort} echo=${echo}`
}

/**
 * Engine self-test entirely inside main:
 *   echo listener -> ssh loopback connection -> -L forward to the echo port
 *   -> plain TCP write/read through the forwarded port -> byte compare.
 * Returns a result summary string; details land in the [fwd]/[ssh] log.
 */
export async function fwdSelftest(connect: () => Promise<Client>): Promise<string> {
  /* echo target */
  const echo = await new Promise<number>((resolve) => {
    const srv = net.createServer((s) => s.on('data', (d: Buffer) => s.write(d)))
    srv.listen(0, '127.0.0.1', () => resolve((srv.address() as net.AddressInfo).port))
  })
  log(`selftest echo-port=${echo}`)
  const client = await connect()
  /* pick a free local port for the forward */
  const localPort = await new Promise<number>((resolve) => {
    const probe = net.createServer()
    probe.listen(0, '127.0.0.1', () => {
      const p = (probe.address() as net.AddressInfo).port
      probe.close(() => resolve(p))
    })
  })
  fwdAdd(client, localPort, '127.0.0.1', echo)
  const payload = 'FWD-E2E-OK\r\n'
  const back = await new Promise<string>((resolve, reject) => {
    const sock = net.connect(localPort, '127.0.0.1')
    let got = ''
    const timer = setTimeout(() => reject(new Error('selftest timeout')), 8000)
    sock.on('connect', () => {
      log(`selftest tapped local=${localPort}`)
      sock.write(payload)
    })
    sock.on('data', (d: Buffer) => {
      got += d.toString()
      if (got.length >= payload.length) {
        clearTimeout(timer)
        sock.destroy()
        resolve(got)
      }
    })
    sock.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
  })
  const ok = back === payload
  log(`selftest roundtrip ok=${ok ? 1 : 0} bytes=${back.length}`)
  fwdRemoveByPort(localPort)
  try {
    client.end()
  } catch {
    /* noop */
  }
  return `ok=${ok ? 1 : 0} local=${localPort} echo=${echo}`
}
