/* SSH 连接模块：快速连接解析 → 密码弹窗 → SSH 标签 */

import { useState, useCallback } from 'react'
import { X, Lock, User, Globe, KeyRound, Loader2 } from 'lucide-react'
import { canConnectSsh } from './sshAttempt'

/* ===== SSH URL 解析 ===== */
export interface SshTarget {
  username: string
  host: string
  port: number
}

export function parseSshUrl(input: string): SshTarget | null {
  input = input.trim()
  if (!input) return null
  // ssh://user@host:port
  let m = input.match(/^ssh:\/\/([^@]+)@([^:]+):(\d+)$/)
  if (m) return { username: m[1], host: m[2], port: parseInt(m[3]) }
  // ssh://user@host
  m = input.match(/^ssh:\/\/([^@]+)@(.+)$/)
  if (m) return { username: m[1], host: m[2], port: 22 }
  // user@host:port
  m = input.match(/^([^@]+)@([^:]+):(\d+)$/)
  if (m) return { username: m[1], host: m[2], port: parseInt(m[3]) }
  // user@host
  m = input.match(/^([^@]+)@(.+)$/)
  if (m) return { username: m[1], host: m[2], port: 22 }
  // host (default root)
  if (/^[a-zA-Z0-9._-]+$/.test(input)) return { username: 'root', host: input, port: 22 }
  return null
}

/* ===== SSH 密码弹窗 ===== */
interface SshDialogProps {
  target: SshTarget
  onConnect: (password: string, keyName?: string) => void
  onCancel: () => void
  connecting: boolean
  error?: string
}

export function SshDialog({ target, onConnect, onCancel, connecting, error }: SshDialogProps): JSX.Element {
  const [password, setPassword] = useState('')
  const [keyName, setKeyName] = useState('')
  const [showKey, setShowKey] = useState(false)

  return (
    <div className="overlay" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} style={{ minWidth: 360 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <Lock size={16} strokeWidth={1.5} color="var(--status-info)" />
          <span style={{ fontSize: 14, fontWeight: 600 }}>SSH 连接</span>
          <div style={{ flex: 1 }} />
          <div className="dlg-x" title="关闭" onClick={onCancel}><X size={13} strokeWidth={1.5} /></div>
        </div>

        {/* 目标信息 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16, padding: '10px 12px', background: 'var(--bg-muted)', borderRadius: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
            <User size={12} strokeWidth={1.5} color="var(--text-tertiary)" />
            <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{target.username}</span>
            <span style={{ color: 'var(--text-muted)' }}>@</span>
            <Globe size={12} strokeWidth={1.5} color="var(--text-tertiary)" />
            <span style={{ color: 'var(--text-primary)', fontWeight: 500, fontFamily: 'var(--font-mono)' }}>{target.host}</span>
            <span style={{ color: 'var(--text-muted)' }}>:{target.port}</span>
          </div>
        </div>

        {/* 密码输入 */}
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontSize: 10, fontWeight: 500, color: 'var(--text-tertiary)', marginBottom: 4 }}>
            密码
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !connecting && canConnectSsh(password, keyName)) onConnect(password, keyName || undefined) }}
            placeholder="输入密码…"
            autoFocus
            className={`dlg-input${error ? ' err' : ''}`}
          />
        </div>

        {/* 密钥选项（折叠） */}
        <div style={{ marginBottom: 12 }}>
          <button
            onClick={() => setShowKey(!showKey)}
            style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
          >
            <KeyRound size={11} strokeWidth={1.5} />
            使用密钥认证
          </button>
          {showKey && (
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !connecting && canConnectSsh(password, keyName)) onConnect(password, keyName || undefined) }}
              placeholder="密钥名称（可选，留空用密码）"
              className="dlg-input"
              style={{ marginTop: 6 }}
            />
          )}
        </div>

        {/* 错误提示 */}
        {error && (
          <div style={{ padding: '8px 12px', background: 'var(--status-danger-soft)', borderRadius: 6, marginBottom: 12, fontSize: 11, color: 'var(--status-danger)' }}>
            {error}
          </div>
        )}

        {/* 按钮组 */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="dlg-btn" onClick={onCancel}>
            取消
          </button>
          <button
            className="dlg-btn primary"
            onClick={() => onConnect(password, keyName || undefined)}
            disabled={!canConnectSsh(password, keyName) || connecting}
            style={connecting ? { opacity: 0.7 } : undefined}
          >
            {connecting ? <Loader2 size={12} className="animate-spin" /> : <Lock size={12} />}
            {connecting ? '连接中…' : '连接'}
          </button>
        </div>
      </div>
    </div>
  )
}
