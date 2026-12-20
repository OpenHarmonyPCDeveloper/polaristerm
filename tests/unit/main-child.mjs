// 在另一个进程里加载 src/main 下的一个模块，交给一个检查脚本（checks/<名字>.mjs 导出的 check），把它的结果带回来。
// 有的模块会启动监听（回环测试服务、自检用的代理），同一个进程里的测试跑完退不出去，所以另起进程。
// 检查脚本的写法：export async function check(mod, args) {}。args[0] 是这一次用的数据目录（临时目录）；
// 它返回的对象就是 runMain 的结果，它抛出的错误变成 { error }。
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

/** 在另一个进程里运行检查脚本，返回它的结果；数据目录是临时目录，跑完删除 */
export function runMain(moduleName, checkName) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), `ohpcd-${checkName}-`))
  try {
    const script = path.join(here, 'checks', `${checkName}.mjs`)
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), userData, moduleName, script], { encoding: 'utf8', timeout: 60000 })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout.trim().split('\n').at(-1))
  } finally {
    fs.rmSync(userData, { recursive: true, force: true })
  }
}

if (process.argv[2]) {
  /* 作为另一个进程的入口运行 */
  const [userData, moduleName, script] = process.argv.slice(2)
  const { createRequire, register } = await import('node:module')
  globalThis.__ohpcdHostTest = { userData, handlers: new Map(), appOn: [], quitCalls: 0 }
  await register(new URL('./test-stubs/hooks.mjs', import.meta.url))
  /* 有的模块用 require 取依赖（打包后的程序里这个 require 由打包工具提供）；这里照样提供，electron 仍然取替身 */
  const electronStub = await import('./test-stubs/electron.mjs')
  const nativeRequire = createRequire(import.meta.url)
  globalThis.require = (id) => (id === 'electron' ? electronStub : nativeRequire(id))

  let out
  try {
    /* 模块名可以用逗号分开写几个：检查脚本拿到的是以模块名为键的对象 */
    const mod = {}
    for (const name of moduleName.split(',')) {
      mod[name] = await import(pathToFileURL(path.resolve(here, '..', '..', 'src', 'main', `${name}.ts`)).href)
    }
    out = (await (await import(pathToFileURL(script).href)).check(mod, [userData])) ?? {}
  } catch (e) {
    out = { error: String((e && e.stack) || e) }
  }
  process.stdout.write(JSON.stringify(out) + '\n')
  process.exit(0)
}
