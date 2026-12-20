/**
 * Runner 的 GitHub 任务来源：宿主用到的纯规则与小工具。不依赖 Electron，只用 node:fs / node:path / node:crypto，
 * 这样能用 node 直接跑测试（dev/runner-github.test.mjs）。
 *
 * Runner 不经过控制面，直接作为 GitHub Actions 的自托管 runner 接入某一个仓库：
 *   ohpcd-runner github register --repo … --name … --labels … --token-file <文件> --state-dir <目录> --json
 *   ohpcd-runner github run --state-dir <目录> --work-root <目录> --log-file <文件> --base-path … --events [--task-home …] [--log-level …]
 *   ohpcd-runner github forget --state-dir <目录> --json
 *
 *   parseGithubRepo / parseGithubName / parseGithubLabels   设置页三项的校验（比 Runner 的规则严一点：地址里不能带用户名、口令、查询参数）
 *   validateGithubToken                                    登记令牌的校验（出错时不回显令牌）
 *   githubDirs / githubRegisterArgs / githubRunArgs / githubForgetArgs   目录与参数的拼装
 *   writeGithubTokenFile / removeGithubTokenFile           登记令牌只经一个权限 0600 的临时文件交给 Runner；登记命令结束后无论成败都删除
 *   githubExitAction                                       github run 的退出码怎么处理
 *   reduceGithubEvent                                      事件到运行状态的映射
 *   scrubGithubError                                       Runner 的报错给界面之前先处理：去掉令牌、应用数据目录的路径
 *
 * 登记令牌不进命令行参数、不进运行记录、不进事件、不进界面、不写进持久化的设置。登记结果（runner-github/state/github.json，
 * 里面有长期私钥）宿主只看它在不在，不读内容。
 */
import { createHash } from 'crypto'
import * as fs from 'fs'
import * as path from 'path'
import { scrubText } from './diag-scrub'

/** 任务来源：control = 控制面（缺省）；github = 直接接入一个 GitHub 仓库 */
export type RunnerSource = 'control' | 'github'

/** GitHub 来源的设置（不含任何凭据） */
export interface RunnerGithubConfig {
  /** 仓库地址的规范写法：https://github.com/<所有者>/<仓库> */
  repo: string
  /** runner 的名字：字母、数字、下划线、连字符，在这个仓库里不能重名 */
  name: string
  /** 额外的标签（系统标签与架构标签由 Runner 取缺省值）；空数组按缺省标签处理 */
  labels?: string[]
}

/** Runner 数据目录下放 GitHub 来源各项内容的子目录（与控制面来源用的目录分开） */
export const GITHUB_DIR_NAME = 'runner-github'
/** 登记结果（里面有长期私钥）：状态目录下的 github.json，权限 0600，由 Runner 写与删 */
export const GITHUB_CREDENTIAL_FILE = path.join('state', 'github.json')
/** 登记令牌的临时文件（权限 0600） */
export const GITHUB_TOKEN_FILE = 'register-token'
/** 登记令牌的长度上限（与 Runner 相同）：令牌本身只有几十个字符 */
export const GITHUB_TOKEN_MAX = 4096
/** 没有填标签时用的标签 */
export const GITHUB_DEFAULT_LABELS = ['ohpcd']

export type ParsedGithubRepo =
  /** url 为空串 = 还没有填（启用与登记之前必须填，由调用方判断） */
  | { ok: true; url: string; owner: string; repo: string }
  /** err 不回显用户输入的地址 */
  | { ok: false; err: string }

/** 仓库地址：https://github.com/<所有者>/<仓库>（或 *.ghe.com）。允许末尾带 .git 或多余的斜杠 */
export function parseGithubRepo(input: unknown): ParsedGithubRepo {
  const raw = typeof input === 'string' ? input.trim() : ''
  if (!raw) return { ok: true, url: '', owner: '', repo: '' }
  if (raw.length > 512) return { ok: false, err: '仓库地址过长' }
  if (/[\s\u0000-\u001f\u007f]/.test(raw)) return { ok: false, err: '仓库地址里不能有空格或控制字符' }
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return { ok: false, err: '仓库地址不是合法的地址' }
  }
  if (u.protocol !== 'https:') return { ok: false, err: '仓库地址要以 https:// 开头' }
  if (u.username || u.password) return { ok: false, err: '仓库地址里不能带用户名或口令' }
  if (u.search || u.hash) return { ok: false, err: '仓库地址不能带查询参数或 # 后面的内容' }
  const host = u.hostname.toLowerCase()
  if (host !== 'github.com' && !host.endsWith('.ghe.com')) return { ok: false, err: '暂只支持 github.com 上的仓库' }
  const parts = u.pathname.replace(/\/+$/, '').replace(/\.git$/i, '').replace(/^\//, '').split('/')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, err: '仓库地址要指到某个仓库，如 https://github.com/<所有者>/<仓库>' }
  for (const p of parts) {
    if (!/^[A-Za-z0-9._-]+$/.test(p)) return { ok: false, err: '仓库地址里所有者与仓库的名字只能用字母、数字、点、下划线、连字符' }
  }
  return { ok: true, url: `https://${host}/${parts[0]}/${parts[1]}`, owner: parts[0], repo: parts[1] }
}

/** 仓库的 Actions 页面（「查看运行记录」打开的地址）；地址没有填或写法不对时为空串 */
export function githubActionsUrl(repo: unknown): string {
  const r = parseGithubRepo(repo)
  return r.ok && r.url ? r.url + '/actions' : ''
}

export type ParsedGithubName = { ok: true; name: string } | { ok: false; err: string }

/** runner 的名字：字母、数字、下划线、连字符，长度 1 到 64，第一个字符是字母或数字（与 Runner 的规则相同，另外不用连字符开头）。
    空串 = 还没有填 */
export function parseGithubName(input: unknown): ParsedGithubName {
  const name = typeof input === 'string' ? input.trim() : ''
  if (!name) return { ok: true, name: '' }
  if (name.length > 64) return { ok: false, err: 'Runner 名字最长 64 个字符' }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) return { ok: false, err: 'Runner 名字只能由字母、数字、下划线、连字符组成，并且用字母或数字开头' }
  return { ok: true, name }
}

export type ParsedGithubLabels = { ok: true; labels: string[] } | { ok: false; err: string }

/** 标签：字符串数组，或逗号分隔的一行。去空、去重；每个标签的规则与 Runner 名字相同 */
export function parseGithubLabels(input: unknown): ParsedGithubLabels {
  const items: unknown[] = Array.isArray(input) ? input : typeof input === 'string' ? input.split(/[,，、\s]+/) : []
  const out: string[] = []
  for (const item of items) {
    if (typeof item !== 'string') return { ok: false, err: '标签必须是字符串' }
    const s = item.trim()
    if (!s) continue
    if (s.length > 64 || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(s)) return { ok: false, err: '标签只能由字母、数字、下划线、连字符组成，并且用字母或数字开头（最长 64 个字符）' }
    if (!out.includes(s)) out.push(s)
    if (out.length > 16) return { ok: false, err: '标签最多 16 个' }
  }
  return { ok: true, labels: out }
}

/** 交给 Runner 的标签：设置里没有填时用缺省标签 */
export function effectiveGithubLabels(labels?: string[]): string[] {
  return labels?.length ? labels : [...GITHUB_DEFAULT_LABELS]
}

export type ValidatedToken = { ok: true; token: string } | { ok: false; err: string }

/** 登记令牌：一行可见的英文字符，不超过 4096 字节。出错的原因里不回显令牌 */
export function validateGithubToken(input: unknown): ValidatedToken {
  if (typeof input !== 'string') return { ok: false, err: '登记令牌必须是文本' }
  const t = input.trim()
  if (!t) return { ok: false, err: '登记令牌为空——粘贴后再登记' }
  if (Buffer.byteLength(t, 'utf8') > GITHUB_TOKEN_MAX) return { ok: false, err: '登记令牌过长，不像一个登记令牌' }
  if (/\s/.test(t)) return { ok: false, err: '登记令牌只能有一行：粘贴令牌本身，不要带其它文字' }
  if (!/^[\x21-\x7e]+$/.test(t)) return { ok: false, err: '登记令牌里只能有英文字母、数字与符号' }
  return { ok: true, token: t }
}

export interface GithubDirs {
  /** GitHub 来源各项内容的根目录（Runner 数据目录下，权限 0700） */
  root: string
  /** 状态目录：登记结果 github.json 在这里（权限 0700） */
  state: string
  /** 作业工作目录的根目录（权限 0700） */
  work: string
  /** 运行记录的目录（权限 0700） */
  logs: string
  /** github run 的运行记录文件 */
  logFile: string
  /** 登记令牌的临时文件 */
  tokenFile: string
  /** 登记结果文件（只看它在不在，不读内容） */
  credential: string
}

/** 各目录与文件的位置：登记结果、日志、登记令牌文件都在 Runner 数据目录（runnerDir）下的 runner-github 里。
 *  作业的工作目录（work）例外：调用方指明了位置（用户主目录下的作业工作目录）就用它，没有指明时仍在这个目录下 */
export function githubDirs(runnerDir: string, workDir?: string): GithubDirs {
  const root = path.join(runnerDir, GITHUB_DIR_NAME)
  const state = path.join(root, 'state')
  const work = workDir || path.join(root, 'work')
  const logs = path.join(root, 'logs')
  return { root, state, work, logs, logFile: path.join(logs, 'runner.log'), tokenFile: path.join(root, GITHUB_TOKEN_FILE), credential: path.join(state, path.basename(GITHUB_CREDENTIAL_FILE)) }
}

/** 建目录（权限 0700；已经存在的目录不动） */
export function ensureGithubDirs(d: GithubDirs): void {
  for (const dir of [d.root, d.state, d.work, d.logs]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
}

/** github register 的参数。登记令牌只以文件路径的形式出现 */
export function githubRegisterArgs(d: GithubDirs, g: RunnerGithubConfig): string[] {
  return [
    'github', 'register',
    '--repo', g.repo,
    '--name', g.name,
    '--labels', effectiveGithubLabels(g.labels).join(','),
    '--token-file', d.tokenFile,
    '--state-dir', d.state,
    '--json',
  ]
}

/** github run 的参数。一次执行一个作业，直到收到 SIGTERM；事件逐行写到标准输出；运行记录写文件 */
export function githubRunArgs(d: GithubDirs, o: { basePath: string; taskHome?: string; logLevel?: string }): string[] {
  const args = [
    'github', 'run',
    '--state-dir', d.state,
    '--work-root', d.work,
    '--log-file', d.logFile,
    '--base-path', o.basePath,
    '--events',
    '--log-level', o.logLevel || 'info',
  ]
  if (o.taskHome) args.push('--task-home', o.taskHome)
  return args
}

/** github forget 的参数 */
export function githubForgetArgs(d: GithubDirs): string[] {
  return ['github', 'forget', '--state-dir', d.state, '--json']
}

/**
 * 写登记令牌的临时文件：权限 0600，只有一行令牌。同名位置上一次留下的文件（登记命令被强行结束时会留下）先删掉再写。
 * 写完核对权限：系统没有按 0600 保存时删掉文件并报错——权限过宽的令牌文件 Runner 不读，也不该留在盘上。
 */
export function writeGithubTokenFile(d: GithubDirs, token: string): void {
  const file = d.tokenFile
  const write = (): void => {
    const fd = fs.openSync(file, 'wx', 0o600)
    try { fs.writeFileSync(fd, token + '\n') } finally { fs.closeSync(fd) }
  }
  try {
    write()
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    fs.rmSync(file, { force: true })
    write()
  }
  /* Windows 不保存文件的权限位，不核对 */
  if (process.platform === 'win32') return
  const mode = fs.statSync(file).mode & 0o777
  if (mode !== 0o600) {
    fs.rmSync(file, { force: true })
    throw new Error(`系统没有按 0600 保存登记令牌文件（实际是 ${mode.toString(8)}），没有登记`)
  }
}

/** 删除登记令牌的临时文件。返回它确实已经不在了 */
export function removeGithubTokenFile(d: GithubDirs): boolean {
  try { fs.rmSync(d.tokenFile, { force: true }) } catch { /* 落到下面按「没能删除」处理 */ }
  try {
    fs.statSync(d.tokenFile)
    return false
  } catch {
    return true
  }
}

export type GithubExitAction =
  /** 已停止（退出码 0）：不自动重启 */
  | 'stopped'
  /** GitHub 不再接受这份登记（退出码 3，标准错误里写明要先 github forget）：不自动重启，提示重新登记 */
  | 're-register'
  /** 输入或本地环境不对（退出码 4）：不重启，把原因给用户 */
  | 'config'
  /** 用法错误（退出码 2）：宿主拼的参数 Runner 不认，重试不会变好 */
  | 'usage'
  /** 其它（取消息连续出错到上限、本地出错、被信号结束）：按退避重新拉起 */
  | 'restart'

/** github run 退出之后怎么办 */
export function githubExitAction(code: number | null, stderr: string): GithubExitAction {
  if (code === 0) return 'stopped'
  if (code === 2) return 'usage'
  if (code === 4) return 'config'
  if (code === 3 && /github forget/.test(stderr)) return 're-register'
  return 'restart'
}

/** github run --events 会写出的事件里宿主用到的字段 */
export interface GithubEvent {
  event: string
  at: string
  worker_id?: string
  task_id?: string
  outcome?: string
  conclusion?: string
  error?: string
  attempts?: number
  failed_for?: string
  step?: string
  reason?: string
  job_name?: string
}

/** 一次 github run 运行里的状态（由事件推出来；重新拉起之后从头算） */
export interface GithubRunState {
  /** 收到过 ready：已经连上 GitHub，开始等作业 */
  ready: boolean
  /** 正在执行的作业在 GitHub 上显示的名字；没有作业在执行时为空串 */
  jobName: string
  /** 连不上 GitHub（github_unreachable 之后；github_reachable 之后不再有） */
  unreachable?: { since: string; attempts: number; error: string }
  /** 上一个结束的作业 */
  lastJob?: { taskId: string; jobName: string; outcome: string; conclusion: string; error: string; at: string }
}

export function emptyGithubRunState(): GithubRunState {
  return { ready: false, jobName: '' }
}

/**
 * 事件到运行状态的映射。没有改变状态的事件原样返回传入的对象。
 *   ready               连上 GitHub，开始等作业
 *   task_started        开始执行一个作业（记下作业名）
 *   task_finished       作业结束（记下结论与结果有没有报上去；作业名清空）
 *   github_unreachable  连不上 GitHub：从何时起、连续失败了多少次、最近一次的报错（每出一次错记一次）
 *   github_reachable    连上了：取消「连不上」
 *   stopped / seal_unavailable / 其它   不改变这里的状态（seal_unavailable 由宿主另行提示）
 */
export function reduceGithubEvent(st: GithubRunState, ev: GithubEvent): GithubRunState {
  switch (ev.event) {
    case 'ready':
      return st.ready ? st : { ...st, ready: true }
    case 'task_started':
      return { ...st, jobName: ev.job_name || '' }
    case 'task_finished': {
      const lastJob = {
        taskId: ev.task_id || '', jobName: ev.job_name || '', outcome: ev.outcome || '',
        conclusion: ev.conclusion || '', error: ev.error || '', at: ev.at,
      }
      return { ...st, jobName: '', lastJob }
    }
    case 'github_unreachable':
      return { ...st, unreachable: { since: ev.at, attempts: ev.attempts || 0, error: (ev.error || '').slice(0, 300) } }
    case 'github_reachable':
      return st.unreachable ? { ...st, unreachable: undefined } : st
    default:
      return st
  }
}

/**
 * Runner 的报错给界面或诊断之前先处理：去掉令牌（Runner 的登记命令有一部分报错不经过它自己的脱敏）、
 * 把应用数据目录里的路径换成一句话（路径不出主进程）、按诊断导出的规则脱敏；最后取末尾几行、限长。
 */
export function scrubGithubError(text: unknown, token = ''): string {
  let s = String(text ?? '')
  if (token && token.length >= 4) s = s.split(token).join('***')
  s = s
    .replace(/\/(?:data|storage|home|tmp)\/[^\s"'）)，。；]*/g, '（应用数据目录）')
    .replace(/[A-Za-z]:\\[^\s"']*/g, '（应用数据目录）')
  s = scrubText(s)
  const lines = s.split('\n').map((l) => l.trim()).filter(Boolean)
  return lines.slice(-3).join(' | ').slice(0, 600)
}

/** runner 名字的缺省值：polaris- 加上由本机信息算出的四个十六进制字符。两台设备算出同一个值时由用户改名 */
export function defaultGithubName(seed: string): string {
  return 'polaris-' + createHash('sha256').update(seed).digest('hex').slice(0, 4)
}
