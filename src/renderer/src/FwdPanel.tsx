/* 端口转发 v2：分类型子页 + 规则列表 + WoL（布局重设计，不再横向溢出）
   转发规则由主进程管理（面板关闭不影响运行中的转发）
   API: fwdAdd/fwdList/fwdRemove/fwdSelftest; fwdAddSocks; fwdAddRemote; wolSend */

import { useCallback, useEffect, useState } from 'react'
import {
  X, ArrowLeftRight, RefreshCw, Trash2, Zap, FlaskConical, Network, Undo,
} from 'lucide-react'

type FwdRule = Record<string, unknown> & {
  id?: number; localPort?: number; destHost?: string; destPort?: number
  sshId?: number; kind?: string; remotePort?: number; conns?: number
}

type FwdTab = 'local' | 'socks' | 'remote'

export default function FwdPanel({ sshId, sshSessions = [], onClose }: {
  sshId: number | null; sshSessions?: Array<{ ptyId: number; host: string }>; onClose: () => void
}): JSX.Element {
  const [rules, setRules] = useState<FwdRule[]>([])
  const [tab, setTab] = useState<FwdTab>('local')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [wolMac, setWolMac] = useState('')
  const [wolMsg, setWolMsg] = useState('')
  /* 本地转发 */
  const [lf, setLf] = useState({ local: '9999', host: '127.0.0.1', port: '80' })
  /* SOCKS5 */
  const [socksPort, setSocksPort] = useState('1080')
  /* 远程转发 */
  const [rf, setRf] = useState({ bind: '0.0.0.0', rport: '9998', host: '127.0.0.1', port: '80' })

  const reload = useCallback(async (): Promise<void> => {
    try { setRules(await window.terminal.fwdList()) } catch { /* ignore */ }
  }, [])
  useEffect(() => { void reload() }, [reload])

  /* 连接档案 v1：规则变化时自动保存到对应主机的档案（持久化，重启恢复） */
  useEffect(() => {
    if (rules.length === 0 || sshId === null) return
    const host = sshSessions.find((s) => s.ptyId === sshId)?.host
    if (!host) return
    const savable = rules.map((r) => ({
      kind: (r.kind as 'local' | 'socks' | 'remote') || 'local',
      localPort: r.localPort, remotePort: r.remotePort,
      destHost: r.destHost || '', destPort: r.destPort || 0,
    }))
    void window.terminal.sessSaveFwdRules(host, savable)
  }, [rules, sshId, sshSessions])

  const hostOf = (sid: number | undefined): string =>
    sshSessions.find((s) => s.ptyId === sid)?.host || (sid !== undefined ? `#${sid}` : '—')

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>): void => {
    if (sshId === null || busy) { setErr('需要活动的 SSH 会话'); return }
    setErr(''); setBusy(true)
    void fn().then((r) => {
      setBusy(false)
      if (!r.ok) { setErr(r.error || '操作失败'); return }
      void reload()
    })
  }

  const addLocal = (): void =>
    run(() => window.terminal.fwdAdd(sshId!, Number(lf.local), lf.host.trim(), Number(lf.port)))

  const addSocks = (): void =>
    run(() => window.terminal.fwdAddSocks(sshId!, Number(socksPort)))

  const addRemote = (): void => {
    const bindHost = rf.bind.trim() || '0.0.0.0'
    const bindPort = Number(rf.rport) || 9998
    run(() => window.terminal.fwdAddRemote(sshId!, bindPort, rf.host.trim(), Number(rf.port), bindHost))
  }

  const remove = (id: number): void => {
    void window.terminal.fwdRemove(id).then(() => void reload())
  }

  const selftest = (): void => {
    setErr(''); setBusy(true)
    void window.terminal.fwdSelftest().then((r) => {
      setBusy(false)
      setErr(r.ok ? String(r.result || '自检通过') : (r.error || '自检失败'))
    })
  }

  const wol = (): void => {
    const mac = wolMac.trim()
    if (!mac) return
    setWolMsg('发送中…')
    void window.terminal.wolSend(mac).then((r) => {
      setWolMsg(r.ok ? `✓ 魔术包已发往 ${mac}` : `✗ ${r.error}`)
    })
  }

  const TABS: Array<{ id: FwdTab; name: string; Icon: typeof ArrowLeftRight }> = [
    { id: 'local', name: '本地转发', Icon: ArrowLeftRight },
    { id: 'socks', name: 'SOCKS5', Icon: Network },
    { id: 'remote', name: '远程转发', Icon: Undo },
  ]

  return (
    <div className="panel" style={{ width: 380 }}>
      <div className="panel-head">
        <ArrowLeftRight size={13} strokeWidth={1.5} color="var(--status-info)" />
        <span className="panel-title">端口转发</span>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="刷新" onClick={() => void reload()}><RefreshCw size={11} strokeWidth={1.5} /></div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} strokeWidth={1.5} /></div>
      </div>

      <div className="panel-body" style={{ padding: '8px 10px' }}>
        {/* 类型子页签（与 HUE 同构） */}
        <div className="hue-tabs" style={{ marginBottom: 8 }}>
          {TABS.map((t) => (
            <div key={t.id} className={`hue-tab${tab === t.id ? ' on' : ''}`} onClick={() => setTab(t.id)}>
              <t.Icon size={9} /> {t.name}
            </div>
          ))}
        </div>

        <div className="dbx-hint" style={{ marginBottom: 6 }}>
          经 SSH {sshId !== null ? hostOf(sshId) : '（无活动会话）'} 转发
        </div>

        {/* ===== 本地转发 ===== */}
        {tab === 'local' && (
          <>
            <div className="dlg-grid">
              <label className="dlg-field">本地端口<input className="dlg-input" value={lf.local} onChange={(e) => setLf({ ...lf, local: e.target.value })} placeholder="9999" spellCheck={false} /></label>
              <label className="dlg-field" style={{ flex: 2 }}>目标主机<input className="dlg-input" value={lf.host} onChange={(e) => setLf({ ...lf, host: e.target.value })} placeholder="127.0.0.1" spellCheck={false} /></label>
            </div>
            <div className="dlg-grid">
              <label className="dlg-field">目标端口<input className="dlg-input" value={lf.port} onChange={(e) => setLf({ ...lf, port: e.target.value })} placeholder="80" spellCheck={false} /></label>
              <div className="dlg-field" style={{ justifyContent: 'flex-end' }}>
                <button className="dbx-btn primary" disabled={busy || sshId === null} onClick={addLocal} style={{ marginTop: 4 }}>
                  <ArrowLeftRight size={10} /> 添加
                </button>
              </div>
            </div>
          </>
        )}

        {/* ===== SOCKS5 ===== */}
        {tab === 'socks' && (
          <>
            <label className="dlg-field">本地代理端口<input className="dlg-input" value={socksPort} onChange={(e) => setSocksPort(e.target.value)} placeholder="1080" spellCheck={false} /></label>
            <div className="dbx-hint" style={{ lineHeight: 1.5 }}>
              SOCKS5 动态代理：浏览器/工具指向此端口，流量经 SSH 加密到远端。
            </div>
            <button className="dbx-btn primary" disabled={busy || sshId === null} onClick={addSocks} style={{ marginTop: 4 }}>
              <Network size={10} /> 启动
            </button>
          </>
        )}

        {/* ===== 远程转发 ===== */}
        {tab === 'remote' && (
          <>
            <div className="dlg-grid">
              <label className="dlg-field">远端绑定<input className="dlg-input" value={rf.bind} onChange={(e) => setRf({ ...rf, bind: e.target.value })} placeholder="0.0.0.0" spellCheck={false} /></label>
              <label className="dlg-field">远端端口<input className="dlg-input" value={rf.rport} onChange={(e) => setRf({ ...rf, rport: e.target.value })} placeholder="9998" spellCheck={false} /></label>
            </div>
            <div className="dlg-grid">
              <label className="dlg-field" style={{ flex: 2 }}>目标主机<input className="dlg-input" value={rf.host} onChange={(e) => setRf({ ...rf, host: e.target.value })} placeholder="127.0.0.1" spellCheck={false} /></label>
              <label className="dlg-field" style={{ flex: 1 }}>目标端口<input className="dlg-input" value={rf.port} onChange={(e) => setRf({ ...rf, port: e.target.value })} placeholder="80" spellCheck={false} /></label>
            </div>
            <button className="dbx-btn primary" disabled={busy || sshId === null} onClick={addRemote} style={{ marginTop: 4 }}>
              <Undo size={10} /> 添加远程转发
            </button>
          </>
        )}

        {err && <div className="sfx-hint" style={{ color: err.startsWith('✓') || err.includes('通过') ? 'var(--status-success)' : 'var(--status-danger)', whiteSpace: 'pre-wrap', marginTop: 6 }}>{err.slice(0, 200)}</div>}

        {/* 规则列表 */}
        <div className="dbx-sec-title" style={{ marginTop: 10 }}>
          活动规则 · {rules.length}
          <span className="hue-grow" />
          <button className="dbx-btn" onClick={selftest} disabled={busy} style={{ height: 20, padding: '0 7px', fontSize: 9 }}><FlaskConical size={9} /> 自检</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {rules.length === 0 && <div className="dbx-hint">无转发规则</div>}
          {rules.map((r, i) => {
            const kind = (r.kind as string) || 'local'
            const label = kind === 'socks'
              ? `socks5 :${r.localPort}`
              : kind === 'remote'
                ? `-R :${r.remotePort} → ${r.destHost}:${r.destPort}`
                : `:${r.localPort} → ${r.destHost}:${r.destPort}`
            return (
              <div key={r.id ?? i} className="dbx-card">
                <div className="dbx-card-main">
                  <div className="dbx-card-title">{label}</div>
                  <div className="dbx-card-desc">{hostOf(r.sshId)} · {Number(r.conns ?? 0)} 连接</div>
                </div>
                <button className="dbx-btn" onClick={() => r.id !== undefined && remove(r.id)} title="移除">
                  <Trash2 size={10} />
                </button>
              </div>
            )
          })}
        </div>

        {/* WoL */}
        <div className="dbx-sec-title" style={{ marginTop: 10 }}>网络唤醒</div>
        <div className="dbx-pullrow">
          <input value={wolMac} onChange={(e) => setWolMac(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') wol() }}
            placeholder="MAC 地址" spellCheck={false} />
          <button className="dbx-btn" disabled={!wolMac.trim()} onClick={wol}><Zap size={10} /> 唤醒</button>
        </div>
        {wolMsg && <div className="dbx-hint">{wolMsg}</div>}
      </div>
    </div>
  )
}
