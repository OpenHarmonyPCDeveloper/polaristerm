/**
 * TaskRunner — FlowGraph executor for ECS dispatches (protocol v0.8 §3).
 *
 * steps JSON: { start, nodes: { id: { command, timeout?, check?, extract?,
 *   next?, on_error? { retry, delay, then, max_rounds } } } }
 * - traversal from start via next; next may be a node id or one of the
 *   built-in terminals: success | fail | dependency_missing | result
 *   (missing next = recommended 'result' terminal)
 * - check: AND of exit_code (default ===0), file_exists (workdir-relative),
 *   json_ne ({field: value} — pass when stdout-JSON field != value; the
 *   undefined=="" pass-through trap is spec behavior, replicated verbatim)
 * - extract: '$.a.b' JSONPath-lite | '*' full stdout | else a shell filter
 *   (`echo "$STDOUT" | <expr>`); result injected as $EXTRACT_<NODE_ID>
 * - per-node visit rounds; exceeding max_rounds (default 999) forces fail
 * - commands are pre-rendered by ECS; only {{workdir}} is substituted here
 *   (spec: workdir is worker-decided) — everything runs inside
 *   userData/worker/tasks/<task_id>/ with the dispatch env merged in
 */
import { app } from 'electron'
import { spawn } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { ptyDebugLog } from './pty'

const TAG = 'task'
function L(msg: string): void {
  ptyDebugLog(TAG, msg)
}

export interface FlowNode {
  name?: string
  command: string
  timeout?: number
  check?: { exit_code?: number; file_exists?: string; json_ne?: Record<string, unknown> }
  /** v0.8: string（单值）或 Record<string, string>（命名字段映射，如 {pr_url: '$.pr_url'}） */
  extract?: string | Record<string, string>
  env?: Record<string, string>       /* v0.8: 节点级环境变量 */
  workdir?: string                   /* v0.8: 节点级工作目录（相对 workdir） */
  next?: string
  on_error?: { retry?: number; delay?: number; then?: string; max_rounds?: number }
}

export interface FlowGraph {
  start: string
  nodes: Record<string, FlowNode>
}

export interface DispatchTask {
  task_id: string | number   /* dispatcher 发 int PK，本地统一 String() */
  task_code?: string
  lang?: string
  package_name?: string
  package_version?: string
  source_url?: string
  prompt?: string
  env?: Record<string, string>
  timeout_sec?: number
  /** v0.8: steps 可以是 string（JSON）或 object（已解析的 FlowGraph） */
  steps: string | FlowGraph
  /** v0.7+: 服务器声明的 result.json 输出路径（导出 OHC_RESULT_OUT 环境变量） */
  result_path?: string
  /** v0.8: 清理命令（带危险命令防护） */
  cleanup?: string
  /** v0.5 兼容: 线性步骤列表（自动转为 FlowGraph） */
  checkpoint_steps?: string
}

export interface Checkpoint {
  step: string
  status: 'success' | 'failed' | 'skipped' | 'running'
  message: string
  duration_sec: number
  round?: number
}

export interface TaskResult {
  result_type: 'success' | 'failed' | 'dependency_missing' | null
  checkpoints: Checkpoint[]
  error_code?: string
  error_msg?: string
  /** v0.8: 从 result.json / extract 提取的字段 */
  pr_url?: string
  pr_number?: number
  commit?: string
  branch?: string
  missing_dependencies?: string[]
  error_stage?: string
  duration_sec: number
  workdir: string
}

const TERMINALS = new Set(['success', 'fail', 'dependency_missing', 'result'])
const STDOUT_CAP = 8 * 1024
/** _ohpcd_result 节点需要完整 result.json（协议放宽至 64KB，不能截断） */
const RESULT_NODE_CAP = 64 * 1024
const SHELL = '/system/bin/sh'

interface ExecOutcome {
  code: number
  stdout: string
  stderr: string
  timedOut: boolean
}

const HUE_TRACE_BIN = '/storage/Users/currentUser/.hue-bin/hue-init'

function execNode(command: string, workdir: string, env: Record<string, string>, timeoutSec: number): Promise<ExecOutcome> {
  return new Promise((resolve) => {
    let child
    /* HUE 容器模式（preTask 注入 HUE_IMAGE_ROOT）：hue-init 包 /bin/sh 执行——
     * 路径翻译进镜像、文件效果落任务 workdir（宿主持久） */
    const hueMode = !!(env.HUE_IMAGE_ROOT && env.HUE_JOB_HOME)
    const execFile = hueMode ? HUE_TRACE_BIN : SHELL
    const execArgs = hueMode ? ['/bin/sh', '-c', command] : ['-c', command]
    const execEnv: Record<string, string> = hueMode
      ? { ...env, HOME: '/root', PWD: '/root', STDOUT_CAP_GUARD: '1' }
      : { ...env, STDOUT_CAP_GUARD: '1' }
    delete execEnv.OLDPWD
    try {
      /* detached=true → 独立进程组，超时时可 kill(-pgid) 杀掉整棵子进程树 */
      child = spawn(execFile, execArgs, {
        cwd: workdir, env: execEnv,
        detached: true
      })
    } catch (e) {
      resolve({ code: 127, stdout: '', stderr: String(e), timedOut: false })
      return
    }
    let out = ''
    let err = ''
    let timedOut = false
    let settled = false
    const timer = setTimeout(() => {
      timedOut = true
      try {
        /* 杀整个进程组（SIGTERM → 2s 后 SIGKILL），防孙进程泄漏 */
        if (child.pid) process.kill(-child.pid, 'SIGTERM')
        setTimeout(() => { try { if (child.pid) process.kill(-child.pid, 'SIGKILL') } catch { /* gone */ } }, 2000)
      } catch {
        try { child.kill('SIGKILL') } catch { /* already gone */ }
      }
    }, Math.max(1, timeoutSec) * 1000)
    child.stdout.on('data', (d: Buffer) => {
      if (out.length < STDOUT_CAP) out += d.toString('utf8')
    })
    child.stderr.on('data', (d: Buffer) => {
      if (err.length < STDOUT_CAP) err += d.toString('utf8')
    })
    child.on('error', (e) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ code: 127, stdout: out, stderr: err + String(e), timedOut })
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ code: code == null ? -1 : code, stdout: out, stderr: err, timedOut })
    })
  })
}

function checkNode(node: FlowNode, out: ExecOutcome, workdir: string): { ok: boolean; reason: string } {
  const ck = node.check || {}
  if (out.code !== (ck.exit_code ?? 0)) {
    return { ok: false, reason: `exit_code ${out.code} != ${ck.exit_code ?? 0}` }
  }
  if (ck.file_exists) {
    const p = path.resolve(workdir, ck.file_exists)
    if (!p.startsWith(workdir) || !fs.existsSync(p)) {
      return { ok: false, reason: `file_exists miss ${ck.file_exists}` }
    }
  }
  if (ck.json_ne) {
    let parsed: unknown
    try {
      parsed = JSON.parse(out.stdout)
    } catch {
      return { ok: false, reason: 'json_ne: stdout not JSON' }
    }
    for (const [field, value] of Object.entries(ck.json_ne)) {
      const cur = jsonGet(parsed, field)
      // spec trap (replicated): missing key -> undefined != "" -> passes
      if (cur === value) {
        return { ok: false, reason: `json_ne: ${field} == ${JSON.stringify(value)}` }
      }
    }
  }
  return { ok: true, reason: '' }
}

function jsonGet(obj: unknown, dotPath: string): unknown {
  let cur: unknown = obj
  for (const seg of dotPath.replace(/^\$\./, '').split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[seg]
  }
  return cur
}

async function extractValue(mode: string, out: ExecOutcome, workdir: string, env: Record<string, string>): Promise<string> {
  try {
    if (mode === '*') return out.stdout
    if (mode.startsWith('$.')) {
      const v = jsonGet(JSON.parse(out.stdout), mode)
      return v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    }
    // shell filter: echo "$STDOUT" | <mode>
    const r = await execNode(`printf %s "$STDOUT" | ${mode}`, workdir, { ...env, STDOUT: out.stdout }, 60)
    return r.stdout
  } catch {
    return ''
  }
}

function substTemplate(cmd: string, task: DispatchTask, workdir: string): string {
  return cmd
    .replace(/\{\{workdir\}\}/g, workdir)
    .replace(/\{\{package_name\}\}/g, task.package_name || '')
    .replace(/\{\{package_version\}\}/g, task.package_version || '')
    .replace(/\{\{source_url\}\}/g, task.source_url || '')
    .replace(/\{\{lang\}\}/g, task.lang || '')
    .replace(/\{\{task_type\}\}/g, task.task_code || '')
}

export async function runFlowGraph(task: DispatchTask): Promise<TaskResult> {
  const t0 = Date.now()
  /* dispatcher 发送的 task_id 是数字（int PK），path.join 需要 string */
  const taskIdStr = String(task.task_id)
  const workdir = path.join(app.getPath('userData'), 'worker', 'tasks', taskIdStr)
  fs.mkdirSync(workdir, { recursive: true })
  const budget = Math.min(task.timeout_sec || 3600, 12 * 3600)
  /* +60s 余量用于 result 上报和清理（协议：超预算前完成上报） */
  const deadline = t0 + (budget + 60) * 1000
  const checkpoints: Checkpoint[] = []
  const env: Record<string, string> = { ...baseEnv(), ...(task.env || {}) }

  /* v0.7+: 导出 result_path 环境变量，代理可写 result.json */
  const resultPath = task.result_path || path.join(workdir, 'result.json')
  env.OHC_RESULT_OUT = resultPath
  env.OHC_WORKDIR = workdir
  env.OHC_TASK_ID = taskIdStr
  /* 清除上次任务的 result.json（防止读到旧成功结果） */
  try { fs.rmSync(resultPath, { force: true }) } catch { /* 不存在 */ }

  /* v0.8: steps 可以是 string 或 object */
  let graph: FlowGraph
  try {
    if (typeof task.steps === 'string') {
      graph = JSON.parse(task.steps) as FlowGraph
    } else if (task.steps && typeof task.steps === 'object') {
      graph = task.steps as FlowGraph
    } else {
      graph = { start: '', nodes: {} }
    }
  } catch (e) {
    return {
      result_type: 'failed',
      checkpoints: [],
      error_code: 'STEPS_PARSE',
      error_msg: String(e),
      duration_sec: 0,
      workdir
    }
  }

  const rounds = new Map<string, number>()
  let cursor: string = graph.start
  let resultType: TaskResult['result_type'] = null
  let errorCode: string | undefined
  let errorMsg: string | undefined

  while (cursor && !TERMINALS.has(cursor)) {
    const node = graph.nodes[cursor]
    if (!node) {
      errorCode = 'NODE_MISSING'
      errorMsg = `node "${cursor}" not in steps`
      resultType = 'failed'
      break
    }
    const round = (rounds.get(cursor) || 0) + 1
    rounds.set(cursor, round)
    const maxRounds = node.on_error?.max_rounds ?? 999
    if (round > maxRounds) {
      checkpoints.push({ step: cursor, status: 'failed', message: `round ${round} > max_rounds ${maxRounds}`, duration_sec: 0, round })
      errorCode = 'MAX_ROUNDS'
      errorMsg = `node ${cursor} exceeded max_rounds`
      resultType = 'failed'
      break
    }

    const remaining = Math.ceil((deadline - Date.now()) / 1000)
    if (remaining <= 0) {
      checkpoints.push({ step: cursor, status: 'failed', message: 'budget exhausted', duration_sec: 0, round })
      errorCode = 'TIMEOUT'
      errorMsg = `task budget ${budget}s exhausted`
      resultType = 'failed'
      break
    }

    const cmd = substTemplate(node.command, task, workdir)
    const nodeTimeout = Math.min(node.timeout ?? remaining, remaining)
    const nt0 = Date.now()
    let attempt = 0
    const retries = node.on_error?.retry ?? 0
    let out: ExecOutcome = { code: -1, stdout: '', stderr: '', timedOut: false }
    let chk: { ok: boolean; reason: string } = { ok: false, reason: 'not-run' }
    let failed = true
    while (attempt <= retries) {
      out = await execNode(cmd, workdir, env, nodeTimeout)
      chk = checkNode(node, out, workdir)
      if (chk.ok && !out.timedOut) {
        failed = false
        break
      }
      attempt++
      if (attempt <= retries && node.on_error?.delay) {
        await new Promise((r) => setTimeout(r, node.on_error!.delay! * 1000))
      }
    }
    const dur = Math.round((Date.now() - nt0) / 100) / 10
    const isResultNode = cursor === '_ohpcd_result'
    const cap = isResultNode ? RESULT_NODE_CAP : 2000
    const message = (out.timedOut ? '[TIMEOUT] ' : '') + (out.stdout || out.stderr || chk.reason).slice(0, cap)
    checkpoints.push({ step: cursor, status: failed ? 'failed' : 'success', message, duration_sec: dur, round })

    if (failed) {
      L(`node ${cursor} failed (${chk.reason}${out.timedOut ? ' timeout' : ''}) attempt=${attempt}`)
      if (out.timedOut) {
        errorCode = 'NODE_TIMEOUT'
        errorMsg = `node ${cursor} timed out after ${nodeTimeout}s`
        resultType = 'failed'
        break
      }
      const then = node.on_error?.then
      if (then === undefined) {
        // no explicit error path: default terminal is the recommended 'result'
        cursor = 'result'
        continue
      }
      cursor = then
      continue
    }

    /* v0.8: extract 支持命名字段映射（{pr_url: '$.pr_url', ...}）或单字符串 */
    if (node.extract) {
      if (typeof node.extract === 'object') {
        /* 命名字段映射：每个字段独立提取，同时写入 env 和 result */
        for (const [fieldName, extractSpec] of Object.entries(node.extract)) {
          const val = await extractValue(extractSpec, out, workdir, env)
          const varName = 'EXTRACT_' + fieldName.toUpperCase().replace(/[^A-Z0-9]+/g, '_')
          env[varName] = val
          L(`extract ${cursor}.${fieldName} -> ${varName}=${val.slice(0, 80)}`)
        }
      } else {
        /* 单字符串（v0.5 兼容） */
        const val = await extractValue(node.extract, out, workdir, env)
        const varName = 'EXTRACT_' + cursor.toUpperCase().replace(/[^A-Z0-9]+/g, '_')
        env[varName] = val
        L(`extract ${cursor} -> ${varName}=${val.slice(0, 80)}`)
      }
    }
    cursor = node.next || 'result'
  }

  /* ── v0.8: result.json 后处理（_ohpcd_result 节点 + 完整性门） ── */
  const resultFields: Partial<TaskResult> = {}
  try {
    if (fs.existsSync(resultPath)) {
      const resultJson = fs.readFileSync(resultPath, 'utf8')
      const parsed = JSON.parse(resultJson)
      if (parsed.pr_url) resultFields.pr_url = String(parsed.pr_url)
      if (parsed.pr_number) resultFields.pr_number = Number(parsed.pr_number)
      if (parsed.commit) resultFields.commit = String(parsed.commit)
      if (parsed.branch) resultFields.branch = String(parsed.branch)
      if (Array.isArray(parsed.missing_dependencies)) resultFields.missing_dependencies = parsed.missing_dependencies.map(String)
      if (parsed.result) resultFields.result_type = parsed.result
      if (parsed.status) resultFields.error_stage = String(parsed.status)
      L(`result.json parsed: pr_url=${resultFields.pr_url || '-'} pr_number=${resultFields.pr_number || '-'} result=${parsed.result || '-'}`)
    } else {
      /* result.json 不存在——从 extract 环境变量回退提取 */
      if (env.EXTRACT_PR_URL) resultFields.pr_url = env.EXTRACT_PR_URL
      if (env.EXTRACT_PR_NUMBER) resultFields.pr_number = Number(env.EXTRACT_PR_NUMBER)
      if (env.EXTRACT_COMMIT) resultFields.commit = env.EXTRACT_COMMIT
      if (env.EXTRACT_BRANCH) resultFields.branch = env.EXTRACT_BRANCH
    }
  } catch (e) {
    L(`result.json parse failed: ${String(e).slice(0, 60)}`)
  }

  /* 完整性门：success 但无 pr_url → 降级为 failed（防止 LLM 虚假成功） */
  if (resultType === 'success' && !resultFields.pr_url) {
    L(`integrity gate: success without pr_url → failed (SUCCESS_NO_PR)`)
    resultType = 'failed'
    errorCode = 'SUCCESS_NO_PR'
    errorMsg = 'Task reported success but no pr_url was extracted'
  }

  // map terminal -> result_type (server derives for 'result')
  if (resultType === null) {
    if (cursor === 'success') resultType = 'success'
    else if (cursor === 'fail') resultType = 'failed'
    else if (cursor === 'dependency_missing') resultType = 'dependency_missing'
    else resultType = null // 'result' terminal or empty graph
  }
  /* ResultMessage.duration_sec 服务器端是 int——发送浮点会被 pydantic 拒收（2026-10-12 wl-14413 案） */
  const durationSec = Math.round((Date.now() - t0) / 1000)
  L(`done task=${task.task_id} terminal=${cursor} type=${resultType} nodes=${checkpoints.length} ${durationSec}s`)

  return {
    result_type: resultType,
    checkpoints,
    error_code: errorCode,
    error_msg: errorMsg,
    ...resultFields,
    duration_sec: durationSec,
    workdir
  }
}

function baseEnv(): Record<string, string> {
  const e: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') e[k] = v
  }
  if (!e.PATH) e.PATH = '/system/bin:/system/xbin:/vendor/bin'
  e.HOME = path.join(app.getPath('userData'), 'worker', 'home')
  try {
    fs.mkdirSync(e.HOME, { recursive: true })
  } catch {
    /* best effort */
  }
  return e
}
