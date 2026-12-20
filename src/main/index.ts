/* 必须排在第一位：这个模块在被加载时就包好 ipcMain，后面的模块注册的通道才都经过调用方核对 */
import { setTrustedWebContents, isOwnPage } from './ipc-guard'
import { app, shell, BrowserWindow, dialog, ipcMain } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'node:url'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { createPty, ptyDebugLog, ptyDebugLogWriteDirect, type PtySession } from './pty'
import { isDevBuild } from './runner-policy'
import { acpStart, acpSessionNew, acpPrompt, acpCancel, acpClose, acpPermissionResponse, acpAuthenticate, acpSetMode, acpSetModel } from './acp'
import {
  connectSsh, sshWrite, sshResize, sshClose, sftpList, sshLog, ensureSftp, reconnectNow,
  khInit, khList, khDelete, khAnswer, loopbackRotateHostKey, type SshSession
} from './ssh'
import { vaultInit } from './vault'
import { vaultPut, vaultGet, vaultDelete, vaultList, vaultMode } from './vault'
import {
  sessionsInit, sessionsList, sessSaveGroup, sessDeleteGroup,
  sessSaveProfile, sessDeleteProfile, sessGetSecret, sessMarkUsed
} from './sessions'
import type { SessionProfile } from './sessions'
import { agentsInit, agentsList, agentsSave, agentsDelete } from './agents'
import { pluginsInit, pluginsList, pluginsCommands, pluginsSetEnabled, pluginsExec, pluginsPanelRender, pluginsTabRender } from './plugins'
import { keysList, keysGenerate, keysReadPub, keysDelete } from './keys'
import { gitBranches, gitCheckout, gitDiffFile } from './git-bridge'
import * as iconv from 'iconv-lite'
import { connectTelnet, connectSerial, telnetWrite, telnetResize, telnetClose, type TelnetSession, type SerialConfig, telnetSetPump, telnetClearPump } from './telnet'
import { ecsWorker } from './ecs-worker'
import { ciInit, ciStart, ciStatus, ciStepOutput, ciStop, ciAutostartSet, ciTaskExportText, ciReadState, type CiCfg } from './ci-worker'
import { sessionLogStart, sessionLogWrite, sessionLogStop, sessionLogStatus, sessionLogStopAll, sessionLogFiles, sessionLogRead, sessionLogDelete } from './session-log'
import { diagExport } from './diag-export'
import { vncConnect, vncDisconnect, vncBridgeStatus } from './vnc-bridge'
import { rdpAvailable, rdpConnect, rdpSendMouse, rdpSendKey, rdpClose, rdpSelfTest } from './rdp-bridge'
import { vaultList, vaultMode } from './vault'
import { agentStatus, agentSelftest } from './ssh-agent'
import * as ftp from './ftp-bridge'
import { remoteAccess } from './remote-access'
import { netScan, netScanCancel, netPing, netDns, netSweep, netSweepFingerprint, netTestEcho } from './nettool'
import { devenvInit, dvHome, dvExecCollect } from './devenv'
import { hueInit } from './hue'
import { huePickTar, huePickFile, hueShellEnv, hueEnvRegister, hueEnvUnregister, hueEnvList } from './hue'
import { taskEnvInit } from './task-env'
import { runnerHost } from './runner-host'
import { fwdList, fwdAdd, fwdRemove, fwdSelftest, fwdAddSocks, fwdSocksSelftest, fwdAddRemote, fwdRemoveRemote } from './fwd'
import {
  localRoots, localList, localMkdir, localRename, localDelete, localTestFile,
  sftpLs, sftpMkdir, sftpRename, sftpDelete, sftpChmod,
  sftpReadText, sftpWriteText, xferSetLimit, xferGetLimit,
  xferSetSink, xferList, xferStart, xferPause, xferResume, xferCancel
} from './xfer'

let mainWindow: BrowserWindow | null = null
type AnySession = (PtySession & { kind?: undefined }) | SshSession | TelnetSession
const sessions = new Map<number, AnySession>()

function isSsh(s: AnySession): s is SshSession {
  return s.kind === 'ssh'
}

function isTelnet(s: AnySession): s is TelnetSession {
  return s.kind === 'telnet'
}

// 关闭 pty: 先关读流(停止读泵)再 SIGHUP。直接 kill 只发信号, 子进程死后
// 读泵下一次轮询 master fd 必然撞 EIO(在途读噪音, 见 dev-notes M2 坑/T08.1)。
// destroy() 在 node-pty 的 IPty 类型上未声明, 但 UnixTerminal 实例必有。
function closePty(pty: PtySession['pty']): void {
  const t = pty as unknown as { destroy?: () => void; kill: (sig?: string) => void }
  if (typeof t.destroy === 'function') t.destroy()
  else t.kill()
}

// ConPTY 管道在会话终止/HMR 重挂载时可能抛 EPIPE——兜底防主进程崩溃
process.on('uncaughtException', (err) => {
  const msg = String((err as Error)?.message ?? err)
  if (msg.includes('EPIPE') || msg.includes('EIO')) {
    console.warn('[main] ignored pipe error:', msg)
    return
  }
  console.error('[main] uncaught:', err)
  try { require('./pty').ptyDebugLog('uncaught', String((err as Error)?.stack ?? err).slice(0, 1200)) } catch { /* last resort */ }
})

// Warm up node:crypto at boot, single-threaded, before any SSH traffic.
// On HarmonyOS the first connect in a fresh process intermittently wedges
// the main loop forever right after the ssh client receives the server
// host key (idle CPU, libuv timers never fire again -> no readyTimeout,
// no failTimer). The trigger is likely lazy provider initialization
// inside BoringSSL racing with other threads. Forcing every primitive
// ssh2 needs (random, hash, rsa keygen/sign/verify, x25519 DH, aead
// cipher) to initialize here serializes that init at boot, where a
// failure is at least visible instead of mid-session.
try {
  const crypto = require('node:crypto') as typeof import('node:crypto')
  crypto.randomBytes(32)
  crypto.createHash('sha256').update('warmup').digest()
  const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  const data = Buffer.from('warmup')
  const sig = crypto.sign('SHA256', data, kp.privateKey)
  crypto.verify('SHA256', data, kp.publicKey, sig)
  const a = crypto.generateKeyPairSync('x25519')
  const b = crypto.generateKeyPairSync('x25519')
  crypto.diffieHellman({ privateKey: a.privateKey, publicKey: b.publicKey })
  const key = crypto.randomBytes(32)
  const iv = crypto.randomBytes(12)
  // 注意: 本机 BoringSSL provider 缺 chacha20-poly1305("Unknown cipher", 见 dev-notes M2),
  // 用 aes-256-gcm 做对称加密 warmup(实测可用)
  const c = crypto.createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([c.update(data), c.final(), c.getAuthTag()])
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv)
  d.setAuthTag(enc.subarray(enc.length - 16))
  crypto.pseudoRandomBytes(16)
  sshLog('[main] crypto-warmup ok')
} catch (err) {
  sshLog('[main] crypto-warmup failed ' + String(err))
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    // UX batch 1 spike: ask the OHOS port for a decorless window; the
    // in-app menubar (#menubar, .mb-winctl + .mb-drag) takes over chrome
    // duties. If the port ignores it the system title bar stays (harmless).
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#101418',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
    /* 1280×800 起手在高分屏上不撑满（用户 2026-10-10 报）——显示后即最大化 */
    try { mainWindow?.maximize() } catch { /* 部分端口不支持时保持原尺寸 */ }
  })

  /* 这里不拦 close 事件：到达这里的关闭请求（系统发起的关闭、「文件 → 退出」）都表示退出应用，见 window-all-closed。
   * 应用自己的关闭按钮不走 close（下面的 win:close）。从这一刻起日志直接写文件，退出时的几行才会留在文件里 */
  mainWindow.on('close', () => {
    ptyDebugLogWriteDirect()
    ptyDebugLog('window', 'closing the window in order to quit the app')
  })

  /* 窗口关掉之后不再留着一个已经销毁的窗口：之后往窗口发消息的地方按「没有窗口」处理 */
  mainWindow.on('closed', () => { mainWindow = null })

  /* localStorage 持久化桥：ArkWeb localStorage 随 bm uninstall 全部丢失（开发
   * 期间每次装机都重置）。关键状态写到用户 HOME（/storage/Users/currentUser/
   * .polaris-state.json），页面加载后注回 localStorage。 */
  mainWindow.webContents.on('dom-ready', () => {
    try {
      const stateFile = path.join(dvHome(app.getPath('userData')).home, '.polaris-state.json')
      const saved = fs.readFileSync(stateFile, 'utf8')
      const entries = JSON.parse(saved) as Record<string, string>
      const inject = Object.entries(entries)
        .map(([k, v]) => `try{if(!localStorage.getItem(${JSON.stringify(k)}))localStorage.setItem(${JSON.stringify(k)},${JSON.stringify(v)})}catch(e){}`)
        .join(';')
      if (inject) {
        void mainWindow?.webContents.executeJavaScript(inject, true)
          .then(() => ptyDebugLog('persist', `injected ${Object.keys(entries).length} keys from user HOME`))
          .catch(() => { /* page may not be ready */ })
      }
    } catch {
      /* first boot or file gone: nothing to inject */
    }
  })

  /* 渲染层主动保存（IPC 通知）→ 写入用户 HOME 文件 */
  ipcMain.on('persist:save', (_e, data: Record<string, string>) => {
    try {
      const stateFile = path.join(dvHome(app.getPath('userData')).home, '.polaris-state.json')
      fs.writeFileSync(stateFile, JSON.stringify(data, null, 1), 'utf8')
      ptyDebugLog('persist', `saved ${Object.keys(data).length} keys to user HOME`)
    } catch (e) {
      ptyDebugLog('persist', `save failed: ${String(e).slice(0, 60)}`)
    }
  })
  // renderer console -> pty-debug.log: E2E asserts on renderer-side
  // instrumentation ([settings]/[split]/[fit]/[ssh]...); OHOS main stdout is
  // invisible, so forward every console-message into the same log file.
  /* 只有应用自己的主窗口可以调用主进程的通道（ipc-guard） */
  setTrustedWebContents(mainWindow.webContents)
  mainWindow.webContents.on('console-message', (_e, _level, message) => {
    ptyDebugLog('renderer', message)
  })
  mainWindow.webContents.setWindowOpenHandler((details) => {
    /* 页面请求打开新窗口：只放行网页地址，与 misc:open-external 同一条规则（其他协议一律不交给系统） */
    const u = String(details.url || '')
    if (/^https?:\/\//i.test(u)) void shell.openExternal(u)
    return { action: 'deny' }
  })
  /* 主窗口只显示应用自己的页面。预加载脚本跟着窗口走：页面要是被导航到别的页面（包括本地磁盘上的另一个
     HTML 文件），那个页面就能用它调用主进程。应用自己的页面不会导航到别处，外面的网页地址由上面的
     新窗口处理交给系统浏览器。用 API 发起的加载（下面的 loadURL / loadFile）不经过这里 */
  const ownPage = process.env['ELECTRON_RENDERER_URL'] || pathToFileURL(join(__dirname, '../renderer')).href
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (isOwnPage(url, ownPage)) return
    e.preventDefault()
    ptyDebugLog('ipc', `blocked navigation to ${String(url).slice(0, 120)}`)
  })

  // electron-vite dev 走 HMR server, 生产加载本地文件
  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/* ---------------- PTY IPC ---------------- */

ipcMain.handle('pty:create', (_e, opts: { cols: number; rows: number; cwd?: string; hue?: string; cname?: string; userShell?: string }) => {
  /* 原生 cwd+env（openpty 语义）：cwd=HOME，env 只补 HOME（PATH 等留给 shell/profile——用户要求不注入 $HOME/usr/local/bin）。
   * 历史"OHOS 上 cwd 秒退"结论已过时（2026-10-13 真机复测存活）；cd 注入废除。
   * hue 模式：hue-init 包镜像内 /bin/sh = 交互式 HUE 容器终端（hueShellEnv 供 env）。 */
  let shell: string | undefined
  let shellArgs: string[] | undefined
  let env: Record<string, string>
  let cwd: string
  if (opts.hue) {
    const hs = hueShellEnv(opts.hue)
    /* 渲染层约定：id=-1 + shell 字段携带错误文本（同 ssh 路径） */
    if (!hs || hs.error) return { id: -1, shell: 'error: ' + ((hs && hs.error) || 'hue-shell-unavailable') }
    shell = hs.file
    shellArgs = hs.args
    env = hs.env
    cwd = hs.cwd
  } else {
    const home = dvHome(app.getPath('userData')).home || '/storage/Users/currentUser'
    const baseEnv: Record<string, string> = {}
    for (const [k, v] of Object.entries(process.env)) {
      if (typeof v === 'string') baseEnv[k] = v
    }
    baseEnv.HOME = home
    env = baseEnv
    cwd = opts.cwd || home
  }
  const s = createPty({ cols: opts.cols, rows: opts.rows, cwd, env, shell, args: shellArgs, userShell: opts.userShell })
  sessions.set(s.id, s)
  if (opts.hue) {
    /* tracePid = hue-init 进程（node-pty 直接子进程），进程监控树的根；cname = Run 对话框容器名 */
    const tp = (s.pty as unknown as { pid?: number }).pid || 0
    hueEnvRegister(s.id, opts.hue, tp, opts.cname)
  }
  s.pty.onData((data) => {
    sessionLogWrite(s.id, data)
    mainWindow?.webContents.send('pty:data', s.id, data)
  })
  s.pty.onExit(({ exitCode }) => {
    /* 死亡现场诊断：id + code + 容器标记（129=SIGHUP 追凶用） */
    ptyDebugLog('exit', `id=${s.id} code=${exitCode}${opts.hue ? ' hue' : ''}`)
    mainWindow?.webContents.send('pty:exit', s.id, exitCode)
    if (opts.hue) hueEnvUnregister(s.id)
    if (!isSsh(s)) {
      // 子进程已退出: 关闭读泵, 避免残留轮询撞 EIO
      try {
        closePty(s.pty)
      } catch {
        /* noop */
      }
    }
    sessions.delete(s.id)
  })
  /* hue 模式：返回实际容器名（含主进程自动生成），渲染层据此命名终端标签页 */
  const hueRec = opts.hue ? hueEnvList().find((e) => e.ptyId === s.id) : null
  return { id: s.id, shell: s.pty.process ?? 'shell', cname: hueRec ? hueRec.name : undefined }
})

ipcMain.on('pty:write', (_e, id: number, data: string) => {
  const s = sessions.get(id)
  if (!s) return
  if (isSsh(s)) sshWrite(s, data)
  else if (isTelnet(s)) telnetWrite(s, data)
  else s.pty.write(data)
})

ipcMain.on('pty:resize', (_e, id: number, cols: number, rows: number) => {
  const s = sessions.get(id)
  if (!s) return
  try {
    if (isSsh(s)) sshResize(s, cols, rows)
    else if (isTelnet(s)) telnetResize(s, cols, rows)
    else s.pty.resize(cols, rows)
  } catch {
    /* 窗口极小时 ConPTY 可能拒绝 resize, 忽略 */
  }
})

ipcMain.on('pty:kill', (_e, id: number) => {
  const s = sessions.get(id)
  if (s) {
    try {
      if (isSsh(s)) sshClose(s)
      else if (isTelnet(s)) telnetClose(s)
      else closePty(s.pty)
    } catch {
      /* already dead */
    }
  }
  sessions.delete(id)
})

/* ---------------- SSH IPC ---------------- */

ipcMain.handle(
  'ssh:create',
  (
    _e,
    opts: {
      host: string
      port: number
      username: string
      password: string
      cols: number
      rows: number
      keepaliveInterval?: number
      jump?: { host: string; port: number; username: string; password: string }
    }
  ) => {
    return new Promise<{ id: number; shell: string }>((resolve) => {
      connectSsh({
        host: opts.host,
        port: opts.port,
        username: opts.username,
        password: opts.password,
        cols: opts.cols,
        rows: opts.rows,
        keepaliveInterval: opts.keepaliveInterval ?? 15000,
        jump: opts.jump,
        onData: () => { /* rewired with concrete id after resolve */ },
        onEnd: () => { /* rewired with concrete id after resolve */ },
        onStatus: (state, attempt) => {
          /* M4-SSH-03: reconnect state pushed to the renderer */
          mainWindow?.webContents.send('ssh:status', opts.host, state, attempt)
        }
      })
        .then((s) => {
          /* rewire pumps with the concrete session id */
          s.onData = (chunk) => { sessionLogWrite(s.id, chunk); mainWindow?.webContents.send('pty:data', s.id, chunk) }
          s.onEnd = (code) => {
            mainWindow?.webContents.send('pty:exit', s.id, code)
            sessions.delete(s.id)
          }
          s.onStatus = (state, attempt) => {
            mainWindow?.webContents.send('ssh:status', String(s.id), state, attempt)
          }
          sessions.set(s.id, s)
          resolve({ id: s.id, shell: 'ssh:' + s.label })
        })
        .catch((err) => {
          sshLog('[ssh] create-failed ' + String(err))
          resolve({ id: -1, shell: String((err as Error)?.message ?? err) })
        })
    })
  }
)

/* M4-SSH-03 manual reconnect (after give-up) */
ipcMain.handle('ssh:set-charset', (_e, id: number, cs: string) => {
  const s = sessions.get(id)
  if (s && (cs === 'utf8' || cs === 'gbk')) (s as SshSession).charset = cs
  return { ok: !!s }
})
ipcMain.handle('ssh:reconnect', async (_e, id: number) => {
  const s = sessions.get(id)
  if (!s || !isSsh(s)) return { ok: false, error: 'no ssh session' }
  if (s.reconnect) {
    s.reconnect.stopped = false
    s.reconnect.attempts = 0
  }
  try {
    const ok = await reconnectNow(s)
    return { ok }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})

/* ---------------- 文件读写 IPC (M6 编辑器) ----------------
   沙箱根：userData/notes + cache + tmp（与 SFTP 本地浏览一致的边界） */

const noteRoot = (): string => {
  const root = join(app.getPath('userData'), 'notes')
  try {
    noteFs.mkdirSync(root, { recursive: true })
  } catch {
    /* exists */
  }
  return root
}
const noteFs = require('node:fs') as typeof import('node:fs')

function noteSafePath(name: string): string {
  /* only basenames; no traversal out of the notes root */
  const base = String(name || '').replace(/[\/]/g, '_').replace(/^\.+/, '_')
  return join(noteRoot(), base)
}

ipcMain.handle('file:list-notes', () => {
  try {
    const files = noteFs
      .readdirSync(noteRoot())
      .filter((f) => noteFs.statSync(join(noteRoot(), f)).isFile())
      .map((f) => ({ name: f, size: noteFs.statSync(join(noteRoot(), f)).size }))
    return { ok: true, root: noteRoot(), files }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
/* C32-2 encoding: BOM sniff -> strict-utf8 test -> GBK fallback; explicit
   enc param wins. Returns the detected/used encoding so the editor UI can
   show and re-save consistently. */
function decodeNote(buf: Buffer, enc?: string): { content: string; used: string } {
  const want = String(enc || 'auto').toLowerCase()
  if (want !== 'auto') {
    return { content: iconv.decode(buf, want), used: want }
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { content: buf.slice(3).toString('utf8'), used: 'utf8' }
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return { content: iconv.decode(buf.slice(2), 'utf-16le'), used: 'utf-16le' }
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return { content: iconv.decode(buf.slice(2), 'utf-16be'), used: 'utf-16be' }
  }
  const asUtf8 = buf.toString('utf8')
  const reEnc = Buffer.from(asUtf8, 'utf8')
  if (reEnc.equals(buf)) return { content: asUtf8, used: 'utf8' }
  return { content: iconv.decode(buf, 'gbk'), used: 'gbk' }
}

ipcMain.handle('file:read-note', (_e, name: string, enc?: string) => {
  try {
    const r = decodeNote(noteFs.readFileSync(noteSafePath(name)), enc)
    return { ok: true, content: r.content, enc: r.used }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('file:write-note', (_e, name: string, content: string, enc?: string) => {
  try {
    const want = String(enc || 'utf8').toLowerCase()
    let buf: Buffer
    if (want === 'utf8') buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(content, 'utf8')])
    else if (want === 'utf8-noBOM') buf = Buffer.from(content, 'utf8')
    else buf = iconv.encode(content, want)
    noteFs.writeFileSync(noteSafePath(name), buf)
    return { ok: true, path: noteSafePath(name), bytes: buf.length }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
/* 笔记删除（此前面板只过滤内存列表，重开面板文件复活——审计 P0 修复） */
ipcMain.handle('file:delete-note', (_e, name: string) => {
  try {
    noteFs.unlinkSync(noteSafePath(name))
    return { ok: true }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})

/* ---------------- M7 插件框架 IPC ---------------- */
ipcMain.handle('plugin:list', () => pluginsList())
ipcMain.handle('plugin:commands', () => pluginsCommands())
ipcMain.handle('plugin:set-enabled', (_e, id: string, on: boolean) => pluginsSetEnabled(id, on))
ipcMain.handle('plugin:exec', (_e, pluginId: string, commandId: string, args?: unknown[]) =>
  pluginsExec(pluginId, commandId, args))
ipcMain.handle('plugin:panel-render', (_e, pluginId: string, panelId: string, state?: unknown) =>
  pluginsPanelRender(pluginId, panelId, state))
ipcMain.handle('plugin:tab-render', (_e, pluginId: string, tabId: string, state?: unknown) =>
  pluginsTabRender(pluginId, tabId, state))

/* G2/C21 key manager */
ipcMain.handle('keys:list', () => keysList())
ipcMain.handle('keys:generate', (_e, kind: 'rsa' | 'ecdsa' | 'ed25519', bits: number, name: string, passphrase: string) =>
  keysGenerate(kind, bits, name, passphrase))
ipcMain.handle('keys:read-pub', (_e, name: string) => keysReadPub(name))
ipcMain.handle('keys:delete', (_e, name: string) => keysDelete(name))
ipcMain.handle('git:branches', (_e, repo: string) => gitBranches(repo))
ipcMain.handle('git:checkout', (_e, repo: string, branch: string) => gitCheckout(repo, branch))
ipcMain.handle('git:diff-file', (_e, repo: string, file: string) => gitDiffFile(repo, file))

/* C32-2 multi-document search: grep every note, return file:line:text hits */
ipcMain.handle('file:search-notes', (_e, q: string) => {
  try {
    const needle = String(q || '')
    if (!needle) return { ok: true, hits: [] }
    const out: Array<{ name: string; line: number; text: string }> = []
    for (const f of noteFs.readdirSync(noteRoot())) {
      try {
        const r = decodeNote(noteFs.readFileSync(join(noteRoot(), f)))
        r.content.split('\n').forEach((l, i) => {
          if (l.includes(needle) && out.length < 100) out.push({ name: f, line: i + 1, text: l.slice(0, 120) })
        })
      } catch { /* unreadable */ }
    }
    return { ok: true, hits: out }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})

/* C1: terminal link matcher opens external URLs (http/https only) */
/* F3 send direction: stage files (notes or recv dir) on the session and
   type `rz` into the remote shell; the sentry's send branch drains them */
ipcMain.handle('zm:send', (_e, sshId: number, source: 'notes' | 'recv', names: string[]) => {
  const s = sshOf(sshId)
  if (!s || !s.stream) return { ok: false, error: 'no ssh session' }
  const base = source === 'recv' ? join(app.getPath('userData'), 'recv') : noteRoot()
  const staged: Array<{ name: string; bytes: Buffer }> = []
  for (const n of (names || []).slice(0, 5)) {
    const safe = String(n).replace(/[\\/]/g, '_')
    try {
      staged.push({ name: safe, bytes: noteFs.readFileSync(join(base, safe)) })
    } catch {
      ptyDebugLog('zm', 'stage-miss ' + safe)
    }
  }
  if (!staged.length) return { ok: false, error: 'no readable files' }
  s.zmPending = (s.zmPending || []).concat(staged)
  try { s.stream.write('rz' + String.fromCharCode(13)) } catch {
    return { ok: false, error: 'stream gone' }
  }
  ptyDebugLog('zm', `send-staged n=${staged.length} source=${source}`)
  return { ok: true, count: staged.length }
})

ipcMain.handle('app:get-version', () => ({
  /* 版本号后缀只看构建类型（构建期常量，见 electron.vite.config.ts）：开发版带 -dev，
     供终端欢迎信息等处区分；调试通道是否编进包里也由同一个常量决定，不再看版本号字符串 */
  version: (app.getVersion() !== '0.0.0' ? app.getVersion() : '1.0.0') + (isDevBuild() ? '-dev' : ''),
  build: 'hap'
}))
ipcMain.handle('misc:open-external', (_e, url: string) => {
  const u = String(url || '')
  if (!/^https?:\/\//i.test(u)) return { ok: false, error: 'http/https only' }
  void shell.openExternal(u)
  return { ok: true }
})

/* ---------------- Telnet IPC (M5) ---------------- */

ipcMain.handle(
  'telnet:create',
  (_e, opts: { host: string; port: number; cols: number; rows: number }) => {
    return new Promise<{ id: number; shell: string }>((resolve) => {
      connectTelnet({
        host: opts.host,
        port: opts.port,
        cols: opts.cols,
        rows: opts.rows,
        onData: () => { /* rewired below */ },
        onEnd: () => { /* rewired below */ }
      })
        .then((s) => {
          telnetSetPump(s.id, (chunk) => {
            try { sessionLogWrite(s.id, chunk) } catch { /* 无录制时跳过 */ }
            try {
              /* telnet 远端可回非 UTF-8 字节（lone surrogate 致 ipc 序列化抛错）——经 Buffer 传输 */
              mainWindow?.webContents.send('pty:data', s.id, Buffer.from(chunk, 'binary'))
            } catch (e) { ptyDebugLog('telnet', `pump-send-err ${String(e).slice(0, 120)}`) }
          })
          s.onEnd = (code) => {
            telnetClearPump(s.id)
            try { mainWindow?.webContents.send('pty:exit', s.id, code) } catch { /* 窗口销毁 */ }
            sessions.delete(s.id)
          }
          sessions.set(s.id, s)
          resolve({ id: s.id, shell: 'telnet:' + s.label })
        })
        .catch((err) => {
          resolve({ id: -1, shell: String((err as Error)?.message ?? err) })
        })
    })
  }
)

/* ---------------- 网络工具箱 IPC (M5) ---------------- */

ipcMain.handle('net:scan-cancel', (_e, scanId: string) => {
  netScanCancel(scanId)
  return { ok: true }
})
ipcMain.handle('net:scan', async (_e, host: string, startPort: number, endPort: number, scanId?: string) => {
  try {
    const r = await netScan(host, startPort, endPort, scanId)
    return { ok: true, results: r.results, cancelled: r.cancelled }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('net:ping', async (_e, host: string, port: number, count: number) => {
  try {
    return { ok: true, results: await netPing(host, port, count) }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('net:dns', async (_e, host: string) => {
  try {
    return { ok: true, ...(await netDns(host)) }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('net:sweep', async (_e, base: string, port: number, maskBits: number) => {
  try {
    return { ok: true, results: await netSweep(base, port, maskBits) }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
/* G10: sweep + per-host service fingerprint (ssh/http/https/rdp/vnc/http-alt) */
ipcMain.handle('net:sweep-fp', async (_e, base: string, port: number, maskBits: number) => {
  try {
    return { ok: true, results: await netSweepFingerprint(base, port, maskBits) }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})

/* C30: Wake-on-LAN — send a magic packet (6×0xFF + 16×MAC) via UDP broadcast */
ipcMain.handle('net:wol', async (_e, mac: string) => {
  const clean = String(mac || '').replace(/[^0-9a-fA-F]/g, '').toLowerCase()
  if (clean.length !== 12) return { ok: false, error: 'MAC 地址格式错误（需要 12 位十六进制）' }
  const pkt = Buffer.alloc(102) /* 6 sync + 16 × 6 MAC */
  for (let i = 0; i < 6; i++) pkt[i] = 0xff
  const macBytes = Buffer.from(clean, 'hex')
  for (let i = 0; i < 16; i++) macBytes.copy(pkt, 6 + i * 6)
  return new Promise((resolve) => {
    const dgram = require('node:dgram') as typeof import('node:dgram')
    const sock = dgram.createSocket('udp4')
    sock.on('error', (err: Error) => { resolve({ ok: false, error: err.message }); try { sock.close() } catch { /* gone */ } })
    sock.bind(() => {
      sock.setBroadcast(true)
      sock.send(pkt, 0, pkt.length, 9, '255.255.255.255', (err) => {
        try { sock.close() } catch { /* gone */ }
        if (err) resolve({ ok: false, error: String(err.message) })
        else { ptyDebugLog('wol', `sent mac=${clean}`); resolve({ ok: true }) }
      })
    })
    setTimeout(() => { try { sock.close() } catch { /* gone */ }; resolve({ ok: false, error: 'timeout' }) }, 5000)
  })
})
ipcMain.handle('net:test-echo', () => netTestEcho())

/* ---------------- 端口转发 IPC (M5) ---------------- */

ipcMain.handle('fwd:list', () => fwdList())
ipcMain.handle('fwd:add', (_e, sshId: number, localPort: number, destHost: string, destPort: number) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  const rule = fwdAdd(s.client, localPort, destHost, destPort)
  return { ok: true, rule }
})
ipcMain.handle('fwd:remove', (_e, id: number) => {
  fwdRemove(id)
  return { ok: true }
})
ipcMain.handle('fwd:add-socks', (_e, sshId: number, localPort: number) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  const rule = fwdAddSocks(s.client, localPort)
  return { ok: true, rule }
})
ipcMain.handle('fwd:socks-selftest', async () => {
  try {
    return { ok: true, result: await fwdSocksSelftest() }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('fwd:add-remote', (_e, sshId: number, remotePort: number, destHost: string, destPort: number, bindAddr?: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  const rule = fwdAddRemote(s.client, remotePort, destHost, destPort, bindAddr || '127.0.0.1')
  return { ok: true, rule }
})
ipcMain.handle('fwd:remove-remote', (_e, sshId: number, remotePort: number) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  fwdRemoveRemote(s.client, remotePort)
  return { ok: true }
})
ipcMain.handle('fwd:selftest', async () => {
  /* connect to the app's own loopback sshd from inside main - the UI-level
     first-connect wedge can never apply to this path */
  const { connectSsh } = await import('./ssh')
  const connect = async (): Promise<import('ssh2').Client> => {
    const sess = await connectSsh({
      host: '2222',
      port: 22,
      username: '',
      password: '',
      cols: 80,
      rows: 24,
      onData: () => { /* selftest does not read the shell */ },
      onEnd: () => { /* noop */ }
    })
    return sess.client
  }
  /* hard timeout: the loopback ssh FIRST connect can wedge the main loop
     forever (device-level, same family as T17.4+ - timers never fire), so
     the selftest promise may never settle; race it and report the wedge */
  const timeout = new Promise<{ ok: boolean; error: string }>((res) =>
    setTimeout(() => res({ ok: false, error: 'selftest timeout (loopback ssh first-connect wedge)' }), 20000)
  )
  const run = fwdSelftest(connect).then(
    (result) => ({ ok: true, result }),
    (err) => ({ ok: false, error: String((err as Error).message) })
  )
  return await Promise.race([run, timeout])
})

/* ---------------- Serial (RFC2217) IPC (M5) ---------------- */

ipcMain.handle(
  'serial:create',
  (_e, opts: { host: string; port: number; serial: SerialConfig }) => {
    return new Promise<{ id: number; shell: string }>((resolve) => {
      connectSerial({
        host: opts.host,
        port: opts.port,
        serial: opts.serial,
        onData: () => { /* rewired below */ },
        onEnd: () => { /* rewired below */ }
      })
        .then((sess) => {
          telnetSetPump(sess.id, (chunk) => {
            try { sessionLogWrite(sess.id, chunk) } catch { /* 无录制时跳过 */ }
            try { mainWindow?.webContents.send('pty:data', sess.id, chunk) } catch { /* 窗口销毁 */ }
          })
          ;(sess as unknown as { onEnd: (c: number) => void }).onEnd = (code) => {
            try { mainWindow?.webContents.send('pty:exit', sess.id, code) } catch { /* 窗口销毁 */ }
            sessions.delete(sess.id)
          }
          sessions.set(sess.id, sess as unknown as AnySession)
          resolve({ id: sess.id, shell: 'serial:' + sess.label })
        })
        .catch((err) => {
          resolve({ id: -1, shell: String((err as Error)?.message ?? err) })
        })
    })
  }
)

ipcMain.handle('sftp:list', (_e, id: number, dir: string) => {
  const s = sessions.get(id)
  if (!s || !isSsh(s)) return Promise.reject(new Error('not an ssh session: ' + id))
  return sftpList(s, dir || '.')
})

/* ---------------- ACP host IPC ---------------- */

ipcMain.handle(
  'acp:start',
  (_e, profile?: { name?: string; cmd?: string; args?: string; env?: string; cwd?: string }) =>
    acpStart(profile)
)

/* ---------------- shot service: system screenshot can not capture GPU layer on this device,
   so poll a flag file and capture the page ourselves ---------------- */

const shotFs = require('node:fs') as typeof import('node:fs')
const shotPath = require('node:path')
function captureAndSave(): void {
  const L = (m: string) => ptyDebugLog('shot', m)
  const win = BrowserWindow.getAllWindows()[0]
  if (!win) return
  // CDP screenshot first: independent compositor path, works even when
  // both display snapshot and webContents.capturePage return black frames.
  // Ported Electron exposes callback-style sendCommand, so accept both styles.
  const cdpShot = new Promise<string | null>((resolve) => {
    try {
      const dbg = win.webContents.debugger
      try {
        if (!dbg.isAttached()) dbg.attach('1.3')
      } catch {
        resolve(null)
        return
      }
      let settled = false
      try {
        const raw = (dbg.sendCommand as unknown as (
          m: string, p?: object, cb?: (e: unknown, r?: { data?: string }) => void
        ) => unknown)('Page.captureScreenshot', { format: 'png' }, (err, res) => {
          settled = true
          if (err || !res || !res.data) resolve(null)
          else resolve(res.data)
        })
        if (raw && typeof (raw as { then?: unknown }).then === 'function') {
          ;(raw as Promise<{ data?: string }>)
            .then((res) => resolve(res && res.data ? res.data : null))
            .catch(() => resolve(null))
        } else if (!settled) {
          setTimeout(() => { if (!settled) resolve(null) }, 4000)
        }
      } catch {
        resolve(null)
      }
    } catch {
      resolve(null)
    }
  })
  cdpShot
    .then((data) => {
      if (data) {
        const out = shotPath.join(app.getPath('cache' as Parameters<typeof app.getPath>[0]), 'shot-' + Date.now() + '.png')   /* 'cache' 不在 getPath 的参数类型里 */
        shotFs.writeFileSync(out, Buffer.from(data, 'base64'))
        L('saved cdp ' + out)
        return null
      }
      L('cdp unavailable, fallback capturePage')
      return win.webContents.capturePage()
    })
    .then((img) => {
      if (!img) return
      const out = shotPath.join(app.getPath('cache' as Parameters<typeof app.getPath>[0]), 'shot-' + Date.now() + '.png')   /* 'cache' 不在 getPath 的参数类型里 */
      shotFs.writeFileSync(out, img.toPNG())
      L('saved page ' + out)
    })
    .catch((err) => L('all failed ' + String(err)))
}
ipcMain.handle('shot:capture', () => captureAndSave())
// Debug introspection: evaluate JS in the page via CDP Runtime.evaluate.
// expression must return a string (caller wraps with JSON.stringify if needed).
function cdpEval(expr: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const win = BrowserWindow.getAllWindows()[0]
      if (!win) {
        resolve(null)
        return
      }
      const dbg = win.webContents.debugger
      try {
        if (!dbg.isAttached()) dbg.attach('1.3')
      } catch {
        resolve(null)
        return
      }
      let settled = false
      try {
        const raw = (dbg.sendCommand as unknown as (
          m: string, p?: object, cb?: (e: unknown, r?: { result?: { value?: string } }) => void
        ) => unknown)('Runtime.evaluate', { expression: expr, returnByValue: true }, (err, res) => {
          settled = true
          if (err || !res || !res.result) resolve(null)
          else resolve(String(res.result.value ?? ''))
        })
        if (raw && typeof (raw as { then?: unknown }).then === 'function') {
          ;(raw as Promise<{ result?: { value?: string } }>)
            .then((res) => resolve(res && res.result ? String(res.result.value ?? '') : null))
            .catch(() => resolve(null))
        } else if (!settled) {
          setTimeout(() => { if (!settled) resolve(null) }, 4000)
        }
      } catch {
        resolve(null)
      }
    } catch {
      resolve(null)
    }
  })
}

/* ---------------- session logging (PARITY C3) ---------------- */
ipcMain.handle('sesslog:start', (_e, id: number) => sessionLogStart(Number(id)))
ipcMain.handle('sesslog:stop', (_e, id: number) => { sessionLogStop(Number(id)); return 'stopped' })
ipcMain.handle('sesslog:status', () => sessionLogStatus())
ipcMain.handle('sesslog:files', () => sessionLogFiles())
ipcMain.handle('sesslog:read', (_e, file: string) => sessionLogRead(String(file)))
ipcMain.on('sesslog:delete', (_e, file: string) => sessionLogDelete(String(file)))
ipcMain.handle('sesslog:rename', (_e, file: string, newName: string) => sessionLogRename(String(file), String(newName)))

/* W54: diagnostic export bundle */
ipcMain.handle('diag:export', (_e, opts: { logs?: boolean; debug?: boolean; sess?: boolean; scrub?: boolean }) =>
  diagExport(opts || {}))

/* W58: check for updates */
ipcMain.handle('update:check', async () => {
  try {
    const currentVersion = app.getVersion()
    const url = 'https://ohpcd.atomgit.com/api/version/latest'
    const res = await new Promise<{ ok: boolean; data?: { version?: string; notes?: string; downloadUrl?: string }; error?: string }>((resolve) => {
      const req = require('node:https') as typeof import('node:https').request extends never ? never : typeof import('node:https').request
      try {
        const r = (require('node:https') as typeof import('node:https')).get(url, { timeout: 8000 }, (resp) => {
          let body = ''
          resp.on('data', (c: Buffer) => { body += c.toString('utf8') })
          resp.on('end', () => {
            try { resolve({ ok: true, data: JSON.parse(body) }) } catch { resolve({ ok: false, error: 'bad response' }) }
          })
        })
        r.on('error', (e: Error) => resolve({ ok: false, error: e.message }))
        r.on('timeout', () => { r.destroy(); resolve({ ok: false, error: 'timeout' }) })
      } catch (e) { resolve({ ok: false, error: String(e) }) }
    })
    return { currentVersion, ...res }
  } catch (err) {
    return { currentVersion: app.getVersion(), ok: false, error: String((err as Error).message || err) }
  }
})

/* W49/W50: vault credentials + agent status */
ipcMain.handle('vault:list', () => ({ items: vaultList(), mode: vaultMode() }))
ipcMain.on('vault:delete', (_e, ref: string) => { vaultDeleteRef(ref) })
function vaultDeleteRef(ref: string) { try { require('./vault').vaultDelete(ref) } catch { /* noop */ } }
ipcMain.handle('agent:status', () => agentStatus())
ipcMain.handle('agent:selftest', () => agentSelftest())

/* ---------------- FTP bridge (PARITY A6) ---------------- */
ipcMain.handle('ftp:connect', (_e, o: Record<string, unknown>) => ftp.ftpConnect({
  host: String(o.host || ''), port: Number(o.port || 21),
  user: String(o.user || 'anonymous'), password: String(o.password || ''),
  secure: !!o.secure
}))
ipcMain.handle('ftp:list', (_e, id: number, p: string) => ftp.ftpList(Number(id), String(p || '.')))
ipcMain.handle('ftp:download', (_e, id: number, rp: string, lp: string) => ftp.ftpDownload(Number(id), rp, lp))
ipcMain.handle('ftp:upload', (_e, id: number, lp: string, rp: string) => ftp.ftpUpload(Number(id), lp, rp))
ipcMain.handle('ftp:delete', (_e, id: number, p: string, d: boolean) => ftp.ftpDelete(Number(id), p, !!d))
ipcMain.handle('ftp:rename', (_e, id: number, f: string, t: string) => ftp.ftpRename(Number(id), f, t))
ipcMain.handle('ftp:mkdir', (_e, id: number, p: string) => ftp.ftpMkdir(Number(id), p))
ipcMain.handle('ftp:close', (_e, id: number) => { ftp.ftpClose(Number(id)); return 'ok' })
ipcMain.handle('ftp:status', () => ftp.ftpStatus())

/* ---------------- VNC bridge (PARITY A3) ---------------- */
ipcMain.handle('vnc:connect', (_e, host: string, port: number) => vncConnect(String(host), Number(port) || 5900))

/* ---------------- M9 RDP (FreeRDP NAPI addon) ---------------- */
let rdpWin: BrowserWindow | null = null
ipcMain.handle('rdp:available', () => rdpAvailable())
ipcMain.handle('rdp:selftest', () => rdpSelfTest())
ipcMain.handle('rdp:connect', (_e, o: { host: string; port: number; username?: string; password?: string; domain?: string }) => {
  /* bitmap events go to the renderer via webContents.send; one connection
   * per app instance in v1 */
  const win = BrowserWindow.getAllWindows()[0]
  return rdpConnect(
    { host: String(o.host), port: Number(o.port) || 3389, username: o.username, password: o.password, domain: o.domain },
    (ev) => { try { win?.webContents.send('rdp:event', { type: ev.type, x: (ev as any).x, y: (ev as any).y, width: (ev as any).width, height: (ev as any).height, bgra: (ev as any).bgra, message: (ev as any).message }) } catch { /* window gone */ } }
  )
})
ipcMain.on('rdp:mouse', (_e, flags: number, x: number, y: number) => rdpSendMouse(flags, x, y))
ipcMain.on('rdp:key', (_e, down: boolean | number, code: number) => rdpSendKey(!!down && down !== 0, Number(code)))
ipcMain.on('rdp:close', () => rdpClose())
ipcMain.handle('vnc:disconnect', (_e, bridgeId: number) => { vncDisconnect(Number(bridgeId)); return 'ok' })
ipcMain.handle('vnc:status', () => vncBridgeStatus())

/* ---------------- e2e payload DIRECT channel ----------------
 * The uitest→ArkWeb event injection has a ~30% first-tap swallow rate that
 * made keypad-driven payload delivery unreliable. hdc cannot write into
 * the app sandbox (SELinux), and /data/local/tmp is invisible from the
 * sandbox (mount namespace). So: a tiny localhost HTTP listener — the host
 * hits GET /n/<num>, main dispatches window.e2eDrive(num) via
 * executeJavaScript. ZERO injected taps, ZERO filesystem.
 *
 * 只进开发版构建：调用处由构建期常量 __OHPCD_DEV_BUILD__ 把守，非开发版里整段不编进包里
 * （build-release.ps1 打包后会断言主进程脚本里没有这个通道）。这条通道没有身份校验、
 * 监听所有网络接口，是为了开发机能经局域网驱动设备上的应用；所以开发版只用于开发设备，
 * 不对外分发。 */
const e2eHttp = require('node:http') as typeof import('node:http')
function initE2eDirectChannel(): void {
  const srv = e2eHttp.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    /* GET /x/<urlencoded-command>：devConsole 门控的任意命令探针（收集 stdout/stderr
     * + 退出码，60s 上限）。真机排障/安装流实测用，与 /n/ 同门。 */
    const mx = (req.url || '').match(/^\/x\/(.+)$/)
    if (mx) {
      const cmd = decodeURIComponent(mx[1]).slice(0, 2000)
      ptyDebugLog('e2e-direct', `x-cmd: ${cmd.slice(0, 100)}`)
      void dvExecCollect(cmd, 60000, app.getPath('userData')).then((r) => {
        const s = `code=${r.code} ms=${r.ms} killed=${r.killed}\n---out---\n${r.out.slice(0, 1500)}\n---err---\n${r.err.slice(0, 600)}`
        res.writeHead(200)
        res.end(s.slice(0, 2600))
      })
      return
    }
    /* GET /js/<code>：devConsole 门控的渲染层任意 JS（UI 审计驱动用，与 /n//x/ 同门） */
    const mj = (req.url || '').match(/^\/js\/(.+)$/)
    if (mj) {
      const code = decodeURIComponent(mj[1]).slice(0, 1900)
      ptyDebugLog('e2e-direct', `js: ${code.slice(0, 80)}`)
      const win2 = BrowserWindow.getAllWindows()[0]
      if (!win2) { res.writeHead(503); res.end('no-window'); return }
      /* CSP 禁 eval：代码以模板内插进 executeJavaScript（整段由 executeJavaScript
       * 编译，非运行时 eval——与 /n/ 的 e2eDrive 调用同机制，不受页内 CSP 限制） */
      void win2.webContents
        .executeJavaScript(`(function(){try{return Promise.race([Promise.resolve((function(){return (${code})})()),new Promise(function(r){setTimeout(function(){r('js-async');},4000);})]);}catch(e){return 'js-err:'+e;}})()`, true)
        .then((r: unknown) => {
          const s = typeof r === 'string' ? r : JSON.stringify(r)
          res.writeHead(200)
          res.end(String(s).slice(0, 3000))
        })
        .catch((e: unknown) => { res.writeHead(500); res.end(String(e).slice(0, 200)) })
      return
    }
    const m = (req.url || '').match(/^\/n\/(\d{1,3})$/)
    if (!m) {
      res.writeHead(400)
      res.end('e2e-direct: GET /n/<0-199> | /x/<cmd> | /js/<code>')
      return
    }
    const n = parseInt(m[1], 10)
    ptyDebugLog('e2e-direct', `dispatch n=${n}`)
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) {
      res.writeHead(503)
      res.end('no-window')
      return
    }
    /* await the payload: e2eDrive may return a value OR a Promise (M10+ payloads
     * are async)——但对 3s 未决的 promise 立即回 'payload-async'：对话框驱动类
     * payload 靠后续 UI 交互才 resolve，旧通道从不等待它们（立即回
     * '[object Promise]'），挂起等待会把套件拖进超时-复活循环（2026-10-09
     * 28×CHANNEL DEAD 实证） */
    void win.webContents
      .executeJavaScript(
        `(function(){var r = window.e2eDrive ? window.e2eDrive(${n}) : 'no-e2eDrive';` +
        `return Promise.race([Promise.resolve(r), new Promise(function(res){setTimeout(function(){res('payload-async');}, 3000);})]);})()`,
        true)
      .then((r: unknown) => {
        const s = typeof r === 'string' ? r : JSON.stringify(r)
        ptyDebugLog('e2e-direct', `done n=${n} -> ${String(s).slice(0, 80)}`)
        res.writeHead(200)
        res.end(String(s).slice(0, 400))
      })
      .catch((e: unknown) => {
        ptyDebugLog('e2e-direct', `exec-fail n=${n} ${String(e)}`)
        res.writeHead(500)
        res.end(String(e).slice(0, 200))
      })
  })
  /* 开关一：页面启动后发来的 IPC（页面同样只在开发版构建里才会发） */
  let gated = false
  const listen = (why: string) => {
    if (gated) return
    gated = true
    srv.listen(18222, '0.0.0.0', () => {
      ptyDebugLog('e2e-direct', `listening :18222 (${why})`)
    })
  }
  ipcMain.on('e2e-direct:enable', () => listen('renderer asked'))
  /* 开关二：应用数据目录里的标记文件（只有本应用写得到）。公共下载目录下的那个开关已经去掉——
     别的应用也能往那里写文件，等于谁都能打开这条通道 */
  try {
    const fsE2e = require('node:fs') as typeof import('node:fs')
    if (fsE2e.existsSync(path.join(app.getPath('userData'), 'e2e-direct.on'))) listen('flag file in app data')
  } catch { /* best effort */ }
  /* 开关三：环境变量，给本机桌面调试用（设备上启动应用时设不了环境变量） */
  if (process.env.AITERM_E2E_DIRECT === '1') {
    listen('env override')
  }
}

ipcMain.handle('shot:probe', (_e, expr: string) => cdpEval(expr))
function initShotService(): void {
  const L = (m: string) => ptyDebugLog('shot', m)
  try {
    const dir = app.getPath('cache' as Parameters<typeof app.getPath>[0])   /* 'cache' 不在 getPath 的参数类型里 */
    L('dir=' + dir)
    // Dev channel: host writes /data/local/tmp/aiterm-cmd.json {"expr":"..."},
    // app evaluates it via CDP and writes the result back to aiterm-res.txt.
    // Gives remote JS execution without reinstalling the HAP.
    // 只有开发版构建才轮询：读到文件就在页面里执行，没有身份校验，不该留在分发的包里
    if (__OHPCD_DEV_BUILD__) {
      const cmdFile = '/data/local/tmp/aiterm-cmd.json'
      const resFile = '/data/local/tmp/aiterm-res.txt'
      try {
        L('cmdpath access=' + shotFs.existsSync('/data/local/tmp'))
      } catch (e) {
        L('cmdpath err ' + String(e))
      }
      let busy = false
      setInterval(() => {
        if (busy) return
        try {
          if (!shotFs.existsSync(cmdFile)) return
          const raw = shotFs.readFileSync(cmdFile, 'utf8')
          shotFs.unlinkSync(cmdFile)
          let expr = raw
          try {
            const parsed = JSON.parse(raw) as { expr?: string }
            if (parsed && typeof parsed.expr === 'string') expr = parsed.expr
          } catch {
            /* plain text is fine */
          }
          busy = true
          cdpEval(expr)
            .then((r) => {
              shotFs.writeFileSync(resFile, String(r ?? 'undefined'))
            })
            .catch((e) => {
              shotFs.writeFileSync(resFile, 'error:' + String(e))
            })
            .then(() => {
              busy = false
            })
        } catch {
          busy = false
        }
      }, 1500)
    }
    const flagFile = shotPath.join(dir, 'shot-request.flag')
    setInterval(() => {
      try {
        if (!shotFs.existsSync(flagFile)) return
        shotFs.unlinkSync(flagFile)
        captureAndSave()
      } catch {
        /* transient */
      }
    }, 1200)
  } catch (err) {
    L('init failed ' + String(err))
  }
}
ipcMain.handle('acp:session-new', (_e, aid: string, cwd: string) => acpSessionNew(aid, cwd))
ipcMain.handle('acp:authenticate', (_e, aid: string, methodId: string) => acpAuthenticate(aid, methodId))
ipcMain.handle('acp:set-mode', (_e, aid: string, sid: string, modeId: string) => acpSetMode(aid, sid, modeId))
ipcMain.handle('acp:set-model', (_e, aid: string, sid: string, modelId: string) => acpSetModel(aid, sid, modelId))
ipcMain.handle('acp:prompt', (_e, aid: string, sid: string, text: string) => acpPrompt(aid, sid, text))
ipcMain.handle('acp:close', (_e, aid: string) => acpClose(aid))
ipcMain.on('acp:cancel', (_e, aid: string, sid: string) => acpCancel(aid, sid))
ipcMain.on('acp:permission-response', (_e, aid: string, reqId: number, optionId: string) =>
  acpPermissionResponse(aid, reqId, optionId)
)

/* ---------------- Sessions + vault IPC (M4-SESS) ---------------- */

/* ---------------- 布局快照（A21）----------------
   localStorage 在 force-stop 时有落盘延迟（实测丢最后 1-2s 写入，恢复到旧布局），
   改主进程文件同步写；load 单次门闩——ArkWeb 启动期可能双次挂载页面，
   第二次不再发快照，避免对同一布局重复建 pty。 */
let layoutLoaded = false
ipcMain.handle('settings:save', (_e, st: unknown) => {
  /* 设置持久化走主进程文件：localStorage 在 force-stop 时有落盘延迟（实测丢最后写入） */
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'settings.json'), JSON.stringify(st))
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
})
ipcMain.handle('settings:load', () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8'))
  } catch {
    return null
  }
})
ipcMain.handle('layout:save', (_e, snap: unknown) => {
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'layout-snapshot.json'), JSON.stringify(snap))
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
})
ipcMain.handle('layout:load', () => {
  if (layoutLoaded) return null
  layoutLoaded = true
  try {
    const raw = fs.readFileSync(path.join(app.getPath('userData'), 'layout-snapshot.json'), 'utf8')
    const snap = JSON.parse(raw) as { savedAt?: number }
    if (!snap?.savedAt || Date.now() - snap.savedAt > 7 * 86400000) return null
    return snap
  } catch {
    return null
  }
})

ipcMain.handle('sess:list', () => sessionsList())
ipcMain.handle('sess:save-group', (_e, g) => sessSaveGroup(g))
ipcMain.on('sess:delete-group', (_e, id: string) => sessDeleteGroup(id))
ipcMain.handle('sess:save-profile', (_e, p, password?: string, passphrase?: string) =>
  sessSaveProfile(p, password, passphrase)
)
ipcMain.on('sess:delete-profile', (_e, id: string) => sessDeleteProfile(id))
ipcMain.handle('sess:get-secret', (_e, id: string) => sessGetSecret(id))
ipcMain.handle('sess:get-ftp-secret', (_e, id: string) => {
  const { sessGetFtpSecret } = require('./sessions') as typeof import('./sessions')
  return sessGetFtpSecret(id)
})
ipcMain.handle('sess:save-fwd-rules', (_e, host: string, rules: Array<Record<string, unknown>>) => {
  const { sessionsList, sessSaveProfile } = require('./sessions') as typeof import('./sessions')
  const data = sessionsList()
  const profile = data.profiles.find((p) => p.host === host)
  if (!profile) return { ok: false, error: 'no profile for host ' + host }
  sessSaveProfile({ ...profile, fwdRules: rules as SessionProfile['fwdRules'] })
  return { ok: true }
})
ipcMain.on('sess:mark-used', (_e, id: string) => sessMarkUsed(id))

/* ---------------- Agent profiles (T26) ---------------- */

ipcMain.handle('agents:list', () => agentsList())
ipcMain.handle('agents:save', (_e, p) => agentsSave(p))
ipcMain.on('agents:delete', (_e, id: string) => agentsDelete(id))

/* ---------------- known_hosts (T22) ---------------- */

ipcMain.handle('kh:list', () => khList())
ipcMain.handle('kh:delete', (_e, key: string) => khDelete(key))
ipcMain.on('ssh:hostkey-answer', (_e, reqId: number, ok: boolean) => khAnswer(reqId, ok))
/* test hook: simulate a loopback server key rotation (mismatch path) */
ipcMain.on('ssh:kh-test-rotate', () => loopbackRotateHostKey())

/* ---------------- SFTP dual-pane (T20) ---------------- */

function sshOf(id: number): SshSession | undefined {
  const s = sessions.get(id)
  return s && isSsh(s) ? s : undefined
}

ipcMain.handle('sfx:roots', () => localRoots())
ipcMain.handle('sfx:local-list', (_e, dir: string) => {
  try {
    return { ok: true, entries: localList(dir) }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('sfx:local-mkdir', (_e, dir: string, name: string) => {
  localMkdir(dir, name)
  return { ok: true }
})
ipcMain.handle('sfx:local-rename', (_e, dir: string, oldName: string, newName: string) => {
  localRename(dir, oldName, newName)
  return { ok: true }
})
ipcMain.handle('sfx:local-delete', (_e, dir: string, name: string) => {
  localDelete(dir, name)
  return { ok: true }
})
ipcMain.handle('sfx:test-file', () => localTestFile())
ipcMain.handle('sfx:sftp-list', async (_e, sshId: number, dir: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  try {
    const sftp = await ensureSftp(s)
    /* 相对路径（如 "."）解析为绝对路径返回，renderer 用它替换路径框显示 */
    let abs = dir
    try {
      abs = await new Promise<string>((resolve, reject) => {
        sftp.realpath(dir, (e: Error | undefined, p?: string) => (e ? reject(e) : resolve(p || dir)))
      })
    } catch {
      /* realpath 不可用时保持原样 */
    }
    return { ok: true, entries: await sftpLs(sftp, dir), path: abs }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('sfx:sftp-mkdir', async (_e, sshId: number, p: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  await sftpMkdir(await ensureSftp(s), p)
  return { ok: true }
})
ipcMain.handle('sfx:sftp-rename', async (_e, sshId: number, oldP: string, newP: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  await sftpRename(await ensureSftp(s), oldP, newP)
  return { ok: true }
})
ipcMain.handle('sfx:sftp-delete', async (_e, sshId: number, p: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  await sftpDelete(await ensureSftp(s), p)
  return { ok: true }
})
ipcMain.handle('sfx:sftp-chmod', async (_e, sshId: number, p: string, mode: number) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  const stat = await sftpChmod(await ensureSftp(s), p, mode)
  return { ok: true, mode: stat }
})
/* SFTP v3: 仅 SFTP 直连（无终端标签）；断开由面板实例关闭触发 */
ipcMain.handle('ssh:connect-headless', async (_e, o: { host: string; port?: number; username: string; password: string }) => {
  try {
    const sess = await connectSsh({
      host: o.host, port: o.port || 22, username: o.username, password: o.password,
      headless: true,
      onData: () => undefined,
      onEnd: () => undefined,
    })
    sess.onEnd = () => { sessions.delete(sess.id) }
    sessions.set(sess.id, sess as unknown as AnySession)
    return { ok: true, id: sess.id, host: o.host }
  } catch (e) {
    return { ok: false, error: String((e as Error).message || e).slice(0, 120) }
  }
})
ipcMain.handle('ssh:disconnect', (_e, id: number) => {
  const s = sessions.get(id)
  if (s) {
    try { sshClose(s as import('./ssh').SshSession) } catch { /* noop */ }
    sessions.delete(id)
  }
  return { ok: true }
})
ipcMain.handle(
  'sfx:transfer',
  (_e, kind: 'upload' | 'download', sshId: number, localPath: string, remotePath: string) => {
    const s = sshOf(sshId)
    if (!s) return { ok: false, error: 'no ssh session' }
    void ensureSftp(s).then((sftp) => xferStart(kind, sftp, localPath, remotePath))
    return { ok: true }
  }
)
/* F2/C12 drag-drop upload: renderer sends dropped file bytes (base64, <=10MB);
   staged to a cache temp file so the transfer queue/limits apply unchanged */
ipcMain.handle('sfx:upload-bytes', async (_e, sshId: number, remoteDir: string, name: string, b64: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  let buf: Buffer
  try {
    buf = Buffer.from(String(b64 || ''), 'base64')
  } catch {
    return { ok: false, error: 'bad base64' }
  }
  if (!buf.length) return { ok: false, error: 'empty file' }
  if (buf.length > 10 * 1024 * 1024) return { ok: false, error: '超过 10MB，请用 SSH 文件面板' }
  const safe = String(name || 'dropped').replace(/[\\/]/g, '_')
  const dir = join(app.getPath('cache' as Parameters<typeof app.getPath>[0]), 'drops')   /* 'cache' 不在 getPath 的参数类型里 */
  try {
    noteFs.mkdirSync(dir, { recursive: true })
    const tmp = join(dir, safe)
    noteFs.writeFileSync(tmp, buf)
    void ensureSftp(s).then((sftp) => xferStart('upload', sftp, tmp, remoteDir.replace(/\/$/, '') + '/' + safe))
    ptyDebugLog('drop', `upload name=${safe} bytes=${buf.length} dir=${remoteDir}`)
    return { ok: true, bytes: buf.length }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
})
ipcMain.handle('sfx:pause', (_e, id: number) => {
  xferPause(id)
  return { ok: true }
})
ipcMain.handle('sfx:resume', (_e, id: number) => {
  xferResume(id)
  return { ok: true }
})
ipcMain.handle('sfx:cancel', (_e, id: number) => {
  xferCancel(id)
  return { ok: true }
})
ipcMain.handle('sfx:jobs', () => xferList())
ipcMain.handle('sfx:set-limit', (_e, bps: number) => {
  xferSetLimit(bps)
  return { ok: true, bps: xferGetLimit() }
})
ipcMain.handle('sfx:get-limit', () => xferGetLimit())
ipcMain.handle('sfx:edit-fetch', async (_e, sshId: number, p: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  try {
    const r = await sftpReadText(await ensureSftp(s), p)
    return { ok: true, content: r.content, size: r.size }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})
ipcMain.handle('sfx:edit-save', async (_e, sshId: number, p: string, content: string) => {
  const s = sshOf(sshId)
  if (!s) return { ok: false, error: 'no ssh session' }
  try {
    const n = await sftpWriteText(await ensureSftp(s), p, content)
    return { ok: true, bytes: n }
  } catch (err) {
    return { ok: false, error: String((err as Error).message) }
  }
})

/* ---------------- ECS worker (S1/S2) ---------------- */

/* ---------------- 内置 CI/REL worker（buildbot PB 直连） ---------------- */
/* ---------------- TUI 欢迎页系统信息 ---------------- */
ipcMain.handle('sys:welcome', () => {
  const h = new Date().getHours()
  const greet = h < 6 ? '夜深了，注意休息' : h < 9 ? '早上好' : h < 12 ? '上午好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'
  const wd = ['日', '一', '二', '三', '四', '五', '六'][new Date().getDay()]
  const pad = (n: number) => String(n).padStart(2, '0')
  const gb = (b: number) => (b / 1024 / 1024 / 1024).toFixed(1)
  const upH = Math.floor(os.uptime() / 3600)
  return {
    greet,
    user: process.env.USER || 'developer',
    host: os.hostname().split('.')[0],
    date: `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())} 星期${wd} ${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`,
    cores: os.cpus().length,
    load: os.loadavg()[0].toFixed(2),
    mem: `${gb(os.totalmem() - os.freemem())}/${gb(os.totalmem())} GB`,
    uptime: upH >= 24 ? `${Math.floor(upH / 24)} 天` : `${upH} 小时`
  }
})

function ciWorkerInit(): void {
  ciInit()
  ipcMain.handle('ci:start', (_e, cfg: CiCfg) => ciStart(cfg))
  ipcMain.handle('ci:status', () => ciStatus())
  /* 面板闭环配置读：state.json（密码在 vault 不回传） */
  ipcMain.handle('ci:cfg', () => ciReadState() ?? { autostart: false, host: '', port: 9989, name: '' })
  ipcMain.handle('ci:step-output', (_e, taskId: number, stepId: string) => ciStepOutput(taskId, stepId))
  /* 任务导出：全量步骤输出 → 原生保存对话框（用户选目录）→ 落盘 */
  ipcMain.handle('ci:export-task', async (_e, taskId: number) => {
    try {
      const text = ciTaskExportText(taskId)
      if (!text) return { ok: false, err: 'task not found' }
      const safe = text.split('\n').find((l) => l.startsWith('标题: '))?.slice(4).replace(/[^\w.\-一-龥]+/g, '_').slice(0, 40) || ''
      const r = await dialog.showSaveDialog({
        title: '导出任务 #' + taskId,
        defaultPath: '/storage/Users/currentUser/ci-task-' + taskId + (safe ? '-' + safe : '') + '.txt',
        filters: [{ name: 'Text', extensions: ['txt'] }]
      })
      if (r.canceled || !r.filePath) return { ok: false, canceled: true }
      require('node:fs')?.writeFileSync?.(r.filePath, text, 'utf8')
      return { ok: true, path: r.filePath }
    } catch (e) {
      return { ok: false, err: String(e).slice(0, 120) }
    }
  })
  ipcMain.handle('ci:stop', () => { ciStop(); return 'stopped' })
  ipcMain.handle('ci:autostart-set', (_e, on: boolean) => { ciAutostartSet(!!on); return 'ok' })
}

/* 通用二进制落盘（VNC 截图等）：原生保存对话框 + base64 写文件
   （OHOS ArkWeb 的 <a download> 不落盘，必须走原生通道） */
ipcMain.handle('util:save-base64', async (_e, defName: string, b64: string) => {
  try {
    const r = await dialog.showSaveDialog({
      title: '保存文件',
      defaultPath: join('/storage/Users/currentUser', String(defName || 'file.bin')),
      filters: defName.endsWith('.png') ? [{ name: 'PNG', extensions: ['png'] }] : undefined
    })
    if (r.canceled || !r.filePath) return { ok: false, canceled: true }
    require('node:fs')?.writeFileSync?.(r.filePath, Buffer.from(String(b64), 'base64'))
    return { ok: true, path: r.filePath }
  } catch (e) {
    return { ok: false, err: String(e).slice(0, 120) }
  }
})

function ecsWorkerInit(): void {
  ecsWorker.init()
  ipcMain.handle('worker:smoke', (_e, url: string) => ecsWorker.smokeConnect(String(url || '')))
  ipcMain.handle('worker:bootstrap-test', (_e, url: string, token: string) =>
    ecsWorker.bootstrapProbe(String(url || ''), String(token || '')))
  ipcMain.handle('worker:status', () => ecsWorker.getStatus())
  ipcMain.handle('worker:enroll', (_e, cfg: Record<string, unknown>) => {
    ecsWorker.configure({
      bootstrapUrl: String(cfg.bootstrapUrl || ''),
      token: String(cfg.token || ''),
      workerName: cfg.workerName ? String(cfg.workerName) : null,
      role: (cfg.role === 'ci' || cfg.role === 'rel' ? cfg.role : 'ai') as 'ai' | 'ci' | 'rel',
      caPem: cfg.caPem ? String(cfg.caPem) : undefined,
      certPem: cfg.certPem ? String(cfg.certPem) : undefined,
      keyPem: cfg.keyPem ? String(cfg.keyPem) : undefined,
      langs: Array.isArray(cfg.langs) ? (cfg.langs as string[]) : [],
      concurrency: Number(cfg.concurrency) || 1
    })
    void ecsWorker.enrollAndConnect()
    return 'enrolling'
  })
  ipcMain.handle('worker:stop', () => {
    ecsWorker.disconnect()
    return 'stopped'
  })
  /* ECS Worker 密钥管理（secrets_ref 配套，供设置页调用） */
  ipcMain.handle('worker:secret-put', (_e, ref: string, val: string) => {
    const ok = vaultPut('ci/' + String(ref || '').replace(/^ci\//, ''), String(val || ''))
    ptyDebugLog('vault', `put ref=ci/${String(ref || '').replace(/^ci\//, '')}`)
    return { ok }
  })
  ipcMain.handle('worker:secret-export', () => ecsWorker.exportCiSecrets())
  /* 导出另存为：优先原生保存对话框（OHOS electron 未实现时返回 unsupported，渲染层回落应用内路径输入） */
  ipcMain.handle('worker:save-dialog', async (_e, defName: string) => {
    try {
      const r = await dialog.showSaveDialog({
        title: '导出 Worker 配置',
        defaultPath: '/storage/Users/currentUser/' + String(defName || 'polaris-worker-config.json'),
        filters: [{ name: 'JSON', extensions: ['json'] }]
      })
      return { ok: !r.canceled && !!r.filePath, path: r.filePath || '', canceled: !!r.canceled }
    } catch (e) {
      ptyDebugLog('worker', 'save-dialog unsupported: ' + String(e).slice(0, 80))
      return { ok: false, unsupported: true }
    }
  })
  ipcMain.handle('worker:secret-delete', (_e, ref: string) => {
    vaultDelete('ci/' + String(ref))
    return { ok: true }
  })
}

/* ---------------- in-app manual (F1) ---------------- */
const manualFs = require('node:fs') as typeof import('node:fs')
const manualPath = require('node:path')
ipcMain.handle('help:get', () => {
  try {
    return manualFs.readFileSync(
      manualPath.join(__dirname, '..', '..', 'docs', 'MANUAL.md'),
      'utf8'
    )
  } catch (err) {
    ptyDebugLog('help', 'manual-read-failed ' + String(err))
    return '# 手册不可用\n打包内未找到 MANUAL.md。'
  }
})

/* ---------------- Remote access (R1, embedded sshd) ---------------- */

/* custom-titlebar window controls (decorless spike) */
ipcMain.on('win:min', () => {
  try {
    BrowserWindow.getAllWindows()[0]?.minimize()
  } catch {
    /* noop */
  }
})
ipcMain.on('win:max', () => {
  try {
    const w = BrowserWindow.getAllWindows()[0]
    if (w) w.isMaximized() ? w.unmaximize() : w.maximize()
  } catch {
    /* noop */
  }
})
/* 窗口关掉或收起时终端会话随之结束 */
function endWindowSessions(): void {
  sessionLogStopAll()
  for (const s of sessions.values()) {
    try {
      if (isSsh(s)) sshClose(s)
      else if (isTelnet(s)) telnetClose(s)
      else closePty(s.pty)
    } catch {
      /* noop */
    }
  }
}

/* 应用自己的关闭按钮：关闭窗口后应用保持运行。鸿蒙电脑上关掉最后一个窗口之后系统会结束应用的进程，所以这里
   不销毁窗口：终端会话结束，窗口收起（最小化），应用与内嵌的 Runner 继续运行，点程序坞里的图标可以回到窗口 */
ipcMain.on('win:close', () => {
  ptyDebugLog('window', 'close button: terminal sessions end, the window is minimized, the app keeps running')
  endWindowSessions()
  try {
    const w = BrowserWindow.getAllWindows()[0]
    if (w) w.minimize()
  } catch {
    /* noop */
  }
})
/* 应用菜单的「退出」：退出应用。先关掉窗口，等窗口都关掉的事件到了再退出（下面的 window-all-closed），
   与系统关闭窗口时的次序相同；退出之前先让 Runner 停下来（runner-host.ts 的 before-quit） */
ipcMain.on('app:quit', () => {
  try {
    const w = BrowserWindow.getAllWindows()[0]
    if (w) w.close()
    else app.quit()
  } catch {
    app.quit()
  }
})


function remoteAccessInit(): void {
  remoteAccess.init()
  ipcMain.handle('remote:status', () => remoteAccess.getStatus())
  ipcMain.handle('remote:config-set', (_e, patch: Record<string, unknown>) =>
    remoteAccess.configure({
      enabled: Boolean(patch.enabled),
      bind: (['local', 'lan', 'all'] as const).includes(patch.bind as 'local' | 'lan' | 'all')
        ? (patch.bind as 'local' | 'lan' | 'all')
        : undefined,
      port: Number(patch.port) || undefined,
      maxSessions: Number(patch.maxSessions) || undefined,
      idleMin: Number(patch.idleMin) || undefined
    } as Partial<import('./remote-access').RaConfig>)
  )
  ipcMain.handle('remote:key-add', (_e, name: string, key: string) => remoteAccess.keyAdd(name, key))
  ipcMain.on('remote:key-remove', (_e, name: string) => remoteAccess.keyRemove(name))
  ipcMain.handle('remote:pair-open', (_e, seconds: number) => {
    remoteAccess.openPairing(Number(seconds) || 60)
    return 'pair-open'
  })
  ipcMain.handle('remote:kill-all', () => {
    remoteAccess.killAllSessions('ui-kill')
    return 'killed'
  })
  ipcMain.handle('remote:stop', () => {
    remoteAccess.stop()
    return 'stopped'
  })
}

/* ---------------- App lifecycle ---------------- */

app.whenReady().then(() => {
  vaultInit()
  sessionsInit()
  agentsInit()
  khInit()
  initShotService()
  /* 调试通道只在开发版构建里初始化；写在 if 里的构建期常量会被折叠，非开发版里连这个函数都不编进包里 */
  if (__OHPCD_DEV_BUILD__) initE2eDirectChannel()
  ecsWorkerInit()
  ciWorkerInit()
  remoteAccessInit()
  xferSetSink((j) => {
    for (const w of BrowserWindow.getAllWindows()) {
      try {
        w.webContents.send('sfx:xfer', j)
      } catch {
        /* window may be closing */
      }
    }
  })
  createWindow()
  /* M10/M11：放在 createWindow 之后 + 独立 try/catch——devenv/hue 任何异常都不许挡窗口 */
  try {
    devenvInit(() => mainWindow, app.getPath('userData'))
  } catch (e) {
    ptyDebugLog('devenv', 'init-failed: ' + String(e))
  }
  try {
    /* HUE 镜像存储在应用沙箱（不受 $HOME rm -rf 干扰）——用户一次性构建/导入，
     * $HOME 是每次任务的干净工作区（用户手动 rm -rf 重置） */
    const hueStorageDir = path.join(app.getPath('userData'), 'hue')
    hueInit(() => mainWindow, hueStorageDir)
    ipcMain.handle('hue:pick-tar', async () => huePickTar())
    ipcMain.handle('hue:pick-file', async (_e, dir: boolean, title: string) => huePickFile(!!dir, title))
  } catch (e) {
    ptyDebugLog('hue', 'init-failed: ' + String(e))
  }
  try {
    taskEnvInit()
  } catch (e) {
    ptyDebugLog('taskenv', 'init-failed: ' + String(e))
  }
  /* OHPCD Runner（hap bin 内嵌的原生二进制，配置走 <userData>/ohpcd-runner/config.json）：
   * 独立 try/catch——它挂了不许挡窗口 */
  try {
    runnerHost.init()
  } catch (e) {
    ptyDebugLog('runner', 'init-failed: ' + String(e))
  }
  pluginsInit(mainWindow)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}).catch((e) => {
  /* 引导链兜底：任何 init 抛错也把窗口立起来 */
  try { ptyDebugLog('boot', 'whenReady-failed: ' + String(e)) } catch { /* noop */ }
  try { createWindow() } catch { /* noop */ }
})

/* 最后一个窗口关掉之后：终端会话结束，然后退出应用。关掉窗口而不退出应用的做法不在这里（鸿蒙电脑上关掉最后
   一个窗口之后系统会结束应用的进程）：应用自己的关闭按钮只收起窗口，见上面的 win:close。
   退出之前先让 Runner 停下来（runner-host.ts 的 before-quit） */
app.on('window-all-closed', () => {
  ptyDebugLogWriteDirect()
  ptyDebugLog('window', 'all windows are closed: quitting the app')
  endWindowSessions()
  app.quit()
})
