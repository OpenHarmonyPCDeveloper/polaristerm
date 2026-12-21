/* 新建连接统一引导窗（MobaXterm/XShell 式）：左协议栏 + 右协议差异化表单
   规范对齐审计 2026-10-31：dialog=surface-raised/560/radius-12、按钮 30（dlg-btn）、
   输入 32 mono（dlg-input）、协议选中=填充式（bg-muted+图标 status-info，无彩色描边）、
   主操作=primary 令牌（非绿色）、徽章=info-soft pill、标签左置 52px/10px */
/* 埋点 [smgr] 供 E2E 断言 */

import { useEffect, useMemo, useState } from 'react'
import {
  X, Terminal, ArrowLeftRight, Globe, Monitor, AppWindow, Phone, Plug,
  ChevronRight, ChevronDown, Zap, ShieldCheck,
} from 'lucide-react'

export type SessProto = 'ssh' | 'sftp' | 'ftp' | 'vnc' | 'rdp' | 'telnet' | 'serial'

export interface SmRecentProfile {
  id: string
  name: string
  proto?: string
  host: string
  port: number
  username: string
  lastUsed?: number
}

export interface SessionDraft {
  proto: SessProto
  name: string
  host: string
  port: number
  username: string
  auth: 'password' | 'key'
  password: string
  keyName: string
  keepalive: number
  jumpProfileId: string
  encoding: string
  baud: number
  save: boolean
}

const PROTOS: Array<{ id: SessProto; label: string; Icon: typeof Terminal; port: number; badge?: string }> = [
  { id: 'ssh', label: 'SSH', Icon: Terminal, port: 22, badge: '推荐' },
  { id: 'sftp', label: 'SFTP', Icon: ArrowLeftRight, port: 22 },
  { id: 'ftp', label: 'FTP', Icon: Globe, port: 21 },
  { id: 'vnc', label: 'VNC', Icon: Monitor, port: 5900 },
  { id: 'rdp', label: 'RDP', Icon: AppWindow, port: 3389 },
  { id: 'telnet', label: 'Telnet', Icon: Phone, port: 23 },
  { id: 'serial', label: '串口', Icon: Plug, port: 9910 },
]

const BAUDS = [9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600]

const needsAuth = (p: SessProto): boolean => p === 'ssh' || p === 'sftp' || p === 'ftp'
const needsUser = (p: SessProto): boolean => p === 'ssh' || p === 'sftp' || p === 'ftp' || p === 'rdp'

export default function SessionManager({ initialProto, profiles, onConnect, onSave, onCancel }: {
  initialProto?: SessProto
  profiles: SmRecentProfile[]
  onConnect: (d: SessionDraft) => void
  onSave: (d: SessionDraft) => void
  onCancel: () => void
}): JSX.Element {
  const [proto, setProto] = useState<SessProto>(initialProto ?? 'ssh')
  const [name, setName] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState(String(PROTOS.find((p) => p.id === (initialProto ?? 'ssh'))?.port ?? 22))
  const [username, setUsername] = useState('root')
  const [auth, setAuth] = useState<'password' | 'key'>('password')
  const [password, setPassword] = useState('')
  const [keyName, setKeyName] = useState('')
  const [keepalive, setKeepalive] = useState('30')
  const [jumpId, setJumpId] = useState('')
  const [encoding, setEncoding] = useState('UTF-8')
  const [baud, setBaud] = useState('115200')
  const [advOpen, setAdvOpen] = useState(false)
  const [save, setSave] = useState(true)

  const def = useMemo(() => PROTOS.find((p) => p.id === proto)!, [proto])

  const switchProto = (np: SessProto): void => {
    if (np === proto) return
    setProto(np)
    /* 协议切换：端口跟随默认值，其余字段保留（主机常复用） */
    setPort(String(PROTOS.find((p) => p.id === np)?.port ?? 22))
  }

  /* 最近连接 → 预填表单（作为新连接草稿，不修改原档案） */
  const fillFromRecent = (r: SmRecentProfile): void => {
    const rp = (SESS_PROTO_OK(r.proto) ? r.proto : 'ssh') as SessProto
    setProto(rp)
    setPort(String(r.port || PROTOS.find((p) => p.id === rp)?.port || 22))
    setName(r.name || '')
    setHost(r.host || '')
    setUsername(r.username || 'root')
  }
  useEffect(() => { /* mount 埋点（E2E 用） */ console.log('[smgr] open proto=' + proto) }, [])

  const recent = useMemo(
    () => [...profiles].sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0)).slice(0, 4),
    [profiles])

  const valid = host.trim().length > 0 && Number(port) > 0 && (!needsUser(proto) || username.trim().length > 0)
  const rdpDisabledNote = 'RDP 直连暂禁用（native 崩溃待修），可先用 VNC'

  const field = (label: string, node: JSX.Element): JSX.Element => (
    <label className="sm-field">
      <span className="sm-field-label">{label}</span>
      {node}
    </label>
  )

  const draft = (): SessionDraft => ({
    proto, name: name.trim(), host: host.trim(), port: Number(port) || Number(def.port),
    username: username.trim(), auth, password, keyName: keyName.trim(),
    keepalive: Number(keepalive) || 0, jumpProfileId: jumpId, encoding, baud: Number(baud) || 115200, save,
  })

  const submitConnect = (): void => { if (valid && proto !== 'rdp') onConnect(draft()) }

  return (
    <div className="overlay" style={{ zIndex: 850 }} onClick={onCancel}>
      <div className="dialog sm-dialog" onClick={(e) => e.stopPropagation()}>
        {/* 标题栏 */}
        <div className="sm-title">
          <Zap size={14} strokeWidth={1.5} color="var(--status-info)" />
          <span className="sm-title-text">新建连接</span>
          <span className="sm-keycap">Ctrl+N</span>
          <span className="split-grow" />
          <button className="dlg-x" title="关闭 (Esc)" onClick={onCancel}><X size={13} strokeWidth={1.5} /></button>
        </div>

        <div className="sm-body">
          {/* 左：协议栏 + 最近连接 */}
          <div className="sm-left" data-testid="sm-protos">
            {PROTOS.map(({ id, label, Icon, badge }) => (
              <div key={id} className={`sm-proto-item${proto === id ? ' on' : ''}`} data-proto={id}
                onClick={() => switchProto(id)}>
                <Icon size={13} strokeWidth={1.5} className="sm-proto-ic" />
                <span className="sm-proto-label">{label}</span>
                {badge && <span className="sm-badge">{badge}</span>}
              </div>
            ))}
            <div className="sm-recent-title">最近连接</div>
            {recent.length === 0 && <div className="sm-recent-empty">暂无记录</div>}
            {recent.map((r) => (
              <div key={r.id} className="sm-recent-item" title={`${r.name} · ${r.host}`}
                onClick={() => fillFromRecent(r)}>
                <span className={`tab-dot${r.lastUsed ? ' connected' : ''}`} />
                <span className="sm-recent-name">{r.name}</span>
              </div>
            ))}
          </div>

          {/* 右：协议差异化表单。输入法正在输入时按回车是在选字，不是连接 */}
          <div className="sm-form" onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submitConnect() }}>
            {field('名称', <input className="dlg-input" value={name} spellCheck={false}
              placeholder={host.trim() || '连接名称（可选）'} onChange={(e) => setName(e.target.value)} />)}

            {field(proto === 'serial' ? '桥接地址' : '主机', (
              <div className="sm-hostrow">
                <input className="dlg-input sm-mono" value={host} spellCheck={false} autoFocus
                  placeholder={proto === 'serial' ? '192.0.2.10' : '192.0.2.20'}
                  onChange={(e) => setHost(e.target.value)} />
                <input className="dlg-input sm-mono sm-port" value={port} spellCheck={false}
                  title="端口" onChange={(e) => setPort(e.target.value.replace(/[^\d]/g, ''))} />
              </div>
            ))}

            {needsUser(proto) && field('用户名', <input className="dlg-input sm-mono" value={username}
              spellCheck={false} onChange={(e) => setUsername(e.target.value)} />)}

            {proto === 'serial' && field('波特率', (
              <select className="dlg-input sm-mono" value={baud} onChange={(e) => setBaud(e.target.value)}>
                {BAUDS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            ))}

            {(proto === 'ssh' || proto === 'sftp') && (
              <div className="sm-field">
                <span className="sm-field-label">认证</span>
                <div className="set-seg">
                  <div className={`set-seg-item${auth === 'password' ? ' on' : ''}`} onClick={() => setAuth('password')}>密码</div>
                  <div className={`set-seg-item${auth === 'key' ? ' on' : ''}`} onClick={() => setAuth('key')}>密钥</div>
                </div>
              </div>
            )}

            {needsAuth(proto) && auth === 'password' && (
              <div className="sm-field">
                <span className="sm-field-label">密码</span>
                <div className="sm-pw">
                  <input className="dlg-input" type="password" value={password}
                    placeholder="留空则连接时询问" onChange={(e) => setPassword(e.target.value)} />
                  <ShieldCheck size={13} strokeWidth={1.5} className="sm-vault-ic" title="密码存入凭证保管库" />
                </div>
              </div>
            )}
            {(proto === 'ssh' || proto === 'sftp') && auth === 'key' && (
              field('密钥名', <input className="dlg-input sm-mono" value={keyName} spellCheck={false}
                placeholder="密钥管理中的名称" onChange={(e) => setKeyName(e.target.value)} />)
            )}

            {proto === 'rdp' && <div className="sm-note">{rdpDisabledNote}</div>}

            {(proto === 'ssh' || proto === 'sftp') && (
              <div className="sm-adv">
                <button className="sm-adv-toggle" onClick={() => setAdvOpen(!advOpen)}>
                  {advOpen ? <ChevronDown size={11} strokeWidth={1.5} /> : <ChevronRight size={11} strokeWidth={1.5} />}
                  高级设置
                </button>
                {advOpen && (
                  <div className="sm-adv-body">
                    {field('保活秒', <input className="dlg-input sm-mono" value={keepalive} spellCheck={false}
                      onChange={(e) => setKeepalive(e.target.value.replace(/[^\d]/g, ''))} />)}
                    {field('跳板', (
                      <select className="dlg-input" value={jumpId} onChange={(e) => setJumpId(e.target.value)}>
                        <option value="">（无）</option>
                        {profiles.filter((p) => p.proto !== 'serial' && p.proto !== 'telnet').map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    ))}
                    {field('编码', (
                      <select className="dlg-input" value={encoding} onChange={(e) => setEncoding(e.target.value)}>
                        <option value="UTF-8">UTF-8</option>
                        <option value="GBK">GBK</option>
                      </select>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 底栏 */}
        <div className="sm-foot">
          <label className="sm-chk" onClick={(e) => e.stopPropagation()}>
            <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
            <span>连接后保存为档案</span>
          </label>
          <span className="split-grow" />
          <button className="dlg-btn" onClick={onCancel}>取消</button>
          <button className="dlg-btn" disabled={!valid} onClick={() => onSave(draft())}>仅保存</button>
          <button className="dlg-btn primary" disabled={!valid || proto === 'rdp'}
            title={proto === 'rdp' ? rdpDisabledNote : undefined} onClick={submitConnect}>
            <Zap size={11} strokeWidth={1.5} /> 连接
          </button>
        </div>
      </div>
    </div>
  )
}

function SESS_PROTO_OK(p?: string): boolean {
  return !!p && ['ssh', 'sftp', 'ftp', 'vnc', 'rdp', 'telnet', 'serial'].includes(p)
}
