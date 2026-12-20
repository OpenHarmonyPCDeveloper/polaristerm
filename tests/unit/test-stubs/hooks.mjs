// 给 tests/unit/runner-host.test.mjs 与 tests/unit/ipc-guard.test.mjs 用：替换宿主依赖的模块，让宿主能在本机、不装 Electron 直接跑。
//  - electron → 同目录的 electron.mjs（只有 app、ipcMain 与 shell 三个替身）
//  - runner-host.ts 里的 ./pty 与 ./devenv、ipc-guard.ts 里的 ./pty → 同目录的 heavy.mjs
//    （这两个模块带着终端与原生依赖，与这里测的逻辑无关）
//  - 不带扩展名的相对导入补上 .ts（源码按打包工具的写法省略了扩展名，Node 直接加载时要写全）
const here = (name) => new URL(`./${name}`, import.meta.url).href
const hostModule = (url) => url.includes('/runner-host.ts') || url.includes('/ipc-guard.ts')

export async function resolve(specifier, context, next) {
  if (specifier === 'electron') return { url: here('electron.mjs'), shortCircuit: true }
  const parent = context.parentURL || ''
  if (hostModule(parent) && (specifier === './pty' || (parent.includes('/runner-host.ts') && specifier === './devenv'))) {
    return { url: here('heavy.mjs'), shortCircuit: true }
  }
  const bare = specifier.split('?')[0]
  if (/^\.\.?\//.test(specifier) && !/\.[A-Za-z]+$/.test(bare)) {
    try {
      return await next(`${specifier}.ts`, context)
    } catch {
      /* 不是省略了扩展名的情况：按原样解析，让真正的报错露出来 */
    }
  }
  return next(specifier, context)
}
