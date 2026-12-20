// SOCKS 代理：设置里「自检」的一项走完整条路径；客户端在 CONNECT 请求之后发的数据原样到达目标，请求本身不到目标
import assert from 'node:assert/strict'
import test from 'node:test'
import { runMain } from './main-child.mjs'

let outcome
const result = () => (outcome ??= runMain('fwd', 'socks-selftest'))

test('自检的结果是成功', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.match(r.selftest, /^ok=1 local=\d+ echo=\d+$/)
})

test('代理的应答之后是原样回来的数据：CONNECT 请求没有被转给目标', () => {
  const r = result()
  assert.deepEqual(r.greetingReply, [5, 0])
  assert.deepEqual(r.reply, [5, 0, 0, 1, 0, 0, 0, 0, 0, 0])
  assert.equal(r.echoed, 'hello through socks')
})
