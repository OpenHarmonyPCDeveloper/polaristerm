/**
 * rdp-bridge — FreeRDP NAPI module host (M9).
 *
 * On OHOS the resfile mount filters .node files and libelectron's napi_*
 * symbols are RTLD_LOCAL — the ONLY working channel is the pty recipe:
 * libs/arm64-v8a/librdp_node.so (renamed rdp-node.node) loaded via
 * process.dlopen AFTER RTLD_GLOBAL-preloading libnapi_bridge.so (see
 * node-pty/lib/utils.js, proven since M1.5). freerdp3/winpr3 .so sit in the
 * same dir so the loader resolves DT_NEEDED.
 */
import { ptyDebugLog } from './pty'

type RdpEvent =
  | { type: 'connected'; width: number; height: number }
  | { type: 'bitmap'; x: number; y: number; width: number; height: number; bgra: ArrayBuffer }
  | { type: 'disconnected' }
  | { type: 'error'; message: string }

interface PollEvent {
  seq: number; type: string; x?: number; y?: number; w?: number; h?: number
  text?: string; bgra?: ArrayBuffer; bgraLen?: number
}
interface RdpAddon {
  connect(opts: Record<string, unknown>, onEvent: (e: RdpEvent) => void): number
  sendMouse(flags: number, x: number, y: number): void
  sendKey(down: boolean, scancode: number): void
  close(): void
  poll(lastSeq: number): PollEvent | undefined
}

let addon: RdpAddon | null = null
let loaded = false

function ohosLoad(): RdpAddon | null {
  /* mirrors node-pty/lib/utils.js: candidates in observed install layouts */
  const fs = require('fs') as typeof import('fs')
  const os = require('os') as typeof import('os')
  const candidates = [
    '/data/storage/el1/bundle/libs/arm64/librdp_node.so',
    '/data/storage/el1/bundle/libs/arm64-v8a/librdp_node.so',
    '/data/storage/el1/bundle/libs/librdp_node.so',
    '/data/storage/el1/bundle/electron/libs/arm64-v8a/librdp_node.so'
  ]
  for (const libPath of candidates) {
    try {
      if (!fs.existsSync(libPath)) continue
      const dir = libPath.substring(0, libPath.lastIndexOf('/'))
      const dlGlobal = ((require('os').constants.dlopen || {}) as { RTLD_GLOBAL?: number }).RTLD_GLOBAL || 0x100
      const bridgePath = dir + '/libnapi_bridge.so'
      const electronPath = dir + '/libelectron.so'
      if (fs.existsSync(bridgePath)) {
        try {
          process.env.ELECTRON_LIB_PATH = electronPath
          /* this dlopen reports "did not self-register" yet still maps the
           * bridge RTLD_GLOBAL (pty does the same and its .so has
           * NO-BRIDGE-DEP on this build) — swallow and continue */
          process.dlopen({ exports: {} } as never, bridgePath, dlGlobal)
          ptyDebugLog('rdp', 'bridge-preloaded')
        } catch (berr) {
          ptyDebugLog('rdp', 'bridge-preload-tolerated ' + String(berr).slice(0, 60))
        }
      }
      /* 第11层终极修复（2026-10-20）：rdp_node.so 静态嵌入全部 freerdp/winpr（10.6MB）。
       * 预载独立 .so 会在进程内产生两套 freerdp——符号解析到错误实现=ABI 不匹配崩溃。
       * 正确做法：零预载，rdp_node.so 独立自含。libfreerdp3/libwinpr3 已从 HAP 移除。 */
      ptyDebugLog('rdp', 'deps: self-contained in rdp_node.so (static freerdp)')
      const mod = { exports: {} as Record<string, unknown> }
      process.dlopen(mod as never, libPath)
      ptyDebugLog('rdp', 'dlopen-ok ' + libPath)
      return mod.exports as unknown as RdpAddon
    } catch (err) {
      ptyDebugLog('rdp', 'dlopen-fail ' + libPath + ' ' + String(err).slice(0, 90))
    }
  }
  return null
}

function load(): RdpAddon | null {
  if (loaded) return addon
  loaded = true
  if ((process.platform as string) === 'ohos' || (process.platform as string) === 'openharmony') {   /* 'openharmony' 不在 Node 的 Platform 类型里 */
    addon = ohosLoad()
  } else {
    try {
      addon = require('freerdp3/rdp-node.node') as RdpAddon
    } catch (err) {
      ptyDebugLog('rdp', 'addon-load-failed ' + String(err).slice(0, 90))
    }
  }
  return addon
}

export function rdpAvailable(): boolean {
  return load() !== null
}

/** 纯 C 自测：验证 freerdp 框架在当前进程/运行时下是否正常 */
export function rdpSelfTest(): { ok: boolean; detail?: string } {
  const a = load()
  if (!a) return { ok: false, detail: 'addon-not-loaded' }
  const lib = addon as unknown as { selftest?: () => number }
  if (typeof lib.selftest !== 'function')
    return { ok: false, detail: 'no-selftest-symbol' }
  ptyDebugLog('rdp', 'selftest: calling rdp_selftest_c...')
  try {
    const rc = lib.selftest()
    ptyDebugLog('rdp', 'selftest: rc=' + rc)
    return { ok: rc === 0, detail: 'rc=' + rc }
  } catch (e) {
    ptyDebugLog('rdp', 'selftest: THREW ' + String(e).slice(0, 90))
    return { ok: false, detail: String(e).slice(0, 90) }
  }
}

export function rdpConnect(
  opts: { host: string; port: number; username?: string; password?: string; domain?: string },
  onEvent: (e: RdpEvent) => void
): boolean {
  const a = load()
  if (!a) return false
  ptyDebugLog('rdp', 'js: calling a.connect opts=' + JSON.stringify(opts).slice(0, 80))
  let rc: number
  try {
    rc = a.connect(opts, (e) => {
      ptyDebugLog('rdp', 'js: event ' + e.type + (e.type === 'bitmap' ? ' ' + e.width + 'x' + e.height : ''))
      onEvent(e)
    })
    ptyDebugLog('rdp', 'js: connect returned rc=' + rc)
  } catch (cerr) {
    ptyDebugLog('rdp', 'js: connect THREW ' + String(cerr).slice(0, 90))
    rc = -1
  }
  if (rc === 0) startPollLoop(onEvent)
  return rc === 0
}

/* 2026-10-20 轮询转发：connect 线程调 napi 在本运行时必崩（TSFN 老问题）——
 * C 端只填 g_pending，主线程 setInterval 拉取（JS 线程调 napi 安全）。 */
let pollTimer: ReturnType<typeof setInterval> | null = null
let pollLastSeq = 0
function startPollLoop(onEvent: (e: RdpEvent) => void): void {
  stopPollLoop()
  pollLastSeq = 0
  pollTimer = setInterval(() => {
    const a = addon
    if (!a || typeof a.poll !== 'function') return
    try {
      const ev = a.poll(pollLastSeq)
      if (!ev) return
      pollLastSeq = ev.seq
      if (ev.type === 'bitmap' && ev.bgra) {
        onEvent({ type: 'bitmap', x: ev.x || 0, y: ev.y || 0, width: ev.w || 0, height: ev.h || 0, bgra: ev.bgra })
      } else if (ev.type === 'connected') {
        onEvent({ type: 'connected', width: ev.w || 0, height: ev.h || 0 })
      } else if (ev.type === 'error' || ev.type === 'trace') {
        onEvent({ type: 'error', message: ev.text || ev.type })
      } else if (ev.type === 'disconnected') {
        onEvent({ type: 'disconnected' })
        stopPollLoop()
      }
    } catch (e) {
      ptyDebugLog('rdp', 'poll-err ' + String(e).slice(0, 60))
    }
  }, 60)
}
function stopPollLoop(): void {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
}

export function rdpSendMouse(flags: number, x: number, y: number): void {
  addon?.sendMouse(flags, x, y)
}

export function rdpSendKey(down: boolean, scancode: number): void {
  addon?.sendKey(down, scancode)
}

export function rdpClose(): void {
  stopPollLoop()
  addon?.close()
  ptyDebugLog('rdp', 'close')
}
