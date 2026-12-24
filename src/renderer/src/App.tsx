/* AppShell — 单一壳架构：所有界面在此框架下生长
   MenuBar(28) + TabBar(32) + Workspace(Sidebar+Term+Panels+ToolRail) + StatusBar(19)
   集成：SSH 连接 + 右侧面板(SFTP/网络/HUE/开发环境/插件/Agent) + 设置中心 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight, Globe, Box, Server, Wrench, Puzzle, Bot, Settings, Cloud, Activity, Cpu, KeyRound, NotebookPen, ShieldCheck,
  Plus, X, Minus, Square, PanelLeft, ChevronDown,
} from 'lucide-react'
import TermView, { writeWelcomeBanner, disposeTerm, type TermHandle } from './TermView'
import { JumpDialog, parseSshUrl, SshDialog, type JumpHost, type SshTarget } from './SshConnect'
import { requestSsh, SshAttemptWithdrawn } from './sshAttempt'
import SftpPanel from './SftpPanel'
import FtpPanel from './FtpPanel'
import { PanelRouter, type PanelId } from './Panels'
import appIcon from './assets/app_icon.png'
import SettingsCenter, { loadSettings, schemeOf, type PtSettings } from './Settings'
import SessionSidebar, { type SessProfile, type OnlineSession } from './SessionSidebar'
import SessionManager, { type SessionDraft, type SmRecentProfile, type SessProto } from './SessionManager'
import VncView from './VncView'
import RdpView from './RdpView'
import SplitView, { splitAt, replaceNode, collectLeaves, nextPaneKey, branchKeyOf, type PaneNode } from './SplitView'
import CommandPalette, { type CmdEntry } from './CommandPalette'
import { AskDialog, askConfirm, askInput, askNotice, type AskState } from './Ask'
import { Dialog } from './Dialog'
import { deleteProfileBody, type ProfileSecretKinds } from './profileDelete'
import { RunnerWorkspace, type RunnerSummary } from './RunnerWorkspace'

/* ===== 功能开关（2026-10-28 用户决定下线：Quake 下拉与命令面板，代码保留可随时恢复） ===== */
const ENABLE_QUAKE = false
const ENABLE_CMDK = false

/* ===== Types ===== */
interface Tab {
  ptyId: number
  title: string
  alive: boolean
  kind: 'local' | 'ssh'
  host?: string
  /* 分屏树（33 屏）：单窗格时 tree 为单 leaf */
  tree?: PaneNode
  activePaneKey?: number
  /* 视图类标签（VNC/RDP/Runner）：ptyId 为负数占位，不参与 PTY 流 */
  view?: { kind: 'vnc'; host: string; port: number; wsPort: number; bridgeId: number }
        | { kind: 'rdp'; host: string; port: number; username?: string }
        | { kind: 'runner' }
}

/* Runner 页签固定用这个占位编号：同一时间只有一个 Runner 页签，再点入口时切回它，不重复开 */
const RUNNER_TAB_ID = -900001
/* Runner 页签在页签列表里的那一项：打开页签与恢复上一次的会话时都建这一份 */
const runnerTabEntry = (): Tab => ({ ptyId: RUNNER_TAB_ID, title: 'Runner', alive: true, kind: 'local', view: { kind: 'runner' } })

/* 经跳板机连接时交给主进程的跳板机参数。密码取自 vault，或者由用户在跳板机密码框里填写 */
interface SshJump { host: string; port: number; username: string; password: string }

/* ===== MenuBar (28px) — 八组真菜单 ===== */
type MenuItem = { label: string; action: string; hint?: string; sub?: Array<{ label: string; action: string }> } | 'sep'

const MENUS: Array<{ group: string; items: MenuItem[] }> = [
  { group: '文件', items: [
    { label: '新建终端标签', action: 'new-tab', hint: 'Ctrl+Shift+T' },
    { label: '关闭当前页签', action: 'close-tab', hint: 'Ctrl+W' },
    { label: '会话录制与回放', action: 'panel:sesslog' },
    'sep',
    { label: '导出配置…', action: 'diag:export' },
    'sep',
    { label: '退出', action: 'quit' },
  ]},
  { group: '编辑', items: [
    { label: '复制选中', action: 'copy', hint: 'Ctrl+Shift+C' },
    { label: '粘贴到终端', action: 'paste', hint: 'Ctrl+Shift+V' },
    { label: '全选缓冲区', action: 'select-all' },
    { label: '清屏', action: 'clear' },
    'sep',
    { label: '终端内搜索', action: 'search', hint: 'Ctrl+Shift+F' },
  ]},
  { group: '视图', items: [
    { label: '左右拆分当前会话', action: 'split-row', hint: 'Ctrl+Alt+2' },
    { label: '上下拆分当前会话', action: 'split-col', hint: 'Ctrl+Shift+D' },
    { label: '关闭当前窗格', action: 'close-pane' },
    'sep',
    { label: '会话侧栏', action: 'toggle-sess' },
    { label: '多路输入', action: 'mex', hint: 'Ctrl+Shift+B' },
    'sep',
    { label: '设置', action: 'settings', hint: 'Ctrl+,' },
  ]},
  { group: '会话', items: [
    { label: '快速连接', action: 'quick-connect', hint: 'Ctrl+L' },
    { label: '新建连接', action: 'new-profile', hint: 'Ctrl+N' },
    { label: '保存当前会话', action: 'save-current' },
    'sep',
    { label: '凭证保管库', action: 'vault' },
  ]},
  { group: '传输', items: [
    { label: 'SFTP 文件传输', action: 'panel:sftp' },
    { label: 'FTP 客户端', action: 'panel:ftp' },
    { label: '端口转发 · WoL', action: 'panel:fwd' },
  ]},
  { group: '远程', items: [
    { label: 'VNC 远程桌面…', action: 'qc:vnc' },
    { label: 'Telnet 连接…', action: 'qc:telnet' },
    { label: '串口连接…', action: 'qc:serial' },
    'sep',
    { label: 'SSH 重连', action: 'ssh-reconnect' },
    { label: '终端编码', action: 'charset', hint: 'SSH 字符集', sub: [{ label: 'UTF-8（默认）', action: 'charset:utf-8' }, { label: 'GBK（远端中文系统）', action: 'charset:gbk' }] },
  ]},
  { group: '工具', items: [
    { label: 'HUE 容器引擎', action: 'panel:hue' },
    { label: 'OHPCD Runner', action: 'open-runner' },
    { label: '开发环境', action: 'panel:devenv' },
    { label: '网络工具箱', action: 'panel:network' },
    { label: 'AppD 服务管理', action: 'panel:appd' },
    { label: 'ACP 接入', action: 'panel:ai' },
  ]},
  { group: '帮助', items: [
    { label: '快捷键', action: 'help:keys' },
    { label: '诊断导出', action: 'diag:export' },
    { label: '关于', action: 'help:about' },
  ]},
]

function MenuBar({ onAction }: { onAction: (a: string) => void }): JSX.Element {
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)
  /* 打开着的组：文档上的监听里读不到最新的 state，用这一份 */
  const openRef = useRef<string | null>(null)
  useEffect(() => { openRef.current = openGroup }, [openGroup])
  useEffect(() => {
    /* 菜单打开时按在菜单外面：只收起菜单，这一下按下和随后的点击不再作用到下面的东西。
       页签的关闭按钮就在菜单下面，这一下点过去曾经把页签关掉 */
    let swallowed = false
    const outside = (e: MouseEvent): boolean => !!barRef.current && !barRef.current.contains(e.target as Node)
    const onDown = (e: MouseEvent): void => {
      swallowed = false
      if (openRef.current === null || !outside(e)) return
      swallowed = true
      setOpenGroup(null)
      e.preventDefault()
      e.stopPropagation()
    }
    const onClick = (e: MouseEvent): void => {
      if (!swallowed || !outside(e)) return
      swallowed = false
      e.preventDefault()
      e.stopPropagation()
    }
    // Escape 关闭下拉（与设置窗/搜索条的 Escape 消失行为保持一致；挂 window 与全局快捷键通道一致）
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpenGroup(null)
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('click', onClick, true)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  const run = (a: string): void => { setOpenGroup(null); onAction(a) }
  return (
    <div className="menubar" ref={barRef}>
      <div className="menubar-brand">
        <img className="menubar-brand-mark" src={appIcon} alt="PolarisTerm" draggable={false} />
        <span>PolarisTerm</span>
      </div>
      {MENUS.map((m) => (
        <div key={m.group} className="menubar-groupwrap">
          <div
            className={`menubar-group${openGroup === m.group ? ' open' : ''}`}
            onClick={() => setOpenGroup(openGroup === m.group ? null : m.group)}
            onMouseEnter={() => { if (openGroup !== null) setOpenGroup(m.group) }}
          >
            {m.group}
          </div>
          {openGroup === m.group && (
            <div className="menubar-dropdown">
              {m.items.map((it, i) =>
                it === 'sep' ? <div key={i} className="menubar-menu-sep" /> : (
                  <div key={i}
                    className="menubar-menu-item"
                    onClick={() => { if (!it.sub) run(it.action) }}
                    onMouseEnter={(e) => {
                      if (!it.sub) return
                      const el = (e.currentTarget as HTMLElement)
                      const pop = el.querySelector('.menubar-submenu') as HTMLElement | null
                      if (pop) { const r = el.getBoundingClientRect(); pop.style.left = r.width + 'px'; pop.style.top = '0px'; pop.style.display = 'block' }
                    }}
                    onMouseLeave={(e) => {
                      const pop = (e.currentTarget as HTMLElement).querySelector('.menubar-submenu') as HTMLElement | null
                      if (pop) pop.style.display = 'none'
                    }}
                    style={{ position: 'relative' }}
                  >
                    <span>{it.label}</span>
                    {it.sub && <span style={{ marginLeft: 'auto', paddingLeft: 12 }}>▸</span>}
                    {!it.sub && it.hint && <span className="menubar-menu-hint">{it.hint}</span>}
                    {it.sub && (
                      <div className="menubar-dropdown menubar-submenu" style={{ position: 'absolute', display: 'none', minWidth: 170, left: 0, top: 0, zIndex: 50 }}>
                        {it.sub.map((sit) => (
                          <div key={sit.action} className="menubar-menu-item" onClick={(e) => { e.stopPropagation(); run(sit.action) }}>
                            <span>{sit.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ),
              )}
            </div>
          )}
        </div>
      ))}
      <div className="menubar-drag" />
      <div className="menubar-controls">
        <div className="menubar-ctrl" title="设置 (Ctrl+,)" onClick={() => run('settings')}><Settings size={11} strokeWidth={1.5} /></div>
        <div className="menubar-ctrl" title="最小化" onClick={() => { try { window.terminal.winMin() } catch { /* noop */ } }}><Minus size={12} strokeWidth={1.5} /></div>
        <div className="menubar-ctrl" title="最大化" onClick={() => { try { window.terminal.winMax() } catch { /* noop */ } }}><Square size={10} strokeWidth={1.5} /></div>
        <div className="menubar-ctrl close" title="关闭" onClick={() => { try { window.terminal.winClose() } catch { /* noop */ } }}><X size={12} strokeWidth={1.5} /></div>
      </div>
    </div>
  )
}

/* ===== TabBar (32px) ===== */
function TabBar({ tabs, activeId, onSelect, onClose, onNew, shells, onQuickConnect, sessOpen, onToggleSess, onRename, runner, runnerFailed }: {
  tabs: Tab[]; activeId: number; onSelect: (id: number) => void; onClose: (id: number) => void;
  onNew: (shell?: string) => void; shells: string[]; onQuickConnect: (input: string) => void; sessOpen: boolean; onToggleSess: () => void; onRename: (ptyId: number) => void
  /* Runner 页签的圆点跟 Runner 的现状走（等任务、执行中、连不上……）；上一次运行没有通过而用户没在看这个页签时，页签上带一个标记 */
  runner?: RunnerSummary | null; runnerFailed?: boolean
}): JSX.Element {
  const qcRef = useRef<HTMLInputElement>(null)
  const [shellMenu, setShellMenu] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey && e.key === 'l') { e.preventDefault(); qcRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  return (
    <div className="tabbar">
      <button className="tabbar-newtab" title="新建标签 (Ctrl+Shift+T)" onClick={() => onNew()}><Plus size={14} strokeWidth={2} /></button>
      <div style={{ position: 'relative' }}>
        <button className="tabbar-newtab" title="选择解释器新建" onClick={() => setShellMenu((v) => !v)}><ChevronDown size={12} strokeWidth={2} /></button>
        {shellMenu && (
          <div className="menubar-dropdown" style={{ position: 'absolute', top: '100%', left: 0, zIndex: 1600, minWidth: 150 }}>
            {shells.map((sh) => (
              <div key={sh} className="menubar-menu-item" onClick={() => { setShellMenu(false); onNew(sh) }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>{sh}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="tabbar-tabs">
        {tabs.map((t, i) => {
          const rv = t.view?.kind === 'runner'
          return (
            <div key={t.ptyId} className={`tab${t.ptyId === activeId ? ' active' : ''}`} onClick={() => onSelect(t.ptyId)}
              onDoubleClick={(e) => { e.stopPropagation(); onRename(t.ptyId) }}
              title="双击重命名">
              <span className={`tab-dot${rv ? ' runner' : t.kind === 'ssh' && t.alive ? ' connected' : t.kind === 'local' ? ' local' : ''}`}
                data-tone={rv ? runner?.tone || undefined : undefined} />
              <span>{t.title}</span>
              {rv && runnerFailed && <span className="tab-badge" title="上一次运行没有通过：打开 Runner 页签查看">!</span>}
              {i < 9 && <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>{i + 1}</span>}
              <span className="tab-close" onClick={(e) => { e.stopPropagation(); onClose(t.ptyId) }}><X size={10} strokeWidth={2} /></span>
            </div>
          )
        })}
      </div>
      <input ref={qcRef} className="tabbar-qc" placeholder="ssh://user@host:port ⏎"
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          /* 输入法正在输入时按回车是在选字，不是连接 */
          if (e.nativeEvent.isComposing) return
          const input = e.target as HTMLInputElement
          onQuickConnect(input.value)
          input.value = ''
        }} />
      <button className={`tabbar-sess${sessOpen ? ' active' : ''}`} onClick={onToggleSess}>
        <PanelLeft size={12} strokeWidth={1.5} /><span>会话</span>
      </button>
    </div>
  )
}

/* ===== Session Sidebar（真实现见 SessionSidebar.tsx） ===== */

/* 新建档案表单（应用内多字段对话框） */
/* ===== Tool Rail ===== */
/* 暂不开放的面板（用户 2026-11-03 指示：插件/密钥管理/笔记先屏蔽——功能代码保留，
 * 入口全部隐藏；恢复时从 HIDDEN_PANELS 移除即可） */
const HIDDEN_PANELS = new Set<string>(['plugin', 'keys', 'notes'])

/* Runner 现在是一个占满终端页签的工作台（不是右侧面板）：工具栏上的入口打开或切到那个页签 */
type Tool = { Icon: typeof Bot; title: string; panel: PanelId } | { Icon: typeof Bot; title: string; runner: true }

const TOOL_ENTRIES: Array<Tool | null> = [
  { Icon: ArrowLeftRight, title: 'SFTP 文件传输', panel: 'sftp' },
  { Icon: Cloud, title: 'FTP 客户端', panel: 'ftp' },
  { Icon: Globe, title: '网络工具箱', panel: 'network' },
  { Icon: ArrowLeftRight, title: '端口转发 · WoL', panel: 'fwd' },
  null,
  { Icon: Box, title: 'HUE 容器引擎', panel: 'hue' },
  { Icon: Cpu, title: 'OHPCD Runner', runner: true },
  { Icon: Server, title: 'AppD 服务管理', panel: 'appd' },
  { Icon: Wrench, title: '开发环境', panel: 'devenv' },
  null,
  { Icon: Bot, title: 'ACP 接入', panel: 'ai' },
  { Icon: Activity, title: '会话录制与回放', panel: 'sesslog' },
  null,
]
const TOOLS: Array<Tool | null> = TOOL_ENTRIES.map((t) => (t && 'panel' in t && t.panel !== null && HIDDEN_PANELS.has(t.panel) ? null : t))

function ToolRail({ activePanel, onToggle, onSettings, runnerActive, onOpenRunner }: {
  activePanel: PanelId; onToggle: (p: PanelId) => void; onSettings: () => void
  runnerActive: boolean; onOpenRunner: () => void
}): JSX.Element {
  return (
    <div className="toolrail">
      {TOOLS.map((t, i) =>
        t === null ? <div key={i} className="toolrail-sep" /> : 'runner' in t ? (
          <div key={i}
            className={`toolrail-btn${runnerActive ? ' active' : ''}`}
            title={t.title}
            onClick={onOpenRunner}
          >
            <t.Icon size={16} strokeWidth={1.5} />
          </div>
        ) : (
          <div key={i}
            className={`toolrail-btn${activePanel === t.panel ? ' active' : ''}`}
            title={t.title}
            onClick={() => onToggle(t.panel)}
          >
            <t.Icon size={16} strokeWidth={1.5} />
          </div>
        ),
      )}
      <div className="toolrail-spacer" />
    </div>
  )
}

/* ===== StatusBar ===== */
function StatusBar({ tabs, activeId, mexOn, onToggleMex, onSettings, sshStates, onReconnect, runner, onOpenRunner }: {
  tabs: Tab[]; activeId: number; mexOn: boolean; onToggleMex: () => void; onSettings: () => void
  sshStates: Map<number, { state: string; attempt: number }>
  onReconnect: (id: number) => void
  /* Runner 的现状一直显示在状态栏里：不在这个页签上时也看得到它在等任务还是在执行、执行了多久 */
  runner?: RunnerSummary | null; onOpenRunner: () => void
}): JSX.Element {
  const [charset, setCharset] = useState('utf-8')
  const active = tabs.find((t) => t.ptyId === activeId)
  return (
    <div className="statusbar">
      <span className="sb-dot" />
      <span>{active?.kind === 'ssh' ? `SSH ${active.host}` : '本地'}</span>
      <span>· {tabs.length} 标签</span>
      {runner && (
        <span
          className={`sb-badge runner${runner.busy ? ' busy' : runner.tone === 'danger' ? ' rec' : ''}`}
          data-tone={runner.tone || undefined}
          title="OHPCD Runner：点击打开 Runner 页签"
          onClick={onOpenRunner}
        >
          Runner {runner.label}{runner.busy && runner.elapsed ? ` · ${runner.elapsed}` : ''}
        </span>
      )}
      <span className="sb-grow" />
      <span
        className={`sb-badge mex${mexOn ? ' rec' : ''}`}
        title="多路输入：键入同时发到全部窗格 (Ctrl+Shift+B)"
        onClick={onToggleMex}
        style={{ cursor: 'pointer' }}
      >
        {mexOn ? `广播 ${tabs.length} 终端` : '广播关'}
      </span>
      {active?.kind === 'ssh' && active.alive && sshStates.get(activeId)?.state !== 'reconnecting' && <span className="sb-badge">SFTP 就绪</span>}
      {active?.kind === 'ssh' && sshStates.get(activeId) && (
        <span
          className={`sb-badge${sshStates.get(activeId)?.state === 'reconnecting' ? ' rec' : ''}`}
          style={{ cursor: 'pointer' }}
          onClick={() => onReconnect(activeId)}
        >
          {sshStates.get(activeId)?.state === 'reconnecting'
            ? `重连中…第${sshStates.get(activeId)?.attempt}次`
            : sshStates.get(activeId)?.state || ''}
        </span>
      )}
      {active?.kind === 'ssh' && (
        <span
          className="sb-badge"
          title="SSH 字符编码（点击切换）"
          style={{ cursor: 'pointer' }}
          onClick={() => { const next = charset === 'utf-8' ? 'gbk' : 'utf-8'; setCharset(next); void window.terminal.sshSetCharset(activeId, next) }}
        >
          {charset.toUpperCase()}
        </span>
      )}
    </div>
  )
}


/* ===== 布局快照（A21 设计）：600ms 防抖保存，7 天有效 =====
   Runner 页签也记在里面（runner：这个页签开着；runnerActive：它是当前页签），重新打开应用之后恢复 */
interface LayoutSnapshot {
  v: 2
  savedAt: number
  tabs: Array<{ title: string; kind: string; tree: PaneNode }>
  runner?: boolean
  runnerActive?: boolean
}
/* ===== Main App ===== */
export default function App(): JSX.Element {
  const [tabs, setTabs] = useState<Tab[]>([])
  const [activeId, setActiveId] = useState<number>(-1)
  const [sessOpen, setSessOpen] = useState(true)
  const [activePanel, setActivePanel] = useState<PanelId>(null)
  const [sshTarget, setSshTarget] = useState<SshTarget | null>(null)
  const [sshConnecting, setSshConnecting] = useState(false)
  const [sshError, setSshError] = useState<string | undefined>()
  /* 档案设置了跳板机、而跳板机没有保存密码时打开的密码框。resolve 收到所填的密码，或者 direct（不经跳板机）、cancel */
  const [jumpAsk, setJumpAsk] = useState<{ targetName: string; jump: JumpHost; resolve: (answer: 'direct' | 'cancel' | string) => void } | null>(null)
  /* 这次连接确定下来的跳板机参数。连接失败后改密码重试时，密码框仍按它经跳板机连接 */
  const sshJump = useRef<SshJump | undefined>(undefined)
  const [settings, setSettings] = useState<PtSettings>(() => loadSettings())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [ask, setAsk] = useState<AskState | null>(null)
  /* 新建连接引导窗：null=关闭，值为打开时的初始协议 */
  const [sessMgr, setSessMgr] = useState<SessProto | null>(null)
  const [smProfiles, setSmProfiles] = useState<SmRecentProfile[]>([])
  const [ftpInitial, setFtpInitial] = useState<{ host: string; port: number; user: string; password?: string; nonce: number } | null>(null)
  const [sessRev, setSessRev] = useState(0)
  const [searchOpen, setSearchOpen] = useState(false)
  const [mexOn, setMexOn] = useState(false)
  const [cmdkOpen, setCmdkOpen] = useState(false)
  const [restored, setRestored] = useState(false)
  const [sshStates, setSshStates] = useState<Map<number, { state: string; attempt: number }>>(new Map())
  const [hostkeyReq, setHostkeyReq] = useState<{ reqId: number; host: string; port: number; fp: string } | null>(null)
  const handles = useRef(new Map<number, TermHandle>())
  const pending = useRef(new Map<number, string | Uint8Array>())
  /* 连接时暂存密码（仅内存），「存当前」时写入 vault 实现档案免密 */
  const sshCreds = useRef(new Map<number, { username: string; password: string; port: number }>())
  /* 会话名映射（ptyId → 展示名）：窗格标题栏数据源，随会话创建维护 */
  const sessionNames = useRef<Map<number, string>>(new Map())
  /* 空窗格等待远程连接：ssh 连接成功后填入该窗格（否则开新标签） */
  const pendingSplitPane = useRef<{ tabId: number; paneKey: number } | null>(null)

  /* 设置持久化 + 主题应用 */
  /* 界面缩放（与终端字号分离：UI 控件整体缩放，shell 文字由 fontSize 单独控制） */
  useEffect(() => {
    const z = settings.uiZoom ?? 100
    document.documentElement.style.zoom = z === 100 ? '' : String(z / 100)
  }, [settings.uiZoom])

  const saveSettings = useCallback((s: PtSettings): void => {
    setSettings(s)
    try { localStorage.setItem('pt.settings', JSON.stringify(s)) } catch { /* ignore */ }
    /* 主进程文件同步写：localStorage 落盘延迟会丢 force-stop 前的最后写入
       （实测主题切换后重启回退），文件为准 */
    void window.terminal.settingsSave(s)
  }, [])

  /* 设置校正：localStorage 版本可能滞后于主进程文件（落盘延迟），以文件为准 */
  useEffect(() => {
    void window.terminal.settingsLoad().then((saved) => {
      if (!saved || typeof saved !== 'object') return
      const fileS = saved as Partial<PtSettings>
      const localS = loadSettings()
      if (JSON.stringify(fileS) !== JSON.stringify(localS)) setSettings({ ...loadSettings(), ...fileS } as PtSettings)
    }).catch(() => undefined)
  }, [])
  const register = useCallback((id: number, h: TermHandle, isNew?: boolean): void => {
    handles.current.set(id, h)
    /* 首个本地终端写欢迎横幅（原版 A1）——池化后仅新建实例时写一次 */
    if (isNew && id >= 0 && id < 100000) writeWelcomeBanner(h.term)
    const buf = pending.current.get(id)
    if (buf !== undefined) { h.term.write(buf); pending.current.delete(id) }
  }, [])

  /* HUE 容器终端成标签（createPty hue 模式的 PTY 走同一 pty:data 流，TermView 直接渲染） */
  const openHueShell = useCallback((ptyId: number, name: string): void => {
    setTabs((t) => [...t, { ptyId, title: name, alive: true, kind: 'local' }])
    setActiveId(ptyId)
  }, [])

  const spawnTab = useCallback(async (shell?: string): Promise<void> => {
    try {
      const r = await window.terminal.createPty({ cols: 80, rows: 24, userShell: shell ?? settings?.defaultShell })
      sessionNames.current.set(r.id, `${r.shell} ${tabs.length + 1}`)
      setTabs((t) => [...t, { ptyId: r.id, title: `${r.shell} ${t.length + 1}`, alive: true, kind: 'local', tree: { kind: 'leaf', key: nextPaneKey(), ptyId: r.id } }])
      setActiveId(r.id)
    } catch (e) { console.error('[app] createPty failed:', (e as Error).message) }
  }, [settings.defaultShell])

  /* Runner 页签（视图类标签，占满终端区的工作台）：工具栏、工具菜单、设置窗口与状态栏的入口都走 openRunner。
     带 settings 时切到页签的「设置」视图（工作台里记着请求次数，每次加一都会再切一次；页签关掉时清零，
     所以新打开的页签只要看到次数大于零就是这一次的请求）。
     Runner 的现状由工作台经 onSummary 交上来：页签圆点、状态栏一段、没被看过的失败标记都从这里取 */
  const [runnerSummary, setRunnerSummary] = useState<RunnerSummary | null>(null)
  const [runnerFailed, setRunnerFailed] = useState(false)
  const [runnerSettingsRequest, setRunnerSettingsRequest] = useState(0)
  const openRunner = useCallback((opts?: { settings?: boolean }): void => {
    setActivePanel(null)
    setTabs((t) => (t.some((x) => x.view?.kind === 'runner')
      ? t
      : [...t, runnerTabEntry()]))
    setActiveId(RUNNER_TAB_ID)
    if (opts?.settings) setRunnerSettingsRequest((n) => n + 1)
  }, [])
  /* 上一次运行没有通过、而用户不在 Runner 页签上：页签上带一个标记；切到这个页签时清掉 */
  const runnerFailedKey = runnerSummary?.failedKey ?? ''
  useEffect(() => {
    if (runnerFailedKey && activeId !== RUNNER_TAB_ID) setRunnerFailed(true)
  }, [runnerFailedKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (activeId === RUNNER_TAB_ID) setRunnerFailed(false)
  }, [activeId])

  const closeTab = useCallback((id: number): void => {
    /* 关 tab = 杀掉其分屏树内全部 pane 的 pty（pty 生命周期集中在 App 层） */
    const t = tabs.find((x) => x.ptyId === id)
    /* Runner 页签关掉之后状态栏里不再显示它的现状（下一次打开页签时重新取），切到设置视图的请求也从头记 */
    if (t?.view?.kind === 'runner') { setRunnerSummary(null); setRunnerSettingsRequest(0) }
    if (t?.tree) {
      for (const l of collectLeaves(t.tree)) {
        if (l.ptyId !== null && l.ptyId !== undefined) {
          window.terminal.kill(l.ptyId)
          disposeTerm(l.ptyId)
          handles.current.delete(l.ptyId)
        }
      }
    } else if (id > 0) {
      window.terminal.kill(id)
      disposeTerm(id)
      handles.current.delete(id)
    }
    sshCreds.current.delete(id)
    setTabs((t) => t.filter((x) => x.ptyId !== id))
    setActiveId((cur) => { const rest = tabs.filter((x) => x.ptyId !== id && x.alive); return rest.length > 0 ? rest[rest.length - 1].ptyId : -1 })
  }, [tabs])

  /* 关标签（设置开启确认且为 SSH 时先问；Runner 页签的设置里有没保存的改动时也先问） */
  const handleCloseTab = useCallback((id: number): void => {
    const t = tabs.find((x) => x.ptyId === id)
    if (settings.closeConfirm && t && t.kind === 'ssh' && t.alive) {
      void (async () => {
        /* 同一台主机的几个页签靠用户名和端口分清；凭据里只有这三样能写进标题 */
        const cred = sshCreds.current.get(id)
        if (!(await askConfirm(setAsk, `关闭 SSH 会话 ${cred ? `${cred.username}@${t.host}:${cred.port}` : t.host}？`, true, '关闭'))) return
        closeTab(id)
      })()
      return
    }
    /* 设置视图里的改动只在页签里放着：关掉页签就没了 */
    if (id === RUNNER_TAB_ID && runnerSummary?.settingsDirty) {
      void (async () => {
        if (!(await askConfirm(setAsk, { title: '关闭 Runner 页签？', body: '设置里有未保存的更改，关闭后会丢掉。', okText: '关闭页签' }))) return
        closeTab(id)
      })()
      return
    }
    closeTab(id)
  }, [tabs, settings.closeConfirm, closeTab, runnerSummary])

  /* SSH 连接（泛化：快速连接/档案直连共用）。live() 返回 false 说明这次连接已经被取消：连接建立起来后立即关闭，不开标签（见 sshAttempt.ts） */
  const connectSsh = useCallback(async (target: SshTarget, password: string, keyName?: string, keepalive?: number, jump?: SshJump, name?: string, live: () => boolean = () => true): Promise<void> => {
    setSshError(undefined)
    try {
      const r = await requestSsh(window.terminal, {
        host: target.host, port: target.port, username: target.username,
        password, keyName, cols: 80, rows: 24,
        keepaliveInterval: (keepalive ?? settings.defaultKeepalive) > 0 ? (keepalive ?? settings.defaultKeepalive) * 1000 : undefined,
        jump,
      }, live)
      sshCreds.current.set(r.id, { username: target.username, password, port: target.port })
      /* 空窗格等待中 → 填入该窗格（多 SSH 拆分场景）；否则开新标签 */
      const pend = pendingSplitPane.current
      if (pend) {
        pendingSplitPane.current = null
        setTabs((t) => t.map((t2) => {
          if (t2.ptyId !== pend.tabId || !t2.tree) return t2
          const rebuild = (n: PaneNode): PaneNode =>
            n.kind === 'leaf'
              ? (n.key === pend.paneKey ? { ...n, ptyId: r.id } : n)
              : { ...n, first: rebuild(n.first), second: rebuild(n.second) }
          return { ...t2, tree: rebuild(t2.tree), activePaneKey: pend.paneKey }
        }))
        setActiveId(pend.tabId)
      } else {
        sessionNames.current.set(r.id, name || target.host)
        setTabs((t) => [...t, { ptyId: r.id, title: name || target.host, alive: true, kind: 'ssh', host: target.host, tree: { kind: 'leaf', key: nextPaneKey(), ptyId: r.id } }])
        setActiveId(r.id)
      }
      setSshTarget(null)
      sshJump.current = undefined
      return
    } catch (e) {
      /* 被取消的连接不是错误：密码框已经关了 */
      if (e instanceof SshAttemptWithdrawn) return
      /* 连接已经结束：可能还开着的主机密钥框（用户没有理它，等到了超时）一起关掉 */
      setHostkeyReq(null)
      setSshError((e as Error).message || '连接失败')
      throw e
    }
  }, [settings.defaultKeepalive])

  /* SSH 流程 */
  /* VNC：主进程建 ws 桥 → 视图标签（CV1）；返回是否连上 */
  const connectVnc = useCallback(async (host: string, port: number): Promise<boolean> => {
    try {
      const r = await window.terminal.vncConnect(host, port)
      const wsPort = r.ok ? r.wsPort : undefined
      const bridgeId = r.ok ? r.bridgeId : undefined
      if (wsPort === undefined || bridgeId === undefined) {
        setSshError(r.error || 'VNC 连接失败'); setSshTarget(null)
        return false
      }
      const tid = -Date.now()
      setTabs((t) => [...t, { ptyId: tid, title: `VNC ${host}:${port}`, alive: true, kind: 'local', host, view: { kind: 'vnc', host, port, wsPort, bridgeId } }])
      setActiveId(tid)
      return true
    } catch (e) { setSshError((e as Error).message); return false }
  }, [])

  /* RDP：视图标签（CV2），凭据经表单可后补 */
  const openRdpTab = useCallback((host: string, port: number, username?: string): void => {
    const tid = -Date.now()
    setTabs((t) => [...t, { ptyId: tid, title: `RDP ${host}:${port}`, alive: true, kind: 'local', host, view: { kind: 'rdp', host, port, username } }])
    setActiveId(tid)
  }, [])

  /* 串口：TCP 串口桥 → pty 流标签（30 向导串口卡）；返回是否连上。连不上时说明是哪一步，可以直接重试 */
  const connectSerialHost = useCallback(async (host: string, port: number, baud: number): Promise<boolean> => {
    const opts = { host, port, serial: { baud, dataSize: 8, parity: 0, stopBits: 1 } }
    try {
      let r = await window.terminal.serialCreate(opts)
      while (r.id < 0) {
        const retry = await askNotice(setAsk, { title: '串口连接失败', body: `无法连接串口桥 ${host}:${port}。`, detail: String(r.shell), retryText: '重试' })
        if (!retry) return false
        r = await window.terminal.serialCreate(opts)
      }
      setTabs((t) => [...t, { ptyId: r.id, title: `串口 ${host}:${port} @${baud}`, alive: true, kind: 'local' }])
      setActiveId(r.id)
      return true
    } catch (e) { setSshError((e as Error).message); return false }
  }, [])

  /* Telnet：telnet://host:port 直连（无认证，pty 流与本地一致）；返回是否连上 */
  const connectTelnetHost = useCallback(async (host: string, port: number): Promise<boolean> => {
    const opts = { host, port, cols: 80, rows: 24 }
    try {
      let r = await window.terminal.telnetCreate(opts)
      while (r.id < 0) {
        const retry = await askNotice(setAsk, { title: 'Telnet 连接失败', body: `无法连接 ${host}:${port}。`, detail: String(r.shell), retryText: '重试' })
        if (!retry) return false
        r = await window.terminal.telnetCreate(opts)
      }
      setTabs((t) => [...t, { ptyId: r.id, title: `${host}:${port}`, alive: true, kind: 'local' }])
      setActiveId(r.id)
      return true
    } catch (e) { setSshError((e as Error).message); return false }
  }, [])

  const handleQuickConnect = useCallback((input: string): void => {
    if (!input.trim()) return
    const tm = input.trim().match(/^telnet:\/\/([^:]+):(\d+)$/)
    if (tm) { void connectTelnetHost(tm[1], Number(tm[2])); return }
    const vm = input.trim().match(/^vnc:\/\/([^:]+):(\d+)$/)
    if (vm) { void connectVnc(vm[1], Number(vm[2])); return }
    const rm = input.trim().match(/^rdp:\/\/([^:]+)(?::(\d+))?(?:@([\w.-]+))?$/)
    /* RDP native（FreeRDP addon）在连接失败路径段错误打死主进程（10-27 两轮实测，含 TCP 预检版）
       —— faultlog 被 SELinux 拒读无法定位，真实 RDP 服务器环境到位前禁用直连 */
    if (rm) { void askNotice(setAsk, { title: 'RDP 直连暂不可用', body: `${rm[1]} 可以改用 VNC（vnc://）连接。` }); return }
    const sm = input.trim().match(/^serial:\/\/([^:]+):(\d+)(?:@(\d+))?$/)
    if (sm) { void connectSerialHost(sm[1], Number(sm[2]), sm[3] ? Number(sm[3]) : 115200); return }
    const target = parseSshUrl(input)
    /* 未显式带端口的 host/user@host 输入应用默认端口设置 */
    if (target && !/[:,\/]\d+$/.test(input.trim()) && settings.defaultPort !== 22) {
      target.port = settings.defaultPort
    }
    if (target) { setSshTarget(target); setSshError(undefined) }
    else console.log('[qc] 无法解析:', input)
  }, [settings.defaultPort, connectTelnetHost, connectVnc, openRdpTab, connectSerialHost])

  const [sshTargetName, setSshTargetName] = useState<string | undefined>(undefined)
  /* 档案保存（密码经主进程入 vault） */
  const saveDraftProfile = useCallback(async (d: SessionDraft): Promise<void> => {
    await window.terminal.sessSaveProfile({
      name: d.name || d.host, proto: d.proto, host: d.host, port: d.port,
      username: d.username || 'root', auth: d.auth, keepalive: d.keepalive,
      jumpProfileId: d.jumpProfileId || null, encoding: d.encoding, baud: d.baud,
    }, d.password || undefined)
    setSessRev((n) => n + 1)
  }, [])
  /* 从新建连接窗口来、勾选了保存、要先问密码或改密码的连接：密码框里连接成功后保存这份草稿 */
  const pendingSaveDraft = useRef<SessionDraft | null>(null)
  /* 密码框里每一次点「连接」的序号：取消或再点一次都会使上一次的序号作废 */
  const sshAttemptSeq = useRef(0)
  const handleSshConnect = useCallback(async (password: string, keyName?: string): Promise<void> => {
    if (!sshTarget) return
    const seq = ++sshAttemptSeq.current
    setSshConnecting(true)
    try {
      await connectSsh(sshTarget, password, keyName, undefined, sshJump.current, sshTargetName, () => sshAttemptSeq.current === seq)
      if (sshAttemptSeq.current !== seq) return
      /* 从新建连接窗口来的连接这时才连上：窗口到这一步才关 */
      setSessMgr(null)
      const draft = pendingSaveDraft.current
      pendingSaveDraft.current = null
      /* 密码用密码框里填的，只填密钥名称时沿用草稿里的密码；认证方式跟着这次用的走 */
      if (draft) await saveDraftProfile({ ...draft, password: password || draft.password, auth: keyName ? 'key' : draft.auth, keyName: keyName || draft.keyName })
    } catch { /* 错误已入 state */ } finally {
      if (sshAttemptSeq.current === seq) setSshConnecting(false)
    }
  }, [sshTarget, connectSsh, sshTargetName, saveDraftProfile])

  /* 档案设置的跳板机。vault 里存有跳板机的密码时直接用它；跳板机没有保存密码时打开跳板机密码框，
     由用户决定：输入密码后连接、不经跳板机直接连接、或者取消这次连接（规范第七节第 14 条）。
     cancelled 为 true 表示用户取消了这次连接。找不到跳板机的档案（多半已被删除）、或者读不到档案列表时，
     不直接连，先问用户要不要不经跳板机直接连接 */
  const resolveJump = useCallback(async (jumpProfileId: string | null | undefined, targetName: string): Promise<{ jump?: SshJump; cancelled: boolean }> => {
    if (!jumpProfileId) return { cancelled: false }
    let profiles: SessProfile[] = []
    let listFailed = false
    try {
      profiles = ((await window.terminal.sessList()) as { profiles: SessProfile[] }).profiles
    } catch { listFailed = true }
    const jp = profiles.find((x) => x.id === jumpProfileId)
    if (!jp) {
      const why = listFailed ? '读不到档案列表，找不到要用的跳板机。' : '要用的跳板机档案已经不存在，可能已被删除。'
      const direct = await askConfirm(setAsk, {
        title: '不经跳板机直接连接？',
        body: `${targetName}${why}目标主机只能经跳板机访问时，直接连接会失败。`,
        danger: false,
        okText: '直接连接',
      })
      return { cancelled: !direct }
    }
    let jsec: string | null = null
    try { jsec = await window.terminal.sessGetSecret(jp.id) } catch { /* vault 里没有保存 */ }
    if (jsec) return { jump: { host: jp.host, port: jp.port, username: jp.username, password: jsec }, cancelled: false }
    const answer = await new Promise<'direct' | 'cancel' | string>((resolve) =>
      setJumpAsk({ targetName, jump: { host: jp.host, port: jp.port }, resolve }))
    setJumpAsk(null)
    if (answer === 'cancel') return { cancelled: true }
    if (answer === 'direct') return { cancelled: false }
    return { jump: { host: jp.host, port: jp.port, username: jp.username, password: answer }, cancelled: false }
  }, [])

  /* 档案直连：vault 有密则免密，否则弹密码框；跳板档案凭证从 vault 复用；7 协议分发 */
  const connectProfile = useCallback((p: SessProfile): void => {
    void (async () => {
      /* 非 SSH 协议：无认证或凭证走各协议通道 */
      if (p.proto && p.proto !== 'ssh' && p.proto !== 'sftp') {
        window.terminal.sessMarkUsed(p.id)
        setSessRev((n) => n + 1)
        switch (p.proto) {
          case 'vnc': void connectVnc(p.host, p.port); return
          case 'telnet': connectTelnetHost(p.host, p.port); return
          case 'serial': void connectSerialHost(p.host, p.port, p.baud ?? 115200); return
          case 'ftp': {
            const sec = await window.terminal.sessGetSecret(p.id).catch(() => null)
            setFtpInitial({ host: p.host, port: p.port, user: p.username || 'anonymous', password: sec ?? undefined, nonce: Date.now() })
            setActivePanel('ftp')
            return
          }
          case 'rdp': void askNotice(setAsk, { title: 'RDP 直连暂不可用', body: '可以改用 VNC（vnc://）连接。' }); return
        }
        return
      }
      let secret: string | null = null
      try { secret = await window.terminal.sessGetSecret(p.id) } catch { /* vault miss */ }
      const { jump, cancelled } = await resolveJump(p.jumpProfileId, p.name)
      if (cancelled) return
      let failed = false
      if (secret) {
        window.terminal.sessMarkUsed(p.id)
        try {
          await connectSsh({ host: p.host, port: p.port, username: p.username }, secret, undefined, p.keepalive, jump, p.name)
          if (p.proto === 'sftp') setActivePanel('sftp')
          setSessRev((n) => n + 1)
          return
        } catch { /* 连接失败落入密码框 */ failed = true }
      }
      setSshTarget({ host: p.host, port: p.port, username: p.username })
      setSshTargetName(p.name)
      sshJump.current = jump
      /* 连接失败时留下失败原因，密码框里显示它 */
      if (!failed) setSshError(undefined)
    })()
  }, [connectSsh, resolveJump])

  /* 存当前 SSH 会话为档案（密码经暂存写入 vault → 下次免密） */
  const saveCurrentSession = useCallback((): void => {
    const cur = tabs.find((t) => t.ptyId === activeId && t.kind === 'ssh')
    const cred = cur ? sshCreds.current.get(cur.ptyId) : undefined
    if (!cur || !cred) {
      void askNotice(setAsk, { title: '无法保存', body: '当前标签页不是已连接的 SSH 会话。请切换到 SSH 标签页后再保存。' })
      return
    }
    void (async () => {
      const name = await askInput(setAsk, { title: '保存为档案', label: '档案名称', body: '保存这次连接的参数，之后可以从侧栏重新连接。', value: cur.host })
      if (!name) return
      await window.terminal.sessSaveProfile({
        name, proto: 'ssh', host: cur.host, port: cred.port, username: cred.username,
        auth: 'password',
      }, cred.password)
      setSessRev((n) => n + 1)
    })()
  }, [tabs, activeId])

  /* ===== 新建连接引导窗（统一入口，7 协议） ===== */
  /* 协议分发连接（SSH 缺密时回落 SshDialog 补问）。saveAfter：连接成功后把草稿保存为档案 */
  const connectDraft = useCallback((d: SessionDraft, saveAfter: boolean): void => {
    void (async () => {
      const { jump, cancelled } = await resolveJump(d.jumpProfileId, d.name || d.host)
      if (cancelled) return
      switch (d.proto) {
        case 'ssh': case 'sftp': {
          const target: SshTarget = { host: d.host, port: d.port, username: d.username }
          /* 要先问密码，或连接失败后要改密码：档案等密码框里连接成功后再保存（见 handleSshConnect） */
          const askPassword = (): void => {
            if (saveAfter) pendingSaveDraft.current = d
            sshJump.current = jump
            setSshTarget(target)
            setSshTargetName(d.name || undefined)
          }
          if (!d.password && d.auth === 'password') { askPassword(); setSshError(undefined); return }
          try {
            await connectSsh(target, d.password, d.auth === 'key' ? d.keyName || undefined : undefined, d.keepalive, jump, d.name || undefined)
            setSessMgr(null)
            if (d.proto === 'sftp') setActivePanel('sftp')
            if (saveAfter) await saveDraftProfile(d)
          } catch {
            /* 连接失败：打开 SshDialog 展示错误并可改密重试 */
            askPassword()
          }
          return
        }
        case 'ftp': {
          /* 有密码直接连；无密码仅预填表单。真正的连接在文件传输面板里完成，档案在打开面板时保存 */
          setFtpInitial({ host: d.host, port: d.port, user: d.username || 'anonymous', password: d.password, nonce: Date.now() })
          setActivePanel('ftp')
          if (saveAfter) await saveDraftProfile(d)
          return
        }
        case 'vnc': if (await connectVnc(d.host, d.port) && saveAfter) await saveDraftProfile(d); return
        case 'telnet': if (await connectTelnetHost(d.host, d.port) && saveAfter) await saveDraftProfile(d); return
        case 'serial': if (await connectSerialHost(d.host, d.port, d.baud) && saveAfter) await saveDraftProfile(d); return
        case 'rdp': void askNotice(setAsk, { title: 'RDP 直连暂不可用', body: '可以改用 VNC（vnc://）连接。' }); return
      }
    })()
  }, [connectSsh, connectVnc, connectTelnetHost, connectSerialHost, saveDraftProfile, resolveJump])

  /* 仅保存 = 必存；连接 = 连接成功后，按勾选保存。
     SSH、SFTP 要先问密码时，新建连接窗口先留着：取消密码框就回到填好的内容，连上之后才关 */
  const handleSessMgr = useCallback((d: SessionDraft, mode: 'connect' | 'save'): void => {
    if (mode === 'save') { void saveDraftProfile(d); setSessMgr(null); return }
    if (d.proto !== 'ssh' && d.proto !== 'sftp') setSessMgr(null)
    connectDraft(d, !!d.save)
  }, [saveDraftProfile, connectDraft])

  /* 引导窗打开时装载档案列表（最近连接 + 跳板候选） */
  useEffect(() => {
    if (!sessMgr) return
    void window.terminal.sessList()
      .then((r) => setSmProfiles(((r as { profiles?: SmRecentProfile[] }).profiles) || []))
      .catch(() => setSmProfiles([]))
  }, [sessMgr])

  /* 删除档案：标题写明删的是哪一个；正文写明随档案删除的是哪几样凭证，以及有没有别的档案把它作为跳板机 */
  const deleteProfile = useCallback((id: string): void => {
    void (async () => {
      let name = '这个档案'
      let kinds: ProfileSecretKinds = { password: false, keyPassphrase: false, ftp: false }
      let usedAsJumpBy = 0
      try {
        const all = (await window.terminal.sessList()) as { profiles: SessProfile[] }
        const p = all.profiles.find((x) => x.id === id)
        if (p) name = `档案「${p.name}」`
        usedAsJumpBy = all.profiles.filter((x) => x.jumpProfileId === id).length
      } catch { /* 取不到档案名称时用通称 */ }
      try { kinds = await window.terminal.sessProfileSecretKinds(id) } catch { /* 读不到时正文不列凭证 */ }
      if (!(await askConfirm(setAsk, { title: `删除${name}？`, body: deleteProfileBody(kinds, usedAsJumpBy) }))) return
      window.terminal.sessDeleteProfile(id)
      setSessRev((n) => n + 1)
    })()
  }, [])

  /* 在线会话（tabs 派生） */
  const onlineSessions: OnlineSession[] = tabs.map((t) => ({
    ptyId: t.ptyId, name: t.title, host: t.kind === 'ssh' ? `${t.host}` : '~',
    connected: t.alive, kind: t.kind, active: t.ptyId === activeId,
  }))

  /* SSH 断线重连状态 + 主机密钥确认 */
  useEffect(() => {
    const offS = window.terminal.onSshStatus((idOrHost, state, attempt) => {
      const id = Number(idOrHost)
      if (!Number.isNaN(id) && id >= 100000 && id < 200000) {
        setSshStates((m) => { const n = new Map(m); n.set(id, { state, attempt }); return n })
        /* 「已重连」显示 3 秒后收起；这期间又开始重连的，留着重连中的状态 */
        if (state === 'connected' || state === 'reconnected') window.setTimeout(() => {
          setSshStates((m) => {
            if (m.get(id)?.state !== state) return m
            const n = new Map(m); n.delete(id); return n
          })
        }, 3000)
        /* 重连放弃之后会话已经结束：可能还开着的主机密钥框一起关掉 */
        if (state === 'failed') setHostkeyReq(null)
      }
    })
    const offH = window.terminal.onSshHostkey((reqId, host, port, fp) => {
      setHostkeyReq({ reqId, host, port, fp })
    })
    return () => { offS(); offH() }
  }, [])

  /* 窗格会话互换：把目标会话的 pty 与本窗格的 pty 交换（两边都保留会话） */
  const swapPane = useCallback((paneKey: number, targetPtyId: number): void => {
    setTabs((ts) => {
      let myPty: number | null | undefined
      let myTabId = -1
      for (const t of ts) {
        if (!t.tree) continue
        const lf = collectLeaves(t.tree).find((l) => l.key === paneKey)
        if (lf) { myPty = lf.ptyId; myTabId = t.ptyId; break }
      }
      if (myTabId < 0 || myPty == null) return ts
      let otherTabId = -1
      let otherKey = -1
      for (const t of ts) {
        if (!t.tree) continue
        const lf = collectLeaves(t.tree).find((l) => l.ptyId === targetPtyId)
        if (lf) { otherTabId = t.ptyId; otherKey = lf.key; break }
      }
      if (otherTabId < 0 || otherKey < 0) return ts
      return ts.map((t) => {
        if (t.ptyId !== myTabId && t.ptyId !== otherTabId) return t
        if (!t.tree) return t
        const swapIn = (n: PaneNode): PaneNode => {
          if (n.kind !== 'leaf') return { ...n, first: swapIn(n.first), second: swapIn(n.second) }
          if (t.ptyId === myTabId && n.key === paneKey) return { ...n, ptyId: targetPtyId }
          if (t.ptyId === otherTabId && n.key === otherKey) return { ...n, ptyId: myPty }
          return n
        }
        return { ...t, tree: swapIn(t.tree), activePaneKey: t.ptyId === myTabId ? paneKey : otherKey }
      })
    })
  }, [])

  /* 会话重命名（tab 双击 / 窗格标题双击）：sessionNames 与 tab 标题同步 */
  const renameSession = useCallback((ptyId: number): void => {
    const cur = sessionNames.current.get(ptyId) || tabs.find((t) => t.ptyId === ptyId)?.title || ''
    void (async () => {
      const nn = await askInput(setAsk, { title: '重命名会话', label: '名称', value: cur })
      if (!nn || nn === cur) return
      sessionNames.current.set(ptyId, nn)
      setTabs((ts) => ts.map((t) => {
        if (!t.tree) return t.ptyId === ptyId ? { ...t, title: nn } : t
        const has = collectLeaves(t.tree).some((l) => l.ptyId === ptyId)
        return has ? { ...t, title: nn } : t
      }))
    })()
  }, [tabs])

  const reconnectSsh = useCallback((id: number): void => {
    void window.terminal.sshReconnect(id)
  }, [])

  /* 空窗格动作：本地=立即建 pty 入格；远程=打开新建连接（连接成功自动入格） */
  const paneAction = useCallback((paneKey: number, what: 'local' | 'remote'): void => {
    if (what === 'local') {
      void window.terminal.createPty({ cols: 80, rows: 24, userShell: settings?.defaultShell }).then((r) => {
        sessionNames.current.set(r.id, `sh ${Date.now() % 1000}`)
        setTabs((t) => t.map((t2) => {
          if (!t2.tree) return t2
          const hit = collectLeaves(t2.tree).some((l) => l.key === paneKey)
          if (!hit) return t2
          const rebuild = (n: PaneNode): PaneNode =>
            n.kind === 'leaf'
              ? (n.key === paneKey ? { ...n, ptyId: r.id } : n)
              : { ...n, first: rebuild(n.first), second: rebuild(n.second) }
          return { ...t2, tree: rebuild(t2.tree) }
        }))
      })
    } else {
      const host = tabs.find((t) => t.tree && collectLeaves(t.tree).some((l) => l.key === paneKey))
      if (host) pendingSplitPane.current = { tabId: host.ptyId, paneKey }
      setSessMgr('ssh')
    }
  }, [settings.defaultShell, tabs])

  /* 树内 leaf ptyId 更新工具（空窗格填充） */
  const setPanePty = useCallback((tabId: number, paneKey: number, ptyId: number | null): void => {
    setTabs((t) => t.map((t2) => {
      if (t2.ptyId !== tabId || !t2.tree) return t2
      const rebuild = (n: PaneNode): PaneNode =>
        n.kind === 'leaf'
          ? (n.key === paneKey ? { ...n, ptyId } : n)
          : { ...n, first: rebuild(n.first), second: rebuild(n.second) }
      return { ...t2, tree: rebuild(t2.tree) }
    }))
  }, [])

  /* PTY 数据流 */
  useEffect(() => {
    /* 默认 tab 由 A21 恢复 effect 决定（无快照时 spawnTab） */
    const offData = window.terminal.onData((id, data) => {
      const h = handles.current.get(id)
      if (h) h.term.write(data)
      else pending.current.set(id, (pending.current.get(id) ?? '') + (typeof data === 'string' ? data : new TextDecoder().decode(data)))
    })
    const offExit = window.terminal.onExit((id, _code) => {
      disposeTerm(id)
      handles.current.delete(id)
      if (quakePtyRef.current === id) { setQuakePty(null); setQuakeOpen(false) }
      setTabs((t) => {
        /* 分屏 pane 退出：树内还有兄弟 pane 时只摘除该 pane，tab 保留 */
        const hit = t.find((x) => x.tree && collectLeaves(x.tree).some((l) => l.ptyId === id))
        if (hit && hit.tree && collectLeaves(hit.tree).length > 1) {
          const leaf = collectLeaves(hit.tree).find((l) => l.ptyId === id)
          if (leaf) {
            const { tree: nt } = replaceNode(hit.tree, leaf.key)
            const rest = collectLeaves(nt)
            /* 主 pane 退出时把 tab 主 pty 切到首个存活 pane，避免 tab 被下面的 filter 误删 */
            return t.map((x) => x.ptyId === hit.ptyId
              ? { ...x, tree: nt, ptyId: rest[0]?.ptyId ?? x.ptyId, activePaneKey: rest[0]?.key }
              : x)
          }
        }
        return t.map((x) => (x.ptyId === id ? { ...x, alive: false } : x))
      })
      setTimeout(() => {
        setTabs((t) => t.filter((x) => {
          if (x.ptyId !== id) return true
          /* 防御：多 pane tab 被移除时杀掉树内其余 pane，避免 pty 泄漏 */
          if (x.tree) {
            for (const l of collectLeaves(x.tree)) {
              if (l.ptyId != null && l.ptyId !== id) {
                try { window.terminal.kill(l.ptyId); disposeTerm(l.ptyId); handles.current.delete(l.ptyId) } catch { /* dead */ }
              }
            }
          }
          return false
        }))
      }, 300)
    })
    return () => { offData(); offExit() }
  }, [spawnTab])

  /* ZMODEM 检测：SSH 会话输出含 rz/sz 触发提示（E1 设计） */
  const [zmHint, setZmHint] = useState<{ ptyId: number; dir: 'rz' | 'sz' } | null>(null)
  useEffect(() => {
    const off = window.terminal.onData((id, data) => {
      if (id < 100000 || id >= 200000) return
      const d = typeof data === 'string' ? data : ''
      if (d.includes('**B0000') || /\brz\b/.test(d)) setZmHint({ ptyId: id, dir: 'rz' })
      else if (d.includes('**B0') || /\bsz\b/.test(d)) setZmHint({ ptyId: id, dir: 'sz' })
    })
    return () => { off() }
  }, [])

  /* 终端区右键菜单 */
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null)
  /* 轻量提示（菜单动作反馈；区别于 ask 对话框） */
  const [menuToast, setMenuToast] = useState('')
  const say = (t: string): void => { setMenuToast(t); window.setTimeout(() => setMenuToast(''), 2200) }
  useEffect(() => {
    const onCtx = (e: MouseEvent): void => {
      const t = e.target as HTMLElement
      if (t.closest('.term-pane') || t.closest('.xterm')) {
        e.preventDefault()
        setCtxMenu({ x: e.clientX, y: e.clientY })
      }
    }
    const onDown = (): void => setCtxMenu(null)
    document.addEventListener('contextmenu', onCtx)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('contextmenu', onCtx); document.removeEventListener('mousedown', onDown) }
  }, [])

  /* 快捷键 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey && e.shiftKey && (e.key === 't' || e.key === 'T')) { e.preventDefault(); void spawnTab() }
      if (e.ctrlKey && e.shiftKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); setSearchOpen((v) => !v) }
      if (e.ctrlKey && e.shiftKey && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); setMexOn((v) => !v) }
      if (ENABLE_CMDK && e.ctrlKey && e.shiftKey && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); setCmdkOpen((v) => !v) }
      if (e.ctrlKey && e.altKey && e.key === '1') { e.preventDefault(); /* 单窗格（关全部多余） */ closePane(9999) }
      if (e.ctrlKey && e.altKey && e.key === '2') { e.preventDefault(); splitCurrent('row') }
      if (e.ctrlKey && e.altKey && e.key === '4') { e.preventDefault(); splitCurrent('row'); window.setTimeout(() => splitCurrent('col'), 300); window.setTimeout(() => splitCurrent('col'), 600) }
      if (e.ctrlKey && e.shiftKey && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); splitCurrent('col') }
      if (e.ctrlKey && e.shiftKey && (e.key === 'c' || e.key === 'C')) {
        const sel = handles.current.get(activeId)?.term.getSelection() || ''
        if (sel) { e.preventDefault(); void navigator.clipboard?.writeText(sel).catch(() => undefined) }
      }
      if (e.ctrlKey && e.shiftKey && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault()
        void navigator.clipboard?.readText().then((t) => { if (t && activeId >= 0) window.terminal.write(activeId, t) }).catch(() => undefined)
      }
      if (e.ctrlKey && (e.key === 'w' || e.key === 'W')) { e.preventDefault(); if (activeId >= 0 || activeId === RUNNER_TAB_ID) handleCloseTab(activeId) }
      if (e.ctrlKey && !e.shiftKey && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); setSessMgr((v) => v ?? 'ssh') }
      if (e.ctrlKey && e.key === 'l') { /* TabBar qc 聚焦（capture 不拦，走 TabBar 自身 handler） */ }
      if (e.ctrlKey && e.key === ',') { e.preventDefault(); setSettingsOpen(true) }
      if (ENABLE_QUAKE && e.key === 'F2') { e.preventDefault(); toggleQuake() }
      if (e.key === 'Escape') { setSettingsOpen(false); setQuakeOpen(false); setSessMgr(null) }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [spawnTab, activeId, handleCloseTab])

  /* 多路输入：键入广播到全部活动 PTY（写入出口注入 TermView） */
  const handleTermWrite = useCallback((ptyId: number, data: string): void => {
    if (!mexOn) { window.terminal.write(ptyId, data); return }
    /* 多路输入：广播到全部窗格（分屏 leaf 级——此前只写 tab 根 pty，分屏窗格收不到） */
    for (const t of tabs) {
      if (!t.alive || t.view || t.ptyId < 0) continue
      const leaves = t.tree ? collectLeaves(t.tree) : [{ key: 0, kind: 'leaf' as const, ptyId: t.ptyId }]
      for (const lf of leaves) {
        if (lf.ptyId != null && lf.ptyId > 0) window.terminal.write(lf.ptyId, data)
      }
    }
  }, [mexOn, tabs])

  /* 命令面板条目 */
  const cmdEntries: CmdEntry[] = [
    ...['new-tab:新建终端', 'close-tab:关闭标签', 'search:终端搜索', 'mex:广播开关', 'settings:设置'].map((c) => {
      const [id, label] = c.split(':')
      return { id, label, group: '终端', run: () => handleMenuAction(id) }
    }),
    ...['panel:sftp:SFTP', 'panel:ftp:FTP', 'panel:fwd:端口转发', 'panel:hue:HUE', 'panel:network:网络工具', 'panel:sesslog:录制', 'panel:ai:ACP'].map((c) => {
      const [id, , label] = c.split(':')
      return { id, label, group: '面板', run: () => togglePanel(id as PanelId) }
    }),
    { id: 'open-runner', label: 'OHPCD Runner', group: '面板', run: () => openRunner() },
    { id: 'qc-ssh', label: 'SSH 快速连接', group: '连接', run: () => setQcFocus('ssh://') },
    { id: 'qc-vnc', label: 'VNC 连接', group: '连接', run: () => setQcFocus('vnc://') },
    { id: 'qc-telnet', label: 'Telnet 连接', group: '连接', run: () => setQcFocus('telnet://') },
    { id: 'qc-serial', label: '串口连接', group: '连接', run: () => setQcFocus('serial://') },
    { id: 'save-current', label: '保存当前会话', group: '会话', run: () => saveCurrentSession() },
    { id: 'new-profile', label: '新建连接', group: '会话', run: () => setSessMgr('ssh') },
    { id: 'theme-toggle', label: '切换主题', group: '外观', run: () => saveSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' }) },
    { id: 'split-row', label: '左右分屏', group: '终端', hint: 'Ctrl+Alt+2', run: () => splitCurrent('row') },
    { id: 'split-col', label: '上下分屏', hint: 'Ctrl+Shift+D', group: '终端', run: () => splitCurrent('col') },
    { id: 'split-4', label: '四宫格分屏', hint: 'Ctrl+Alt+4', group: '终端', run: () => { splitCurrent('row'); window.setTimeout(() => splitCurrent('col'), 300) } },
    { id: 'fullscreen', label: '切换全屏', group: '外观', run: () => { try { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen() } catch { /* noop */ } } },
  ]

  /* 菜单预填快速连接前缀（vnc:// 等）并聚焦输入框 */
  const [qcPrefix, setQcPrefix] = useState('')
  const setQcFocus = (prefix: string): void => {
    setQcPrefix(prefix)
    window.setTimeout(() => {
      const el = document.querySelector('.tabbar-qc') as HTMLInputElement | null
      if (el) { el.value = prefix; el.focus() }
    }, 40)
  }


  /* ===== Quake 下拉终端（B7）：F2 呼出，专属 pty 常驻保活 ===== */
  const [quakeOpen, setQuakeOpen] = useState(false)
  const [quakePty, setQuakePty] = useState<number | null>(null)
  const quakePtyRef = useRef<number | null>(null)
  quakePtyRef.current = quakePty
  const toggleQuake = useCallback((): void => {
    if (quakePtyRef.current === null) {
      void window.terminal.createPty({ cols: 80, rows: 24, userShell: settings?.defaultShell }).then((r) => {
        sessionNames.current.set(r.id, `sh ${Date.now() % 1000}`)
        setQuakePty(r.id)
        setQuakeOpen(true)
      }).catch(() => undefined)
      return
    }
    setQuakeOpen((o) => !o)
  }, [])
  /* 打开时聚焦 xterm 输入 */
  useEffect(() => {
    if (!quakeOpen) return
    const t = window.setTimeout(() => {
      (document.querySelector('.quake .term-host textarea') as HTMLElement | null)?.focus()
    }, 60)
    return () => { window.clearTimeout(t) }
  }, [quakeOpen, quakePty])

  /* ===== 分屏操作（33 屏） ===== */
  const splitCurrent = useCallback((dir: 'row' | 'col'): void => {
    setTabs((ts) => ts.map((t) => {
      if (t.ptyId !== activeId || t.view) return t
      /* 无树 tab（如 HUE 容器终端）分屏时把自己的 pty 提升为首个 pane */
      const tree = t.tree ?? { kind: 'leaf', key: nextPaneKey(), ptyId: t.ptyId > 0 ? t.ptyId : null }
      const targetKey = t.activePaneKey ?? (tree.kind === 'leaf' ? tree.key : collectLeaves(tree)[0]?.key ?? 1)
      const { tree: nt, newKey } = splitAt(tree, targetKey, dir)
      /* 新窗格默认为空引导页（本地终端 / 远程连接二选一）——不再自动起本地会话，
         多 SSH 拆分场景由此支持（用户反馈 #5） */
      return { ...t, tree: nt, activePaneKey: newKey }
    }))
  }, [activeId])

  /* 分隔条拖拽：按分支稳定 id（最左叶 key）更新比例 */
  const setPaneRatio = useCallback((branchKey: number, ratio: number): void => {
    const clamped = Math.min(0.85, Math.max(0.15, ratio))
    setTabs((ts) => ts.map((t) => {
      if (!t.tree) return t
      const contains = (n: PaneNode): boolean =>
        n.kind === 'leaf' ? false : (branchKeyOf(n) === branchKey || contains(n.first) || contains(n.second))
      if (!contains(t.tree)) return t
      const update = (n: PaneNode): PaneNode => {
        if (n.kind === 'leaf') return n
        if (branchKeyOf(n) === branchKey) return { ...n, ratio: clamped }
        return { ...n, first: update(n.first), second: update(n.second) }
      }
      return { ...t, tree: update(t.tree) }
    }))
  }, [])

  /* activeId 悬空吸附：closePane/onExit 更换 tab 主 ptyId 后 activeId 可能指向
     已不存在的 pty → 全部 tab display:none → 整屏空白（2026-10-28 用户报告白屏根因）。
     任何时刻 activeId 不落在现存 tab 上时，自动吸附到最后一个 tab。 */
  useEffect(() => {
    if (tabs.length === 0) return
    if (!tabs.some((t) => t.ptyId === activeId)) {
      setActiveId(tabs[tabs.length - 1].ptyId)
    }
  }, [tabs, activeId])

  const closePane = useCallback((key: number): void => {
    setTabs((ts) => ts.map((t) => {
      if (t.ptyId !== activeId) return t
      const tree = t.tree
      if (!tree || (tree.kind === 'leaf' && tree.key === key)) return t
      /* 关闭 pane 的 pty */
      const leaf = collectLeaves(tree).find((l) => l.key === key)
      if (leaf?.ptyId !== null && leaf?.ptyId !== undefined) {
        window.terminal.kill(leaf.ptyId)
        disposeTerm(leaf.ptyId)
        handles.current.delete(leaf.ptyId)
      }
      const { tree: nt } = replaceNode(tree, key)
      const leaves = collectLeaves(nt)
      return {
        ...t, tree: nt, activePaneKey: leaves[0]?.key ?? t.activePaneKey,
        /* 关的是主 pane（pty=tab.ptyId）时切到首个存活 pane，避免 onExit 误判整 tab 死亡 */
        ptyId: leaf && leaf.ptyId === t.ptyId && leaves[0]?.ptyId != null ? leaves[0].ptyId : t.ptyId,
      }
    }))
  }, [activeId])

  /* ===== 快照保存（600ms 防抖，v2 完整树）→ 主进程文件（localStorage 落盘有延迟） ===== */
  const stripTree = useCallback((n: PaneNode): PaneNode =>
    n.kind === 'leaf' ? { kind: 'leaf', key: n.key, ptyId: null }
      : { kind: 'branch', dir: n.dir, first: stripTree(n.first), second: stripTree(n.second), ratio: n.ratio }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const savable = tabs.filter((t) => !t.view && (t.tree || t.kind === 'ssh')).slice(0, 6)
      /* Runner 页签开着时也要记下来：重新打开应用之后它跟着别的页签一起恢复 */
      const runnerOpen = tabs.some((t) => t.view?.kind === 'runner')
      if (savable.length === 0 && !runnerOpen) return
      const snap: LayoutSnapshot = {
        v: 2, savedAt: Date.now(),
        tabs: savable.map((t) => ({
          title: t.title, kind: t.kind,
          tree: t.tree ? stripTree(t.tree) : { kind: 'leaf', key: 1, ptyId: null },
        })),
        ...(runnerOpen ? { runner: true, runnerActive: activeId === RUNNER_TAB_ID } : {}),
      }
      void window.terminal.layoutSave(snap)
    }, 600)
    return () => { window.clearTimeout(timer) }
  }, [tabs, stripTree, activeId])

  /* ===== A21 快照恢复：boot 时按上次布局重建 =====
     local tab → 逐 leaf 建真 pty（保留分屏结构）；ssh tab → 占位 tab（会话列表重连）。
     快照由 main 进程文件提供且单次发放（防 ArkWeb 双次挂载重复建 pty）；无快照回落默认单 tab。 */
  const [snapToast, setSnapToast] = useState('')
  useEffect(() => {
    if (restored) return
    setRestored(true)
    void (async () => {
      let snap: LayoutSnapshot | null = null
      try { snap = await window.terminal.layoutLoad() as LayoutSnapshot | null } catch { /* IPC 失败按无快照 */ }
      /* Runner 页签没有终端，不占 tabs 里的一项，单独记在 runner 里 */
      const runnerWanted = snap?.runner === true
      const snapTabs: LayoutSnapshot['tabs'] = Array.isArray(snap?.tabs) ? snap.tabs : []
      if (!snap || (snapTabs.length === 0 && !runnerWanted)) {
        void spawnTab()
        return
      }
      let localCount = 0, sshCount = 0, restoredCount = 0
      const restoreList = snapTabs.slice(0, 6)
      for (let ti = 0; ti < restoreList.length; ti++) {
        const st = restoreList[ti]
        if (ti > 0) await new Promise((res) => { window.setTimeout(res, 250) })
        if (st.kind === 'local') {
          localCount++
          /* v1 快照 tree 是 leaf 数组，v2 是完整树 */
          const raw = st.tree as unknown
          const leaves = Array.isArray(raw) ? raw : collectLeaves((raw ?? { kind: 'leaf', key: 1, ptyId: null }) as PaneNode)
          const ids: number[] = []
          for (let i = 0; i < Math.max(1, leaves.length); i++) {
            try { const r = await window.terminal.createPty({ cols: 80, rows: 24, userShell: settings?.defaultShell }); ids.push(r.id) } catch { break }
            /* 连续快速 spawn 有竞态（实测连开 3 个会 SIGHUP 掉前面的），间隔 250ms */
            if (i < leaves.length - 1) await new Promise((res) => { window.setTimeout(res, 250) })
          }
          if (ids.length === 0) continue
          let tree: PaneNode = { kind: 'leaf', key: nextPaneKey(), ptyId: ids[0] }
          for (let i = 1; i < ids.length; i++) {
            tree = { kind: 'branch', dir: 'row', first: tree, second: { kind: 'leaf', key: nextPaneKey(), ptyId: ids[i] }, ratio: 1 / (i + 1) }
          }
          setTabs((t) => [...t, { ptyId: ids[0], title: st.title, alive: true, kind: 'local', tree }])
          setActiveId(ids[0])
          restoredCount++
        } else if (st.kind === 'ssh') {
          sshCount++
          const tid = -(Date.now() + Math.floor(Math.random() * 1000))
          setTabs((t) => [...t, { ptyId: tid, title: st.title, alive: false, kind: 'ssh', host: st.title, tree: { kind: 'leaf', key: nextPaneKey(), ptyId: null } }])
          restoredCount++
        }
      }
      /* 上次关掉应用时 Runner 页签开着：跟在恢复出来的页签后面。上次看着的就是它、或者除了它没有别的页签时回到它上面；
         否则停在最后一个恢复出来的页签上（跟没有 Runner 页签时一样） */
      if (runnerWanted) {
        setTabs((t) => (t.some((x) => x.view?.kind === 'runner')
          ? t
          : [...t, runnerTabEntry()]))
        if (snap.runnerActive === true || restoredCount === 0) setActiveId(RUNNER_TAB_ID)
      }
      if (sshCount > 0 || localCount > 1) {
        setSnapToast(`已恢复上次布局：本地 ${localCount} 个 · 远程占位 ${sshCount} 个（远程请在会话列表重连）`)
        window.setTimeout(() => setSnapToast(''), 5000)
      }
    })()
  }, [restored, spawnTab])

  /* 面板互斥切换 */
  const togglePanel = useCallback((p: PanelId): void => {
    setActivePanel((cur) => (cur === p ? null : p))
  }, [])

  /* MenuBar 集中动作分发（term 按活动窗格解析：分屏 tab 的句柄按 pane ptyId 存，
     直接用 tabId 取会取错/取空——清屏失效的根因） */
  const handleMenuAction = useCallback((a: string): void => {
    const at0 = tabs.find((t) => t.ptyId === activeId)
    const leaves = at0?.tree ? collectLeaves(at0.tree) : []
    const activeLeafPty = at0?.tree
      ? (leaves.find((l) => l.key === at0.activePaneKey)?.ptyId ?? leaves[0]?.ptyId ?? activeId)
      : activeId
    const term = handles.current.get(activeLeafPty)?.term
    switch (a) {
      case 'new-tab': void spawnTab(); break
      case 'close-tab': if (activeId >= 0 || activeId === RUNNER_TAB_ID) handleCloseTab(activeId); break
      /* 「退出」退出应用；关掉窗口不退出（应用与内嵌的 Runner 继续运行） */
      case 'quit': window.terminal.appQuit(); break
      case 'fullscreen': try { document.documentElement.requestFullscreen?.() } catch { /* noop */ } break
      case 'copy': {
        const sel = term?.getSelection() || ''
        if (sel) void navigator.clipboard?.writeText(sel).catch(() => undefined)
        break
      }
      case 'paste':
        void navigator.clipboard?.readText().then((t) => { if (t && activeId >= 0) window.terminal.write(activeId, t) }).catch(() => undefined)
        break
      case 'select-all': term?.selectAll(); break
      case 'clear': {
        /* term 即 xterm 实例（TermHandle.term）——此前 term?.term.* 恒 undefined 静默吞错 */
        term?.write('\x1b[3J\x1b[H\x1b[2J\r\x1b[K')
        window.setTimeout(() => { term?.clear(); term?.scrollToBottom() }, 30)
        break
      }
      case 'split-row': splitCurrent('row'); break
      case 'split-col': splitCurrent('col'); break
      case 'close-pane': {
        const at = tabs.find((t) => t.ptyId === activeId)
        if (!at?.tree || collectLeaves(at.tree).length <= 1) { say('当前只有一个窗格（关闭会话请用 Ctrl+W）'); break }
        if (at.activePaneKey != null) closePane(at.activePaneKey)
        break
      }
      case 'toggle-sess': setSessOpen((v) => !v); break
      case 'search': setSearchOpen((v) => !v); break
      case 'mex': setMexOn((v) => { const n = !v; say(n ? '多路输入已开启：键入将同步到全部窗格' : '多路输入已关闭'); return n }); break
      case 'settings': setSettingsOpen(true); break
      case 'quick-connect': window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, bubbles: true })); break
      case 'charset:utf-8': case 'charset:gbk': {
        const cs = a.split(':')[1]
        if (activeLeafPty >= 100000 && activeLeafPty < 200000) {
          void window.terminal.sshSetCharset(activeLeafPty, cs)
          say(`终端编码已切换为 ${cs.toUpperCase()}`)
        } else say('终端编码仅对 SSH 会话生效')
        break
      }
      case 'new-profile': setSessMgr('ssh'); break
      case 'save-current': saveCurrentSession(); break
      case 'cmdk': window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, shiftKey: true, bubbles: true })); break
      case 'qc:vnc': setSessMgr('vnc'); break
      case 'qc:telnet': setSessMgr('telnet'); break
      case 'qc:serial': setSessMgr('serial'); break
      case 'ssh-reconnect': if (activeId >= 100000 && activeId < 200000) void window.terminal.sshReconnect(activeId); break
      case 'charset': {
        const st = document.querySelector('.sb-badge[title*="编码"]') as HTMLElement | null
        if (st) st.click()
        break
      }
      case 'diag:export': void window.terminal.diagExport({ logs: true, debug: true, sess: false, scrub: true }).catch(() => undefined); break
      case 'keys': togglePanel('keys'); break
      case 'open-runner': openRunner(); break
      case 'vault': setSettingsOpen(true); window.setTimeout(() => { window.dispatchEvent(new CustomEvent('pt-goto-zone', { detail: 'vault' })) }, 60); break
      case 'help:keys': setSettingsOpen(true); window.setTimeout(() => { window.dispatchEvent(new CustomEvent('pt-goto-zone', { detail: 'keys' })) }, 60); break
      case 'help:about': setSettingsOpen(true); window.setTimeout(() => { window.dispatchEvent(new CustomEvent('pt-goto-zone', { detail: 'about' })) }, 60); break
      default:
        if (a.startsWith('panel:')) togglePanel(a.slice(6) as PanelId)
    }
  }, [activeId, spawnTab, handleCloseTab, saveCurrentSession, togglePanel, openRunner])

  /* 当前活动 SSH（SFTP 目标） */
  const activeTab = tabs.find((t) => t.ptyId === activeId && t.kind === 'ssh' && t.alive)
  const sshId = activeTab ? activeTab.ptyId : tabs.find((t) => t.kind === 'ssh' && t.alive)?.ptyId ?? null
  const sshHost = activeTab ? activeTab.host : tabs.find((t) => t.kind === 'ssh' && t.alive)?.host
  /* 全部活动 SSH 会话（SFTP 会话选择器用） */
  const sshSessions = tabs.filter((t) => t.kind === 'ssh' && t.alive && t.host).map((t) => ({ ptyId: t.ptyId, host: t.host || '' }))

  return (
    <div className={`app-shell${schemeOf(settings.accent).dark ? ' dark' : ''}`} data-accent={settings.accent || 'graphite'}>
      <MenuBar onAction={handleMenuAction} />
      <TabBar tabs={tabs} activeId={activeId} onSelect={setActiveId} onClose={handleCloseTab} runner={runnerSummary} runnerFailed={runnerFailed}
        onNew={(shell) => void spawnTab(shell)}
        shells={Array.from(new Set(['zsh', 'sh', settings.defaultShell || 'zsh', ...(settings.customShells || [])]))}
        onQuickConnect={handleQuickConnect}
        onRename={renameSession}
        sessOpen={sessOpen} onToggleSess={() => setSessOpen(!sessOpen)} />
      <div className="workspace">
        <SessionSidebar open={sessOpen} online={onlineSessions} rev={sessRev}
          onConnectProfile={connectProfile}
          onSaveCurrent={saveCurrentSession}
          onNewProfile={() => setSessMgr('ssh')}
          onOpenPanel={(panel, profile) => {
            setActivePanel(panel as PanelId)
            /* SFTP：自动以该档案打开面板（面板会从 sshSessions 找到对应会话） */
            /* FTP：TODO 自动连接（等签名修好后实现） */
            /* FWD：TODO 自动应用规则（等签名修好后实现） */
          }}
          onDeleteProfile={deleteProfile} />
        <div className="term-area">
          {tabs.map((t) => {
            if (t.view) {
              const v = t.view
              return (
                /* 视图自己要滚动（Runner 工作台），所以这里除 flex: 1 之外还要允许自己收缩 */
                <div key={t.ptyId} style={{ display: t.ptyId === activeId ? 'flex' : 'none', flex: 1, minWidth: 0, minHeight: 0 }}>
                  {v.kind === 'runner'
                    ? <RunnerWorkspace active={t.ptyId === activeId} settingsRequest={runnerSettingsRequest} onSummary={setRunnerSummary} />
                    : v.kind === 'vnc'
                    ? <VncView host={v.host} port={v.port} wsPort={v.wsPort} bridgeId={v.bridgeId} onClose={() => closeTab(t.ptyId)} />
                    : <RdpView host={v.host} port={v.port} username={v.username} onClose={() => closeTab(t.ptyId)} />}
                </div>
              )
            }
            return null
          })}
          {tabs.filter((t) => !t.view && t.tree).map((t) => (
            <div key={t.ptyId} style={{ display: t.ptyId === activeId ? 'flex' : 'none', flex: 1, minHeight: 0 }}>
              <SplitView
                tree={t.tree!}
                activeKey={t.activePaneKey ?? (t.tree!.kind === 'leaf' ? t.tree!.key : collectLeaves(t.tree!)[0]?.key ?? 1)}
                onActivate={(k) => setTabs((ts) => ts.map((x) => x.ptyId === t.ptyId ? { ...x, activePaneKey: k } : x))}
                onClosePane={closePane}
                onSplit={splitCurrent}
                onPaneAction={paneAction}
                paneTitleOf={(pid) => sessionNames.current.get(pid) || '终端'}
                sessions={tabs.filter((t) => !t.view && t.ptyId > 0).flatMap((t) => t.tree ? collectLeaves(t.tree).filter((l) => l.ptyId != null && l.ptyId > 0).map((l) => ({ ptyId: l.ptyId as number, title: sessionNames.current.get(l.ptyId as number) || t.title })) : [{ ptyId: t.ptyId, title: sessionNames.current.get(t.ptyId) || t.title }])}
                onSwapPane={swapPane}
                onRenameSession={renameSession}
                onRatio={setPaneRatio}
                register={register}
                onWrite={handleTermWrite}
                fontSize={settings.fontSize} lineHeight={settings.lineHeight} cursorBlink={settings.cursorBlink}
                scrollback={settings.scrollback} theme={settings.theme} termFont={settings.termFont} accent={settings.accent || 'graphite'}
                searchOpen={searchOpen}
                onSearchClose={() => setSearchOpen(false)}
              />
            </div>
          ))}
          {tabs.filter((t) => !t.view && !t.tree).map((t) => (
            <TermView key={t.ptyId} ptyId={t.ptyId} active={t.ptyId === activeId}
              searchOpen={searchOpen && t.ptyId === activeId}
              onSearchClose={() => setSearchOpen(false)}
              onWrite={handleTermWrite}
              fontSize={settings.fontSize} lineHeight={settings.lineHeight} cursorBlink={settings.cursorBlink} scrollback={settings.scrollback} theme={settings.theme} termFont={settings.termFont} accent={settings.accent || 'graphite'}
              onExit={() => undefined} register={register} />
          ))}
          {tabs.length === 0 && (
            <div className="empty-state">
              <Plus size={32} strokeWidth={1} color="var(--text-muted)" />
              <div className="empty-state-text">Ctrl+Shift+T 新建终端</div>
              <div className="empty-state-hint">或使用快速连接栏 Ctrl+L</div>
              <button className="dlg-btn" style={{ marginTop: 14 }} onClick={() => setSessMgr('ssh')}>新建连接…</button>
            </div>
          )}
        </div>
        {/* 面板浮层层：所有工具面板覆盖在终端上方，终端零 resize */}
        <div className="panel-overlay">
          {/* 热切换面板：SFTP/FTP 常驻挂载，display 控制可见性——切换不断链路 */}
          <div style={activePanel === 'sftp' ? undefined : { display: 'none' }}>
            <SftpPanel sshId={sshId} sshHost={sshHost} sshSessions={sshSessions} onClose={() => setActivePanel(null)} />
          </div>
          <div style={activePanel === 'ftp' ? undefined : { display: 'none' }}>
            <FtpPanel initial={ftpInitial} onClose={() => setActivePanel(null)} />
          </div>
          <PanelRouter activePanel={activePanel === 'sftp' || activePanel === 'ftp' ? null : activePanel} onClose={() => setActivePanel(null)} sshId={sshId} sshHost={sshHost} sshSessions={sshSessions}
            onOpenHueShell={openHueShell} activeTabId={activeId} />
        </div>
        <ToolRail activePanel={activePanel} onToggle={togglePanel} onSettings={() => setSettingsOpen(true)}
          runnerActive={activeId === RUNNER_TAB_ID} onOpenRunner={() => openRunner()} />
      </div>
      {/* Quake 下拉终端（B7）——已按用户决定下线（ENABLE_QUAKE） */}
      {ENABLE_QUAKE && (
        <div className={'quake' + (quakeOpen ? ' open' : '')}>
          <div className="quake-bar">
            <span className="quake-title">▊ Quake 终端</span>
            <span className="split-grow" />
            <span className="quake-hint">F2 收起</span>
            <button className="split-btn close" onClick={() => setQuakeOpen(false)}>✕</button>
          </div>
          <div className="quake-body">
            {quakePty !== null && (
              <TermView
                key={quakePty}
                ptyId={quakePty}
                active={quakeOpen}
                searchOpen={false}
                onSearchClose={() => undefined}
                onWrite={handleTermWrite}
                fontSize={settings.fontSize} lineHeight={settings.lineHeight} cursorBlink={settings.cursorBlink}
                scrollback={settings.scrollback} theme={settings.theme} termFont={settings.termFont} accent={settings.accent || 'graphite'}
                onExit={() => undefined} register={register}
              />
            )}
            {quakePty === null && quakeOpen && <div className="empty-state"><span style={{ fontSize: 11, color: 'var(--text-muted)' }}>终端启动中…</span></div>}
          </div>
        </div>
      )}
      {menuToast && (
        <div style={{
          position: 'fixed', top: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 1450,
          background: 'var(--surface-raised)', border: '1px solid var(--border-default)',
          borderRadius: 8, padding: '7px 14px', fontSize: 10.5, color: 'var(--text-primary)',
          boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
        }}>{menuToast}</div>
      )}
      {snapToast && (
        <div style={{
          position: 'fixed', top: 40, right: 12, zIndex: 1400,
          background: 'var(--surface-raised)', border: '1px solid var(--border-default)',
          borderRadius: 10, padding: '8px 14px', fontSize: 10.5, color: 'var(--text-primary)',
          boxShadow: '0 4px 16px rgba(0,0,0,0.16)', maxWidth: 360,
        }}>{snapToast}</div>
      )}
      {ctxMenu && (
        <div
          className="menubar-dropdown"
          style={{ position: 'fixed', left: ctxMenu.x, top: ctxMenu.y, zIndex: 1600, minWidth: 160 }}
        >
          <div className="menubar-menu-item" onClick={() => { handleMenuAction('copy'); setCtxMenu(null) }}>复制选中</div>
          <div className="menubar-menu-item" onClick={() => { handleMenuAction('paste'); setCtxMenu(null) }}>粘贴</div>
          <div className="menubar-menu-item" onClick={() => { handleMenuAction('select-all'); setCtxMenu(null) }}>全选</div>
          <div className="menubar-menu-sep" />
          <div className="menubar-menu-item" onClick={() => { handleMenuAction('search'); setCtxMenu(null) }}>搜索…</div>
          <div className="menubar-menu-item" onClick={() => { handleMenuAction('clear'); setCtxMenu(null) }}>清屏</div>
          <div className="menubar-menu-sep" />
          <div className="menubar-menu-item" onClick={() => { handleMenuAction('panel:sftp'); setCtxMenu(null) }}>SFTP 文件…</div>
          <div className="menubar-menu-item" onClick={() => { handleMenuAction('panel:sesslog'); setCtxMenu(null) }}>录制…</div>
        </div>
      )}
      <StatusBar tabs={tabs} activeId={activeId} mexOn={mexOn} onToggleMex={() => setMexOn((v) => !v)} onSettings={() => setSettingsOpen(true)} sshStates={sshStates} onReconnect={reconnectSsh}
        runner={runnerSummary} onOpenRunner={() => openRunner()} />
      {ENABLE_CMDK && <CommandPalette open={cmdkOpen} entries={cmdEntries} onClose={() => setCmdkOpen(false)} />}
      {zmHint && (
        <div style={{
          position: 'fixed', bottom: 30, left: '50%', transform: 'translateX(-50%)',
          zIndex: 1500, display: 'flex', alignItems: 'center', gap: 10,
          background: 'var(--surface-raised)', border: '1px solid var(--border-default)',
          borderRadius: 10, padding: '8px 14px', boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
        }}>
          <span style={{ fontSize: 11, color: 'var(--text-primary)' }}>
            ZMODEM {zmHint.dir === 'rz' ? '接收中（远端发送文件）' : '发送请求（远端要拉文件）'}
          </span>
          <button
            onClick={() => {
              /* 取笔记清单（≤5 个，zm:send 上限）真实发送——此前传空数组必得 no readable files */
              void window.terminal.fileListNotes().then((r) => {
                const names = ((r.files || []).map((f) => f.name)).slice(0, 5)
                setZmHint(null)
                if (!names.length) { void askNotice(setAsk, { title: '笔记目录为空', body: '请先在「笔记」面板创建要发送的文件。' }); return }
                void window.terminal.zmSend(zmHint.ptyId, 'notes', names)
              }).catch(() => setZmHint(null))
            }}
            style={{ height: 24, padding: '0 10px', borderRadius: 6, border: 'none', background: 'var(--primary-default)', color: '#fff', fontSize: 10, cursor: 'pointer' }}
          >
            发送笔记文件
          </button>
          <button onClick={() => setZmHint(null)} className="dlg-btn" style={{ height: 24, padding: '0 10px', fontSize: 10 }}>忽略</button>
        </div>
      )}
      {/* 首次连接时这个确认框和 SSH 密码框同时打开。两个都是原生 <dialog>，后打开的这个在上面。
          按 Esc、点关闭按钮、点「取消」都按「不信任」应答；点遮罩不作应答 */}
      {hostkeyReq && (
        <Dialog title="确认主机密钥" width={480} dismiss="none"
          onClose={() => { window.terminal.sshHostkeyAnswer(hostkeyReq.reqId, false); setHostkeyReq(null) }}
          onSubmit={() => { window.terminal.sshHostkeyAnswer(hostkeyReq.reqId, true); setHostkeyReq(null) }}>
          <div className="dlg-body">
            <p className="dlg-text">首次连接 <span className="dlg-mono">{hostkeyReq.host}:{hostkeyReq.port}</span>。请核对下面的密钥指纹，与主机管理员提供的不一致时不要继续。</p>
            <div className="dlg-field">
              <span className="dlg-label">SHA256 指纹</span>
              <code className="dlg-code">{hostkeyReq.fp}</code>
            </div>
          </div>
          <div className="dlg-actions">
            <button className="dlg-btn" type="button" onClick={() => { window.terminal.sshHostkeyAnswer(hostkeyReq.reqId, false); setHostkeyReq(null) }}>取消</button>
            <button className="dlg-btn primary" type="submit" data-autofocus="true">信任并连接</button>
          </div>
        </Dialog>
      )}
      {sshTarget && (
        <SshDialog target={sshTarget} name={sshTargetName} onConnect={handleSshConnect}
          onCancel={() => { sshAttemptSeq.current += 1; pendingSaveDraft.current = null; sshJump.current = undefined; setSshConnecting(false); setSshTarget(null) }}
          connecting={sshConnecting} waitingHostkey={hostkeyReq !== null} error={sshError} />
      )}
      {jumpAsk && (
        <JumpDialog targetName={jumpAsk.targetName} jump={jumpAsk.jump}
          onConnect={(password) => jumpAsk.resolve(password)}
          onDirect={() => jumpAsk.resolve('direct')}
          onCancel={() => jumpAsk.resolve('cancel')} />
      )}
      {ask && (
        <AskDialog ask={ask} onDone={(v) => { ask.resolve(v); setAsk(null) }} />
      )}
      {sessMgr && (
        <SessionManager
          initialProto={sessMgr}
          profiles={smProfiles}
          onConnect={(d) => handleSessMgr(d, 'connect')}
          onSave={(d) => handleSessMgr(d, 'save')}
          onCancel={() => setSessMgr(null)} />
      )}
      {settingsOpen && (
        <SettingsCenter settings={settings} onSave={saveSettings} onClose={() => setSettingsOpen(false)}
          onOpenRunner={(opts) => { setSettingsOpen(false); openRunner(opts) }} />
      )}
    </div>
  )
}
