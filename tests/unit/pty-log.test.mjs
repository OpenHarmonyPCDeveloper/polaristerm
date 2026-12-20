// 调试日志在退出时的写法：退出流程开始之后，缓冲里的日志立即写进文件，之后的每一行也直接写文件。
// 应用退出时，进程在下一次定时写出之前就结束；不这样做，退出时的那几行日志不会留在文件里。
// 这里在另一个进程里运行日志模块本身（TypeScript 的类型由 Node 去掉），临时目录换成这一份测试自己的，
// 日志文件不会和开发机上的应用日志混在一起。
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
/* Windows 上动态导入要写 file:// 地址 */
const logModule = pathToFileURL(path.join(root, 'src', 'main', 'pty.ts')).href

function run(lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pty-log-test-'))
  try {
    const script = [
      "const { ptyDebugLog, ptyDebugLogWriteDirect } = await import(process.argv[1])",
      ...lines,
      /* 进程像退出时一样马上结束，不等定时写出 */
      'process.exit(0)'
    ].join('\n')
    /* Windows 看 TEMP、TMP，类 Unix 看 TMPDIR */
    const env = { ...process.env, TEMP: dir, TMP: dir, TMPDIR: dir }
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', script, logModule], { env, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    const file = path.join(dir, 'pty-debug.log')
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : []
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

test('退出流程开始之后，缓冲里的日志和之后的每一行都立即写进文件', () => {
  const lines = run([
    "ptyDebugLog('t', 'buffered line')",
    'ptyDebugLogWriteDirect()',
    "ptyDebugLog('t', 'line written directly')"
  ])
  assert.equal(lines.length, 2)
  assert.match(lines[0], /\[t\] buffered line$/)
  assert.match(lines[1], /\[t\] line written directly$/)
})

test('没有进入退出流程时，日志照旧先放进缓冲', () => {
  /* 进程马上结束时缓冲里的那一行还没有写进文件——这正是退出时要改成直接写文件的原因 */
  const lines = run(["ptyDebugLog('t', 'buffered line')"])
  assert.deepEqual(lines, [])
})
