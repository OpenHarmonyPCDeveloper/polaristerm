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
const page = pathToFileURL(path.join(here, 'dialog.html')).href
const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light']

/* [输出文件名, 设计稿里的入口, 配色] */
const SHOTS = [
  ['ssh-idle', 'ssh', 'graphite'],
  ['ssh-idle-light', 'ssh', 'light'],
  ['ssh-failed', 'ssh-failed', 'graphite'],
  ['ssh-connecting', 'ssh-connecting', 'graphite'],
  ['hostkey', 'hostkey', 'graphite'],
  ['hostkey-over-ssh', 'hostkey-over-ssh', 'graphite'],
  ['jump', 'jump', 'graphite'],
  ['jump-light', 'jump', 'light'],
  ['delete', 'delete', 'graphite'],
  ['delete-light', 'delete', 'light'],
  ['notice', 'notice', 'graphite'],
  ['notice-light', 'notice', 'light'],
  ['error', 'error', 'graphite'],
  ['rename', 'rename', 'graphite'],
  ['rename-error', 'rename-error', 'graphite'],
  ['rename-light', 'rename', 'light'],
  ['perm', 'perm', 'graphite'],
  ['perm-light', 'perm', 'light'],
  ...ACCENTS.map((a) => [`accent-${a}`, 'delete', a]),
]

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const context = await browser.newContext({ viewport: { width: 1560, height: 978 }, deviceScaleFactor: 2 })
const tab = await context.newPage()
const errors = []
tab.on('pageerror', (e) => errors.push(String(e)))
tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

for (const [name, entry, accent] of SHOTS) {
  await tab.goto(`${page}?export=${entry}&accent=${accent}`)
  await tab.waitForFunction(() => window.__ready === true, null, { timeout: 10000 })
  await tab.evaluate(() => document.fonts.ready)
  const clip = await tab.evaluate(() => window.__clip())
  await tab.screenshot({ path: path.join(outDir, `${name}.png`), clip })
  console.log(name, Math.round(clip.width), Math.round(clip.height))
}
await browser.close()
if (errors.length) { console.error('页面报错：', errors); process.exit(1) }
