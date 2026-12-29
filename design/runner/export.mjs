// 导出对照表用的图片到 images/。先设置两个环境变量：
//   OHPCD_PLAYWRIGHT  Playwright 的 index.mjs
//   OHPCD_CHROME      浏览器内核的可执行文件
// 用法：node export.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const { chromium } = await import(pathToFileURL(process.env.OHPCD_PLAYWRIGHT).href)
const CHROME = process.env.OHPCD_CHROME
if (!CHROME) { console.error('请先设置 OHPCD_CHROME'); process.exit(2) }

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(here, 'images')
fs.mkdirSync(outDir, { recursive: true })
const page = pathToFileURL(path.join(here, 'runner.html')).href
const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light']

/* [输出文件名, 设计稿里的入口, 配色] */
const SHOTS = [
  ['runner-idle', 'idle', 'graphite'],
  ['runner-running', 'running', 'graphite'],
  ['runner-multi', 'multi', 'graphite'],
  ['runner-failed', 'failed', 'graphite'],
  ['runner-restart', 'restart', 'graphite'],
  ['runner-unreachable', 'unreachable', 'graphite'],
  ['runner-state-error', 'state-error', 'graphite'],
  ['runner-stopped', 'stopped', 'graphite'],
  ['runner-no-output', 'no-output', 'graphite'],
  ['runner-output-error', 'output-error', 'graphite'],
  ['runner-events', 'events', 'graphite'],
  ['runner-log', 'log', 'graphite'],
  ['runner-log-error', 'log-error', 'graphite'],
  ['runner-settings', 'settings', 'graphite'],
  ['runner-settings-dirty', 'settings-dirty', 'graphite'],
  ['runner-settings-error', 'settings-error', 'graphite'],
  ['runner-settings-github', 'settings-github', 'graphite'],
  ['runner-menu', 'menu-more', 'graphite'],
  ['runner-receipt', 'receipt', 'graphite'],
  ['runner-light', 'running', 'light'],
  ['dlg-ticket', 'ticket', 'graphite'],
  ['dlg-ticket-error', 'ticket-error', 'graphite'],
  ['dlg-github', 'github', 'graphite'],
  ['dlg-github-error', 'github-error', 'graphite'],
  ['dlg-change', 'change', 'graphite'],
  ['dlg-remove', 'remove', 'graphite'],
  ['dlg-discard', 'discard', 'graphite'],
  ...ACCENTS.map((a) => [`accent-${a}`, 'running', a]),
]

const only = process.argv[2] // 只导出名字以它开头的图片
const browser = await chromium.launch({ executablePath: CHROME, headless: true })
console.log('浏览器内核版本', browser.version())
const context = await browser.newContext({ viewport: { width: 1560, height: 978 }, deviceScaleFactor: 2 })
const tab = await context.newPage()
const errors = []
tab.on('pageerror', (e) => errors.push(String(e)))
tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

for (const [name, entry, accent] of SHOTS) {
  if (only && !name.startsWith(only)) continue
  await tab.goto(`${page}?export=${entry}&accent=${accent}`)
  await tab.waitForFunction(() => window.__ready === true, null, { timeout: 10000 })
  await tab.evaluate(() => document.fonts.ready)
  // 等打开对话框、菜单时的过渡走完再截；一直转动的进行中标记不等
  await tab.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
    .map((a) => a.finished.catch(() => {}))))
  const clip = await tab.evaluate(() => window.__clip())
  await tab.screenshot({ path: path.join(outDir, `${name}.png`), clip })
  console.log(name, Math.round(clip.width), Math.round(clip.height))
}
await browser.close()
if (errors.length) { console.error('页面报错：', errors); process.exit(1) }
