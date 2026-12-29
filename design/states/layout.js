/* 「没有画的状态」设计稿的行为：最上面一行的四个选择（画面、窗口宽度、配色、状态），
   页签栏上的「会话」「文件传输」按钮、面板上的「收起」、Runner 工作台的右栏开关；
   以及导出图片用的三个入口（__ready、__clip、__focus）。
   网址参数与别的设计稿相同：export=<画面>&width=<narrow|mid|wide>&state=<状态>&accent=<light|graphite>&focus=<元素>，
   另有 panel=open|closed、sb=open、side=open。 */
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]

const params = new URLSearchParams(location.search)
const exporting = params.has('export')
const app = $('#app')
const zoomBox = $('.lw-zoom')
const caption = $('#caption')

const SIZES = {
  narrow: [720, 480],
  mid: [1560, 978],
  wide: [2560, 1440],
}
/* 软件中心是单独的窗口：最窄是它允许的最小尺寸，常见是默认尺寸，很宽是最大化 */
const CENTER_SIZES = { narrow: [640, 440], mid: [1040, 700], wide: [2560, 1440] }
const STATES = {
  files: [['default', '传输中'], ['failed', '有失败']],
  runner: [['default', '执行中'], ['failed', '没有通过']],
  settings: [['default', '正常'], ['error', '读取失败']],
  connect: [['default', '正常'], ['error', '保存失败']],
  center: [['default', '已安装']],
  dev: [['default', '正常']],
}
const WIDTH_NAMES = { narrow: '最窄', mid: '常见', wide: '很宽' }

const current = {
  surface: params.get('export') || params.get('surface') || 'files',
  width: params.get('width') || 'mid',
  scheme: params.get('accent') === 'light' ? 'light' : 'dark',
  st: params.get('state') || 'default',
}
if (!SIZES[current.width]) current.width = 'mid'
if (!(current.surface in STATES)) current.surface = 'files'

/* 把当前的选择写到窗口上 */
function apply() {
  const { surface, width, scheme, st } = current
  const size = (surface === 'center' ? CENTER_SIZES : SIZES)[width]
  app.dataset.surface = surface
  app.dataset.width = width
  app.dataset.state = STATES[surface].some(([id]) => id === st) ? st : 'default'
  app.style.setProperty('--w', `${size[0]}px`)
  app.style.setProperty('--h', `${size[1]}px`)
  document.documentElement.dataset.accent = scheme === 'light' ? 'light' : 'graphite'

  $('#pnl').hidden = surface !== 'files'
  $('#devpnl').hidden = surface !== 'dev'
  /* 页签栏上打开面板的按钮：文件传输、开发环境共用一个 */
  $('#panel-btn-text').textContent = surface === 'dev' ? '开发环境' : '文件传输'
  $('#panel-btn-icon').setAttribute('href', surface === 'dev' ? '#i-sliders' : '#i-folder')
  $('#panel-btn').setAttribute('aria-controls', surface === 'dev' ? 'devpnl' : 'pnl')
  $('#rw').hidden = surface !== 'runner'
  $('#set-layer').hidden = surface !== 'settings'
  $('#nc-layer').hidden = surface !== 'connect'
  $('#center').hidden = surface !== 'center'
  $$('.lw-title, .lw-tabs, .lw-body, .lw-status').forEach((el) => { el.hidden = surface === 'center' })
  $('#tab-session').classList.toggle('is-on', surface !== 'runner')
  $('#tab-runner').classList.toggle('is-on', surface === 'runner')
  $('#lw-status-right').textContent = surface === 'runner' ? 'Runner · 执行任务中 3:56' : 'SSH example.com · 1 页签'

  /* 状态 */
  const failed = app.dataset.state === 'failed'
  $('#pnl-error').hidden = !failed
  $$('#pnl .trow').forEach((row) => { row.hidden = row.dataset.when === 'failed' ? !failed : failed })
  $('#pnl .lw-queue-summary .st--fail').hidden = !failed
  $('#rw-notice').hidden = !failed
  $('#rw-badge').classList.toggle('lw-rw-badge--danger', failed)
  $('#rw-badge-text').textContent = failed ? '没有通过' : '执行任务中'
  $('#rw-step').textContent = failed ? '步骤 4/5 · 测试没有通过' : '步骤 4/5 · 正在执行 测试'
  $('#rw-fail-lines').hidden = !failed
  $('#rw-result').textContent = failed ? '没有通过' : '执行中'
  $('#rw-stop').textContent = failed ? '重启' : '停止'
  $('.lw-rw-prog').style.setProperty('--progress', failed ? '0.72' : '0.8')
  const stepTest = $('#rw-step-test')
  stepTest.className = failed ? '' : 'cur'
  stepTest.querySelector('use').setAttribute('href', failed ? '#i-x-circle' : '#i-play')
  $('#set-error').hidden = app.dataset.state !== 'error'
  $('#nc-error').hidden = app.dataset.state !== 'error'

  /* 盖在主窗口上面的两个窗口打开时，底下的界面不参与键盘操作 */
  const layered = surface === 'settings' || surface === 'connect'
  $$('.lw-title, .lw-tabs, .lw-body, .lw-status').forEach((el) => { el.inert = layered })

  /* 最上面一行的按钮 */
  $$('#pick-surface button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.surface === surface)) })
  $$('#pick-width button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.width === width)) })
  $$('#pick-scheme button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.scheme === scheme)) })
  $$('#pick-width button').forEach((b) => { b.textContent = surface === 'center' ? b.dataset.center : b.dataset.label })
  const statePicker = $('#pick-state')
  statePicker.replaceChildren(...STATES[surface].map(([id, name]) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.state = id
    b.textContent = name
    b.setAttribute('aria-pressed', String(app.dataset.state === id))
    b.addEventListener('click', () => { current.st = id; apply() })
    return b
  }))
  $('#grp-state').hidden = STATES[surface].length < 2

  if (!exporting) fitZoom(size)
  const label = surface === 'center' && width === 'wide' ? '最大化' : `${size[0]} × ${size[1]}`
  caption.textContent = `${$('#pick-surface [aria-pressed="true"]').textContent} · 窗口 ${label}（${WIDTH_NAMES[width]}）`
}

/* 窗口比页面宽的时候整体缩小，看上去与真实比例一致；导出图片时不缩小 */
function fitZoom(size) {
  const avail = $('.stage').clientWidth - 34
  zoomBox.style.setProperty('--zoom', String(Math.min(1, avail / size[0])))
}

function pick(id, key) {
  $$(`#${id} button`).forEach((b) => b.addEventListener('click', () => {
    current[key] = key === 'scheme' ? b.dataset.scheme : b.dataset[key]
    if (key === 'surface') current.st = 'default'
    apply()
  }))
}
pick('pick-surface', 'surface')
pick('pick-width', 'width')
pick('pick-scheme', 'scheme')
window.addEventListener('resize', () => { if (!exporting) fitZoom([parseFloat(app.style.getPropertyValue('--w')), 0]) })

/* 会话侧栏（宽度不到 1180 时是浮层）：打开时焦点落在筛选框，收起后回到「会话」按钮 */
const sessBtn = $('#sess-btn')
const setSidebar = (open) => {
  app.dataset.sb = open ? 'open' : 'closed'
  $('#sb-veil').hidden = !open
  sessBtn.setAttribute('aria-expanded', String(open))
  if (!exporting) (open ? $('#sb-filter') : sessBtn).focus({ preventScroll: true })
}
sessBtn.addEventListener('click', () => setSidebar(app.dataset.sb !== 'open'))
$('#sb-veil').addEventListener('click', () => setSidebar(false))

/* 面板（宽度不到 980 时占满主区）：「收起」以后焦点回到页签栏上的「文件传输」 */
const setPanel = (open) => {
  app.dataset.panel = open ? 'open' : 'closed'
  $('#panel-btn').setAttribute('aria-expanded', String(open))
  if (!exporting) (open ? $('.lw-pnl:not([hidden])') : $('#panel-btn')).focus({ preventScroll: true })
}
$$('.lw-collapse').forEach((b) => b.addEventListener('click', () => setPanel(false)))
$('#panel-btn').addEventListener('click', () => setPanel(true))

/* Runner 工作台的右栏（宽度不到 900 时是浮层）：打开时焦点落在右栏的标题，收起后回到开关 */
const sideBtn = $('#rw-side-btn')
const setSide = (open) => {
  app.dataset.side = open ? 'open' : 'closed'
  $('#rw-veil').hidden = !open
  sideBtn.setAttribute('aria-expanded', String(open))
  if (!exporting && open) $('#rw-side h3').focus({ preventScroll: true })
}
sideBtn.addEventListener('click', () => setSide(app.dataset.side !== 'open'))
$('#rw-veil').addEventListener('click', () => setSide(false))
$('#rw-side h3').tabIndex = -1

/* Esc：从上往下收起最先该收起的那一层 */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || exporting) return
  if (current.surface === 'settings' || current.surface === 'connect') { current.surface = 'files'; apply() }
  else if (app.dataset.side === 'open') { setSide(false); sideBtn.focus({ preventScroll: true }) }
  else if (app.dataset.sb === 'open') setSidebar(false)
  else if (app.dataset.panel === 'open' && (current.surface === 'files' || current.surface === 'dev') && current.width === 'narrow') setPanel(false)
})

/* 网址参数里的初始状态 */
if (params.get('panel') === 'closed') app.dataset.panel = 'closed'
if (params.get('sb') === 'open') app.dataset.sb = 'open'
if (params.get('side') === 'open') app.dataset.side = 'open'
$('#sb-veil').hidden = app.dataset.sb !== 'open'
$('#rw-veil').hidden = app.dataset.side !== 'open'
$('#panel-btn').setAttribute('aria-expanded', String(app.dataset.panel === 'open'))
apply()
if (app.dataset.sb === 'open') sessBtn.setAttribute('aria-expanded', 'true')
if (app.dataset.side === 'open') sideBtn.setAttribute('aria-expanded', 'true')
if (app.dataset.panel === 'closed') $('#panel-btn').setAttribute('aria-expanded', 'false')

if (exporting) document.body.classList.add('exporting')

/* 导出图片用的入口：截取整扇窗口（四周留 16 像素）；把焦点放到指定的元素上 */
window.__clip = () => {
  /* clip=quick：只截页签栏右边的快速连接输入框 */
  if (params.get('clip') === 'quick') {
    const q = $('#quick').getBoundingClientRect()
    return { x: Math.floor(q.left - 16), y: Math.floor(q.top - 12), width: Math.ceil(q.width + 32), height: Math.ceil(q.height + 24) }
  }
  const pad = 16
  const r = app.getBoundingClientRect()
  return { x: Math.floor(r.left - pad), y: Math.floor(r.top - pad), width: Math.ceil(r.width + pad * 2), height: Math.ceil(r.height + pad * 2) }
}
window.__focus = (name) => {
  const el = $(`[data-focus="${name}"]`)
  if (!el) throw new Error(`没有可以放焦点的元素 ${name}`)
  el.focus({ preventScroll: true })
  return el === document.activeElement
}
/* __ready：字体加载完、并且第一次排版完成两秒帧以后 */
let fontsDone = false
const settle = () => { if (fontsDone) window.__ready = true }
document.fonts.ready.then(() => { fontsDone = true; settle() })
setTimeout(() => { fontsDone = true; settle() }, 1500)
requestAnimationFrame(() => requestAnimationFrame(() => { app.classList.add('is-ready'); settle() }))
