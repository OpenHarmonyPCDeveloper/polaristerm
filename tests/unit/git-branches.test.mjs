// Git 面板的分支列表：当前的分支与全部分支名
import assert from 'node:assert/strict'
import test from 'node:test'
import { runMain } from './main-child.mjs'

let outcome
const result = () => (outcome ??= runMain('git-bridge', 'git-branches'))

test('只有一个分支时：它就是当前的分支', () => {
  const r = result()
  assert.equal(r.error, undefined)
  assert.equal(r.onDefault.list.length, 1)
  assert.equal(r.onDefault.current, r.onDefault.list[0])
})

test('新建分支并在它上面提交：当前的分支是新的那一个，列表里两个都有', () => {
  const r = result()
  assert.equal(r.onFeature.current, 'feature')
  assert.deepEqual([...r.onFeature.list].sort(), ['feature', r.onDefault.current])
})

test('切回原来的分支：当前的分支跟着变回去', () => {
  const r = result()
  assert.equal(r.backOnDefault.current, r.onDefault.current)
})
