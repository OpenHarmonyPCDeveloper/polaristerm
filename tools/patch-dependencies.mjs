#!/usr/bin/env node
/*
 * tools/patch-dependencies.mjs — 把 node_modules 里的第三方包整理成本项目构建时需要的样子。
 *
 * 重新 npm ci 之后包是原样，所以每一处改动都写成可以重复运行的一步：
 *   1. 精确的替换。文件里既没有原文、也没有改后的文字时，脚本停下来并返回 1：包更新了，这处改动要重新看过。
 *      已经改过的文件不再改。
 *   2. 去掉会让打包停下来的包。包不在时不做任何事。
 *
 * npm ci 之后自动运行（package.json 的 postinstall），构建输入脚本也会再运行一次：安装时关掉了
 * 生命周期脚本（npm ci --ignore-scripts）的情况下，改动仍然会在构建前准备好。
 *
 * 1. 替换
 * @novnc/novnc 1.7.0  core/util/browser.js
 *   这个包在加载时用顶层的 await 判断浏览器能否用 WebCodecs 解码 H.264。页面打成的包不能有顶层的
 *   await，所以这里把判断固定为「不能」：不提供 H.264 编码，走其余的编码。
 *
 * 2. 去掉的包
 * cpu-features、buildcheck
 *   ssh2 的可选包（buildcheck 是 cpu-features 依赖的）。主进程的包里带着一份 ssh2 的代码（src\main\ssh.ts
 *   从它导入了一个类），cpu-features 在 node_modules 里而没有编译出来的原生库时，打包会停在
 *   “Could not resolve … cpufeatures.node”；只安装、不运行包里的脚本时，它就是这个状态。应用不用这个包：
 *   随应用发布的 Node 模块里没有它，ssh2 在运行时拿不到它就继续运行。
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))

const changes = [
  {
    file: 'node_modules/@novnc/novnc/core/util/browser.js',
    from: 'supportsWebCodecsH264Decode = await _checkWebCodecsH264DecodeSupport();',
    to: 'supportsWebCodecsH264Decode = false; // PATCHED: no top-level await for esbuild IIFE'
  }
]

const removedPackages = ['cpu-features', 'buildcheck']

let failed = 0
for (const c of changes) {
  const path = join(root, c.file)
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    console.log(`[patch] not found: ${c.file}`)
    failed++
    continue
  }
  if (text.includes(c.to)) {
    console.log(`[patch] already applied: ${c.file}`)
    continue
  }
  const count = text.split(c.from).length - 1
  if (count !== 1) {
    console.log(`[patch] ${c.file}: the original text is found ${count} times, expected 1. The package changed; look at this change again.`)
    failed++
    continue
  }
  writeFileSync(path, text.replace(c.from, c.to))
  console.log(`[patch] applied: ${c.file}`)
}

for (const name of removedPackages) {
  const dir = join(root, 'node_modules', name)
  if (!existsSync(dir)) continue
  rmSync(dir, { recursive: true, force: true })
  console.log(`[remove] removed a package that stops the bundler: ${name}`)
}

process.exit(failed ? 1 : 0)
