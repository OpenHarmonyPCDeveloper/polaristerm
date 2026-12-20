// Runner 作业的实时记录（给界面看的作业输出）的三段测试：node --test tests/unit/runner-job.test.mjs
//  - 主进程读记录文件（src/main/runner-jobfile.ts）：按字节位置接着读、只返回完整的行、列出最近的几份
//  - 页面把记录整理成输出行、步骤清单、最近运行的一行（src/renderer/src/runnerJob.ts）
//  - 工作台拿着记录渲染出什么（src/renderer/src/RunnerWorkspace.tsx，静态标记；记录经 initialJob 给出）
// 记录的格式以 ohpcd-runner 的 README「实时记录」一节为准。
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { register } from 'node:module'
import * as os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

register(new URL('./test-stubs/jsx.mjs', import.meta.url))

const jobfile = await import('../../src/main/runner-jobfile.ts')
const job = await import('../../src/renderer/src/runnerJob.ts')
const { RunnerWorkspace } = await import('../../src/renderer/src/RunnerWorkspace.tsx')

const T0 = '2026-12-17T01:00:00.000Z'
const at = (sec) => new Date(Date.parse(T0) + sec * 1000).toISOString()
const rec = (sec, event, fields = {}) => ({ v: 1, t: `2026-12-17T09:58:${String(sec).padStart(2, '0')}.000+08:00`, event, ...fields })
const TASK = 'task-abcdef12'
const START = { task_id: TASK, source: 'github', task_type: 'ci.actions', repository: 'acme/widgets', workflow: 'CI', job_name: 'build', run_number: 12 }

/* GitHub 来源、正在执行的作业：准备那一步做完了，检出这一步做了一半 */
const RUNNING = [
  rec(1, 'job_started', { ...START, steps: [{ index: 0, name: 'Set up job' }, { index: 1, name: '检出' }, { index: 2, name: '编译' }] }),
  rec(1, 'step_started', { step_index: 0, step: 'Set up job' }),
  rec(2, 'output', { step_index: 0, stream: 'stdout', text: 'Runner name: polaris\nMachine name: dev\n' }),
  rec(3, 'step_finished', { step_index: 0, step: 'Set up job', conclusion: 'success', duration_ms: 812 }),
  rec(3, 'step_started', { step_index: 1, step: '检出' }),
  rec(4, 'output', { step_index: 1, stream: 'stdout', text: 'Checking out' }),
  rec(4, 'output', { step_index: 1, stream: 'stdout', text: ' the repository\n' }),
  rec(5, 'output', { step_index: 1, stream: 'stderr', text: '\u001b[33mwarning:\u001b[0m something\n' }),
]
/* 同一个作业，检出这一步失败 */
const FAILED = [...RUNNING,
  rec(6, 'output', { step_index: 1, stream: 'stdout', text: 'error: path not found\nlast line without newline' }),
  rec(7, 'step_finished', { step_index: 1, step: '检出', conclusion: 'failure', duration_ms: 4000 }),
  rec(7, 'job_finished', { outcome: 'reported', conclusion: 'failure', error: 'exit code 1' }),
]

const out = (records) => job.jobLines(records).filter((l) => l.kind === 'out').map((l) => l.text)

test('记录整理成输出行：同一步同一路的几段接起来，接缝处没有换行的拼成一行；去掉终端的控制序列', () => {
  assert.deepEqual(out(RUNNING), ['Runner name: polaris', 'Machine name: dev', 'Checking out the repository', 'warning: something'])
  // 行里的回车：只留最后一段（进度条的做法）
  const [line] = out([rec(1, 'step_started', { step_index: 1, step: '检出' }), rec(1, 'output', { step_index: 1, stream: 'stdout', text: 'progress 10%\rprogress 90%\n' })])
  assert.equal(line, 'progress 90%')
})

test('步骤分隔行与结论行：一步开始处一行，结束处一行带结论与用时；作业结束时没有以换行结尾的最后几行也要显示', () => {
  const lines = job.jobLines(FAILED)
  const kinds = lines.map((l) => l.kind)
  assert.deepEqual(kinds, ['step', 'out', 'out', 'end', 'step', 'out', 'out', 'out', 'out', 'end'])
  assert.deepEqual(lines[0], { key: '0', kind: 'step', stepIndex: 0, step: 'Set up job', at: rec(1, 'x').t })
  assert.equal(lines[3].conclusion, 'success')
  assert.equal(lines[3].durationMs, 812)
  assert.equal(lines[9].step, '检出')
  assert.equal(lines[9].conclusion, 'failure')
  // 没有以换行结尾的最后一行在作业结束时显示出来
  assert.equal(lines[8].text, 'last line without newline')
})

test('记录整理成输出行：输出到达记录上限有一条说明；不认识的事件与字段都忽略；清单里没有的步骤按事件里的名字显示', () => {
  const lines = job.jobLines([
    { v: 1, t: 't', event: 'something_new', text: 'ignored' },
    rec(1, 'job_started', { ...START, extra: { nested: true } }),
    rec(1, 'output', { step_index: 4, stream: 'stdout', text: 'hello\n', whatever: 1 }),
    rec(2, 'output_truncated', { limit_bytes: 2 * 1024 * 1024 }),
  ])
  assert.deepEqual(lines.map((l) => l.kind), ['step', 'out', 'note'])
  assert.equal(lines[0].step, '步骤 4')
  assert.match(lines[2].text, /输出已达记录上限（2 MiB），之后的内容未记录/)
})

test('作业信息、完整的步骤清单与结论', () => {
  const head = job.jobHead(RUNNING)
  assert.equal(head.workflow, 'CI')
  assert.equal(head.runNumber, 12)
  assert.equal(head.taskType, 'ci.actions')
  assert.deepEqual(head.steps, [{ index: 0, name: 'Set up job' }, { index: 1, name: '检出' }, { index: 2, name: '编译' }])
  assert.equal(job.jobHead([]), undefined)
  // 步骤清单：job_started 给的全部步骤都在，未开始的那一步是 pending
  assert.deepEqual(job.jobSteps(RUNNING).map((s) => [s.index, s.name, s.state, s.durationMs]), [[0, 'Set up job', 'done', 812], [1, '检出', 'running', undefined], [2, '编译', 'pending', undefined]])
  assert.equal(job.jobSteps(FAILED)[2].state, 'pending')
  assert.equal(job.jobSteps(FAILED)[1].state, 'failed')
  // 跳过的步骤
  const skipped = job.jobSteps([rec(1, 'job_started', { ...START, steps: [{ index: 0, name: 'A' }] }), rec(1, 'step_finished', { step_index: 0, step: 'A', conclusion: 'skipped', duration_ms: 0 })])
  assert.equal(skipped[0].state, 'skipped')
  assert.equal(job.jobConclusion(RUNNING), undefined)
  assert.deepEqual(job.jobConclusion(FAILED), { conclusion: 'failure', outcome: 'reported', error: 'exit code 1', isInfra: false, at: rec(7, 'x').t })
  assert.equal(job.conclusionText('timed_out'), '超时')
  assert.equal(job.conclusionText('brand_new'), 'brand_new')
})

test('最近运行列表里的一行：由记录文件的第一条与最后一条整理', () => {
  const row = job.runRowOf(TASK, FAILED[0], FAILED[FAILED.length - 1])
  assert.equal(row.name, 'build')
  assert.equal(row.workflow, 'CI')
  assert.equal(row.runNumber, 12)
  assert.equal(row.result, 'failure')
  assert.equal(row.resultText, '失败')
  assert.equal(row.startedAt, FAILED[0].t)
  assert.equal(row.finishedAt, FAILED[FAILED.length - 1].t)
  const ok = job.runRowOf('t1', { event: 'job_started', job_name: 'test' }, { event: 'job_finished', conclusion: 'success' })
  assert.equal(ok.result, 'success')
  assert.equal(ok.resultText, '成功')
  // 运行环境的问题：结论后面注明
  const infra = job.runRowOf('t1', { event: 'job_started', job_name: 'test' }, { event: 'job_finished', conclusion: 'failure', is_infra: true })
  assert.equal(infra.resultText, '失败（运行环境问题）')
  // 未记录到结束（Runner 中途退出）
  assert.equal(job.runRowOf('t1', RUNNING[0], RUNNING[RUNNING.length - 1]).resultText, '未记录到结束')
  assert.equal(job.runRowOf('t1', RUNNING[0], RUNNING[0]).resultText, undefined)
  // 文件里没有作业信息：名字退到任务编号
  assert.equal(job.runRowOf('t1-abcdef', null, null).name, '任务 t1-abcde')
})

/* ---------- 主进程读记录文件 ---------- */

test('任务编号只能当作文件名：不许路径分隔符与空串', () => {
  for (const bad of ['../x', 'a/b', '', '.hidden', 'x y', 'a:b', null, 7, 'a'.repeat(200)]) assert.equal(jobfile.validTaskId(bad), false, String(bad))
  for (const ok of ['a', 'A1_b-2.c', '27038beb-1003-4a1e-9a0b-0d9c2b6f5e11']) assert.equal(jobfile.validTaskId(ok), true, ok)
})

test('按字节位置接着读：只返回以换行结尾的完整记录，坏行跳过；文件不存在、位置超界时的处理', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ohpcd-jobfile-'))
  try {
    const file = path.join(dir, 't1.ndjson')
    assert.deepEqual(jobfile.readJobFile(file), { records: [], offset: 0, size: 0, exists: false })
    const l1 = JSON.stringify(rec(1, 'job_started', START)) + '\n'
    const l2 = 'not json at all\n'
    const l3 = JSON.stringify(rec(2, 'output', { step_index: 0, stream: 'stdout', text: '你好，世界\n' })) + '\n'
    // 第四条还没有写完（没有换行）
    fs.writeFileSync(file, l1 + l2 + l3 + '{"v":1,"event":"out')
    const r1 = jobfile.readJobFile(file)
    assert.equal(r1.exists, true)
    assert.deepEqual(r1.records.map((x) => x.event), ['job_started', 'output'])
    assert.equal(r1.records[1].text, '你好，世界\n')
    assert.equal(r1.offset, Buffer.byteLength(l1 + l2 + l3))
    assert.equal(r1.size, fs.statSync(file).size)
    // 接着读：还没有新的完整行
    assert.deepEqual(jobfile.readJobFile(file, r1.offset).records, [])
    // 第四条写完了：只读到它
    fs.appendFileSync(file, 'put","text":"done"}\n')
    const r2 = jobfile.readJobFile(file, r1.offset)
    assert.deepEqual(r2.records.map((x) => x.event), ['output'])
    assert.equal(r2.records[0].text, 'done')
    assert.equal(r2.offset, fs.statSync(file).size)
    // 没有换行结尾、位置却停在文件末尾之后：从头读
    const r3 = jobfile.readJobFile(file, r2.offset + 100)
    assert.equal(r3.records.length, 3)
    assert.equal(r3.offset, r2.offset)
    // 位置不是整数：从头读
    assert.equal(jobfile.readJobFile(file, 'x').records.length, 3)
    // 一次读回的上限：超出的部分留给下一次
    const r4 = jobfile.readJobFile(file, 0, Buffer.byteLength(l1) + 10)
    assert.deepEqual(r4.records.map((x) => x.event), ['job_started'])
    assert.equal(r4.offset, Buffer.byteLength(l1))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('列出最近的几份记录：按修改时间从新到旧，每份带第一条与最后一条；别的文件与编号不对的不列', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ohpcd-joblist-'))
  try {
    const put = (name, records, agoSec) => {
      fs.writeFileSync(path.join(dir, name), records.map((r) => JSON.stringify(r)).join('\n') + '\n')
      const t = new Date(Date.now() - agoSec * 1000)
      fs.utimesSync(path.join(dir, name), t, t)
    }
    const big = 'x'.repeat(70000)
    put('old.ndjson', [rec(1, 'job_started', { job_name: 'old' }), rec(9, 'job_finished', { conclusion: 'success', big })], 3600)
    put('new.ndjson', [rec(1, 'job_started', { job_name: 'new', workflow: 'CI' })], 10)
    put('middle.ndjson', [rec(1, 'job_started', { job_name: 'middle' }), rec(2, 'job_finished', { conclusion: 'failure' })], 600)
    put('notes.txt', [rec(1, 'job_started')], 5)
    put('bad id.ndjson', [rec(1, 'job_started')], 5)
    fs.mkdirSync(path.join(dir, 'dir.ndjson'))
    const list = jobfile.listJobFiles(dir)
    assert.deepEqual(list.map((x) => x.id), ['new', 'middle', 'old'])
    assert.equal(list[0].first.job_name, 'new')
    assert.equal(list[0].last.job_name, 'new')
    assert.equal(list[1].last.conclusion, 'failure')
    // 最后一条很长（超出结尾读取的一段）：仍然读得到
    assert.equal(list[2].last.event, 'job_finished')
    assert.equal(list[2].last.big.length, 70000)
    assert.deepEqual(jobfile.listJobFiles(dir, 2).map((x) => x.id), ['new', 'middle'])
    assert.deepEqual(jobfile.listJobFiles(path.join(dir, 'no-such-dir')), [])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

/* ---------- 工作台拿着记录渲染出什么 ---------- */

const github = (over = {}) => ({
  available: true, version: '0.0.2', selfCheck: true, enabled: true, running: true, waitingTicket: false, restarts: 0,
  ticket: { present: false }, events: [], stopped: false, installedToolchains: ['git'], runningTasks: [],
  config: { enabled: true, url: '', source: 'github', github: { repo: 'https://github.com/acme/widgets', name: 'polaris-1897', labels: ['ohpcd'] } },
  github: { registered: true, suggestedName: 'polaris-1a2b', ready: true },
  ...over,
})
const view = (status, records) => renderToStaticMarkup(createElement(RunnerWorkspace, { active: true, settingsRequest: 0, onSummary: () => {}, initialStatus: status, initialJob: records }))
const startedEvent = { event: 'task_started', at: at(0), task_id: TASK, task_type: 'ci.actions', job_name: 'build', steps_total: 3, run_number: 12, run_url: 'https://github.com/acme/widgets/actions/runs/12', event_name: 'push', ref: 'refs/heads/main', sha: '9abc1234567def' }

test('工作台、正在执行的作业带着记录：输出视图显示实时的输出，作业条写工作流与运行编号，右侧是完整的步骤清单', () => {
  const html = view(github({ runningTasks: [TASK], events: [startedEvent] }), RUNNING)
  // 作业条：工作流 · 作业，运行编号；第几步在执行（序号原样显示 Runner 给的序号，与作业日志里的序号一致：准备那一步是 0 号）
  assert.ok(html.includes('<span class="job">CI · build</span><span class="job-run">#12</span>'))
  assert.ok(html.includes('步骤 1/3 · 正在执行 <b>检出</b>'))
  // 输出视图：步骤分隔行、输出、结论行；标准错误输出标出来；没有「接入中」「正在等」的占位话
  assert.ok(html.includes('<div class="ln mark" data-step="0"><span class="m"><span class="g"><span class="name">0 · Set up job</span><span class="dur">09:58:01</span></span></span></div>'))
  assert.ok(html.includes('<span class="dur">成功 · 用时 0.8 秒</span>'))
  assert.ok(html.includes('<div class="ln out" data-stream="stdout"><span class="m">Runner name: polaris</span></div>'))
  assert.ok(html.includes('<div class="ln out err" data-stream="stderr"><span class="m">warning: something</span></div>'))
  assert.ok(html.includes('Checking out the repository'))
  assert.equal(html.includes('接入中'), false)
  assert.equal(html.includes('正在等作业的输出'), false)
  // 工具栏：查找、跟随、复制、清屏、保存；底部的「回到最新」
  for (const label of ['查找（Ctrl+F）', '查找（Ctrl+F）', '跟随', '复制输出', '清屏', '保存到文件']) assert.ok(html.includes(label), label)
  assert.ok(html.includes('class="to-bottom"'))
  assert.ok(html.includes('class="sentinel sentinel-end"'))
  // 右侧栏：工作流、运行编号、触发、提交
  assert.ok(html.includes('<dt>工作流</dt><dd>CI</dd>'))
  assert.ok(html.includes('<dt>运行</dt><dd class="mono">#12</dd>'))
  assert.ok(html.includes('<dt>触发</dt><dd>push</dd>'))
  assert.ok(html.includes('refs/heads/main @ 9abc123'))
  // 步骤清单是完整的：做完的、正在执行的、未开始的（按钮不可点）；清单里的步骤可以点到它的输出
  assert.ok(html.includes('<li class="done"><button type="button" class="step" title="跳转到该步骤的输出"'))
  assert.ok(html.includes('<li class="running"><button type="button" class="step" title="跳转到该步骤的输出"'))
  assert.ok(html.includes('<li class="pending"><button type="button" class="step" disabled="" title="未开始"'))
  assert.ok(html.includes('aria-label="步骤 2 编译（未开始）"'))
  // 事件视图只算状态事件（步骤的开始与结束不算）
  assert.ok(/事件<span class="count">1<\/span>/.test(html))
})

test('工作台、上一次作业失败：提示条上有「定位到失败步骤」，结论行标出失败的那一步', () => {
  const html = view(github({ running: false, events: [startedEvent, { event: 'task_finished', at: at(7), task_id: TASK, outcome: 'reported', conclusion: 'failure', error: 'exit code 1' }] }), FAILED)
  assert.ok(html.includes('定位到失败步骤'))
  assert.ok(html.includes('<div class="ln mark end bad" data-end="1">'))
  assert.ok(html.includes('<span class="dur">失败 · 用时 4.0 秒</span>'))
  assert.ok(html.includes('error: path not found'))
  assert.ok(html.includes('last line without newline'))
  assert.ok(html.includes('<li class="failed"><button type="button" class="step" title="跳转到该步骤的输出"'))
  assert.ok(html.includes('上一次作业 · <b>失败</b> · 步骤「检出」失败'))
})

test('内嵌的 Runner 比 0.0.2 旧：不读记录，输出视图里写明当前版本不提供实时输出', () => {
  const html = view(github({ version: '0.0.1', runningTasks: [TASK], events: [startedEvent] }), RUNNING)
  assert.ok(html.includes('当前 Runner 版本 0.0.1 不提供实时输出'))
  assert.equal(html.includes('aria-label="保存到文件"'), false)
  assert.equal(html.includes('Runner name: polaris'), false)
})
