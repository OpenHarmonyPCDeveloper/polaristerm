// 文件传输面板里传输目标的测试：node --test tests/unit/sftp-instances.test.mjs
// 面板为每个连接保存一个传输目标。跟随 SSH 标签的目标，在它跟随的连接关闭后改跟另一条连接；
// 已经没有连接时编号置空（面板显示「未建立连接」，不再显示上一次的文件列表）。
// 仅用于文件传输的连接不跟随标签，不受影响。
import assert from 'node:assert/strict'
import test from 'node:test'
import { register } from 'node:module'

register(new URL('./test-stubs/jsx.mjs', import.meta.url))
const { retargetInstances } = await import('../../src/renderer/src/SftpPanel.tsx')

const inst = (over = {}) => ({ key: 1, sid: 11, host: 'shell.example', standalone: false, localPath: '/tmp', remotePath: '.', ...over })

test('目标连接还在：原样返回', () => {
  const before = [inst()]
  assert.deepEqual(retargetInstances(before, [{ ptyId: 11, host: 'shell.example' }]), before)
})

test('目标连接已关闭，还有别的 SSH 连接：改跟新的连接，保存的路径不变', () => {
  const [after] = retargetInstances([inst()], [{ ptyId: 12, host: 'backup.example' }])
  assert.equal(after.sid, 12)
  assert.equal(after.host, 'backup.example')
  assert.equal(after.localPath, '/tmp')
  assert.equal(after.remotePath, '.')
  assert.equal(after.standalone, false)
})

test('目标连接已关闭，没有 SSH 连接：编号置空', () => {
  const [after] = retargetInstances([inst()], [])
  assert.equal(after.sid, null)
  assert.equal(after.localPath, '/tmp')
  assert.equal(after.remotePath, '.')
})

test('仅用于文件传输的连接：不受 SSH 标签开关的影响', () => {
  const own = inst({ key: 2, sid: 99, standalone: true, host: 'files.example' })
  assert.deepEqual(retargetInstances([own], []), [own])
  assert.deepEqual(retargetInstances([own], [{ ptyId: 12, host: 'backup.example' }]), [own])
})

test('几个目标各按各的情况处理', () => {
  const result = retargetInstances(
    [inst({ key: 1 }), inst({ key: 2, sid: 12 }), inst({ key: 3, standalone: true, sid: 99 })],
    [{ ptyId: 12, host: 'backup.example' }],
  )
  assert.deepEqual(result.map((i) => [i.key, i.sid]), [[1, 12], [2, 12], [3, 99]])
})
