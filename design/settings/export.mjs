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
const page = pathToFileURL(path.join(here, 'settings.html')).href
const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light']

/* [输出文件名, 设计稿里的网址参数, 像素比, 截图前的操作, 截的范围] */
const SHOTS = [
  ['general', 'state=running', 2],
  ['general-light', 'state=running&accent=light', 2],
  ['general-now-fonts', 'state=running&scale=now', 2],
  ['general-zoom85', 'state=running&zoom=85', 2],
  ['ssh-off', 'state=off', 1.5],
  ['ssh-failed', 'state=failed', 1.5],
  ['ssh-starting', 'state=off', 1.5, 'ssh-starting'],
  ['loading', 'state=loading', 1.5],
  ['load-failed', 'state=error', 1.5],
  ['bind-all', 'bind=all', 1.5],
  ['port-error', 'state=running', 1.5, 'port-error'],
  ['port-saved', 'state=running', 1.5, 'port-saved'],
  ['update-checking', 'state=running', 1.5, 'update-check'],
  ['update-latest', 'state=running&update=latest', 1.5],
  ['update-new', 'state=running&update=new', 1.5],
  ['update-failed', 'state=running&update=failed', 1.5],
  ['hover-nav', 'state=running', 1, 'hover-nav'],
  ['focus-nav', 'state=running&focus=nav', 1],
  ['focus-switch', 'state=running&focus=switch', 1],
  ['focus-option', 'state=running&focus=option', 1],
  ['focus-input', 'state=running&focus=input', 1],
  ['focus-button', 'state=running&focus=button', 1],
  ['focus-close', 'state=running&focus=close', 1],
  ['name-polaristerm', 'state=running', 2, '', 'row'],
  ...ACCENTS.map((a) => [`accent-${a}`, `state=running&accent=${a}`, 1]),
]

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const errors = []
const contexts = new Map()
for (const ratio of new Set(SHOTS.map((shot) => shot[2]))) {
  contexts.set(ratio, await browser.newContext({ viewport: { width: 1560, height: 978 }, deviceScaleFactor: ratio }))
}

async function beforeShot(tab, action) {
  if (action === 'port-error' || action === 'port-saved') {
    await tab.focus('#port')
    await tab.keyboard.press('Control+A')
    await tab.keyboard.type(action === 'port-error' ? '70000' : '2200')
    await tab.keyboard.press('Tab')
    await tab.waitForTimeout(200)
  } else if (action === 'update-check') {
    await tab.click('#update-check')
    await tab.waitForTimeout(150)
  } else if (action === 'hover-nav') {
    await tab.hover('#tab-network')
    await tab.waitForTimeout(200)
  } else if (action === 'ssh-starting') {
    // 打开开关后 0.7 秒内是「正在启动…」
    await tab.click('#ssh-on')
    await tab.mouse.move(900, 640)
    await tab.waitForTimeout(250)
  }
}

for (const [name, query, ratio, action = '', scope = 'window'] of SHOTS) {
  const context = contexts.get(ratio)
  const tab = await context.newPage()
  tab.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  tab.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`) })
  await tab.goto(`${page}?export=1&${query}`)
  await tab.waitForFunction(() => window.__ready === true, null, { timeout: 10000 })
  await tab.evaluate(() => document.fonts.ready)
  await tab.waitForTimeout(350)
  await beforeShot(tab, action)
  const clip = await tab.evaluate((s) => (s === 'row' ? window.__clipRow() : window.__clip()), scope)
  await tab.screenshot({ path: path.join(outDir, `${name}.png`), clip })
  console.log(name, Math.round(clip.width), Math.round(clip.height), `×${ratio}`)
  await tab.close()
}
await browser.close()
if (errors.length) { console.error('页面报错：', errors); process.exit(1) }
