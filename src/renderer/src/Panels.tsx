/* 右侧面板框架 + AI Agent / 网络工具 / 开发环境 / 插件 面板（互斥体系）
   所有 preload 调用走 window.terminal.*（单一 contextBridge 全局） */

import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Bot, Send, X, Settings, Plus, Loader2,
  Server, Wrench, Puzzle, Check,
} from 'lucide-react'
import SftpPanel from './SftpPanel'
import HuePanel from './HuePanel'
import FtpPanel from './FtpPanel'
import SessLogPanel from './SessLogPanel'
import FwdPanel from './FwdPanel'
import KeysPanel from './KeysPanel'
import NotesPanel from './NotesPanel'
import DevEnvPanel from './DevEnvPanel'
import { AcpPermissionDialog } from './AcpPermissionDialog'
import type { PermissionDetail, PermissionOption } from './acpPermission'

/* ===== 面板类型 ===== */
export type PanelId = 'ai' | 'sftp' | 'ftp' | 'network' | 'hue' | 'sesslog' | 'fwd' | 'appd' | 'devenv' | 'plugin' | 'keys' | 'notes' | null

/* ===== 通用面板容器 ===== */
interface PanelProps {
  title: string
  children: React.ReactNode
  onClose: () => void
  width?: number
}

export function Panel({ title, children, onClose, width = 400 }: PanelProps): JSX.Element {
  return (
    <div className="panel" style={{ width }}>
      <div className="panel-head">
        <span className="panel-title">{title}</span>
        <div className="menubar-ctrl" onClick={onClose} style={{ width: 22, height: 22 }}>
          <X size={12} strokeWidth={1.5} />
        </div>
      </div>
      <div className="panel-body">{children}</div>
    </div>
  )
}

/* ===== ACP 接入面板（Agent Connection Protocol：acpStart → sessionNew → prompt → update 事件流
   + 权限请求弹窗 + 模式/模型切换 + Agent 档案管理） ===== */
interface AgentMessage {
  role: 'user' | 'assistant' | 'thought'
  content: string
  timestamp: number
}

interface AgentSession {
  id: string            // UI id
  acpSession: string    // ACP sessionId（空=尚未建）
  name: string
  messages: AgentMessage[]
  busy: boolean
}

type AcpUpdate = { sessionUpdate?: string; content?: { type?: string; text?: string } }

/* 一个等待用户应答的 Agent 权限请求 */
type PermissionRequest = { reqId: number; options: PermissionOption[]; detail?: PermissionDetail }

export function AIPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [handleId, setHandleId] = useState('')
  const [profileName, setProfileName] = useState('echo')
  const [acpErr, setAcpErr] = useState('')
  /* 正在显示的权限请求；其余到达的请求在 permQueue 里排队，答完一个再显示下一个 */
  const [permReq, setPermReq] = useState<PermissionRequest | null>(null)
  const permQueue = useRef<PermissionRequest[]>([])
  const [mode, setMode] = useState('default')
  const [agentProfiles, setAgentProfiles] = useState<Array<{ id: string; name: string }>>([])
  const [sessions, setSessions] = useState<AgentSession[]>([
    { id: 's1', acpSession: '', name: '新会话', messages: [], busy: false },
  ])
  const [activeSession, setActiveSession] = useState('s1')
  const [input, setInput] = useState('')
  const messagesRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef('')
  handleRef.current = handleId
  const sessionsRef = useRef(sessions)
  sessionsRef.current = sessions

  /* 启动 agent + 新建首个 ACP 会话 */
  useEffect(() => {
    let dead = false
    void (async () => {
      try {
        const h = await window.terminal.acpStart()
        if (dead) return
        handleRef.current = h.handleId
        setHandleId(h.handleId)
        setProfileName(h.profileName)
        const s = await window.terminal.acpSessionNew(h.handleId, '.')
        if (dead) return
        setSessions((ss) => ss.map((x) => (x.id === 's1' ? { ...x, acpSession: s.sessionId } : x)))
      } catch (e) {
        setAcpErr((e as Error).message)
      }
    })()
    const offU = window.terminal.onAcpUpdate((hid, _sid, update) => {
      if (hid !== handleRef.current) return
      const u = (update || {}) as AcpUpdate
      const text = u.content?.text || ''
      const isMsg = u.sessionUpdate === 'agent_message_chunk'
      const isThought = u.sessionUpdate === 'agent_thought_chunk'
      if (!text || (!isMsg && !isThought)) return
      setSessions((ss) => ss.map((s) => {
        if (s.id !== activeRef.current) return s
        const role: AgentMessage['role'] = isThought ? 'thought' : 'assistant'
        const last = s.messages[s.messages.length - 1]
        /* 流式拼接：最后一条同角色未完结则续写 */
        if (last && last.role === role) {
          return { ...s, messages: [...s.messages.slice(0, -1), { ...last, content: last.content + text }] }
        }
        return { ...s, messages: [...s.messages, { role, content: text, timestamp: Date.now() }] }
      }))
    })
    const offExit = window.terminal.onAcpExit(() => {
      setHandleId('')
      setAcpErr('ACP 连接已断开')
      /* Agent 已退出，等待应答的权限请求不会再有结果 */
      permQueue.current = []
      setPermReq(null)
    })
    const offPerm = window.terminal.onAcpPermission?.((_h, reqId, _question, options, detail) => {
      const req: PermissionRequest = { reqId, options, detail }
      permQueue.current.push(req)
      /* 没有正在显示的请求时显示这一个，否则留在队列里 */
      setPermReq((cur) => cur ?? req)
    })
    const offStop = window.terminal.onAcpStop?.((_h, _sid, reason) => {
      setSessions((ss) => ss.map((x) => ({ ...x, busy: false })))
      if (reason) console.log('[acp] stop:', reason)
    })
    void window.terminal.agentsList().then((arr) => {
      setAgentProfiles((arr as Array<{ id: string; name: string }>).map((a) => ({ id: String(a.id), name: String(a.name) })))
    }).catch(() => undefined)
    return () => { dead = true; offU(); offExit(); offPerm?.(); offStop?.() }
  }, [])

  const activeRef = useRef(activeSession)
  activeRef.current = activeSession

  const currentSession = sessions.find((s) => s.id === activeSession)

  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight
    }
  }, [currentSession?.messages.length, currentSession?.messages[currentSession.messages.length - 1]?.content.length])

  /* 应答正在显示的权限请求（队列的第一个），然后显示下一个 */
  const answerPermission = useCallback((optionId: string): void => {
    const cur = permQueue.current[0]
    if (!cur) return
    window.terminal.acpPermissionResponse(handleRef.current, cur.reqId, optionId)
    permQueue.current.shift()
    setPermReq(permQueue.current[0] ?? null)
  }, [])

  const sendMessage = useCallback((): void => {
    const text = input.trim()
    const s = sessionsRef.current.find((x) => x.id === activeRef.current)
    if (!text || !s || s.busy || !handleRef.current || !s.acpSession) return
    setSessions((ss) => ss.map((x) => (x.id === s.id ? { ...x, messages: [...x.messages, { role: 'user', content: text, timestamp: Date.now() }], busy: true } : x)))
    setInput('')
    void window.terminal.acpPrompt(handleRef.current, s.acpSession, text)
      .catch((e: Error) => {
        setSessions((ss) => ss.map((x) => (x.id === s.id ? { ...x, messages: [...x.messages, { role: 'thought', content: '✗ ' + e.message, timestamp: Date.now() }] } : x)))
      })
      .finally(() => {
        setSessions((ss) => ss.map((x) => (x.id === s.id ? { ...x, busy: false } : x)))
      })
  }, [input])

  const newSession = useCallback((): void => {
    const id = `s${Date.now()}`
    if (!handleRef.current) {
      setSessions((ss) => [...ss, { id, acpSession: '', name: `会话 ${ss.length + 1}`, messages: [], busy: false }])
      setActiveSession(id)
      return
    }
    void window.terminal.acpSessionNew(handleRef.current, '.').then((r) => {
      setSessions((ss) => [...ss, { id, acpSession: r.sessionId, name: `会话 ${ss.length + 1}`, messages: [], busy: false }])
      setActiveSession(id)
    }).catch((e: Error) => setAcpErr(e.message))
  }, [])

  const connected = !!handleId

  return (
    <div className="panel" style={{ width: 420, display: 'flex', flexDirection: 'column' }}>
      {/* 头部 */}
      <div className="panel-head" style={{ padding: '0 12px', height: 36 }}>
        <Bot size={14} strokeWidth={1.5} color={connected ? 'var(--status-info)' : 'var(--status-warning)'} />
        <span className="panel-title" style={{ fontSize: 12 }}>ACP 接入</span>
        <span style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
          {connected ? `${profileName} · ACP` : acpErr ? '未连接' : '连接中…'}
        </span>
        <div style={{ flex: 1 }} />
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="ACP 连接管理">
          <Settings size={11} strokeWidth={1.5} />
        </div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}>
          <X size={12} strokeWidth={1.5} />
        </div>
      </div>

      {/* 会话页签 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderBottom: '1px solid var(--border-subtle)', overflowX: 'auto' }}>
        {sessions.map((s) => (
          <div
            key={s.id}
            onClick={() => setActiveSession(s.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 4,
              padding: '2px 8px', borderRadius: 6, fontSize: 10,
              cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
              background: s.id === activeSession ? 'var(--bg-muted)' : 'transparent',
              color: s.id === activeSession ? 'var(--text-primary)' : 'var(--text-tertiary)',
            }}
          >
            {s.busy ? <Loader2 size={9} className="animate-spin" /> : <span style={{ width: 4, height: 4, borderRadius: '50%', background: s.acpSession ? 'var(--status-success)' : 'var(--text-muted)' }} />}
            {s.name}
            {sessions.length > 1 && (
              <span onClick={(e) => { e.stopPropagation(); setSessions((ss) => ss.filter((x) => x.id !== s.id)) }} style={{ marginLeft: 2, opacity: 0.5 }}>
                <X size={8} />
              </span>
            )}
          </div>
        ))}
        <div onClick={newSession} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: 4, cursor: 'pointer', color: 'var(--text-muted)' }}>
          <Plus size={10} />
        </div>
      </div>

      {/* 消息流 */}
      <div ref={messagesRef} style={{ flex: 1, overflowY: 'auto', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {acpErr && (
          <div style={{ padding: '6px 10px', background: 'var(--status-danger-soft)', borderRadius: 6, fontSize: 10, color: 'var(--status-danger)' }}>
            {acpErr}
          </div>
        )}
        {currentSession?.messages.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '40px 0', color: 'var(--text-muted)' }}>
            <Bot size={24} strokeWidth={1} opacity={0.4} />
            <span style={{ fontSize: 10 }}>向 ACP 会话发送…</span>
            <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>Shift+Enter 换行 · Enter 发送{connected ? '' : '（等待 Agent 启动）'}</span>
          </div>
        )}
        {currentSession?.messages.map((msg, i) => msg.role === 'thought' ? (
          <div key={i} style={{ fontSize: 9.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', padding: '2px 6px', borderLeft: '2px solid var(--border-default)', whiteSpace: 'pre-wrap' }}>
            {msg.content}
          </div>
        ) : (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{
              maxWidth: '85%', padding: '6px 10px', borderRadius: msg.role === 'user' ? '10px 10px 2px 10px' : '10px 10px 10px 2px',
              background: msg.role === 'user' ? 'var(--primary-default)' : 'var(--bg-muted)',
              color: msg.role === 'user' ? 'var(--primary-foreground)' : 'var(--text-primary)',
              fontSize: 11, lineHeight: 1.5, whiteSpace: 'pre-wrap',
              fontFamily: msg.role === 'assistant' ? 'var(--font-mono)' : 'var(--font-ui)',
            }}>
              {msg.content}
            </div>
          </div>
        ))}
      </div>

      {/* Agent 权限请求：原生 <dialog>，显示在所有面板之上；应答只来自用户点的那个按钮。
          应答后显示队列里的下一个；按请求的编号重建对话框，「本次会话不再询问」不会带到下一个请求上 */}
      {permReq && (
        <AcpPermissionDialog key={permReq.reqId} detail={permReq.detail} options={permReq.options}
          onAnswer={(optionId) => { answerPermission(optionId) }} />
      )}

      {/* 输入区 */}
      <div style={{ padding: '8px 10px', borderTop: '1px solid var(--border-subtle)' }}>
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 6,
          background: 'var(--bg-muted)', borderRadius: 10, padding: '8px 10px',
          border: '1px solid var(--border-subtle)',
        }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                sendMessage()
              }
            }}
            placeholder="向 ACP 会话发送…（Shift+Enter 换行）"
            rows={2}
            style={{
              width: '100%', resize: 'none', border: 'none', outline: 'none',
              background: 'transparent', color: 'var(--text-primary)',
              fontSize: 11, fontFamily: 'var(--font-ui)', lineHeight: 1.4,
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>上下文窗口</span>
            <select
              value={mode}
              onChange={(e) => { const v = e.target.value; setMode(v); if (handleId && currentSession) void window.terminal.acpSetMode(handleId, currentSession.acpSession, v) }}
              style={{ fontSize: 10, height: 24, minHeight: 0, minWidth: 90 }}
            >
              <option value="default">default</option>
              <option value="plan">plan</option>
              <option value="act">act</option>
            </select>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{profileName}</span>
            <div style={{ flex: 1 }} />
            <button
              onClick={sendMessage}
              disabled={!input.trim() || currentSession?.busy || !currentSession?.acpSession}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                height: 24, padding: '0 10px', borderRadius: 6, border: 'none',
                background: input.trim() && !currentSession?.busy && currentSession?.acpSession ? 'var(--primary-default)' : 'var(--text-muted)',
                color: 'var(--primary-foreground)', fontSize: 10, fontWeight: 500,
                cursor: input.trim() && !currentSession?.busy && currentSession?.acpSession ? 'pointer' : 'default',
              }}
            >
              {currentSession?.busy ? <Loader2 size={10} className="animate-spin" /> : <Send size={10} />}
              发送
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ===== 网络工具面板 ===== */
/* 各个标签在结果第一行里的叫法 */
const NETWORK_TAB_NAMES = { ping: 'TCP Ping', scan: '端口扫描', dns: 'DNS 解析', sweep: '网段扫描' } as const

export function NetworkPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [tab, setTab] = useState<'scan' | 'ping' | 'dns' | 'sweep'>('ping')
  const [host, setHost] = useState('')
  const [results, setResults] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [sweepFp, setSweepFp] = useState(true)
  const [progress, setProgress] = useState('')
  const scanIdRef = useRef<string | null>(null)

  const stopScan = useCallback((): void => {
    if (scanIdRef.current) {
      void window.terminal.netScanCancel(scanIdRef.current)
      setResults((r) => [...r, '⏹ 正在停止…'])
    }
  }, [])

  const run = useCallback(async (): Promise<void> => {
    if (!host.trim() || running) return
    setRunning(true)
    setProgress('')
    scanIdRef.current = `scan-${Date.now()}`
    setResults([`正在 ${NETWORK_TAB_NAMES[tab]} ${host}…`])
    try {
      if (tab === 'ping') {
        const r = await window.terminal.netPing(host, 80, 4)
        if (!r.ok) throw new Error(r.error || '失败')
        const rows = (r.results || []) as Array<{ seq: number; ok: boolean; ms: number }>
        const ok = rows.filter((x) => x.ok)
        setResults([
          ...rows.map((x) => `${x.ok ? '✓' : '✗'} seq${x.seq} ${host}:80 → ${x.ok ? `${x.ms}ms` : '超时'}`),
          `--- ${ok.length}/${rows.length} 成功 ---`,
        ])
      } else if (tab === 'scan') {
        const r = await window.terminal.netScan(host, 1, 1024, scanIdRef.current!)
        if (!r.ok) throw new Error(r.error || '失败')
        const rows = ((r.results || []) as Array<{ port: number; open: boolean }>).filter((x) => x.open)
        const cancelled = (r as Record<string, unknown>).cancelled === true
        setResults([
          ...(cancelled ? ['⏹ 已停止（部分结果）'] : []),
          ...(rows.length > 0 ? rows.map((p) => `✓ ${host}:${p.port} 开放`) : ['(1-1024 无开放端口)']),
        ])
      } else if (tab === 'sweep') {
        /* 网段扫描（39 屏设计）：base/掩码:端口，指纹开关 */
        const m = host.trim().match(/^(\d+\.\d+\.\d+)\.(\d+)(\/(\d+))?(:([0-9]+))?$/)
        if (!m) throw new Error('格式：192.0.2.1/24:22（掩码 /24-/30）')
        const base = `${m[1]}.${m[2]}`
        const maskBits = m[4] ? Number(m[4]) : 24
        const port = m[6] ? Number(m[6]) : 22
        if (maskBits < 24 || maskBits > 30) throw new Error('掩码位支持 /24-/30')
        setResults([`▶ 扫描 ${base}/${maskBits} 端口 ${port}${sweepFp ? '（含指纹）' : ''}…（/24 约 30-60s）`])
        const r = sweepFp
          ? await window.terminal.netSweepFingerprint(base, port, maskBits)
          : await window.terminal.netSweep(base, port, maskBits)
        if (!r.ok) throw new Error(r.error || '失败')
        if (sweepFp) {
          const rows = (r.results || []) as Array<{ ip: string; open: boolean; services?: string[] }>
          const open = rows.filter((x) => x.open)
          setResults([
            ...open.map((x) => `✓ ${x.ip}:${port}${x.services && x.services.length ? ' · ' + x.services.join('/') : ''}`),
            `--- ${open.length} 台开放（探测 ${rows.length} 地址）---`,
          ])
        } else {
          const rows = (r.results || []) as Array<unknown>
          setResults([`✓ 探测完成：${rows.length} 个地址（开指纹可见明细）`])
        }
      } else {
        const r = await window.terminal.netDns(host)
        if (!r.ok) throw new Error(r.error || '失败')
        setResults([`${r.hostname} → ${(r.addresses || []).join(', ') || '(无记录)'}`])
      }
    } catch (e) {
      setResults([`✗ 错误: ${(e as Error).message}`])
    }
    setRunning(false)
  }, [host, tab, running, sweepFp])

  return (
    <Panel title="网络工具箱" onClose={onClose} width={360}>
      <div className="hue-tabs">
        {(['ping', 'scan', 'dns', 'sweep'] as const).map((t) => (
          <div
            key={t}
            className={`hue-tab${tab === t ? ' on' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'ping' ? 'TCP Ping' : t === 'scan' ? '端口扫描' : t === 'dns' ? 'DNS' : '网段扫描'}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
        <input
          value={host}
          onChange={(e) => setHost(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !running) void run() }}
          placeholder={tab === 'sweep' ? '192.0.2.1/24:22 …' : '主机名或 IP…'}
          spellCheck={false}
          className="dlg-input"
          style={{ flex: 1, height: 28, fontSize: 10.5, fontFamily: 'var(--font-mono)' }}
        />
        {running ? (
          <button
            onClick={stopScan}
            style={{
              height: 30, padding: '0 14px', borderRadius: 6, border: 'none',
              background: 'var(--status-danger)', color: '#fff',
              fontSize: 10, cursor: 'pointer', whiteSpace: 'nowrap',
            }}
          >
            停止
          </button>
        ) : (
          <button
            onClick={() => void run()}
            style={{
              height: 30, padding: '0 14px', borderRadius: 6, border: 'none',
              background: 'var(--primary-default)',
              color: 'var(--primary-foreground)', fontSize: 10, cursor: 'pointer',
            }}
          >
            执行
          </button>
        )}
      </div>
      {running && progress && (
        <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 6 }}>{progress}</div>
      )}
      {tab === 'sweep' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <div className={`set-toggle${sweepFp ? ' on' : ''}`} style={{ width: 28, height: 15 }} onClick={() => setSweepFp((v) => !v)}>
            <div className="set-toggle-knob" style={{ width: 11, height: 11 }} />
          </div>
          <span style={{ fontSize: 9.5, color: 'var(--text-tertiary)' }}>服务指纹探测</span>
        </div>
      )}
      <div style={{ background: 'var(--surface-terminal)', borderRadius: 8, padding: 10, minHeight: 120, fontFamily: 'var(--font-mono)', fontSize: 10, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
        {results.length === 0 ? <span style={{ color: 'var(--text-muted)' }}>输入主机后执行…</span> : results.map((r, i) => <div key={i}>{r}</div>)}
      </div>
    </Panel>
  )
}

/* ===== 开发环境面板 ===== */

/* ===== 插件面板 ===== */
type PluginRow = {
  id: string; name: string; version: string; description: string
  builtin: boolean; state: string; error: string
  commands: Array<{ id: string; title: string }>
}

export function PluginPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [rows, setRows] = useState<PluginRow[]>([])
  /* 命令执行：cmdId → { running, ok, text } */
  const [exec, setExec] = useState<Record<string, { running: boolean; ok: boolean; text: string }>>({})
  const reload = useCallback(async (): Promise<void> => {
    try { setRows((await window.terminal.pluginList()) as unknown as PluginRow[]) } catch { setRows([]) }
  }, [])
  useEffect(() => { void reload() }, [reload])

  const toggle = (id: string, on: boolean): void => {
    void window.terminal.pluginSetEnabled(id, on).then(() => void reload())
  }

  const runCmd = (pluginId: string, cmdId: string): void => {
    setExec((m) => ({ ...m, [cmdId]: { running: true, ok: true, text: '' } }))
    void window.terminal.pluginExec(pluginId, cmdId).then((r) => {
      setExec((m) => ({
        ...m,
        [cmdId]: { running: false, ok: r.ok, text: (r.ok ? r.result : r.error) || '(无输出)' },
      }))
    })
  }

  return (
    <Panel title="插件" onClose={onClose} width={340}>
      {rows.length === 0 && <div className="sfx-hint">无插件 — 放置 .pt-plugin 目录到插件根后自动加载</div>}
      {rows.map((p) => (
        <div key={p.id} className="hue-card">
          <div className="hue-card-r1">
            <Puzzle size={11} strokeWidth={1.5} color={p.state === 'active' ? 'var(--status-success)' : 'var(--text-muted)'} />
            <span className="hue-tag" title={p.description}>{p.name}</span>
            <span className="hue-size">{p.version}</span>
          </div>
          <div className="hue-card-r2">
            <span className="hue-stat">{p.builtin ? '内置' : '外部'} · {p.state} · {p.commands.length} 命令{p.error ? ` · ${p.error}` : ''}</span>
            <span className="hue-grow" />
            <div className={`set-toggle${p.state === 'active' ? ' on' : ''}`} onClick={() => toggle(p.id, p.state !== 'active')}>
              <div className="set-toggle-knob" />
            </div>
          </div>
          {p.state === 'active' && p.commands.length > 0 && (
            <div className="plugin-cmds">
              {p.commands.map((c) => {
                const st = exec[c.id]
                return (
                  <div key={c.id} className="plugin-cmd">
                    <button
                      className="sfx-op"
                      disabled={st?.running}
                      title={'执行 ' + c.id}
                      onClick={() => runCmd(p.id, c.id)}
                    >{st?.running ? '执行中…' : '▶ ' + (c.title || c.id)}</button>
                    {st && !st.running && (
                      <div className={'plugin-cmd-out' + (st.ok ? '' : ' err')} title={st.text}>{st.text.slice(0, 200)}</div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ))}
    </Panel>
  )
}

/* ===== AppD 服务管理（占位：等待远端 systemd 单元接入） ===== */
export function AppDPanel({ onClose }: { onClose: () => void }): JSX.Element {
  return (
    <Panel title="服务管理 · AppD" onClose={onClose} width={340}>
      <div className="empty-state" style={{ padding: '40px 0' }}>
        <Server size={26} strokeWidth={1} opacity={0.35} />
        <div className="empty-state-text">AppD 服务管理即将上线</div>
        <div className="empty-state-hint">连接 SSH 后管理远端 systemd 服务单元</div>
      </div>
    </Panel>
  )
}

/* ===== 面板路由 ===== */
export function PanelRouter({ activePanel, onClose, sshId, sshHost, sshSessions, onOpenHueShell, activeTabId }: {
  activePanel: PanelId; onClose: () => void; sshId: number | null; sshHost?: string; sshSessions: Array<{ ptyId: number; host: string }>
  onOpenHueShell: (ptyId: number, name: string) => void
  activeTabId: number
}): JSX.Element | null {
    switch (activePanel) {
    case 'ai': return <AIPanel onClose={onClose} />
    case 'network': return <NetworkPanel onClose={onClose} />
    case 'sftp': return null /* 热面板由 App 层常驻渲染 */
    case 'ftp': return null /* 热面板由 App 层常驻渲染 */
    case 'sesslog': return <SessLogPanel activeId={activeTabId} onClose={onClose} />
    case 'fwd': return <FwdPanel sshId={sshId} sshSessions={sshSessions} onClose={onClose} />
    case 'keys': return <KeysPanel onClose={onClose} />
    case 'notes': return <NotesPanel onClose={onClose} />
    case 'hue': return <HuePanel onOpenShell={onOpenHueShell} onClose={onClose} />
    case 'devenv': return <DevEnvPanel onClose={onClose} />
    case 'plugin': return <PluginPanel onClose={onClose} />
    case 'appd': return <AppDPanel onClose={onClose} />
    default: return null
  }
}
