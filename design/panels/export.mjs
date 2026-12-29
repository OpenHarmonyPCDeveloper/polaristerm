// 导出对照表用的图片到 images/。先设置两个环境变量：
//   OHPCD_PLAYWRIGHT  Playwright 的 index.mjs
//   OHPCD_CHROME      浏览器内核的可执行文件
// 用法：node export.mjs [页面] [只导出名字里带这个词的图片]
//   页面是 panels（默认）或 devenv。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const { chromium } = await import(pathToFileURL(process.env.OHPCD_PLAYWRIGHT).href)
const CHROME = process.env.OHPCD_CHROME
if (!CHROME) { console.error('请先设置 OHPCD_CHROME'); process.exit(2) }

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(here, 'images')
fs.mkdirSync(outDir, { recursive: true })
const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light']

/* [输出文件名, 画面, 状态, 打开的对话框, 配色]。状态和对话框可以不写。 */
const SHOTS = {
  panels: [
    ['controls', 'ctrl', 'basic'],
    ['controls-status', 'ctrl', 'status'],
    ['transfer', 'transfer'],
    ['transfer-done', 'transfer', 'done'],
    ['transfer-failed', 'transfer', 'failed'],
    ['transfer-off', 'transfer-off'],
    ['transfer-empty', 'transfer-empty'],
    ['transfer-loading', 'transfer-loading'],
    ['transfer-error', 'transfer-error'],
    ['transfer-fail', 'transfer-fail'],
    ['mkdir', '', '', 'dlg-mkdir'],
    ['perm', '', '', 'dlg-perm'],
    ['ftp', 'ftp'],
    ['ftp-busy', 'ftp', 'busy'],
    ['ftp-fail', 'ftp', 'fail'],
    ['fwd', 'fwd'],
    ['fwd-fail', 'fwd', 'fail'],
    ['fwd-nossh', 'fwd', 'nossh'],
    ['net-blank', 'net', 'blank'],
    ['net-run', 'net', 'run'],
    ['net-stopped', 'net', 'stopped'],
    ['net-result', 'net', 'result'],
    ['net-subnet', 'net', 'subnet-done'],
    ['net-error', 'net', 'error'],
    ['net-invalid', 'net', 'invalid'],
    ['net-busy', 'net', 'busy-other'],
    ['acp', 'acp'],
    ['acp-chat', 'acp-chat'],
    ['rec', 'rec'],
    ['rec-recording', 'rec', 'recording'],
    ['rec-empty', 'rec', 'empty'],
    ['rec-error', 'rec', 'error'],
    ['rename', '', '', 'dlg-rename'],
    ['delrec', '', '', 'dlg-delrec'],
    ['replay', '', '', 'dlg-replay'],
    ['vnc-connecting', 'vnc', 'connecting'],
    ['vnc-on', 'vnc', 'on'],
    ['vnc-off', 'vnc', 'off'],
    ['vnc-fail', 'vnc', 'fail'],
    ['vnc-fail-dialog', '', '', 'dlg-vnc-fail'],
    ['vnc-pass', '', '', 'dlg-vnc-pass'],
    ['rdp-bar', 'rdp-bar'],
    ['rdp-dialog', '', '', 'dlg-rdp'],
    ['diag', 'diag'],
    ['diag-fail', 'diag', 'fail'],
    ...ACCENTS.map((a) => [`accent-${a}`, 'transfer', 'default', '', a]),
  ],
  devenv: [
    ['de-tools', 'de-tools'],
    ['de-tools-error', 'de-tools', 'error'],
    ['de-tools-newer', 'de-tools', 'newer'],
    ['de-tools-stale', 'de-tools', 'stale'],
    ['de-tools-loading', 'de-tools', 'loading'],
    ['de-brew', 'de-brew'],
    ['de-brew-nogit', 'de-brew', 'nogit'],
    ['de-brew-checkfail', 'de-brew', 'checkfail'],
    ['de-brew-run', 'de-brew', 'run'],
    ['de-node', 'de-node'],
    ['de-node-run', 'de-node', 'run'],
    ['de-node-fail', 'de-node', 'fail'],
    ['de-env', 'de-env'],
    ['de-env-dirty', 'de-env', 'dirty'],
    ['de-env-saved', 'de-env', 'saved'],
    ['de-env-readfail', 'de-env', 'readfail'],
    ['de-src', 'de-src'],
    ['de-src-narrow', 'de-src', 'narrow'],
    ['hue-images', 'hue', 'images'],
    ['hue-pull', 'hue', 'pull'],
    ['hue-pulled', 'hue', 'pulled'],
    ['hue-pullfail', 'hue', 'pullfail'],
    ['hue-envs', 'hue', 'envs'],
    ['hue-build', 'hue', 'build'],
    ['hue-tasks', 'hue', 'tasks'],
    ['hue-off-images', 'hue', 'off-images'],
    ['hue-off-tasks', 'hue', 'off-tasks'],
    ['sc-installed', 'sc', 'installed'],
    ['sc-rows', 'sc', 'rows'],
    ['sc-hot', 'sc', 'hot'],
    ['sc-fail', 'sc', 'fail'],
    ['sc-loading', 'sc', 'loading'],
    ['sc-rowstates', 'sc', 'rowstates'],
    ['sc-result', 'sc', 'result'],
    ['env-unsaved', '', '', 'dlg-env-unsaved'],
    ['uninstall', '', '', 'dlg-uninstall'],
    ['env-edit', '', '', 'dlg-env-edit'],
    ['env-edit-multi', '', '', 'dlg-env-edit-multi'],
    ['migrate-1', '', '', 'dlg-migrate-1'],
    ['migrate-2', '', '', 'dlg-migrate-2'],
    ['hue-quick', '', '', 'dlg-quick'],
  ],
}

const which = process.argv[2] || 'panels'
const filter = process.argv[3] || ''
const shots = (SHOTS[which] || []).filter((shot) => shot[0].includes(filter))
if (!shots.length) { console.error('没有要导出的图片'); process.exit(2) }
const page = pathToFileURL(path.join(here, `${which}.html`)).href

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
console.log('浏览器内核版本', browser.version())
const context = await browser.newContext({ viewport: { width: 1560, height: 978 }, deviceScaleFactor: 2 })
const tab = await context.newPage()
const errors = []
tab.on('pageerror', (e) => errors.push(String(e)))
tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

for (const [name, view, state = '', open = '', accent = 'graphite'] of shots) {
  const query = new URLSearchParams({ export: view, accent })
  if (state) query.set('state', state)
  if (open) query.set('open', open)
  await tab.goto(`${page}?${query}`)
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
