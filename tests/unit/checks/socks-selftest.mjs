// SOCKS 代理的两件事：设置里「自检」的一项（经代理连到回显服务，发一段数据，核对原样收回）；
// 以及代理对客户端的做法——CONNECT 请求之后跟着的数据原样转给目标，请求本身不转。
// 只有 SSH 通道换成替身（直接连目标），代理、问候、请求解析与转发都是真的。
import net from 'node:net'

export async function check({ fwd }) {
  const out = { selftest: await fwd.fwdSocksSelftest() }

  const echo = await new Promise((resolve, reject) => {
    const srv = net.createServer((s) => s.on('data', (d) => s.write(d)))
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => resolve(srv))
  })
  try {
    const echoPort = echo.address().port
    const localPort = await new Promise((resolve, reject) => {
      const probe = net.createServer()
      probe.on('error', reject)
      probe.listen(0, '127.0.0.1', () => {
        const p = probe.address().port
        probe.close(() => resolve(p))
      })
    })
    const mockClient = {
      forwardOut: (_srcIP, _srcPort, dstIP, dstPort, cb) => {
        const c = net.connect(dstPort, dstIP)
        c.on('connect', () => cb(undefined, c))
        c.on('error', (e) => cb(e))
      }
    }
    const rule = fwd.fwdAddSocks(mockClient, localPort)
    try {
      const payload = Buffer.from('hello through socks')
      /* 问候的应答（2 字节）+ CONNECT 的应答（10 字节）+ 原样回来的数据 */
      const expected = 2 + 10 + payload.length
      out.received = await new Promise((resolve, reject) => {
        const sock = net.connect(localPort, '127.0.0.1')
        const timer = setTimeout(() => { sock.destroy(); reject(new Error('socks proxy timeout')) }, 8000)
        let got = Buffer.alloc(0)
        sock.on('connect', () => {
          /* 问候，然后 CONNECT（IPv4 地址）与数据写在同一包里 */
          const request = Buffer.from([5, 1, 0, 1, 127, 0, 0, 1, echoPort >> 8, echoPort & 255])
          sock.write(Buffer.concat([Buffer.from([5, 1, 0]), request, payload]))
        })
        sock.on('data', (d) => {
          got = Buffer.concat([got, d])
          if (got.length >= expected) {
            clearTimeout(timer)
            sock.destroy()
            resolve([...got])
          }
        })
        sock.on('error', (e) => { clearTimeout(timer); reject(e) })
      })
      out.greetingReply = out.received.slice(0, 2)
      out.reply = out.received.slice(2, 12)
      out.echoed = Buffer.from(out.received.slice(12)).toString()
      delete out.received
    } finally {
      fwd.fwdRemove(rule.id)
    }
  } finally {
    await new Promise((resolve) => echo.close(resolve))
  }
  return out
}
