// 作业工作目录的定夺与建立（不依赖 Electron）：node --test tests/unit/runner-workdir.test.mjs
// 用户 2026-12-17 的决定：鸿蒙电脑上作业的工作目录放在用户主目录下；主目录下建不出目录或写不进去时沿用应用数据目录里原来的位置。
// 全部在临时目录里做，不碰真实的主目录。
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import * as os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { register } from 'node:module'

register(new URL('./test-stubs/hooks.mjs', import.meta.url))
const { settleWorkRoot } = await import('../../src/main/runner-workdir.ts')

const tmp = (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ohpcd-workdir-test-'))
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }))
  return base
}

test('鸿蒙电脑上：作业工作目录建在用户主目录下，目录建得出来、写不写得出都真的试过', (t) => {
  const base = tmp(t)
  const userData = path.join(base, 'user')
  const home = path.join(base, 'home')
  const r = settleWorkRoot('openharmony', home, userData)
  assert.deepEqual(r, { dir: path.join(home, 'ohpcd-jobs'), inHome: true, fallback: false })
  assert.ok(fs.statSync(r.dir).isDirectory())
  // 探针文件写完就删，目录里不留东西
  assert.deepEqual(fs.readdirSync(r.dir), [])
  // 应用数据目录里原来的 work 不再建
  assert.equal(fs.existsSync(path.join(userData)), false)
})

test('主目录下建不出目录（那里是一个文件）：沿用应用数据目录里原来的位置，并记下这是退路', (t) => {
  const base = tmp(t)
  const userData = path.join(base, 'user')
  const notADir = path.join(base, 'home-is-a-file')
  fs.writeFileSync(notADir, 'x')
  const r = settleWorkRoot('openharmony', notADir, userData)
  assert.deepEqual(r, { dir: path.join(userData, 'ohpcd-runner', 'work'), inHome: false, fallback: true })
  assert.ok(fs.statSync(r.dir).isDirectory())
})

test('取不到用户主目录，或者不是鸿蒙电脑：用应用数据目录里原来的位置，不算退路', (t) => {
  const base = tmp(t)
  const userData = path.join(base, 'user')
  const home = path.join(base, 'home')
  for (const [platform, h] of [['openharmony', undefined], ['win32', home], ['darwin', home], ['linux', home]]) {
    const r = settleWorkRoot(platform, h, userData)
    assert.deepEqual(r, { dir: path.join(userData, 'ohpcd-runner', 'work'), inHome: false, fallback: false }, platform)
  }
  // 主目录没有被建出来
  assert.equal(fs.existsSync(home), false)
})

test('原来的位置也建不出来时：照实给出原来的位置（Runner 启动时会把它报出来），不抛出', (t) => {
  const base = tmp(t)
  const userData = path.join(base, 'user')
  const notADir = path.join(base, 'home-is-a-file')
  fs.writeFileSync(notADir, 'x')
  // 应用数据目录的位置本身也是一个文件：建不出 work
  const r = settleWorkRoot('openharmony', notADir, notADir)
  assert.deepEqual(r, { dir: path.join(notADir, 'ohpcd-runner', 'work'), inHome: false, fallback: true })
})
