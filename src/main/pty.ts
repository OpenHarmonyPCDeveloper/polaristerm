/**
 * PTY 适配层 —— 鸿蒙化关键点
 *
 * Windows/macOS/Linux: 官方 node-pty (ConPTY/ forkpty)
 * HarmonyOS PC (M1.5): @ohos-ports/node-pty 官方适配版 (prebuilds/openharmony-arm64)
 *   业务协议(create/write/resize/onData/onExit)保持不变。
 *
 * 排障: 崩溃/失败详情写入 os.tmpdir()/pty-debug.log (debug 包 hdc 可拉取)。
 */
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { IPty } from 'node-pty'

export interface PtyCreateOptions {
  userShell?: string
  cols: number
  rows: number
  cwd?: string
  shell?: string
  args?: string[]
  env?: Record<string, string>
}

/** 附加调试日志 (主进程 console 在 OHOS 上不进 hilog, 落文件最可靠)。
 *  缓冲+定时刷写：逐行 appendFileSync 是热路径上的同步闪存写——e2e 高
 *  IO 负载下曾把 main 事件泵卡停数秒（T26.2 dispatch 后集体静默类，
 *  2026-09-28 实测）。缓冲保序，300ms 或 64 行刷一次。 */
const logBuf: string[] = []
/** 调试日志只追加；常驻设备上不加限制会一直长。超过上限就轮转成一份 .1（只留这一份旧日志） */
const DEBUG_LOG_MAX_BYTES = 4 * 1024 * 1024
function rotateDebugLog(file: string): void {
  try {
    if (fs.statSync(file).size < DEBUG_LOG_MAX_BYTES) return
    fs.renameSync(file, file + '.1')
  } catch {
    /* 文件还没有，或者轮转不了：接着追加 */
  }
}
function flushLogBuf(): void {
  if (!logBuf.length) return
  const chunk = logBuf.join('')
  logBuf.length = 0
  try {
    const file = path.join(os.tmpdir(), 'pty-debug.log')
    rotateDebugLog(file)
    /* batched SYNC write: one appendFileSync per 64 lines / 300ms instead of
     * per line (the original stall), but synchronous - the async appendFile
     * callback variant silently lost writes on OHOS flash (p9 evidence:
     * chain completed in 4-14ms yet its console line never hit the file) */
    fs.appendFileSync(file, chunk)
  } catch {
    /* 日志失败不影响主流程 */
  }
}
setInterval(flushLogBuf, 300).unref?.()

/** 退出流程开始之后：缓冲里的日志立即写进文件，之后的每一行也直接写文件。
 *  进程可能在下一次定时写出之前结束，退出时的那几行日志会留在文件里。 */
let logDirect = false
export function ptyDebugLogWriteDirect(): void {
  logDirect = true
  flushLogBuf()
}

export function ptyDebugLog(tag: string, detail?: unknown): void {
  try {
    const line = `[${new Date().toISOString()}] [${tag}] ${
      detail instanceof Error ? `${detail.message}\n${detail.stack ?? ''}` : String(detail ?? '')
    }\n`
    /* crash-sensitive tags bypass the 300ms buffer: these paths can segfault
     * before the flush timer fires, losing the last log lines (the RDP
     * connect crash investigation, 2026-10-08) */
    if (logDirect || tag === 'rdp' || tag === 'rdp-crash') {
      fs.appendFileSync(path.join(os.tmpdir(), 'pty-debug.log'), line)
      return
    }
    logBuf.push(line)
    if (logBuf.length > 64) flushLogBuf()
  } catch {
    /* 日志失败不影响主流程 */
  }
}

/** 按平台解析默认 shell。
 *  注意: OHOS 应用沙箱内没有 /bin (那是 hdc shell 的宿主视角),
 *  shell 实际位于 /system/bin/, 必须用沙箱内可见路径。 */
export function defaultShell(userShell?: string): { file: string; args: string[] } {
  /* 用户在设置中指定的 shell 优先（自动加载 ~/.zshrc 等用户配置） */
  if (userShell) {
    const candidates = [userShell, `/usr/bin/${userShell}`, `/system/bin/${userShell}`]
    for (const c of candidates) { if (fs.existsSync(c)) return { file: c, args: ['-l'] } }
  }
  switch (process.platform as string) {   // 'openharmony' 和 'ohos' 不在 Node 的 Platform 类型里
    case 'win32':
      return { file: 'powershell.exe', args: ['-NoLogo'] }
    case 'darwin':
      return { file: 'zsh', args: ['-l'] }
    case 'openharmony':
    case 'ohos':
      /* zsh 优先（交互 shell 加载 ~/.zshrc——PATH/环境变量生效；用户开发环境依赖此行为） */
      if (fs.existsSync('/usr/bin/zsh')) return { file: '/usr/bin/zsh', args: ['-l'] }
      if (fs.existsSync('/system/bin/mksh')) return { file: '/system/bin/mksh', args: [] }
      if (fs.existsSync('/system/bin/bash')) return { file: '/system/bin/bash', args: ['-l'] }
      return { file: '/system/bin/sh', args: [] } // OHOS 必有 (toybox/mksh)
    default:
      return { file: 'bash', args: ['-l'] }
  }
}

export interface PtySession {
  id: number
  pty: IPty
}

let nextId = 1

export function createPty(opts: PtyCreateOptions): PtySession {
  // 延迟 require: 保证该模块在 renderer/ohos 构建变体下可替换
  let nodePty: typeof import('node-pty')
  try {
    nodePty = require('node-pty') as typeof import('node-pty')
  } catch (err) {
    ptyDebugLog('require-node-pty', err as Error)
    throw new Error(
      `pty 后端不可用 (platform=${process.platform}): ${String((err as Error)?.message ?? err)}`
    )
  }
  const shell = opts.shell
    ? { file: opts.shell, args: opts.args ?? [] }
    : defaultShell(opts.userShell)
  ptyDebugLog('spawn', `shell=${shell.file} args=${shell.args.join(' ')} cwd=${opts.cwd ?? '<inherit>'} platform=${process.platform}`)
  let pty: IPty
  try {
    pty = nodePty.spawn(shell.file, shell.args, {
      name: 'xterm-256color',
      cols: opts.cols,
      rows: opts.rows,
      cwd: opts.cwd ?? undefined,
      env: opts.env ?? (process.env as Record<string, string>)
    })
  } catch (err) {
    ptyDebugLog('spawn-failed', err as Error)
    throw err
  }
  pty.onExit(({ exitCode }) => ptyDebugLog('exit', `code=${exitCode}`))
  return { id: nextId++, pty }
}
