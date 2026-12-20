// 远程访问服务（应用自带的 SSH 服务）：客户端连入时说明自己终端的列数与行数，服务端开出的终端要用这两个数
import assert from 'node:assert/strict'
import test from 'node:test'
import { runMain } from './main-child.mjs'

let outcome
const result = () => (outcome ??= runMain('remote-access', 'remote-access'))

test('客户端的终端是 120 列 40 行：服务端开出的终端也是 120 列 40 行', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.match(r.opened, /120x40 shell=/)
  assert.deepEqual(r.terminals, [{ cols: 120, rows: 40 }])
})

test('隧道进不来：直连通道与转发请求都被拒绝，审计记录里各有一行', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.equal(r.channel, 'refused')
  assert.equal(r.forwardIn, 'refused')
  assert.deepEqual(r.rejects, ['channel-reject direct-tcpip from 127.0.0.1', 'channel-reject tcpip-forward from 127.0.0.1'])
})

test('登录成功不记失败：客户端先用 none 询问可用方法，这一步不算一次失败的登录', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.deepEqual(r.authFails, [])
})

test('用口令登录被拒绝，记为一次失败的登录（序号是 1）', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.equal(r.passwordLogin, 'refused')
  assert.deepEqual(r.passwordFails, ['auth-fail ip=127.0.0.1 #1 auth method password'])
})
