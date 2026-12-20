// 回环测试服务（主机名填 2222 时应用自己启动的内置 SSH 服务）上的端口转发：
// 本地转发（-L）与远程转发（-R）。本地转发用的是转发面板自己的检测函数（转发到一个回声端口，
// 写入后读回并比较）；远程转发是服务端在本机监听一个端口，连到这个端口的连接经客户端转给本机的回声端口。
import net from 'node:net'

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.on('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port
      probe.close(() => resolve(port))
    })
  })
}

function echoServer() {
  return new Promise((resolve) => {
    const srv = net.createServer((s) => s.on('data', (d) => s.write(d)))
    srv.listen(0, '127.0.0.1', () => resolve(srv))
  })
}

/* 回环连接：返回这一条连接用的 ssh2 客户端 */
function connect(ssh) {
  return ssh.connectSsh({
    host: '2222', port: 22, username: '', password: '', cols: 80, rows: 24, keepaliveInterval: 0, headless: true,
    onData: () => {}, onEnd: () => {}
  }).then((session) => session.client)
}

/* 连到一个端口，写入一行，读回同样的内容 */
function roundtrip(port, payload) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1')
    let got = ''
    const timer = setTimeout(() => {
      sock.destroy()
      reject(new Error('roundtrip timeout'))
    }, 8000)
    sock.on('connect', () => sock.write(payload))
    sock.on('data', (d) => {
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
}

/* 一个端口还接不接连接 */
function acceptsConnections(port) {
  return new Promise((resolve) => {
    const sock = net.connect(port, '127.0.0.1')
    let done = false
    const finish = (value) => {
      if (done) return
      done = true
      clearTimeout(timer)
      sock.destroy()
      resolve(value)
    }
    const timer = setTimeout(() => finish(false), 1500)
    sock.on('connect', () => finish(true))
    sock.on('error', () => finish(false))
  })
}

/* 等转发模块写下满足条件的一行日志（它把结果记在日志里，不返回） */
async function waitForLog(lines, from, accept) {
  for (let i = 0; i < 50; i++) {
    const line = lines.slice(from).find(accept)
    if (line) return line
    await pause(100)
  }
  return ''
}

export async function check({ fwd, ssh }) {
  const out = {}
  out.local = await fwd.fwdSelftest(() => connect(ssh))

  const echo = await echoServer()
  const client = await connect(ssh)
  try {
    /* 转发模块的日志由替身收在 debugLines 里 */
    const { debugLines: lines } = await import('../test-stubs/heavy.mjs')
    const remotePort = await freePort()
    const from = lines.length
    fwd.fwdAddRemote(client, remotePort, '127.0.0.1', echo.address().port)
    /* 客户端收到服务端的答复之后记一行：成了是 radd，没成是 radd-failed */
    const added = new RegExp(`^fwd: radd(-failed)? port=${remotePort}\\b`)
    out.remoteAdd = await waitForLog(lines, from, (l) => added.test(l))
    const payload = 'R-FWD-OK\r\n'
    out.remoteRoundtrip = await roundtrip(remotePort, payload)
    const rule = fwd.fwdList().find((r) => r.kind === 'remote' && r.remotePort === remotePort)
    out.remoteRule = rule && { id: rule.id, remotePort: rule.remotePort, destPort: rule.destPort, conns: rule.conns, bytes: rule.bytes }
    out.echoPort = echo.address().port

    /* 删除走的是界面删除按钮用的那一个函数（按规则的编号） */
    if (rule) fwd.fwdRemove(rule.id)
    /* 取消的请求送到服务端之后端口才关：等到连不上为止 */
    for (let i = 0; i < 30 && (await acceptsConnections(remotePort)); i++) await pause(100)
    out.remoteClosed = !(await acceptsConnections(remotePort))
    out.ruleRemoved = !fwd.fwdList().some((r) => r.kind === 'remote' && r.remotePort === remotePort)
  } finally {
    client.end()
    echo.close()
  }
  return out
}
