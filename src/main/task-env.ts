/**
 * TaskEnvService — ECS 任务环境生命周期（简化版）
 *
 * 设计原则：用户只关心一件事——选哪个镜像。
 * 清理由用户自定义命令完成（前/后各一条 shell），不内置固定逻辑。
 *
 *   Pre-task:  执行用户定义的前清理命令 → 部署镜像 PATH/HOME/env
 *   Task:      FlowGraph 在容器环境中执行
 *   Post-task: 执行用户定义的后清理命令 → 清理过期任务目录
 */
import { app } from 'electron'
import { spawn } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { ptyDebugLog } from './pty'

const TAG = 'taskenv'
function L(msg: string): void { ptyDebugLog(TAG, msg) }

/* ---------------- 配置模型（极简） ---------------- */

export interface TaskEnvConfig {
  /** HUE 镜像 tag（空 = 不用容器，直接在宿主执行） */
  image: string
  /** 任务前执行的清理命令（空 = 跳过）。在任务 workdir 下运行。 */
  preCleanCmd: string
  /** 任务后执行的清理命令（空 = 跳过）。在任务 workdir 下运行。 */
  postCleanCmd: string
  /** 注入到任务进程的环境变量 */
  env: Record<string, string>
}

const DEFAULT: TaskEnvConfig = {
  image: '',
  preCleanCmd: 'rm -rf $OHC_WORKDIR/home 2>/dev/null',
  postCleanCmd: 'rm -rf $OHC_WORKDIR/home 2>/dev/null',
  env: {},
}

/* ---------------- 存储 ---------------- */

const CFG_DIR = () => path.join(app.getPath('userData'), 'worker')
const CFG_FILE = () => path.join(CFG_DIR(), 'task-env.json')

function readConfig(): TaskEnvConfig {
  try {
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(CFG_FILE(), 'utf8')) }
  } catch {
    return DEFAULT
  }
}

function writeConfig(cfg: TaskEnvConfig): void {
  try {
    fs.mkdirSync(CFG_DIR(), { recursive: true })
    fs.writeFileSync(CFG_FILE(), JSON.stringify(cfg, null, 2))
  } catch (e) {
    L(`config save failed: ${String(e).slice(0, 60)}`)
  }
}

export function getConfig(): TaskEnvConfig { return readConfig() }
export function updateConfig(patch: Partial<TaskEnvConfig>): TaskEnvConfig {
  const merged = { ...readConfig(), ...patch }
  writeConfig(merged)
  return merged
}

/** 列出可用的 HUE 镜像 tag（从应用沙箱读取） */
export function listAvailableImages(): Array<{ tag: string; size: number; source: string }> {
  const hueHome = path.join(app.getPath('userData'), 'hue')
  const metaFile = path.join(hueHome, 'meta', 'images.json')
  try {
    const images: Record<string, { tag: string; size: number; source: string }> = JSON.parse(fs.readFileSync(metaFile, 'utf8'))
    return Object.values(images).map((img: { tag: string; size: number; source: string }) => ({
      tag: img.tag, size: img.size || 0, source: img.source || 'unknown'
    }))
  } catch {
    return []
  }
}

/* ---------------- 任务环境生命周期 ---------------- */

export interface TaskEnvContext {
  /** 容器 rootfs 路径（null = 无容器） */
  rootfs: string | null
  /** 修改后的 PATH（容器 bin 优先） */
  path: string
  /** 一次性 HOME */
  home: string
  /** 任务工作目录 */
  workdir: string
  /** 注入的环境变量（含用户配置 + 任务 dispatch env） */
  env: Record<string, string>
  /** 部署耗时 ms */
  deployMs: number
}

/** 执行一条 shell 命令（用于用户自定义清理） */
function execCmd(cmd: string, cwd: string, env: Record<string, string>, timeoutMs = 30000): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    try {
      const shell = process.platform === 'win32' ? 'cmd.exe' : '/system/bin/sh'
      const args = process.platform === 'win32' ? ['/c', cmd] : ['-c', cmd]
      /* cwd 可能已被前序清理行删除——spawn 的 ENOENT 走异步 error 事件，try/catch 抓不到；
       * 必须先查存在再决定 cwd（#264 实证：try/catch 版快照行仍 exit=-1） */
      const spawnCwd = fs.existsSync(cwd) ? cwd : '/'
      const child = spawn(shell, args, { cwd: spawnCwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
      let out = ''
      child.stdout?.on('data', (d: Buffer) => { out += d.toString('utf8') })
      child.stderr?.on('data', (d: Buffer) => { out += d.toString('utf8') })
      const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch { /* gone */ } }, timeoutMs)
      child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, out }) })
      child.on('error', () => { clearTimeout(timer); resolve({ code: -1, out }) })
    } catch { resolve({ code: -1, out: 'spawn failed' }) }
  })
}

/**
 * Pre-task: 执行用户前清理命令 → 部署镜像环境
 */
export async function preTask(
  lang: string | undefined,
  taskId: string,
  taskEnv: Record<string, string> | undefined
): Promise<TaskEnvContext> {
  const t0 = Date.now()
  const cfg = readConfig()
  const workdir = path.join(app.getPath('userData'), 'worker', 'tasks', taskId)
  fs.mkdirSync(workdir, { recursive: true })
  const home = path.join(workdir, 'home')
  fs.mkdirSync(home, { recursive: true })

  /* 环境变量 */
  const env: Record<string, string> = { ...cfg.env }
  if (taskEnv) Object.assign(env, taskEnv)
  env.OHC_WORKDIR = workdir
  env.OHC_HOME = home
  env.OHC_TASK_ID = taskId

  /* 1. 用户自定义前清理命令 */
  if (cfg.preCleanCmd) {
    const hookLines = await execCleanLines(cfg.preCleanCmd, workdir, env)
    if (hookLines.length) L('pre-clean:' + String.fromCharCode(10) + hookLogText('pre', hookLines))
  }

  /* 2. 部署镜像 */
  let rootfs: string | null = null
  let containerPath = ''

  if (cfg.image) {
    const hueHome = path.join(app.getPath('userData'), 'hue')
    const metaFile = path.join(hueHome, 'meta', 'images.json')
    try {
      const images = JSON.parse(fs.readFileSync(metaFile, 'utf8'))
      const img = images[cfg.image]
      if (img && img.id) {
        rootfs = path.join(hueHome, 'roots', img.id)
        const containerBins = [
          path.join(rootfs, 'bin'),
          path.join(rootfs, 'usr', 'bin'),
          path.join(rootfs, 'usr', 'local', 'bin'),
        ].filter(d => fs.existsSync(d))
        /* 容器模式：hue-init 真容器执行（路径翻译/隔离），PATH 纯容器语义——
         * 宿主工具不再混入（找不到=镜像缺工具，正确暴露） */
        const traceOk = fs.existsSync('/storage/Users/currentUser/.hue-bin/hue-init')
        const shOk = fs.existsSync(path.join(rootfs, 'bin', 'sh'))
        if (traceOk && shOk && containerBins.length) {
          containerPath = '/bin:/usr/bin:/usr/local/bin'
          env.HUE_IMAGE_ROOT = rootfs
          env.HUE_JOB_HOME = home
          env.HUE_JOB_TMP = path.join(workdir, 'tmp')
          env.HUE = '1'
          L(`deploy: image=${cfg.image} 容器模式（hue-init，bins=${containerBins.length}）`)
        } else {
          /* 回退：PATH 混合（镜像工具优先 + 宿主兜底）——hue-init 不可用或镜像无 sh */
          containerPath = [...containerBins, '/usr/bin', '/bin', '/system/bin'].join(':')
          L(`deploy: image=${cfg.image} PATH 混合回退（${traceOk ? '镜像缺 /bin/sh' : 'hue-init 未提取'}）`)
        }
        env.HUE_CONTAINER = cfg.image
      } else {
        L(`deploy: image ${cfg.image} not found, using host`)
      }
    } catch { /* no meta */ }
  }

  const deployMs = Date.now() - t0
  return {
    rootfs,
    path: containerPath || '/usr/bin:/bin:/system/bin',
    home,
    workdir,
    env,
    deployMs
  }
}

/**
 * Post-task: 执行用户后清理命令 → 清理过期任务目录
 */
export async function postTask(
  ctx: TaskEnvContext,
  _lang: string | undefined,
  success: boolean
): Promise<{ cleanupMs: number }> {
  const t0 = Date.now()
  const cfg = readConfig()

  /* 1. 用户自定义后清理命令 */
  if (cfg.postCleanCmd) {
    const hookLines = await execCleanLines(cfg.postCleanCmd, ctx.workdir, ctx.env)
    if (hookLines.length) L('post-clean:' + String.fromCharCode(10) + hookLogText('post', hookLines))
  }

  /* 2. 清理超过 10 个的历史任务目录 */
  try {
    const tasksDir = path.dirname(ctx.workdir)
    const dirs = fs.readdirSync(tasksDir)
      .map(d => ({ name: d, mtime: fs.statSync(path.join(tasksDir, d)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)
    for (const d of dirs.slice(10)) {
      fs.rmSync(path.join(tasksDir, d.name), { recursive: true, force: true })
    }
  } catch { /* best effort */ }

  const cleanupMs = Date.now() - t0
  L(`post-task done in ${cleanupMs}ms (success=${success})`)
  return { cleanupMs }
}

/* ---------------- CI 构建钩子（buildbot 任务前后，与 AI 共用本配置） ----------------
 * 时机：startBuild（新构建，首条命令前完成部署）→ 命令 env 合并 → 任务收口（新构建顶掉或 idle 超时）。
 * 不挂在 worker 上线/下线（ciStart/ciStop）——用户明确要求任务粒度。
 * OHC_WORKDIR 指向 builder 构建区（basedir/<builder>），区别于 AI 的每任务一次性目录。 */

export interface CiEnvCtx {
  /** 注入构建进程的环境变量（OHC_ 前缀变量与用户 env；master 步骤 env 优先级更高） */
  env: Record<string, string>
  /** 容器 bin 优先的 PATH（无镜像 = 空串，不改动） */
  containerPath: string
  preHook: HookLine[]
}

/** 镜像部署助手：解析 tag → 容器 PATH 前缀 + HUE_CONTAINER（preTask 同源逻辑） */
function deployImageEnv(cfg: TaskEnvConfig, env: Record<string, string>): string {
  if (!cfg.image) return ''
  const hueHome = path.join(app.getPath('userData'), 'hue')
  const metaFile = path.join(hueHome, 'meta', 'images.json')
  try {
    const images = JSON.parse(fs.readFileSync(metaFile, 'utf8'))
    const img = images[cfg.image]
    if (img && img.id) {
      const rootfs = path.join(hueHome, 'roots', img.id)
      const containerBins = [
        path.join(rootfs, 'bin'),
        path.join(rootfs, 'usr', 'bin'),
        path.join(rootfs, 'usr', 'local', 'bin'),
      ].filter(d => fs.existsSync(d))
      env.HUE_CONTAINER = cfg.image
      /* 动态库注入：镜像 bin 在 PATH 可达但依赖库加载器按系统路径找不到（clang→libxml2 实证）
       * —— 镜像 lib 目录前置 LD_LIBRARY_PATH（保留宿主既有值在后） */
      const containerLibs = [
        path.join(rootfs, 'lib'),
        path.join(rootfs, 'usr', 'lib'),
        path.join(rootfs, 'usr', 'local', 'lib'),
        path.join(rootfs, 'lib64'),
        path.join(rootfs, 'usr', 'lib64'),
      ].filter((d) => fs.existsSync(d))
      if (containerLibs.length) env.LD_LIBRARY_PATH = containerLibs.concat([process.env.LD_LIBRARY_PATH || '']).filter(Boolean).join(':')
      L(`ci deploy: image=${cfg.image} bins=${containerBins.length} libs=${containerLibs.length}`)
      return [...containerBins, '/usr/bin', '/bin', '/system/bin'].join(':')
    }
    L(`ci deploy: image ${cfg.image} not found, using host`)
  } catch { /* no meta */ }
  return ''
}

/** 多行清理执行：每行一条命令依序执行（best-effort——单行失败不阻断后续行）。
 * 兼容单行旧配置（一行=一条）。返回各行结果用于日志。 */
export interface HookLine { cmd: string; code: number; out: string }

/** 多行清理执行：每行一条命令依序执行（best-effort——单行失败不阻断后续行）；超时 300s */
async function execCleanLines(cmd: string, cwd: string, env: Record<string, string>): Promise<HookLine[]> {
  const lines = cmd.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const out: HookLine[] = []
  for (const ln of lines) {
    const r = await execCmd(ln, cwd, env, 300000)
    out.push({ cmd: ln.slice(0, 160), code: r.code, out: r.code !== 0 ? r.out.trim().slice(0, 240) : r.out.trim().slice(0, 120) })
  }
  return out
}

function hookLogText(label: string, lines: HookLine[]): string {
  return lines.map((l) => '[' + label + '] ' + (l.code === 0 ? 'ok' : 'exit=' + l.code) + ' ' + l.cmd + (l.code !== 0 && l.out ? ' | ' + l.out : '')).join('\n')
}

const CLEAN_ENV_BASE = (): Record<string, string> => ({
  PATH: process.env.PATH || '/usr/bin:/bin:/system/bin',
  HOME: process.env.HOME || '/storage/Users/currentUser',
})

/** CI 任务前：用户前清理命令 → 镜像部署（返回 env/PATH 供命令合并） */
export async function ciPreTask(basedir: string, builder: string, taskId: number): Promise<CiEnvCtx> {
  const cfg = readConfig()
  const workdir = path.join(basedir, builder)
  try { fs.mkdirSync(workdir, { recursive: true }) } catch { /* exists */ }
  const env: Record<string, string> = { ...CLEAN_ENV_BASE(), ...cfg.env, OHC_WORKDIR: workdir, OHC_TASK_ID: String(taskId), OHC_TASK_CHANNEL: 'ci' }
  let preHook: HookLine[] = []
  if (cfg.preCleanCmd) {
    preHook = await execCleanLines(cfg.preCleanCmd, workdir, env)
    if (preHook.length) L('ci pre-clean [' + builder + '#' + taskId + ']:' + String.fromCharCode(10) + hookLogText('pre', preHook))
  }
  const containerPath = deployImageEnv(cfg, env)
  delete env.PATH   /* 清理命令用的 PATH 不注入构建进程——构建 PATH 由容器前缀+worker 默认合成 */
  delete env.HOME
  return { env, containerPath, preHook }
}

/** CI 任务后：用户后清理命令（等前置完成后串行，避免与构建残留竞争） */
export async function ciPostTask(basedir: string, builder: string, taskId: number): Promise<HookLine[]> {
  const cfg = readConfig()
  if (!cfg.postCleanCmd) return
  const workdir = path.join(basedir, builder)
  const env: Record<string, string> = { ...CLEAN_ENV_BASE(), OHC_WORKDIR: workdir, OHC_TASK_ID: String(taskId), OHC_TASK_CHANNEL: 'ci' }
  const lines = await execCleanLines(cfg.postCleanCmd, workdir, env)
  if (lines.length) L('ci post-clean [' + builder + '#' + taskId + ']:' + String.fromCharCode(10) + hookLogText('post', lines))
  return lines
}

/* ---------------- IPC ---------------- */

import { ipcMain } from 'electron'

export function taskEnvInit(): void {
  ipcMain.handle('taskenv:get', () => getConfig())
  ipcMain.handle('taskenv:update', (_e, patch: Record<string, unknown>) => updateConfig(patch))
  ipcMain.handle('taskenv:images', () => listAvailableImages())
  L('init')
}
