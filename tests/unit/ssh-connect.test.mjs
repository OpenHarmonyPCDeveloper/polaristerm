// SSH 连接请求的测试：node --test tests/unit/ssh-connect.test.mjs
// - requestSsh：连接没有被取消时返回主进程登记的会话；等待结果期间被取消时，结果一到就关闭那个会话，
//   并报告这次连接已取消；主进程连接失败（编号小于 0）时抛出失败原因。
// - canConnectSsh：密码或密钥名称至少填了一个才能连接。
import assert from 'node:assert/strict'
import test from 'node:test'
import { SshAttemptWithdrawn, canConnectSsh, requestSsh } from '../../src/renderer/src/sshAttempt.ts'

const OPTS = { host: 'shell.example', port: 22, username: 'alice', password: 'pw', cols: 80, rows: 24 }

/* 假的连接接口：记下两次调用，返回给定的结果；kill 可以换成会出错的 */
function fakeBridge(result, kill = () => undefined) {
  const calls = { create: [], kill: [] }
  return {
    calls,
    async sshCreate(opts) { calls.create.push(opts); return result },
    kill(id) { calls.kill.push(id); return kill(id) },
  }
}

test('连接没有被取消：返回主进程登记的会话，不关闭任何会话', async () => {
  const bridge = fakeBridge({ id: 7, shell: 'ssh:shell.example' })
  const result = await requestSsh(bridge, OPTS, () => true)
  assert.deepEqual(result, { id: 7, shell: 'ssh:shell.example' })
  assert.deepEqual(bridge.calls.create, [OPTS])
  assert.deepEqual(bridge.calls.kill, [])
})

test('等待结果期间取消：结果一到就关闭那个会话，并报告这次连接已取消', async () => {
  const bridge = fakeBridge({ id: 7, shell: 'ssh:shell.example' })
  await assert.rejects(requestSsh(bridge, OPTS, () => false), SshAttemptWithdrawn)
  assert.deepEqual(bridge.calls.kill, [7])
})

test('取消时连接已经失败：没有会话可关，仍然报告这次连接已取消', async () => {
  const bridge = fakeBridge({ id: -1, shell: 'connect ECONNREFUSED' })
  await assert.rejects(requestSsh(bridge, OPTS, () => false), SshAttemptWithdrawn)
  assert.deepEqual(bridge.calls.kill, [])
})

test('关闭会话的调用出错时，仍然报告这次连接已取消', async () => {
  const bridge = fakeBridge({ id: 7, shell: 'ssh:shell.example' }, () => { throw new Error('already closed') })
  await assert.rejects(requestSsh(bridge, OPTS, () => false), SshAttemptWithdrawn)
})

test('主进程连接失败：抛出的错误带着失败原因，不关闭任何会话', async () => {
  const bridge = fakeBridge({ id: -1, shell: 'connect ECONNREFUSED' })
  await assert.rejects(requestSsh(bridge, OPTS, () => true), /connect ECONNREFUSED/)
  assert.deepEqual(bridge.calls.kill, [])
})

test('主进程连接失败、没有给出原因：错误里是一句通用的说明', async () => {
  const bridge = fakeBridge({ id: -1, shell: '' })
  await assert.rejects(requestSsh(bridge, OPTS, () => true), /连接失败/)
})

test('密码或密钥名称至少填了一个才能连接', () => {
  assert.equal(canConnectSsh('pw'), true, 'password only')
  assert.equal(canConnectSsh('pw', ''), true, 'password with an empty key name')
  assert.equal(canConnectSsh('', 'id_ed25519'), true, 'key name only')
  assert.equal(canConnectSsh('', '   '), false, 'key name made of spaces')
  assert.equal(canConnectSsh(''), false, 'neither')
  assert.equal(canConnectSsh('', undefined), false, 'neither, key name not given')
})
