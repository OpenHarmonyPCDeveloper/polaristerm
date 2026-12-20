/**
 * vnc-bridge — TCP→WebSocket proxy for the noVNC RFB client.
 *
 * noVNC speaks WebSocket; VNC servers speak raw TCP. Main hosts a local
 * WebSocket server per connection that pipes bidirectionally to the VNC
 * server. The renderer connects noVNC.RFB to ws://127.0.0.1:<port>.
 *
 * Lifecycle: renderer asks vnc:connect → main starts bridge → returns wsUrl
 * → renderer creates RFB instance → on disconnect, main tears down.
 */
import * as net from 'net'
import * as http from 'http'
import * as crypto from 'crypto'
import { ptyDebugLog } from './pty'

const TAG = 'vnc'
function L(msg: string): void {
  ptyDebugLog(TAG, msg)
}

interface Bridge {
  id: number
  wsServer: http.Server
  tcp: net.Socket | null
  port: number
  closed: boolean
}

let seq = 1
const bridges = new Map<number, Bridge>()

/* minimal RFC 6455 WebSocket frame codec (server side) */
function wsAccept(key: string): string {
  return crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
}

function wsEncode(data: Buffer, opcode: number = 2): Buffer {
  const len = data.length
  let header: Buffer
  if (len < 126) {
    header = Buffer.alloc(2)
    header[1] = len
  } else if (len < 65536) {
    header = Buffer.alloc(4)
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.alloc(10)
    header[1] = 127
    header.writeUInt32BE(len, 2)
    header.writeUInt32BE(0, 6)
  }
  header[0] = 0x80 | opcode /* FIN + opcode */
  return Buffer.concat([header, data])
}

function wsDecode(buf: Buffer, cb: (data: Buffer) => void): number {
  /* returns bytes consumed; handles fragmentation minimally */
  if (buf.length < 2) return 0
  const opcode = buf[0] & 0x0f
  const masked = !!(buf[1] & 0x80)
  let len = buf[1] & 0x7f
  let off = 2
  if (len === 126) {
    if (buf.length < 4) return 0
    len = buf.readUInt16BE(2)
    off = 4
  } else if (len === 127) {
    if (buf.length < 10) return 0
    len = buf.readUInt32BE(2)
    off = 10
  }
  let mask: Buffer | null = null
  if (masked) {
    if (buf.length < off + 4) return 0
    mask = buf.subarray(off, off + 4)
    off += 4
  }
  if (buf.length < off + len) return 0
  let payload = buf.subarray(off, off + len)
  if (mask) {
    payload = Buffer.from(payload)
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]
  }
  if (opcode === 2 || opcode === 0) cb(payload) /* binary / continuation */
  else if (opcode === 8) cb(Buffer.alloc(0)) /* close */
  return off + len
}

export function vncConnect(host: string, port: number): Promise<{ ok: boolean; bridgeId?: number; wsPort?: number; error?: string }> {
  return new Promise((resolve) => {
    const id = seq++
    const bridge: Bridge = { id, wsServer: null as unknown as Bridge['wsServer'], tcp: null, port: 0, closed: false }

    const cleanup = (): void => {
      if (bridge.closed) return
      bridge.closed = true
      bridges.delete(id)
      try { bridge.tcp?.destroy() } catch { /* gone */ }
      try { bridge.wsServer?.close() } catch { /* gone */ }
      L(`bridge-closed id=${id}`)
    }

    /* TCP connection to the VNC server */
    const tcp = net.connect(port, host, () => {
      L(`tcp-connected id=${id} ${host}:${port}`)
    })
    bridge.tcp = tcp
    tcp.on('error', (err) => {
      L(`tcp-error id=${id} ${err.message}`)
      cleanup()
    })
    tcp.on('close', cleanup)

    /* local WebSocket endpoint */
    const srv = http.createServer()
    bridge.wsServer = srv
    srv.on('upgrade', (req, socket) => {
      const key = req.headers['sec-websocket-key'] || ''
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${wsAccept(String(key))}\r\n\r\n`
      )
      L(`ws-upgraded id=${id}`)
      let acc = Buffer.alloc(0)
      socket.on('data', (chunk: Buffer) => {
        acc = Buffer.concat([acc, chunk])
        let consumed: number
        do {
          consumed = wsDecode(acc, (data) => {
            if (data.length === 0) { /* close frame */ cleanup(); return }
            try { tcp.write(data) } catch { /* gone */ }
          })
          if (consumed > 0) acc = acc.subarray(consumed)
        } while (consumed > 0 && acc.length > 0)
      })
      socket.on('close', cleanup)
      socket.on('error', cleanup)
      /* TCP → WS relay */
      tcp.on('data', (chunk: Buffer) => {
        try { socket.write(wsEncode(chunk)) } catch { /* gone */ }
      })
    })
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      if (addr && typeof addr === 'object') {
        bridge.port = addr.port
        bridges.set(id, bridge)
        L(`bridge-ready id=${id} ws=127.0.0.1:${bridge.port} tcp=${host}:${port}`)
        resolve({ ok: true, bridgeId: id, wsPort: bridge.port })
      } else {
        resolve({ ok: false, error: 'bridge listen failed' })
      }
    })
    srv.on('error', (err) => {
      resolve({ ok: false, error: String(err.message) })
    })
  })
}

export function vncDisconnect(bridgeId: number): void {
  const b = bridges.get(bridgeId)
  if (!b) return
  try { b.tcp?.destroy() } catch { /* gone */ }
  try { b.wsServer?.close() } catch { /* gone */ }
  bridges.delete(bridgeId)
  L(`disconnect id=${bridgeId}`)
}

export function vncBridgeStatus(): Array<{ id: number; port: number }> {
  return [...bridges.entries()].map(([id, b]) => ({ id, port: b.port }))
}
