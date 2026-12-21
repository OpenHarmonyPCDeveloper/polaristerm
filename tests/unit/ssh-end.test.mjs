// SSH 会话结束之后怎么办：node --test tests/unit/ssh-end.test.mjs
// 第三十一个包真机核对时看到：密码输错一次，服务器在几十秒里收到 6 次失败的登录；主机密钥框被取消之后又弹出 5 次；
// 在终端里输入 exit 正常退出之后又自动重连。原因是只要连接结束就重连，不问这次连接有没有连上过、终端是不是自己退出的。
import assert from 'node:assert/strict'
import test from 'node:test'

const { sshEndAction } = await import('../../src/main/sshEnd.ts')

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
