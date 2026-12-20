// 回环测试服务（主机名填 2222 时应用自己启动的内置 SSH 服务）的文件传输：
// 列目录、取属性、新建目录、改名、删除、写入和读回。服务端的 SFTP 回复由 ssh2 库发出，
// 这里用真正的 ssh2 客户端连上去核对，不依赖鸿蒙与 Electron。
import assert from 'node:assert/strict'
import test from 'node:test'
import { runMain } from './main-child.mjs'

let outcome
const result = () => (outcome ??= runMain('ssh', 'loopback-sftp'))

test('回环测试服务上的一轮文件传输没有出错', () => {
  assert.equal(result().error, undefined)
})

test('列目录：目录看得出是目录，文件的大小是真实大小', () => {
  const byName = Object.fromEntries(result().listed.map((e) => [e.name, e]))
  assert.deepEqual(Object.keys(byName).sort(), ['a.txt', 'sub'])
  assert.equal(byName.sub.dir, true)
  assert.equal(byName['a.txt'].dir, false)
  assert.equal(byName['a.txt'].size, 10)
})

test('取属性：文件的大小正确；不存在的路径报「没有这个文件」', () => {
  assert.equal(result().fileSize, 10)
  assert.equal(result().missingCode, 2)
})

test('新建目录、改名、删除：每一步之后列目录看到的结果都对', () => {
  const r = result()
  assert.equal(r.newDirIsDir, true)
  assert.ok(r.afterRename.includes('renamed-dir'))
  assert.ok(!r.afterRename.includes('new-dir'))
  assert.ok(!r.afterRemove.includes('renamed-dir'))
})

test('写入的文件读回的内容一致', () => {
  assert.equal(result().readBack, 'written over sftp')
})
