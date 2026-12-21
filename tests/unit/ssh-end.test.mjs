// SSH 会话结束之后怎么办：node --test tests/unit/ssh-end.test.mjs
// 第三十一个包真机核对时看到：密码输错一次，服务器在几十秒里收到 6 次失败的登录；主机密钥框被取消之后又弹出 5 次；
// 在终端里输入 exit 正常退出之后又自动重连。原因是只要连接结束就重连，不问这次连接有没有连上过、终端是不是自己退出的。
// 第三十三个包真机核对时看到：第一次重连成功以后再断线，状态栏一直留着上一次的「已重连」，看不到「重连中」。
// 原因是重连的尝试只带上了结束、数据两个回调，没有带上状态回调，后面的状态发给了最初那份连接选项里的回调，页面认不出来。
import assert from 'node:assert/strict'
import test from 'node:test'

const { sshEndAction, reconnectOptions } = await import('../../src/main/sshEnd.ts')

const facts = (extra) => ({ connected: true, exited: false, stopped: false, retry: false, ...extra })

test('A session that had connected and then lost its connection is reconnected', () => {
  assert.equal(sshEndAction(facts({})), 'reconnect')
})

test('A remote shell that exited on its own (exit, Ctrl+D) ends the session; nothing is reconnected', () => {
  assert.equal(sshEndAction(facts({ exited: true })), 'end')
})

test('A first connection that never connected is not retried: whoever started it already has the failure', () => {
  /* 输错密码：服务器只收到一次失败的登录 */
  assert.equal(sshEndAction(facts({ connected: false })), 'nothing')
})

test('A reconnect attempt that did not connect goes back to the reconnect engine, which keeps trying and gives up after its limit', () => {
  assert.equal(sshEndAction(facts({ connected: false, retry: true })), 'reconnect')
  assert.equal(sshEndAction(facts({ connected: false, retry: true, exited: true })), 'reconnect', 'an exit status cannot come from a connection that never opened a shell; the retry still goes on')
})

test('A session the user closed is ended, whatever else is true of it', () => {
  assert.equal(sshEndAction(facts({ stopped: true })), 'end')
  assert.equal(sshEndAction(facts({ stopped: true, connected: false, retry: true })), 'end')
})

/* ===== 重连的尝试用的连接选项 ===== */

/* 最初那份连接选项里的状态回调发出去的是主机名；连上以后换成的回调发出去的是会话编号 */
const first = { host: 'shell.example', port: 2222, username: 'alice', password: 'pw', cols: 80, rows: 24, onEnd: () => {}, onData: () => {}, onStatus: () => {} }
const rc = { attempts: 2, timer: null, stopped: false }
const end = () => {}
const data = () => {}
const status = () => {}

test('A reconnect attempt connects to the same host and port with the callbacks of the session it replaces, the status callback included', () => {
  const opts = reconnectOptions(first, { onEnd: end, onData: data, onStatus: status }, rc)
  assert.equal(opts.host, 'shell.example')
  assert.equal(opts.port, 2222)
  assert.equal(opts.username, 'alice')
  assert.equal(opts.password, 'pw')
  assert.equal(opts.onEnd, end)
  assert.equal(opts.onData, data)
  assert.equal(opts.onStatus, status, 'the status callback is the one that names the session, not the one that names the host')
  assert.equal(opts.reconnectState, rc, 'the attempts already made are counted on')
})

test('The callbacks keep their identity from one attempt to the next, so the page is told about every later drop', () => {
  /* 第一次重连以后，活着的连接是第一次尝试建的那一个：它的回调就是第一次尝试用的选项里的 */
  const adopted = reconnectOptions(first, { onEnd: end, onData: data, onStatus: status }, rc)
  const second = reconnectOptions(adopted, { onEnd: adopted.onEnd, onData: adopted.onData, onStatus: adopted.onStatus }, rc)
  assert.equal(second.onStatus, status)
  assert.equal(second.onEnd, end)
  assert.equal(second.host, 'shell.example')
})
