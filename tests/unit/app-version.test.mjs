// 应用版本号的测试：node --test tests/unit/app-version.test.mjs
// 版本号曾经各写各的：打进安装包的版本文件写 0.1.0，工程配置里的应用版本是 1.0.0，设置页「关于」里又写死一行——
// 装到设备上，「复制诊断」说 0.1.0，安装包文件名说 1.0.0。这里核对三处版本号一致，并且页面上没有写死的版本号。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
/* 打进安装包的版本文件带字节序标记 */
const readJson = (rel) => JSON.parse(read(rel).replace(/^\uFEFF/, ''))

test('应用版本号在三个地方一致：工程根目录、打进安装包的版本文件、工程配置里的应用版本', () => {
  const rootVersion = readJson('package.json').version
  const packaged = readJson('packaging/app/package.json')
  const lock = readJson('package-lock.json')
  assert.match(rootVersion, /^\d+\.\d+\.\d+$/)
  assert.equal(packaged.version, rootVersion, 'the version file packed into the app')
  assert.equal(packaged.name, readJson('package.json').name, 'the packed version file keeps the app name')
  assert.equal(lock.version, rootVersion, 'package-lock.json (top)')
  assert.equal(lock.packages[''].version, rootVersion, 'package-lock.json (root package)')
  /* 运行时读的是打进安装包的那一份；安装包文件名与系统登记的版本取自工程配置（调试包带 -dev 后缀，发行包由出包脚本改写） */
  const scope = read('hap/ohos_hap/AppScope/app.json5')
  const declared = /"versionName":\s*"(\d+\.\d+\.\d+)[^"]*"/.exec(scope)
  assert.ok(declared, 'AppScope/app.json5 declares versionName')
  assert.equal(declared[1], rootVersion, 'AppScope/app.json5 versionName (without suffix)')
})

test('设置页「关于」里的版本号取运行时的值，没有写死的版本号', () => {
  const src = read('src/renderer/src/Settings.tsx')
  assert.equal(/\d+\.\d+\.\d+/.test(src), false, 'Settings.tsx contains a hard-coded version number')
  assert.match(src, /window\.terminal\.appVersion\(\)/)
})
