// Runner 设置视图的组件测试（渲染成静态标记，不需要浏览器）：node --test tests/unit/runner-settings.test.mjs
// Runner 的设置是与「输出」「事件」「日志」并排的第四个视图（RunnerSettingsPanel），在占满终端页签的工作台里；
// 设置窗口里的「OHPCD Runner」分区只剩入口。
// - 表单的各行（RunnerFormRows）：两种任务来源各显示哪些内容、登记之后哪几项不能再改、注册票据的四种情况
// - 校验（violationsOf）：哪些项有要求、原因怎么说；不合要求的输入框在标记里怎么标出来
// - 保存栏：一句话的状态区、「放弃更改」与「保存」；表单里的按钮只有「保存」是提交按钮
// - 第一次配置时顶部的一句说明；状态里带位置时多一节「位置」
// - 登记对话框与令牌输入框：令牌的输入框是口令框，对话框里写明登记令牌在哪里生成、只登记到自己信任的仓库
// - 三个对话框（登记、录入票据、更换控制面的确认）的版式：标题行、正文、底部一行按钮；打开时焦点在哪里
// - 保存时交给主进程的内容（patchOf）
// - 设置窗口里的入口分区
// 这里只能看到组件第一次渲染出来的内容（本机没有浏览器的测试库，输入、失焦、提交之后的状态变化测不了）：
// 输入之后、提交之后的输入框状态由 tests/unit/runner-ui.test.mjs 里的 ghTokenDraft 测试覆盖；实际点按由本机的交互预览与持续集成会话在真机上核对。
import assert from 'node:assert/strict'
import test from 'node:test'
import { register } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

register(new URL('./test-stubs/jsx.mjs', import.meta.url))

const { RunnerFormRows, RunnerSettingsPanel, GithubRegisterDialog, GithubTokenBox, TicketDialog, TicketBox, DEFAULT_CAPS, patchOf, violationsOf } = await import('../../src/renderer/src/RunnerSettingsPanel.tsx')
const { RunnerConfirmDialog } = await import('../../src/renderer/src/RunnerConfirm.tsx')
const { default: RunnerSettings, oneLine } = await import('../../src/renderer/src/RunnerSettings.tsx')
const { runnerFormFromConfig } = await import('../../src/renderer/src/runnerUi.ts')

const noop = () => {}

const rows = (over = {}) => renderToStaticMarkup(createElement(RunnerFormRows, {
  form: runnerFormFromConfig(undefined, DEFAULT_CAPS), setForm: noop, enabled: true, setEnabled: noop,
  suggestions: [], suggestTip: '', gh: { registered: false, suggestedName: 'polaris-1a2b' }, ticket: 'none',
  forgetArmed: false, onForget: noop, onRegister: noop, onTicket: noop, onClearTicket: noop, busy: false,
  errors: {}, onEdit: noop, onBlur: noop, ...over,
}))
/* GitHub 来源的表单：配置里已有名字 polaris-1897，所以建议的名字不会把它改掉 */
const ghForm = (suggestedName = 'polaris-1a2b') => runnerFormFromConfig({
  enabled: true, url: 'https://control.example/runner-api', hostname: 'polaris-1897', source: 'github',
  github: { repo: 'https://github.com/acme/widgets', name: 'polaris-1897', labels: ['ohpcd'] },
}, DEFAULT_CAPS, suggestedName)
const count = (html, needle) => html.split(needle).length - 1

/* 控制面来源、已登记、正在运行的一份状态 */
const base = {
  available: true, version: '0.0.3', enabled: true, running: true, waitingTicket: false, restarts: 0, ticket: { present: false }, events: [], stopped: false,
  installedToolchains: [], runningTasks: [], workerId: 'abcdef123456',
  config: { enabled: true, url: 'https://control.example/runner-api', hostname: 'polaris-1897', taskTypes: [], capabilities: [], maxConcurrent: 1 },
}
const panel = (status) => renderToStaticMarkup(createElement(RunnerSettingsPanel, { status, reload: noop, onDirty: noop }))
/* 保存栏（.sv-foot 起）里的内容 */
const foot = (html) => html.slice(html.indexOf('class="sv-foot"'))

test('选控制面来源：显示控制面地址、明文连接、工位名、工位能力、任务类型、并发、注册票据与运行开关；没有 GitHub 的几行', () => {
  const html = rows()
  for (const text of ['任务来源', '控制面地址', '允许明文连接', '工位名', '工位能力', '任务类型', '并发', '注册票据', '在 PolarisTerm 中运行 Runner']) {
    assert.ok(html.includes(text), text)
  }
  // 仓库地址输入框的占位文字（标记中是转义过的）不出现；控制面地址的占位文字出现
  assert.ok(html.includes('https://…/runner-api'))
  assert.equal(html.includes('https://github.com/&lt;所有者&gt;/&lt;仓库&gt;'), false)
  assert.equal(html.includes('Runner 名称'), false)
  assert.equal(html.includes('登记令牌在仓库的'), false)
})

test('「启用」下面有两行说明：开关的作用，以及关掉窗口之后应用与 Runner 继续运行（要结束 Runner，退出应用或点「停止」）', () => {
  const html = rows()
  const hint = '关闭后 Runner 停止，不再领取任务；设置将保留。'
  const note = '关闭窗口后应用与 Runner 继续运行。要结束 Runner，请退出应用或点「停止」。'
  assert.equal(count(html, hint), 1)
  assert.equal(count(html, note), 1)
  // 两行都在开关的下面，补充的一行紧接在说明的后面
  const at = html.indexOf('aria-checked="true"')
  const hintAt = html.indexOf(hint, at)
  assert.ok(at > 0 && hintAt > at)
  assert.ok(html.indexOf(note) > hintAt)
})

test('任务来源是一组单选：两个选项都在，选中的那个 aria-checked 为 true、可以按 Tab 到达；另一个按 Tab 跳过', () => {
  const control = rows()
  const github = rows({ form: ghForm() })
  assert.ok(/role="radiogroup"[^>]*aria-label="任务来源"/.test(control))
  assert.ok(/role="radio"[^>]*aria-checked="true"[^>]*tabindex="0"[^>]*>控制面</.test(control))
  assert.ok(/role="radio"[^>]*aria-checked="false"[^>]*tabindex="-1"[^>]*>GitHub 仓库</.test(control))
  assert.ok(/role="radio"[^>]*aria-checked="false"[^>]*tabindex="-1"[^>]*>控制面</.test(github))
  assert.ok(/role="radio"[^>]*aria-checked="true"[^>]*tabindex="0"[^>]*>GitHub 仓库</.test(github))
})

test('选 GitHub 来源、尚未登记：显示仓库地址、Runner 名称（带缺省名字）、标签与登记按钮；没有控制面的几行', () => {
  const html = rows({ form: ghForm(), ticket: 'none' })
  for (const text of ['任务来源', 'GitHub 仓库', 'Runner 名称', '标签', '登记', '尚未登记 · 登记后启动', '在 PolarisTerm 中运行 Runner']) {
    assert.ok(html.includes(text), text)
  }
  assert.ok(html.includes('https://github.com/acme/widgets'))
  assert.ok(html.includes('value="polaris-1897"'))
  assert.ok(html.includes('polaris-1a2b'))
  for (const text of ['控制面地址', '允许明文连接', '工位能力', '任务类型', '并发', '注册票据']) {
    assert.equal(html.includes(text), false, text)
  }
  // 尚未登记：三项都可以改，「移除登记」不出现
  assert.equal(count(html, 'disabled'), 0)
  assert.equal(html.includes('移除登记'), false)
})

test('选 GitHub 来源、已经登记：三项不能再改（输入框是禁用的），显示「移除登记」并提示还要到 GitHub 的 Runners 页面删除；登记按钮不出现', () => {
  const html = rows({ form: ghForm(), gh: { registered: true, suggestedName: 'polaris-1a2b' } })
  assert.equal(count(html, 'disabled'), 3)
  assert.ok(html.includes('已登记后，仓库、Runner 名称与标签不可修改'))
  assert.ok(html.includes('移除登记'))
  assert.ok(html.includes('Settings → Actions → Runners 中删除该 Runner'))
  assert.equal(html.includes('尚未登记'), false)
  // 进入待确认状态时按钮写成「确认移除」，说明语跟着变
  const armed = rows({ form: ghForm(), gh: { registered: true, suggestedName: 'x' }, forgetArmed: true })
  assert.ok(armed.includes('确认移除'))
  assert.ok(armed.includes('再次点击确认'))
  assert.equal(armed.includes('Settings → Actions → Runners 中删除'), false)
})

test('注册票据一栏的四种情况：等待票据、票据无效、已登记、尚未登记，各显示对应的说明与按钮', () => {
  const wait = rows({ ticket: 'wait' })
  assert.ok(wait.includes('等待注册票据 · 录入后自动登记'))
  assert.ok(wait.includes('录入票据'))
  assert.ok(wait.includes('内容不回显、不保存'))
  const rejected = rows({ ticket: 'rejected' })
  assert.ok(rejected.includes('注册票据无效或已过期，请重新录入'))
  assert.ok(rejected.includes('重新录入'))
  assert.ok(rejected.includes('清除'))
  const registered = rows({ ticket: 'registered' })
  assert.ok(registered.includes('工位令牌自动续期'))
  assert.ok(registered.includes('重新录入'))
  const none = rows({ ticket: 'none' })
  assert.ok(none.includes('尚未登记'))
  assert.ok(none.includes('录入票据'))
})

test('工位能力：缺省的两项是选中的；主进程建议的能力也列出来、带「＋」，但不替用户勾选；可以输入自定义能力', () => {
  const html = rows({ suggestions: ['docker'], suggestTip: '带「＋」的是建议的能力' })
  for (const cap of DEFAULT_CAPS) {
    assert.ok(new RegExp(`aria-pressed="true"[^>]*>[^<]*${cap}<`).test(html), cap)
  }
  assert.ok(/aria-pressed="false"[^>]*>＋docker</.test(html))
  assert.ok(html.includes('aria-label="自定义能力"'))
  assert.ok(html.includes('aria-label="添加自定义能力"'))
})

/* ===== 校验 ===== */

test('校验：控制面来源要求控制面地址、工位名，并发数须为 1–16；GitHub 来源只在没有登记时要求仓库地址', () => {
  const f = (over = {}) => ({ ...runnerFormFromConfig(undefined, DEFAULT_CAPS), ...over })
  const good = { url: 'https://control.example/runner-api', hostname: 'polaris-1897' }
  assert.deepEqual(violationsOf(f(good), false), {})
  // 什么都没填：地址与工位名两项
  assert.deepEqual(violationsOf(f(), false), { url: '请填写控制面地址', hostname: '请填写工位名' })
  assert.deepEqual(violationsOf(f({ url: '  ', hostname: ' ' }), false), { url: '请填写控制面地址', hostname: '请填写工位名' })
  // 并发：不是整数、小于 1、大于 16 都不合要求
  for (const conc of ['', '0', '17', 'abc', '1.5', '-1', '１']) {
    assert.equal(violationsOf(f({ ...good, conc }), false).conc, '并发数须为 1–16', conc)
  }
  for (const conc of ['1', '8', '16']) assert.equal(violationsOf(f({ ...good, conc }), false).conc, undefined, conc)
  // GitHub 来源：控制面的几项不查；没有登记时仓库地址必填，登记之后它就是这份登记的内容
  assert.deepEqual(violationsOf(f({ source: 'github' }), false), { repo: '请填写仓库地址' })
  assert.deepEqual(violationsOf(f({ source: 'github' }), true), {})
  assert.deepEqual(violationsOf(f({ source: 'github', repo: ' https://github.com/acme/widgets ' }), false), {})
})

test('校验的标记：不合要求的输入框带 aria-invalid，原因写在它下面的说明里（说明的 id 挂在输入框的 aria-describedby 上）并用醒目的颜色；有要求的输入框带 required；没有错误时不标', () => {
  const plain = rows()
  assert.equal(plain.includes('aria-invalid'), false)
  assert.equal(count(plain, 'required=""'), 3, '控制面地址、工位名、并发')
  const bad = rows({ errors: { url: '请填写控制面地址', hostname: '请填写工位名' } })
  const invalid = bad.match(/<input[^>]*aria-invalid="true"[^>]*>/g)
  assert.equal(invalid.length, 2)
  for (const input of invalid) {
    assert.ok(/required=""/.test(input))
    const hintId = input.match(/aria-describedby="([^"]+)"/)[1]
    assert.ok(bad.includes(`<span id="${hintId}" class="sv-hint bad">`), hintId)
  }
  assert.ok(bad.includes('class="sv-hint bad">请填写控制面地址</span>'))
  assert.ok(bad.includes('class="sv-hint bad">请填写工位名</span>'))
  // 没有不合要求时，工位名下面的说明是普通的提示
  assert.ok(plain.includes('class="sv-hint">用于登记的主机名，如 polaris-1897</span>'))
  // 控制面地址下面平时没有说明文字：这时输入框不带 aria-describedby（不指向页面上没有的元素）
  const plainUrl = plain.match(/<input[^>]*id="[^"]+-url"[^>]*>/)[0]
  assert.equal(/aria-describedby/.test(plainUrl), false)
  // 地址是明文 http：下面出现提示，输入框的 aria-describedby 指向它
  const http = rows({ form: { ...runnerFormFromConfig(undefined, DEFAULT_CAPS), url: 'http://control.example/runner-api' } })
  assert.ok(http.includes('控制面地址为 http 且不在本机，Runner 无法启动。确需使用时，请开启「允许明文连接」。'))
  const httpUrl = http.match(/<input[^>]*id="([^"]+-url)"[^>]*aria-describedby="([^"]+)"/)
  assert.ok(httpUrl)
  assert.equal(httpUrl[2], `${httpUrl[1]}-hint`)
})

/* ===== 设置视图整体 ===== */

test('设置视图：表单在一个带名字的 form 里，分成「任务来源」「控制面」「运行」几节；底部是保存栏——状态区写着没有未保存的更改，「放弃更改」没有可放弃的，「保存」是提交按钮、并且归到这张表单上', () => {
  const html = panel(base)
  const form = html.match(/<form id="([^"]+)" class="sv-form" aria-label="Runner 设置" novalidate="">/)
  assert.ok(form)
  assert.deepEqual(html.match(/<h2 class="sv-h">[^<]+<\/h2>/g), ['<h2 class="sv-h">任务来源</h2>', '<h2 class="sv-h">控制面</h2>', '<h2 class="sv-h">运行</h2>'])
  // 已登记：注册票据一栏写明已登记
  assert.ok(html.includes('工位令牌自动续期'))
  const bar = foot(html)
  assert.ok(/<span id="[^"]+" tabindex="-1" role="status" class="sv-msg">没有未保存的更改。<\/span>/.test(bar), '状态区（保存没有成功时焦点移到这里）')
  assert.ok(/<button type="button" class="btn" aria-disabled="true">放弃更改<\/button>/.test(bar))
  // 保存栏在表单元素之外：「保存」靠 form 属性归到这张表单上（少了它，按下「保存」什么也不发生）
  assert.ok(new RegExp(`<button type="submit" form="${form[1]}" class="btn primary">保存</button>`).test(bar))
  // 表单里的按钮只有「保存」是提交按钮：在别的输入框里按回车不会误按别的按钮
  const buttons = html.match(/<button[^>]*>/g)
  assert.equal(buttons.filter((b) => !/type="button"/.test(b)).length, 1)
  const submitButton = buttons.find((b) => !/type="button"/.test(b))
  assert.ok(/type="submit"/.test(submitButton))
  assert.ok(submitButton.includes(`form="${form[1]}"`))
  // 对话框（登记、录入票据、更换控制面的确认）没有打开时不在页面里
  assert.equal(html.includes('<dialog'), false)
  // 开关的无障碍名称指向写着说明的那段文字
  const sw = html.match(/<button type="button" class="switch" role="switch" aria-checked="true" aria-labelledby="([^"]+)"/)
  assert.ok(sw)
  assert.ok(html.includes(`<span id="${sw[1]}">在 PolarisTerm 中运行 Runner</span>`))
  // 已经配置过：没有第一次配置的说明
  assert.equal(html.includes('sv-intro'), false)
})

test('GitHub 来源的设置视图：换成「GitHub 仓库」一节；尚未登记时提示先登记', () => {
  const html = panel({
    ...base,
    config: { enabled: true, url: '', source: 'github', github: { repo: 'https://github.com/acme/widgets', name: 'polaris-1897' } },
    github: { registered: false, suggestedName: 'polaris-1a2b', ready: false },
  })
  assert.ok(html.includes('<h2 class="sv-h">GitHub 仓库</h2>'))
  assert.ok(html.includes('尚未登记 · 登记后启动'))
  assert.equal(html.includes('<h2 class="sv-h">控制面</h2>'), false)
})

test('第一次配置（两种来源都没有配置）：设置视图顶部有一句说明，告诉用户接下来做什么', () => {
  const html = panel({ ...base, running: false, workerId: undefined, config: { enabled: true, url: '' } })
  assert.ok(html.includes('class="sv-intro"'))
  assert.ok(html.includes('尚未配置任务来源。选择来源并填写所需信息，保存后 Runner 将在此页签中领取并执行任务。'))
})

test('状态里带位置时，表单最后多一节「位置」：先一句话说明两个目录各管什么，再分两行写明在哪里，各带一个复制按钮', () => {
  const loc = { jobWork: '/storage/Users/currentUser/ohpcd-jobs', jobWorkInHome: true, jobWorkFallback: false, data: '/data/storage/el1/base/ohpcd/ohpcd-runner' }
  const html = panel({ ...base, locations: loc })
  assert.ok(html.indexOf('<h2 class="sv-h">位置</h2>') > html.indexOf('<h2 class="sv-h">运行</h2>'))
  assert.ok(html.includes('作业在用户主目录下的工作目录中检出、编译、测试'))
  assert.ok(html.includes('保存在应用数据目录'))
  assert.ok(html.includes('aria-label="复制作业工作目录的路径"'))
  assert.ok(html.includes('aria-label="复制配置、登记记录、凭据与日志的路径"'))
  // 按钮指向的元素里就是那条路径；左边一栏写明名称与所在的位置
  for (const [label, path, note] of [
    ['复制作业工作目录的路径', '/storage/Users/currentUser/ohpcd-jobs', '用户主目录'],
    ['复制配置、登记记录、凭据与日志的路径', '/data/storage/el1/base/ohpcd/ohpcd-runner', '应用数据目录'],
  ]) {
    const btn = html.match(new RegExp(`commandfor="([^"]+)" aria-label="${label}"`))
    assert.ok(btn, label)
    assert.ok(html.includes(`<code id="${btn[1]}">${path}</code>`), label)
    assert.ok(html.includes(`<span class="sv-lbl-note">${note}</span>`), label)
  }
  // 主目录下建不出目录：说明里不再说主目录，作业工作目录那一行写明是暂时退回应用数据目录
  const back = panel({ ...base, locations: { ...loc, jobWork: '/data/storage/el1/base/ohpcd/ohpcd-runner/work', jobWorkInHome: false, jobWorkFallback: true } })
  assert.ok(back.includes('作业在自身工作目录中检出、编译、测试'))
  assert.ok(back.includes('应用数据目录 · 主目录不可写，暂用此位置'))
  // 状态里没有位置：没有这一节
  assert.equal(panel(base).includes('<h2 class="sv-h">位置</h2>'), false)
})

/* ===== 对话框 ===== */

test('登记对话框：令牌的输入框是口令框，对话框里只有一个输入框、初始是空的；写明仓库、Runner 名称、登记令牌在哪里生成、仅登记到可信仓库', () => {
  const html = renderToStaticMarkup(createElement(GithubRegisterDialog, {
    repo: 'https://github.com/acme/widgets', name: 'polaris-1897', onClose: noop, onDone: noop,
  }))
  assert.ok(html.includes('登记 GitHub Runner'))
  assert.ok(html.includes('https://github.com/acme/widgets'))
  assert.ok(html.includes('polaris-1897'))
  assert.equal(count(html, '<input'), 1)
  assert.ok(/<input[^>]*type="password"/.test(html))
  assert.ok(/<input[^>]*value=""/.test(html))
  assert.equal(html.includes('<textarea'), false)
  assert.ok(html.includes('Settings → Actions → Runners → New self-hosted runner'))
  assert.ok(html.includes('一小时后失效'))
  assert.ok(html.includes('请仅登记到可信仓库'))
  assert.ok(html.includes('不保存、不回显'))
})

test('对话框的版式（照设计稿）：标题一行（名字、关闭按钮）、正文、底部一行按钮；标题是对话框的名字，打开时焦点在令牌的输入框上', () => {
  const html = renderToStaticMarkup(createElement(GithubRegisterDialog, {
    repo: 'https://github.com/acme/widgets', name: 'polaris-1897', onClose: noop, onDone: noop,
  }))
  // 对话框的名字指向标题：读屏软件把对话框念成「登记 GitHub Runner」
  const dlg = html.match(/<dialog class="dr-sub" aria-labelledby="([^"]+)"/)
  assert.ok(dlg)
  assert.ok(html.includes(`<h2 id="${dlg[1]}">登记 GitHub Runner</h2>`))
  assert.ok(/<div class="dr-head">.*<button type="button" class="btn icon ghost" aria-label="关闭">/.test(html), '标题行里有关闭按钮')
  assert.ok(/<div class="dr-body">/.test(html) && /<div class="dr-foot">/.test(html))
  assert.ok(html.indexOf('class="dr-body"') < html.indexOf('class="dr-foot"'))
  // 打开时焦点在输入框上（打开对话框之后由 RunnerModal 把焦点移到标了 data-autofocus 的那一个上；React 的 autoFocus 在对话框打开之前就移焦点，移不进去）；出错时的话挂在输入框的说明上，是一个警报区，平时是空的
  const input = html.match(/<input[^>]*>/)[0]
  assert.ok(/data-autofocus="true"/.test(input))
  const err = html.match(/aria-describedby="([^"]+)"/)
  assert.ok(err)
  assert.ok(html.includes(`<p id="${err[1]}" class="sfx-hint" role="alert"></p>`))
  // 提醒「只登记到自己信任的仓库」的话在一个醒目的框里，前面有一个图标
  assert.ok(/<div class="dr-warn"><svg[^>]*data-icon="alert-triangle"/.test(html))
  // 底部的两个按钮：取消在前、登记在后，都不会提交外面的表单
  const footHtml = html.slice(html.indexOf('class="dr-foot"'))
  assert.deepEqual(footHtml.match(/<button type="button" class="btn[^"]*"[^>]*>[^<]*<\/button>/g)?.map((b) => b.replace(/.*>([^<]*)<\/button>/, '$1')), ['取消', '登记'])
})

test('录入票据的对话框与更换控制面的确认框：版式相同；确认框打开时焦点在「取消」上，写明当前地址与新地址', () => {
  const ticket = renderToStaticMarkup(createElement(TicketDialog, { onClose: noop, onDone: noop }))
  assert.ok(ticket.includes('录入注册票据'))
  assert.ok(/<textarea[^>]*data-autofocus="true"[^>]*aria-label="注册票据"/.test(ticket))
  assert.equal(count(ticket, '<textarea'), 1)
  assert.equal(count(ticket, '<input'), 0)
  assert.ok(/<div class="dr-foot"><button type="button" class="btn">取消<\/button>/.test(ticket))
  const confirm = renderToStaticMarkup(createElement(RunnerConfirmDialog, { ask: { from: 'https://old.example/runner-api', to: 'https://new.example/runner-api' }, onDone: noop }))
  assert.ok(confirm.includes('更换控制面'))
  assert.ok(/<div class="dr-foot"><button type="button" class="btn" data-autofocus="true">取消<\/button>/.test(confirm), '默认焦点在「取消」上：直接按回车不应更换控制面')
  assert.ok(/<button type="button" class="btn primary">确认更换<\/button>/.test(confirm))
  assert.ok(confirm.includes('https://old.example/runner-api') && confirm.includes('https://new.example/runner-api'))
  assert.ok(confirm.includes('原登记和还没有用掉的票据都会被清除'))
})

test('令牌输入框单独渲染：口令框、初始为空、输入框可以输入；没有输入之前「登记」按钮是禁用的；没有别的元素显示输入的内容', () => {
  const htmlOf = (Comp) => renderToStaticMarkup(createElement(Comp, { onDone: noop, children: (p) => createElement('div', null, p.field, p.error, p.foot) }))
  const html = htmlOf(GithubTokenBox)
  assert.equal(count(html, '<input'), 1)
  assert.ok(/<input[^>]*type="password"[^>]*value=""/.test(html))
  assert.equal(/<input[^>]*disabled=""/.test(html), false)
  for (const text of ['粘贴登记令牌', '取消', '登记']) assert.ok(html.includes(text), text)
  assert.equal(html.includes('登记中'), false)
  // 没有输入时「登记」按钮是禁用的（令牌是空的就不该提交）
  assert.ok(/<button[^>]*class="btn primary"[^>]*disabled=""[^>]*>登记<\/button>/.test(html))
  // 交给对话框的三部分依次是输入框、出错时的话（平时是空的）、底部按钮
  assert.ok(/<input[^>]*><p [^>]*role="alert"><\/p><button type="button" class="btn">取消<\/button>/.test(html))
  // 票据输入框：多行；没有输入时「录入」按钮是禁用的
  const tik = htmlOf(TicketBox)
  assert.equal(count(tik, '<textarea'), 1)
  assert.ok(/<button[^>]*class="btn primary"[^>]*disabled=""[^>]*>录入<\/button>/.test(tik))
  assert.equal(tik.includes('录入中'), false)
})

/* ===== 交给主进程的内容、设置窗口里的入口 ===== */

test('保存时交给主进程的内容：选控制面时不带 GitHub 的设置，选 GitHub 时带上仓库、名字与标签；地址两头的斜杠去掉，任务类型按分隔符拆开', () => {
  const control = patchOf(runnerFormFromConfig({
    enabled: true, url: 'https://control.example/runner-api/', hostname: 'polaris-1897', taskTypes: ['ci.job'], capabilities: ['harmonyos', 'shell'],
    maxConcurrent: 2, source: 'control', github: { repo: 'https://github.com/acme/widgets', name: 'polaris-1897', labels: ['ohpcd'] },
  }, DEFAULT_CAPS))
  assert.equal(control.source, 'control')
  assert.equal('github' in control, false)
  assert.equal(control.url, 'https://control.example/runner-api')
  assert.equal(control.hostname, 'polaris-1897')
  assert.deepEqual(control.taskTypes, ['ci.job'])
  assert.deepEqual(control.capabilities, ['harmonyos', 'shell'])
  assert.equal(control.maxConcurrent, 2)
  assert.equal(control.allowInsecureHttp, false)

  const github = patchOf(runnerFormFromConfig({
    enabled: true, url: 'https://control.example/runner-api', hostname: 'polaris-1897', source: 'github',
    github: { repo: ' https://github.com/acme/widgets ', name: ' polaris-1897 ', labels: ['ohpcd', 'arm'] },
  }, DEFAULT_CAPS))
  assert.equal(github.source, 'github')
  assert.deepEqual(github.github, { repo: 'https://github.com/acme/widgets', name: 'polaris-1897', labels: 'ohpcd, arm' })

  const split = patchOf({ ...runnerFormFromConfig(undefined, DEFAULT_CAPS), types: 'ci.job, ci.actions、ci.build' })
  assert.deepEqual(split.taskTypes, ['ci.job', 'ci.actions', 'ci.build'])
})

test('设置窗口里的「OHPCD Runner」分区只是入口：说明状态在工作台里，两个按钮分别打开工作台与它的设置视图', () => {
  const html = renderToStaticMarkup(createElement(RunnerSettings))
  for (const text of ['打开 Runner 工作台', 'Runner 设置', '状态、输出、事件与日志见 Runner 页签']) assert.ok(html.includes(text), text)
  // 第一次渲染时状态还没有读到
  assert.ok(html.includes('正在读取状态…'))
  assert.equal(html.includes('控制面地址'), false)
  assert.equal(html.includes('登记令牌'), false)
})

test('入口分区里状态一行的说明：控制面来源说登记到哪一步，GitHub 来源说有没有登记、正在执行哪个作业', () => {
  const b = { ...base, runningTasks: [] }
  assert.equal(oneLine(null), '正在读取状态…')
  assert.equal(oneLine({ ...b, workerId: undefined, config: { enabled: true, url: 'https://control.example/runner-api' } }), '已配置控制面地址，尚未登记')
  assert.equal(oneLine({ ...b, workerId: undefined, config: { enabled: true, url: '' } }), '尚未配置控制面地址')
  assert.equal(oneLine({ ...b, runningTasks: ['t1'], config: { enabled: true, url: 'https://control.example/runner-api' } }), '已登记到控制面 · 工位编号 abcdef12 · 1 个任务执行中')
  const gh = (over) => oneLine({ ...b, config: { enabled: true, url: '', source: 'github', github: { repo: 'https://github.com/acme/widgets', name: 'polaris-1897' } }, github: { registered: false, suggestedName: 'polaris-1a2b', ready: false, ...over } })
  assert.equal(gh({}), '尚未登记 · 登记后启动')
  assert.equal(gh({ registered: true }), '已登记为「polaris-1897」')
  assert.equal(gh({ registered: true, jobName: 'build' }), '已登记为「polaris-1897」，正在执行「build」')
})
