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
const page = pathToFileURL(path.join(here, 'sidebar.html')).href
const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light']

/* [输出文件名, 设计稿里的入口, 配色] */
const SHOTS = [
  ['sidebar-normal', 'normal', 'graphite'],
  ['sidebar-normal-light', 'normal', 'light'],
  ['sidebar-loading', 'loading', 'graphite'],
  ['sidebar-error', 'error', 'graphite'],
  ['sidebar-empty', 'empty', 'graphite'],
  ['sidebar-filter', 'filter', 'graphite'],
  ['sidebar-saved', 'saved', 'graphite'],
  ['menu-bottom', 'menu-bottom', 'graphite'],
  ['menu-ftp', 'menu-ftp', 'graphite'],
  ['menu-move', 'menu-move', 'graphite'],
  ['menu-groups', 'menu-groups', 'graphite'],
  ['new-empty', 'new', 'graphite'],
  ['new-filled', 'new-filled', 'graphite'],
  ['new-light', 'new-filled', 'light'],
  ['new-error', 'new-error', 'graphite'],
  ['edit', 'edit', 'graphite'],
  ['save-profile', 'save-profile', 'graphite'],
  ['cannot-save', 'cannot-save', 'graphite'],
  ['close-tab', 'close-tab', 'graphite'],
  ['telnet-error', 'telnet-error', 'graphite'],
  ['quick', 'quick', 'graphite'],
  ['editor', 'editor', 'graphite'],
  ['editor-error', 'editor-error', 'graphite'],
  ['editor-close', 'editor-close', 'graphite'],
  ['editor-large', 'editor-large', 'graphite'],
  ['editor-opening', 'editor-opening', 'graphite'],
  ['vault', 'vault', 'graphite'],
  ['keys', 'keys', 'graphite'],
  ['keys-light', 'keys', 'light'],
  ['keys-empty', 'keys-empty', 'graphite'],
  ['keygen', 'keygen', 'graphite'],
  ...ACCENTS.map((a) => [`accent-${a}`, 'normal', a]),
]

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
console.log('浏览器内核版本', browser.version())
const context = await browser.newContext({ viewport: { width: 1560, height: 978 }, deviceScaleFactor: 2 })
const tab = await context.newPage()
const errors = []
tab.on('pageerror', (e) => errors.push(String(e)))
tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

for (const [name, entry, accent] of SHOTS) {
  await tab.goto(`${page}?export=${entry}&accent=${accent}`)
  await tab.waitForFunction(() => window.__ready === true, null, { timeout: 10000 })
  await tab.evaluate(() => document.fonts.ready)
  // 等打开对话框、菜单时的过渡走完再截（转圈这类无限循环的动画不等）
  await tab.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity)
    .map((a) => a.finished.catch(() => {}))))
  const clip = await tab.evaluate(() => window.__clip())
  await tab.screenshot({ path: path.join(outDir, `${name}.png`), clip })
  console.log(name, Math.round(clip.width), Math.round(clip.height))
}
await browser.close()
if (errors.length) { console.error('页面报错：', errors); process.exit(1) }
