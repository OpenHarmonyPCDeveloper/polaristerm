// 包管理器名称的写法：node --test tests/unit/harmonybrew-label.test.mjs
// 页面上的名称一律写成 Harmonybrew（b 小写）。
// 这里核对界面的源码里没有留着旧的写法，开发环境面板的导航项与软件中心的入口写的是新写法。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const sources = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  .flatMap((entry) => {
    const rel = `${dir}/${entry.name}`
    if (entry.isDirectory()) return sources(rel)
    return /\.tsx?$/.test(entry.name) ? [rel] : []
  })

test('源码里没有旧写法 HarmonyBrew', () => {
  for (const rel of sources('src')) {
    assert.equal(read(rel).includes('HarmonyBrew'), false, rel)
  }
})

test('开发环境面板的导航项与软件中心的入口写的是 Harmonybrew', () => {
  assert.match(read('src/renderer/src/DevEnvPanel.tsx'), /label: 'Harmonybrew'/)
  assert.match(read('src/renderer/src/SoftwareCenter.tsx'), /label: 'Harmonybrew'/)
})
