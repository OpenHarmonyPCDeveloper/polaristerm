/**
 * IPC 调用方核对：主进程的通道只对应用自己的主窗口（主框架）开放。
 *
 * 做法是在任何模块注册通道之前包一层 ipcMain.handle / ipcMain.on：来源不是主窗口的调用
 * 一律拒绝（子框架、将来的其他窗口或内嵌页面都在此列）。
 *
 * 取不到来源信息时放行，不因为平台差异误伤正常调用；只有能明确判定「不是主窗口」才拒绝。
 * 放行的那一部分由另外两条限制兜住：主窗口只显示应用自己的页面（index.ts 里用 isOwnPage 拒绝导航到别处，
 * 预加载脚本不会跟着跑到别的页面上）；子框架默认不加载预加载脚本，本来就没有可调用的接口。
 * 这个文件必须是 index.ts 的第一个导入：它的模块体先于其他模块执行，包好之后别的模块才开始注册通道。
 */
import { ipcMain, type WebContents } from 'electron'
import { ptyDebugLog } from './pty'

/** 主窗口的 webContents 编号；窗口还没建的时候是 -1（那时也没有页面能调用） */
let trustedId = -1

function fromTrustedFrame(e: unknown): boolean {
  if (trustedId < 0) return true
  const ev = e as { sender?: { id?: unknown } | null; senderFrame?: { parent?: unknown } | null } | null
  const sender = ev?.sender
  if (!sender || typeof sender.id !== 'number') return true
  if (sender.id !== trustedId) return false
  try {
    if (ev.senderFrame && ev.senderFrame.parent != null) return false
  } catch {
    /* 取不到帧信息：来源已经是主窗口，放行 */
  }
  return true
}

function noteBlocked(channel: string, kind: string): void {
  try {
    ptyDebugLog('ipc', `blocked ${kind} from untrusted sender: ${String(channel)}`)
  } catch {
    /* 记不了日志不影响拦截 */
  }
}

/**
 * 主窗口可以显示的页面只有应用自己的那一处。own = 应用页面的地址：开发时是开发服务器的地址
 * （同一个来源里的页面都算），打包后是渲染层目录的地址（这个目录下的本地文件都算）。
 * 其余地址一律不算——包括本地磁盘上别的 HTML 文件：预加载脚本跟着窗口走，页面被导航到别处，
 * 那个页面就能用它调用主进程。
 */
export function isOwnPage(url: string, own: string): boolean {
  let u: URL
  try { u = new URL(url) } catch { return false }
  if (u.protocol === 'http:' || u.protocol === 'https:') {
    try { return !!own && u.origin === new URL(own).origin } catch { return false }
  }
  if (u.protocol !== 'file:') return false
  const base = own.endsWith('/') ? own : own + '/'
  return u.href === base || u.href.startsWith(base)
}

export function setTrustedWebContents(wc: WebContents | null): void {
  trustedId = wc ? wc.id : -1
}

const origHandle = ipcMain.handle.bind(ipcMain)
ipcMain.handle = ((channel: string, listener: (e: Electron.IpcMainInvokeEvent, ...args: unknown[]) => unknown) =>
  origHandle(channel, (e: Electron.IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!fromTrustedFrame(e)) {
      noteBlocked(channel, 'invoke')
      return Promise.reject(new Error('ipc: untrusted sender'))
    }
    return listener(e, ...args)
  })) as typeof ipcMain.handle

const origOn = ipcMain.on.bind(ipcMain)
ipcMain.on = ((channel: string, listener: (e: Electron.IpcMainEvent, ...args: unknown[]) => void) =>
  origOn(channel, (e: Electron.IpcMainEvent, ...args: unknown[]) => {
    if (fromTrustedFrame(e)) listener(e, ...args)
    else noteBlocked(channel, 'event')
  })) as typeof ipcMain.on
