// 导出对照表用的图片到 images/。先设置两个环境变量（与其余面板那一块相同）：
//   OHPCD_PLAYWRIGHT  Playwright 的 index.mjs
//   OHPCD_CHROME      浏览器内核的可执行文件
// 用法：node export.mjs [哪一组] [只导出名字里带这个词的图片]
//   哪一组是 layout（窗口很窄与很宽时的布局）、light（浅色配色下的出错与进行中）、focus（键盘焦点）、all（默认，全部）
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const { chromium } = await import(pathToFileURL(process.env.OHPCD_PLAYWRIGHT).href)
const CHROME = process.env.OHPCD_CHROME
if (!CHROME) { console.error('请先设置 OHPCD_CHROME'); process.exit(2) }

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(here, 'images')
fs.mkdirSync(outDir, { recursive: true })
const page = pathToFileURL(path.join(here, 'layout.html')).href
const block = (name) => pathToFileURL(path.join(here, '..', name)).href

const SURFACES = ['files', 'runner', 'settings', 'connect', 'center']
const WIDTHS = ['narrow', 'mid', 'wide']
const LIGHT = { narrow: 'light', mid: 'graphite', wide: 'graphite' }

/* 本设计稿的图片：[输出文件名, 画面, 窗口宽度, 状态, 网址里的其余参数, 放焦点的元素, 像素比] */
const SHOTS = [
  // 一、窗口很窄与很宽时的布局：五种画面各三种宽度
  ...SURFACES.flatMap((s) => WIDTHS.map((w) => [`layout-${s}-${w}`, s, w, 'default', '', '', w === 'wide' ? 1 : 2])),
  ['layout-files-narrow-closed', 'files', 'narrow', 'default', 'panel=closed', '', 2],
  ['layout-files-narrow-sb', 'files', 'narrow', 'default', 'sb=open', '', 2],
  ['layout-runner-narrow-side', 'runner', 'narrow', 'default', 'side=open', '', 2],
  ['layout-files-wide-closed', 'files', 'wide', 'default', 'panel=closed', '', 1],
  ['layout-dev-narrow', 'dev', 'narrow', 'default', '', '', 2],
  ['layout-dev-mid', 'dev', 'mid', 'default', '', '', 1],
  ['layout-dev-wide', 'dev', 'wide', 'default', '', '', 1],
  // 二、浅色配色下的出错与进行中
  ['light-settings-error', 'settings', 'narrow', 'error', 'accent=light', '', 2],
  ['light-connect-error', 'connect', 'narrow', 'error', 'accent=light', '', 2],
  // 三、只用键盘操作时的焦点位置（先按一次 Tab，再把焦点放到指定的元素上，焦点环才会出现）
  ['focus-sess', 'files', 'narrow', 'default', 'sb=open', 'sb-search', 2],
  ['focus-panel', 'files', 'narrow', 'default', '', 'panel-collapse', 2],
  ['focus-panel-btn', 'files', 'narrow', 'default', 'panel=closed', 'panel-btn', 2],
  ['focus-quick', 'files', 'wide', 'default', 'clip=quick', 'quick', 2],
  ['focus-set-nav', 'settings', 'narrow', 'default', '', 'set-nav', 2],
  ['focus-nc-host', 'connect', 'narrow', 'default', '', 'nc-host', 2],
  ['focus-nc-cancel', 'connect', 'narrow', 'error', '', 'nc-cancel', 2],
  ['focus-rw-side', 'runner', 'narrow', 'default', 'side=open', 'rw-side', 2],
]

/* 从别的设计稿里导出的浅色配色下的出错与进行中：[输出文件名, 哪一块, 画面, 状态] */
const BLOCKS = [
  ['light-block-transfer-failed', 'panels/panels.html', 'transfer', 'failed'],
  ['light-block-transfer-error', 'panels/panels.html', 'transfer-error'],
  ['light-block-net-error', 'panels/panels.html', 'net', 'error'],
  ['light-block-node-run', 'panels/devenv.html', 'de-node', 'run'],
  ['light-block-node-fail', 'panels/devenv.html', 'de-node', 'fail'],
  ['light-block-hue-pull', 'panels/devenv.html', 'hue', 'pull'],
  ['light-block-hue-pullfail', 'panels/devenv.html', 'hue', 'pullfail'],
  ['light-block-sc-fail', 'panels/devenv.html', 'sc', 'fail'],
  ['light-block-runner-failed', 'runner/runner.html', 'runner', 'failed'],
  ['light-block-runner-unreachable', 'runner/runner.html', 'runner', 'unreachable'],
  ['light-block-runner-restart', 'runner/runner.html', 'runner', 'restart'],
  ['light-block-sidebar-error', 'sidebar/sidebar.html', 'error'],
  ['light-block-sidebar-telnet', 'sidebar/sidebar.html', 'telnet-error'],
  ['light-block-ssh-failed', 'dialogs/dialog.html', 'ssh-failed'],
  ['light-block-ssh-connecting', 'dialogs/dialog.html', 'ssh-connecting'],
]

const which = process.argv[2] || 'all'
const filter = process.argv[3] || ''
const groups = which === 'all' ? ['layout', 'light', 'focus'] : [which]
const mine = SHOTS.filter((s) => groups.includes(s[0].split('-')[0]) && s[0].includes(filter))
const blocks = groups.includes('light') ? BLOCKS.filter((s) => s[0].includes(filter)) : []
if (!mine.length && !blocks.length) { console.error('没有要导出的图片'); process.exit(2) }

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
console.log('浏览器内核版本', browser.version())
const errors = []

async function open(context, url) {
  const tab = await context.newPage()
  tab.on('pageerror', (e) => errors.push(`${url}: ${e}`))
  tab.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(`${url}: ${m.text()}`) })
  await tab.goto(url)
  await tab.waitForFunction(() => window.__ready === true, null, { timeout: 10000 })
  await tab.evaluate(() => document.fonts.ready)
  // 等打开浮层、放焦点时的过渡走完再截（转圈这类无限循环的动画不等）
  await tab.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity)
    .map((a) => a.finished.catch(() => {}))))
  return tab
}

const SIZE = { narrow: [720, 480], mid: [1560, 978], wide: [2560, 1440] }
for (const [name, surface, width, state, extra = '', focus = '', ratio] of mine) {
  const [w, h] = surface === 'center' && width !== 'wide' ? { narrow: [640, 440], mid: [1040, 700] }[width] : SIZE[width]
  const context = await browser.newContext({ viewport: { width: w + 64, height: h + 64 }, deviceScaleFactor: ratio })
  const query = new URLSearchParams({ export: surface, width, state, ...(extra ? Object.fromEntries(extra.split('&').map((p) => p.split('='))) : {}) })
  const tab = await open(context, `${page}?${query}`)
  if (focus) {
    await tab.keyboard.press('Tab')
    const ok = await tab.evaluate((f) => window.__focus(f), focus)
    if (!ok) errors.push(`${name}: 焦点没有放到 ${focus} 上`)
    await tab.waitForTimeout(120)
  }
  const clip = await tab.evaluate(() => window.__clip())
  await tab.screenshot({ path: path.join(outDir, `${name}.png`), clip })
  console.log(name, Math.round(clip.width), Math.round(clip.height), `×${ratio}`)
  await context.close()
}

if (blocks.length) {
  const context = await browser.newContext({ viewport: { width: 1560, height: 978 }, deviceScaleFactor: 2 })
  for (const [name, file, view, state = ''] of blocks) {
    const query = new URLSearchParams({ export: view, accent: 'light' })
    if (state) query.set('state', state)
    const tab = await open(context, `${block(file)}?${query}`)
    const clip = await tab.evaluate(() => window.__clip())
    await tab.screenshot({ path: path.join(outDir, `${name}.png`), clip })
    console.log(name, Math.round(clip.width), Math.round(clip.height))
    await tab.close()
  }
  await context.close()
}
await browser.close()
if (errors.length) { console.error('页面报错：', errors); process.exit(1) }
