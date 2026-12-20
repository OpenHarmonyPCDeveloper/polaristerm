/**
 * M5 网络工具箱 (main process): TCP port scan / TCP ping / DNS resolve /
 * LAN sweep. No ICMP (raw sockets need root - explicitly out of scope per
 * FEATURE_SPEC); liveness is TCP-connect based. [net] 埋点供 E2E 断言。
 */
import * as net from 'net'
import * as dns from 'dns'
import { ptyDebugLog } from './pty'

function log(m: string): void {
  ptyDebugLog('net', m)
}

export interface ScanResult {
  port: number
  open: boolean
  ms: number
}

function probe(host: string, port: number, timeoutMs: number): Promise<{ open: boolean; ms: number }> {
  return new Promise((resolve) => {
    const t0 = Date.now()
    const sock = new net.Socket()
    const done = (open: boolean): void => {
      try {
        sock.destroy()
      } catch {
        /* noop */
      }
      resolve({ open, ms: Date.now() - t0 })
    }
    sock.setTimeout(timeoutMs)
    sock.once('connect', () => done(true))
    sock.once('timeout', () => done(false))
    sock.once('error', () => done(false))
    try {
      sock.connect(port, host)
    } catch {
      done(false)
    }
  })
}

/* 扫描取消令牌 */
const scanCancels = new Set<string>()

/** 取消进行中的扫描（scanId 由调用方生成） */
export function netScanCancel(scanId: string): void {
  scanCancels.add(scanId)
  log(`scan-cancel id=${scanId}`)
}

/**
 * 并发端口扫描（每批 100 端口），支持取消。
 * 返回 { results, cancelled, progress } — progress 回调用于 UI 实时反馈。
 */
export async function netScan(
  host: string,
  startPort: number,
  endPort: number,
  scanId?: string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ results: ScanResult[]; cancelled: boolean }> {
  const out: ScanResult[] = []
  const total = Math.min(endPort, 65535) - startPort + 1
  const BATCH = 100
  let done = 0
  let cancelled = false

  for (let batch = startPort; batch <= endPort && batch <= 65535; batch += BATCH) {
    if (scanId && scanCancels.has(scanId)) { cancelled = true; break }
    const batchEnd = Math.min(batch + BATCH - 1, endPort, 65535)
    const ports: number[] = []
    for (let p = batch; p <= batchEnd; p++) ports.push(p)
    const settled = await Promise.all(ports.map((p) => probe(host, p, 1200)))
    settled.forEach((r, i) => out.push({ port: ports[i], open: r.open, ms: r.ms }))
    done += ports.length
    if (onProgress) onProgress(done, total)
  }
  if (scanId) scanCancels.delete(scanId)
  log(`scan host=${host} range=${startPort}-${endPort} hits=${out.filter((o) => o.open).length} cancelled=${cancelled}`)
  return { results: out, cancelled }
}

export interface PingResult {
  seq: number
  ok: boolean
  ms: number
}

export async function netPing(host: string, port: number, count: number): Promise<PingResult[]> {
  const out: PingResult[] = []
  for (let i = 1; i <= Math.min(count, 10); i++) {
    const r = await probe(host, port, 1500)
    out.push({ seq: i, ok: r.open, ms: r.ms })
  }
  const okN = out.filter((o) => o.ok).length
  log(`ping host=${host}:${port} count=${out.length} ok=${okN}`)
  return out
}

export async function netDns(host: string): Promise<{ hostname: string; addresses: string[] }> {
  const addrs = await new Promise<string[]>((resolve, reject) => {
    dns.lookup(host, { all: true }, (err, list) =>
      err ? reject(err) : resolve(list.map((a) => a.address))
    )
  })
  log(`dns host=${host} addrs=${addrs.length}`)
  return { hostname: host, addresses: addrs }
}

export interface SweepResult {
  ip: string
  open: boolean
  /* G10: detected services on alive hosts (ssh/http/https/rdp/vnc/http-alt) */
  services?: string[]
}

export async function netSweep(base: string, port: number, maskBits: number): Promise<SweepResult[]> {
  /* base like 192.0.2.0, maskBits 24 -> .1..254, concurrency capped */
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(base)
  if (!m) throw new Error('bad base address: ' + base)
  const size = maskBits >= 24 ? 256 : maskBits >= 16 ? 256 * 256 : 256 * 256 * 256
  if (size > 256) throw new Error('sweep supports /24 only for now')
  const a = Number(m[1]),
    b = Number(m[2]),
    c = Number(m[3])
  const targets: string[] = []
  for (let d = 1; d <= 254; d++) targets.push(`${a}.${b}.${c}.${d}`)
  const CONC = 32
  const out: SweepResult[] = []
  for (let i = 0; i < targets.length; i += CONC) {
    const slice = targets.slice(i, i + CONC)
    const rs = await Promise.all(slice.map((ip) => probe(ip, port, 600)))
    rs.forEach((r, k) => out.push({ ip: slice[k], open: r.open }))
  }
  log(`sweep base=${base}/${maskBits} port=${port} hits=${out.filter((o) => o.open).length}`)
  return out
}

/* G10: common-service fingerprint ports (Moba network-scanner counterpart) */
const FINGERPRINT_PORTS: Array<{ port: number; svc: string }> = [
  { port: 22, svc: 'ssh' },
  { port: 80, svc: 'http' },
  { port: 443, svc: 'https' },
  { port: 3389, svc: 'rdp' },
  { port: 5900, svc: 'vnc' },
  { port: 8080, svc: 'http-alt' }
]

/* sweep + per-alive-host service probe; hosts capped so a busy /24 stays
   responsive (each host = 6 parallel probes, 400ms timeout) */
export async function netSweepFingerprint(base: string, port: number, maskBits: number): Promise<SweepResult[]> {
  const alive = (await netSweep(base, port, maskBits)).filter((r) => r.open)
  const targets = alive.slice(0, 16)
  for (const r of targets) {
    const probes = await Promise.all(FINGERPRINT_PORTS.map((f) => probe(r.ip, f.port, 400)))
    r.services = FINGERPRINT_PORTS.filter((f, i) => probes[i].open).map((f) => f.svc)
  }
  log(`sweep-fp base=${base} alive=${alive.length} probed=${targets.length}`)
  return alive
}

/* one-shot echo listener for E2E: returns the port it listens on */
let testEchoServer: net.Server | null = null
export function netTestEcho(): Promise<number> {
  if (testEchoServer) {
    const addr = testEchoServer.address() as net.AddressInfo
    return Promise.resolve(addr.port)
  }
  return new Promise((resolve, reject) => {
    const srv = net.createServer((s) => {
      s.on('data', (d: Buffer) => s.write(d))
    })
    srv.listen(0, '127.0.0.1', () => {
      testEchoServer = srv
      const port = (srv.address() as net.AddressInfo).port
      log(`test-echo port=${port}`)
      resolve(port)
    })
    srv.on('error', reject)
  })
}
