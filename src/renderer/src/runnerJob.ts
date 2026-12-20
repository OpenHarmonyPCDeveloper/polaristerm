/* Runner 作业的实时记录 → 界面用的东西。记录的格式以 ohpcd-runner 的 README「实时记录」一节为准：
   一行一条 JSON，每条开头是格式版本 v、时间 t、种类 event（job_started、step_started、output、output_truncated、
   step_finished、job_finished）；输出按步骤（step_index）与流（stream）分开记，text 是新到的一段。
   这里只做整理，不发请求：主进程按字节位置读文件（runner-jobfile.ts），页面把读到的记录交给这些函数。
   不认识的种类与字段一律忽略。 */

export type JobRecord = { event: string } & Record<string, unknown>

/** 输出视图里的一行：步骤分隔行、一段输出、一步的结论、一条说明 */
export type OutLine =
  | { key: string; kind: 'step'; stepIndex: number; step: string; at?: string }
  | { key: string; kind: 'out'; stepIndex: number; stream: string; text: string; at?: string }
  | { key: string; kind: 'end'; stepIndex: number; step: string; conclusion?: string; durationMs?: number; at?: string }
  | { key: string; kind: 'note'; text: string }

/** 作业的信息（job_started 那一条） */
export type JobHead = {
  source?: string
  taskType?: string
  repository?: string
  workflow?: string
  jobName?: string
  runNumber?: number
  runAttempt?: number
  runUrl?: string
  ref?: string
  sha?: string
  eventName?: string
  steps: Array<{ index: number; name: string }>
}

export type JobStep = { index: number; name: string; state: 'pending' | 'running' | 'done' | 'failed' | 'skipped'; durationMs?: number; conclusion?: string; startedAt?: string; finishedAt?: string }

/* 终端的控制序列：颜色、移动光标等（CSI 与 OSC 两种），以及 ESC 开头的其他两字节序列 */
const ANSI_CSI = /\x1b\[[0-?]*[ -/]*[@-~]/g
const ANSI_OSC = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?/g
const ANSI_ESC = /\x1b[@-Z\\-_]/g
/* 除了换行与制表符之外的控制字符 */
const CTRL = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g

/** 去掉终端的控制序列与控制字符，保留文字、换行与制表符 */
export function stripAnsi(s: string): string {
  return s.replace(ANSI_OSC, '').replace(ANSI_CSI, '').replace(ANSI_ESC, '').replace(CTRL, '')
}

/* 一行里的回车：终端里回车之后的内容盖在原来的内容上面（进度条的做法），只留最后一段 */
function cleanLine(line: string): string {
  const plain = stripAnsi(line.replace(/\r\n/g, '\n'))
  const cr = plain.lastIndexOf('\r')
  return cr >= 0 ? plain.slice(cr + 1) : plain
}

export const CONCLUSION: Record<string, string> = { success: '成功', failure: '失败', cancelled: '已取消', timed_out: '超时', skipped: '已跳过' }
const STEP_CONCLUSION: Record<string, JobStep['state']> = { success: 'done', failure: 'failed', cancelled: 'failed', timed_out: 'failed', skipped: 'skipped' }

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

function stepName(index: number, names: Map<number, string>): string {
  return names.get(index) || `步骤 ${index}`
}

/**
 * 把记录整理成输出行。同一步、同一路的几段输出依次接起来，接缝处没有换行的拼成一行；
 * 步骤开始处一行分隔（带步骤名），步骤结束处一行结论。
 */
export function jobLines(records: JobRecord[]): OutLine[] {
  const out: OutLine[] = []
  const names = new Map<number, string>()
  /* 还没有以换行结束的一段：按步骤与流各留一份 */
  const pending = new Map<string, { text: string; at?: string }>()
  let seq = 0
  const flush = (stepIndex: number | null, stream: string | null, final: boolean): void => {
    for (const key of [...pending.keys()]) {
      const [si, st] = key.split('|')
      if ((stepIndex !== null && Number(si) !== stepIndex) || (stream !== null && st !== stream)) continue
      const cur = pending.get(key)
      if (!cur) continue
      let text = cur.text
      if (!final) {
        const cut = text.lastIndexOf('\n')
        if (cut < 0) continue
        pending.set(key, { text: text.slice(cut + 1), at: cur.at })
        text = text.slice(0, cut)
      } else {
        pending.delete(key)
      }
      const lines = text.split('\n')
      /* 以换行结尾时最后一段是空的，不算一行 */
      if (final && lines[lines.length - 1] === '') lines.pop()
      for (const raw of lines) out.push({ key: String(seq++), kind: 'out', stepIndex: Number(si), stream: st, text: cleanLine(raw), at: cur.at })
    }
  }
  const started = new Set<number>()
  const beginStep = (index: number, at: string | undefined): void => {
    if (started.has(index)) return
    started.add(index)
    flush(index, null, true)
    out.push({ key: String(seq++), kind: 'step', stepIndex: index, step: stepName(index, names), at })
  }

  for (const rec of records) {
    const at = str(rec.t) || undefined
    if (rec.event === 'job_started') {
      for (const st of Array.isArray(rec.steps) ? rec.steps : []) {
        const i = num((st as JobRecord).index)
        const n = str((st as JobRecord).name)
        if (i !== undefined && n) names.set(i, n)
      }
    } else if (rec.event === 'step_started') {
      const index = num(rec.step_index) ?? 0
      if (str(rec.step)) names.set(index, str(rec.step))
      beginStep(index, at)
    } else if (rec.event === 'output') {
      const index = num(rec.step_index) ?? 0
      const stream = str(rec.stream) || 'stdout'
      const text = str(rec.text)
      if (!text) continue
      beginStep(index, at)
      const key = `${index}|${stream}`
      const cur = pending.get(key)
      pending.set(key, { text: (cur ? cur.text : '') + text, at: cur?.at ?? at })
      flush(index, stream, false)
    } else if (rec.event === 'output_truncated') {
      flush(null, null, true)
      out.push({ key: String(seq++), kind: 'note', text: `输出已达记录上限（${Math.round((num(rec.limit_bytes) ?? 0) / 1024 / 1024)} MiB），之后的内容未记录。完整内容请查看平台上的作业日志` })
    } else if (rec.event === 'step_finished') {
      const index = num(rec.step_index) ?? 0
      if (str(rec.step)) names.set(index, str(rec.step))
      beginStep(index, at)
      flush(index, null, true)
      const conclusion = str(rec.conclusion)
      out.push({ key: String(seq++), kind: 'end', stepIndex: index, step: stepName(index, names), conclusion: conclusion || undefined, durationMs: num(rec.duration_ms), at })
    } else if (rec.event === 'job_finished') {
      /* 作业结束了：没有以换行结尾的最后几行也要显示出来 */
      flush(null, null, true)
    }
  }
  flush(null, null, true)
  return out
}

/** job_started 那一条里的作业信息；没有这一条时返回 undefined */
export function jobHead(records: JobRecord[]): JobHead | undefined {
  const rec = records.find((r) => r.event === 'job_started')
  if (!rec) return undefined
  return {
    source: str(rec.source) || undefined, taskType: str(rec.task_type) || undefined, repository: str(rec.repository) || undefined,
    workflow: str(rec.workflow) || undefined, jobName: str(rec.job_name) || undefined, runNumber: num(rec.run_number), runAttempt: num(rec.run_attempt),
    runUrl: str(rec.run_url) || undefined, ref: str(rec.ref) || undefined, sha: str(rec.sha) || undefined, eventName: str(rec.event_name) || undefined,
    steps: (Array.isArray(rec.steps) ? rec.steps : []).map((st) => ({ index: num((st as JobRecord).index) ?? 0, name: str((st as JobRecord).name) || '' })).filter((st) => st.name),
  }
}

/** 步骤清单：先按 job_started 给的清单列出全部步骤，再按每一步的开始、结束记录更新状态 */
export function jobSteps(records: JobRecord[]): JobStep[] {
  const head = jobHead(records)
  const map = new Map<number, JobStep>()
  for (const st of head?.steps || []) map.set(st.index, { index: st.index, name: st.name, state: 'pending' })
  for (const rec of records) {
    if (rec.event !== 'step_started' && rec.event !== 'step_finished') continue
    const index = num(rec.step_index) ?? 0
    const cur = map.get(index) || { index, name: str(rec.step) || `步骤 ${index}`, state: 'pending' as JobStep['state'] }
    if (str(rec.step)) cur.name = str(rec.step)
    if (rec.event === 'step_started') { cur.state = 'running'; cur.startedAt = str(rec.t) || undefined }
    else {
      cur.state = STEP_CONCLUSION[str(rec.conclusion)] || 'failed'
      cur.finishedAt = str(rec.t) || undefined
      cur.durationMs = num(rec.duration_ms)
      cur.conclusion = str(rec.conclusion) || undefined
    }
    map.set(index, cur)
  }
  return [...map.values()].sort((a, b) => a.index - b.index)
}

/** 记录里的作业结论（job_finished 那一条）；没有结论时 undefined */
export function jobConclusion(records: JobRecord[]): { conclusion?: string; outcome?: string; error?: string; isInfra?: boolean; at?: string } | undefined {
  let fin: JobRecord | undefined
  for (const r of records) if (r.event === 'job_finished') fin = r
  return fin
    ? { conclusion: str(fin.conclusion) || undefined, outcome: str(fin.outcome) || undefined, error: str(fin.error) || undefined, isInfra: fin.is_infra === true, at: str(fin.t) || undefined }
    : undefined
}

/** 作业结论的文字（实时记录里的写法） */
export function conclusionText(c?: string): string {
  return CONCLUSION[c || ''] || c || ''
}

/** 最近运行列表里的一行：由一份记录文件的第一条与最后一条整理出来 */
export type RunRow = {
  key: string
  name: string
  startedAt?: string
  finishedAt?: string
  result?: 'success' | 'failure' | 'cancelled'
  resultText?: string
  error?: string
  workflow?: string
  runNumber?: number
  runUrl?: string
}

/**
 * 一份记录文件的第一条（job_started）与最后一条，整理成最近运行列表里的一行。
 * 最后一条不是 job_finished 时，这次运行没有记录到结束（Runner 中途退出，或者还在执行——由调用方按现状标出来）。
 */
export function runRowOf(id: string, first: JobRecord | null, last: JobRecord | null): RunRow {
  const f: Record<string, unknown> = first || {}
  const row: RunRow = {
    key: id, name: str(f.job_name) || `任务 ${id.slice(0, 8)}`, startedAt: str(f.t) || undefined,
    workflow: str(f.workflow) || undefined, runNumber: num(f.run_number), runUrl: str(f.run_url) || undefined,
  }
  if (last && last.event === 'job_finished') {
    const conclusion = str(last.conclusion)
    row.finishedAt = str(last.t) || undefined
    row.error = str(last.error) || undefined
    row.result = conclusion === 'success' ? 'success' : conclusion === 'cancelled' ? 'cancelled' : 'failure'
    row.resultText = last.is_infra === true ? `${conclusionText(conclusion)}（运行环境问题）` : conclusionText(conclusion)
  } else if (last && last !== first) {
    row.resultText = '未记录到结束'
  }
  return row
}
