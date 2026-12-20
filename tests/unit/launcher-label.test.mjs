// 启动器名称的测试：node --test tests/unit/launcher-label.test.mjs
// 桌面图标旁显示的名称取自入口模块各语言资源里的入口名称（EntryAbility_label），按系统语言选用对应的资源。
// 默认资源与英文资源写产品名；这里核对两者相同，并且英文资源里没有留着工程模板的占位名称。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const resources = 'hap/ohos_hap/electron/src/main/resources'
const label = (locale) => {
  const strings = JSON.parse(fs.readFileSync(path.join(root, resources, locale, 'element', 'string.json'), 'utf8')).string
  return strings.find((s) => s.name === 'EntryAbility_label')?.value
}

test('启动器名称：英文资源的入口名称与默认资源相同，不是工程模板留下的名称', () => {
  const base = label('base')
  assert.ok(base, 'the default resources declare the entry label')
  assert.equal(label('en_US'), base, 'the English entry label matches the default one')
  assert.equal(['Electron', 'electron'].includes(base), false, 'the default entry label is the product name, not the template placeholder')
})
