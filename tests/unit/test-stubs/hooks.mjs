// 给 tests/unit/runner-host.test.mjs、ipc-guard.test.mjs 与经 main-child.mjs 运行的用例用：替换宿主依赖的模块，让宿主能在本机、不装 Electron 直接跑。
//  - electron → 同目录的 electron.mjs（替身）
//  - ./pty 与 ./devenv → 同目录的 heavy.mjs（这两个模块带着终端与原生依赖，与这里测的逻辑无关）：
//    runner-host.ts 与 ipc-guard.ts 里的 ./pty，以及 ssh.ts、keys.ts、ssh-agent.ts、vault.ts、git-bridge.ts、fwd.ts、remote-access.ts 里的 ./pty
//    （这些模块在导入时就取 ./pty）
//  - 不带扩展名的相对导入补上 .ts（源码按打包工具的写法省略了扩展名，Node 直接加载时要写全）
const here = (name) => new URL(`./${name}`, import.meta.url).href
/* 父模块的文件名（导入时带的查询串、片段不算） */
const base = (url) => {
  const clean = url.split(/[?#]/, 1)[0]
  return clean.slice(clean.lastIndexOf('/'))
}
const hostsOfPty = new Set([
  '/runner-host.ts', '/ipc-guard.ts',
  '/ssh.ts', '/keys.ts', '/ssh-agent.ts', '/vault.ts', '/git-bridge.ts', '/fwd.ts', '/remote-access.ts',
])

export async function resolve(specifier, context, next) {
  if (specifier === 'electron') return { url: here('electron.mjs'), shortCircuit: true }
  const parent = context.parentURL || ''
  if (hostsOfPty.has(base(parent)) && (specifier === './pty' || (parent.includes('/runner-host.ts') && specifier === './devenv'))) {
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
