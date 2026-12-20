// 给 tests/unit/runner-settings.test.mjs 用：让 node 能加载界面组件（.tsx），不需要浏览器。
//  - .tsx 用项目里已有的 esbuild 转成 JavaScript（JSX 用 React 的自动运行时）
//  - lucide-react（图标库）换成同目录的 icons.mjs：图标与这里测的内容无关；原库是 CommonJS，按名字导入不可靠
//  - 不带扩展名的相对导入按 .ts、.tsx 的顺序补上（源码按打包工具的写法省略了扩展名）
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'esbuild'

export async function resolve(specifier, context, next) {
  if (specifier === 'lucide-react') return { url: new URL('./icons.mjs', import.meta.url).href, shortCircuit: true }
  const bare = specifier.split('?')[0]
  if (/^\.\.?\//.test(specifier) && !/\.[A-Za-z]+$/.test(bare) && context.parentURL) {
    for (const ext of ['.ts', '.tsx']) {
      const cand = new URL(specifier + ext, context.parentURL)
      if (existsSync(fileURLToPath(cand))) return { url: cand.href, shortCircuit: true }
    }
  }
  return next(specifier, context)
}

export async function load(url, context, next) {
  if (!url.endsWith('.tsx')) return next(url, context)
  const code = transformSync(readFileSync(fileURLToPath(url), 'utf8'), { loader: 'tsx', jsx: 'automatic', format: 'esm' }).code
  return { format: 'module', source: code, shortCircuit: true }
}
