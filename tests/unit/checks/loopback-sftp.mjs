// 回环测试服务（主机名填 2222 时应用自己启动的内置 SSH 服务）上的文件传输：
// 列目录、取属性、新建目录、改名、删除、写入和读回。连接与列目录用的是文件传输面板自己的两个函数。
import fs from 'node:fs'
import path from 'node:path'

export async function check({ ssh }, args) {
  const dir = path.join(args[0], 'files')
  fs.mkdirSync(path.join(dir, 'sub'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'a.txt'), '0123456789')
  /* SFTP 里的路径一律用斜杠 */
  const remote = dir.replace(/\\/g, '/')
  /* ssh2 的回调式调用改成返回约定 */
  const call = (fn, ...a) => new Promise((resolve, reject) => fn(...a, (err, res) => (err ? reject(err) : resolve(res))))
  const p = (...parts) => remote + '/' + parts.join('/')

  const out = {}
  ssh.khInit()
  const session = await ssh.connectSsh({
    host: '2222', port: 22, username: '', password: '', cols: 80, rows: 24, keepaliveInterval: 0, headless: true,
    onData: () => {}, onEnd: () => {}
  })
  try {
    /* 文件传输面板的双栏列表用的就是这一个函数 */
    out.listed = await ssh.sftpList(session, remote)
    const sftp = await ssh.ensureSftp(session)
    out.fileSize = (await call(sftp.stat.bind(sftp), p('a.txt'))).size
    out.missingCode = await call(sftp.stat.bind(sftp), p('missing.txt')).then(() => 'resolved', (e) => e.code)

    await call(sftp.mkdir.bind(sftp), p('new-dir'))
    out.newDirIsDir = (await ssh.sftpList(session, remote)).find((e) => e.name === 'new-dir').dir
    await call(sftp.rename.bind(sftp), p('new-dir'), p('renamed-dir'))
    out.afterRename = (await ssh.sftpList(session, remote)).map((e) => e.name)
    await call(sftp.rmdir.bind(sftp), p('renamed-dir'))
    out.afterRemove = (await ssh.sftpList(session, remote)).map((e) => e.name)

    await call(sftp.writeFile.bind(sftp), p('written.txt'), 'written over sftp')
    out.readBack = await call(sftp.readFile.bind(sftp), p('written.txt'), 'utf8')
  } finally {
    ssh.sshClose(session)
  }
  return out
}
