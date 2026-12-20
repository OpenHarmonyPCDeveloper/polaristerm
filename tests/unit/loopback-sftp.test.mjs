// 回环测试服务（主机名填 2222 时应用自己启动的内置 SSH 服务）的文件传输：
// 列目录、取属性、新建目录、改名、删除、写入和读回。服务端的 SFTP 回复由 ssh2 库发出，
// 这里用真正的 ssh2 客户端连上去核对，不依赖鸿蒙与 Electron。实际连接在另一个进程里做（loopback-sftp-child.mjs）。
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const child = path.join(path.dirname(fileURLToPath(import.meta.url)), 'loopback-sftp-child.mjs')

/** 建一个临时目录，里面有一个子目录和一个 10 字节的文件；让另一个进程连上回环测试服务，对它做一轮操作 */
function run() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ohpcd-loopback-sftp-'))
  try {
    const userData = path.join(base, 'user-data')
    const dir = path.join(base, 'files')
    fs.mkdirSync(userData)
    fs.mkdirSync(path.join(dir, 'sub'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'a.txt'), '0123456789')
    /* SFTP 里的路径一律用斜杠 */
    const remote = dir.replace(/\\/g, '/')
    const r = spawnSync(process.execPath, [child, userData, remote], { encoding: 'utf8', timeout: 60000 })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout.trim().split('\n').at(-1))
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
}

let outcome
const result = () => (outcome ??= run())

test('回环测试服务上的一轮文件传输没有出错', () => {
  const r = result()
  assert.equal(r.error, undefined)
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
