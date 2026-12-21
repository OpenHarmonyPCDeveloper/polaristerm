// 对话框对「打开它的那一次按键」不做反应：node --test tests/unit/dialog-key-guard.test.mjs
// 场景：在快速连接框里按回车打开了一个纯提示，同一次按键余下的事件落在获得焦点的按钮上，曾经把它当场按掉，
// 看上去就像没有出现过。这里测的是判定本身（dialogKeyGuard.ts）；
// Dialog.tsx 怎么接、快速连接框怎么处理回车，在 dialog.test.mjs 里按源码核对。
import assert from 'node:assert/strict'
import test from 'node:test'

const { createOpeningKeyGuard } = await import('../../src/renderer/src/dialogKeyGuard.ts')
/* 松开之后要等那一下按键处理完（判定里用 setTimeout(0)） */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

test('A dialog opened with no key held takes the next key press as usual', () => {
  const g = createOpeningKeyGuard()
  g.opened()
  g.keyDown('Enter')
  assert.equal(g.blocks(), false, 'a dialog opened by the mouse is not deaf to the keyboard')
})

test('A dialog opened while Enter is held ignores that key until it is released', async () => {
  const g = createOpeningKeyGuard()
  g.keyDown('Enter')
  g.opened()
  g.keyDown('Enter')
  assert.equal(g.blocks(), true, 'holding the key (auto-repeat) does not press anything in the dialog')
  g.keyUp('Enter')
  assert.equal(g.blocks(), true, 'the release itself is still ignored: Space clicks a button on release')
  await settle()
  assert.equal(g.blocks(), false, 'once the key is released, the next press works')
})

test('Only Enter and Space count; other keys held while a dialog opens change nothing', () => {
  const g = createOpeningKeyGuard()
  g.keyDown('a')
  g.opened()
  assert.equal(g.blocks(), false)
  g.keyDown('Shift')
  g.opened()
  assert.equal(g.blocks(), false)
})

test('While one of the keys that were held is still down, nothing is accepted', async () => {
  const g = createOpeningKeyGuard()
  g.keyDown('Enter')
  g.keyDown(' ')
  g.opened()
  g.keyUp('Enter')
  assert.equal(g.blocks(), true, 'Space is still held')
  g.keyUp(' ')
  assert.equal(g.blocks(), true)
  await settle()
  assert.equal(g.blocks(), false)
})

test('Losing the window ends the wait: the keys may have been released without a keyup reaching the page', async () => {
  const g = createOpeningKeyGuard()
  g.keyDown('Enter')
  g.opened()
  g.release()
  assert.equal(g.blocks(), false, 'the dialog is not left deaf')
  g.keyUp('Enter')
  await settle()
  assert.equal(g.blocks(), false)
})

test('A dialog opened later by the mouse, after the key was released, takes the next press as usual', async () => {
  const g = createOpeningKeyGuard()
  g.keyDown('Enter')
  g.opened()
  g.keyUp('Enter')
  await settle()
  g.opened()
  g.keyDown('Enter')
  assert.equal(g.blocks(), false)
})
