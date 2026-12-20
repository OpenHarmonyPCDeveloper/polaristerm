// 「复制」按钮的复制与反馈（不依赖浏览器，用几个替身对象代替 document、按钮与剪贴板）：node --test tests/unit/runner-copybutton.test.mjs
// - 支持 Invoker Commands 的内核只接 command 事件（捕获阶段）；不支持的内核只接点击；两条路不会同时接上
// - 复制的内容就是按钮指向的那个元素的文字；成功与失败都显示出来，失败时按钮照样可以按
// - 连着两次复制成功：第二句与第一句不一样，读屏软件会再读一遍；显示一会儿之后收起
import assert from 'node:assert/strict'
import test from 'node:test'
import { register } from 'node:module'

register(new URL('./test-stubs/jsx.mjs', import.meta.url))
const { attachCopyListeners } = await import('../../src/renderer/src/copyButton.ts')

/* 几个替身：只要复制按钮用得到的那几个成员 */
class El {
  constructor(p = {}) { this.attrs = {}; Object.assign(this, p) }
  setAttribute(k, v) { this.attrs[k] = v }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null }
  removeAttribute(k) { delete this.attrs[k] }
  matches() { return false }
  closest() { return null }
}
class HEl extends El { text = ''; get innerText() { return this.text } }
class Btn extends HEl {
  constructor(p) { super(p); this.attrs = { command: '--copy', commandfor: 'p1' } }
  closest() { return this }
  get offsetWidth() { return 24 }
}
class Ico extends El { constructor(btn) { super(); this.btn = btn } closest() { return this.btn } }

function fake(t, { commandEvent, fail }) {
  const saved = new Map()
  const set = (k, v) => { saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k)); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }) }
  const listeners = { command: [], click: [] }
  const timers = []
  const cleared = []
  const copied = []
  const target = Object.assign(new HEl(), { text: '\n  /storage/Users/currentUser/ohpcd-jobs  \n' })
  const button = new Btn()
  const tip = Object.assign(new El(), { textContent: '' })
  button.nextElementSibling = tip
  set('window', commandEvent ? { CommandEvent: class CommandEvent {} } : {})
  set('document', {
    addEventListener: (type, fn, capture) => { listeners[type].push({ fn, capture }) },
    removeEventListener: (type, fn) => { listeners[type] = listeners[type].filter((l) => l.fn !== fn) },
    getElementById: (id) => (id === 'p1' ? target : null),
  })
  set('navigator', { clipboard: { writeText: async (text) => { copied.push(text); if (fail) throw new Error('denied') } } })
  set('Element', El); set('HTMLElement', HEl); set('HTMLButtonElement', Btn)
  set('requestAnimationFrame', (fn) => { fn() })
  set('setTimeout', (fn, ms) => { timers.push({ fn, ms }); return timers.length })
  set('clearTimeout', (id) => { cleared.push(id) })
  t.after(() => { for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k] } })
  return { listeners, timers, cleared, copied, target, button, tip }
}

const settle = () => new Promise((r) => setImmediate(r))

test('支持 Invoker Commands 的内核：只在 document 上用捕获阶段接 command 事件，不接点击；事件里的按钮与目标元素就是要复制的那一对', async (t) => {
  const f = fake(t, { commandEvent: true })
  const detach = attachCopyListeners()
  assert.equal(f.listeners.command.length, 1)
  assert.equal(f.listeners.command[0].capture, true)
  assert.equal(f.listeners.click.length, 0)
  const { fn } = f.listeners.command[0]
  // 别的命令、来源不是按钮、目标不是元素：都不复制
  fn({ command: '--other', source: f.button, target: f.target })
  fn({ command: '--copy', source: new El(), target: f.target })
  fn({ command: '--copy', source: f.button, target: {} })
  await settle()
  assert.deepEqual(f.copied, [])
  fn({ command: '--copy', source: f.button, target: f.target })
  await settle()
  assert.deepEqual(f.copied, ['/storage/Users/currentUser/ohpcd-jobs'])
  detach()
  assert.equal(f.listeners.command.length, 0)
})

test('不支持 Invoker Commands 的内核：只接点击；点在按钮里的图标上也算点了这个按钮；目标元素找不到时不复制', async (t) => {
  const f = fake(t, {})
  const detach = attachCopyListeners()
  assert.equal(f.listeners.command.length, 0)
  assert.equal(f.listeners.click.length, 1)
  const { fn } = f.listeners.click[0]
  fn({ target: new Ico(f.button), defaultPrevented: false })
  await settle()
  assert.deepEqual(f.copied, ['/storage/Users/currentUser/ohpcd-jobs'])
  fn({ target: new El(), defaultPrevented: false })
  fn({ target: null, defaultPrevented: false })
  fn({ target: new Ico(f.button), defaultPrevented: true })
  f.button.attrs.commandfor = 'missing'
  fn({ target: new Ico(f.button), defaultPrevented: false })
  await settle()
  assert.equal(f.copied.length, 1)
  detach()
  assert.equal(f.listeners.click.length, 0)
})

test('复制成功：按钮记下结果（换成对勾）、上方的提示写「已复制」；两秒后收起。连着两次成功时第二句多一个空格', async (t) => {
  const f = fake(t, { commandEvent: true })
  attachCopyListeners()
  const fire = () => f.listeners.command[0].fn({ command: '--copy', source: f.button, target: f.target })
  fire()
  await settle()
  assert.equal(f.button.attrs['data-copied'], '')
  assert.equal(f.button.attrs['data-failed'], undefined)
  assert.equal(f.tip.textContent, '已复制')
  assert.equal(f.timers.length, 1)
  assert.equal(f.timers[0].ms, 2000)
  // 还没收起时又复制了一次：重新计时
  fire()
  await settle()
  assert.equal(f.tip.textContent, '已复制\u00A0')
  assert.equal(f.timers.length, 2)
  assert.deepEqual(f.cleared, [1])
  // 到时间：收起
  f.timers[1].fn()
  assert.equal(f.button.attrs['data-copied'], undefined)
  assert.equal(f.tip.textContent, '')
  // 按钮从始至终没有被设成不可按
  assert.equal(f.button.attrs.disabled, undefined)
})

test('剪贴板用不了：提示写「复制失败」、按钮变红，仍然可以按；下一次成功时换成成功的样子', async (t) => {
  const f = fake(t, { commandEvent: true, fail: true })
  attachCopyListeners()
  const fire = () => f.listeners.command[0].fn({ command: '--copy', source: f.button, target: f.target })
  fire()
  await settle()
  assert.equal(f.button.attrs['data-failed'], '')
  assert.equal(f.button.attrs['data-copied'], undefined)
  assert.equal(f.tip.textContent, '复制失败')
  assert.equal(f.button.attrs.disabled, undefined)
  // 剪贴板恢复了
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async () => {} } }, configurable: true, writable: true })
  fire()
  await settle()
  assert.equal(f.button.attrs['data-copied'], '')
  assert.equal(f.button.attrs['data-failed'], undefined)
  assert.equal(f.tip.textContent, '已复制')
})

test('要复制的元素里没有内容：不调用剪贴板，也不显示提示', async (t) => {
  const f = fake(t, { commandEvent: true })
  attachCopyListeners()
  f.target.text = '   '
  f.listeners.command[0].fn({ command: '--copy', source: f.button, target: f.target })
  await settle()
  assert.deepEqual(f.copied, [])
  assert.equal(f.tip.textContent, '')
  assert.equal(f.timers.length, 0)
})
