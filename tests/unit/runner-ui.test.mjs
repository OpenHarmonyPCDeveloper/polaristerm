// Runner 界面共享规则的测试：node --test tests/unit/runner-ui.test.mjs
// - 「最近事件」颜色与结果文字：设置页与工具栏面板都用 runnerUi 里的同一条规则（此前两处各写一份，结果为 reported 的任务在工具栏面板上显示成失败）。
// - 「无法连接控制面」：状态机多出的一态、说明文字、两种事件的颜色与文字。
// - 「控制面重复下发的任务」（duplicate_task）：提醒色、说明文字、任务编号。
// - 「已停止」带原因（停下来时没有等到正在运行的作业结束）：提醒色、说明文字。
// - 「清理未完成」与清干净（内嵌的 Runner 0.0.3 起的两种事件）：颜色、文字、说明；任务结束时目录删除失败时写明。
// - GitHub 任务来源：五个状态、GitHub 写法的作业结论与「结果未上报」、无法连接 GitHub、登记对话框输入框的状态、表单初值。
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  eventTone, eventToneVar, eventResult, eventTail, eventTailToneVar, goDurationText, STOPPED_DRAINED_TEXT,
  machineOf, MACH_LABEL, MACH_COLOR, controlDownText, controlDownHint, cleanupPendingHint, cleanupDurationText, eventTitle,
  githubDownText, githubDownHint, githubJobResult, githubActionsUrl, ghTokenDraft, EMPTY_GH_TOKEN_DRAFT, runnerFormFromConfig,
  switchRunnerSource, githubNameFromSuggestion, hangHint, hangStoppedText, savedNoticeText, dirtyNoticeText, exitText,
} from '../../src/renderer/src/runnerUi.ts'

const finished = (outcome, conclusion) => ({ event: 'task_finished', outcome, conclusion })
const unreachable = { event: 'control_unreachable', error: 'claim：控制面不可达：POST /v1/claim：network is unreachable', attempts: 6 }
const reachable = { event: 'control_reachable', attempts: 15, failed_for: '12m30s' }
const duplicate = { event: 'duplicate_task', task_id: '528aaaf0-1234-5678-9abc-def012345678', task_type: 'ci.actions', error: '任务已在运行，不重复执行' }

test('最近事件的颜色：结果已交给控制面且作业成功是绿色，这一侧异常结束或作业没有成功是红色，取消是中性色，其余事件不着色', () => {
  // 结果已经交给控制面，作业成功
  assert.equal(eventTone(finished('reported', 'success')), 'success')
  // 事件里没有作业结论（旧版内嵌 Runner 发出的事件）：保持原来的做法，按成功显示
  assert.equal(eventTone({ event: 'task_finished', outcome: 'reported' }), 'success')
  assert.equal(eventTone(finished('reported', undefined)), 'success')
  assert.equal(eventTone(finished('success', undefined)), 'success')
  // 作业没有成功：失败、超时、认识以外的结论；因为基础设施的原因失败的也是红色
  for (const conclusion of ['failure', 'timed_out', 'something_new']) {
    assert.equal(eventTone(finished('reported', conclusion)), 'danger')
  }
  assert.equal(eventTone({ ...finished('reported', 'failure'), is_infra: true }), 'danger')
  // 作业被取消：中性色，不算成功，也不用红色
  assert.equal(eventTone(finished('reported', 'cancelled')), 'neutral')
  // 这一侧异常结束：报告失败、没能上报、租约丢失、交还控制面；没有 outcome 的结束事件同样按异常显示
  for (const outcome of ['failed', 'unreported', 'lease_lost', 'handed_back', undefined]) {
    assert.equal(eventTone(finished(outcome, 'success')), 'danger')
  }
  // 不是结束事件：即使带着结果也不着色
  assert.equal(eventTone({ event: 'task_started', outcome: 'reported', conclusion: 'success' }), 'other')
  assert.equal(eventTone({ event: 'registered' }), 'other')
  // 无法连接控制面是红色，恢复是绿色；控制面重复下发的任务是提醒色（不是作业失败）
  assert.equal(eventTone(unreachable), 'danger')
  assert.equal(eventTone(reachable), 'success')
  assert.equal(eventTone(duplicate), 'warning')
})

test('控制面重复下发的任务（duplicate_task）：提醒色，文字写明没有重复执行，任务编号照其他带任务的事件显示；说明文字跟着结果着色', () => {
  assert.equal(eventToneVar(duplicate, 'var(--a)'), 'var(--status-warning-text)')
  assert.equal(eventResult(duplicate), '已忽略')
  assert.equal(eventTail(duplicate), '528aaaf0 已忽略')
  assert.equal(eventTailToneVar(duplicate, 'var(--a)'), 'var(--status-warning-text)')
  // 事件里带着 Runner 的报错原文，右侧的文字不用它，用固定的说明
  assert.ok(!eventTail(duplicate).includes('任务已在运行'))
  // 没有任务编号时只有说明
  assert.equal(eventTail({ event: 'duplicate_task' }), '已忽略')
})

test('颜色变量：成功与失败用状态色，其余事件和取消的任务用调用方给的次要文字颜色', () => {
  assert.equal(eventToneVar(finished('reported', 'success'), 'var(--a)'), 'var(--status-success)')
  assert.equal(eventToneVar(finished('reported', 'failure'), 'var(--a)'), 'var(--status-danger)')
  assert.equal(eventToneVar(finished('failed'), 'var(--a)'), 'var(--status-danger)')
  assert.equal(eventToneVar(finished('reported', 'cancelled'), 'var(--a)'), 'var(--a)')
  assert.equal(eventToneVar(finished('reported', 'cancelled'), 'var(--b)'), 'var(--b)')
  assert.equal(eventToneVar({ event: 'task_started' }, 'var(--a)'), 'var(--a)')
  assert.equal(eventToneVar({ event: 'task_started' }, 'var(--b)'), 'var(--b)')
})

test('结果文字：有作业结论时显示作业结论，没有时显示任务的去向', () => {
  assert.equal(eventResult(finished('reported', 'failure')), 'failure')
  assert.equal(eventResult(finished('reported', 'cancelled')), 'cancelled')
  assert.equal(eventResult(finished('reported', undefined)), 'reported')
  assert.equal(eventResult(finished('failed')), 'failed')
  assert.equal(eventResult({ event: 'registered' }), undefined)
})

test('无法连接控制面与恢复：文字说明失败了几次、中断多久；这两种事件的说明文字跟着结果着色', () => {
  assert.equal(eventResult(unreachable), '无法连接控制面（已失败 6 次）')
  assert.equal(eventResult(reachable), '已恢复（中断 12 分 30 秒）')
  // 没带次数或时长时只写结论
  assert.equal(eventResult({ event: 'control_unreachable' }), '无法连接控制面')
  assert.equal(eventResult({ event: 'control_reachable' }), '已恢复')
  assert.equal(eventTailToneVar(unreachable, 'var(--a)'), 'var(--status-danger)')
  assert.equal(eventTailToneVar(reachable, 'var(--a)'), 'var(--status-success)')
  // 其余事件右侧的文字沿用调用方给的颜色（任务的颜色已经在圆点和事件名上）
  assert.equal(eventTailToneVar(finished('reported', 'failure'), 'var(--a)'), 'var(--a)')
  assert.equal(eventTailToneVar({ event: 'ready' }, 'var(--a)'), 'var(--a)')
})

test('「已停止」带原因（停下来时没有等到正在运行的作业结束）：提醒色，文字写明作业未正常结束、结果可能未上报；正常停止时与原来相同', () => {
  const drained = { event: 'stopped', error: '排空超时' }
  assert.equal(eventTone(drained), 'warning')
  assert.equal(eventToneVar(drained, 'var(--a)'), 'var(--status-warning-text)')
  assert.equal(eventResult(drained), STOPPED_DRAINED_TEXT)
  assert.equal(eventResult(drained), '作业未正常结束，结果可能未上报')
  // 没有任务编号，右侧直接是说明；说明文字跟着结果着色
  assert.equal(eventTail(drained), STOPPED_DRAINED_TEXT)
  assert.equal(eventTailToneVar(drained, 'var(--a)'), 'var(--status-warning-text)')
  // 文字里不用 Runner 内部的叫法
  assert.ok(!eventTail(drained).includes('排空超时'))
  // 认不出来的原因原样显示
  assert.equal(eventResult({ event: 'stopped', error: 'something_new' }), 'something_new')
  // 正常停止：没有原因，不着色，右侧没有文字
  assert.equal(eventTone({ event: 'stopped' }), 'other')
  assert.equal(eventResult({ event: 'stopped' }), undefined)
  assert.equal(eventTail({ event: 'stopped' }), '')
  assert.equal(eventTailToneVar({ event: 'stopped' }, 'var(--a)'), 'var(--a)')
})

test('清理未完成与清干净（内嵌的 Runner 0.0.3 起的两种事件）：提醒色与绿色，文字是原因与持续了多久；任务结束时目录删除失败的写明', () => {
  const pending = { event: 'cleanup_pending', at: '2026-12-17T12:00:00.000Z', task_id: '528aaaf0-1234-5678-9abc-def012345678', path: '/home/u/ohpcd-jobs/528aaaf0', clean_error: 'device or resource busy' }
  const done = { event: 'cleanup_finished', at: '2026-12-17T12:00:45.000Z', duration_ms: 45000 }
  assert.equal(eventTone(pending), 'warning')
  assert.equal(eventToneVar(pending, 'var(--a)'), 'var(--status-warning-text)')
  assert.equal(eventResult(pending), 'device or resource busy')
  assert.equal(eventTail(pending), '528aaaf0 device or resource busy')
  assert.equal(eventTailToneVar(pending, 'var(--a)'), 'var(--status-warning-text)')
  // 启动清扫留下的目录不带任务编号：右侧直接是原因；没有原因时是一句说明
  assert.equal(eventTail({ event: 'cleanup_pending', path: '/home/u/ohpcd-jobs/_helper', clean_error: 'permission denied' }), 'permission denied')
  assert.equal(eventResult({ event: 'cleanup_pending' }), '目录删除失败')
  assert.equal(eventTone(done), 'success')
  assert.equal(eventResult(done), '恢复领取任务（持续 45 秒）')
  assert.equal(eventResult({ event: 'cleanup_finished' }), '恢复领取任务')
  assert.equal(eventTail(done), '恢复领取任务（持续 45 秒）')
  assert.equal(eventTailToneVar(done, 'var(--a)'), 'var(--status-success)')
  assert.equal(cleanupDurationText(125000), '2 分 5 秒')
  // 任务结束时目录删除失败：结果后面写明；清干净了的与不带这一项的（旧版内嵌 Runner）照原来的写法
  assert.equal(eventTail({ event: 'task_finished', task_id: '528aaaf0-1234-5678-9abc-def012345678', outcome: 'reported', conclusion: 'success', cleaned: false, clean_error: 'x' }), '528aaaf0 success 目录删除失败')
  assert.equal(eventTail({ event: 'task_finished', task_id: '528aaaf0-1234-5678-9abc-def012345678', outcome: 'reported', conclusion: 'success', cleaned: true }), '528aaaf0 success')
  assert.equal(eventTail(finished('reported', 'success')), 'success')
  // 事件视图里的名字
  assert.equal(eventTitle(pending, false), '清理未完成，暂停领取任务')
  assert.equal(eventTitle(done, true), '清理完成，恢复领取任务')
})

test('「清理未完成」的说明：写明暂不接任务、Runner 每 30 秒再清一次，有原因时带上原因；没有这件事时是空串', () => {
  assert.equal(cleanupPendingHint({}), '')
  assert.equal(cleanupPendingHint({ cleanupPending: { path: '/p', cleanError: '', at: 'x' } }), '清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复')
  assert.equal(cleanupPendingHint({ cleanupPending: { path: '/p', cleanError: 'device or resource busy', at: 'x' } }), '清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复。原因：device or resource busy')
})

test('一行右侧的文字：有任务编号的事件是任务编号（前 8 位）加结果；无法连接控制面与恢复没有任务编号，直接是说明；其余为空', () => {
  assert.equal(eventTail({ event: 'task_finished', task_id: '528aaaf0-1234-5678-9abc-def012345678', outcome: 'reported', conclusion: 'success' }), '528aaaf0 success')
  assert.equal(eventTail({ event: 'task_finished', task_id: '528aaaf0-1234-5678-9abc-def012345678', outcome: 'reported', conclusion: 'cancelled' }), '528aaaf0 cancelled')
  assert.equal(eventTail({ event: 'task_finished', task_id: '528aaaf0-1234-5678-9abc-def012345678', outcome: 'failed' }), '528aaaf0 failed')
  assert.equal(eventTail({ event: 'task_started', task_id: '528aaaf0-1234-5678-9abc-def012345678' }), '528aaaf0')
  assert.equal(eventTail(duplicate), '528aaaf0 已忽略')
  assert.equal(eventTail(unreachable), '无法连接控制面（已失败 6 次）')
  assert.equal(eventTail(reachable), '已恢复（中断 12 分 30 秒）')
  assert.equal(eventTail({ event: 'ready' }), '')
})

test('时间长度：Runner 给的写法（Go 的时长）变成中文；认不出来的写法原样返回', () => {
  assert.equal(goDurationText('12m30s'), '12 分 30 秒')
  assert.equal(goDurationText('30s'), '30 秒')
  assert.equal(goDurationText('1h2m3s'), '1 小时 2 分 3 秒')
  assert.equal(goDurationText('15m0s'), '15 分')
  assert.equal(goDurationText('1h0m0s'), '1 小时')
  assert.equal(goDurationText('0s'), '0 秒')
  assert.equal(goDurationText('later'), 'later')
})

test('状态：Runner 在运行且无法连接控制面时是「无法连接控制面」（正在登记、等待任务、执行任务中都一样）；Runner 不在运行时不看这一项', () => {
  const base = { available: true, enabled: true, running: true, runningTasks: [], workerId: 'w-1', stopped: false, ticket: { present: false } }
  const down = { since: new Date().toISOString(), attempts: 6 }
  assert.equal(machineOf(base), 'idle')
  assert.equal(machineOf({ ...base, workerId: undefined }), 'registering')
  assert.equal(machineOf({ ...base, runningTasks: ['t-1'] }), 'busy')
  assert.equal(machineOf({ ...base, controlUnreachable: down }), 'unreachable')
  assert.equal(machineOf({ ...base, workerId: undefined, controlUnreachable: down }), 'unreachable')
  assert.equal(machineOf({ ...base, runningTasks: ['t-1'], controlUnreachable: down }), 'unreachable')
  assert.equal(machineOf({ ...base, running: false, controlUnreachable: down }), 'starting')
  assert.equal(MACH_LABEL.unreachable, '无法连接控制面')
  assert.equal(MACH_COLOR.unreachable, 'var(--status-danger)')
})

test('「无法连接控制面」的说明：从几点开始（设备本地时间）、已经持续多久，按传入的当前时刻计算；没有这一项时是空串', () => {
  const since = new Date(2026, 11, 11, 14, 21, 0)
  const hm = since.toLocaleTimeString('zh-CN', { hour12: false })
  const s = { controlUnreachable: { since: since.toISOString(), attempts: 6 } }
  assert.equal(controlDownText(s, since.getTime() + 20 * 1000), `${hm} 起，不到 1 分钟`)
  assert.equal(controlDownText(s, since.getTime() + 15 * 60000), `${hm} 起，已持续 15 分钟`)
  assert.equal(controlDownText(s, since.getTime() + 65 * 60000), `${hm} 起，已持续 1 小时 5 分钟`)
  assert.equal(controlDownText({ controlUnreachable: { since: 'not-a-time', attempts: 6 } }, since.getTime()), '')
  assert.equal(controlDownText({}, since.getTime()), '')
  const hint = controlDownHint({ controlUnreachable: { ...s.controlUnreachable, error: 'claim：控制面不可达' } }, since.getTime() + 15 * 60000)
  assert.ok(hint.startsWith(`无法连接控制面（${hm} 起，已持续 15 分钟）· 暂停领取任务，正在自动重连`), hint)
  assert.ok(hint.endsWith('最近错误：claim：控制面不可达'), hint)
  const plain = controlDownHint(s, since.getTime() + 15 * 60000)
  assert.ok(!plain.includes('报错'), plain)
  assert.equal(controlDownHint({}, since.getTime()), '')
})

/* ---------- GitHub 任务来源 ---------- */
const ghFinished = (outcome, conclusion) => ({ event: 'task_finished', outcome, conclusion, job_name: 'build' })
const ghDownEvent = { event: 'github_unreachable', error: '建会话没有成功：no such host', attempts: 3 }
const ghBackEvent = { event: 'github_reachable', attempts: 5, failed_for: '45s' }

test('GitHub 作业的颜色：结论是 GitHub 的写法——成功绿色、成功但有警告提醒色、取消与跳过中性色、失败与已放弃红色；结果未上报一律红色；无法连接 GitHub 红色、恢复绿色', () => {
  assert.equal(eventTone(ghFinished('reported', 'succeeded')), 'success')
  assert.equal(eventTone(ghFinished('reported', 'succeededWithIssues')), 'warning')
  for (const c of ['canceled', 'skipped']) assert.equal(eventTone(ghFinished('reported', c)), 'neutral', c)
  for (const c of ['failed', 'abandoned', 'something_new']) assert.equal(eventTone(ghFinished('reported', c)), 'danger', c)
  // 事件里没有作业结论：沿用控制面来源的规则，按成功显示（GitHub 的事件总是带着结论）
  assert.equal(eventTone(ghFinished('reported', undefined)), 'success')
  assert.equal(eventTone(ghFinished('unreported', 'succeeded')), 'danger')
  assert.equal(eventTone(ghFinished('unreported', 'failed')), 'danger')
  assert.equal(eventTone(ghDownEvent), 'danger')
  assert.equal(eventTone(ghBackEvent), 'success')
  assert.equal(eventTone({ event: 'task_started', task_id: 'gh-12', job_name: 'build' }), 'other')
  assert.equal(eventTone({ event: 'ready' }), 'other')
  assert.equal(eventTone({ event: 'seal_unavailable', task_id: 'gh-12', step: 'run', reason: 'r' }), 'other')
  // 控制面来源的写法（success / failure / timed_out / cancelled）不受影响
  assert.equal(eventTone(finished('reported', 'success')), 'success')
  assert.equal(eventTone(finished('reported', 'failure')), 'danger')
  assert.equal(eventTone(finished('reported', 'cancelled')), 'neutral')
})

test('GitHub 事件的文字：作业结论写成中文；结果未上报时写明；无法连接 GitHub 与恢复写明次数与时长；作业带作业名', () => {
  assert.equal(eventResult(ghFinished('reported', 'succeeded')), '成功')
  assert.equal(eventResult(ghFinished('reported', 'succeededWithIssues')), '成功（有警告）')
  assert.equal(eventResult(ghFinished('reported', 'failed')), '失败')
  assert.equal(eventResult(ghFinished('reported', 'canceled')), '已取消')
  assert.equal(eventResult(ghFinished('reported', 'abandoned')), '已放弃')
  assert.equal(eventResult(ghFinished('unreported', 'failed')), '结果未上报（作业失败）')
  assert.equal(eventResult({ event: 'task_finished', outcome: 'unreported' }), '结果未上报')
  assert.equal(eventResult(ghDownEvent), '无法连接 GitHub（已失败 3 次）')
  assert.equal(eventResult(ghBackEvent), 'GitHub 已恢复（中断 45 秒）')
  assert.equal(eventResult({ event: 'github_unreachable' }), '无法连接 GitHub')
  // 一行右侧的文字：作业编号后面带作业名
  assert.equal(eventTail({ event: 'task_started', task_id: 'gh-12', job_name: 'build' }), 'gh-12 build')
  assert.equal(eventTail({ ...ghFinished('reported', 'succeeded'), task_id: 'gh-12' }), 'gh-12 build 成功')
  assert.equal(eventTail(ghDownEvent), '无法连接 GitHub（已失败 3 次）')
  assert.equal(eventTailToneVar(ghDownEvent, 'var(--a)'), 'var(--status-danger)')
  assert.equal(eventTailToneVar(ghBackEvent, 'var(--a)'), 'var(--status-success)')
  // 作业结束事件右侧的文字沿用调用方给的颜色（任务的颜色已经在圆点和事件名上）
  assert.equal(eventTailToneVar(ghFinished('reported', 'failed'), 'var(--a)'), 'var(--a)')
  // 控制面来源的结论原样显示，不变
  assert.equal(eventResult(finished('reported', 'failure')), 'failure')
  assert.equal(eventResult(finished('reported', 'cancelled')), 'cancelled')
  // 上一个作业的一句话
  assert.equal(githubJobResult({ outcome: 'reported', conclusion: 'succeeded' }), '成功（结果已交给 GitHub）')
  assert.equal(githubJobResult({ outcome: 'unreported', conclusion: 'succeeded' }), '成功 · 结果未上报')
  assert.equal(githubJobResult({ outcome: 'reported', conclusion: 'new_one' }), 'new_one（结果已交给 GitHub）')
  assert.equal(githubJobResult({}), '无结论')
})

test('仓库的 Actions 页面地址（「查看运行记录」）：仓库地址的规范写法后面加 /actions；不是仓库地址时是空串', () => {
  assert.equal(githubActionsUrl('https://github.com/OpenHarmonyPCDeveloper/ohpcd-action-runner-test'), 'https://github.com/OpenHarmonyPCDeveloper/ohpcd-action-runner-test/actions')
  assert.equal(githubActionsUrl(' https://github.com/a/b/ '), 'https://github.com/a/b/actions')
  assert.equal(githubActionsUrl('https://github.com/a/b.git'), 'https://github.com/a/b/actions')
  assert.equal(githubActionsUrl('https://github.acme.ghe.com/a/b'), 'https://github.acme.ghe.com/a/b/actions')
  for (const bad of ['http://github.com/a/b', 'https://gitlab.com/a/b', 'https://github.com/a', '', undefined, 'x'.repeat(300)]) {
    assert.equal(githubActionsUrl(bad), '', String(bad))
  }
})

test('GitHub 来源的状态：没有登记时是「未登记」（启用也不拉起）；运行中按无法连接 GitHub、正在执行作业、等待作业、启动中；不运行时看是否登记失效', () => {
  const config = { enabled: true, url: '', source: 'github', github: { repo: 'https://github.com/a/b', name: 'polaris-1897' } }
  const base = { available: true, enabled: true, config, running: false, runningTasks: [], stopped: false, ticket: { present: false } }
  const reg = { registered: true, suggestedName: 'polaris-1897', ready: false }
  const down = { since: new Date().toISOString(), attempts: 2, error: 'x' }
  // 没有登记：界面没带这一项时也按没有登记处理
  assert.equal(machineOf({ ...base, github: { ...reg, registered: false } }), 'gh_unregistered')
  assert.equal(machineOf(base), 'gh_unregistered')
  assert.equal(MACH_LABEL.gh_unregistered, '未登记')
  assert.equal(machineOf({ ...base, enabled: false, github: { ...reg, registered: false } }), 'off')
  // 已登记、还没有连上 GitHub：启动中
  assert.equal(machineOf({ ...base, github: reg }), 'starting')
  assert.equal(machineOf({ ...base, running: true, github: reg }), 'starting')
  // 连上 GitHub 之后等待作业
  assert.equal(machineOf({ ...base, running: true, github: { ...reg, ready: true } }), 'gh_idle')
  assert.equal(MACH_LABEL.gh_idle, '等待作业')
  assert.equal(MACH_COLOR.gh_idle, 'var(--status-success)')
  // 正在执行作业：有任务编号，或者事件里带了作业名
  assert.equal(machineOf({ ...base, running: true, runningTasks: ['gh-1'], github: { ...reg, ready: true } }), 'gh_busy')
  assert.equal(machineOf({ ...base, running: true, github: { ...reg, ready: true, jobName: 'build' } }), 'gh_busy')
  assert.equal(MACH_LABEL.gh_busy, '正在执行作业')
  // 无法连接 GitHub 时先说这件事（有没有作业在执行都一样）
  assert.equal(machineOf({ ...base, running: true, github: { ...reg, ready: true, unreachable: down } }), 'gh_unreachable')
  assert.equal(machineOf({ ...base, running: true, runningTasks: ['gh-1'], github: { ...reg, ready: true, jobName: 'build', unreachable: down } }), 'gh_unreachable')
  assert.equal(MACH_LABEL.gh_unreachable, '无法连接 GitHub')
  assert.equal(MACH_COLOR.gh_unreachable, 'var(--status-danger)')
  // 不运行：GitHub 不再接受这份登记时「登记失效」；其余与控制面来源相同
  assert.equal(machineOf({ ...base, github: { ...reg, reRegister: 'GitHub 上不再认这个 runner 的登记' } }), 'gh_reregister')
  assert.equal(MACH_LABEL.gh_reregister, '登记失效')
  assert.equal(machineOf({ ...base, stopped: true, github: reg }), 'stopped')
  assert.equal(machineOf({ ...base, lastExit: { code: 4, at: 'x' }, github: reg }), 'cfgerr')
  assert.equal(machineOf({ ...base, restartAt: 'x', github: reg }), 'backoff')
  // 控制面来源不看 GitHub 的几项（GitHub 那边无法连接也不影响）
  assert.equal(machineOf({ ...base, config: { enabled: true, url: 'https://c', source: 'control' }, running: true, workerId: 'w-1', github: { ...reg, unreachable: down } }), 'idle')
  assert.equal(machineOf({ ...base, config: { enabled: true, url: 'https://c' }, running: true, workerId: 'w-1', github: { ...reg, registered: false } }), 'idle')
})

test('「无法连接 GitHub」的说明：从几点开始、已经持续多久；写明暂停领取作业、作业结果暂无法上报', () => {
  const since = new Date(2026, 11, 14, 9, 5, 0)
  const hm = since.toLocaleTimeString('zh-CN', { hour12: false })
  const s = { github: { unreachable: { since: since.toISOString(), attempts: 4, error: 'no such host' } } }
  assert.equal(githubDownText(s, since.getTime() + 20 * 1000), `${hm} 起，不到 1 分钟`)
  assert.equal(githubDownText(s, since.getTime() + 5 * 60000), `${hm} 起，已持续 5 分钟`)
  assert.equal(githubDownText({}, since.getTime()), '')
  const hint = githubDownHint(s, since.getTime() + 5 * 60000)
  assert.ok(hint.startsWith(`无法连接 GitHub（${hm} 起，已持续 5 分钟）· 暂停领取作业，作业结果暂无法上报，正在自动重连`), hint)
  assert.ok(hint.includes('暂停领取作业'), hint)
  assert.ok(hint.endsWith('最近错误：no such host'), hint)
  assert.equal(githubDownHint({}, since.getTime()), '')
})

test('登记对话框的输入框：令牌只在输入框里待到按下「登记」；提交时立即清空，登记失败时只留下原因、不回填；关闭后是空的', () => {
  const TOKEN = 'GH-REGISTER-TOKEN-7Qx9Zk'
  const typed = ghTokenDraft(EMPTY_GH_TOKEN_DRAFT, { type: 'edit', text: TOKEN })
  assert.deepEqual(typed, { text: TOKEN, busy: false, err: '' })
  const submitted = ghTokenDraft(typed, { type: 'submit' })
  assert.deepEqual(submitted, { text: '', busy: true, err: '' })
  const failed = ghTokenDraft(submitted, { type: 'fail', err: '登记没有成功' })
  assert.deepEqual(failed, { text: '', busy: false, err: '登记没有成功' })
  // 失败后再输入：原因是新的输入，旧的原因清掉
  assert.deepEqual(ghTokenDraft(failed, { type: 'edit', text: 'another' }), { text: 'another', busy: false, err: '' })
  assert.deepEqual(ghTokenDraft(typed, { type: 'reset' }), EMPTY_GH_TOKEN_DRAFT)
  assert.equal(JSON.stringify([submitted, failed, EMPTY_GH_TOKEN_DRAFT]).includes(TOKEN), false)
})

test('设置页表单的初值：从当前配置取值；两种来源的设置都带着；没有配置时是控制面来源与缺省能力', () => {
  const f = runnerFormFromConfig({
    enabled: true, url: 'https://c/runner-api', hostname: 'polaris-1897', taskTypes: ['ci.actions'], capabilities: ['shell'], maxConcurrent: 2,
    source: 'github', github: { repo: 'https://github.com/a/b', name: 'polaris-1897', labels: ['ohpcd', 'arm'] },
  }, ['harmonyos'])
  assert.deepEqual(f, {
    source: 'github', url: 'https://c/runner-api', hostname: 'polaris-1897', types: 'ci.actions', conc: '2', caps: ['shell'], custom: '', allowInsecure: false,
    repo: 'https://github.com/a/b', gname: 'polaris-1897', labels: 'ohpcd, arm',
  })
  const d = runnerFormFromConfig(undefined, ['harmonyos', 'shell'])
  assert.equal(d.source, 'control')
  assert.deepEqual(d.caps, ['harmonyos', 'shell'])
  assert.deepEqual([d.repo, d.gname, d.labels, d.conc], ['', '', '', '1'])
  // 配置里没有任务来源这一项（旧版本的配置）：按控制面来源
  assert.equal(runnerFormFromConfig({ enabled: false, url: 'https://c' }, []).source, 'control')
})

test('表单切到 GitHub 来源：名字还空着时填成建议的名字（按 GitHub 认可的写法整理过）；已经填过的名字不动；切到控制面时各项不动', () => {
  const base = runnerFormFromConfig(undefined, ['harmonyos', 'shell'])
  const gh = switchRunnerSource(base, 'github', 'polaris-1897')
  assert.equal(gh.source, 'github')
  assert.equal(gh.gname, 'polaris-1897')
  // 其余各项原样带着
  assert.deepEqual({ ...gh, source: base.source, gname: base.gname }, base)
  // 工位名里可以有点，runner 名字里不行：填进去之前整理
  assert.equal(switchRunnerSource(base, 'github', 'polaris.1897').gname, 'polaris-1897')
  // 已经填过的名字不被建议的名字覆盖
  assert.equal(switchRunnerSource({ ...base, gname: 'my-runner' }, 'github', 'polaris-1897').gname, 'my-runner')
  assert.equal(switchRunnerSource({ ...base, gname: '  ' }, 'github', 'polaris-1897').gname, 'polaris-1897')
  // 没有建议的名字、或建议的名字整理不出合法写法时留空
  assert.equal(switchRunnerSource(base, 'github').gname, '')
  assert.equal(switchRunnerSource(base, 'github', '…').gname, '')
  const back = switchRunnerSource(gh, 'control', 'polaris-1897')
  assert.equal(back.source, 'control')
  assert.equal(back.gname, 'polaris-1897')
})

test('表单的初值：选 GitHub 来源而配置里还没有名字时填成建议的名字；已有名字、选控制面、没有建议的名字时都不变', () => {
  const cfg = { enabled: false, source: 'github', github: { repo: 'https://github.com/a/b', name: '', labels: ['ohpcd'] } }
  const f = runnerFormFromConfig(cfg, [], 'polaris-1897')
  assert.equal(f.gname, 'polaris-1897')
  assert.equal(f.repo, 'https://github.com/a/b')
  assert.equal(runnerFormFromConfig(cfg, []).gname, '')
  assert.equal(runnerFormFromConfig(cfg, [], '…').gname, '')
  assert.equal(runnerFormFromConfig({ ...cfg, github: { ...cfg.github, name: 'typed' } }, [], 'polaris-1897').gname, 'typed')
  assert.equal(runnerFormFromConfig({ enabled: false, url: 'https://c' }, [], 'polaris-1897').gname, '')
})

test('建议的 Runner 名称整理成 GitHub 认可的写法：不合法的字符换成连字符、连续的并成一个、两头的去掉、最长 64；整理不出以字母或数字开头的名字时是空串', () => {
  assert.equal(githubNameFromSuggestion('polaris.1897'), 'polaris-1897')
  assert.equal(githubNameFromSuggestion('  polaris__1897  '), 'polaris__1897')
  assert.equal(githubNameFromSuggestion('-polaris-'), 'polaris')
  assert.equal(githubNameFromSuggestion('工位 polaris 1897'), 'polaris-1897')
  assert.equal(githubNameFromSuggestion('a'.repeat(70)), 'a'.repeat(64))
  assert.equal(githubNameFromSuggestion('a'.repeat(63) + '-'), 'a'.repeat(63))
  assert.equal(githubNameFromSuggestion('…'), '')
  assert.equal(githubNameFromSuggestion(''), '')
})

test('Runner 无响应与多次无响应：两种来源下，运行中长时间无响应是「无响应」（排在执行任务、无法连接控制面之前），停下之后是「多次无响应」；事件 heartbeat_lost 是红色', () => {
  const hang = { since: '2026-12-19T10:00:00.000Z', seconds: 185, count: 1, restarting: false, final: false }
  const stopped = { count: 3, windowMs: 1800000 }
  const cp = { available: true, enabled: true, running: true, runningTasks: [], workerId: 'w-1', stopped: false, ticket: { present: false }, config: { enabled: true, url: 'https://c' } }
  assert.equal(machineOf(cp), 'idle')
  assert.equal(machineOf({ ...cp, unresponsive: hang }), 'hang')
  assert.equal(machineOf({ ...cp, runningTasks: ['t'], unresponsive: hang }), 'hang')
  assert.equal(machineOf({ ...cp, controlUnreachable: { since: hang.since, attempts: 3 }, unresponsive: hang }), 'hang')
  assert.equal(MACH_LABEL.hang, '无响应')
  assert.equal(MACH_COLOR.hang, 'var(--status-warning-text)')
  assert.equal(machineOf({ ...cp, running: false, hangStopped: stopped }), 'hang_stopped')
  assert.equal(machineOf({ ...cp, running: false, hangStopped: stopped, stopped: true }), 'hang_stopped')
  assert.equal(machineOf({ ...cp, running: false, hangStopped: stopped, lastExit: { code: 0, at: 'x' } }), 'hang_stopped')
  assert.equal(MACH_LABEL.hang_stopped, '多次无响应')
  assert.equal(MACH_COLOR.hang_stopped, 'var(--status-danger)')
  // 没有启用：先说未启用
  assert.equal(machineOf({ ...cp, enabled: false, running: false, hangStopped: stopped }), 'off')
  // GitHub 来源同理
  const gh = { ...cp, workerId: undefined, config: { enabled: true, url: '', source: 'github', github: { repo: 'https://github.com/a/b', name: 'polaris-1897' } }, github: { registered: true, suggestedName: 'x', ready: true } }
  assert.equal(machineOf({ ...gh, unresponsive: hang }), 'hang')
  assert.equal(machineOf({ ...gh, runningTasks: ['gh-1'], unresponsive: hang }), 'hang')
  assert.equal(machineOf({ ...gh, github: { ...gh.github, unreachable: { since: hang.since, attempts: 2, error: 'x' } }, unresponsive: hang }), 'hang')
  assert.equal(machineOf({ ...gh, running: false, github: { ...gh.github, ready: false }, hangStopped: stopped }), 'hang_stopped')
  assert.equal(machineOf({ ...gh, running: false, github: { ...gh.github, ready: false }, stopped: true }), 'stopped')
  // 没有这一项的旧状态：不受影响
  assert.equal(machineOf(cp), 'idle')
})

test('Runner 无响应的文字：提示条写明多久没有心跳、接下来重启还是停下、是不是已经在重启；事件行写明多久没有心跳、第几次；空状态写明几次、多长时间以内', () => {
  assert.equal(hangHint({ seconds: 185, count: 1, restarting: false, final: false }), 'Runner 已 185 秒无响应，即将重启（第 1 次）')
  assert.equal(hangHint({ seconds: 185, count: 2, restarting: false, final: false }), 'Runner 已 185 秒无响应，即将重启（第 2 次）')
  assert.equal(hangHint({ seconds: 185, count: 3, restarting: false, final: true }), 'Runner 已 185 秒无响应，即将停止，不再自动重启')
  assert.equal(hangHint({ seconds: 210, count: 1, restarting: true, final: false }), 'Runner 已 210 秒无响应，正在重启（第 1 次）')
  assert.equal(hangStoppedText({ count: 3, windowMs: 1800000 }), '30 分钟内无响应 3 次，已停止自动重启。')
  assert.equal(hangStoppedText({ count: 2, windowMs: 600000 }), '10 分钟内无响应 2 次，已停止自动重启。')
  // 设置视图保存后的话：手动停下、这次停止已经记下的 Runner 不因为保存而重新运行，保存栏要写明
  assert.equal(savedNoticeText({ githubUnregistered: false, keptStopped: true }), '已保存 · Runner 保持停止')
  assert.equal(savedNoticeText({ githubUnregistered: true, keptStopped: false }), '已保存 · 登记后启动')
  assert.equal(savedNoticeText({ githubUnregistered: false, keptStopped: false }), '已保存 · Runner 已重启')
  // 「启用」关着时保存不会让 Runner 运行：保存之后、有未保存的更改时都不能说成「已按新的设置重启」
  assert.equal(savedNoticeText({ githubUnregistered: false, keptStopped: false, enabled: false }), '已保存 · Runner 未启用')
  assert.equal(savedNoticeText({ githubUnregistered: true, keptStopped: false, enabled: false }), '已保存 · Runner 未启用')
  assert.equal(savedNoticeText({ githubUnregistered: false, keptStopped: false, enabled: true }), '已保存 · Runner 已重启')
  assert.equal(dirtyNoticeText({ enabled: true }), '有未保存的更改 · 保存后重启 Runner')
  assert.equal(dirtyNoticeText({ enabled: false }), '有未保存的更改 · Runner 未启用')
  assert.equal(eventTitle({ event: 'heartbeat_lost' }, false), 'Runner 无响应')
  assert.equal(eventTitle({ event: 'heartbeat_lost' }, true), 'Runner 无响应')
  assert.equal(eventResult({ event: 'heartbeat_lost', silent_ms: 126000, hang_count: 1, restarted: true }), '126 秒无响应，已重启（第 1 次）')
  assert.equal(eventResult({ event: 'heartbeat_lost', silent_ms: 210400, hang_count: 3, restarted: false }), '210 秒无响应，不再自动重启')
  assert.equal(eventTail({ event: 'heartbeat_lost', silent_ms: 126000, hang_count: 1, restarted: true }), '126 秒无响应，已重启（第 1 次）')
  assert.equal(eventTone({ event: 'heartbeat_lost' }), 'danger')
  assert.equal(eventTailToneVar({ event: 'heartbeat_lost' }, 'var(--other)'), 'var(--status-danger)')
  // Runner 报的心跳不进事件列表；万一出现在这里，按不认识的事件处理
  assert.equal(eventTitle({ event: 'heartbeat' }, false), null)
  assert.equal(eventTone({ event: 'heartbeat' }), 'other')
})

test('「最近退出」的文字：按原因写——有退出码写退出码；被应用因无响应结束的写无响应；停止时超时被结束的写停止超时；被别的信号结束的写信号；自检失败写未能启动；没有记录时是一条短横线', () => {
  assert.equal(exitText({ code: 0, at: 'x' }), '退出码 0')
  assert.equal(exitText({ code: 5, at: 'x' }), '退出码 5')
  assert.equal(exitText({ code: null, signal: 'SIGKILL', byApp: 'unresponsive', at: 'x' }), '无响应，已被应用结束')
  // 因无响应重启时 Runner 自己按停止信号退出了（有退出码）：原因仍然是无响应
  assert.equal(exitText({ code: 0, byApp: 'unresponsive', at: 'x' }), '无响应，已被应用结束')
  assert.equal(exitText({ code: null, signal: 'SIGKILL', byApp: 'stopping', at: 'x' }), '停止超时，已被应用结束')
  // 正常停止、Runner 自己退出的：有退出码就写退出码
  assert.equal(exitText({ code: 0, byApp: 'stopping', at: 'x' }), '退出码 0')
  // 崩溃：被别的信号结束，不是应用结束的
  assert.equal(exitText({ code: null, signal: 'SIGSEGV', at: 'x' }), '异常终止（SIGSEGV）')
  // 自检失败时既没有退出码，也没有信号
  assert.equal(exitText({ code: null, at: 'x' }), '未能启动')
  assert.equal(exitText(undefined), '—')
})
