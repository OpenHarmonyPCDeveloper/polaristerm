/**
 * Runner 宿主的纯规则：不依赖 Electron，只用 node:path——这样能用 node 直接跑测试
 * （dev/runner-policy.test.mjs）。
 *
 *   isDevBuild            是否开发版构建（构建期常量，运行时改不了）
 *   parseControlPlaneUrl  控制面地址：真正解析后再校验，给出规范写法与「协议 + 主机 + 端口」
 *   publicConfig          配置里给页面看的字段（其余字段只能改文件设置，不进页面）
 *   fileOnlyConfigKeys    配置里只能改文件设置的字段名（诊断里提示用）
 *   isRunnerDataPath      路径是否落在 Runner 数据目录里（文件通道不得触达）
 *   decideIdentityOrigin  本机的工位身份是不是向现在配置的控制面登记的；不是，或者无法确认，就先清除
 */
import * as path from 'node:path'

/** Runner 数据目录在应用数据目录下的名字 */
export const RUNNER_DIR_NAME = 'ohpcd-runner'

/** 给页面的配置字段：设置表单用到的那些。path / taskHome / executors / binary 只能改文件设置，不进页面 */
export interface RunnerPublicConfig {
  enabled: boolean
  url: string
  hostname?: string
  taskTypes?: string[]
  capabilities?: string[]
  maxConcurrent?: number
  logLevel?: string
  allowInsecureHttp?: boolean
  /** 任务来源：github = 直接接入一个 GitHub 仓库；没有这一项 = 控制面（缺省） */
  source?: 'control' | 'github'
  /** GitHub 来源的设置：仓库地址、runner 名字、标签（不含任何凭据——登记令牌不写进设置，登记结果宿主不读） */
  github?: { repo: string; name: string; labels?: string[] }
}

type ConfigLike = Partial<RunnerPublicConfig> & { path?: unknown; taskHome?: unknown; executors?: unknown; binary?: unknown }

/** 是否开发版构建。没有注入这个常量时（比如直接用 node 跑测试）按非开发版处理 */
export function isDevBuild(): boolean {
  return typeof __OHPCD_DEV_BUILD__ !== 'undefined' && __OHPCD_DEV_BUILD__ === true
}

export type ParsedControlPlaneUrl =
  | { ok: true; url: string; origin: string }
  /** err 不回显用户输入的地址（地址里可能带着口令） */
  | { ok: false; err: string }

/**
 * 控制面地址校验。空地址表示「还没配置」，算合法（启用前必须填，由调用方判断）。
 * 允许带路径（如 https://主机/runner-api）；不允许带用户名或口令、查询参数、井号后的内容。
 */
export function parseControlPlaneUrl(input: string): ParsedControlPlaneUrl {
  const u = typeof input === 'string' ? input.trim() : ''
  if (!u) return { ok: true, url: '', origin: '' }
  if (u.length > 512) return { ok: false, err: '控制面地址过长' }
  if (/[\s\u0000-\u001f\u007f]/.test(u)) return { ok: false, err: '控制面地址里不能有空格或控制字符' }
  let j: URL
  try {
    j = new URL(u)
  } catch {
    return { ok: false, err: '控制面地址不是合法的地址' }
  }
  if (j.protocol !== 'http:' && j.protocol !== 'https:') return { ok: false, err: '控制面地址要以 http:// 或 https:// 开头' }
  if (j.username || j.password) return { ok: false, err: '控制面地址里不能带用户名或口令' }
  if (!j.hostname) return { ok: false, err: '控制面地址缺少主机名' }
  if (j.search || j.hash) return { ok: false, err: '控制面地址不能带查询参数或 # 后面的内容' }
  return { ok: true, url: j.origin + j.pathname.replace(/\/+$/, ''), origin: j.origin }
}

/**
 * 身份归属记录（state/identity-note.json，不含任何密钥）：state/worker.json 里这份工位身份
 * 是向哪个控制面登记来的。令牌只该发给登记它的那个控制面，所以换了地址要先看这条记录。
 */
export interface IdentityNote {
  origin: string
  /** 已登记的工位编号与主机名；本机没有身份时为空 */
  workerId?: string
  hostname?: string
  /** 因为控制面地址变更清除了原登记时，记下原来登记在哪个地址（界面提示用；重新登记后清除） */
  clearedFrom?: string
  /** 清除过一份无法确认登记在哪个控制面的身份（旧版本登记的，或者登记记录丢失）：界面据此说明为什么要重新登记 */
  unverifiable?: boolean
}

export type IdentityOriginPlan =
  | { action: 'keep' }
  /** 没有身份、记录过时（还留着工位编号，或者地址又变了）：按现状改写。
      dropTicket = 留着没用的票据是给原来那个控制面的，不能交给新地址，一并删除 */
  | { action: 'write'; note: IdentityNote; dropTicket?: boolean }
  /** 身份是向另一个控制面登记的，或者登记在哪个控制面无法确认：必须先清除身份与票据，否则令牌会被发往新地址 */
  | { action: 'clear'; note: IdentityNote }

/**
 * 拉起 Runner 之前判定：本机的工位身份是不是向现在配置的控制面登记的。
 * hasIdentity = state/worker.json 在不在（只看在不在，不读内容）。
 *
 * 没有登记记录而身份文件在：这份身份不能确认是向哪个控制面登记的（旧版本登记的，或者记录写失败、丢失、损坏）。
 * 这时不按现在的地址认领——认领之后改地址就不会再清除，令牌会被发往没法确认的地址。宁可让用户重新登记一次。
 */
export function decideIdentityOrigin(note: IdentityNote | null, hasIdentity: boolean, cfgOrigin: string): IdentityOriginPlan {
  if (!cfgOrigin) return { action: 'keep' }
  if (hasIdentity) {
    if (note?.origin === cfgOrigin) return { action: 'keep' }
    if (note) return { action: 'clear', note: { origin: cfgOrigin, clearedFrom: note.origin } }
    return { action: 'clear', note: { origin: cfgOrigin, unverifiable: true } }
  }
  if (!note) return { action: 'keep' }
  if (note.origin === cfgOrigin && !note.workerId) return { action: 'keep' }
  /* 没有身份：记录里不再留工位编号 */
  const next: IdentityNote = { origin: cfgOrigin }
  /* 地址又变过的话，仍然记着最早登记的那个地址；改回原来登记的地址时来龙去脉已经说不清，不再带着 */
  const from = note.clearedFrom || (note.origin === cfgOrigin ? '' : note.origin)
  if (from && from !== cfgOrigin) next.clearedFrom = from
  if (note.unverifiable && note.origin === cfgOrigin) next.unverifiable = true
  /* 留着没用的票据是给原来那个控制面的，不能交给新地址 */
  return note.origin === cfgOrigin ? { action: 'write', note: next } : { action: 'write', note: next, dropTicket: true }
}

/** 配置里给页面看的字段。没有配置时返回 undefined */
export function publicConfig(c: ConfigLike | null | undefined): RunnerPublicConfig | undefined {
  if (!c) return undefined
  const out: RunnerPublicConfig = { enabled: c.enabled === true, url: typeof c.url === 'string' ? c.url : '' }
  if (c.hostname) out.hostname = c.hostname
  if (c.taskTypes?.length) out.taskTypes = c.taskTypes
  if (c.capabilities?.length) out.capabilities = c.capabilities
  if (c.maxConcurrent) out.maxConcurrent = c.maxConcurrent
  if (c.logLevel) out.logLevel = c.logLevel
  if (c.allowInsecureHttp) out.allowInsecureHttp = c.allowInsecureHttp
  /* GitHub 来源：只列仓库、名字、标签这三项，别的字段（即使设置文件里多写了什么）不带给页面 */
  if (c.source === 'github') out.source = 'github'
  if (c.github && typeof c.github === 'object') {
    const g = c.github
    out.github = { repo: typeof g.repo === 'string' ? g.repo : '', name: typeof g.name === 'string' ? g.name : '', ...(Array.isArray(g.labels) ? { labels: g.labels } : {}) }
  }
  return out
}

/** 配置里只能通过改文件设置、而且这次确实设置了的字段（只返回字段名，不返回值） */
export function fileOnlyConfigKeys(c: ConfigLike | null | undefined): string[] {
  if (!c) return []
  const keys: string[] = []
  for (const k of ['binary', 'executors', 'path', 'taskHome'] as const) {
    const v = c[k]
    const set = v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0) &&
      !(typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0)
    if (set) keys.push(k)
  }
  return keys
}

/** 路径是否落在应用数据目录下的 Runner 数据目录里（票据、工位令牌、配置都在这儿） */
export function isRunnerDataPath(p: string, userData: string): boolean {
  if (!p || typeof p !== 'string') return false
  const base = path.resolve(userData, RUNNER_DIR_NAME)
  const rel = path.relative(base, path.resolve(p))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/** 鸿蒙电脑上，作业工作目录在用户主目录下的名字 */
export const JOB_WORK_DIR_NAME = 'ohpcd-jobs'

/** 作业工作目录的位置。用户 2026-12-17 的决定：只把作业的工作目录搬到用户主目录（作业在那里检出、编译、测试，
 *  能用主目录里的工具链）；配置、登记记录、各类凭据、日志留在应用数据目录（那里的权限位有效）。
 *  所以这里只决定工作目录：鸿蒙电脑上、并且取得到用户主目录时，在主目录下；别的平台、取不到主目录时，
 *  仍是应用数据目录里 Runner 目录下的 work（与原来相同） */
export function jobWorkDir(platform: string, home: string | undefined, userData: string): { dir: string; inHome: boolean } {
  if (home && (platform === 'openharmony' || platform === 'ohos')) return { dir: path.join(home, JOB_WORK_DIR_NAME), inHome: true }
  return { dir: path.join(userData, RUNNER_DIR_NAME, 'work'), inHome: false }
}
