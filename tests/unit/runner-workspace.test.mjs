// Runner 工作台（占满终端页签的视图）的组件测试（渲染成静态标记，不需要浏览器）：node --test tests/unit/runner-workspace.test.mjs
// - 工作台的几种状态各显示什么：状态还没有读到、没有配置任务来源（第一次配置）、没有启用、此设备上用不了、已停止、
//   正在执行任务（控制面来源 / GitHub 来源）、上一次任务失败
// - 视图切换的四个页签（输出、事件、日志、设置）与它们的位置
// - 工作台用到的推导：状态标签、作业的结果、正在执行与最近结束的作业、步骤、用时、事件的名字、版本的比较
// 这里只能看到组件第一次渲染出来的内容（本机没有浏览器的测试库）：状态经 initialStatus 给出，第一次渲染时选中的是「输出」视图，
// 点按钮、切换视图之后的变化测不了（设置视图里的内容见 tests/unit/runner-settings.test.mjs）。
import assert from 'node:assert/strict'
import test from 'node:test'
import { register } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

register(new URL('./test-stubs/jsx.mjs', import.meta.url))

const { RunnerWorkspace } = await import('../../src/renderer/src/RunnerWorkspace.tsx')
const {
  pillOf, isUnconfigured, jobOutcome, runningJob, lastJob, recentJobs, stepsOf, stepNo, jobElapsed, eventTitle, eventTone, eventResult, versionAtLeast, failureKey, hostOf,
} = await import('../../src/renderer/src/runnerUi.ts')

const T0 = '2026-12-17T01:00:00.000Z'
const at = (sec) => new Date(Date.parse(T0) + sec * 1000).toISOString()
const noop = () => {}

const view = (status, job) => renderToStaticMarkup(createElement(RunnerWorkspace, { active: true, settingsRequest: 0, onSummary: noop, initialStatus: status, initialJob: job }))

/* 控制面来源、已登记、正在运行的一份状态 */
const control = (over = {}) => ({
  available: true, version: '0.0.2', selfCheck: true, enabled: true, running: true, waitingTicket: false, restarts: 0,
  ticket: { present: false }, events: [], stopped: false, installedToolchains: ['git'], workerId: 'worker-1234', runningTasks: [],
  identityStore: 'keystore',
  config: { enabled: true, url: 'https://control.example/runner-api', hostname: 'polaris-1897', taskTypes: [], capabilities: ['harmonyos', 'shell'], maxConcurrent: 1 },
  ...over,
})
/* GitHub 来源、已登记的一份状态 */
const github = (over = {}) => ({
  available: true, version: '0.0.2', selfCheck: true, enabled: true, running: true, waitingTicket: false, restarts: 0,
  ticket: { present: false }, events: [], stopped: false, installedToolchains: ['git'], runningTasks: [],
  config: { enabled: true, url: '', source: 'github', github: { repo: 'https://github.com/acme/widgets', name: 'polaris-1897', labels: ['ohpcd'] } },
  github: { registered: true, suggestedName: 'polaris-1a2b', ready: true },
  ...over,
})
const TASK = 'task-abcdef12'
const started = [
  { event: 'task_started', at: at(0), task_id: TASK, task_type: 'ci.job', job_name: 'build', steps_total: 5 },
  { event: 'step_started', at: at(0), task_id: TASK, step: '检出', step_index: 1 },
  { event: 'step_finished', at: at(2), task_id: TASK, step: '检出', step_index: 1, conclusion: 'success', duration_ms: 2000 },
  { event: 'step_started', at: at(2), task_id: TASK, step: '编译', step_index: 2 },
]

test('状态还没有读到：输出区是一个「正在读取」的空状态，状态标签写「状态不可用」', () => {
  const html = view(null)
  assert.ok(html.includes('aria-label="Runner 工作台"'))
  assert.ok(html.includes('正在读取状态'))
  assert.ok(html.includes('状态不可用'))
  assert.equal(html.includes('rw-toolbar'), false)
})

test('尚未配置任务来源（第一次配置）：直接停在「设置」视图，顶部有一句说明；输出、事件、日志三个页签不可选，它们的面板不在页面里', () => {
  const html = view(control({ running: false, workerId: undefined, config: { enabled: true, url: '' }, events: [] }))
  assert.ok(html.includes('rw-toolbar'))
  const tabs = html.match(/<button type="button" role="tab"[^>]*>/g)
  assert.equal(tabs.length, 4)
  assert.deepEqual(tabs.map((t) => /disabled=""/.test(t)), [true, true, true, false])
  assert.ok(/role="tab"[^>]*aria-selected="true"[^>]*tabindex="0"[^>]*>设置<span class="dirty" aria-hidden="true"><\/span><\/button>/.test(html))
  assert.ok(html.includes('尚未配置任务来源。选择来源并填写所需信息，保存后 Runner 将在此页签中领取并执行任务。'))
  // 另外三个视图的面板不在页面里，只有设置视图的面板（不带 hidden：它就是选中的视图）
  assert.equal((html.match(/role="tabpanel"/g) || []).length, 1)
  assert.ok(/class="rw-settings" role="tabpanel"[^>]*>/.test(html))
  assert.equal(/class="rw-settings"[^>]*hidden=""/.test(html), false)
  assert.ok(/<form id="[^"]+" class="sv-form" aria-label="Runner 设置"/.test(html))
  // 原来「两种来源二选一」的空状态不再有
  assert.equal(html.includes('选择 Runner 的任务来源'), false)
  assert.equal(html.includes('连接我们的平台'), false)
  assert.equal(html.includes('连接 GitHub 仓库'), false)
  assert.equal(html.includes('尚未配置任务来源'), true)
})

test('没有启用：输出视图里是「Runner 未启用」，可以直接启用；要改设置切到旁边的「设置」视图', () => {
  const html = view(control({ enabled: false, running: false, stopped: true }))
  assert.ok(html.includes('Runner 未启用'))
  assert.ok(html.includes('启用后，此工位将在此领取并执行任务。'))
  assert.ok(html.includes('启用 Runner'))
  assert.ok(/data-tone="" data-live="false"[^>]*>.*?未启用/.test(html))
  // 设置是并排的一个视图：工具栏在，四个页签都能选
  assert.ok(html.includes('rw-toolbar'))
  assert.equal(/role="tab"[^>]*disabled=""/.test(html), false)
})

test('视图切换是四个页签：输出、事件、日志、设置。顶栏不再有「设置」按钮；设置页签上有没有未保存的更改由 data-dirty 表示，第一次渲染时没有', () => {
  const html = view(control())
  const tabs = html.match(/<button type="button" role="tab"[^>]*>.*?<\/button>/g)
  assert.equal(tabs.length, 4)
  assert.deepEqual(tabs.map((t) => t.replace(/^<button[^>]*>/, '').replace(/<[\s\S]*$/, '')), ['输出', '事件', '日志', '设置'])
  assert.ok(/role="tab"[^>]*aria-selected="true"[^>]*tabindex="0"[^>]*>输出</.test(html))
  assert.ok(/role="tab"[^>]*aria-selected="false"[^>]*tabindex="-1"[^>]*>设置<span class="dirty" aria-hidden="true"><\/span><\/button>/.test(html))
  assert.equal(html.includes('data-dirty'), false)
  // 给读屏软件的「（有未保存的更改）」只在有未保存的更改时才出现（保存栏里的「没有未保存的更改。」不含括号，不算）
  assert.equal(html.includes('（有未保存的更改）'), false)
  // 页签与面板用 id 对上
  for (const k of ['out', 'ev', 'log', 'set']) {
    const tab = html.match(new RegExp(`role="tab"[^>]*aria-controls="([^"]*-p-${k})"`))
    assert.ok(tab, k)
    assert.ok(html.includes(`role="tabpanel" id="${tab[1]}"`), k)
  }
  // 顶栏里没有单独的「设置」按钮；设置视图的面板第一次渲染时不显示
  assert.equal(html.includes('>设置</button>'), false)
  assert.equal(html.includes('aria-label="设置"'), false)
  assert.ok(/class="rw-settings" role="tabpanel"[^>]*hidden=""/.test(html))
  // 右侧栏的开关在工具栏里
  assert.ok(html.includes('aria-label="显示或隐藏右侧栏"'))
})

test('此设备不支持内嵌 Runner：写明原因', () => {
  const html = view({ available: false, reason: '此设备的系统版本过低', enabled: true, running: false, waitingTicket: false, restarts: 0, ticket: { present: false }, events: [], stopped: false, installedToolchains: [] })
  assert.ok(html.includes('Runner 不可用'))
  assert.ok(html.includes('此设备的系统版本过低'))
  assert.ok(html.includes('不可用'))
})

test('控制面来源、正在执行任务：状态标签、停止与重启、作业条（任务、编号、第几步在执行）、右侧的当前作业与步骤', () => {
  const html = view(control({ runningTasks: [TASK], events: [{ event: 'registered', at: at(0), worker_id: 'worker-1234' }, ...started] }))
  assert.ok(html.includes('执行任务中'))
  assert.ok(html.includes('data-live="true"'))
  // 正在运行时有「停止」「重启」，没有「启动」
  assert.ok(/<button[^>]*>.*?停止<\/button>/.test(html.replace(/<svg[\s\S]*?<\/svg>/g, '')))
  assert.ok(html.includes('重启</button>'))
  assert.equal(html.includes('启动</button>'), false)
  // 顶部一行：工位名 · 控制面 · 主机
  assert.ok(html.includes('<b>polaris-1897</b> · 控制面 · control.example'))
  // 作业条：控制面来源的步骤序号从 1 起
  assert.ok(html.includes('步骤 2/5 · 正在执行 <b>编译</b>'))
  assert.ok(html.includes('已运行 '))
  assert.equal(html.includes('在 GitHub 查看'), false)
  // 右侧栏
  assert.ok(html.includes('aria-label="作业详情"'))
  assert.ok(html.includes('<dt>来源</dt><dd>控制面</dd>'))
  assert.ok(html.includes('<dt>任务</dt><dd>build</dd>'))
  assert.ok(html.includes('<li class="done"'))
  assert.ok(html.includes('<li class="running"'))
  // 输出视图：记录还没有读到时先说正在等（记录由页面从主进程读，静态渲染里没有）
  assert.ok(html.includes('等待作业输出…'))
  // 工具栏里是输出视图的几个操作；底部有「回到最新」
  assert.ok(html.includes('aria-label="查找（Ctrl+F）"'))
  assert.ok(html.includes('aria-label="保存到文件"'))
  assert.ok(html.includes('class="to-bottom"'))
  // 视图切换：输出 / 事件（带条数——步骤的开始与结束不算，它们在输出视图里）/ 日志 / 设置（设置页签的内容见 tests/unit/runner-settings.test.mjs）
  assert.ok(/role="tab"[^>]*aria-selected="true"[^>]*tabindex="0"[^>]*>输出</.test(html))
  assert.ok(/事件<span class="count">2<\/span>/.test(html))
  assert.ok(/role="tab"[^>]*aria-selected="false"[^>]*tabindex="-1"[^>]*>日志</.test(html))
})

test('控制面来源、上一次任务失败：提示条写明原因，作业条写上一次任务与失败的那一步；Runner 仍在运行，可以停止', () => {
  const html = view(control({
    events: [
      { event: 'task_started', at: at(0), task_id: TASK, task_type: 'ci.job', job_name: 'build', steps_total: 3 },
      { event: 'step_started', at: at(0), task_id: TASK, step: '编译', step_index: 1 },
      { event: 'step_finished', at: at(9), task_id: TASK, step: '编译', step_index: 1, conclusion: 'failure', duration_ms: 9000 },
      { event: 'task_finished', at: at(9), task_id: TASK, outcome: 'reported', conclusion: 'failure', error: 'exit code 1' },
    ],
  }))
  assert.ok(/role="alert"[^>]*>/.test(html))
  assert.ok(html.includes('任务失败：exit code 1'))
  assert.ok(html.includes('上一次任务 · <b>失败</b> · 步骤「编译」失败'))
  assert.ok(html.includes('用时 0:09'))
  // 上一次任务的输出：记录还没有读到时先说正在读
  assert.ok(html.includes('正在读取输出…'))
  // 任务结束了，Runner 进程还在（空闲待命）：工具栏仍有「停止」「重启」，没有「启动」
  assert.ok(html.includes('停止</button>'))
  assert.ok(html.includes('重启</button>'))
  assert.equal(html.includes('启动</button>'), false)
  // 最近运行里有一条失败的
  assert.ok(/chip fail/.test(html))
  assert.equal(html.includes('在 GitHub 查看'), false)
})

test('控制面来源、等待注册票据：提示条请用户录入票据', () => {
  const html = view(control({ running: false, workerId: undefined, lastExit: { code: 5, at: at(0) }, events: [] }))
  assert.ok(html.includes('等待票据'))
  assert.ok(html.includes('录入票据'))
  assert.ok(html.includes('等待注册票据 · 录入后自动登记'))
})

test('控制面来源、用户停止之后：输出视图里是「Runner 已停止」与上次退出，可以直接启动', () => {
  const html = view(control({ running: false, stopped: true, restarts: 2, lastExit: { code: 0, at: at(0) } }))
  assert.ok(html.includes('Runner 已停止'))
  assert.ok(html.includes('上次退出：退出码 0 · 重启 2 次'))
  assert.ok(html.includes('启动 Runner'))
  assert.ok(html.includes('已停止'))
})

test('GitHub 来源、正在执行作业：写明仓库，作业条与右侧栏可以跳到 GitHub；工位一栏写自定义标签与操作系统（Runner 0.0.2 报 Linux）', () => {
  const html = view(github({
    runningTasks: ['gh-12'], github: { registered: true, suggestedName: 'polaris-1a2b', ready: true, jobName: 'build' },
    events: [{ event: 'task_started', at: at(0), task_id: 'gh-12', job_name: 'build', steps_total: 4 }, { event: 'step_started', at: at(0), task_id: 'gh-12', step: 'Run actions/checkout', step_index: 0 }],
  }))
  assert.ok(html.includes('执行作业中'))
  assert.ok(html.includes('<b>polaris-1897</b> · GitHub · acme/widgets'))
  assert.ok(html.includes('在 GitHub 查看'))
  // 链接是按下时经主进程打开的，页面上不带地址
  assert.equal(html.includes('href='), false)
  // GitHub 作业的步骤序号原样显示 Runner 给的序号（0 是 GitHub 自己的「Set up job」），与作业日志里的序号一致
  assert.ok(html.includes('步骤 0/4 · 正在执行 <b>Run actions/checkout</b>'))
  assert.ok(html.includes('<dt>来源</dt><dd>GitHub</dd>'))
  assert.ok(html.includes('<dt>作业</dt><dd>build</dd>'))
  assert.ok(html.includes('<dt>自定义标签</dt><dd><span class="mono">ohpcd<span'))
  assert.ok(html.includes('登记时另带 self-hosted、Linux、ARM64'))
  assert.ok(html.includes('<dt>操作系统</dt>'))
  assert.ok(html.includes('Linux<span'))
  assert.ok(html.includes('0.0.3 起为 HarmonyOS'))
  // GitHub 来源没有注册票据与工位令牌两行
  assert.equal(html.includes('注册票据'), false)
  assert.equal(html.includes('工位令牌自动续期'), false)
})

test('GitHub 来源、Runner 0.0.3 起：操作系统写 HarmonyOS；已经登记的工位多一句说明（GitHub 上的标签在重新登记后更新）', () => {
  const html = view(github({ version: '0.0.3', github: { registered: true, suggestedName: 'polaris-1a2b', ready: true, lastJob: { taskId: 'gh-9', jobName: 'build', outcome: 'reported', conclusion: 'succeeded', error: '', at: at(40) } } }))
  assert.ok(html.includes('等待作业'))
  assert.ok(html.includes('登记时另带 self-hosted、HarmonyOS、ARM64'))
  assert.ok(html.includes('GitHub 上的标签在重新登记后更新'))
  assert.ok(html.includes('<dt>操作系统</dt><dd><span class="mono">HarmonyOS</span></dd>'))
  assert.equal(html.includes('0.0.3 起为 HarmonyOS'), false)
  // 尚未登记的工位没有这句说明（登记的时候标签就按现在的报）；0.0.3 之前的 Runner 报的仍是 Linux，也不需要这句
  const note = '移除登记后重新登记'
  assert.equal(view(github({ version: '0.0.3', running: false, github: { registered: false, suggestedName: 'polaris-1a2b', ready: false } })).includes(note), false)
  assert.equal(view(github({ github: { registered: true, suggestedName: 'polaris-1a2b', ready: true } })).includes(note), false)
})

test('GitHub 来源、尚未登记：提示写明要先登记', () => {
  const html = view(github({ running: false, github: { registered: false, suggestedName: 'polaris-1a2b', ready: false } }))
  assert.ok(html.includes('未登记'))
})

test('事件视图：每条事件有中文名（控制面来源叫任务，GitHub 来源叫作业），新的在最上面', () => {
  const events = [
    { event: 'registered', at: at(0), worker_id: 'worker-1234' },
    { event: 'task_started', at: at(1), task_id: TASK, job_name: 'build', steps_total: 5 },
  ]
  const html = view(control({ runningTasks: [TASK], events: [...events, ...started.slice(1)] }))
  assert.ok(html.indexOf('已领取任务') > 0)
  assert.ok(html.indexOf('<strong>登记成功</strong>') > html.indexOf('<strong>已领取任务</strong>'), '新的事件排在上面')
  const ghHtml = view(github({ runningTasks: ['gh-12'], github: { registered: true, suggestedName: 'x', ready: true, jobName: 'build' }, events }))
  assert.ok(ghHtml.includes('<strong>已领取作业</strong>'))
})

test('底部的信息条与操作：版本、重启次数、复制诊断、打开日志目录', () => {
  const html = view(control())
  assert.ok(html.includes('复制诊断'))
  assert.ok(html.includes('打开日志目录'))
  assert.ok(html.includes('0.0.2'))
  // 两个操作放在同一组里靠右：窗口窄时两个一起换行，不被截掉（静态渲染里是宽窗口的写法）
  assert.ok(html.includes('<span class="foot-actions"><button type="button">复制诊断</button><button type="button">打开日志目录</button></span>'))
})

test('右侧栏：静态渲染（宽窗口的写法）是输出区旁边的一栏，由开关控制显示与否；窄窗口的浮层（对话框的写法、收起按钮）不出现', () => {
  const html = view(control({ runningTasks: [TASK] }))
  assert.ok(html.includes('<aside class="rw-side" aria-label="作业详情">'))
  assert.ok(html.includes('aria-pressed="true" aria-label="显示或隐藏右侧栏"'))
  assert.equal(html.includes('rw-side-layer'), false)
  assert.equal(html.includes('role="dialog"'), false)
  assert.equal(html.includes('收起右侧栏'), false)
})

/* ===== 推导 ===== */

test('状态标签：两种来源各种情况下的文字与颜色', () => {
  assert.deepEqual(pillOf(null), { tone: '', live: false, label: '状态不可用' })
  assert.equal(pillOf(control({ enabled: false, running: false, stopped: true })).label, '未启用')
  assert.equal(pillOf(control()).label, '等待任务')
  assert.equal(pillOf(control({ runningTasks: ['t'] })).label, '执行任务中')
  assert.equal(pillOf(control({ runningTasks: ['t'] })).live, true)
  assert.equal(pillOf(control({ running: false, stopped: true })).label, '已停止')
  assert.equal(pillOf(control({ running: false, workerId: undefined, lastExit: { code: 5, at: at(0) } })).label, '等待票据')
  assert.equal(pillOf(control({ running: false, workerId: undefined, lastExit: { code: 5, at: at(0) }, ticket: { present: true } })).label, '票据无效')
  assert.equal(pillOf(control({ controlUnreachable: { since: at(0), attempts: 3 } })).label, '无法连接控制面')
  assert.equal(pillOf(control({ configError: '任务类型不认识', running: false, lastExit: { code: 4, at: at(0) } })).label, '配置错误')
  assert.equal(pillOf(github({ github: { registered: false, suggestedName: 'x', ready: false }, running: false })).label, '未登记')
  assert.equal(pillOf(github()).label, '等待作业')
  assert.equal(pillOf(github({ github: { registered: true, suggestedName: 'x', ready: true, jobName: 'build' } })).label, '执行作业中')
  assert.equal(pillOf(github({ github: { registered: true, suggestedName: 'x', ready: false, unreachable: { since: at(0), attempts: 2, error: 'x' } } })).label, '无法连接 GitHub')
  assert.equal(pillOf(github({ running: false, github: { registered: true, suggestedName: 'x', ready: false, reRegister: '登记失效' } })).label, '登记失效')
})

test('清理未完成（内嵌的 Runner 0.0.3 起）：提示条写明暂不接任务与原因，工位一栏写明原因与没删掉的目录；没有这件事时两处都没有', () => {
  const cp = { path: '/storage/Users/currentUser/ohpcd-jobs/' + TASK, cleanError: 'device or resource busy', taskId: TASK, at: at(9) }
  const events = [
    ...started,
    { event: 'task_finished', at: at(9), task_id: TASK, task_type: 'ci.job', outcome: 'reported', conclusion: 'success', cleaned: false, clean_error: 'device or resource busy' },
    { event: 'cleanup_pending', at: at(9), task_id: TASK, path: cp.path, clean_error: 'device or resource busy' },
  ]
  const html = view(control({ events, cleanupPending: cp }))
  // 提示条是提醒级（读屏软件按普通播报），文字说明对此工位意味着什么，以及原因
  const bar = html.slice(html.indexOf('class="rw-notice"'), html.indexOf('</div>', html.indexOf('class="rw-notice"')))
  assert.ok(bar.includes('data-tone="warning"'))
  assert.ok(bar.includes('role="status"'))
  assert.ok(bar.includes('清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复。原因：device or resource busy'))
  // 工位一栏：一句话、原因、目录
  const side = html.slice(html.indexOf('aria-label="作业详情"'), html.indexOf('</aside>'))
  assert.ok(side.includes('<dt>清理</dt>'))
  assert.ok(side.includes('清理未完成，暂停领取任务'))
  assert.ok(side.includes('device or resource busy'))
  assert.ok(side.includes(cp.path))
  // 事件视图里两种事件有中文名，任务结束那一行写明目录删除失败
  assert.ok(html.includes('清理未完成，暂停领取任务</strong>'))
  assert.ok(html.includes(TASK.slice(0, 8) + ' device or resource busy'))
  assert.ok(html.includes(TASK.slice(0, 8) + ' success 目录删除失败'))
  // 启动清扫留下的目录不带任务编号：这时没有作业可显示，右栏不出现，提示条照样有
  const sweep = view(control({ cleanupPending: { ...cp, taskId: undefined } }))
  assert.ok(sweep.includes('清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复'))
  assert.equal(sweep.includes('aria-label="作业详情"'), false)
  // 没有这件事：提示条与工位一栏里没有这几句
  const plain = view(control({ events: started }))
  assert.equal(plain.includes('清理未完成'), false)
  assert.equal(plain.includes('<dt>清理</dt>'), false)
})

test('两种任务来源都没有配置时才算「没有配置」', () => {
  assert.equal(isUnconfigured(null), false)
  assert.equal(isUnconfigured(control({ config: { enabled: true, url: '' } })), true)
  assert.equal(isUnconfigured(control()), false)
  assert.equal(isUnconfigured(github({ config: { enabled: true, url: '', source: 'github', github: { repo: '', name: '' } } })), true)
  assert.equal(isUnconfigured(github()), false)
})

test('作业的结果：交回去的按结论分；没有交回去的不论结论都算失败；认不出的结论原样显示', () => {
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'success' }), { result: 'success', text: '成功' })
  assert.deepEqual(jobOutcome({ outcome: 'success', conclusion: 'succeeded' }), { result: 'success', text: '成功' })
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'succeededWithIssues' }), { result: 'success', text: '成功（有警告）' })
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'failure' }), { result: 'failure', text: '失败' })
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'timed_out' }), { result: 'failure', text: '超时' })
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'cancelled' }), { result: 'cancelled', text: '已取消' })
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'canceled' }), { result: 'cancelled', text: '已取消' })
  assert.deepEqual(jobOutcome({ outcome: 'unreported', conclusion: 'succeeded' }), { result: 'failure', text: '成功 · 结果未上报' })
  assert.deepEqual(jobOutcome({ outcome: 'lease_lost' }), { result: 'failure', text: '任务租约失效，已停止执行' })
  assert.deepEqual(jobOutcome({ outcome: 'handed_back' }), { result: 'failure', text: '任务交还控制面' })
  assert.deepEqual(jobOutcome({}), { result: 'failure', text: '失败' })
  // 交回去而无结论按成功算；认不出的结论原样显示，不当作成功
  assert.deepEqual(jobOutcome({ outcome: 'reported' }), { result: 'success', text: '成功' })
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'weird' }), { result: 'failure', text: 'weird' })
  assert.deepEqual(jobOutcome({ outcome: 'reported', conclusion: 'abandoned' }), { result: 'failure', text: '已放弃' })
})

test('正在执行的作业、最近结束的作业与最近运行列表', () => {
  const events = [
    { event: 'task_started', at: at(0), task_id: 't-old', job_name: 'old' },
    { event: 'task_finished', at: at(10), task_id: 't-old', outcome: 'reported', conclusion: 'success' },
    { event: 'task_started', at: at(20), task_id: 't-new', job_name: 'new' },
    { event: 'task_finished', at: at(30), task_id: 't-new', outcome: 'reported', conclusion: 'failure', error: 'boom' },
  ]
  assert.equal(runningJob(control({ events })), null)
  const run = runningJob(control({ events, runningTasks: ['t-old'] }))
  assert.equal(run.key, 't-old')
  assert.equal(run.name, 'old')
  assert.equal(run.startedAt, at(0))
  const last = lastJob(control({ events }))
  assert.equal(last.key, 't-new')
  assert.equal(last.result, 'failure')
  assert.equal(last.error, 'boom')
  assert.equal(last.finishedAt, at(30))
  assert.deepEqual(recentJobs(control({ events })).map((j) => j.key), ['t-new', 't-old'])
  assert.deepEqual(recentJobs(control({ events }), 1).map((j) => j.key), ['t-new'])
  // 没有名字的任务用编号的前八位当名字
  assert.equal(lastJob(control({ events: [{ event: 'task_finished', at: at(0), task_id: 'task-abcdef12', outcome: 'reported', conclusion: 'success' }] })).name, '任务 task-abc')
  // GitHub 来源：主进程记下的上一个作业排在最前
  const gh = github({ running: false, events, github: { registered: true, suggestedName: 'x', ready: false, lastJob: { taskId: 'gh-9', jobName: 'build', outcome: 'reported', conclusion: 'succeeded', error: '', at: at(40) } } })
  assert.equal(lastJob(gh).key, 'gh-9')
  assert.equal(lastJob(gh).resultText, '成功')
  assert.equal(failureKey(gh), '')
})

test('步骤：按序号排好，已完成的、正在执行的、失败的、跳过的', () => {
  const events = [
    ...started,
    { event: 'step_started', at: at(4), task_id: TASK, step: '测试', step_index: 3 },
    { event: 'step_finished', at: at(6), task_id: TASK, step: '测试', step_index: 3, conclusion: 'failure', duration_ms: 2000 },
    { event: 'step_started', at: at(6), task_id: TASK, step: '发布', step_index: 4 },
    { event: 'step_finished', at: at(6), task_id: TASK, step: '发布', step_index: 4, conclusion: 'skipped', duration_ms: 0 },
    { event: 'step_started', at: at(2), task_id: 'another-task', step: '别的任务', step_index: 1 },
  ]
  const steps = stepsOf(control({ events }), TASK)
  assert.equal(steps[1].taskType, 'ci.job')
  assert.deepEqual(steps.map((x) => [x.index, x.name, x.state]), [[1, '检出', 'done'], [2, '编译', 'running'], [3, '测试', 'failed'], [4, '发布', 'skipped']])
  assert.equal(steps[0].durationMs, 2000)
  assert.equal(steps[0].startedAt, at(0))
  assert.equal(steps[0].finishedAt, at(2))
  assert.deepEqual(stepsOf(control({ events }), 'no-such-task'), [])
  // 显示出来的序号：原样显示 Runner 给的序号（与作业日志里的序号一致）。ci.actions 任务与 GitHub 作业的 0 号是准备步骤，也是 0
  assert.equal(stepNo(steps[1]), 2)
  assert.equal(stepNo({ index: 0 }), 0)
  assert.equal(stepNo({ index: 2, taskType: 'ci.actions' }), 2)
  // 步骤没有名字时按序号叫，不再加 1
  assert.equal(stepsOf(control({ events: [{ event: 'step_started', at: at(0), task_id: TASK, step_index: 3 }] }), TASK)[0].name, '步骤 3')
})

test('上一次作业只看当前的任务来源：切到控制面来源之后，主进程记下的上一个 GitHub 作业不再当作控制面的上一次作业', () => {
  const events = [
    { event: 'task_started', at: at(0), task_id: 't-ctl', job_name: 'ctl' },
    { event: 'task_finished', at: at(10), task_id: 't-ctl', outcome: 'reported', conclusion: 'success' },
  ]
  const stale = { taskId: 'gh-9', jobName: 'build', outcome: 'reported', conclusion: 'failure', error: 'boom', at: at(40) }
  assert.equal(lastJob(control({ events, github: { registered: true, suggestedName: 'x', ready: false, lastJob: stale } })).key, 't-ctl')
  // 控制面来源下没有任务结束事件：没有上一次作业（不拿 GitHub 的来补），也就没有「上一次作业失败」的提示
  const none = control({ events: [], github: { registered: true, suggestedName: 'x', ready: false, lastJob: stale } })
  assert.equal(lastJob(none), null)
  assert.equal(failureKey(none), '')
  assert.deepEqual(recentJobs(none), [])
  // GitHub 来源下照旧先看主进程记下的上一个作业
  const gh = github({ running: false, events: [], github: { registered: true, suggestedName: 'x', ready: false, lastJob: stale } })
  assert.equal(lastJob(gh).key, 'gh-9')
  assert.equal(lastJob(gh).error, 'boom')
})

test('目录删除失败、被挪到一边（cleanup_set_aside，内嵌的 Runner 0.0.3 起）：工位一栏写明挪到了哪里、可以手动删除，事件视图里这种事件有名字与说明；名单上还有别的目录时「清理未完成」的提示照旧', () => {
  const path = '/storage/Users/currentUser/ohpcd-jobs/' + TASK
  const moved = '/storage/Users/currentUser/ohpcd-jobs/leftover-' + TASK
  const ca = { path, movedTo: moved, cleanError: 'device or resource busy', taskId: TASK, at: at(95) }
  const events = [
    { event: 'task_finished', at: at(9), task_id: TASK, task_type: 'ci.job', outcome: 'reported', conclusion: 'success', cleaned: false, clean_error: 'device or resource busy' },
    { event: 'cleanup_pending', at: at(9), task_id: TASK, path, clean_error: 'device or resource busy' },
    { event: 'cleanup_set_aside', at: at(95), task_id: TASK, path, moved_to: moved, clean_error: 'device or resource busy' },
    { event: 'cleanup_finished', at: at(95), duration_ms: 86000 },
  ]
  const html = view(control({ events, cleanupSetAside: ca }))
  // 名单已清空：没有提示条，工位一栏也没有「清理」那一行（事件视图里「清理未完成」那条事件照旧列出）
  assert.equal(html.includes('class="rw-notice"'), false)
  assert.equal(html.includes('<dt>清理</dt>'), false)
  // 工位一栏：一句话（可以手动删除）、挪到了哪里
  const side = html.slice(html.indexOf('aria-label="作业详情"'), html.indexOf('</aside>'))
  assert.ok(side.includes('<dt>遗留目录</dt>'))
  assert.ok(side.includes('目录删除失败，已移至别处，可手动删除'))
  assert.ok(side.includes(moved))
  // 名单上还有别的目录没清掉：状态里「清理未完成」仍在——提示条与「清理」那一行照旧，与「遗留目录」那一行同时显示
  const both = view(control({ events, cleanupSetAside: ca, cleanupPending: { path: '', cleanError: '', taskId: TASK, at: at(9) } }))
  assert.ok(both.includes('清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复'))
  assert.ok(both.includes('<dt>清理</dt>'))
  assert.ok(both.includes('<dt>遗留目录</dt>'))
  // 事件视图：中文名；说明写明原因、挪到了哪里、可以手动删除；清干净那一行照旧写明恢复领取任务
  assert.equal(eventTitle({ event: 'cleanup_set_aside' }, false), '目录删除失败，已移至别处')
  assert.equal(eventTitle({ event: 'cleanup_set_aside' }, true), '目录删除失败，已移至别处')
  assert.equal(eventTone({ event: 'cleanup_set_aside' }), 'warning')
  assert.ok(html.includes('目录删除失败，已移至别处</strong>'))
  assert.ok(html.includes(TASK.slice(0, 8) + ' 重试 3 次仍未删除（device or resource busy），目录已移至 ' + moved + '，可手动删除'))
  assert.ok(html.includes('恢复领取任务（持续 1 分 26 秒）'))
  // Runner 没有给出挪到哪里时也有一句说明
  assert.equal(eventResult({ event: 'cleanup_set_aside' }), '重试 3 次仍未删除，目录已移至 （Runner 未给出位置），可手动删除')
  // 没有这件事：工位一栏里没有这一行
  assert.equal(view(control({ events: started })).includes('<dt>遗留目录</dt>'), false)
})

test('用时：不到一小时是 m:ss，超过是 h:mm:ss；没有开始时间或是坏时间是空串', () => {
  assert.equal(jobElapsed({ startedAt: at(0), finishedAt: at(9) }), '0:09')
  assert.equal(jobElapsed({ startedAt: at(0), finishedAt: at(754) }), '12:34')
  assert.equal(jobElapsed({ startedAt: at(0), finishedAt: at(3661) }), '1:01:01')
  assert.equal(jobElapsed({ startedAt: at(0) }, Date.parse(at(5))), '0:05')
  assert.equal(jobElapsed({}), '')
  assert.equal(jobElapsed({ startedAt: '不是时间' }), '')
  assert.equal(jobElapsed({ startedAt: at(10), finishedAt: at(0) }), '')
})

test('事件的名字、地址里的主机名、版本的比较、失败的标记', () => {
  assert.equal(eventTitle({ event: 'task_started' }, false), '已领取任务')
  assert.equal(eventTitle({ event: 'task_started' }, true), '已领取作业')
  assert.equal(eventTitle({ event: 'step_started' }, false), null)
  assert.equal(hostOf('https://control.example:8443/runner-api'), 'control.example:8443')
  assert.equal(hostOf(''), '')
  assert.equal(hostOf('not a url'), 'not a url')
  assert.equal(versionAtLeast('0.0.2', '0.0.2'), true)
  assert.equal(versionAtLeast('v0.0.10', '0.0.3'), true)
  assert.equal(versionAtLeast('0.0.1', '0.0.2'), false)
  assert.equal(versionAtLeast('1.0', '0.9.9'), true)
  assert.equal(versionAtLeast(undefined, '0.0.2'), false)
  assert.equal(versionAtLeast('dev', '0.0.2'), false)
  const failed = control({ events: [{ event: 'task_finished', at: at(0), task_id: 't1', outcome: 'reported', conclusion: 'failure' }] })
  assert.equal(failureKey(failed), 't1|' + at(0))
  assert.equal(failureKey(control()), '')
})

test('两个位置：状态里带位置时，右栏多一栏「位置」，分两行写明作业工作目录与配置、登记记录、凭据、日志所在的目录，各带一个复制按钮', () => {
  const running = { runningTasks: [TASK], events: [{ event: 'registered', at: at(0), worker_id: 'worker-1234' }, ...started] }
  const loc = { jobWork: '/storage/Users/currentUser/ohpcd-jobs', jobWorkInHome: true, jobWorkFallback: false, data: '/data/storage/el1/base/ohpcd/ohpcd-runner' }
  const html = view(control({ ...running, locations: loc }))
  // 只看右栏（aside）里的内容
  const side = html.slice(html.indexOf('aria-label="作业详情"'), html.indexOf('</aside>'))
  assert.ok(side.includes('<h2 class="side-h">位置</h2>'))
  // 作业工作目录在用户主目录下；另一行始终是应用数据目录
  assert.ok(side.includes('作业工作目录'))
  assert.ok(side.includes('用户主目录'))
  assert.ok(side.includes('配置、登记记录、凭据与日志'))
  assert.ok(side.includes('应用数据目录'))
  // 两个复制按钮各自说明复制的是哪一条路径；按钮指向的元素里就是那条路径
  const work = side.match(/<button type="button" class="copy-btn" command="--copy" commandfor="([^"]+)" aria-label="复制作业工作目录的路径"/)
  const data = side.match(/<button type="button" class="copy-btn" command="--copy" commandfor="([^"]+)" aria-label="复制配置、登记记录、凭据与日志的路径"/)
  assert.ok(work && data)
  assert.ok(side.includes(`<code id="${work[1]}" class="loc-v">/storage/Users/currentUser/ohpcd-jobs</code>`))
  assert.ok(side.includes(`<code id="${data[1]}" class="loc-v">/data/storage/el1/base/ohpcd/ohpcd-runner</code>`))
  // 每个按钮旁边有一个写结果的提示
  assert.equal((side.match(/<span class="tip" role="status"><\/span>/g) || []).length, 2)
  // 主目录下建不出目录：写明这是暂时退回应用数据目录
  const back = view(control({ ...running, locations: { ...loc, jobWork: '/data/storage/el1/base/ohpcd/ohpcd-runner/work', jobWorkInHome: false, jobWorkFallback: true } }))
  assert.ok(back.includes('应用数据目录 · 主目录不可写，暂用此位置'))
  // 状态里没有位置（旧的运行记录、或者 Runner 功能不在此设备上启用）：不显示这一栏
  assert.equal(view(control(running)).includes('<h2 class="side-h">位置</h2>'), false)
})

test('Runner 无响应：顶部提示条是提醒色，写明多久没有心跳、是不是正在重启；状态标签是「无响应」；事件视图里有这一条记录', () => {
  const waiting = { since: at(0), seconds: 185, count: 1, restarting: false, final: false }
  const lost = { event: 'heartbeat_lost', at: at(1), silent_ms: 185000, hang_count: 1, restarted: true }
  let html = view(github({ unresponsive: waiting }))
  assert.ok(html.includes('<div class="rw-notice" data-tone="warning" role="status">'))
  assert.ok(html.includes('Runner 已 185 秒无响应，即将重启（第 1 次）'))
  assert.ok(html.includes('<span class="glyph warn" aria-hidden="true">!</span>'))
  // 提示条不带按钮；停止与重启两个按钮照常在
  assert.equal(html.includes('<button type="button" class="btn sm">'), false)
  assert.ok(html.includes('重启 Runner'))
  assert.ok(html.includes('data-tone="warning" data-live="false"><span class="dot" aria-hidden="true"></span><span>无响应</span>'))
  assert.equal(pillOf(github({ unresponsive: waiting })).tone, 'warning')
  html = view(github({ unresponsive: { ...waiting, seconds: 210, restarting: true }, events: [lost] }))
  assert.ok(html.includes('Runner 已 210 秒无响应，正在重启（第 1 次）'))
  assert.ok(html.includes('<div class="evr" data-tone="danger">'))
  assert.ok(html.includes('<strong>Runner 无响应</strong> <span class="why">185 秒无响应，已重启（第 1 次）</span>'))
  // 底部的「上次事件」
  assert.ok(html.includes('heartbeat_lost</span>'))
})

test('多次无响应：输出视图里写明多长时间内连续几次、不再自动重启，带「启动 Runner」；顶部也有启动按钮；没有这件事时不出现', () => {
  const off = { registered: true, suggestedName: 'polaris-1a2b', ready: false }
  const html = view(github({ running: false, hangStopped: { count: 3, windowMs: 1800000 }, github: off }))
  assert.ok(html.includes('Runner 多次无响应，已停止'))
  assert.ok(html.includes('30 分钟内无响应 3 次，已停止自动重启。'))
  // 多了一行说明：重新启动 Runner 时上一次留下的作业进程与作业目录会被清掉
  assert.ok(html.includes('<p class="note">遗留的作业进程与目录将在下次启动时清理。</p>'))
  assert.ok(html.includes('<span class="big danger">'))
  assert.ok(html.includes('启动 Runner'))
  assert.ok(html.includes('<span>多次无响应</span>'))
  assert.equal(pillOf(github({ running: false, hangStopped: { count: 3, windowMs: 1800000 }, github: off })).tone, 'danger')
  // 停下的方式与它无关时不出现这些（用户手动停止）
  assert.equal(view(github({ running: false, stopped: true, github: off })).includes('多次无响应'), false)
})

test('用户停止之后：这一停止已经记下时，多一行「已记住这次停止」；没有记下时没有这一行', () => {
  const remembered = '重启应用后仍保持停止，点击「启动 Runner」恢复运行。'
  assert.ok(view(control({ running: false, stopped: true, stoppedRemembered: true })).includes(remembered))
  assert.equal(view(control({ running: false, stopped: true })).includes('已记住这次停止'), false)
})

test('Runner 因无响应被应用结束之后：「上次退出」与底部信息条按原因写无响应，不写退出码（「复制诊断」里的原始记录由主进程另写）', () => {
  const html = view(control({ running: false, stopped: true, lastExit: { code: null, signal: 'SIGKILL', byApp: 'unresponsive', at: at(0) } }))
  assert.ok(html.includes('上次退出：无响应，已被应用结束'))
  assert.ok(html.includes('<span class="k">最近退出</span> <span class="mono num">无响应，已被应用结束 ·'))
  assert.ok(!html.includes('退出码'))
  // 停止时过了宽限期被结束的：写停止超时
  const slow = view(control({ running: false, stopped: true, lastExit: { code: null, signal: 'SIGKILL', byApp: 'stopping', at: at(0) } }))
  assert.ok(slow.includes('上次退出：停止超时，已被应用结束'))
  // 被别的信号结束（崩溃）：写信号
  const crash = view(control({ running: false, stopped: true, lastExit: { code: null, signal: 'SIGSEGV', at: at(0) } }))
  assert.ok(crash.includes('上次退出：异常终止（SIGSEGV）'))
})
