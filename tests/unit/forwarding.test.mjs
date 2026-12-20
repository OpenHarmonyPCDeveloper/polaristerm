// 回环测试服务（主机名填 2222 时应用自己启动的内置 SSH 服务）上的端口转发：
// 本地转发（-L）与远程转发（-R）。服务端这边由 ssh2 库发出，这里用真正的 ssh2 客户端连上去核对，
// 不依赖鸿蒙与 Electron。
import assert from 'node:assert/strict'
import test from 'node:test'
import { runMain } from './main-child.mjs'

let outcome
const result = () => (outcome ??= runMain('fwd,ssh', 'forwarding'))

test('本地转发：经回环连接转发到一个回声端口，写入的内容原样读回', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.match(r.local, /^ok=1 /)
})

test('远程转发：服务端收到请求后开始监听，连到这个端口的连接经客户端转给本机的目标', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.match(r.remoteAdd, / radd port=\d+ -> /)
  assert.equal(r.remoteRoundtrip, 'R-FWD-OK\r\n')
  assert.deepEqual(Object.keys(r.remoteRule).sort(), ['bytes', 'conns', 'destPort', 'id', 'remotePort'])
  assert.equal(r.remoteRule.destPort, r.echoPort)
  /* 这一条连接来回各传了一次内容：连接数记 1，字节数记两个方向的总和 */
  assert.equal(r.remoteRule.conns, 1)
  assert.equal(r.remoteRule.bytes, 'R-FWD-OK\r\n'.length * 2)
})

test('删除远程转发规则之后，那个端口不再接受连接', () => {
  const r = result()
  assert.equal(r.ruleRemoved, true)
  assert.equal(r.remoteClosed, true)
})
