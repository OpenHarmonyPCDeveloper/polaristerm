// 远程访问服务（应用自带的 SSH 服务）：用真正的 ssh2 客户端连上去，核对服务端开出的终端用的是客户端的列数与行数
import crypto from 'node:crypto'
import net from 'node:net'
import ssh2 from 'ssh2'

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function check(mod) {
  const { remoteAccess } = mod['remote-access']
  const port = await new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.on('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const p = probe.address().port
      probe.close(() => resolve(p))
    })
  })
  remoteAccess.init()
  remoteAccess.configure({ enabled: true, bind: 'local', port, maxSessions: 3, idleMin: 1 })
  /* 客户端用一对临时密钥：私钥写成 ssh2 能读的 PEM；公钥取 ssh2 从这把私钥得出的那一串，写成 OpenSSH 的一行，登记为受信任的钥匙 */
  const pem = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' })
  remoteAccess.keyAdd('test', 'ssh-rsa ' + ssh2.utils.parseKey(pem).getPublicSSH().toString('base64'))

  const client = new ssh2.Client()
  try {
    await new Promise((resolve, reject) => {
      client.on('ready', resolve)
      client.on('error', reject)
      client.connect({
        host: '127.0.0.1', port, username: 'client',
        privateKey: pem,
        hostVerifier: () => true, readyTimeout: 15000
      })
    })
    const stream = await new Promise((resolve, reject) => client.shell({ cols: 120, rows: 40 }, (err, s) => (err ? reject(err) : resolve(s))))
    /* 服务端收到 shell 请求时开终端，并写一条会话开始的审计记录：等到这条记录出现再取结果 */
    let opened
    for (let i = 0; i < 50 && !opened; i++) {
      opened = remoteAccess.readAuditTail(50).find((line) => line.includes('session-open'))
      if (!opened) await pause(100)
    }
    stream.end()
    /* 隧道：直连通道（direct-tcpip）与转发请求（tcpip-forward）都要被拒绝，并各写一行审计记录 */
    const attempt = (start) => new Promise((resolve) => {
      const timer = setTimeout(() => resolve('no answer'), 5000)
      start((err) => {
        clearTimeout(timer)
        resolve(err ? 'refused' : 'accepted')
      })
    })
    const auditFrom = remoteAccess.readAuditTail(200).length
    const channel = await attempt((cb) => client.forwardOut('127.0.0.1', 0, '127.0.0.1', 9, cb))
    const forwardIn = await attempt((cb) => client.forwardIn('127.0.0.1', 0, cb))
    let rejects = []
    for (let i = 0; i < 30 && rejects.length < 2; i++) {
      rejects = remoteAccess.readAuditTail(200).slice(auditFrom).filter((line) => line.includes('channel-reject'))
      if (rejects.length < 2) await pause(100)
    }
    /* 再用口令连一次（服务端只接受公钥）：这是一次真正的失败登录，要记下来，序号是 1 */
    const auditFrom2 = remoteAccess.readAuditTail(200).length
    const stranger = new ssh2.Client()
    const passwordLogin = await new Promise((resolve) => {
      stranger.on('error', () => resolve('refused'))
      stranger.on('ready', () => { stranger.end(); resolve('accepted') })
      stranger.connect({ host: '127.0.0.1', port, username: 'client', password: 'not-a-key', hostVerifier: () => true, readyTimeout: 15000 })
    })
    let passwordFails = []
    for (let i = 0; i < 30 && passwordFails.length === 0; i++) {
      passwordFails = remoteAccess.readAuditTail(200).slice(auditFrom2).filter((line) => line.includes('auth-fail')).map((line) => line.slice(line.indexOf('auth-fail')))
      if (passwordFails.length === 0) await pause(100)
    }
    stranger.end()
    return {
      opened, terminals: globalThis.__ohpcdHostTest.ptys || [],
      channel, forwardIn, rejects: rejects.map((line) => line.slice(line.indexOf('channel-reject'))),
      /* 这一次登录是成功的：审计记录里不该有登录失败 */
      authFails: remoteAccess.readAuditTail(200).slice(0, auditFrom2).filter((line) => line.includes('auth-fail')).map((line) => line.slice(line.indexOf('auth-fail'))),
      passwordLogin, passwordFails
    }
  } catch (e) {
    /* 连不上时把服务端的审计记录一起带回去（登录失败的原因写在那里） */
    return { error: String((e && e.message) || e), audit: remoteAccess.readAuditTail(20) }
  } finally {
    client.end()
    remoteAccess.stop()
  }
}
