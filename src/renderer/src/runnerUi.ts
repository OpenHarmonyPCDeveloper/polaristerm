/* OHPCD Runner 界面共享层：状态机推导、隔离文案、能力建议映射、状态轮询。
   Runner 工作台（占满终端页签的视图）与设置窗口里的 Runner 一项共用，避免两处漂移。 */

import { useCallback, useEffect, useState } from 'react'

/* 主进程原样转来的一条 Runner 事件：前几项是两种来源都有的；后面的几项只有部分事件带
   （任务信息、步骤名与序号——内嵌 Runner 0.0.2 起），界面读到不认识的字段时忽略 */
export type RunnerEventView = {
  event: string; at: string; worker_id?: string; task_id?: string; task_type?: string; outcome?: string; conclusion?: string; error?: string
  attempts?: number; failed_for?: string; job_name?: string
  repository?: string; workflow?: string; run_number?: number; run_url?: string; steps_total?: number
  event_name?: string; ref?: string; sha?: string; run_attempt?: number
  step?: string; step_index?: number; duration_ms?: number
  /* 任务结束时工位上有没有留下这个任务的目录（task_finished，内嵌的 Runner 0.0.3 起）；cleanup_pending 带没能删掉的目录与原因；
     cleanup_set_aside 带没能删掉的目录与它被挪到了哪里 */
  cleaned?: boolean; clean_error?: string; path?: string; moved_to?: string
  /* heartbeat_lost 事件（主进程自己记的，不是 Runner 报的）：有多少毫秒没有心跳、这是连续第几次、这次有没有重启 Runner
     （没有重启 = 连续多次之后不再自动重启） */
  silent_ms?: number; hang_count?: number; restarted?: boolean
}
/** GitHub 任务来源的设置（仓库地址、runner 名字、标签——不含任何凭据） */
export type RunnerGithubConfigView = { repo: string; name: string; labels?: string[] }
/** 任务来源：github = 直接接入一个 GitHub 仓库；没有这一项 = 控制面（缺省） */
export type RunnerSourceView = 'control' | 'github'
export type RunnerConfigView = { enabled: boolean; url: string; hostname?: string; taskTypes?: string[]; capabilities?: string[]; maxConcurrent?: number; logLevel?: string; allowInsecureHttp?: boolean; source?: RunnerSourceView; github?: RunnerGithubConfigView }
/** 两个位置：作业工作目录（鸿蒙电脑上在用户主目录下）与配置、登记记录、凭据、日志所在的应用数据目录。
 *  jobWorkFallback = 本想放到用户主目录下，但那里建不出目录或写不进去，暂用应用数据目录 */
export type RunnerLocationsView = { jobWork: string; jobWorkInHome: boolean; jobWorkFallback: boolean; data: string }
export type RunnerStatusView = {
  available: boolean; reason?: string; version?: string
  selfCheck: boolean | null; selfCheckReason?: string
  enabled: boolean; config?: RunnerConfigView
  locations?: RunnerLocationsView
  running: boolean; waitingTicket: boolean; restarts: number; startedAt?: string
  lastExit?: { code: number | null; signal?: string | null; at: string; byApp?: 'unresponsive' | 'stopping' }
  isolation?: string
  ticket: { present: boolean; at?: string }
  events: RunnerEventView[]
  restartAt?: string
  stopped: boolean
  /** 这一次停止是用户手动做的，并且已经记下：重新打开应用后仍保持停止，点「启动」才再运行 */
  stoppedRemembered?: boolean
  /** 本次运行里 Runner 超过期限没有心跳（内嵌的 Runner 发心跳时才检测得到）：最后一次心跳的时刻、报出来时已经多少秒没有心跳、
      这是连续第几次、是不是已经在重启、这一次之后还自动不自动重启。收到心跳、或这次运行结束后不再有这一项 */
  unresponsive?: { since: string; seconds: number; count: number; restarting: boolean; final: boolean }
  /** 连续多次无响应之后不再自动重启：等人点「启动」。连续到第几次停下的、间隔多久以内的算连续 */
  hangStopped?: { count: number; windowMs: number }
  installedToolchains: string[]
  configError?: string
  insecureHttp?: boolean
  effectiveHostname?: string
  /** Runner 以「要票据」退出时它给出的原因（尚未注册 / 协议版本变了 / 登记参数变了 / 令牌过期且续不上） */
  needTicketReason?: string
  workerId?: string; runningTasks: string[]
  /** 内嵌的二进制起不来时的原因（下一次拉起成功后清除） */
  spawnError?: string
  /** 本机的工位身份登记在哪个控制面（协议 + 主机 + 端口） */
  registeredOrigin?: string
  /** 工位令牌与注册票据放在哪里。keystore = 系统的关键资产存储（经身份通道交给 Runner，盘上没有带令牌的文件）；
      file = 应用数据目录里的文件。主进程还在自检时没有这一项 */
  identityStore?: 'keystore' | 'file'
  /** 退回文件方式的原因 */
  identityStoreNote?: string
  /** 上一次运行时身份通道断开（Runner 以退出码 6 结束），正在重新拉起 */
  channelBroken?: boolean
  /** 本次运行里有作业步骤没能装上系统调用过滤：哪次任务、哪一步、原因 */
  sealUnavailable?: { taskId: string; step: string; reason: string; at: string }
  /** 本次运行里 Runner 连不上控制面（对控制面的调用连续失败满 30 秒后 Runner 报 control_unreachable）：从那时起、
      报出来时已连续失败的次数、最近一次的报错。收到「已恢复」或这次运行结束后不再有这一项 */
  controlUnreachable?: { since: string; attempts: number; error?: string }
  /** 本次运行里工位处于「清理未完成」（内嵌的 Runner 0.0.3 起才会报）：有目录没能删掉，这期间不接新任务，Runner 每隔 30 秒再清一次。
      没清掉的目录、原因、从何时起；任务结束时留下的目录另带任务编号。收到 cleanup_finished 或这次运行结束后不再有这一项 */
  cleanupPending?: { path: string; cleanError: string; taskId?: string; at: string }
  /** 本次运行里有目录没能删掉、被 Runner 挪到一边（cleanup_set_aside，内嵌的 Runner 0.0.3 起）：再清了 3 轮仍删不掉之后，
      Runner 把它改名挪开（名字以 leftover- 起头）。原位置、挪到了哪里、原因、从何时起；任务结束时留下的目录另带任务编号。
      目录还在盘上、占着磁盘，要删得人来删（Runner 只在下一次启动时顺手再删一次）。名单上还有别的目录时工位仍是「清理未完成」
      （cleanupPending 同时在）。这次运行结束后不再有这一项（目录本身还在） */
  cleanupSetAside?: { path: string; movedTo: string; cleanError: string; taskId?: string; at: string }
  /** GitHub 任务来源的情况（主进程总带着这一项；没有这一项时按「没有登记」处理） */
  github?: {
    registered: boolean
    /** runner 名字的缺省值：控制面来源填过的工位名，没有时是 polaris- 加四个字符 */
    suggestedName: string
    /** 已连上 GitHub，开始等作业 */
    ready: boolean
    /** 正在执行的作业在 GitHub 上显示的名字 */
    jobName?: string
    /** 连不上 GitHub（Runner 正在重试；恢复之后不再有） */
    unreachable?: { since: string; attempts: number; error: string }
    /** GitHub 已不再接受这份登记，需要移除登记后重新登记（内容是 Runner 的说明） */
    reRegister?: string
    /** 上一个结束的作业；outcome 为 unreported 时结果没有报上去 */
    lastJob?: { taskId: string; jobName: string; outcome: string; conclusion: string; error: string; at: string }
  }
}

export type RunnerConfigPatch = {
  enabled?: boolean; url?: string; hostname?: string; taskTypes?: string[]; capabilities?: string[]
  maxConcurrent?: number; logLevel?: string; allowInsecureHttp?: boolean
  source?: RunnerSourceView
  /** GitHub 来源的设置：仓库地址、runner 名字、标签 */
  github?: { repo?: string; name?: string; labels?: string[] | string } | null
}
export type RunnerConfigSetResult = { ok: boolean; err?: string; warn?: string; code?: 'control-plane-changed'; from?: string; to?: string }

/**
 * 保存配置。控制面地址变了而本机已有登记时，主进程不会直接保存，先回「需要确认」：
 * 原登记的令牌只对原控制面有效，更换地址意味着清除原登记、重新登记。confirm 负责问用户，
 * 用户确认后再带确认标记提交一次。
 */
export async function saveRunnerConfig(
  patch: RunnerConfigPatch,
  confirm: (c: { from: string; to: string }) => Promise<boolean>,
): Promise<RunnerConfigSetResult> {
  const first = await window.terminal.runnerConfigSet(patch)
  if (first.ok || first.code !== 'control-plane-changed') return first
  const yes = await confirm({ from: first.from || '', to: first.to || '' })
  if (!yes) return { ok: false, err: '已取消：控制面地址没有改，原登记保留' }
  return window.terminal.runnerConfigSet({ ...patch, acknowledgeControlPlaneChange: true })
}

/** 状态机：控制面来源十二态（十态 + 配置错误 + 连不上控制面）+ GitHub 来源五态（未登记、等待作业、正在执行作业、
    连不上 GitHub、需要重新登记）。「已停止」「配置错误」「退避重启中」「启动中」两种来源共用；
    另有两种来源共用的「无响应」（Runner 还在运行但太久没有心跳）与「多次无响应」（连续几次之后不再自动重启） */
export type Mach = 'unavail' | 'off' | 'wait' | 'rejected' | 'registering' | 'idle' | 'busy' | 'backoff' | 'starting' | 'stopped' | 'cfgerr' | 'unreachable'
  | 'gh_unregistered' | 'gh_unreachable' | 'gh_busy' | 'gh_idle' | 'gh_reregister' | 'hang' | 'hang_stopped'

export function machineOf(s: RunnerStatusView): Mach {
  if (!s.available) return 'unavail'
  if (!s.enabled) return 'off'
  if (s.config?.source === 'github') return githubMachineOf(s)
  /* Runner 还在运行却太久没有心跳：先说这件事（有没有任务在执行、连不连得上控制面都一样）：它已经不干活了，应用正在重启它 */
  if (s.running && s.unresponsive) return 'hang'
  /* 连不上控制面时先说这件事（有没有任务在执行都一样）：这台工位在控制面上已经是离线的，领取不到新任务 */
  if (s.running && s.controlUnreachable) return 'unreachable'
  if (s.running) return s.runningTasks.length ? 'busy' : (s.workerId ? 'idle' : 'registering')
  if (s.hangStopped) return 'hang_stopped'
  if (s.stopped) return 'stopped'
  /* runner 以「要票据」退出（码 5）：票据在 = 被拒；不在 = 等票据 */
  if (s.lastExit?.code === 5) return s.ticket.present ? 'rejected' : 'wait'
  /* 配置错误（码 4）：不重试，等用户改配置 */
  if (s.lastExit?.code === 4) return 'cfgerr'
  if (s.restartAt) return 'backoff'
  return 'starting'
}

/**
 * GitHub 来源的状态。没有登记时启用也不拉起 Runner（没有登记就没有身份），所以先看登记；
 * 运行期间连不上 GitHub 时先说这件事（取不到新的作业）；已经连上并开始等作业之后是「等待作业」。
 * 不运行时：GitHub 已不再接受这份登记 → 需要重新登记（登记文件还在本机，要移除后重新登记）。
 */
function githubMachineOf(s: RunnerStatusView): Mach {
  const gh = s.github
  if (!gh?.registered) return 'gh_unregistered'
  if (s.running) {
    if (s.unresponsive) return 'hang'
    if (gh.unreachable) return 'gh_unreachable'
    return s.runningTasks.length || gh.jobName ? 'gh_busy' : gh.ready ? 'gh_idle' : 'starting'
  }
  if (gh.reRegister) return 'gh_reregister'
  if (s.hangStopped) return 'hang_stopped'
  if (s.stopped) return 'stopped'
  if (s.lastExit?.code === 4) return 'cfgerr'
  if (s.restartAt) return 'backoff'
  return 'starting'
}

export const MACH_LABEL: Record<Mach, string> = {
  unavail: '不可用', off: '未启用', wait: '等待票据', rejected: '票据无效',
  registering: '正在登记', idle: '运行中', busy: '执行任务中', backoff: '退避重启中',
  starting: '启动中', stopped: '已停止', cfgerr: '配置错误', unreachable: '无法连接控制面',
  gh_unregistered: '未登记', gh_unreachable: '无法连接 GitHub', gh_busy: '正在执行作业', gh_idle: '等待作业', gh_reregister: '登记失效',
  hang: '无响应', hang_stopped: '多次无响应',
}
export const MACH_COLOR: Record<Mach, string> = {
  unavail: 'var(--text-muted)', off: 'var(--text-tertiary)', stopped: 'var(--text-tertiary)',
  wait: 'var(--status-warning-text)', rejected: 'var(--status-danger)',
  registering: 'var(--status-info)', idle: 'var(--status-success)', busy: 'var(--status-info)',
  backoff: 'var(--status-danger)', starting: 'var(--text-tertiary)', cfgerr: 'var(--status-danger)',
  unreachable: 'var(--status-danger)',
  gh_unregistered: 'var(--status-warning-text)', gh_unreachable: 'var(--status-danger)', gh_busy: 'var(--status-info)',
  gh_idle: 'var(--status-success)', gh_reregister: 'var(--status-danger)',
  hang: 'var(--status-warning-text)', hang_stopped: 'var(--status-danger)',
}

/** 隔离措辞（brief §2.1：如实上报 degraded，不叫强隔离/沙箱） */
export function isolationLabel(iso?: string): string {
  if (iso === 'degraded') return '基础隔离（degraded）'
  if (iso === 'workspace') return '基础隔离（workspace）'
  if (iso === 'strong') return '内核级隔离（strong）'
  return iso || ''
}

/** 提示用的回环判断（与主进程 loopbackLike 同规则；最终放行判定在 Runner） */
export function loopbackLike(u: string): boolean {
  const m = /^https?:\/\/([^/:?#]+)/i.exec(u)
  if (!m) return false
  const h = m[1].toLowerCase()
  return h === 'localhost' || h === '::1' || h.startsWith('127.')
}

/** 明文 http 提示（brief A.3）：地址旁的动态提示与保存警示共用 */
export function httpHint(url: string, allowInsecure: boolean): { plaintext: boolean; blocked: boolean; text: string } {
  if (!url || !/^http:\/\//i.test(url)) return { plaintext: false, blocked: false, text: '' }
  const loop = loopbackLike(url)
  if (loop) return { plaintext: true, blocked: false, text: '明文连接（本机回环）· 控制面地址、注册票据与工位令牌以明文传输' }
  return allowInsecure
    ? { plaintext: true, blocked: false, text: '明文连接 · 控制面地址、注册票据与工位令牌以明文传输' }
    : { plaintext: true, blocked: true, text: '控制面地址为 http 且不在本机，Runner 无法启动。确需使用时，请开启「允许明文连接」。' }
}

/** 已装工具链 → 建议能力（绝不自动勾选，只建议） */
export function suggestedCapabilities(installed: string[]): string[] {
  const out: string[] = []
  if (installed.includes('node')) out.push('frontend-build', 'docs-tooling')
  if (installed.includes('python')) out.push('python')
  return out
}

export function fmtTime(iso?: string): string {
  return iso ? new Date(iso).toLocaleTimeString('zh-CN', { hour12: false }) : ''
}

/** 「最近退出」「上次退出」里 Runner 是怎样结束的，按原因写：被应用因无响应结束的写无响应；停止时过了宽限期还没退出、被应用结束的写停止超时；
    被别的信号结束的（崩溃，这时没有退出码）写信号；其余写退出码。「复制诊断」里那一行是主进程写的原始记录（code=… signal=…），不经过这里 */
export function exitText(e: { code: number | null; signal?: string | null; byApp?: 'unresponsive' | 'stopping' } | undefined): string {
  if (!e) return '—'
  if (e.byApp === 'unresponsive') return '无响应，已被应用结束'
  if (e.code !== null) return `退出码 ${e.code}`
  if (e.byApp === 'stopping') return '停止超时，已被应用结束'
  if (e.signal) return `异常终止（${e.signal}）`
  return '未能启动'
}

/** 从某个时刻到现在过了多少个整分钟；时刻读不出来时是 null */
function elapsedMinutes(iso: string, now: number): number | null {
  const t = new Date(iso).getTime()
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 60000)) : null
}

/** 分钟数写成中文：15 分钟 / 1 小时 5 分钟 */
function minutesText(min: number): string {
  return min < 60 ? `${min} 分钟` : `${Math.floor(min / 60)} 小时${min % 60 ? ` ${min % 60} 分钟` : ''}`
}

/** 「无法连接控制面」是从几点开始（设备本地时间）、已经持续了多久：「14:21 起，已持续 15 分钟」「14:21 起，不到 1 分钟」。
    时长按界面每次刷新时的时刻算；没有这一项、或开始时间读不出来时是空串 */
export function controlDownText(s: { controlUnreachable?: { since: string } }, now: number = Date.now()): string {
  const d = s.controlUnreachable
  if (!d) return ''
  const min = elapsedMinutes(d.since, now)
  if (min === null) return ''
  return `${fmtTime(d.since)} 起，${min < 1 ? '不到 1 分钟' : `已持续 ${minutesText(min)}`}`
}

/** 「无法连接控制面」的完整说明（工作台的提示条）：对此工位意味着什么、Runner 在做什么、最近一次的错误 */
export function controlDownHint(s: { controlUnreachable?: { since: string; error?: string } }, now: number = Date.now()): string {
  const d = s.controlUnreachable
  if (!d) return ''
  const base = `无法连接控制面（${controlDownText(s, now)}）· 暂停领取任务，正在自动重连`
  return d.error ? `${base}。最近错误：${d.error}` : base
}

/** 「清理未完成」的完整说明（工作台的提示条）：对此工位意味着什么、Runner 在做什么、删除失败的原因。
    没有这一项时是空串 */
export function cleanupPendingHint(s: { cleanupPending?: { cleanError: string } }): string {
  const c = s.cleanupPending
  if (!c) return ''
  const base = '清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复'
  return c.cleanError ? `${base}。原因：${c.cleanError}` : base
}

/** 「清理未完成」持续了多久（cleanup_finished 事件的 duration_ms）写成中文：45 秒 / 2 分 5 秒（与工作台里步骤的用时写法不同，
    这里的单位是字） */
export function cleanupDurationText(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000))
  if (sec < 60) return `${sec} 秒`
  return `${Math.floor(sec / 60)} 分${sec % 60 ? ` ${sec % 60} 秒` : ''}`
}

/** 「无法连接 GitHub」是从几点开始（设备本地时间）、已经持续了多久（与 controlDownText 同样的写法） */
export function githubDownText(s: { github?: { unreachable?: { since: string } } }, now: number = Date.now()): string {
  const d = s.github?.unreachable
  if (!d) return ''
  const min = elapsedMinutes(d.since, now)
  if (min === null) return ''
  return `${fmtTime(d.since)} 起，${min < 1 ? '不到 1 分钟' : `已持续 ${minutesText(min)}`}`
}

/** 「无法连接 GitHub」的完整说明（工作台的提示条）：暂停领取作业，作业结果暂无法上报；Runner 正在自动重连 */
export function githubDownHint(s: { github?: { unreachable?: { since: string; error: string } } }, now: number = Date.now()): string {
  const d = s.github?.unreachable
  if (!d) return ''
  const base = `无法连接 GitHub（${githubDownText(s, now)}）· 暂停领取作业，作业结果暂无法上报，正在自动重连`
  return d.error ? `${base}。最近错误：${d.error}` : base
}

/** 「无响应」的说明（工作台顶部的提示条）：Runner 已无响应多久。还在等的那段时间说明接下来会怎样；已经在重启的写明是连续第几次 */
export function hangHint(u: { seconds: number; count: number; restarting: boolean; final: boolean }): string {
  if (u.restarting) return `Runner 已 ${u.seconds} 秒无响应，正在重启（第 ${u.count} 次）`
  return `Runner 已 ${u.seconds} 秒无响应，即将${u.final ? '停止，不再自动重启' : `重启（第 ${u.count} 次）`}`
}

/** 设置视图保存成功之后保存栏里的话。「启用」关着时保存不会让 Runner 运行；用户手动停下、这次停止已经记下的 Runner 不因为保存设置而重新运行，
    这两种都要写明，不能说成「已重启」 */
export function savedNoticeText(p: { githubUnregistered: boolean; keptStopped: boolean; enabled?: boolean }): string {
  if (p.enabled === false) return '已保存 · Runner 未启用'
  if (p.keptStopped) return '已保存 · Runner 保持停止'
  return p.githubUnregistered ? '已保存 · 登记后启动' : '已保存 · Runner 已重启'
}

/** 设置视图里有未保存的更改时保存栏里的话：保存之后 Runner 会怎样。表单里「启用」关着时，保存不会让 Runner 运行 */
export function dirtyNoticeText(p: { enabled: boolean }): string {
  return p.enabled ? '有未保存的更改 · 保存后重启 Runner' : '有未保存的更改 · Runner 未启用'
}

/** 「多次无响应」的说明：多长时间以内、连续几次无响应之后停下的 */
export function hangStoppedText(h: { count: number; windowMs: number }): string {
  return `${Math.round(h.windowMs / 60000)} 分钟内无响应 ${h.count} 次，已停止自动重启。`
}

/** 仓库的 Actions 页面地址（「查看运行记录」打开的页面）；地址没有填或写法不对时是空串。与主进程的规则一致：
    https://github.com/<所有者>/<仓库>，或者 *.ghe.com */
export function githubActionsUrl(repo?: string): string {
  const m = /^https:\/\/(github\.com|[a-z0-9.-]+\.ghe\.com)\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+/i.exec((repo || '').trim().replace(/\/+$/, '').replace(/\.git$/i, ''))
  return m ? m[0] + '/actions' : ''
}

/** GitHub 作业的结论（GitHub 的写法）写成中文；控制面来源的写法（success / failure / timed_out / cancelled）不在这里，
    原样显示 */
export const GITHUB_CONCLUSION: Record<string, string> = {
  succeeded: '成功', succeededWithIssues: '成功（有警告）', failed: '失败', canceled: '已取消', skipped: '已跳过', abandoned: '已放弃',
}

/** 上一个作业（或刚结束的作业）的结果一句话：结论 + 结果有没有上报；结论认不出来时原样显示 */
export function githubJobResult(j: { outcome?: string; conclusion?: string }): string {
  const c = j.conclusion ? (GITHUB_CONCLUSION[j.conclusion] || j.conclusion) : '无结论'
  if (j.outcome === 'unreported') return `${c} · 结果未上报`
  return j.outcome === 'reported' ? `${c}（结果已交给 GitHub）` : c
}

/** 登记对话框里输入框的状态：令牌只在输入框里待到按下「登记」。提交时立即清空（登记失败时也不回填，只显示原因），
    关闭对话框时清空——令牌不回显、不留在界面的状态里 */
export type GhTokenDraft = { text: string; busy: boolean; err: string }
export const EMPTY_GH_TOKEN_DRAFT: GhTokenDraft = { text: '', busy: false, err: '' }
export function ghTokenDraft(st: GhTokenDraft, action:
  | { type: 'edit'; text: string }
  | { type: 'submit' }
  | { type: 'fail'; err: string }
  | { type: 'reset' }): GhTokenDraft {
  if (action.type === 'edit') return { text: action.text, busy: false, err: '' }
  if (action.type === 'submit') return { text: '', busy: true, err: '' }
  if (action.type === 'fail') return { text: '', busy: false, err: action.err }
  return EMPTY_GH_TOKEN_DRAFT
}

/** 设置页表单的初值：从当前配置取；没有配置时用缺省值（能力用 defaultCaps，并发 1，来源控制面）。
    选 GitHub 来源而还没有 Runner 名字时，名字填成建议的名字（suggestedName，主进程按本机信息算出）：
    建议的名字只写成输入框的占位文字时看着像已经填好，只填仓库地址去保存却会被拒绝 */
export function runnerFormFromConfig(c: RunnerConfigView | undefined, defaultCaps: string[], suggestedName = ''): RunnerForm {
  return withSuggestedGithubName({
    source: c?.source === 'github' ? 'github' : 'control',
    url: c?.url || '',
    hostname: c?.hostname || '',
    types: (c?.taskTypes || []).join(', '),
    conc: String(c?.maxConcurrent || 1),
    caps: (c?.capabilities?.length ? c.capabilities : defaultCaps).slice(),
    custom: '',
    allowInsecure: c?.allowInsecureHttp === true,
    repo: c?.github?.repo || '',
    gname: c?.github?.name || '',
    labels: (c?.github?.labels || []).join(', '),
  }, suggestedName)
}

/** 表单切换任务来源。切到 GitHub 来源而名字还空着时，名字填成建议的名字；已经填过的名字不动，切到控制面时各项不动 */
export function switchRunnerSource(f: RunnerForm, source: RunnerSourceView, suggestedName = ''): RunnerForm {
  return withSuggestedGithubName({ ...f, source }, suggestedName)
}

/** 建议的 Runner 名字整理成 GitHub 认可的写法：不合法的字符换成连字符（工位名里可以有点，runner 名字里不行）、
    连续的连字符并成一个、两头的去掉、最长 64；整理不出以字母或数字开头的名字时是空串 */
export function githubNameFromSuggestion(suggestedName: string): string {
  // 主进程总带着字符串；带上别的东西时当作没有建议
  const text = typeof suggestedName === 'string' ? suggestedName : ''
  const name = text.trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
  return /^[A-Za-z0-9]/.test(name) ? name.replace(/-+$/, '') : ''
}

function withSuggestedGithubName(f: RunnerForm, suggestedName: string): RunnerForm {
  const name = githubNameFromSuggestion(suggestedName)
  return f.source === 'github' && !f.gname.trim() && name ? { ...f, gname: name } : f
}

/** 设置页表单（两种来源共用的那一份：控制面的几项在选 GitHub 来源时原样保存，不丢） */
export type RunnerForm = {
  source: RunnerSourceView
  url: string; hostname: string; types: string; conc: string; caps: string[]; custom: string; allowInsecure: boolean
  repo: string; gname: string; labels: string
}

/** 「最近事件」里一条事件旁的颜色分五类：success、danger、warning（提醒）、neutral（取消：中性色）、other（不着的其余事件） */
export type EventTone = 'success' | 'danger' | 'warning' | 'neutral' | 'other'

/**
 * 事件的颜色。设置页与工具栏面板共用这一条规则，两处的颜色不会不一致。
 * - 连不上控制面（control_unreachable）是红色，恢复（control_reachable）是绿色：两种都只在连续失败满 30 秒之后才出现，
 *   偶发的失败不会出现在事件里。
 * - 控制面重复下发了正在运行的任务（duplicate_task）是提醒色：Runner 没有重复执行，原来那个任务照常在跑，不是作业失败。
 * - 任务结束事件（task_finished）：
 *   - 红色 = 任务没能正常交回控制面（报告失败、租约丢失、没能上报、交还控制面），或者交回了但作业没有成功
 *     （作业结论 failure / timed_out，以及认识以外的结论；因为基础设施的原因失败的也是红色）。
 *   - 绿色 = 结果已经交给控制面，作业成功。事件里没有作业结论的（旧版内嵌 Runner 发出的事件）也按成功显示。
 *   - 中性色 = 结果已经交给控制面，作业被取消（cancelled）：不算成功，也不需要警示。
 * - GitHub 来源：连不上 GitHub（github_unreachable）是红色，恢复（github_reachable）是绿色。作业结束事件的结果是 reported
 *   （交给了 GitHub）或 unreported（没报上去）；结论是 GitHub 的写法：succeeded 绿色、succeededWithIssues 提醒色，
 *   canceled / skipped 中性色，failed、abandoned 与认识以外的结论红色；结果没有报上去的一律红色。
 * - 「已停止」（stopped）带了原因（停下来时等到上限仍没有等到正在运行的作业结束，这个作业的结果可能没有报上去）是提醒色；
 *   正常停止不带原因，不着色。
 * - Runner 无响应（heartbeat_lost，主进程记的）是红色：它手里的作业随它一起中断了，结果要等重新执行。
 * - 清理未完成（cleanup_pending，内嵌的 Runner 0.0.3 起）是提醒色：有目录没能删掉，这期间工位不接新任务；
 *   清干净了（cleanup_finished）是绿色。名单上的一个目录再清 3 轮仍删不掉、被挪到一边（cleanup_set_aside）是提醒色：
 *   目录还在盘上，要人自己删。
 * 其余事件都是 other。
 */
export function eventTone(ev: { event: string; outcome?: string; conclusion?: string; error?: string }): EventTone {
  if (ev.event === 'control_unreachable' || ev.event === 'github_unreachable') return 'danger'
  if (ev.event === 'control_reachable' || ev.event === 'github_reachable') return 'success'
  if (ev.event === 'cleanup_pending') return 'warning'
  if (ev.event === 'cleanup_finished') return 'success'
  if (ev.event === 'cleanup_set_aside') return 'warning'
  if (ev.event === 'duplicate_task') return 'warning'
  if (ev.event === 'heartbeat_lost') return 'danger'
  if (ev.event === 'stopped' && ev.error) return 'warning'
  if (ev.event !== 'task_finished') return 'other'
  if (ev.outcome !== 'success' && ev.outcome !== 'reported') return 'danger'
  if (ev.conclusion === 'cancelled' || ev.conclusion === 'canceled' || ev.conclusion === 'skipped') return 'neutral'
  if (ev.conclusion === 'succeededWithIssues') return 'warning'
  return ev.conclusion && ev.conclusion !== 'success' && ev.conclusion !== 'succeeded' ? 'danger' : 'success'
}

/** 同一条规则直接给出颜色变量；不是任务结束的事件和取消的任务用调用方给的 other（两处各自的次要文字颜色） */
export function eventToneVar(ev: { event: string; outcome?: string; conclusion?: string; error?: string }, other: string): string {
  const tone = eventTone(ev)
  return tone === 'success' ? 'var(--status-success)' : tone === 'danger' ? 'var(--status-danger)' : tone === 'warning' ? 'var(--status-warning-text)' : other
}

/** 「已停止」事件带了原因时（Runner 停下来时等到上限仍没有等到正在运行的作业结束，GitHub 来源下这时进程仍以退出码 0 退出）
    右侧的说明。不说 Runner 内部的叫法「排空超时」，直接说对使用的人意味着什么 */
export const STOPPED_DRAINED_TEXT = '作业未正常结束，结果可能未上报'

/** Runner 给出的时间长度（Go 的写法，例如 12m30s、1h2m3s、45s）写成中文；认不出来的写法原样返回 */
export function goDurationText(d: string): string {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(d)
  if (!m || !d) return d
  const [h, min, sec] = [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0)]
  const parts: string[] = []
  if (h) parts.push(`${h} 小时`)
  if (min) parts.push(`${min} 分`)
  if (sec) parts.push(`${sec} 秒`)
  return parts.join(' ') || '0 秒'
}

/**
 * 「最近事件」里事件名后面的结果文字，颜色之外文字也说明结果，不只靠颜色区分。
 * - 有任务的事件：作业结论（success / failure / timed_out / cancelled），没有时是任务的去向（outcome，例如 reported）。
 * - 无法连接控制面 / 已恢复两种事件没有任务，文字是说明：「无法连接控制面（已失败 6 次）」「已恢复（中断 12 分 30 秒）」。
 * - 控制面重复下发的任务（duplicate_task）有任务编号、没有作业结论，文字是「已忽略」。
 * - GitHub 来源：无法连接 GitHub / GitHub 已恢复两种事件的文字是说明；作业的结论按 GitHub 的写法写成中文，
 *   结果没有上报时写明「结果未上报」。
 * - 「已停止」带了原因时（STOPPED_DRAINED_TEXT）文字是说明；其余事件没有结果文字。
 * - 清理未完成（cleanup_pending）的文字是删除失败的原因；清干净了（cleanup_finished）是说明，带上处于这个状态多久。
 *   目录删除失败、被移至别处（cleanup_set_aside）的文字是原因、移到了哪里，以及可以手动删除。
 * - Runner 无响应（heartbeat_lost，主进程记的）的文字是无响应多久、这次有没有重启、是连续第几次。
 */
export function eventResult(ev: { event?: string; outcome?: string; conclusion?: string; error?: string; attempts?: number; failed_for?: string; clean_error?: string; duration_ms?: number; moved_to?: string; silent_ms?: number; hang_count?: number; restarted?: boolean }): string | undefined {
  if (ev.event === 'heartbeat_lost') {
    const silent = Number.isFinite(ev.silent_ms) ? `${Math.round((ev.silent_ms as number) / 1000)} 秒无响应` : '长时间无响应'
    return `${silent}，${ev.restarted ? `已重启（第 ${ev.hang_count} 次）` : '不再自动重启'}`
  }
  if (ev.event === 'control_unreachable') return `无法连接控制面${ev.attempts ? `（已失败 ${ev.attempts} 次）` : ''}`
  if (ev.event === 'control_reachable') return `已恢复${ev.failed_for ? `（中断 ${goDurationText(ev.failed_for)}）` : ''}`
  if (ev.event === 'cleanup_pending') return ev.clean_error || '目录删除失败'
  if (ev.event === 'cleanup_finished') return `恢复领取任务${ev.duration_ms !== undefined ? `（持续 ${cleanupDurationText(ev.duration_ms)}）` : ''}`
  if (ev.event === 'cleanup_set_aside') return `${ev.clean_error ? `重试 3 次仍未删除（${ev.clean_error}）` : '重试 3 次仍未删除'}，目录已移至 ${ev.moved_to || '（Runner 未给出位置）'}，可手动删除`
  if (ev.event === 'duplicate_task') return '已忽略'
  if (ev.event === 'github_unreachable') return `无法连接 GitHub${ev.attempts ? `（已失败 ${ev.attempts} 次）` : ''}`
  if (ev.event === 'github_reachable') return `GitHub 已恢复${ev.failed_for ? `（中断 ${goDurationText(ev.failed_for)}）` : ''}`
  /* 「已停止」带原因：Runner 给的值是「排空超时」，写成人能看懂的说明；认不出来的原因原样显示 */
  if (ev.event === 'stopped' && ev.error) return ev.error === '排空超时' ? STOPPED_DRAINED_TEXT : ev.error
  if (ev.outcome === 'unreported') return `结果未上报${ev.conclusion && GITHUB_CONCLUSION[ev.conclusion] ? `（作业${GITHUB_CONCLUSION[ev.conclusion]}）` : ''}`
  return (ev.conclusion && GITHUB_CONCLUSION[ev.conclusion]) || ev.conclusion || ev.outcome
}

/**
 * 「最近事件」里一行右侧的文字：有任务编号的事件是任务编号（前 8 位）加结果文字（控制面重复下发的任务后面是「已忽略」，
 * 「528aaaf0 已忽略」；GitHub 的作业在编号后面带作业名，「gh-12 build 成功」）；
 * 无法连接 / 已恢复几种事件没有任务编号，直接是说明；其余没有可补充的是空串。
 * 任务结束时目录删除失败的（内嵌的 Runner 0.0.3 起会说明），结果后面写明
 */
export function eventTail(ev: { event?: string; task_id?: string; outcome?: string; conclusion?: string; error?: string; attempts?: number; failed_for?: string; job_name?: string; cleaned?: boolean; clean_error?: string; duration_ms?: number; moved_to?: string; silent_ms?: number; hang_count?: number; restarted?: boolean }): string {
  const result = eventResult(ev)
  const uncleaned = ev.event === 'task_finished' && ev.cleaned === false ? ' 目录删除失败' : ''
  if (ev.task_id) return ev.task_id.slice(0, 8) + (ev.job_name ? ` ${ev.job_name}` : '') + (result ? ' ' + result : '') + uncleaned
  return (result || '') + uncleaned
}

/** 一行右侧文字的颜色：无法连接 / 已恢复 / 控制面重复下发的任务几种事件，清理未完成、清理完成、目录被移至别处三种事件，Runner 无响应，
    以及带了原因的「已停止」，说明文字跟着结果着色（红色 / 绿色 / 提醒色），其余用调用方给的颜色 */
export function eventTailToneVar(ev: { event: string; outcome?: string; conclusion?: string; error?: string }, other: string): string {
  return ev.event === 'control_unreachable' || ev.event === 'control_reachable' || ev.event === 'duplicate_task'
    || ev.event === 'github_unreachable' || ev.event === 'github_reachable' || ev.event === 'cleanup_pending' || ev.event === 'cleanup_finished'
    || ev.event === 'cleanup_set_aside' || ev.event === 'heartbeat_lost'
    || (ev.event === 'stopped' && ev.error) ? eventToneVar(ev, other) : other
}

/** 窗口回到前台的次数：页面重新可见、窗口获得焦点时各加一。
    窗口关着或被挡住的时候，页面里的定时读取会被浏览器推迟，回到前台时显示的还是离开之前的状态；
    定时读取的地方把这个次数放进依赖里，回到前台时就立即再读一次 */
export function useWindowReturned(): number {
  const [returned, setReturned] = useState(0)
  useEffect(() => {
    const back = (): void => setReturned((n) => n + 1)
    const onVisible = (): void => { if (document.visibilityState === 'visible') back() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', back)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', back)
    }
  }, [])
  return returned
}

/** 状态轮询（2s）——两入口共用；窗口回到前台时立即读一次 */
/* initial：第一次渲染时用的一份状态（组件测试把工作台渲染成静态标记时，靠它给出要核对的状态；应用里不传） */
export function useRunnerStatus(intervalMs = 2000, initial: RunnerStatusView | null = null): { status: RunnerStatusView | null; reload: () => Promise<void> } {
  const [status, setStatus] = useState<RunnerStatusView | null>(initial)
  const returned = useWindowReturned()
  const reload = useCallback(async (): Promise<void> => {
    try { setStatus(await window.terminal.runnerStatus()) } catch { setStatus(null) }
  }, [])
  useEffect(() => { void reload() }, [reload, returned])
  useEffect(() => {
    const t = window.setInterval(() => void reload(), intervalMs)
    return () => { window.clearInterval(t) }
  }, [reload, intervalMs])
  return { status, reload }
}

/* ===== Runner 工作台（占满终端页签的视图）用到的推导 ===== */

/** 顶部状态标签，也是页签圆点的颜色：tone 为空串是中性色；live 为 true 表示正在起作用（圆点闪动） */
export type RunnerPill = { tone: '' | 'info' | 'success' | 'danger' | 'warning'; live: boolean; label: string }

export function pillOf(s: RunnerStatusView | null): RunnerPill {
  if (!s) return { tone: '', live: false, label: '状态不可用' }
  const p = (tone: RunnerPill['tone'], live: boolean, label: string): RunnerPill => ({ tone, live, label })
  switch (machineOf(s)) {
    case 'unavail': return p('danger', false, '不可用')
    case 'off': return p('', false, '未启用')
    case 'wait': return p('warning', false, '等待票据')
    case 'rejected': return p('danger', false, '票据无效')
    case 'registering': return p('info', true, '正在登记')
    case 'idle': return p('success', false, '等待任务')
    case 'busy': return p('info', true, '执行任务中')
    case 'backoff': return p('danger', false, '等待重启')
    case 'starting': return p('info', true, '启动中')
    case 'stopped': return p('', false, '已停止')
    case 'hang': return p('warning', false, '无响应')
    case 'hang_stopped': return p('danger', false, '多次无响应')
    case 'cfgerr': return p('danger', false, '配置错误')
    case 'unreachable': return p('danger', true, '无法连接控制面')
    case 'gh_unregistered': return p('warning', false, '未登记')
    case 'gh_unreachable': return p('danger', true, '无法连接 GitHub')
    case 'gh_busy': return p('info', true, '执行作业中')
    case 'gh_idle': return p('success', false, '等待作业')
    case 'gh_reregister': return p('danger', false, '登记失效')
  }
}

/** 两种任务来源都没有可运行的配置：控制面地址是空的，GitHub 仓库也没有填。工作台这时直接停在「设置」视图（第一次配置） */
export function isUnconfigured(s: RunnerStatusView | null): boolean {
  if (!s) return false
  return !(s.config?.url || '').trim() && !(s.config?.github?.repo || '').trim()
}

/** 一个作业（控制面来源叫任务）的结果：三种结论，加一句给人看的说明 */
export type JobResult = 'success' | 'failure' | 'cancelled'
export type JobOutcome = { result: JobResult; text: string }

const JOB_CONCLUSION: Record<string, string> = { success: '成功', failure: '失败', timed_out: '超时', cancelled: '已取消' }
const JOB_OUTCOME: Record<string, string> = {
  failed: '任务未完成', lease_lost: '任务租约失效，已停止执行', unreported: '结果未上报', handed_back: '任务交还控制面',
}

/**
 * 任务结束事件（或 GitHub 来源的上一个作业）归成三种结果，与「最近事件」里的颜色是同一条规则（eventTone）：
 * 结果已经交回去的按作业结论分成功、取消；没能交回去的（报告失败、租约丢失、没能上报）和作业没有成功的不论原因都是失败；
 * GitHub 的作业结果没有上报也算失败（在 GitHub 上看不到结果）。认不出的结论原样显示、不算成功。
 */
export function jobOutcome(j: { outcome?: string; conclusion?: string }): JobOutcome {
  const ok = j.outcome === 'success' || j.outcome === 'reported'
  const c = j.conclusion || ''
  const text = GITHUB_CONCLUSION[c] || JOB_CONCLUSION[c] || c
  /* 取消（两种来源的三种写法）不论结果有没有交回去都是取消 */
  if (c === 'cancelled' || c === 'canceled' || c === 'skipped') return { result: 'cancelled', text: text || '已取消' }
  /* 结果交回去了：看作业的结论。交回去而没有结论按成功算 */
  if (ok) {
    if (!c || c === 'success' || c === 'succeeded' || c === 'succeededWithIssues') return { result: 'success', text: text || '成功' }
    return { result: 'failure', text: text || '失败' }
  }
  if (j.outcome === 'unreported') return { result: 'failure', text: text ? `${text} · 结果未上报` : '结果未上报' }
  const why = j.outcome ? (JOB_OUTCOME[j.outcome] || j.outcome) : ''
  return { result: 'failure', text: why || text || '失败' }
}

/** 工作台里显示的一个作业：正在执行的那个，或最近结束的那个 */
export type JobView = {
  key: string
  running: boolean
  name: string
  startedAt?: string
  finishedAt?: string
  result?: JobResult
  resultText?: string
  error?: string
}

function jobName(taskId: string | undefined, jobName: string | undefined): string {
  return jobName || (taskId ? `任务 ${taskId.slice(0, 8)}` : '任务')
}

/** 正在执行的作业（并发大于 1 时取最先开始的那个） */
export function runningJob(s: RunnerStatusView | null): JobView | null {
  if (!s || !s.running) return null
  const gh = s.config?.source === 'github'
  const id = s.runningTasks[0]
  if (!id && !(gh && s.github?.jobName)) return null
  const started = s.events.find((e) => e.event === 'task_started' && e.task_id === id)
  return { key: id || 'github', running: true, name: gh ? jobName(id, s.github?.jobName) : jobName(id, started?.job_name), startedAt: started?.at }
}

/** 最近结束的作业：GitHub 来源先看主进程记下的上一个作业，其次是最近一条任务结束事件。
    主进程记下的上一个 GitHub 作业只在 GitHub 来源下才算数：切到控制面来源之后它还留着，但不是这个来源的作业 */
export function lastJob(s: RunnerStatusView | null): JobView | null {
  if (!s) return null
  const last = s.config?.source === 'github' ? s.github?.lastJob : undefined
  if (last) {
    const started = s.events.find((e) => e.event === 'task_started' && e.task_id === last.taskId)
    const o = jobOutcome(last)
    return { key: last.taskId, running: false, name: jobName(last.taskId, last.jobName), startedAt: started?.at, finishedAt: last.at, result: o.result, resultText: o.text, error: last.error }
  }
  const fin = [...s.events].reverse().find((e) => e.event === 'task_finished')
  if (!fin) return null
  const started = s.events.find((e) => e.event === 'task_started' && e.task_id === fin.task_id)
  const o = jobOutcome(fin)
  return { key: fin.task_id || '', running: false, name: jobName(fin.task_id, fin.job_name), startedAt: started?.at, finishedAt: fin.at, result: o.result, resultText: o.text, error: fin.error }
}

/** 最近结束的作业，新的在前，最多 limit 个：事件里的任务结束事件，加上主进程记下的上一个作业（事件里没有它时补在最前） */
export function recentJobs(s: RunnerStatusView | null, limit = 8): JobView[] {
  if (!s) return []
  const out: JobView[] = []
  const last = lastJob(s)
  if (last && !last.running) out.push(last)
  for (const e of [...s.events].reverse()) {
    if (out.length >= limit) break
    if (e.event !== 'task_finished' || (last && e.task_id === last.key)) continue
    const started = s.events.find((x) => x.event === 'task_started' && x.task_id === e.task_id)
    const o = jobOutcome(e)
    out.push({ key: e.task_id || e.at, running: false, name: jobName(e.task_id, e.job_name), startedAt: started?.at, finishedAt: e.at, result: o.result, resultText: o.text, error: e.error })
  }
  return out
}

/** 一个作业里的一步。index 是事件里的 step_index，与 Runner 写在作业日志里的步骤序号一致：ci.job 任务的步骤从 1 起；
    GitHub 作业与 ci.actions 任务的 0 号是「准备」那一步（Set up job），真正的步骤从 1 起。显示给人看的序号就是它（stepNo） */
export type JobStepView = {
  index: number
  name: string
  state: 'done' | 'running' | 'failed' | 'skipped' | 'pending'
  conclusion?: string
  durationMs?: number
  startedAt?: string
  finishedAt?: string
  taskType?: string
}

/** 步骤显示出来的序号：原样显示 Runner 给的序号（与作业日志里的序号一致）。ci.actions 任务与 GitHub 作业的 0 号是准备步骤
    （Set up job），所以步骤清单里会有 0 号 */
export function stepNo(st: { index: number }): number {
  return st.index
}

/** 某个任务已经开始或结束的步骤，按序号排好：从最近的事件里的步骤事件归出来（内嵌 Runner 0.0.2 起有这几种事件）。
    事件只留最近几十条，步骤很多的作业前面的步骤可能已经不在里面；还没有开始的步骤这里没有 */
export function stepsOf(s: RunnerStatusView | null, taskId: string): JobStepView[] {
  const map = new Map<number, JobStepView>()
  const taskType = s?.events.find((e) => e.event === 'task_started' && e.task_id === taskId)?.task_type
  for (const e of s?.events || []) {
    if (e.task_id !== taskId || (e.event !== 'step_started' && e.event !== 'step_finished')) continue
    const index = Number.isInteger(e.step_index) ? (e.step_index as number) : map.size
    const cur = map.get(index) || { index, name: e.step || `步骤 ${index}`, state: 'pending' as JobStepView['state'] }
    cur.taskType = e.task_type || taskType
    if (e.event === 'step_started') { cur.state = 'running'; cur.startedAt = e.at }
    else {
      cur.state = e.conclusion === 'success' ? 'done' : e.conclusion === 'skipped' ? 'skipped' : 'failed'
      cur.finishedAt = e.at
      cur.durationMs = e.duration_ms
      cur.conclusion = e.conclusion
    }
    if (e.step) cur.name = e.step
    map.set(index, cur)
  }
  return [...map.values()].sort((a, b) => a.index - b.index)
}

/** 作业失败时用来分辨「同一次失败」的标记：最近一个失败作业的编号加结束时间；没有失败的是空串 */
export function failureKey(s: RunnerStatusView | null): string {
  const job = runningJob(s) ? null : lastJob(s)
  return job && job.result === 'failure' ? `${job.key}|${job.finishedAt || ''}` : ''
}

/** 作业用了多久：m:ss（不到一小时）或 h:mm:ss；结束时间没有时算到现在 */
export function jobElapsed(job: { startedAt?: string; finishedAt?: string }, now: number = Date.now()): string {
  if (!job.startedAt) return ''
  const a = new Date(job.startedAt).getTime()
  const b = job.finishedAt ? new Date(job.finishedAt).getTime() : now
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return ''
  const sec = Math.floor((b - a) / 1000)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

/** 事件在「事件」视图里的名字（控制面来源叫任务，GitHub 来源叫作业）；认不出的事件返回 null，按原样显示 */
export function eventTitle(ev: { event: string }, gh: boolean): string | null {
  const T: Record<string, [string, string]> = {
    starting: ['启动', '启动'], registered: ['登记成功', '登记成功'], ready: ['Runner 就绪', 'Runner 就绪'],
    task_started: ['已领取任务', '已领取作业'], task_finished: ['任务结束', '作业结束'],
    stopped: ['已停止', '已停止'], token_renewed: ['工位令牌已续期', '工位令牌已续期'],
    control_unreachable: ['无法连接控制面', '无法连接控制面'], control_reachable: ['控制面已恢复', '控制面已恢复'],
    github_unreachable: ['无法连接 GitHub', '无法连接 GitHub'], github_reachable: ['GitHub 已恢复', 'GitHub 已恢复'],
    duplicate_task: ['控制面重复下发任务', '控制面重复下发任务'],
    seal_unavailable: ['步骤未在系统调用过滤下运行', '步骤未在系统调用过滤下运行'],
    auth_lost: ['登记失效', '登记失效'], identity_channel_closed: ['身份通道断开', '身份通道断开'],
    cleanup_pending: ['清理未完成，暂停领取任务', '清理未完成，暂停领取任务'], cleanup_finished: ['清理完成，恢复领取任务', '清理完成，恢复领取任务'],
    cleanup_set_aside: ['目录删除失败，已移至别处', '目录删除失败，已移至别处'],
    heartbeat_lost: ['Runner 无响应', 'Runner 无响应'],
  }
  const t = T[ev.event]
  return t ? t[gh ? 1 : 0] : null
}

/** 控制面地址里的主机名（带端口）；地址没有填或写法不对时原样返回 */
export function hostOf(url?: string): string {
  const m = /^https?:\/\/([^/?#]+)/i.exec((url || '').trim())
  return m ? m[1] : (url || '').trim()
}

/** Runner 的版本不小于 need（按数字逐段比较）；版本号读不出来（不是数字开头的三段）时是 false */
export function versionAtLeast(v: string | undefined, need: string): boolean {
  const part = (s: string) => s.replace(/^[vV]/, '').split('.').map((x) => Number.parseInt(x, 10))
  const a = part(v || '')
  const b = part(need)
  if (!a.length || !Number.isFinite(a[0])) return false
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = Number.isFinite(a[i]) ? a[i] : 0
    const y = Number.isFinite(b[i]) ? b[i] : 0
    if (x !== y) return x > y
  }
  return true
}
