// 应用外壳里按源码核对的几处：node --test tests/unit/shell-source.test.mjs
// App.tsx 依赖大量运行时对象，仓库里也没有浏览器类的测试工具，这几处没法在测试里渲染和点击，所以按源码核对写法。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

test('主机密钥确认框在 SSH 密码框之上，在各类提示和菜单之下', () => {
  /* 首次连接时两个框同时出现：确认框在下面时，「拒绝」「信任并连接」点不到，点击落在密码框的遮罩上成了「取消」 */
  const app = read('src/renderer/src/App.tsx')
  const at = app.indexOf('{hostkeyReq && (')
  assert.ok(at >= 0, 'App.tsx renders the host key confirmation')
  const overlay = /<div className="overlay" style=\{\{ zIndex: (\d+) \}\}>/.exec(app.slice(at, at + 300))
  assert.ok(overlay, 'the host key confirmation sits on an overlay that declares zIndex')
  const confirmZ = Number(overlay[1])
  const css = read('src/renderer/src/app.css')
  const dialogZ = /\.overlay\s*\{[^}]*z-index:\s*(\d+)/.exec(css)
  assert.ok(dialogZ, 'app.css gives .overlay a z-index')
  assert.ok(confirmZ > Number(dialogZ[1]), `the confirmation (${confirmZ}) is above the SSH password dialog (${dialogZ[1]})`)
  assert.ok(confirmZ < 1400, `the confirmation (${confirmZ}) stays below notices and menus (1400 and up)`)
})

test('ACP permission request: the backdrop has no click handler, so an answer comes only from the option the user picks', () => {
  /* 点到对话框外面曾经等于回答第一个选项，Agent 得到的就是「允许」 */
  const panels = read('src/renderer/src/Panels.tsx')
  const at = panels.indexOf('ACP 权限请求弹窗')
  assert.ok(at >= 0, 'Panels.tsx renders the ACP permission request')
  const overlay = /<div className="overlay"[^>]*>/.exec(panels.slice(at, at + 400))
  assert.ok(overlay, 'the permission request sits on an overlay')
  assert.equal(/onClick/.test(overlay[0]), false, 'clicking the backdrop must not answer the request')
  assert.equal(panels.includes('permReq.options[0]'), false, 'no code answers with the first option on the user\'s behalf')
})

test('SSH password dialog: a key name alone is enough to connect, with the button and with Enter', () => {
  const dialog = read('src/renderer/src/SshConnect.tsx')
  assert.equal(dialog.includes('!password || connecting'), false, 'a key name alone no longer leaves the button disabled')
  assert.equal((dialog.match(/canConnectSsh\(password, keyName\)/g) || []).length, 3, 'the button and both Enter handlers use the same condition')
})

test('ssh:create in the main process hands the key name and its passphrase to the connect function', () => {
  const src = read('src/main/index.ts')
  const at = src.indexOf("'ssh:create'")
  assert.ok(at >= 0, 'index.ts handles ssh:create')
  const call = /connectSsh\(\{[\s\S]*?\n      \}\)/.exec(src.slice(at, at + 2000))
  assert.ok(call, 'the handler calls connectSsh')
  assert.match(call[0], /keyName:\s*opts\.keyName/)
  assert.match(call[0], /keyPassphrase:\s*opts\.keyPassphrase/)
})

test('A key login without a password does not hand an empty password to the SSH library', () => {
  /* 连接库先试密码再试密钥：空密码会让服务器多记一次失败的登录 */
  const src = read('src/main/ssh.ts')
  /* 目标主机的连接配置是多行写的那一个（跳板机的连接写在单独一行里） */
  const connect = /\.connect\(\{\s+host,\s+port,\s+sock,/.exec(src)
  assert.ok(connect, 'ssh.ts calls connect for the target host')
  const config = src.slice(connect.index, connect.index + 1500)
  assert.equal(/\n\s+password,\r?\n/.test(config), false, 'the password is no longer passed unconditionally')
  assert.match(config, /\.\.\.\(opts\.keyName && !password \? \{\} : \{ password \}\),/)
})

test('New connection: the profile is saved after the connection succeeded, never before it', () => {
  const app = read('src/renderer/src/App.tsx')
  assert.equal(app.includes("mode === 'save' || d.save"), false, 'connecting no longer saves the profile up front')
  assert.match(app, /if \(mode === 'connect'\) connectDraft\(d, !!d\.save\)/, 'saving follows the check box')
  assert.equal((app.match(/\) && saveAfter\) await saveDraftProfile\(d\)/g) || []).length, 3, 'VNC, Telnet and serial save only after they connected')
  assert.match(app, /if \(sshAttemptSeq\.current !== seq\) return\r?\n\s+const draft = pendingSaveDraft\.current/, 'the password dialog saves the draft only for the attempt that connected')
  assert.match(app, /onCancel=\{\(\) => \{ sshAttemptSeq\.current \+= 1; pendingSaveDraft\.current = null;/, 'cancelling the password dialog drops the profile to save')
})

test('Telnet: a failed connection reports its reason and opens no tab', () => {
  const app = read('src/renderer/src/App.tsx')
  const at = app.indexOf('const connectTelnetHost')
  assert.ok(at >= 0, 'App.tsx defines connectTelnetHost')
  const body = app.slice(at, at + 900)
  assert.match(body, /if \(r\.id < 0\) \{ void askInput\(setAsk, 'Telnet 连接失败：'/)
})

test('File transfer: the buttons that need selected files are disabled when nothing is selected', () => {
  /* 选中的文件用集合表示，没有选中时是空集合；空集合在条件判断里算「有值」，所以要按集合里有多少项判断 */
  const src = read('src/renderer/src/SftpPanel.tsx')
  assert.equal(src.includes('disabled={!localSel}'), false, 'upload needs a selected local file')
  assert.equal(src.includes('disabled={!remoteSel}'), false, 'download, edit and chmod need a selected remote file')
  assert.equal(src.includes('disabled={!selected}'), false, 'rename and delete need a selected file')
  assert.equal((src.match(/disabled=\{(?:selected|localSel|remoteSel)\.size === 0\}/g) || []).length, 6, 'six buttons check the number of selected files')
  assert.match(src, /setInsts\(\(cur\) => retargetInstances\(cur, sshSessions\)\)/, 'the transfer targets follow the open SSH connections')
})
