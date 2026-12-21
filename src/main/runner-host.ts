/**
 * OHPCD Runner 宿主：把内嵌的原生二进制 ohpcd-runner（hap bin 方案，API ≥ 24）作为常驻子进程拉起来。
 *
 * 二进制：构建期由 tools/embed-runner.js 拷进 HAP 的 libs/arm64-v8a/ohpcd-runner/ohpcd-runner（已自签），
 *         module.json5 的 executableBinaryPaths 逐条登记；装机后在
 *         /data/storage/el1/bundle/libs/arm64/ohpcd-runner/ohpcd-runner（abi 归一化，无 -v8a）。
 *         bundle 目录只读——runner 自己不往那儿写，状态全在下面这个目录。
 *
 * 工位令牌的保管方式（启动时自检之后决定，状态里叫 identityStore）：
 *   keystore  系统的关键资产存储可用、内嵌的 Runner 又支持身份通道：Runner 以 `--identity-fd` 启动，令牌经通道
 *             （3 号描述符上的一条套接字）向主进程要、登记或续期之后经通道交回主进程，存进关键资产存储。
 *             数据目录里不再有带令牌的文件（runner-keystore.ts、runner-channel.ts）。
 *   file      以上任一条件不满足时照旧：Runner 自己把身份写进 state/worker.json，票据走 ticket 文件。
 *
 * 目录（应用沙箱）：<userData>/ohpcd-runner/
 *   config.json              宿主配置（v1 无 UI：文件即配置）
 *   ticket                   一次性注册票据（文件方式；runner 退出码 5 = 要票据；等这个文件变了再拉）
 *                            密钥库方式下票据存在关键资产存储里；这里出现票据文件时迁进去，文件删除
 *   state/                   文件方式下 runner 自己写的身份（worker.json，0600）
 *   state/identity-note.json 宿主写的登记记录（不含密钥）：这份身份是向哪个控制面登记的、工位编号与主机名；
 *                            录入票据时也先在这里记下「这张票据是给哪个控制面的」
 *   logs/runner.log          runner 日志（已过密钥遮蔽）
 *   work/                    每个任务一个一次性目录
 *
 * 身份归属：令牌只能发给登记它的那个控制面。每次拉起 Runner 之前按登记记录核对（规则在 runner-policy.ts）——
 *   身份是向别的控制面登记的，或者没有记录、无法确认登记在哪个控制面：先清除身份与没用过的票据，清不掉就不启动。
 *   登记记录里的地址取 Runner 这一次拉起所带的地址；没有记录的身份不按现在的地址认领（宁可让用户重新登记一次）。
 *
 * 拉起：`ohpcd-runner run --events …`——日志走文件，stdout 只出逐行 JSON 事件；退出后按退出码决定：
 *   0/3/1 → 退避重启（5s 起步、翻倍、封顶 60s，连续 12 次后每次等 10 分钟）；5（要票据）→ 不重启，盯 ticket 文件；配置变了 → 重启。
 *   6（关键资产存储方式下身份通道断开）→ 退避重启，重新拉起时重新建通道；
 *   `seal_unavailable` 事件（有作业步骤没能装上系统调用过滤）→ 留给界面提示。
 *   宿主只给 runner 一套干净的环境变量（PATH + HOME 指向它自己的目录），OHPCD_RUNNER_* 一个都不传。
 *
 * 卡死检测：内嵌的 Runner 每隔一段时间在事件输出里报一条 heartbeat。收到过之后超过期限（runnerHangTimings）没有下一条，
 *   先等一段宽限，还没有心跳就重新拉起；连续到上限就不再自动重启，停下来等人点「启动」。不发心跳的 Runner 不受这项检测。
 * 用户在界面上点「停止」记在 config.json 的 userStopped 里：重新打开应用之后仍保持停止，点「启动」或重新打开启用开关才再运行。
 *
 * 页面能拿到什么：状态与配置只给界面用得上的字段（runner-policy.ts 的 publicConfig）。数据目录与二进制的路径、
 * Runner 的进程号、只能改文件设置的配置项（任务 PATH、外部执行器命令行、二进制覆盖项）、stderr 尾部都留在主进程。
 *
 * 任务来源（配置里的 source）：宿主同一时间只拉起一个 Runner，按来源决定拉起哪个子命令——
 *   control（缺省）  上面的做法：`ohpcd-runner run --events …`，任务来自控制面。
 *   github           `ohpcd-runner github run …`：Runner 直接作为一个 GitHub 仓库的自托管 runner，不经过控制面。
 *                    登记（github register）、移除登记（github forget）由用户在设置页发起，宿主代为运行；
 *                    登记、状态目录、工作目录与运行记录都放在 runner-github/ 下，与控制面来源的目录分开。
 *                    规则、参数的拼装与事件到状态的映射在 runner-github.ts。停止、退避重启、退出等待与控制面来源同一套。
 */
import { app, ipcMain, shell } from 'electron'
import { spawn, execFile, type ChildProcess } from 'child_process'
import * as fs from 'fs'
import { hostname as osHostname } from 'os'
import * as path from 'path'
import { ptyDebugLog, ptyDebugLogWriteDirect } from './pty'
import { dvHome } from './devenv'
import {
  decideIdentityOrigin, fileOnlyConfigKeys, isDevBuild, parseControlPlaneUrl, publicConfig, RUNNER_DIR_NAME,
  type IdentityNote, type RunnerPublicConfig,
} from './runner-policy'
import {
  defaultGithubName, effectiveGithubLabels, emptyGithubRunState, ensureGithubDirs, githubDirs, githubExitAction, githubForgetArgs,
  githubRegisterArgs, githubRunArgs, parseGithubLabels, parseGithubName, parseGithubRepo, reduceGithubEvent, removeGithubTokenFile,
  scrubGithubError, validateGithubToken, writeGithubTokenFile,
  type GithubRunState, type RunnerGithubConfig, type RunnerSource,
} from './runner-github'
import { IdentityChannel, type ChannelSock, type IdentityChannelOps } from './runner-channel'
import { listJobFiles, readJobFile, validTaskId, type JobRead } from './runner-jobfile'
import { settleWorkRoot, type WorkRoot } from './runner-workdir'
import { assetErrorCode, keystoreDelMissingCode, markProcessNonDumpable, openKeystore, type SecretStore } from './runner-keystore'

export interface RunnerConfig {
  enabled: boolean
  url: string
  hostname?: string
  taskTypes?: string[]
  capabilities?: string[]
  maxConcurrent?: number
  /** 任务子进程的 PATH；缺省 = 用户已装的工具链目录（Harmonybrew、$HOME/usr/local/<name>/current/bin）+ 系统目录 */
  path?: string
  /** 任务子进程的 HOME；缺省 = 每个任务一次性目录里的 .home（任务之间互不可见） */
  taskHome?: string
  logLevel?: 'debug' | 'info' | 'warn' | 'error'
  /** 外部执行器：任务类型 → 命令行（宿主应用挂进来的处理程序） */
  executors?: Record<string, string>
  /** 允许非本机回环地址的明文 http 连接（brief A：放行走 --allow-insecure-http 参数；最终判定在 Runner） */
  allowInsecureHttp?: boolean
  /** 调试用：不走 bundle 内嵌的那份，直接指定二进制路径（只有开发版构建认这一项） */
  binary?: string
  /** 任务来源：control = 控制面（缺省）；github = 直接接入一个 GitHub 仓库 */
  source?: RunnerSource
  /** GitHub 来源的设置（仓库地址、runner 名字、标签）。登记令牌与登记结果都不在这里 */
  github?: RunnerGithubConfig
  /** 用户手动停止过 Runner。记在配置里：重新打开应用后仍保持停止，点「启动」或重新打开启用开关才再运行 */
  userStopped?: true
}

export interface RunnerEvent {
  event: string
  at: string
  worker_id?: string
  hostname?: string
  isolation?: string
  task_id?: string
  task_type?: string
  outcome?: string
  /** 作业结论（只有带作业结论的任务才有）。结果交回了控制面的任务不论作业成败 outcome 都是 reported，作业成没成功看这一项。
      控制面来源的写法：success / failure / timed_out / cancelled；GitHub 来源取 GitHub 的写法：succeeded / succeededWithIssues /
      failed / canceled / skipped / abandoned。GitHub 来源下 outcome 只有 reported（结果已交给 GitHub）与 unreported（没有报上去，原因在 error） */
  conclusion?: string
  is_infra?: boolean
  error?: string
  /** GitHub 来源的 task_started / task_finished 事件：作业在 GitHub 上显示的名字 */
  job_name?: string
  /** seal_unavailable 事件：没能装上系统调用过滤的作业步骤与原因 */
  step?: string
  reason?: string
  /** control_unreachable / control_reachable 事件：这一轮对控制面的调用连续失败了多少次 */
  attempts?: number
  /** control_reachable 事件：这一轮持续了多久（Go 的时间长度写法，例如 12m30s） */
  failed_for?: string
  /** task_finished 事件（内嵌的 Runner 0.0.3 起）：工位上有没有留下这个任务的目录；没能删掉时是 false，原因在 clean_error */
  cleaned?: boolean
  /** cleanup_pending 事件：没能删掉的目录，与没能删掉的原因（系统路径与系统报的错，不含凭据） */
  path?: string
  clean_error?: string
  /** cleanup_set_aside 事件：没能删掉的目录被挪到了哪里（系统路径，不含凭据） */
  moved_to?: string
  /** step_finished / cleanup_finished 事件：持续了多少毫秒 */
  duration_ms?: number
  /** heartbeat 事件：Runner 每隔多少毫秒报一条心跳 */
  interval_ms?: number
  /* 以下三项只有主进程自己记的 heartbeat_lost 事件带（Runner 不报这个事件）：有多少毫秒没有心跳、这是连续第几次无响应、
     这次有没有重启 Runner（false = 连续多次之后不再自动重启） */
  silent_ms?: number
  hang_count?: number
  restarted?: boolean
}

/** 主进程内部的完整状态；给页面的是下面的 RunnerStatusView */
export interface RunnerStatus {
  available: boolean
  reason?: string
  binary?: string
  dir: string
  version?: string
  /** null = 启动自检还没出结果；false = 这台设备上跑不起来（看 selfCheckReason / reason） */
  selfCheck: boolean | null
  selfCheckReason?: string
  enabled: boolean
  config?: RunnerConfig
  running: boolean
  pid?: number
  /** waiting_ticket：runner 因缺票据退出，等 ticket 文件变化 */
  waitingTicket: boolean
  restarts: number
  startedAt?: string
  /** 被应用因无响应结束（或被别的信号结束）时没有退出码，记下信号；与应用日志里 exited 那一行一致。
      byApp：这一次结束是应用发起的停止——unresponsive（因无响应而重启）、stopping（用户或应用要停它，过了宽限期还没退出而被结束）；
      没有这一项时是 Runner 自己退出的，或者被别的信号结束的 */
  lastExit?: { code: number | null; signal?: string | null; at: string; byApp?: 'unresponsive' | 'stopping' }
  lastEvent?: RunnerEvent
  workerId?: string
  runningTasks: string[]
  stderrTail: string
  /** 隔离级别（self-check 上报；鸿蒙上只会是 workspace 或 degraded） */
  isolation?: string
  /** 票据文件：只报「在不在」与录入时间，内容永远不外出（R3） */
  ticket: { present: boolean; at?: string }
  /** 最近事件（新的在后；事件行本身不含敏感值） */
  events: RunnerEvent[]
  /** 退避重启等待中：下次拉起时间 */
  restartAt?: string
  /** 启用中但停下来不再自动重启：用户手动停的，或 GitHub 来源的 Runner 自己停下（以 0 退出）。点「启动」或重新打开启用开关之后清除 */
  stopped: boolean
  /** 这一次停止是用户手动做的，并且已经记下：重新打开应用后仍保持停止，点「启动」才再运行 */
  stoppedRemembered?: boolean
  /** 本次运行里 Runner 超过期限没有心跳（内嵌的 Runner 发心跳时才检测得到）：最后一次心跳的时刻、报出来时已经多少秒没有心跳、
      这是连续第几次、是不是已经在重启、这一次之后还自动不自动重启。收到心跳、或这次运行结束后不再有这一项 */
  unresponsive?: { since: string; seconds: number; count: number; restarting: boolean; final: boolean }
  /** 连续多次无响应之后不再自动重启（点「启动」或改配置之后清除）：连续到第几次停下的、间隔多久以内的算连续 */
  hangStopped?: { count: number; windowMs: number }
  /** 已装工具链名（usr/local/<name> + harmonybrew；纯 fs 扫描，60s 缓存）——供能力建议 */
  installedToolchains: string[]
  /** 退出码 4（配置错误，如非回环地址的明文 http 被拒）：Runner 的报错原文，重试不会变好 */
  configError?: string
  /** 当前是明文连接（http 地址 + 已放行）——诊断与界面提示用 */
  insecureHttp?: boolean
  /** Runner 实际登记用的主机名（registered 事件上报；未登记时回落配置值） */
  effectiveHostname?: string
  /** Runner 以「要票据」退出后它自己给出的原因（尚未注册 / 协议版本变了 / 登记参数变了 / 令牌过期且续不上……） */
  needTicketReason?: string
  /** 最近一次拉起失败的原因（内嵌的二进制起不来）；下一次拉起成功后清除 */
  spawnError?: string
  /** 本机的工位身份是向哪个控制面登记的（协议 + 主机 + 端口）；没有记录时为空 */
  registeredOrigin?: string
  /** 工位令牌与注册票据的保管方式。keystore = 系统的关键资产存储，经身份通道交给 Runner，盘上没有带令牌的文件；
      file = 应用数据目录里的文件（关键资产存储或身份通道用不了时） */
  identityStore: 'keystore' | 'file'
  /** 退回文件方式的原因 */
  identityStoreNote?: string
  /** 上一次运行时身份通道断开（Runner 以退出码 6 结束）；重新拉起、Runner 上岗之后清除 */
  channelBroken?: boolean
  /** 本次运行里有作业步骤没能装上系统调用过滤：哪次任务、哪一步、原因（用户点启动或重启时清除） */
  sealUnavailable?: { taskId: string; step: string; reason: string; at: string }
  /** 本次运行里 Runner 对控制面的调用连续失败满 30 秒（Runner 报 control_unreachable）：从那时起、报出来时已连续失败的次数、
      最近一次的报错。Runner 报 control_reachable（恢复）、或这次运行结束（退出、重新拉起）后不再有这一项 */
  controlUnreachable?: { since: string; attempts: number; error?: string }
  /** 本次运行里工位处于「清理未完成」（内嵌的 Runner 0.0.3 起）：任务结束时或启动清扫时有目录没能删掉，Runner 报 cleanup_pending。
      这期间工位不接新任务，Runner 每隔 30 秒再清一次。没清掉的目录、原因、从何时起；任务结束时留下的目录另带任务编号
      （启动清扫留下的不带）。Runner 报 cleanup_finished（全部清掉）、或这次运行结束后不再有这一项 */
  cleanupPending?: { path: string; cleanError: string; taskId?: string; at: string }
  /** 本次运行里有目录没能删掉、被 Runner 挪到一边（内嵌的 Runner 0.0.3 起）：再清了 3 轮仍删不掉之后，Runner 把它改名挪开
      （名字以 leftover- 起头）。原位置、挪到了哪里、原因、从何时起；任务结束时留下的目录另带任务编号。目录还在盘上、占着磁盘，
      Runner 只在下一次启动时顺手再删一次，要删得人来删。这次运行结束后不再有这一项（目录本身还在） */
  cleanupSetAside?: { path: string; movedTo: string; cleanError: string; taskId?: string; at: string }
  /** GitHub 任务来源的情况（两种来源下都带上：设置页切换来源时要显示有没有登记）。登记结果只看文件在不在，不读内容 */
  github: RunnerGithubStatus
}

/** GitHub 任务来源的情况（给页面；不带任何路径与凭据） */
export interface RunnerGithubStatus {
  /** 本机保存着一份 GitHub 登记（runner-github/state/github.json） */
  registered: boolean
  /** 没有填 Runner 名字时给设置页的缺省值 */
  suggestedName: string
  /** 这次运行里已经连上 GitHub、开始等作业（收到 ready） */
  ready: boolean
  /** 正在执行的作业在 GitHub 上显示的名字 */
  jobName?: string
  /** 这次运行里连不上 GitHub（Runner 报 github_unreachable，每出一次错更新一次）：从何时起、连续失败了多少次、最近一次的报错。
      Runner 报 github_reachable（恢复）或这次运行结束后不再有 */
  unreachable?: { since: string; attempts: number; error: string }
  /** GitHub 不再接受这份登记（Runner 以退出码 3 结束，并写明要先移除登记）：需要移除登记后重新登记；这里是 Runner 的说明 */
  reRegister?: string
  /** 这次运行里上一个结束的作业 */
  lastJob?: { taskId: string; jobName: string; outcome: string; conclusion: string; error: string; at: string }
}

/** 登记与移除登记的结果：不带令牌与路径 */
export type RunnerGithubOpResult =
  /** name：登记成的 runner 名字；removed：移除登记时被移除的 runner 名字（本来就没有登记时没有这一项） */
  | { ok: true; name?: string; removed?: string } | { ok: false; err: string }

/** 给页面的状态：不带数据目录与二进制的路径、进程号、stderr 尾部；配置只有页面用得上的字段 */
export type RunnerStatusView = Omit<RunnerStatus, 'dir' | 'binary' | 'pid' | 'stderrTail' | 'config'> & { config?: RunnerPublicConfig }
/** 给页面的两个位置（工作台与设置视图里分别写明）：作业工作目录，与配置、登记记录、凭据、日志所在的应用数据目录 */
export type RunnerLocations = {
  jobWork: string
  /** 作业工作目录在用户主目录下 */
  jobWorkInHome: boolean
  /** 本想放到用户主目录下，但那里建不出目录或写不进去，沿用了应用数据目录 */
  jobWorkFallback: boolean
  data: string
}
export type RunnerPanelStatus = RunnerStatusView & { locations: RunnerLocations }

export type RunnerConfigSetResult =
  | { ok: true; warn?: string }
  /** code = control-plane-changed：控制面地址变了而本机已有登记，要用户确认后带 acknowledgeControlPlaneChange 再提交 */
  | { ok: false; err: string; code?: 'control-plane-changed'; from?: string; to?: string }

/** 提示用的回环判断（127.* / ::1 / localhost）：仅供界面提示与诊断文案；真正的放行判定在 Runner 一侧 */
function loopbackLike(u: string): boolean {
  const m = /^https?:\/\/([^/:?#]+)/i.exec(u)
  if (!m) return false
  const h = m[1].toLowerCase()
  return h === 'localhost' || h === '::1' || h.startsWith('127.')
}

/** 地址的「协议 + 主机 + 端口」；写法不合法的地址各自算一个（合法性由保存与拉起时的校验负责） */
function originOf(u: string): string {
  const r = parseControlPlaneUrl(u)
  return r.ok ? r.origin : 'invalid:' + u
}

/** 先写同目录的临时文件再改名：读的一方（Runner）不会读到写了一半的配置或票据；
    目标位置要是被换成了符号链接，改名换掉的是链接本身，不会跟着链接写到别处。
    临时文件用独占方式创建（wx）：同名位置预先放好的符号链接或残留文件不会被跟着写 */
function writeFileAtomic(file: string, data: string, mode: number): void {
  const tmp = file + '.tmp'
  const write = (): void => {
    const fd = fs.openSync(tmp, 'wx', mode)
    try { fs.writeFileSync(fd, data) } finally { fs.closeSync(fd) }
  }
  try {
    write()
  } catch (e) {
    /* 上一次写到一半留下的临时文件：清掉重来。别的原因照常报错 */
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    fs.rmSync(tmp, { force: true })
    write()
  }
  fs.renameSync(tmp, file)
}

/** 安装后的候选路径：abi 归一化名在前，原始 abi 名兜底 */
const BUNDLE_RUNNER_DIRS = [
  '/data/storage/el1/bundle/libs/arm64/ohpcd-runner',
  '/data/storage/el1/bundle/libs/arm64-v8a/ohpcd-runner',
]
const SYSTEM_PATH = '/usr/local/bin:/bin:/usr/bin:/system/bin:/vendor/bin'
const EXIT_NEED_TICKET = 5
/** 配置错误（含非本机回环地址的明文 http 被拒）：不重试，直接把报错给用户 */
const EXIT_CONFIG_ERROR = 4
/** 身份通道断开（--identity-fd 模式）：重新拉起时重新建通道 */
const EXIT_CHANNEL_CLOSED = 6
const STOP_GRACE_MS = 25000
/** 退出等待的上限：强杀之后 'exit' 事件迟迟不来，也不能让应用退不出去 */
const QUIT_WAIT_MS = STOP_GRACE_MS + 5000
/** 稳定运行这么久之后再退出，下一次的退避从头算 */
const STABLE_RUN_MS = 60000
/** 连续失败到这个次数以后，每次都等 RESTART_SLOW_MS 再试 */
const RESTART_SLOW_AFTER = 12
const RESTART_SLOW_MS = 600000
/** 卡死检测用的时间（毫秒）。内嵌的 Runner 每隔一段时间报一条 heartbeat 事件；收到过之后超过期限没有下一条就算无响应。
    测试会把它们改小 */
export const runnerHangTimings = {
  /** 超过这么久没有心跳算无响应（Runner 报的心跳间隔更长时按它间隔的三倍算） */
  silentMs: 180000,
  /** 判定无响应之后再等这么久：电脑睡眠、唤醒之后会有一段没有心跳，这段时间里心跳回来了就不重启 */
  graceMs: 30000,
  /** 每隔这么久检查一次 */
  checkMs: 5000,
  /** 连续第这么多次无响应时不再自动重启 */
  maxCount: 3,
  /** 一次无响应重启之后心跳正常持续这么久，连续的次数从头算 */
  stableMs: 1800000,
  /** 无响应重启时等 Runner 退出的时间：卡住的 Runner 不会自己退出，不等正常停止用的那 25 秒 */
  stopMs: 5000,
}
/** stdout 一行事件的上限：事件都很短，积了这么多还没有换行就不是事件流 */
const MAX_EVENT_LINE = 256 * 1024
const IDENTITY_FILE = path.join('state', 'worker.json')
const IDENTITY_NOTE_FILE = path.join('state', 'identity-note.json')
/** 文件方式下 runner 留底的上一个身份文件（里面是上一份令牌） */
const IDENTITY_PREV_FILE = path.join('state', 'worker.json.prev')
/** 票据的长度上限（与录入时一致） */
const MAX_TICKET = 65536

/** 给 runner 的环境从零来：它只需要 PATH；OHPCD_RUNNER_* 一个都不从宿主继承 */
function runnerEnv(dir: string): NodeJS.ProcessEnv {
  return { PATH: SYSTEM_PATH, HOME: dir, LANG: 'C.UTF-8' }
}

/** 一份工位身份：至少要有工位编号与令牌（其余字段原样保存、原样交回，这里不逐项核对） */
function isIdentityObject(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const id = v as Record<string, unknown>
  return typeof id.worker_id === 'string' && id.worker_id.length > 0 && typeof id.worker_token === 'string' && id.worker_token.length > 0
}

function removeFile(file: string): void {
  try { fs.rmSync(file, { force: true }) } catch { /* 删不掉：由调用方核对 */ }
}
const NOTE_WRITE_FAILED = '登记记录写不进去（state 目录不可写或空间已满）：分不清身份和票据属于哪个控制面时 Runner 不会启动。请检查存储空间后重启应用'

function isOhos(): boolean {
  const p = process.platform as string
  return p === 'openharmony' || p === 'ohos'
}

function fsExists(p: string): boolean {
  try { fs.statSync(p); return true } catch { return false }
}

/** 文件在不在、读不读得了。系统拒绝访问（权限）要与「不存在」分开说：只看 stat 抛不抛错，会把读不了报成不在 */
function fileState(p: string): 'ok' | 'missing' | 'denied' {
  try { fs.statSync(p); return 'ok' } catch (e) {
    return (e as NodeJS.ErrnoException)?.code === 'EACCES' ? 'denied' : 'missing'
  }
}

function readJson<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T } catch { return null }
}

/** 配置里的 GitHub 设置：只认字段与类型，合不合法由保存时的校验负责（手工改坏了配置文件时按「没有填」处理） */
function loadGithubConfig(v: unknown): RunnerGithubConfig | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const g = v as Record<string, unknown>
  const repo = typeof g.repo === 'string' ? g.repo : ''
  const name = typeof g.name === 'string' ? g.name : ''
  if (!repo && !name) return undefined
  const out: RunnerGithubConfig = { repo, name }
  if (Array.isArray(g.labels) && g.labels.length) out.labels = g.labels.filter((x): x is string => typeof x === 'string')
  return out
}

class RunnerHost {
  private dir = ''
  /** 作业工作目录（启动 Runner 时的工作根目录参数）定在哪里：第一次用到时定下来，之后不变 */
  private work: WorkRoot | null = null
  /** 用户主目录，作业工作目录放在那里（取法与开发环境面板一样；读不到时没有）。测试里换成临时目录，不碰真实的主目录 */
  private userHome = (): string | undefined => {
    const h = dvHome(app.getPath('userData'))
    return h.readable ? h.home : undefined
  }
  private cfg: RunnerConfig | null = null
  private cfgMtime = 0
  private binary = ''
  /** 没有可用的内嵌程序时说明原因（不在 bundle 里） */
  private binaryMissing = ''
  /** 安装目录里有程序文件，但系统拒绝应用查看它的属性（stat 报 EACCES）。不据此判定它不能用：照常拿这个路径去执行，
      执行也被拒绝时拿它说明原因（见 findBinary / probeVersion） */
  private binaryDenied = ''
  private version = ''
  /** 内嵌程序的提交号与构建时间（`version --json`）：版本号固定不变，区分构建只能看提交号。只写进诊断，取不到就留空 */
  private build: { commit: string; date: string } | null = null
  /** null = 自检还没出结果；false = 这台设备上跑不起来，不拉起 */
  private selfCheck: boolean | null = null
  private selfCheckReason = ''
  private probePromise: Promise<void> = Promise.resolve()
  private child: ChildProcess | null = null
  private stderrBuf = ''
  private restartTimer: NodeJS.Timeout | null = null
  private restarts = 0
  private stopping = false
  private startedAt = ''
  private startedMs = 0
  private lastExit: RunnerStatus['lastExit'] = undefined
  private lastEvent: RunnerEvent | null = null
  private workerId = ''
  private runningTasks = new Set<string>()
  private events: RunnerEvent[] = []
  private isolation = ''
  private restartAt = ''
  /** 启用中但停下来不再自动重启：用户手动停的，或 GitHub 来源的 Runner 自己停下（以 0 退出） */
  private stoppedByUser = false
  /** 上面的停止是用户手动做的（应用启动时从配置里读回来）：界面据此说明这次停止已经记下 */
  private stoppedManually = false
  /** 心跳：内嵌的 Runner 每隔一段时间报一条 heartbeat 事件。收到过之后超过期限没有下一条，按无响应处理 */
  private hbSeen = false
  private hbLastMs = 0
  /** Runner 报的心跳间隔（毫秒） */
  private hbIntervalMs = 0
  private hbTimer: NodeJS.Timeout | null = null
  /** 判定无响应的时刻；0 = 没有处于无响应 */
  private hbOverdueMs = 0
  /** 连续无响应的次数（一次之后心跳正常持续够久，或用户点了启动、改了配置，就从头算） */
  private hangCount = 0
  /** 上一次因无响应重启的时刻 */
  private hangAtMs = 0
  /** 因无响应重启、正在等卡住的 Runner 退出 */
  private hangRestarting = false
  /** 连续多次无响应之后不再自动重启：等人点「启动」或改配置 */
  private hangStopped: RunnerStatus['hangStopped'] = undefined
  /** 退出码 4 留下的配置错误报错（启动/改配置后清除） */
  private configError = ''
  /** 退出码 5 之后向 Runner 问到的「为什么要票据」（启动后清除） */
  private needTicketReason = ''
  private spawnError = ''
  private toolchains: string[] | null = null
  private toolchainsAt = 0
  private stopPromise: Promise<void> | null = null
  /** 已经为退出等过一轮 Runner 停止：再次收到 before-quit 时直接放行 */
  private quitWaited = false
  /** Runner 这一次拉起所带的控制面地址（协议 + 主机 + 端口）：这份登记记录按它写，不看主进程当前的配置 */
  private spawnOrigin = ''
  /** 关键资产存储（身份通道方式）；文件方式或还不可用时为空 */
  private store: SecretStore | null = null
  private identityStore: 'keystore' | 'file' = 'file'
  private identityStoreNote = ''
  /** null = 还没有探测过内嵌的 Runner 支不支持身份通道 */
  private runnerChannel: boolean | null = null
  /** 主进程有没有设成不可转储：还没试过时是 undefined；试过之后是结果（0 = 已设置，null = 没设成） */
  private nonDumpable: number | null | undefined
  /** 自检与「令牌怎么保管」还没有定下来 */
  private probing = false
  /** 这一次运行的身份通道（主进程一端） */
  private channel: IdentityChannel | null = null
  private channelBroken = false
  private sealNote: RunnerStatus['sealUnavailable'] = undefined
  /** 本次运行里 Runner 报过「连不上控制面」、之后还没有恢复 */
  private controlDown: RunnerStatus['controlUnreachable'] = undefined
  /** 本次运行里 Runner 报过「清理未完成」、之后还没有清干净（这期间工位不接新任务） */
  private cleanupPending: RunnerStatus['cleanupPending'] = undefined
  /** 本次运行里有目录没能删掉、被 Runner 挪到了一边（目录还在盘上） */
  private cleanupSetAside: RunnerStatus['cleanupSetAside'] = undefined
  /** 关键资产存储里有票据（应用启动时读一次，之后只在写入与删除时改；不为界面轮询去读密钥库） */
  private ticketHeld = false
  private ticketAt = ''
  /** GitHub 来源：本机保存着一份登记（只看登记文件在不在，不读内容） */
  private ghRegistered = false
  /** GitHub 来源这次运行里的状态（由事件推出来；每次拉起时从头算） */
  private ghRun: GithubRunState = emptyGithubRunState()
  /** GitHub 不再接受这份登记：需要移除登记后重新登记（Runner 的说明，已处理过） */
  private ghReRegister = ''
  /** 正在运行登记命令（同一时间只登记一次） */
  private ghRegistering = false
  /** 这一次拉起的是哪个来源的 Runner（退出时按它决定怎么处理） */
  private runSource: RunnerSource = 'control'

  init(): void {
    this.dir = path.join(app.getPath('userData'), RUNNER_DIR_NAME)
    if (!isOhos()) {
      return
    }
    try {
      for (const sub of ['state', 'logs']) fs.mkdirSync(path.join(this.dir, sub), { recursive: true })
      this.workRoot()
      this.cfg = this.loadConfig()
      this.binary = this.findBinary()
      if (this.binary) {
        this.probing = true
        this.probePromise = Promise.all([this.probeVersion(), this.probeBuild()])
          .then(() => this.prepareIdentity())
          .finally(() => { this.probing = false })
      }
    } catch (e) {
      ptyDebugLog('runner', 'init-mkdir-failed: ' + String(e))
    }
    this.cfg = this.cfg ?? this.loadConfig()
    /* 上次是用户手动停的：这次应用启动之后仍保持停止，点「启动」或重新打开启用开关才再运行。
       没有启用时这一项不算数（停用是比它更靠前的状态；配置文件里的这一项在下一次保存配置时去掉） */
    this.stoppedByUser = this.stoppedManually = this.cfg?.enabled === true && this.cfg?.userStopped === true
    /* GitHub 来源用的目录与登记状态：建不成不影响控制面来源 */
    this.initGithub()
    /* 文件即配置：config.json / ticket 变了就按新情况重拉（fs.watchFile 轮询，鸿蒙上 inotify 不可靠） */
    fs.watchFile(path.join(this.dir, 'config.json'), { interval: 2000 }, () => this.onConfigChanged())
    fs.watchFile(path.join(this.dir, 'ticket'), { interval: 2000 }, () => this.onTicketChanged())
    /* 状态与配置只给页面用得上的字段（statusForPanel / publicConfig） */
    ipcMain.handle('runner:status', () => this.statusForPanel())
    ipcMain.handle('runner:start', () => this.start(true))
    ipcMain.handle('runner:stop', async () => { await this.stop(); return this.statusForPanel() })
    /* 面板专用：只暴露需求列出的操作，参数在这里校验（预加载层不做信任决策） */
    ipcMain.handle('runner:config:get', () => publicConfig(this.cfg) ?? { enabled: false, url: '' })
    ipcMain.handle('runner:config:set', (_e, patch: unknown) => this.setConfig(patch))
    ipcMain.handle('runner:ticket:write', (_e, text: unknown) => this.writeTicket(text))
    ipcMain.handle('runner:ticket:clear', () => this.clearTicket())
    ipcMain.handle('runner:log:tail', (_e, lines: unknown) => this.logTail(lines))
    /* 在系统的文件管理器里打开 Runner 的日志目录（页面上「打开日志目录」）：目录的路径不出主进程 */
    ipcMain.handle('runner:log-dir:open', () => this.openLogDir())
    /* 作业的实时记录（0.0.2 起）：页面按任务编号接着读新增的部分，以及列出最近几份 */
    ipcMain.handle('runner:job:read', (_e, id: unknown, offset: unknown) => this.jobRead(id, offset))
    ipcMain.handle('runner:jobs:list', () => ({ ok: true, jobs: listJobFiles(this.jobsDir()) }))
    ipcMain.handle('runner:diag', () => this.diagnostics())
    /* GitHub 任务来源：登记（参数是用户粘贴的登记令牌，只在本主进程里经手）与移除登记 */
    ipcMain.handle('runner:github:register', (_e, token: unknown) => this.githubRegister(token))
    ipcMain.handle('runner:github:forget', () => this.githubForget())
    /* 用户显式停止：区别于配置停用/内部重启——置 stoppedByUser，不再退避拉起 */
    ipcMain.handle('runner:user-stop', async () => { await this.userStop(); return this.statusForPanel() })
    app.on('before-quit', (e) => {
      /* 从这里起日志直接写文件：进程退出之前，Runner 退出的那一行要留在文件里 */
      ptyDebugLogWriteDirect()
      if (this.quitWaited) return
      /* Runner 还在（正常运行，或者正在停、还没退）：等它停下来再退；强杀之后事件要是还不来，到时间也照常退出 */
      if (!this.child) return
      this.quitWaited = true
      e.preventDefault()
      let done = false
      const go = (): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        app.quit()
      }
      const timer = setTimeout(go, QUIT_WAIT_MS)
      void this.stop().then(go, go)
    })
    /* 启动时就按现在配置的地址核对一次身份归属（这时 Runner 一定没有运行）：登记在别的控制面的身份、
       无法确认登记在哪个控制面的身份、给别的控制面留着的票据，在用户看到界面之前就处理掉。
       自检还没有结束时等它：令牌存在哪里要等自检之后才能定，核对身份与拉起 Runner 都要在那之后 */
    this.whenIdentityReady(() => {
      this.settleIdentity()
      if (this.cfg?.enabled) this.start()
    })
  }

  /** 自检与「令牌怎么保管」定下来之后再做（这期间 start() 也在等同一件事）；没有在自检时现在就做 */
  private whenIdentityReady(fn: () => void): void {
    if (!this.probing) { fn(); return }
    void this.probePromise.then(fn, fn)
  }

  /**
   * 自检之后决定工位令牌怎么保管。系统的关键资产存储可用、内嵌的 Runner 又支持身份通道：令牌进关键资产存储，
   * 经通道交给 Runner，数据目录里不再有带令牌的文件。否则照旧用文件，原因留给界面（identityStoreNote）。
   * 进入关键资产存储方式时，升级前留在盘上的身份文件与票据文件迁进去，文件删除。
   */
  private async prepareIdentity(): Promise<void> {
    if (!this.binary || this.selfCheck === false) { this.useFileStore('内嵌的 ohpcd-runner 不可用'); return }
    /* 接下来主进程要经手工位令牌与票据：先把自己设成不可转储。Runner 自己已经这样设置；作业进程与应用是同一个系统身份，
       读主进程的内存另有系统调用过滤拦着，这一条是再加一层（作业进程读不到主进程的环境变量、内存映射、打开的文件）。
       设不成只记下来，不影响后面的流程 */
    this.nonDumpable = markProcessNonDumpable()
    ptyDebugLog('runner', this.nonDumpable === 0 ? 'main process is non-dumpable'
      : `main process dumpable: ${this.nonDumpable === null ? 'module has no setNonDumpable' : 'prctl failed, errno ' + this.nonDumpable}`)
    const opened = openKeystore()
    this.store = opened.store
    if (!this.store) { this.useFileStore(opened.reason); return }
    if (this.runnerChannel === null) this.runnerChannel = await this.probeRunnerChannel()
    if (!this.runnerChannel) { this.useFileStore('内嵌的 ohpcd-runner 不支持身份通道'); return }
    this.identityStore = 'keystore'
    this.identityStoreNote = ''
    try {
      this.adoptFileState()
      this.ticketHeld = this.readTicket() !== null
    } catch (e) {
      /* 关键资产存储读写不了，或者盘上的身份文件删不掉：留在文件方式，不带着一半的状态进入通道方式。
         原因里带上服务的结果码（如果有）：在设备上不用翻日志就能看出是关键资产存储报的错 */
      ptyDebugLog('runner', 'keystore mode not entered: ' + String(e).slice(0, 200))
      this.useFileStore('关键资产存储不可用' + assetErrorCode(e) + '，或者数据目录里的身份文件没能删除')
      return
    }
    ptyDebugLog('runner', 'identity store: system keystore; the runner gets its identity over the channel')
  }

  /** 退回文件方式（令牌在应用数据目录的 worker.json 里）；原因给界面看 */
  private useFileStore(reason: string): void {
    this.identityStore = 'file'
    this.identityStoreNote = reason
    this.ticketHeld = false
    /* 关键资产存储里要是还留着以前的身份或票据，现在用不上：清掉，免得同一个工位有两份身份。清不掉也不妨碍用文件方式 */
    if (this.store) {
      try { this.store.del('identity'); this.store.del('ticket') } catch (e) { ptyDebugLog('runner', 'stale keystore entries not removed: ' + String(e).slice(0, 160)) }
    }
    this.store = null
    ptyDebugLog('runner', 'identity store: files (' + reason + ')')
  }

  /** 问一次内嵌的 Runner：`status --json --identity-fd` 能不能经身份通道跑完（退出码 0 或 5）。探测时不给任何身份与票据 */
  private probeRunnerChannel(): Promise<boolean> {
    const none: IdentityChannelOps = { load: () => null, save: () => {}, clear: () => {}, ticket: () => null }
    const args = ['status', '--json', '--state-dir', path.join(this.dir, 'state'), '--work-root', this.workRoot(), '--identity-fd']
    return this.runStatus(args, true, none).then((r) => {
      const ok = r.code === 0 || r.code === EXIT_NEED_TICKET
      ptyDebugLog('runner', `runner identity channel probe: ${ok ? 'supported' : 'not supported (exit ' + r.code + ')'}`)
      return ok
    })
  }

  /**
   * 进入关键资产存储方式时（Runner 没有在运行）处理盘上的旧状态。
   * 身份文件：是向现在配置的控制面登记的才原样迁进关键资产存储；其它情况与拉起之前的核对一样清除。之后文件（连同留底）删除。
   * 票据文件：迁进关键资产存储后删除。
   */
  private adoptFileState(): void {
    const cfgOrigin = this.configuredOrigin()
    const idFile = path.join(this.dir, IDENTITY_FILE)
    if (fsExists(idFile)) {
      let text = ''
      try { text = fs.readFileSync(idFile, 'utf8') } catch { text = '' }
      let moved = false
      /* 先写进关键资产存储再删文件：写不进去时文件原样留着，交给下面按规则清除 */
      const plan = decideIdentityOrigin(this.identityNote(), true, cfgOrigin)
      if (text && plan.action === 'keep') {
        try {
          if (isIdentityObject(JSON.parse(text))) { this.mustStore().put('identity', text); moved = true }
        } catch { /* 不是一份身份，或者关键资产存储写不进 */ }
      } else if (plan.action === 'clear') {
        /* 这份身份不能跟着现在配置的控制面用（登记在别的控制面，或者无法确认）：文件在这里就删掉了，
           来龙去脉要现在记进登记记录——之后核对时已经看不到这份身份，也就说不清它为什么没了 */
        this.writeIdentityNote(plan.note)
      }
      if (moved) ptyDebugLog('runner', 'identity file moved into the keystore')
      removeFile(idFile)
      removeFile(path.join(this.dir, IDENTITY_PREV_FILE))
      removeFile(idFile + '.tmp')
      if (fsExists(idFile)) throw new Error('身份文件没能删除')
    }
    /* 关键资产存储里原来那份身份按同一条规则核对归属（登记在别的控制面的、无法确认的：清除） */
    const r = this.enforceIdentityOrigin(cfgOrigin)
    if (!r.ok) this.configError = r.err
    if (fsExists(path.join(this.dir, 'ticket'))) this.adoptTicketFile()
  }

  /** 数据目录里出现票据文件（经调试通道或直接放进来的）：迁进关键资产存储，文件删除。写不进去时返回 false 并记下原因 */
  private adoptTicketFile(): boolean {
    const file = path.join(this.dir, 'ticket')
    let text = ''
    let at = ''
    try {
      text = fs.readFileSync(file, 'utf8').trim()
      at = fs.statSync(file).mtime.toISOString()
    } catch { text = '' }
    /* 文件方式下票据是给登记记录里的那个控制面的（录入时记下）；没有记录时给现在配置的这个 */
    const origin = this.identityNote()?.origin || this.configuredOrigin()
    if (text && text.length <= MAX_TICKET) {
      try {
        this.writeTicketStore(origin, text, at)
      } catch (e) {
        this.configError = '票据写不进关键资产存储：' + String((e as Error)?.message || e).slice(0, 160)
        return false
      }
    }
    removeFile(file)
    removeFile(file + '.tmp')
    ptyDebugLog('runner', 'ticket file moved into the keystore')
    return true
  }

  /** 跑一次 status 子命令。channel = true 时带 --identity-fd，身份经一条身份通道交给它 */
  private runStatus(args: string[], channel: boolean, ops: IdentityChannelOps): Promise<{ code: number | null; out: string; errOut: string }> {
    return this.runOnce(args, channel, ops, 15000)
  }

  /** 跑一次不常驻的子命令（status、github register、github forget），等它退出：收集标准输出（限长）与标准错误的尾部。
      channel = true 时多要一条标准流，身份经身份通道（ops）交给它；超过 timeoutMs 还没退出就强杀 */
  private runOnce(args: string[], channel: boolean, ops: IdentityChannelOps | null, timeoutMs: number): Promise<{ code: number | null; out: string; errOut: string }> {
    return new Promise((resolve) => {
      let child: ChildProcess
      try {
        child = spawn(this.binary, args, { cwd: this.dir, stdio: channel ? ['ignore', 'pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'], env: runnerEnv(this.dir) })
      } catch (e) {
        resolve({ code: null, out: '', errOut: String(e) })
        return
      }
      if (channel && ops && child.stdio[3]) new IdentityChannel(child.stdio[3] as unknown as ChannelSock, ops)
      let out = ''
      let errOut = ''
      child.stdout?.setEncoding('utf8')
      child.stdout?.on('data', (t: string) => { out += t; if (out.length > 1048576) out = '' })
      child.stderr?.setEncoding('utf8')
      child.stderr?.on('data', (t: string) => { errOut = (errOut + t).slice(-4000) })
      const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch { /* 已经退出 */ } }, timeoutMs)
      child.on('error', (e) => { clearTimeout(timer); resolve({ code: null, out, errOut: errOut || String(e) }) })
      child.on('exit', (code) => { clearTimeout(timer); resolve({ code, out, errOut }) })
    })
  }

  /** 本机有没有工位身份（不读内容）：文件方式看 state/worker.json 在不在；关键资产存储方式看里面有没有 */
  private hasIdentity(): boolean {
    if (fsExists(path.join(this.dir, IDENTITY_FILE))) return true
    return this.keystoreIdentityHeld()
  }

  private keystoreIdentityHeld(): boolean {
    if (!this.store || this.identityStore !== 'keystore') return false
    try { return this.store.get('identity') !== null } catch { return true }
  }

  /** 关键资产存储方式下必须有的保管处；还没有进入这种方式时，通道请求一律答「出错了」 */
  private mustStore(): SecretStore {
    if (!this.store || this.identityStore !== 'keystore') throw new Error('关键资产存储不可用')
    return this.store
  }

  /** 关键资产存储里的票据：给哪个控制面的、什么时候录入的、内容。没有返回 null */
  private readTicket(): { origin: string; at: string; text: string } | null {
    const raw = this.mustStore().get('ticket')
    if (raw === null) return null
    const a = raw.indexOf('\n')
    const b = a < 0 ? -1 : raw.indexOf('\n', a + 1)
    if (a < 0 || b < 0) return null
    return { origin: raw.slice(0, a), at: raw.slice(a + 1, b), text: raw.slice(b + 1) }
  }

  private writeTicketStore(origin: string, text: string, at: string): void {
    this.mustStore().put('ticket', origin + '\n' + at + '\n' + text)
    this.ticketHeld = true
    this.ticketAt = at
  }

  private dropTicketStore(): void {
    this.mustStore().del('ticket')
    this.ticketHeld = false
    this.ticketAt = ''
  }

  /** 拉起之前核对票据的归属：票据只能交给为它签发票据的那个控制面。给别的控制面留着的票据先清除，清不掉就不启动 */
  private enforceTicketOrigin(cfgOrigin: string): { ok: true } | { ok: false; err: string } {
    let held: { origin: string } | null
    try { held = this.readTicket() } catch (e) { return { ok: false, err: '关键资产存储读不出来，Runner 没有启动：' + String((e as Error)?.message || e).slice(0, 160) } }
    if (!held || held.origin === cfgOrigin) return { ok: true }
    try { this.dropTicketStore() } catch { /* 落到下面按「没能清除」处理 */ }
    let gone = false
    try { gone = this.readTicket() === null } catch { gone = false }
    if (!gone) {
      return { ok: false, err: `控制面地址已改为 ${cfgOrigin}，但给原来的控制面（${held.origin}）留着没用的票据没能清除；为了不让这张票据被提交到新地址，Runner 没有启动。请先清除票据再启动` }
    }
    return { ok: true }
  }

  /** Runner 经身份通道发来的四种请求的处理（规则见 runner-channel.ts） */
  private channelOps(): IdentityChannelOps {
    return {
      load: () => {
        const text = this.mustStore().get('identity')
        if (text === null) return null
        const id: unknown = JSON.parse(text)
        if (!isIdentityObject(id)) throw new Error('保存的工位身份不完整')
        return id
      },
      save: (identity: unknown) => {
        if (!isIdentityObject(identity)) throw new Error('Runner 交来的工位身份不完整')
        this.mustStore().put('identity', JSON.stringify(identity))
        /* 进入这种方式时身份文件已经清掉；万一还有，现在一并清掉，盘上不留带令牌的文件 */
        removeFile(path.join(this.dir, IDENTITY_FILE))
        removeFile(path.join(this.dir, IDENTITY_PREV_FILE))
      },
      clear: () => {
        this.mustStore().del('identity')
        removeFile(path.join(this.dir, IDENTITY_FILE))
        removeFile(path.join(this.dir, IDENTITY_PREV_FILE))
      },
      ticket: () => {
        const t = this.readTicket()
        return t ? t.text : null
      },
    }
  }

  private findBinary(): string {
    /* 指定二进制路径只在本机开发版构建里生效：正式包永远用 bundle 里的那一份 */
    if (isDevBuild()) {
      const override = this.cfg?.binary || readJson<RunnerConfig>(path.join(this.dir, 'config.json'))?.binary
      if (override) return fsExists(override) ? override : ''
    }
    this.binaryMissing = ''
    this.binaryDenied = ''
    let deniedPath = ''
    for (const d of BUNDLE_RUNNER_DIRS) {
      const p = path.join(d, 'ohpcd-runner')
      const state = fileState(p)
      if (state === 'ok') return p
      /* 程序解压到了安装目录、应用却连查看它的属性都被拒：这不说明它不能运行，所以不在这里下结论，
         照常拿这个路径去执行（自检）。执行也被拒时界面按「没有权限访问」显示，不报成「不在 bundle 里」 */
      if (state === 'denied' && !deniedPath) deniedPath = p
    }
    if (deniedPath) {
      this.binaryDenied = `内嵌的 ohpcd-runner 在安装目录里，但应用没有权限访问（${deniedPath}）`
      return deniedPath
    }
    this.binaryMissing ||= '内嵌的 ohpcd-runner 不在 bundle 里'
    return ''
  }

  /**
   * `ohpcd-runner self-check --json`：确认这份二进制在应用域真能执行、起得了子进程、状态目录可写，顺带拿版本号。
   * 系统升级后内嵌二进制要是跑不起来了，在这里就能发现——自检不过就不拉起，状态里说明原因。
   */
  private probeVersion(): Promise<void> {
    return new Promise((resolve) => {
      const opts = { timeout: 30000, encoding: 'utf8' as const }
      const local = ['self-check', '--json', '--state-dir', path.join(this.dir, 'state'), '--work-root', this.workRoot()]
      /* 配置里有控制面地址就顺带探一下可达性（探不到只记录，不影响拉起） */
      const withUrl = [...local]
      if (this.cfg?.url) withUrl.push('--url', this.cfg.url)
      /* 自检与正式运行同一套地址检查：放行参数也要带上，否则非回环 http 会以退出码 4 结束自检 */
      if (this.cfg?.allowInsecureHttp) withUrl.push('--allow-insecure-http')
      /* 记下自检结果；返回自检是否通过。final=false 表示后面还会再自检一次（比如带地址那次被地址检查挡下），这次不写失败记录 */
      const apply = (out: string, errOut: string, err: Error | null, final: boolean): boolean => {
        let j: { ok?: boolean; version?: string; os?: string; arch?: string; isolation_level?: string; checks?: Record<string, string>; control?: { status?: number; error?: string } } = {}
        try { j = JSON.parse(out || '{}') } catch { /* 没有 JSON 输出 = 没跑起来 */ }
        this.version = String(j.version || '')
        if (j.isolation_level) this.isolation = String(j.isolation_level)
        const checks = j.checks || {}
        /* 本机两项（子进程 / 状态目录）必须过；控制面探不到只记录——那多半是暂时断网，Runner 自己会退避重连 */
        this.selfCheck = j.ok === true || (!!j.version && checks.subprocess === 'ok' && checks.state_dir === 'ok')
        if (this.selfCheck) {
          this.selfCheckReason = ''
          if (j.ok !== true) {
            ptyDebugLog('runner', 'self-check: control plane not reachable yet: ' + JSON.stringify(j.control || checks).slice(0, 200))
          }
          /* 只写 Runner 自检输出里真有的项：它的自检输出没有协议版本一项，不要在这里取 */
          ptyDebugLog('runner', `self-check ok: ${this.binary} version=${this.version} os=${j.os}/${j.arch} isolation=${this.isolation}`)
          return true
        }
        if (!final) return false
        /* 没有输出 = 这份程序没能执行。查看属性被拒的那份：说明里写明直接执行的结果（系统同样拒绝，还是别的错误） */
        const spawnCode = err ? String((err as NodeJS.ErrnoException)?.code || '见日志') : ''
        this.selfCheckReason = j.version ? '自检未通过：' + JSON.stringify(j.checks || {})
          : this.binaryDenied ? this.binaryDenied + (spawnCode ? `；不经检查直接运行它，系统也拒绝（${spawnCode}）` : '')
          : '内嵌的 ohpcd-runner 在这台设备上无法执行'
        ptyDebugLog('runner', `self-check FAILED: ${this.selfCheckReason} ${String(err || '').slice(0, 160)} ${String(errOut || '').slice(0, 200)}`)
        this.lastExit = { code: null, at: new Date().toISOString() }
        return false
      }
      const lastLine = (s: string): string => s.trim().split('\n').filter(Boolean).slice(-1)[0] || ''
      execFile(this.binary, withUrl, opts, (err, out, errOut) => {
        const addressRejected = err?.code === EXIT_CONFIG_ERROR && !out?.trim()
        if (apply(out || '', errOut || '', err, !addressRejected)) { resolve(); return }
        if (!addressRejected) { resolve(); return }
        /* 控制面地址没过 Runner 的检查（比如非本机地址还是明文 http，而且没有放行）：自检以退出码 4 结束、没有输出。
           这不说明这份二进制不能执行——去掉地址再自检一次，确认本机两项与版本号；
           报错原文等正式启动时由 onExit 显示（退出码 4，不重试） */
        ptyDebugLog('runner', 'self-check: control plane address rejected: ' + lastLine(errOut || '').slice(0, 300))
        execFile(this.binary, local, opts, (err2, out2, errOut2) => {
          apply(out2 || '', errOut2 || '', err2, true)
          resolve()
        })
      })
    })
  }

  /**
   * `ohpcd-runner version --json`：记下内嵌程序的提交号与构建时间，诊断里据此说明包里带的是哪一份构建
   * （在设备上不用取出安装包核对文件，就能看出换装有没有换到）。取不到不算错：能不能运行由自检说了算。
   */
  private probeBuild(): Promise<void> {
    return new Promise((resolve) => {
      execFile(this.binary, ['version', '--json'], { timeout: 10000, encoding: 'utf8', env: runnerEnv(this.dir) }, (err, out) => {
        if (!err) {
          try {
            const j = JSON.parse(String(out || '').trim() || 'null') as { commit?: unknown; date?: unknown } | null
            const commit = typeof j?.commit === 'string' ? j.commit : ''
            if (/^[0-9a-f]{7,40}(\.dirty)?$/.test(commit)) {
              this.build = { commit, date: typeof j?.date === 'string' ? j.date : '' }
              ptyDebugLog('runner', `embedded runner build: commit=${commit} date=${this.build.date}`)
            }
          } catch { /* 输出不是 JSON：留空 */ }
        }
        resolve()
      })
    })
  }

  private loadConfig(): RunnerConfig | null {
    const file = path.join(this.dir, 'config.json')
    try { this.cfgMtime = fs.statSync(file).mtimeMs } catch { this.cfgMtime = 0 }
    const raw = readJson<Partial<RunnerConfig>>(file)
    if (!raw) return null
    return {
      enabled: raw.enabled === true,
      /* 原样保存用户写的地址（只去首尾空白与末尾的斜杠）：登记参数不能因为规范写法而变；合不合法在保存与拉起时校验 */
      url: typeof raw.url === 'string' ? raw.url.trim().replace(/\/+$/, '') : '',
      hostname: typeof raw.hostname === 'string' && raw.hostname ? raw.hostname : undefined,
      taskTypes: Array.isArray(raw.taskTypes) ? raw.taskTypes.map(String) : undefined,
      capabilities: Array.isArray(raw.capabilities) ? raw.capabilities.map(String) : undefined,
      maxConcurrent: Number.isInteger(raw.maxConcurrent) && (raw.maxConcurrent as number) > 0 ? (raw.maxConcurrent as number) : undefined,
      path: typeof raw.path === 'string' && raw.path ? raw.path : undefined,
      taskHome: typeof raw.taskHome === 'string' && raw.taskHome ? raw.taskHome : undefined,
      logLevel: raw.logLevel === 'debug' || raw.logLevel === 'warn' || raw.logLevel === 'error' ? raw.logLevel : undefined,
      executors: raw.executors && typeof raw.executors === 'object' ? raw.executors : undefined,
      allowInsecureHttp: raw.allowInsecureHttp === true,
      binary: typeof raw.binary === 'string' && raw.binary ? raw.binary : undefined,
      source: raw.source === 'github' ? 'github' : 'control',
      github: loadGithubConfig(raw.github),
      userStopped: raw.userStopped === true ? true : undefined,
    }
  }

  /** 用户已经装好的工具链目录（与终端 shell 的受管 PATH 块同一套规则） */
  private defaultTaskPath(): string {
    const home = dvHome(app.getPath('userData')).home || '/storage/Users/currentUser'
    const dirs: string[] = []
    const add = (d: string) => { if (fsExists(d)) dirs.push(d) }
    add(path.join(home, '.harmonybrew', 'bin'))
    const roots = path.join(home, 'usr', 'local')
    try {
      for (const name of fs.readdirSync(roots)) add(path.join(roots, name, 'current', 'bin'))
    } catch { /* 没装过运行时 */ }
    return [...dirs, SYSTEM_PATH].join(':')
  }

  /** 作业工作目录：启动 Runner 时的工作根目录参数。鸿蒙电脑上在用户主目录下（用户 2026-12-17 的决定：作业在主目录里检出、
      编译、测试，配置、登记记录、凭据、日志留在应用数据目录）；主目录下建不出目录或写不进去时沿用应用数据目录里原来的位置。
      Runner 自己不关心工作目录在哪里（不存在就建），所以两种任务来源都用这一个函数取 */
  private workRoot(): string {
    if (!this.work) this.work = settleWorkRoot(process.platform, this.userHome(), app.getPath('userData'))
    return this.work.dir
  }

  /** 给页面的两个位置（工作台与设置视图里分别写明）：作业工作目录，与配置、登记记录、凭据、日志所在的应用数据目录 */
  private locations(): RunnerLocations {
    const data = this.dir || path.join(app.getPath('userData'), RUNNER_DIR_NAME)
    if (this.work) return { jobWork: this.work.dir, jobWorkInHome: this.work.inHome, jobWorkFallback: this.work.fallback, data }
    /* 鸿蒙电脑以外的平台（Runner 不运行）与主进程启动之前：按缺省规则给出，不去建目录 */
    return { jobWork: path.join(data, 'work'), jobWorkInHome: false, jobWorkFallback: false, data }
  }

  /** run 与 status 共用的参数：控制面地址、目录、各项登记参数（Runner 按这些算登记指纹，少一个原因就变） */
  private commonArgs(): string[] {
    const c = this.cfg as RunnerConfig
    const args = [
      '--url', c.url,
      '--state-dir', path.join(this.dir, 'state'),
      '--work-root', this.workRoot(),
    ]
    if (c.allowInsecureHttp) args.push('--allow-insecure-http')
    if (c.hostname) args.push('--hostname', c.hostname)
    if (c.taskHome) args.push('--task-home', c.taskHome)
    if (c.maxConcurrent) args.push('--max-concurrent', String(c.maxConcurrent))
    if (c.taskTypes?.length) args.push('--task-types', c.taskTypes.join(','))
    if (c.capabilities?.length) args.push('--capabilities', c.capabilities.join(','))
    for (const [type, cmd] of Object.entries(c.executors || {})) args.push('--executor', `${type}=${cmd}`)
    return args
  }

  private buildArgs(channel: boolean): string[] {
    const c = this.cfg as RunnerConfig
    const args = [
      'run',
      ...this.commonArgs(),
      /* 身份通道方式：令牌由主进程保管，经 3 号描述符上的通道交给 Runner；文件方式：票据走 ticket 文件 */
      ...(channel ? ['--identity-fd'] : ['--ticket-file', path.join(this.dir, 'ticket')]),
      '--log-file', path.join(this.dir, 'logs', 'runner.log'),
      '--base-path', c.path || this.defaultTaskPath(),
      '--drain', '15s',
      '--events',
      '--log-level', c.logLevel || 'info',
    ]
    return args
  }

  /** Runner 以「要票据」退出后，问它一句为什么要（`status` 子命令只读状态文件、不联网）。
      原因给用户看——升级后要重新登记、令牌过期续不上，光看「等待票据」不知道该做什么 */
  private probeNeedReason(): void {
    if (!this.cfg?.url || !this.binary) return
    const args = ['status', '--json', ...this.commonArgs()]
    const done = (out: string, failed: boolean, detail: string): void => {
      let reason = ''
      try {
        const j = JSON.parse(out || '{}') as { needs_register?: boolean; reason?: unknown }
        if (j.needs_register && typeof j.reason === 'string') reason = j.reason.slice(0, 300)
      } catch { /* 没有输出（如地址被拒）：不显示原因 */ }
      this.needTicketReason = reason
      if (failed) ptyDebugLog('runner', 'need-reason probe: no answer: ' + detail.slice(0, 160))
      else if (reason) ptyDebugLog('runner', 'needs ticket: ' + reason)
    }
    if (this.identityStore !== 'keystore') {
      execFile(this.binary, args, { timeout: 15000, encoding: 'utf8' }, (err, out, errOut) => done(out || '', !!err, String(err || '') + String(errOut || '')))
      return
    }
    /* 身份通道方式：status 也要经通道取身份。给的是现在保存的那一份，Runner 才说得清为什么要票据 */
    void this.runStatus(args, true, this.channelOps()).then((r) => done(r.out, r.code !== 0 && r.code !== EXIT_NEED_TICKET, r.errOut))
  }

  /** 宿主自己判定「启动不了」（地址不合法、原登记清不掉）：按配置错误显示，不去拉起 Runner */
  private hostConfigError(err: string): { ok: false; err: string } {
    this.configError = err
    this.lastExit = { code: EXIT_CONFIG_ERROR, at: new Date().toISOString() }
    this.restartAt = ''
    ptyDebugLog('runner', 'not starting: ' + err.slice(0, 300))
    return { ok: false, err }
  }

  /**
   * 拉起 Runner。explicit = 用户点了「启动 / 重启」或录入了票据；其余（开机自启、退避重启、改配置后重启）
   * 都是自动的——自动拉起遇到「已被用户停止」就不管，用户停了就得用户自己再启动。
   * 未启用时谁都不能拉起。
   */
  start(explicit = false): { ok: boolean; err?: string } {
    if (!isOhos()) return { ok: false, err: '仅鸿蒙支持' }
    /* 用户点了「启动 / 重启」：算新的一次开始，上一次运行里「有作业步骤没能装上系统调用过滤」的提醒随之清除
       （Runner 正在运行时点启动不会再拉起，所以放在这里，不放在拉起之前） */
    if (explicit) this.sealNote = undefined
    if (!this.binary) return { ok: false, err: this.binaryMissing || '内嵌的 ohpcd-runner 不在 bundle 里（tools/embed-runner.js）' }
    if (this.selfCheck === false) return { ok: false, err: this.selfCheckReason }
    if (!this.cfg?.enabled) return { ok: false, err: 'Runner 未启用' }
    if (!explicit && this.stoppedByUser) return { ok: false, err: 'Runner 已停止' }
    if (!explicit && this.hangStopped) return { ok: false, err: 'Runner 多次无响应，已停止' }
    if (this.selfCheck === null) {
      /* 自检还没出结果：等结果出来再决定（不过就进不了拉起） */
      void this.probePromise.then(() => this.start(explicit))
      return { ok: true }
    }
    if (this.child) return { ok: true }
    let args: string[]
    let channel = false
    if (this.cfg.source === 'github') {
      /* GitHub 来源：按状态目录里的登记直接接入一个仓库，不经过控制面（目录、参数与规则见 runner-github.ts）。
         控制面的身份、票据与地址检查都不参与 */
      const g = this.cfg.github
      if (!g?.repo || !g.name) return this.hostConfigError('还没有填 GitHub 仓库地址和 Runner 名字：在设置页填好并保存')
      this.ghRegistered = this.githubRegistered()
      if (!this.ghRegistered) {
        /* 没有登记 Runner 起不来（会以退出码 4 结束）：不去拉起，界面按「未登记」显示并提示先登记 */
        this.restartAt = ''
        this.configError = ''
        return { ok: false, err: '还没有向 GitHub 登记：先在设置页登记' }
      }
      /* 用户点了「启动 / 重启」：算新的一次尝试（上次因「GitHub 不再接受这份登记」停下来，不会自动重启） */
      if (explicit) this.ghReRegister = ''
      const d = githubDirs(this.dir, this.workRoot())
      ensureGithubDirs(d)
      args = githubRunArgs(d, { basePath: this.cfg.path || this.defaultTaskPath(), taskHome: this.cfg.taskHome, logLevel: this.cfg.logLevel })
    } else {
      if (!this.cfg.url) return { ok: false, err: 'config.json 缺 url' }
      const parsed = parseControlPlaneUrl(this.cfg.url)
      if (!parsed.ok) return this.hostConfigError('控制面地址无效：' + parsed.err + '（改好配置并保存后重试）')
      /* 本机的身份要是向别的控制面登记的，先清除身份与票据——令牌只能发给登记它的那个地址 */
      const identity = this.enforceIdentityOrigin(parsed.origin)
      if (!identity.ok) return this.hostConfigError(identity.err)
      channel = this.identityStore === 'keystore'
      if (channel) {
        /* 票据只能交给为它签发票据的那个控制面（它的归属记在关键资产存储里） */
        const ticket = this.enforceTicketOrigin(parsed.origin)
        if (!ticket.ok) return this.hostConfigError(ticket.err)
      } else if (fsExists(path.join(this.dir, 'ticket')) && !this.armTicketNote(parsed.origin)) {
        /* 带着票据拉起之前，先记下这张票据是给现在配置的控制面的：之后改了地址，没用过的票据才能按记录清除 */
        return this.hostConfigError(NOTE_WRITE_FAILED)
      }
      this.spawnOrigin = parsed.origin
      args = this.buildArgs(channel)
    }
    if (this.restartTimer) { clearTimeout(this.restartTimer); this.restartTimer = null; this.restartAt = '' }
    this.stopping = false
    if (explicit) {
      /* 用户点了「启动 / 重启」：算新的一次开始——手动停止的记录去掉，连续无响应的次数从头算 */
      this.stoppedByUser = false
      this.stoppedManually = false
      this.hangStopped = undefined
      this.hangCount = 0
      this.rememberStop(false)
    }
    this.configError = ''
    this.stderrBuf = ''
    this.needTicketReason = ''
    this.runSource = this.cfg.source === 'github' ? 'github' : 'control'
    if (this.runSource === 'github') this.ghRun = emptyGithubRunState()
    ptyDebugLog('runner', `start: ${this.binary} ${args.join(' ')}`)
    let child: ChildProcess
    try {
      /* 环境从零给：runner 只需要 PATH；OHPCD_RUNNER_* 一个都不从宿主继承（票据走文件，或者经身份通道）。
         工作目录放在 runner 自己的数据目录里：它要是往相对路径写东西，不会落到别处。
         身份通道方式多要一条标准流：系统把它做成一对套接字，一端是 runner 的 3 号描述符，
         另一端留在主进程手里（子进程拿不到这一端），身份通道就走这一对 */
      child = spawn(this.binary, args, {
        cwd: this.dir,
        stdio: channel ? ['ignore', 'pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
        env: runnerEnv(this.dir),
      })
    } catch (e) {
      this.spawnError = '无法启动内嵌的 ohpcd-runner：' + String(e).slice(0, 200)
      return { ok: false, err: this.spawnError }
    }
    this.child = child
    this.channel = null
    /* 卡死检测从收到第一条心跳开始计时：不发心跳的 Runner 不会被当成无响应 */
    this.hbSeen = false
    this.hbLastMs = 0
    this.hbIntervalMs = 0
    this.hbOverdueMs = 0
    if (this.hbTimer) clearInterval(this.hbTimer)
    this.hbTimer = setInterval(() => this.checkHeartbeat(), runnerHangTimings.checkMs)
    this.hbTimer.unref?.()
    if (channel && child.stdio[3]) {
      this.channel = new IdentityChannel(child.stdio[3] as unknown as ChannelSock, this.channelOps(), (line) => ptyDebugLog('runner', line))
    }
    this.startedAt = new Date().toISOString()
    this.startedMs = Date.now()
    let spawned = false
    child.once('spawn', () => { spawned = true; this.spawnError = '' })
    let pending = ''
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (text: string) => {
      pending += text
      let nl = pending.indexOf('\n')
      while (nl >= 0) {
        const line = pending.slice(0, nl).trim()
        pending = pending.slice(nl + 1)
        if (line) this.onEvent(line)
        nl = pending.indexOf('\n')
      }
      if (pending.length > MAX_EVENT_LINE) pending = ''
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (text: string) => {
      /* 正常情况下日志走 --log-file；stderr 只会有启动期（配置错误等）的几行，留尾部备查 */
      this.stderrBuf = (this.stderrBuf + text).slice(-4000)
    })
    child.on('error', (e) => {
      ptyDebugLog('runner', 'spawn error: ' + String(e))
      /* 进程没起来时 exit 事件不一定有：这里就按失败退出处理，否则状态会一直显示「运行中」。
         起来之后再出的 error（比如发停止信号失败）不算，交给 exit 事件 */
      if (spawned || this.child !== child) return
      this.spawnError = '无法启动内嵌的 ohpcd-runner：' + String((e as NodeJS.ErrnoException).code || e).slice(0, 200)
      this.onExit(-1, null)
    })
    child.on('exit', (code, signal) => { if (this.child === child) this.onExit(code, signal) })
    return { ok: true }
  }

  private onEvent(line: string): void {
    let ev: RunnerEvent
    try { ev = JSON.parse(line) as RunnerEvent } catch { return }
    /* 心跳只用来判断 Runner 还有没有响应：不进事件列表（每 30 秒一条，会把它刷满） */
    if (ev.event === 'heartbeat') { this.onHeartbeat(ev); return }
    this.lastEvent = ev
    this.events.push(ev)
    if (this.events.length > 60) this.events.shift()
    if (ev.worker_id) this.workerId = ev.worker_id
    if (ev.event === 'task_started' && ev.task_id) this.runningTasks.add(ev.task_id)
    if (ev.event === 'task_finished' && ev.task_id) this.runningTasks.delete(ev.task_id)
    if (ev.event === 'registered') {
      this.noteRegistration(ev)
      /* 票据是一次性的：登记成功就把它从关键资产存储里拿掉（文件方式下由 Runner 自己删文件） */
      if (this.identityStore === 'keystore') {
        try { this.dropTicketStore() } catch (e) { ptyDebugLog('runner', 'used ticket not removed: ' + String(e).slice(0, 160)) }
      }
    }
    if (ev.event === 'ready') this.channelBroken = false
    if (ev.event === 'seal_unavailable' && ev.task_id) {
      this.sealNote = { taskId: ev.task_id, step: ev.step || '', reason: ev.reason || '', at: ev.at }
    }
    /* 连不上控制面：连续失败满 30 秒时 Runner 报一次（之后一直失败也不再报），恢复时再报一次。
       面板上的「从几点开始」按报出来的时刻算（失败开始于它之前的 30 秒以内）。报错原文是请求方法、路径与网络原因，不含凭据 */
    if (ev.event === 'control_unreachable') this.controlDown = { since: ev.at, attempts: ev.attempts || 0, error: (ev.error || '').slice(0, 300) }
    if (ev.event === 'control_reachable') this.controlDown = undefined
    /* 清理未完成（内嵌的 Runner 0.0.3 起）：任务结束时或启动清扫时有目录没能删掉，Runner 报 cleanup_pending，这期间工位不接新任务；
       名单上的目录全部清掉或挪到一边（名单清空）时报 cleanup_finished。目录与原因是 Runner 报出来的系统路径与系统报的错，不含凭据 */
    if (ev.event === 'cleanup_pending') {
      this.cleanupPending = {
        path: String(ev.path || '').slice(0, 500), cleanError: String(ev.clean_error || '').slice(0, 300),
        ...(ev.task_id ? { taskId: ev.task_id } : {}), at: ev.at,
      }
    }
    if (ev.event === 'cleanup_finished') this.cleanupPending = undefined
    /* 名单上的一个目录再清 3 轮仍删不掉：Runner 把它改名挪到一边（内嵌的 Runner 0.0.3 起）。挪走的目录记下来给界面看
       （它还在盘上、占着磁盘，要人自己删）。「清理未完成」不由这一个事件结束：名单上可能还有别的目录，等 Runner 报 cleanup_finished；
       提示里原先写的那个目录已经挪走了，不再写它 */
    if (ev.event === 'cleanup_set_aside') {
      const movedFrom = String(ev.path || '').slice(0, 500)
      this.cleanupSetAside = {
        path: movedFrom, movedTo: String(ev.moved_to || '').slice(0, 500), cleanError: String(ev.clean_error || '').slice(0, 300),
        ...(ev.task_id ? { taskId: ev.task_id } : {}), at: ev.at,
      }
      if (this.cleanupPending && this.cleanupPending.path === movedFrom) {
        this.cleanupPending = { path: '', cleanError: '', ...(this.cleanupPending.taskId ? { taskId: this.cleanupPending.taskId } : {}), at: this.cleanupPending.at }
      }
    }
    /* GitHub 来源：连不连得上 GitHub、正在执行哪个作业、上一个作业的结论，由事件推出来（映射在 runner-github.ts） */
    if (this.runSource === 'github') this.ghRun = reduceGithubEvent(this.ghRun, ev)
    /* 一行一条，不带任何敏感值（事件里本来就没有） */
    ptyDebugLog('runner', `event ${ev.event}${ev.task_id ? ' task=' + ev.task_id.slice(0, 8) : ''}${ev.job_name ? ' job=' + ev.job_name.slice(0, 60) : ''}${ev.outcome ? ' outcome=' + ev.outcome : ''}${ev.conclusion ? ' conclusion=' + ev.conclusion : ''}${ev.error ? ' error=' + ev.error.slice(0, 200) : ''}${ev.attempts ? ' attempts=' + ev.attempts : ''}${ev.failed_for ? ' failed_for=' + ev.failed_for : ''}${ev.cleaned === false ? ' cleaned=false' : ''}${ev.clean_error ? ' clean_error=' + ev.clean_error.slice(0, 200) : ''}`)
  }

  private onExit(code: number | null, signal: string | null): void {
    /* 这一次结束是不是应用发起的停止：先记下来（下面会把「因无响应重启」的标记清掉），界面按它写「最近退出」的原因 */
    const byApp = this.hangRestarting ? 'unresponsive' as const : this.stopping ? 'stopping' as const : undefined
    this.child = null
    this.channel = null
    this.runningTasks.clear()
    /* 心跳的计时是这一次运行里的事 */
    if (this.hbTimer) { clearInterval(this.hbTimer); this.hbTimer = null }
    this.hbSeen = false
    this.hbOverdueMs = 0
    this.hangRestarting = false
    /* 连不连得上控制面、有没有目录没清掉或被挪到一边，是这一次运行里的事：下一次拉起之后重新算
       （下一次启动时 Runner 会清扫上一次留下的目录，删不掉会再报 cleanup_pending） */
    this.controlDown = undefined
    this.cleanupPending = undefined
    this.cleanupSetAside = undefined
    this.lastExit = { code, signal, at: new Date().toISOString(), ...(byApp ? { byApp } : {}) }
    /* 稳定运行过一阵再退出的，不算连续失败：下一次的退避从头算 */
    const ranMs = this.startedMs ? Date.now() - this.startedMs : 0
    if (ranMs >= STABLE_RUN_MS) this.restarts = 0
    ptyDebugLog('runner', `exited code=${code} signal=${signal || '-'} ranMs=${ranMs} restarts=${this.restarts}${this.stderrBuf ? ' stderr=' + this.stderrBuf.slice(-600).replace(/\n/g, ' | ') : ''}`)
    if (this.stopping) return
    /* GitHub 来源的退出码另有一套意思：已停止、需要重新登记、配置不对时不重启；其余落到下面按退避重新拉起 */
    if (this.runSource === 'github' && this.onGithubExit(code)) return
    if (code === EXIT_NEED_TICKET) {
      /* 要票据：不重启。ticket 文件变了 onTicketChanged 会再拉；顺带问清这次为什么要 */
      this.restartAt = ''
      this.needTicketReason = ''
      ptyDebugLog('runner', 'waiting for ticket file (exit 5)')
      /* 身份已经不在了（过期、被吊销后 Runner 自己清掉的）：记录里的工位编号与主机名一并去掉 */
      if (!this.hasIdentity()) this.dropIdentityIds()
      /* 关键资产存储方式下票据有没有以里面的为准（登记成功时已经删掉） */
      if (this.identityStore === 'keystore') {
        try { this.ticketHeld = this.readTicket() !== null } catch { /* 读不出来：保持原样 */ }
      }
      this.probeNeedReason()
      return
    }
    if (code === EXIT_CONFIG_ERROR) {
      /* 配置错误（如非回环地址的明文 http 被拒）：重试不会变好。把 Runner 的报错留给用户看 */
      this.restartAt = ''
      this.configError = this.stderrBuf.trim().split('\n').filter(Boolean).slice(-3).join(' | ') || 'Runner 以配置错误退出（退出码 4），详见日志'
      ptyDebugLog('runner', 'config error (exit 4), not retrying: ' + this.configError.slice(0, 300))
      return
    }
    if (code === EXIT_CHANNEL_CLOSED && !this.stopping) {
      /* 身份通道断了：只有主进程这一端的套接字关掉才会发生（停止 Runner 时不算）。记下来给界面看，
         按退避重新拉起——拉起时会重新建一条通道 */
      this.channelBroken = true
      ptyDebugLog('runner', 'identity channel closed while the runner was running (exit 6)')
    }
    const delay = this.restarts >= RESTART_SLOW_AFTER ? RESTART_SLOW_MS : Math.min(5000 * 2 ** this.restarts, 60000)
    this.restarts++
    this.restartAt = new Date(Date.now() + delay).toISOString()
    ptyDebugLog('runner', `restart in ${delay}ms`)
    this.restartTimer = setTimeout(() => { this.restartTimer = null; this.start() }, delay)
  }

  /** 收到一条心跳：记下时刻与 Runner 报的间隔。判定无响应之后心跳又回来了（比如电脑刚从睡眠里醒来），无响应的状态随之解除 */
  private onHeartbeat(ev: RunnerEvent): void {
    const now = Date.now()
    const interval = Number(ev.interval_ms)
    if (!this.hbSeen) ptyDebugLog('runner', `heartbeat: first one${Number.isInteger(interval) && interval > 0 ? `, interval ${interval}ms` : ''}`)
    if (this.hbOverdueMs) {
      ptyDebugLog('runner', `heartbeat resumed after ${Math.round((now - this.hbLastMs) / 1000)}s without one`)
      this.hbOverdueMs = 0
    }
    this.hbSeen = true
    this.hbLastMs = now
    if (Number.isInteger(interval) && interval > 0) this.hbIntervalMs = Math.min(interval, 300000)
  }

  /** 多久没有心跳算无响应；判定之后的宽限 */
  private silentLimitMs(): number {
    return Math.max(runnerHangTimings.silentMs, 3 * this.hbIntervalMs)
  }

  /** 判定无响应之后的宽限：至少要有一个心跳间隔那么长 */
  private graceMs(): number {
    return Math.max(runnerHangTimings.graceMs, this.hbIntervalMs)
  }

  /** 每隔一段时间看一次：收到过心跳之后太久没有下一条就是无响应。先等一段宽限（电脑睡眠、唤醒之后会有一段没有心跳），
      还没有心跳才重启 Runner；连续到 runnerHangTimings.maxCount 次就不再自动重启，停下来等人处理 */
  private checkHeartbeat(): void {
    if (!this.child || !this.hbSeen || this.stopping || this.hangRestarting) return
    const now = Date.now()
    /* 上一次无响应重启之后心跳正常持续了够久：连续的次数从头算 */
    if (this.hangCount && now - this.hangAtMs >= runnerHangTimings.stableMs && now - this.hbLastMs < this.silentLimitMs()) this.hangCount = 0
    const silent = now - this.hbLastMs
    if (silent < this.silentLimitMs()) return
    if (!this.hbOverdueMs) {
      this.hbOverdueMs = now
      ptyDebugLog('runner', `no heartbeat for ${Math.round(silent / 1000)}s (limit ${Math.round(this.silentLimitMs() / 1000)}s): waiting ${Math.round(this.graceMs() / 1000)}s more before restarting`)
      return
    }
    if (now - this.hbOverdueMs < this.graceMs()) return
    void this.restartForHang()
  }

  /** 宽限过了还没有心跳。这是主进程自己的判断，记成一条 heartbeat_lost 事件给界面看；Runner 正在执行的作业随它一起中断，
      控制面等不到结果会重新排队 */
  private async restartForHang(): Promise<void> {
    const silentMs = Date.now() - this.hbLastMs
    this.hangCount++
    const count = this.hangCount
    const restarted = count < runnerHangTimings.maxCount
    const lost: RunnerEvent = { event: 'heartbeat_lost', at: new Date().toISOString(), silent_ms: silentMs, hang_count: count, restarted }
    this.events.push(lost)
    if (this.events.length > 60) this.events.shift()
    this.lastEvent = lost
    this.hangRestarting = true
    this.hangAtMs = Date.now()
    /* 卡住的进程连停止信号都不会处理：等一小段，没退出就强杀。强杀之后退出事件要是不来，到时间也照常往下走 */
    const gone = Promise.race([this.stop(runnerHangTimings.stopMs), new Promise<void>((resolve) => { setTimeout(resolve, runnerHangTimings.stopMs + 5000).unref?.() })])
    if (!restarted) {
      this.hangStopped = { count, windowMs: runnerHangTimings.stableMs }
      ptyDebugLog('runner', `runner unresponsive for ${Math.round(silentMs / 1000)}s, ${count} times in a row: not restarting`)
      await gone
      return
    }
    ptyDebugLog('runner', `runner unresponsive for ${Math.round(silentMs / 1000)}s: restarting (${count} of at most ${runnerHangTimings.maxCount - 1})`)
    await gone
    this.hangRestarting = false
    if (this.stoppedByUser || this.hangStopped || !this.cfg?.enabled) return
    this.start()
  }

  /** 把「用户手动停了 Runner」记进配置文件（stopped = false 是去掉这条记录）：重新打开应用之后仍保持停止。
      写的是配置文件现在的内容加上这一项，不改别的；内存里的配置也同步改这一项，文件监视不会把它当成一次改配置 */
  private rememberStop(stopped: boolean): void {
    if (!this.cfg) return
    const cur = this.loadConfig()
    if (!cur || (cur.userStopped === true) === stopped) return
    const next: RunnerConfig = { ...cur }
    delete next.userStopped
    if (stopped) next.userStopped = true
    try {
      writeFileAtomic(path.join(this.dir, 'config.json'), JSON.stringify(next, null, 2) + '\n', 0o600)
    } catch (e) {
      ptyDebugLog('runner', 'cannot record the manual stop in config.json: ' + String(e).slice(0, 200))
      return
    }
    const memory: RunnerConfig = { ...this.cfg }
    delete memory.userStopped
    if (stopped) memory.userStopped = true
    this.cfg = memory
    ptyDebugLog('runner', `manual stop ${stopped ? 'recorded in' : 'removed from'} config.json`)
  }

  /** 本机有没有 GitHub 登记：只看登记文件在不在（不读内容——里面有长期私钥） */
  private githubRegistered(): boolean {
    return fileState(githubDirs(this.dir).credential) === 'ok'
  }

  /** GitHub 来源用的目录与登记状态（应用启动时）：目录按 0700 建好；
      上一次登记命令被强行结束时会留下登记令牌的临时文件，删掉 */
  private initGithub(): void {
    try {
      const d = githubDirs(this.dir, this.workRoot())
      ensureGithubDirs(d)
      removeGithubTokenFile(d)
      this.ghRegistered = this.githubRegistered()
    } catch (e) {
      ptyDebugLog('runner', 'github source init failed: ' + String(e).slice(0, 200))
    }
  }

  /** GitHub 来源的 Runner 自己退出之后（宿主停下来的时候不会走到这里）：按退出码决定要不要重新拉起。
      返回 true = 已经处理完，不重新拉起 */
  private onGithubExit(code: number | null): boolean {
    const action = githubExitAction(code, this.stderrBuf)
    this.restartAt = ''
    if (action === 'stopped') {
      /* 已停止：正在执行的作业按取消收场、结果报上去之后才退出。不自动重启，界面按「已停止」显示 */
      this.stoppedByUser = true
      ptyDebugLog('runner', 'github run stopped (exit 0), not restarting')
      return true
    }
    if (action === 'usage' || action === 'config') {
      /* 用法错误，或输入与本地环境不对（状态目录里没有登记、登记文件不能用、进程设不成不可转储）：重试不会变好。
         把 Runner 的报错留给用户看（标准错误的尾部经过处理，不含路径与凭据） */
      this.configError = scrubGithubError(this.stderrBuf) || `Runner 以配置错误退出（退出码 ${code ?? '?'}），详见日志`
      this.ghRegistered = this.githubRegistered()
      ptyDebugLog('runner', `github run exited: ${action} (code ${code}), not retrying`)
      return true
    }
    if (action === 're-register') {
      /* GitHub 不再接受这份登记（在仓库里被删除、登记被吊销、版本被拒绝）：要移除登记后重新登记，不自动重启 */
      this.ghReRegister = scrubGithubError(this.stderrBuf) || 'GitHub 不再接受这个 runner 的登记'
      ptyDebugLog('runner', 'github run: registration no longer accepted by GitHub, not restarting')
      return true
    }
    return false
  }

  /**
   * 向 GitHub 登记（设置页「登记」）。token 是用户粘贴的登记令牌：写成一个权限 0600 的临时文件，交给 Runner 的
   * github register（令牌不进命令行参数、不进运行记录、不进日志），登记命令结束后无论成败都删掉这个文件。
   * 返回给页面的只有成败、处理过的报错与 runner 的名字。
   */
  async githubRegister(token: unknown): Promise<RunnerGithubOpResult> {
    if (this.ghRegistering) return { ok: false, err: '正在登记，请稍候' }
    const v = validateGithubToken(token)
    if (!v.ok) return { ok: false, err: v.err }
    if (this.cfg?.source !== 'github') return { ok: false, err: '先把任务来源选为「GitHub 仓库」并保存配置' }
    const g = this.cfg.github
    if (!g?.repo || !g.name) return { ok: false, err: '先填好仓库地址和 Runner 名字并保存配置' }
    if (!this.binary) return { ok: false, err: this.binaryMissing || '内嵌的 ohpcd-runner 不在 bundle 里（tools/embed-runner.js）' }
    this.ghRegistered = this.githubRegistered()
    if (this.ghRegistered) return { ok: false, err: '已经登记过。要换一份登记，先移除现在的登记' }
    const d = githubDirs(this.dir, this.workRoot())
    this.ghRegistering = true
    let result: RunnerGithubOpResult
    let written = false
    try {
      ensureGithubDirs(d)
      writeGithubTokenFile(d, v.token)
      written = true
      /* 运行记录里只写令牌的长度 */
      ptyDebugLog('runner', `github register: repo=${g.repo} name=${g.name} token=${v.token.length} chars`)
      const r = await this.runOnce(githubRegisterArgs(d, g), false, null, 150000)
      this.ghRegistered = this.githubRegistered()
      if (r.code === 0 && this.ghRegistered) {
        ptyDebugLog('runner', 'github register: registered')
        result = { ok: true, name: g.name }
        /* 已经启用：登记之后接着启动。登记是用户显式做的，算新的一次开始（之前因「GitHub 不再接受这份登记」停下的也算） */
        this.ghReRegister = ''
        if (this.cfg.enabled) void this.start(true)
      } else {
        const detail = scrubGithubError(r.errOut || r.out, v.token)
        ptyDebugLog('runner', `github register failed: code=${r.code}${detail ? ' ' + detail : ''}`)
        result = { ok: false, err: detail || `登记没有成功（退出码 ${r.code ?? '?'}），详见日志` }
      }
    } catch (e) {
      result = { ok: false, err: '登记没有完成：' + scrubGithubError(String((e as Error)?.message || e), v.token) }
      ptyDebugLog('runner', 'github register failed: ' + result.err)
    } finally {
      if (written && !removeGithubTokenFile(d)) {
        /* 令牌文件没能删除：令牌在一小时内还能用来登记，必须让用户知道 */
        ptyDebugLog('runner', 'github register: token file could not be removed')
        result = { ok: false, err: '登记令牌的临时文件没能删除（令牌在一小时内还能用来登记）：请重启应用，到应用数据目录的 runner-github 下删掉 register-token' }
      }
      this.ghRegistering = false
    }
    return result
  }

  /** 移除本机的 GitHub 登记（设置页「移除登记」）。GitHub 来源的 Runner 正在运行时先停下来（正在执行的作业按取消收场）。
      GitHub 上那条登记还在：界面提示到仓库的 Runners 页面删除 */
  async githubForget(): Promise<RunnerGithubOpResult> {
    if (this.child && this.runSource === 'github') await this.userStop()
    if (!this.binary) return { ok: false, err: this.binaryMissing || '内嵌的 ohpcd-runner 不在 bundle 里（tools/embed-runner.js）' }
    const d = githubDirs(this.dir, this.workRoot())
    /* Runner 的输出里带着被移除的 runner 名字（本来就没有登记时没有这一项）；输出不是 JSON 时只是不带名字 */
    let out = ''
    try {
      ensureGithubDirs(d)
      const r = await this.runOnce(githubForgetArgs(d), false, null, 15000)
      out = r.out
      this.ghRegistered = this.githubRegistered()
      if (r.code !== 0 || this.ghRegistered) {
        const detail = scrubGithubError(r.errOut || r.out)
        ptyDebugLog('runner', `github forget failed: code=${r.code}${detail ? ' ' + detail : ''}`)
        return { ok: false, err: detail || `移除登记没有完成（退出码 ${r.code ?? '?'}），详见日志` }
      }
    } catch (e) {
      return { ok: false, err: '移除登记没有完成：' + scrubGithubError(String((e as Error)?.message || e)) }
    }
    this.ghReRegister = ''
    ptyDebugLog('runner', 'github registration removed via panel')
    let removed = ''
    try {
      const j = JSON.parse(out) as { removed?: unknown }
      if (typeof j.removed === 'string') removed = j.removed
    } catch { /* 不带名字 */ }
    return { ok: true, removed: removed || undefined }
  }

  private onConfigChanged(): void {
    const next = this.loadConfig()
    const before = JSON.stringify(this.cfg)
    if (JSON.stringify(next) === before) return
    /* 换了任务来源：上一个来源留下的事件不再算数（界面上的「上一次作业」「最近结束」不再显示另一个来源的作业）。
       同一个来源里重新拉起、改地址时事件留着，上一个作业的结束事件还在 */
    if ((this.cfg?.source === 'github') !== (next?.source === 'github')) this.events = []
    const prev = this.cfg
    this.cfg = next
    /* 改了设置就按新的设置重新运行：「多次无响应」的停止与连续的次数随之清除 */
    this.hangStopped = undefined
    this.hangCount = 0
    /* 用户手动停的 Runner 不因为改设置而重新运行（重新打开应用也保持停止）；点「启动」、重新打开启用开关才再运行。
       配置文件里记的「用户停止」与内存里的不一样时（启用开关重新打开了，或者有人直接改了文件）以文件为准 */
    if ((prev?.userStopped === true) !== (next?.userStopped === true)) {
      this.stoppedByUser = next?.userStopped === true
      this.stoppedManually = this.stoppedByUser
    }
    if (!this.binary && next?.binary) this.binary = this.findBinary()
    ptyDebugLog('runner', 'config.json changed: enabled=' + String(next?.enabled))
    /* 停下来之后马上按新地址核对一次身份归属，不等下一次拉起：停用状态下也会改地址。
       核对完之后录入的票据，一定是给新地址的（否则启用时会连同原登记一起被清除） */
    const settled = (): void => { this.restarts = 0; this.settleIdentity() }
    if (!next?.enabled) { void this.stop().then(settled); return }
    /* 只有用户手动停的才这样；GitHub 来源的 Runner 自己停下之后改了设置，仍按新的设置重新运行 */
    if (this.stoppedByUser && this.stoppedManually) { settled(); return }
    this.stoppedByUser = false
    /* 改了连接参数必须重启才生效；runner 自己会判断身份是否还有效 */
    void this.stop().then(() => { settled(); this.start() })
  }

  private onTicketChanged(): void {
    const file = path.join(this.dir, 'ticket')
    if (this.identityStore === 'keystore') {
      /* 票据在关键资产存储里。数据目录里要是出现了票据文件（直接放进来的），迁进去、删掉文件 */
      if (fsExists(file) && !this.child && !this.adoptTicketFile()) return
      if (!this.ticketHeld) return
    } else {
      if (!fsExists(file)) return
      /* 先记下这张票据是给现在配置的控制面的（停用状态下也会录入票据，这时还不拉起） */
      if (!this.child && !this.armTicketNote(this.configuredOrigin())) {
        this.configError = NOTE_WRITE_FAILED
        return
      }
    }
    /* 有票据文件就（重新）拉起；票据无效的话 runner 会再以 5 退出并继续等 */
    if (!this.cfg?.enabled || this.child || this.restartTimer) return
    ptyDebugLog('runner', 'ticket file changed: starting runner')
    this.restarts = 0
    this.start(true)
  }

  /** 停下 Runner：先发停止信号（它会把手里的作业按取消收场、报出结果），过了 graceMs 还没退出就强杀 */
  stop(graceMs = STOP_GRACE_MS): Promise<void> {
    if (this.stopPromise) return this.stopPromise
    if (this.restartTimer) { clearTimeout(this.restartTimer); this.restartTimer = null; this.restartAt = '' }
    const child = this.child
    if (!child) return Promise.resolve()
    this.stopping = true
    this.stopPromise = new Promise<void>((resolve) => {
      let done = false
      const finish = () => { if (!done) { done = true; this.stopPromise = null; resolve() } }
      const killer = setTimeout(() => { try { child.kill('SIGKILL') } catch { /* 已退出 */ } }, graceMs)
      child.once('exit', () => { clearTimeout(killer); finish() })
      try { child.kill('SIGTERM') } catch { clearTimeout(killer); finish() }
    })
    return this.stopPromise
  }

  /** 用户显式停止：停住不自动重启（onExit 因 stopping 不会排重启；stoppedByUser 让状态机显示「已停止」），
      并把这次停止记进配置：重新打开应用之后仍保持停止 */
  userStop(): Promise<void> {
    this.stoppedByUser = true
    this.stoppedManually = true
    this.rememberStop(true)
    return this.stop()
  }

  /** 已装工具链（能力建议用）：usr/local/<name> 目录名 + harmonybrew；纯 fs、60s 缓存 */
  private installedToolchains(): string[] {
    const now = Date.now()
    if (this.toolchains && now - this.toolchainsAt < 60000) return this.toolchains
    const names: string[] = []
    try {
      const home = dvHome(app.getPath('userData')).home || '/storage/Users/currentUser'
      if (fsExists(path.join(home, '.harmonybrew', 'bin'))) names.push('brew')
      const roots = path.join(home, 'usr', 'local')
      for (const name of fs.readdirSync(roots)) {
        if (fsExists(path.join(roots, name, 'current'))) names.push(name)
      }
    } catch { /* 没装过 */ }
    this.toolchains = names
    this.toolchainsAt = now
    return names
  }

  status(): RunnerStatus {
    const s: RunnerStatus = {
      available: isOhos() && !!this.binary && this.selfCheck !== false,
      selfCheck: this.selfCheck,
      dir: this.dir,
      enabled: !!this.cfg?.enabled,
      running: !!this.child,
      waitingTicket: !!this.cfg?.enabled && !this.child && this.lastExit?.code === EXIT_NEED_TICKET,
      restarts: this.restarts,
      runningTasks: [...this.runningTasks],
      stderrTail: this.stderrBuf.slice(-800),
      ticket: this.ticketState(),
      identityStore: this.identityStore,
      events: this.events.slice(-30),
      stopped: this.stoppedByUser,
      installedToolchains: this.installedToolchains(),
      github: this.githubStatus(),
    }
    if (this.identityStoreNote) s.identityStoreNote = this.identityStoreNote
    if (this.stoppedByUser && this.stoppedManually) s.stoppedRemembered = true
    if (this.hangStopped) s.hangStopped = this.hangStopped
    if (this.hbOverdueMs && this.child) {
      s.unresponsive = {
        since: new Date(this.hbLastMs).toISOString(), seconds: Math.max(0, Math.round((Date.now() - this.hbLastMs) / 1000)),
        count: this.hangCount + (this.hangRestarting ? 0 : 1), restarting: this.hangRestarting && !this.hangStopped,
        final: this.hangCount + (this.hangRestarting ? 0 : 1) >= runnerHangTimings.maxCount,
      }
    }
    if (this.channelBroken) s.channelBroken = true
    if (this.sealNote) s.sealUnavailable = this.sealNote
    if (this.controlDown) s.controlUnreachable = this.controlDown
    if (this.cleanupPending) s.cleanupPending = this.cleanupPending
    if (this.cleanupSetAside) s.cleanupSetAside = this.cleanupSetAside
    if (this.isolation) s.isolation = this.isolation
    if (this.configError) s.configError = this.configError
    if (this.spawnError) s.spawnError = this.spawnError
    const url = this.cfg?.url || ''
    if (/^http:\/\//i.test(url)) s.insecureHttp = true
    /* 登记用的主机名：配置里填的优先（下次启动就按它登记）；没填时依次看本次会话的登记事件、
       状态文件里登记时记下的值（应用重启后 Runner 沿用已有身份，不会再发登记事件） */
    const evHost = [...this.events].reverse().find((e) => e.event === 'registered' && e.hostname)?.hostname
    /* 工位编号与主机名取自不含令牌的登记记录（应用重启后 Runner 沿用已有身份，不会再发登记事件），
       不去读带令牌的身份文件 */
    const note = this.identityNote()
    const host = this.cfg?.hostname || evHost || note?.hostname
    if (host) s.effectiveHostname = host
    const workerId = this.workerId || note?.workerId
    if (workerId) s.workerId = workerId
    /* 这份身份向哪个控制面登记的；等票据时把来龙去脉放在「需要票据的原因」前面 */
    if (note) s.registeredOrigin = note.origin
    if (s.waitingTicket) {
      const runnerSays = this.needTicketReason ? `。Runner 的说明：${this.needTicketReason}` : ''
      if (note?.unverifiable) {
        s.needTicketReason = '本机原来的登记无法确认是在哪个控制面做的（旧版本登记的，或者登记记录丢失），已经清除；需要用现在配置的控制面签发的票据重新登记' + runnerSays
      } else if (note?.clearedFrom && note.clearedFrom !== note.origin) {
        s.needTicketReason = `控制面地址已从 ${note.clearedFrom} 改为 ${note.origin}，原登记已清除，需要用新控制面签发的票据重新登记` + runnerSays
      } else if (this.needTicketReason) {
        s.needTicketReason = this.needTicketReason
      }
    }
    if (this.restartTimer && this.restartAt) s.restartAt = this.restartAt
    if (!isOhos()) s.reason = '仅鸿蒙支持'
    else if (!this.binary) {
      s.reason = this.binaryMissing || '内嵌的 ohpcd-runner 不在 bundle 里'
      /* 没有程序就无从自检：给页面的状态按「自检不通过、原因见下」写，免得界面一直显示「自检中」 */
      s.selfCheck = false
      s.selfCheckReason = s.reason
    } else if (this.selfCheck === false) s.reason = this.selfCheckReason
    if (this.selfCheckReason) s.selfCheckReason = this.selfCheckReason
    if (this.binary) s.binary = this.binary
    if (this.version) s.version = this.version
    if (this.cfg) s.config = this.cfg
    if (this.child?.pid) s.pid = this.child.pid
    if (this.startedAt) s.startedAt = this.startedAt
    if (this.lastExit) s.lastExit = this.lastExit
    if (this.lastEvent) s.lastEvent = this.lastEvent
    return s
  }

  /** 给页面的状态：去掉二进制的路径、进程号、stderr 尾部，配置只留页面用得上的字段。
      目录只给两个位置（作业工作目录、应用数据目录下的 Runner 目录），页面上要分别写明 */
  statusForPanel(): RunnerPanelStatus {
    const { dir, binary, pid, stderrTail, config, ...rest } = this.status()
    return { ...rest, config: publicConfig(config), locations: this.locations() }
  }

  /** GitHub 任务来源的情况。「连不上」「正在执行的作业」只在这份登记的 Runner 运行期间才有；
      Runner 名字的缺省值优先用控制面来源填过的工位名（例如 polaris-1897） */
  private githubStatus(): RunnerGithubStatus {
    const gh = this.ghRun
    const out: RunnerGithubStatus = {
      registered: this.ghRegistered,
      suggestedName: this.cfg?.github?.name || this.cfg?.hostname || defaultGithubName(osHostname() + '\n' + app.getPath('home')),
      ready: this.runSource === 'github' && !!this.child && gh.ready,
    }
    if (this.runSource === 'github' && this.child) {
      if (this.runningTasks.size && gh.jobName) out.jobName = gh.jobName
      if (gh.unreachable) out.unreachable = gh.unreachable
    }
    if (this.ghReRegister) out.reRegister = this.ghReRegister
    if (gh.lastJob) out.lastJob = gh.lastJob
    return out
  }

  /** 票据文件在不在（0 字节视为没有）；只看 mtime，内容永不读出（R3） */
  private ticketState(): { present: boolean; at?: string } {
    if (this.identityStore === 'keystore') return this.ticketHeld ? { present: true, at: this.ticketAt || undefined } : { present: false }
    try {
      const st = fs.statSync(path.join(this.dir, 'ticket'))
      if (st.size > 0) return { present: true, at: st.mtime.toISOString() }
    } catch { /* 没有票据文件 */ }
    return { present: false }
  }

  /** 「这份身份向哪个控制面登记」的记录（不含密钥）；没有或坏了都当没有 */
  private identityNote(): IdentityNote | null {
    const note = readJson<IdentityNote>(path.join(this.dir, IDENTITY_NOTE_FILE))
    return note && typeof note.origin === 'string' && note.origin ? note : null
  }

  /** 写登记记录；写不进去时返回 false（调用方决定要不要继续——分不清身份属于哪个控制面时不能拉起 Runner） */
  private writeIdentityNote(note: IdentityNote): boolean {
    try {
      writeFileAtomic(path.join(this.dir, IDENTITY_NOTE_FILE), JSON.stringify(note) + '\n', 0o600)
      return true
    } catch (e) {
      ptyDebugLog('runner', 'identity note write failed: ' + String(e).slice(0, 200))
      return false
    }
  }

  /** 现在配置的控制面地址（协议 + 主机 + 端口）；没有配置或者写法不合法时为空 */
  private configuredOrigin(): string {
    const parsed = parseControlPlaneUrl(this.cfg?.url || '')
    return parsed.ok ? parsed.origin : ''
  }

  /** 登记成功：把工位编号与主机名记进登记记录。地址用 Runner 这一次拉起所带的那个，不看主进程当前的配置——
      Runner 运行中改了地址时，这份身份仍然属于拉起时的那个控制面，拉起之前的核对会把它清除 */
  private noteRegistration(ev: RunnerEvent): void {
    if (!this.spawnOrigin) return
    this.writeIdentityNote({ origin: this.spawnOrigin, workerId: ev.worker_id || '', hostname: ev.hostname || '' })
  }

  /** 本机已经没有工位身份：登记记录里不再留工位编号与主机名（为什么要重新登记的说明保留） */
  private dropIdentityIds(): void {
    const note = this.identityNote()
    if (!note || (!note.workerId && !note.hostname)) return
    const next: IdentityNote = { origin: note.origin }
    if (note.clearedFrom && note.clearedFrom !== note.origin) next.clearedFrom = note.clearedFrom
    if (note.unverifiable) next.unverifiable = true
    this.writeIdentityNote(next)
    this.workerId = ''
  }

  /**
   * 有票据、还没有身份时，记下「这张票据是给现在配置的控制面的」：之后改了地址，没用过的票据才能按记录清除。
   * 记不下来时返回 false——调用方不保存票据、不拉起 Runner（之后分不清这张票据是给哪个控制面的）。
   * 已经有身份时不用记：身份的登记记录管着它。
   */
  private armTicketNote(cfgOrigin: string): boolean {
    if (!cfgOrigin || this.hasIdentity()) return true
    const note = this.identityNote()
    if (note && note.origin === cfgOrigin) return true
    return this.writeIdentityNote({ origin: cfgOrigin })
  }

  /** Runner 没有运行的时候，按现在配置的地址核对一次身份归属（应用启动时、改配置之后）。
      清不掉时把原因记下：下一次拉起之前还会核对，核对不过就不启动 */
  private settleIdentity(): void {
    if (this.child) return
    const r = this.enforceIdentityOrigin(this.configuredOrigin())
    if (!r.ok) this.configError = r.err
  }

  /**
   * 拉起之前核对身份的归属（规则在 runner-policy.ts 的 decideIdentityOrigin）。身份是向别的控制面登记的，
   * 或者没有记录、无法确认登记在哪个控制面，就在这里清除身份与尚未使用的票据：Runner 一起来就会拿这份令牌去连
   * 现在的地址，清除必须在它启动之前做完。
   * 只在 Runner 没有运行的时候调用——运行中的 Runner 续期时会把身份文件再写出来。
   */
  private enforceIdentityOrigin(cfgOrigin: string): { ok: true } | { ok: false; err: string } {
    const idFile = path.join(this.dir, IDENTITY_FILE)
    const ticketFile = path.join(this.dir, 'ticket')
    const plan = decideIdentityOrigin(this.identityNote(), this.hasIdentity(), cfgOrigin)
    if (plan.action === 'keep') return { ok: true }
    if (plan.action === 'write') {
      /* 没有身份，只是记录过时。留着没用的票据是给原来那个控制面的，不能交给新地址：清不掉就不启动 */
      if (plan.dropTicket) {
        try { fs.rmSync(ticketFile, { force: true }) } catch (e) { ptyDebugLog('runner', 'ticket clear failed: ' + String(e).slice(0, 200)) }
        /* 关键资产存储方式下票据在那里：同样清除，清不掉同样不启动 */
        let held = false
        if (this.identityStore === 'keystore') {
          try { this.dropTicketStore() } catch { /* 落到下面按「没能清除」处理 */ }
          try { held = this.readTicket() !== null } catch { held = true }
        }
        if (fsExists(ticketFile) || held) {
          const was = plan.note.clearedFrom || ''
          return { ok: false, err: was
            ? `控制面地址已从 ${was} 改为 ${cfgOrigin}，但给原来的控制面留着没用的票据没能清除；为了不让这张票据被提交到新地址，Runner 没有启动。请先清除票据再启动`
            : `给原来的控制面留着没用的票据没能清除；为了不让这张票据被提交到新地址，Runner 没有启动。请先清除票据再启动` }
        }
      }
      this.writeIdentityNote(plan.note)
      return { ok: true }
    }
    const from = plan.note.clearedFrom || ''
    ptyDebugLog('runner', from
      ? `control plane origin changed (${from} -> ${cfgOrigin}): clearing the identity registered at the old address`
      : 'identity without an origin note (registered by an older build, or the note was lost): clearing it')
    try {
      fs.rmSync(idFile, { force: true })
      fs.rmSync(ticketFile, { force: true })
      /* 关键资产存储方式下身份与票据在那里：一并清除 */
      if (this.identityStore === 'keystore') {
        this.store?.del('identity')
        this.store?.del('ticket')
        this.ticketHeld = false
      }
    } catch (e) {
      ptyDebugLog('runner', 'identity clear failed: ' + String(e).slice(0, 200))
    }
    if (fsExists(idFile) || fsExists(ticketFile) || this.keystoreIdentityHeld()) {
      return { ok: false, err: from
        ? `控制面地址已从 ${from} 改为 ${cfgOrigin}，但本机的原登记没能清除；为了让原登记的令牌不被发往新地址，Runner 没有启动。请重启应用后再试`
        : '本机有一份无法确认登记在哪个控制面的身份，但没能清除；为了让它的令牌不被发往无法确认的地址，Runner 没有启动。请重启应用后再试' }
    }
    this.workerId = ''
    this.writeIdentityNote(plan.note)
    return { ok: true }
  }

  /** 面板改配置：只收这些字段（path/taskHome/executors/binary 仍只能改文件），逐项校验后整份重写 */
  private setConfig(patch: unknown): RunnerConfigSetResult {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { ok: false, err: '参数不是对象' }
    const p = patch as Record<string, unknown>
    const cur = this.loadConfig() ?? { enabled: false, url: '' }
    const next: RunnerConfig = { ...cur }
    if ('enabled' in p) {
      if (typeof p.enabled !== 'boolean') return { ok: false, err: 'enabled 必须是布尔值' }
      next.enabled = p.enabled
    }
    if ('url' in p) {
      if (typeof p.url !== 'string') return { ok: false, err: '控制面地址必须是字符串' }
      const parsed = parseControlPlaneUrl(p.url)
      if (!parsed.ok) return { ok: false, err: parsed.err }
      /* 存用户写的写法（只去末尾的斜杠），不改成规范写法：Runner 的登记参数不该因为大小写、缺省端口这类写法差异而变 */
      next.url = p.url.trim().replace(/\/+$/, '')
    }
    if ('hostname' in p) {
      const h = typeof p.hostname === 'string' ? p.hostname.trim() : ''
      if (h && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(h)) return { ok: false, err: '工位名只能用字母数字开头，含点、下划线、连字符' }
      next.hostname = h || undefined
    }
    if ('taskTypes' in p) {
      const t = this.strList(p.taskTypes, 16)
      if (typeof t === 'string') return { ok: false, err: t }
      next.taskTypes = t.length ? t : undefined
    }
    if ('capabilities' in p) {
      const c = this.strList(p.capabilities, 32)
      if (typeof c === 'string') return { ok: false, err: c }
      next.capabilities = c.length ? c : undefined
    }
    if ('maxConcurrent' in p) {
      const m = p.maxConcurrent
      if (m !== undefined && m !== null && (!Number.isInteger(m) || (m as number) < 1 || (m as number) > 16)) return { ok: false, err: '并发数是 1–16 的整数' }
      next.maxConcurrent = (m as number) || undefined
    }
    if ('logLevel' in p) {
      const l = p.logLevel
      if (l !== undefined && l !== null && !['debug', 'info', 'warn', 'error'].includes(String(l))) return { ok: false, err: '日志级别不合法' }
      next.logLevel = (l as RunnerConfig['logLevel']) || undefined
    }
    if ('allowInsecureHttp' in p) {
      if (typeof p.allowInsecureHttp !== 'boolean') return { ok: false, err: 'allowInsecureHttp 必须是布尔值' }
      next.allowInsecureHttp = p.allowInsecureHttp || undefined
    }
    if ('source' in p) {
      if (p.source !== 'control' && p.source !== 'github') return { ok: false, err: '任务来源只能是「控制面」或「GitHub 仓库」' }
      next.source = p.source
    }
    if (p.github === undefined || p.github === null) {
      if ('github' in p) next.github = undefined
    } else {
      const g = this.githubConfigOf(p.github)
      if ('err' in g) return { ok: false, err: g.err }
      /* 登记是按仓库地址、名字与标签做的：已经登记时这三项不能改，要换先移除登记 */
      const now = cur.github
      if (this.ghRegistered && now && (g.config.repo !== now.repo || g.config.name !== now.name
        || effectiveGithubLabels(g.config.labels).join(',') !== effectiveGithubLabels(now.labels).join(','))) {
        return { ok: false, err: '已经按现在的仓库地址、名字与标签登记：要换，先移除登记' }
      }
      next.github = g.config
    }
    /* 启用之前：控制面来源要先填控制面地址；GitHub 来源要先填仓库地址和 Runner 名字 */
    if (next.enabled) {
      if (next.source === 'github') {
        if (!next.github?.repo || !next.github.name) return { ok: false, err: '启用前要先填 GitHub 仓库地址和 Runner 名字' }
      } else if (!next.url) return { ok: false, err: '启用前要先填控制面地址' }
    }
    /* 用户手动停下的记录只在启用时有意义：停用时去掉；停用之后再打开启用开关算新的一次开始，也去掉 */
    if (!next.enabled || ('enabled' in p && !cur.enabled && next.enabled)) delete next.userStopped
    /* 控制面换了（协议、主机或端口变了）而本机已有登记：原登记的令牌只对原控制面有效，不能跟着地址走。
       保存会让宿主清除原登记并要求重新登记——这件事要先问用户；带了确认标记才继续。
       没有登记记录的身份同样算「已有登记」：它不能确认是向哪个控制面登记的，同样会被清除 */
    if (next.url && originOf(next.url) !== originOf(cur.url) && this.hasIdentity() && p.acknowledgeControlPlaneChange !== true) {
      return { ok: false, code: 'control-plane-changed', err: '控制面地址与原登记所在的地址不同', from: cur.url, to: next.url }
    }
    /* 保存放行、提示前置：非回环的 http 且未放行时，Runner 启动会以退出码 4 拒绝——别等失败才让用户知道
       （回环与否在这里只是提示用的启发式；最终判定在 Runner，两边规则以 Runner 为准）。GitHub 来源不连控制面，不提示 */
    let warn: string | undefined
    if (next.source !== 'github' && /^http:\/\//i.test(next.url) && !loopbackLike(next.url)) {
      warn = next.allowInsecureHttp
        ? '明文连接已放行：控制面地址、入网票据和工位令牌在网络上不加密'
        : '控制面地址是明文 http 且不在本机，Runner 将拒绝启动；如确有必要，请打开「允许明文连接」'
    }
    try {
      writeFileAtomic(path.join(this.dir, 'config.json'), JSON.stringify(next, null, 2) + '\n', 0o600)
    } catch (e) {
      return { ok: false, err: '写 config.json 失败：' + String(e) }
    }
    ptyDebugLog('runner', `config set via panel: enabled=${String(next.enabled)} source=${next.source} url=${next.url || '-'} hostname=${next.hostname || '-'} types=${(next.taskTypes || []).join(',') || '-'} insecureHttp=${String(next.allowInsecureHttp === true)} github=${next.github ? `${next.github.repo} as ${next.github.name}` : '-'}`)
    this.onConfigChanged()
    return warn ? { ok: true, warn } : { ok: true }
  }

  /** 设置页提交的 GitHub 设置：逐项校验；仓库地址存成规范写法 */
  private githubConfigOf(v: unknown): { config: RunnerGithubConfig } | { err: string } {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { err: 'GitHub 设置必须是对象（仓库地址、Runner 名字、标签）' }
    const g = v as Record<string, unknown>
    const repo = parseGithubRepo(g.repo)
    if (!repo.ok) return { err: repo.err }
    const name = parseGithubName(g.name)
    if (!name.ok) return { err: name.err }
    const labels = parseGithubLabels(g.labels)
    if (!labels.ok) return { err: labels.err }
    return { config: { repo: repo.url, name: name.name, labels: labels.labels } }
  }

  /** 字符串数组校验：去空、去重、限长；出错返回错误文案 */
  private strList(v: unknown, cap: number): string[] | string {
    if (v === undefined || v === null) return []
    if (!Array.isArray(v)) return '该字段必须是字符串数组'
    const out: string[] = []
    for (const item of v) {
      if (typeof item !== 'string') return '该字段必须是字符串数组'
      const s = item.trim()
      if (!s) continue
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(s)) return `「${s.slice(0, 24)}」只能用字母数字开头，含点、下划线、连字符`
      if (!out.includes(s)) out.push(s)
      if (out.length > cap) return `最多 ${cap} 项`
    }
    return out
  }

  /** 录入票据：只写文件（0600），长度与时间以外的信息不出门（R3） */
  private writeTicket(text: unknown): { ok: boolean; err?: string; at?: string } {
    if (typeof text !== 'string') return { ok: false, err: '票据必须是文本' }
    const t = text.trim()
    if (!t) return { ok: false, err: '票据内容为空——粘贴后再录入' }
    if (t.length > 65536) return { ok: false, err: '票据内容过长' }
    const file = path.join(this.dir, 'ticket')
    /* 录入之前先按现在配置的地址核对一次身份归属（Runner 没有运行时）：登记在别的控制面的身份现在就清除，
       免得这张新票据在随后的启动核对时被连同原登记一起删掉 */
    this.settleIdentity()
    if (this.identityStore === 'keystore') {
      /* 票据进关键资产存储，连同它是给哪个控制面的、什么时候录入的。登记记录同样照文件方式写一份：
         没有身份时它记着「现在留着票据」，改地址时的核对与文件方式走同一条规则 */
      if (!this.armTicketNote(this.configuredOrigin())) return { ok: false, err: NOTE_WRITE_FAILED }
      const at = new Date().toISOString()
      try {
        this.writeTicketStore(this.configuredOrigin(), t, at)
      } catch (e) {
        return { ok: false, err: '票据写不进关键资产存储：' + String((e as Error)?.message || e).slice(0, 160) }
      }
      ptyDebugLog('runner', `ticket stored in the keystore: ${t.length} chars`)
      this.onTicketChanged()
      return { ok: true, at }
    }
    /* 再记下这张票据是给现在配置的控制面的；记不下来就不保存 */
    if (!this.armTicketNote(this.configuredOrigin())) return { ok: false, err: NOTE_WRITE_FAILED }
    try {
      writeFileAtomic(file, t, 0o600)
    } catch (e) {
      return { ok: false, err: '写票据文件失败：' + String(e) }
    }
    ptyDebugLog('runner', `ticket written via panel: ${t.length} chars`)
    this.onTicketChanged()
    return { ok: true, at: new Date().toISOString() }
  }

  /** 清除还没用掉的票据（换了控制面、或票据不再需要时用）；票据内容不读 */
  private clearTicket(): { ok: boolean; err?: string } {
    const file = path.join(this.dir, 'ticket')
    try {
      fs.rmSync(file, { force: true })
      fs.rmSync(file + '.tmp', { force: true })
      if (this.identityStore === 'keystore') this.dropTicketStore()
    } catch (e) {
      return { ok: false, err: '清除票据失败：' + String(e) }
    }
    ptyDebugLog('runner', 'ticket cleared via panel')
    return { ok: true }
  }

  /** runner 日志尾部（runner 写日志前已过密钥遮蔽；宿主只截尾部不整读大文件） */
  private logTail(lines: unknown): { ok: boolean; log: string; truncated: boolean } {
    const n = typeof lines === 'number' && Number.isInteger(lines) && lines > 0 ? Math.min(lines, 2000) : 200
    /* GitHub 来源的运行记录写在另一个文件里（github run --log-file），跟着当前的任务来源选 */
    const file = this.cfg?.source === 'github' ? githubDirs(this.dir).logFile : path.join(this.dir, 'logs', 'runner.log')
    let buf = ''
    try {
      const st = fs.statSync(file)
      const start = Math.max(0, st.size - 262144)
      const len = st.size - start
      if (len > 0) {
        const fd = fs.openSync(file, 'r')
        try {
          const b = Buffer.alloc(len)
          fs.readSync(fd, b, 0, len, start)
          buf = b.toString('utf8')
        } finally { fs.closeSync(fd) }
      }
    } catch {
      return { ok: false, log: '(还没有日志文件)', truncated: false }
    }
    const all = buf.split('\n')
    if (all.length > n) return { ok: true, log: all.slice(-n).join('\n'), truncated: true }
    return { ok: true, log: buf.trimEnd(), truncated: false }
  }

  /** 在系统的文件管理器里打开日志目录（跟着当前的任务来源选）。系统打不开时把原因原样交给页面，不替它猜 */
  private async openLogDir(): Promise<{ ok: boolean; error?: string }> {
    /* GitHub 来源的日志在另一个目录里（见 githubDirs），还没有日志文件时目录可能也没建 */
    const dir = this.cfg?.source === 'github' ? githubDirs(this.dir).logs : path.join(this.dir, 'logs')
    try {
      fs.mkdirSync(dir, { recursive: true })
    } catch (e) {
      return { ok: false, error: '日志目录建不出来：' + String(e) }
    }
    const err = await shell.openPath(dir)
    return err ? { ok: false, error: err } : { ok: true }
  }

  /** 作业实时记录所在的目录（跟着任务来源走：GitHub 来源的记录在它自己的状态目录里） */
  private jobsDir(): string {
    return this.cfg?.source === 'github' ? path.join(githubDirs(this.dir).state, 'jobs') : path.join(this.dir, 'state', 'jobs')
  }

  /** 读一份实时记录里从 offset 起新增的部分。任务编号只用当作文件名的那些字符，路径不出主进程 */
  private jobRead(id: unknown, offset: unknown): ({ ok: true } & JobRead) | { ok: false; error: string } {
    if (!validTaskId(id)) return { ok: false, error: '任务编号不对' }
    const from = typeof offset === 'number' && Number.isSafeInteger(offset) && offset >= 0 ? offset : 0
    return { ok: true, ...readJobFile(path.join(this.jobsDir(), id + '.ndjson'), from) }
  }

  /** 给页面的诊断文本（界面上的「复制诊断」）：状态、配置、事件、日志尾——不含票据内容与工位令牌（R3），
      也不带数据目录与二进制的路径、进程号和 stderr 尾部（与给页面的状态同一口径；stderr 尾部只进主进程的调试日志）。
      带令牌的身份文件宿主不读。配置只列页面用得上的字段，只能改文件设置的几项只提示设置了哪些 */
  private diagnostics(): string {
    const s = this.status()
    const L: string[] = []
    L.push('== OHPCD Runner 诊断 ==')
    L.push(`时间: ${new Date().toISOString()}`)
    L.push(`应用: PolarisTerm ${app.getVersion()} (${process.platform})`)
    L.push(`二进制: ${s.binary ? '已找到' : '(未找到)'}`)
    L.push(`版本: ${s.version || '(未知)'}`)
    if (this.build) L.push(`内嵌程序构建: 提交 ${this.build.commit}${this.build.date && this.build.date !== 'unknown' ? '  构建时间 ' + this.build.date : ''}`)
    L.push(`隔离级别: ${s.isolation || '(未知)'}`)
    L.push(`自检: ${s.selfCheck === null ? '进行中' : s.selfCheck ? '通过' : '失败'}${s.selfCheckReason ? ' — ' + s.selfCheckReason : ''}`)
    L.push(`启用: ${s.enabled}  运行: ${s.running}${s.startedAt ? '  启动于 ' + s.startedAt : ''}`)
    L.push(`票据: ${s.ticket.present ? '已录入 ' + s.ticket.at : '无'}`)
    const conn = !s.config?.url ? '未配置'
      : /^https:\/\//i.test(s.config.url) ? 'https（加密）'
      : s.insecureHttp && s.config.allowInsecureHttp ? '明文 http（已放行 --allow-insecure-http）'
      : /^http:\/\//i.test(s.config.url) && loopbackLike(s.config.url) ? '明文 http（本机回环）'
      : '明文 http（未放行，Runner 将拒绝）'
    L.push(`连接: ${conn}`)
    L.push(`登记主机名: ${s.effectiveHostname || s.config?.hostname || '(未自定义，Runner 用缺省值)'}`)
    L.push(`工位: ${s.workerId ? '#' + s.workerId : '未登记'}${s.effectiveHostname ? '  名称 ' + s.effectiveHostname : ''}`)
    if (s.registeredOrigin) L.push(`登记所在的控制面: ${s.registeredOrigin}`)
    if (s.github) {
      /* GitHub 任务来源：只有仓库、名字、标签与运行情况；登记令牌不经过这里，登记结果（里面有长期私钥）宿主不读 */
      L.push(`任务来源: ${s.config?.source === 'github' ? 'GitHub 仓库' : '控制面'}`)
      const g = s.config?.github
      if (g) L.push(`GitHub 仓库: ${g.repo || '(未填)'}  Runner 名字: ${g.name || '(未填)'}  标签: ${effectiveGithubLabels(g.labels).join(',')}`)
      L.push(`GitHub 登记: ${s.github.registered ? '已登记' : '未登记'}${s.github.reRegister ? '——GitHub 已不再接受这份登记，要移除登记后重新登记：' + s.github.reRegister : ''}`)
      if (s.github.unreachable) L.push(`GitHub: 连不上——Runner 自 ${s.github.unreachable.since} 报连不上 GitHub（报出来时已连续失败 ${s.github.unreachable.attempts} 次）${s.github.unreachable.error ? '：' + s.github.unreachable.error : ''}`)
      if (s.github.jobName) L.push(`GitHub 作业: 正在执行「${s.github.jobName}」`)
      if (s.github.lastJob) {
        const j = s.github.lastJob
        L.push(`上一个 GitHub 作业: 「${j.jobName || '(没有名字)'}」结论 ${j.conclusion || '(没有)'}——${j.outcome === 'reported' ? '结果已交给 GitHub' : '结果没有报上去'}${j.error ? '：' + j.error : ''}（${j.at}）`)
      }
    }
    const loc = this.locations()
    L.push(`作业工作目录: ${loc.jobWork}${loc.jobWorkInHome ? '（用户主目录）' : loc.jobWorkFallback ? '（主目录下建不出目录或写不进去，暂用应用数据目录）' : '（应用数据目录）'}`)
    L.push(`配置、登记记录、凭据与日志: ${loc.data}（应用数据目录）`)
    if (loc.jobWorkInHome) L.push(`以前的作业工作目录（不再使用，没有删除）: ${path.join(loc.data, 'work')}`)
    L.push(`令牌保管: ${s.identityStore === 'keystore' ? '系统密钥库（经身份通道交给 Runner，盘上没有令牌文件）' : '应用数据目录里的文件' + (s.identityStoreNote ? '（' + s.identityStoreNote + '）' : '')}`)
    const delMissing = keystoreDelMissingCode()
    if (delMissing !== null) L.push(`关键资产存储自检: 删除一条不存在的资产时，服务返回的结果码是 ${delMissing}（0 = 删除成功，24000002 = 没有这条资产）`)
    L.push(`主进程不可转储: ${this.nonDumpable === 0 ? '是'
      : this.nonDumpable === undefined ? '还没有设置（内嵌的 ohpcd-runner 不可用时主进程不经手令牌，不设置）'
      : this.nonDumpable === null ? '否（本机没有关键资产存储模块，或者模块里没有这个调用）'
      : `否（系统拒绝，错误码 ${this.nonDumpable}）`}`)
    if (s.channelBroken) L.push('身份通道: 上一次运行时断开，Runner 正在重新拉起')
    if (s.sealUnavailable) L.push(`系统调用过滤: 任务 ${s.sealUnavailable.taskId.slice(0, 8)} 的步骤「${s.sealUnavailable.step}」没能装上（${s.sealUnavailable.reason}）`)
    if (s.controlUnreachable) L.push(`控制面: 连不上——Runner 自 ${s.controlUnreachable.since} 报控制面不可达（报出来时已连续失败 ${s.controlUnreachable.attempts} 次）${s.controlUnreachable.error ? '：' + s.controlUnreachable.error : ''}`)
    if (s.cleanupPending) {
      const c = s.cleanupPending
      L.push(`清理未完成: 暂不接任务——${c.taskId ? '任务 ' + c.taskId.slice(0, 8) + ' 结束时留下的目录' : '启动时清扫留下的目录'}没能删掉 ${c.path}${c.cleanError ? '（' + c.cleanError + '）' : ''}（自 ${c.at}；Runner 每 30 秒再清一次）`)
    }
    if (s.cleanupSetAside) {
      const c = s.cleanupSetAside
      L.push(`目录被挪到一边: ${c.taskId ? '任务 ' + c.taskId.slice(0, 8) + ' 结束时留下的目录' : '启动时清扫留下的目录'}再清 3 轮仍删不掉，已从 ${c.path} 挪到 ${c.movedTo}${c.cleanError ? '（' + c.cleanError + '）' : ''}（自 ${c.at}；目录还在盘上、占着磁盘，要删请手动删）`)
    }
    if (s.configError) L.push(`配置错误: ${s.configError}`)
    if (s.spawnError) L.push(`拉起失败: ${s.spawnError}`)
    L.push(`最近退出: ${s.lastExit ? 'code=' + s.lastExit.code + (s.lastExit.signal ? ' signal=' + s.lastExit.signal : '') + ' @ ' + s.lastExit.at : '无'}`)
    if (s.needTicketReason) L.push(`需要票据的原因: ${s.needTicketReason}`)
    L.push(`重启次数: ${s.restarts}${s.restartAt ? '（下次 ' + s.restartAt + '）' : ''}`)
    L.push(`运行中任务: ${s.runningTasks.length ? s.runningTasks.join(', ') : '无'}`)
    if (s.stoppedRemembered) L.push('手动停止: 已记下（重新打开应用后仍保持停止，点「启动」才再运行）')
    if (s.unresponsive) L.push(`无响应: Runner 自 ${s.unresponsive.since} 没有心跳（已经 ${s.unresponsive.seconds} 秒，连续第 ${s.unresponsive.count} 次）${s.unresponsive.restarting ? '，正在重启' : ''}`)
    if (s.hangStopped) L.push(`多次无响应: ${Math.round(s.hangStopped.windowMs / 60000)} 分钟内连续 ${s.hangStopped.count} 次没有心跳，不再自动重启`)
    if (s.config) {
      L.push(`配置: ${JSON.stringify(publicConfig(s.config))}`)
      const fileOnly = fileOnlyConfigKeys(s.config)
      if (fileOnly.length) L.push(`只能在配置文件里修改的项（值不列出）: ${fileOnly.join(', ')}`)
    }
    L.push('-- 最近事件 --')
    for (const ev of s.events.slice(-20)) L.push(JSON.stringify(ev))
    const lt = this.logTail(40)
    if (lt.log) { L.push('-- 日志尾部（最近 40 行）--'); L.push(lt.log) }
    return L.join('\n')
  }
}

export const runnerHost = new RunnerHost()
