// 应用外壳里按源码核对的几处：node --test tests/unit/shell-source.test.mjs
// App.tsx 依赖大量运行时对象，仓库里也没有浏览器类的测试工具，这几处没法在测试里渲染和点击，所以按源码核对写法。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

test('主机密钥确认框在 SSH 密码框之上，在各类提示和菜单之下', () => {
  /* 首次连接时两个框同时出现：确认框在下面时，「拒绝」「信任并连接」点不到，点击落在密码框的遮罩上成了「取消」 */
  const app = read('src/renderer/src/App.tsx')
  const at = app.indexOf('{hostkeyReq && (')
  assert.ok(at >= 0, 'App.tsx renders the host key confirmation')
  const overlay = /<div className="overlay" style=\{\{ zIndex: (\d+) \}\}>/.exec(app.slice(at, at + 300))
  assert.ok(overlay, 'the host key confirmation sits on an overlay that declares zIndex')
  const confirmZ = Number(overlay[1])
  const css = read('src/renderer/src/app.css')
  const dialogZ = /\.overlay\s*\{[^}]*z-index:\s*(\d+)/.exec(css)
  assert.ok(dialogZ, 'app.css gives .overlay a z-index')
  assert.ok(confirmZ > Number(dialogZ[1]), `the confirmation (${confirmZ}) is above the SSH password dialog (${dialogZ[1]})`)
  assert.ok(confirmZ < 1400, `the confirmation (${confirmZ}) stays below notices and menus (1400 and up)`)
})

test('ACP permission request: the backdrop has no click handler, so an answer comes only from the option the user picks', () => {
  /* 点到对话框外面曾经等于回答第一个选项，Agent 得到的就是「允许」 */
  const panels = read('src/renderer/src/Panels.tsx')
  const at = panels.indexOf('ACP 权限请求弹窗')
  assert.ok(at >= 0, 'Panels.tsx renders the ACP permission request')
  const overlay = /<div className="overlay"[^>]*>/.exec(panels.slice(at, at + 400))
  assert.ok(overlay, 'the permission request sits on an overlay')
  assert.equal(/onClick/.test(overlay[0]), false, 'clicking the backdrop must not answer the request')
  assert.equal(panels.includes('permReq.options[0]'), false, 'no code answers with the first option on the user\'s behalf')
})
