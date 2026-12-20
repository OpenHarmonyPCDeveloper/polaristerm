// loopback-sftp.test.mjs 在另一个进程里运行的脚本：加载 src/main/ssh.ts，连上应用内置的回环测试服务，
// 用真正的 ssh2 客户端对参数给出的目录做一轮文件传输，结果以一行 JSON 写到标准输出。
// 另起进程是因为回环服务启动后一直在监听，同一个进程里的测试跑完不会自己结束。
import { createRequire, register } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/* 数据目录由测试在参数里给出：主机密钥、已知主机文件都写在临时目录里，不碰开发机上的应用数据 */
const userData = process.argv[2]
const dir = process.argv[3]
globalThis.__ohpcdHostTest = { userData, handlers: new Map(), appOn: [], quitCalls: 0 }
await register(new URL('./test-stubs/hooks.mjs', import.meta.url))
/* ssh.ts 与 vault.ts 用 require 取依赖（打包后的程序里这个 require 由打包工具提供）；这里照样提供，electron 仍然取替身 */
const electronStub = await import('./test-stubs/electron.mjs')
const nativeRequire = createRequire(import.meta.url)
globalThis.require = (id) => (id === 'electron' ? electronStub : nativeRequire(id))
const sshUrl = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'main', 'ssh.ts')).href
const ssh = await import(sshUrl)

/* ssh2 的回调式调用改成返回约定 */
const call = (fn, ...args) => new Promise((resolve, reject) => fn(...args, (err, res) => (err ? reject(err) : resolve(res))))
const p = (...parts) => dir + '/' + parts.join('/')

const out = {}
try {
  ssh.khInit()
  const session = await ssh.connectSsh({
    host: '2222', port: 22, username: '', password: '', cols: 80, rows: 24, keepaliveInterval: 0, headless: true,
    onData: () => {}, onEnd: () => {}
  })
  try {
    /* 文件传输面板的双栏列表用的就是这一个函数 */
    out.listed = await ssh.sftpList(session, dir)
    const sftp = await ssh.ensureSftp(session)
    out.fileSize = (await call(sftp.stat.bind(sftp), p('a.txt'))).size
    out.missingCode = await call(sftp.stat.bind(sftp), p('missing.txt')).then(() => 'resolved', (e) => e.code)

    await call(sftp.mkdir.bind(sftp), p('new-dir'))
    out.newDirIsDir = (await ssh.sftpList(session, dir)).find((e) => e.name === 'new-dir').dir
    await call(sftp.rename.bind(sftp), p('new-dir'), p('renamed-dir'))
    out.afterRename = (await ssh.sftpList(session, dir)).map((e) => e.name)
    await call(sftp.rmdir.bind(sftp), p('renamed-dir'))
    out.afterRemove = (await ssh.sftpList(session, dir)).map((e) => e.name)

    await call(sftp.writeFile.bind(sftp), p('written.txt'), 'written over sftp')
    out.readBack = await call(sftp.readFile.bind(sftp), p('written.txt'), 'utf8')
  } finally {
    ssh.sshClose(session)
  }
} catch (e) {
  out.error = String((e && e.stack) || e)
}
process.stdout.write(JSON.stringify(out) + '\n')
process.exit(0)
