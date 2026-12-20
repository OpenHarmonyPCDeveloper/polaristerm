// 启动器名称的测试：node --test tests/unit/launcher-label.test.mjs
// 桌面图标旁显示的名称取自入口模块各语言资源里的入口名称（EntryAbility_label），按系统语言选用对应的资源。
// 产品名是 PolarisTerm：这里核对默认、中文、英文三份资源写的都是它，没有留着工程模板的占位名称或别的叫法。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const resources = 'hap/ohos_hap/electron/src/main/resources'
const PRODUCT_NAME = 'PolarisTerm'
const label = (locale) => {
  const strings = JSON.parse(fs.readFileSync(path.join(root, resources, locale, 'element', 'string.json'), 'utf8')).string
  return strings.find((s) => s.name === 'EntryAbility_label')?.value
}

test('启动器名称：默认、中文、英文资源的入口名称都是产品名', () => {
  for (const locale of ['base', 'zh_CN', 'en_US']) {
    assert.equal(label(locale), PRODUCT_NAME, `the entry label of the ${locale} resources`)
  }
})

test('应用名称与入口名称相同', () => {
  const strings = JSON.parse(fs.readFileSync(path.join(root, 'hap/ohos_hap/AppScope/resources/base/element/string.json'), 'utf8')).string
  assert.equal(strings.find((s) => s.name === 'app_name')?.value, PRODUCT_NAME)
})
