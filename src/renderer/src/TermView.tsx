/* TermView — xterm.js 终端窗格（PolarisTerm token 主题 + 搜索条） */

import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { ChevronUp, ChevronDown, X } from 'lucide-react'

export interface TermHandle {
  term: Terminal
  fit: FitAddon
  search: SearchAddon
}

/* xterm 的 Terminal 类型没有公开 _core；调整大小时从这里读取单元格的尺寸 */
type TerminalWithCore = Terminal & { _core: { _renderService: { dimensions: { actualCellWidth: number; actualCellHeight: number } } } }

interface Props {
  ptyId: number
  active: boolean
  searchOpen: boolean
  onSearchClose: () => void
  /* 输入出口：多路输入开启时由 App 层改写目标（默认写回本 PTY） */
  onWrite?: (ptyId: number, data: string) => void
  fontSize?: number
  lineHeight?: number
  cursorBlink?: boolean
  scrollback?: number
  theme?: 'dark' | 'light'
  termFont?: string
  accent?: string
  onExit: (id: number, code: number) => void
  register: (id: number, h: TermHandle, isNew?: boolean) => void
  paneTitle?: string
  sessions?: Array<{ ptyId: number; title: string }>
  onSwitchSession?: (targetPtyId: number) => void
  onRenameSession?: (ptyId: number) => void
}

/* ===== 终端实例池 =====
   分屏树结构变化（leaf→branch）会让 React unmount/remount TermView，
   若每次重建 xterm 会丢滚动历史；unmount 时 kill pty 更会级联杀掉整个
   tab（33 屏分屏首版实测：split 后两个 pty 双双 SIGHUP 退出）。
   池化后实例跨 remount 存活（VS Code 同款策略），pty 生命周期完全由
   App 层管理（closeTab/closePane/onExit → disposeTerm）。 */
interface PooledTerm { term: Terminal; fit: FitAddon; search: SearchAddon }
const termPool = new Map<number, PooledTerm>()

/* 缓冲区快照：ptyId → 终端文本（拆分时旧实例 dispose、新实例重放） */
const bufferSnapshots = new Map<number, string>()
function snapshotBuffer(term: Terminal): string {
  try {
    const buf = term.buffer.active
    const lines: string[] = []
    for (let i = 0; i < buf.length; i++) {
      const line = buf.getLine(i)
      if (line) lines.push(line.translateToString(true))
    }
    return lines.join('\r\n')
  } catch { return '' }
}

export function disposeTerm(ptyId: number): void {
  const p = termPool.get(ptyId)
  if (!p) return
  bufferSnapshots.set(ptyId, snapshotBuffer(p.term))
  termPool.delete(ptyId)
  try { p.term.dispose() } catch { /* 已销毁 */ }
}

/* 池内实例的输入出口：所有 TermView 共享同一 App 级 onWrite，取最新值 */
let pooledWrite: ((ptyId: number, data: string) => void) | undefined

/* 分屏同屏渲染：定期刷新池内全部 xterm 画布（ArkWeb 下非焦点 canvas 不自动重绘） */
if (typeof window !== 'undefined') {
  window.setInterval(() => {
    termPool.forEach((h) => {
      try { h.term.refresh(0, h.term.rows - 1) } catch { /* 过渡态 */ }
    })
  }, 200)
}

/* Campbell 主题 — 对接 PolarisTerm token（暗色优先） */
const THEME = {
  background: '#0B1120',        // surface-terminal (dark, slate)
  foreground: '#FAFAFA',        // text-primary (dark)
  cursor: '#A1A1AA',            // text-tertiary (dark)
  cursorAccent: '#0B1120',
  selectionBackground: '#272F42', // bg-muted (dark)
  black: '#0F172A',
  red: '#F87171',               // status-danger (dark)
  green: '#4ADE80',             // status-success (dark)
  yellow: '#FBBF24',            // status-warning
  blue: '#60A5FA',              // status-info (dark)
  magenta: '#C084FC',           // status-accent (dark)
  cyan: '#56B6C2',
  white: '#CBD5E1',
  brightBlack: '#64748B',       // text-muted (dark)
  brightRed: '#F87171',
  brightGreen: '#4ADE80',
  brightYellow: '#FBBF24',
  brightBlue: '#60A5FA',
  brightMagenta: '#C084FC',
  brightCyan: '#56B6C2',
  brightWhite: '#FAFAFA',
}

/* 方案终端底色/前景（配色方案 v3：终端画布随方案一体） */
const TERM_SCHEME: Record<string, { background?: string; foreground?: string; cursor?: string; cursorAccent?: string; selectionBackground?: string }> = {
  graphite: { background: '#0D0D0F', foreground: '#E4E4E7', cursor: '#A1A1AA', cursorAccent: '#0D0D0F', selectionBackground: '#3F3F46' },
  midnight: { background: '#0B1120', foreground: '#E2E8F0', cursor: '#94A3B8', cursorAccent: '#0B1120', selectionBackground: '#334155' },
  onedark: { background: '#21252B', foreground: '#ABB2BF', cursor: '#528BFF', cursorAccent: '#21252B', selectionBackground: '#3E4451' },
  dracula: { background: '#21222C', foreground: '#F8F8F2', cursor: '#BD93F9', cursorAccent: '#21222C', selectionBackground: '#44475A' },
  nord: { background: '#272C36', foreground: '#D8DEE9', cursor: '#88C0D0', cursorAccent: '#272C36', selectionBackground: '#434C5E' },
  solarized: { background: '#001E26', foreground: '#93A1A1', cursor: '#93A1A1', cursorAccent: '#001E26', selectionBackground: '#0B4A57' },
  light: { background: '#FFFFFF', foreground: '#18181B', cursor: '#52525B', cursorAccent: '#FFFFFF', selectionBackground: '#D4D4D8' },
}

/* 亮色终端配色（主题切换时使用） */
const THEME_LIGHT = {
  background: '#FFFFFF',
  foreground: '#18181B',
  cursor: '#52525B',
  cursorAccent: '#FFFFFF',
  selectionBackground: '#D4D4D8',
  black: '#18181B',
  red: '#DC2626',
  green: '#16A34A',
  yellow: '#B45309',
  blue: '#1D4ED8',
  magenta: '#7C3AED',
  cyan: '#0E7490',
  white: '#D4D4D8',
  brightBlack: '#71717A',
  brightRed: '#F87171',
  brightGreen: '#4ADE80',
  brightYellow: '#FBBF24',
  brightBlue: '#60A5FA',
  brightMagenta: '#C084FC',
  brightCyan: '#56B6C2',
  brightWhite: '#FAFAFA',
}


/* ===== 欢迎横幅（原版 A1 移植：块状 Logo + 系统信息） ===== */
let welcomedOnce = false
export function writeWelcomeBanner(term: { cols: number; rows: number; write: (d: string) => void }): void {
  if (welcomedOnce) return
  welcomedOnce = true
  const NL = '\r\n'
  const C = (code: string): string => String.fromCharCode(27) + '[' + code + 'm'
  /* Banner 整体：艺术字 + 版本 + 系统信息同一视觉块（统一 38;5;75 主色系与缩进，
     时间/CPU/内存不是散落的 shell 输出感，而是 logo 下的信息面板） */
  const K = C('38;5;75')            /* 信息主色（与 logo 渐变同系） */
  const D = C('38;5;245')           /* 信息次级（值） */
  const LOGO = [
    '\u2588\u2588\u2588\u2588\u2588\u2584  \u2584\u2584\u2584  \u2584\u2584     \u2584\u2584\u2584  \u2584\u2584\u2584\u2584  \u2584\u2584  \u2584\u2584\u2584\u2584 \u2588\u2588\u2588\u2588\u2588\u2588 \u2584\u2584\u2584\u2584\u2584 \u2584\u2584\u2584\u2584  \u2584\u2584   \u2584\u2584 ',
    '\u2588\u2588\u2584\u2584\u2588\u2580 \u2588\u2588\u2580\u2588\u2588 \u2588\u2588    \u2588\u2588\u2580\u2588\u2588 \u2588\u2588\u2584\u2588\u2584 \u2588\u2588 \u2588\u2588\u2588\u2584\u2584\u2584  \u2588\u2588   \u2588\u2588\u2584\u2584  \u2588\u2588\u2584\u2588\u2584 \u2588\u2588\u2580\u2584\u2580\u2588\u2588 ',
    '\u2588\u2588     \u2580\u2588\u2588\u2588\u2580 \u2588\u2588\u2584\u2584\u2584 \u2588\u2588\u2580\u2588\u2588 \u2588\u2588 \u2588\u2588 \u2588\u2588 \u2584\u2584\u2588\u2588\u2580   \u2588\u2588   \u2588\u2588\u2584\u2584\u2584 \u2588\u2588 \u2588\u2588 \u2588\u2588   \u2588\u2588',
  ]
  const cols = term.cols || 80
  const writeInfoBlock = (ver: string, info?: { greet: string; user: string; host: string; date: string; uptime: string; cores: number; load: string; mem: string }): void => {
    if (cols >= 68) {
      const grad = ['38;5;75', '38;5;68', '38;5;62']
      LOGO.forEach((line, idx) => {
        term.write(C(grad[idx] || '36') + line.replace(/ +$/, '') + C('0') + NL)
      })
    } else {
      term.write(C('1') + K + 'PolarisTerm' + C('0') + NL)
    }
    /* 版本行紧贴 logo（同为 banner 主色系，非散落输出） */
    term.write(K + '  v' + (ver || '') + '  \u00b7  AI 时代的全协议终端' + C('0') + NL)
    term.write(C('38;5;60') + '\u2500'.repeat(Math.min(cols - 2, 44)) + C('0') + NL)
    if (info) {
      term.write(K + '  ' + info.greet + '\uff0c' + C('0') + C('1') + info.user + C('0') + D + ' @ ' + info.host + C('0') + NL)
      term.write(K + '  ' + info.date + C('0') + D + '  up ' + info.uptime + ' \u00b7 ' + info.cores + ' \u6838 \u00b7 load ' + info.load + C('0') + NL)
      term.write(K + '  \u5185\u5b58 ' + C('0') + D + info.mem + C('0') + NL)
    } else {
      term.write(NL)
    }
    term.write(NL)
  }
  /* 版本与系统信息都就绪后一次性写入整块（避免分段输出把 banner 撕成两截） */
  const verP = window.__aitermVersion
    ? Promise.resolve(window.__aitermVersion)
    : window.terminal.appVersion().then((r) => { window.__aitermVersion = r.version; return r.version }).catch(() => '')
  const infoP = window.terminal.sysWelcome().catch(() => undefined)
  void Promise.all([verP, infoP]).then(([ver, info]) => {
    /* banner 就绪后先清掉先到的 shell 提示符再整块写入——艺术字+信息一体，无输出穿插感 */
    term.write('[3J[H[2J')
    writeInfoBlock(ver || '', info)
  })
}

export default function TermView({ ptyId, active, searchOpen, onSearchClose, onWrite, fontSize = 13, lineHeight = 1.25, cursorBlink = true, scrollback = 5000, theme = 'dark', termFont = 'JetBrains Mono', accent = 'graphite', onExit, register, paneTitle, sessions, onSwitchSession, onRenameSession }: Props): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const handleRef = useRef<TermHandle | null>(null)
  const [query, setQuery] = useState('')
  const [count, setCount] = useState('')

  /* 渲染期同步出口引用：onWrite 不在 effect 依赖里，开关类状态（多路输入）变化后
     effect 旧闭包会继续用过期 onWrite——mex 开了仍只写本 pty 的根因 */
  pooledWrite = onWrite
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let ro: ResizeObserver | null = null

    const init = (): void => {
      if (cancelled) return
      let h = termPool.get(ptyId)
      const isNew = h === undefined
      if (!h) {
        const term = new Terminal({
          fontFamily: `"${termFont}", "JetBrains Mono", "Cascadia Mono", Consolas, monospace`,
          fontSize,
          lineHeight,
          cursorBlink,
          cursorStyle: 'bar',
          allowProposedApi: true,
          theme: { ...(theme === 'light' ? THEME_LIGHT : THEME), ...(TERM_SCHEME[accent] || {}) },
          scrollback,
        })
        const fit = new FitAddon()
        const search = new SearchAddon()
        term.loadAddon(fit)
        term.loadAddon(search)
        term.open(host)
        term.onData((d) => {
          if (pooledWrite) pooledWrite(ptyId, d)
          else window.terminal.write(ptyId, d)
        })
        h = { term, fit, search }
        termPool.set(ptyId, h)
      } else {
        /* 池命中但渲染器已废（DOM 脱离后 xterm 内部渲染永久失效——.xterm-rows 始终 0×0）。
           方案：dispose 旧实例 → 取快照 → 新建全新 xterm → 重放内容 */
        const snapshot = bufferSnapshots.get(ptyId) || snapshotBuffer(h.term)
        try { h.term.dispose() } catch { /* 已废 */ }
        termPool.delete(ptyId)
        const term = new Terminal({
          fontFamily: `"${termFont}", "JetBrains Mono", "Cascadia Mono", Consolas, monospace`,
          fontSize,
          lineHeight,
          cursorBlink,
          cursorStyle: 'bar',
          allowProposedApi: true,
          theme: { ...(theme === 'light' ? THEME_LIGHT : THEME), ...(TERM_SCHEME[accent] || {}) },
          scrollback,
        })
        const fit = new FitAddon()
        const search = new SearchAddon()
        term.loadAddon(fit)
        term.loadAddon(search)
        term.open(host)
        term.onData((d) => {
          if (pooledWrite) pooledWrite(ptyId, d)
          else window.terminal.write(ptyId, d)
        })
        if (snapshot) term.write(snapshot + '\r\n')
        h = { term, fit, search }
        termPool.set(ptyId, h)
      }
      handleRef.current = h
      register(ptyId, h, isNew)

      /* resize 去抖 + 去重：只在 cols/rows 真正变化时才发 pty:resize → SIGWINCH，
         防止窗口/面板尺寸变化时 shell 频繁收到 SIGWINCH 导致提示符"自动回车" */
      const lastSent = { cols: 0, rows: 0 }
      const sendResize = (): void => {
        if (h!.term.cols !== lastSent.cols || h!.term.rows !== lastSent.rows) {
          lastSent.cols = h!.term.cols
          lastSent.rows = h!.term.rows
          void window.terminal.resize(ptyId, h!.term.cols, h!.term.rows)
        }
      }
      let resizeTimer = 0
      const debouncedFit = (): void => {
        if (resizeTimer) window.clearTimeout(resizeTimer)
        resizeTimer = window.setTimeout(() => {
          resizeTimer = 0
          if (cancelled) return
          try { h!.fit.fit(); sendResize() } catch { /* 过渡态 */ }
        }, 120)
      }

      requestAnimationFrame(() => {
        if (cancelled) return
        try {
          h!.fit.fit()
          sendResize()
        } catch { /* 首帧尺寸为 0 时跳过 */ }
      })

      ro = new ResizeObserver(() => debouncedFit())
      ro.observe(host)
      /* 分屏关闭后剩余窗格可能需要下一帧才拿到新尺寸——轮询兜底（去重版） */
      const resizeCheck = window.setInterval(() => {
        if (cancelled) { window.clearInterval(resizeCheck); return }
        try {
          const r = host.getBoundingClientRect()
          if (r.width > 0 && r.height > 0) {
            const needCols = Math.max(1, Math.floor(r.width / (h!.term as TerminalWithCore)._core._renderService.dimensions.actualCellWidth))
            const needRows = Math.max(1, Math.floor(r.height / (h!.term as TerminalWithCore)._core._renderService.dimensions.actualCellHeight))
            if (needCols !== h!.term.cols || needRows !== h!.term.rows) {
              h!.fit.fit()
              sendResize()
            }
          }
        } catch { /* 未初始化 */ }
      }, 500)
    }

    /* 0 尺寸 host 上 term.open 会造成渲染层永久坏死（分屏新 pane 空白根因：
       open 后 fit 持续 throw 被 catch 吞，数据流入缓冲区但永不重绘——
       2026-10-28 真机截图实锤）。等 host 拿到非零尺寸再初始化，2s 兜底强启 */
    const rect = host.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      init()
      return () => {
        cancelled = true
        ro?.disconnect()
        /* 不 kill、不 dispose：实例留在池中，pty 结束时由 App 调 disposeTerm */
      }
    }
    const t0 = Date.now()
    const poll = window.setInterval(() => {
      if (cancelled) { window.clearInterval(poll); return }
      const r = host.getBoundingClientRect()
      if ((r.width > 0 && r.height > 0) || Date.now() - t0 > 2000) {
        window.clearInterval(poll)
        init()
      }
    }, 100)
    return () => {
      cancelled = true
      window.clearInterval(poll)
      ro?.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ptyId])

  useEffect(() => {
    if (active) handleRef.current?.fit.fit()
    /* 分屏同屏渲染：无论是否焦点，都确保本窗格画布重绘（ArkWeb canvas 焦点外不自动重绘） */
    try { handleRef.current?.term.refresh(0, (handleRef.current?.term.rows ?? 1) - 1) } catch { /* 未初始化 */ }
  }, [active])



  /* 设置热更新：字号/行距/闪烁变化时应用并重排 */
  useEffect(() => {
    const h = handleRef.current
    if (!h) return
    h.term.options.fontSize = fontSize
    h.term.options.lineHeight = lineHeight
    h.term.options.cursorBlink = cursorBlink
    h.term.options.scrollback = scrollback
    h.term.options.theme = { ...(theme === 'light' ? THEME_LIGHT : THEME), ...(TERM_SCHEME[accent] || {}) }
    h.term.options.fontFamily = `"${termFont}", "JetBrains Mono", "Cascadia Mono", Consolas, monospace`
    try { h.fit.fit() } catch { /* 未挂载时忽略 */ }
  }, [fontSize, lineHeight, cursorBlink, scrollback, theme, termFont])

  /* 搜索：query 变化即查找下一个（从视口顶部起） */
  useEffect(() => {
    const h = handleRef.current
    if (!searchOpen || !h || !query) { setCount(''); return }
    const found = h.search.findNext(query, { decorations: { matchBackground: '#2f5fd0', matchBorder: '#7aa5f2', matchOverviewRuler: '#2f5fd0', activeMatchBackground: '#f08c1e', activeMatchBorder: '#ffd39b', activeMatchColorOverviewRuler: '#f08c1e' } })
    setCount(found ? '' : '无匹配')
  }, [query, searchOpen])

  const doSearch = (dir: 'next' | 'prev'): void => {
    const h = handleRef.current
    if (!h || !query) return
    if (dir === 'next') h.search.findNext(query, { decorations: { matchBackground: '#2f5fd0', matchBorder: '#7aa5f2', matchOverviewRuler: '#2f5fd0', activeMatchBackground: '#f08c1e', activeMatchBorder: '#ffd39b', activeMatchColorOverviewRuler: '#f08c1e' } })
    else h.search.findPrevious(query)
  }

  return (
    <div className="term-pane" style={{ display: 'flex', flex: 1, position: 'relative' }}>
      {active && searchOpen && (
        <div className="term-search">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') doSearch(e.shiftKey ? 'prev' : 'next')
              if (e.key === 'Escape') onSearchClose()
            }}
            placeholder="搜索…"
            spellCheck={false}
          />
          <span className="term-search-count">{count}</span>
          <button className="term-search-btn" title="上一个 (Shift+Enter)" onClick={() => doSearch('prev')}><ChevronUp size={12} /></button>
          <button className="term-search-btn" title="下一个 (Enter)" onClick={() => doSearch('next')}><ChevronDown size={12} /></button>
          <button className="term-search-btn" title="关闭 (Esc)" onClick={onSearchClose}><X size={12} /></button>
        </div>
      )}
      <div className="term-pane-header">
        <span className={`pane-dot${active ? ' on' : ''}`} />
        <span className="pane-title" title={paneTitle || '终端'}
          onDoubleClick={() => { if (ptyId > 0) onRenameSession?.(ptyId) }}>{paneTitle || '终端'}</span>
        {sessions && sessions.length > 1 && onSwitchSession && (
          <PaneSessionMenu sessions={sessions} currentPty={ptyId} onPick={onSwitchSession} />
        )}
      </div>
      <div className="term-pane-body">
        <div ref={hostRef} className="term-host" />
      </div>
    </div>
  )
}


/* 窗格会话切换：▾ 列出其他已开会话，点击与本窗格互换 */
function PaneSessionMenu({ sessions, currentPty, onPick }: {
  sessions: Array<{ ptyId: number; title: string }>; currentPty: number; onPick: (ptyId: number) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <span className="pane-sess-btn" title="切换本窗格显示的会话" onClick={() => setOpen((v) => !v)}>▾</span>
      {open && (
        <>
          <span style={{ position: 'fixed', inset: 0, zIndex: 90 }} onClick={() => setOpen(false)} />
          <div className="menubar-dropdown" style={{ position: 'absolute', top: '100%', left: 0, zIndex: 100, minWidth: 150 }}>
            {sessions.filter((x) => x.ptyId !== currentPty).map((x) => (
              <div key={x.ptyId} className="menubar-menu-item" onClick={() => { setOpen(false); onPick(x.ptyId) }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>{x.title}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </span>
  )
}
