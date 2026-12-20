// 「复制公钥」的测试：node --test tests/unit/keys-copy-pub.test.mjs
// 主进程读公钥时返回 { ok, line }（读取失败时是 { ok: false, error }），公钥内容在 line 里。
// 复制只认 line：读到内容并且写进了剪贴板才算成功，按钮才切换成「已复制」。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { register } from 'node:module'
import { fileURLToPath } from 'node:url'

register(new URL('./test-stubs/jsx.mjs', import.meta.url))
const { copyPublicKey } = await import('../../src/renderer/src/KeysPanel.tsx')

const LINE = 'ssh-ed25519 EXAMPLEEXAMPLEEXAMPLEEXAMPLEEXAMPLEEXAMPLE example'

/* 记下写进剪贴板的内容；writeFails 为真时写入出错 */
const clipboard = (writeFails = false) => {
  const written = []
  const writeText = async (text) => {
    if (writeFails) throw new Error('clipboard unavailable')
    written.push(text)
  }
  return { written, writeText }
}

test('公钥读到了：写进剪贴板的内容与读到的一字不差，返回成功', async () => {
  const board = clipboard()
  const asked = []
  const ok = await copyPublicKey(async (name) => { asked.push(name); return { ok: true, line: LINE } }, board.writeText, 'deploy-key')
  assert.equal(ok, true)
  assert.deepEqual(asked, ['deploy-key'])
  assert.deepEqual(board.written, [LINE])
})

test('读取失败：不写剪贴板，返回失败', async () => {
  const board = clipboard()
  const ok = await copyPublicKey(async () => ({ ok: false, error: 'no public key' }), board.writeText, 'deploy-key')
  assert.equal(ok, false)
  assert.deepEqual(board.written, [])
})

test('读取成功但没有内容：不写剪贴板，返回失败', async () => {
  for (const result of [{ ok: true }, { ok: true, line: '' }]) {
    const board = clipboard()
    const ok = await copyPublicKey(async () => result, board.writeText, 'deploy-key')
    assert.equal(ok, false)
    assert.deepEqual(board.written, [])
  }
})

test('写入剪贴板时出错：返回失败', async () => {
  const board = clipboard(true)
  const ok = await copyPublicKey(async () => ({ ok: true, line: LINE }), board.writeText, 'deploy-key')
  assert.equal(ok, false)
})

test('读取时出错：返回失败，不写剪贴板', async () => {
  const board = clipboard()
  const ok = await copyPublicKey(async () => { throw new Error('ipc closed') }, board.writeText, 'deploy-key')
  assert.equal(ok, false)
  assert.deepEqual(board.written, [])
})

test('按钮只在复制成功之后切换成「已复制」', () => {
  const src = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/renderer/src/KeysPanel.tsx'), 'utf8')
  assert.equal(src.includes('String(pub)'), false, 'the whole result object is no longer written to the clipboard')
  const at = src.indexOf('const copyPub')
  assert.ok(at >= 0, 'KeysPanel defines copyPub')
  const body = src.slice(at, at + 500)
  assert.match(body, /copyPublicKey\(/, 'copyPub goes through copyPublicKey')
  assert.match(body, /\.then\(\(ok\) => \{\r?\n\s+if \(!ok\) return\r?\n\s+setCopied\(name\)/, 'the button changes only after a successful copy')
})
