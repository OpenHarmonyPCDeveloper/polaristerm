// IPC 调用方核对的测试：node --test tests/unit/ipc-guard.test.mjs
// 用替身替换 Electron（ipcMain 只有 handle / on），直接调用经核对模块登记下来的处理函数，模拟各种来源的调用。
// 调用方核对对主进程的全部通道生效，而宿主测试用的是替换过的通道对象、不经过这个模块，所以单独测。
import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { register } from 'node:module'
import { pathToFileURL } from 'node:url'

register(new URL('./test-stubs/hooks.mjs', import.meta.url))

/* 这个模块在被加载时就包好 ipcMain；整个文件只加载一次（再加载一次会再包一层，测的就不是同一份规则） */
globalThis.__ohpcdHostTest = { userData: '', handlers: new Map(), appOn: [], quitCalls: 0 }
const { setTrustedWebContents, isOwnPage } = await import('../../src/main/ipc-guard.ts')
const { ipcMain } = await import('./test-stubs/electron.mjs')
const { debugLines } = await import('./test-stubs/heavy.mjs')

const handlers = () => globalThis.__ohpcdHostTest.handlers

test('调用方核对：只放行主窗口的主框架；子框架和其他窗口被拒绝', async () => {
  const received = []
  ipcMain.handle('t:invoke', (_e, x) => `ok:${x}`)
  ipcMain.on('t:send', (_e, x) => { received.push(x) })
  const invoke = (e) => handlers().get('t:invoke')(e, 1)
  const send = (e) => handlers().get('on:t:send')(e, 'x')
  const mainFrame = { sender: { id: 7 }, senderFrame: { parent: null } }
  const subFrame = { sender: { id: 7 }, senderFrame: { parent: {} } }
  const otherWindow = { sender: { id: 8 }, senderFrame: { parent: null } }
  // 主窗口还没有建立：那时没有页面能调用
  assert.equal(await invoke(mainFrame), 'ok:1')
  setTrustedWebContents({ id: 7 })
  // 主窗口的主框架：放行
  assert.equal(await invoke(mainFrame), 'ok:1')
  send(mainFrame)
  // 主窗口的子框架、别的窗口：拒绝
  await assert.rejects(invoke(subFrame), /untrusted sender/)
  await assert.rejects(invoke(otherWindow), /untrusted sender/)
  send(subFrame)
  send(otherWindow)
  assert.deepEqual(received, ['x'], 'messages from sub-frames and other windows are dropped')
  // 取不到帧信息、取不到发送方：来源已经是主窗口，或者根本没有发送方，不因为平台差异误伤
  assert.equal(await invoke({ sender: { id: 7 } }), 'ok:1')
  assert.equal(await invoke({}), 'ok:1')
})

test('拦截有记录：写进应用调试日志（通道名与调用方式）', async () => {
  const before = debugLines.length
  setTrustedWebContents({ id: 7 })
  ipcMain.handle('t:logged', () => 'never')
  await assert.rejects(handlers().get('t:logged')({ sender: { id: 9 }, senderFrame: { parent: null } }), /untrusted sender/)
  handlers().get('on:t:send')({ sender: { id: 9 }, senderFrame: { parent: null } }, 'x')
  const written = debugLines.slice(before).filter((l) => l.startsWith('ipc: '))
  assert.equal(written.length, 2, written.join('\n'))
  assert.ok(written[0].includes('blocked invoke') && written[0].includes('t:logged'), written[0])
  assert.ok(written[1].includes('blocked event') && written[1].includes('t:send'), written[1])
})

test('主窗口可以显示的页面：只有应用自己的那一处', () => {
  const dev = 'http://localhost:5173/'
  // 开发时：开发服务器同一个来源里的页面
  assert.equal(isOwnPage('http://localhost:5173/', dev), true)
  assert.equal(isOwnPage('http://localhost:5173/index.html', dev), true)
  assert.equal(isOwnPage('http://localhost:5173/some/route', dev), true)
  assert.equal(isOwnPage('http://localhost:51731/', dev), false, 'another port is another origin')
  assert.equal(isOwnPage('http://localhost:5173.evil.example/', dev), false)
  assert.equal(isOwnPage('https://evil.example/', dev), false)
  assert.equal(isOwnPage('file:///tmp/evil.html', dev), false, 'a local file is not the app page while developing')
  // 打包后：渲染层目录下的本地文件
  const pack = pathToFileURL(path.resolve('/app/resources/app/out/renderer') + path.sep).href
  assert.equal(isOwnPage(pathToFileURL(path.resolve('/app/resources/app/out/renderer/index.html')).href, pack), true)
  assert.equal(isOwnPage(pack, pack), true)
  assert.equal(isOwnPage(pathToFileURL(path.resolve('/app/resources/app/out/renderer/help.html')).href, pack), true)
  assert.equal(isOwnPage(pathToFileURL(path.resolve('/app/resources/app/out/renderer-other/index.html')).href, pack), false, 'a sibling directory is not the app page')
  assert.equal(isOwnPage(pathToFileURL(path.resolve('/storage/Users/me/Downloads/evil.html')).href, pack), false, 'a downloaded page must not get the preload script')
  assert.equal(isOwnPage('https://evil.example/', pack), false)
  assert.equal(isOwnPage('about:blank', pack), false)
  assert.equal(isOwnPage('not a url', pack), false)
})
