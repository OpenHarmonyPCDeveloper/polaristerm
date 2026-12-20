/* SSH 连接模块：快速连接解析 → 密码弹窗 → SSH 标签 */

import { useEffect, useId, useRef, useState } from 'react'
import { KeyRound } from 'lucide-react'
import { canConnectSsh } from './sshAttempt'
import { Dialog, DialogError, PasswordInput } from './Dialog'
import { summarizeConnectError } from './connectError'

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
  /** 档案的名称；快速连接时没有 */
  name?: string
  onConnect: (password: string, keyName?: string) => void
  onCancel: () => void
  connecting: boolean
  /** 正在等用户确认主机密钥（确认框同时打开着） */
  waitingHostkey?: boolean
  /** 连接失败的原因，主进程给的原始错误信息 */
  error?: string
}

export function SshDialog({ target, name, onConnect, onCancel, connecting, waitingHostkey, error }: SshDialogProps): JSX.Element {
  const [password, setPassword] = useState('')
  const [keyName, setKeyName] = useState('')
  const [showKey, setShowKey] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const uid = useId()
  const busy = connecting || !!waitingHostkey
  /* 登录失败：输入框变红，并选中原来的内容，改起来方便 */
  useEffect(() => { if (error) { inputRef.current?.focus(); inputRef.current?.select() } }, [error])
  const submit = (): void => {
    if (busy || !canConnectSsh(password, keyName)) return
    onConnect(password, keyName || undefined)
  }
  return (
    <Dialog title="输入 SSH 密码" dismiss="keep" unsaved={password !== '' || keyName !== ''}
      hint="密码还没有提交，对话框保持打开。要放弃请点「取消」。"
      onClose={onCancel} onSubmit={submit}>
      <div className="dlg-body">
        <div>
          {name && <p className="dlg-text">{name}</p>}
          <p className="dlg-target">{target.username}@{target.host}:{target.port}</p>
        </div>
        {error && !busy && <DialogError summary={summarizeConnectError(error)} detail={error} />}
        {waitingHostkey && (
          <div className="dlg-status dlg-status--info" role="status">
            <span className="dlg-spin" aria-hidden="true" />
            <div>等待确认主机密钥</div>
          </div>
        )}
        <div className="dlg-field">
          <label className="dlg-label" htmlFor={`${uid}-password`}>密码</label>
          <PasswordInput id={`${uid}-password`} name="密码" value={password} onChange={setPassword} invalid={!!error} inputRef={inputRef} />
        </div>
        <button type="button" className="dlg-link" aria-expanded={showKey} onClick={() => setShowKey((v) => !v)}>
          <KeyRound size={12} strokeWidth={1.5} />
          使用密钥认证
        </button>
        {showKey && (
          <div className="dlg-field">
            <label className="dlg-label" htmlFor={`${uid}-key`}>密钥名称</label>
            <input id={`${uid}-key`} className="dlg-input" value={keyName} onChange={(e) => setKeyName(e.target.value)}
              placeholder="可选，留空用密码" autoComplete="off" spellCheck={false} />
          </div>
        )}
      </div>
      <div className="dlg-actions">
        <button className="dlg-btn" type="button" onClick={onCancel}>取消</button>
        <button className="dlg-btn primary" type="submit" disabled={busy || !canConnectSsh(password, keyName)}>
          {busy && <span className="dlg-spin" aria-hidden="true" />}
          {connecting ? '正在连接' : '连接'}
        </button>
      </div>
    </Dialog>
  )
}

export interface JumpHost {
  host: string
  port: number
}

/* 档案设置了经跳板机连接，而跳板机没有保存密码：先问用户怎么办（规范第七节第 14 条）。
   密码为空时不能连接；「直接连接」不经跳板机，目标主机只能从跳板机访问时会连接失败（说明里写明） */
export function JumpDialog({ targetName, jump, onConnect, onDirect, onCancel }: {
  /** 要连接的档案或主机的名称 */
  targetName: string
  jump: JumpHost
  onConnect: (password: string) => void
  onDirect: () => void
  onCancel: () => void
}): JSX.Element {
  const [password, setPassword] = useState('')
  const [invalid, setInvalid] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const uid = useId()
  const errorId = `${uid}-error`
  const submit = (): void => {
    if (password === '') { setInvalid(true); inputRef.current?.focus(); return }
    onConnect(password)
  }
  return (
    <Dialog title="输入跳板机密码" dismiss="keep" unsaved={password !== ''}
      hint="密码还没有提交，对话框保持打开。要放弃请点「取消」。"
      onClose={onCancel} onSubmit={submit}>
      <div className="dlg-body">
        <div>
          <p className="dlg-text">{targetName}</p>
          <p className="dlg-target">经跳板机 <span className="dlg-mono">{jump.host}:{jump.port}</span> 连接</p>
        </div>
        <p className="dlg-text--secondary">跳板机没有保存密码。也可以不经跳板机直接连接，但目标主机只能从跳板机访问时会连接失败。</p>
        <div className="dlg-field">
          <label className="dlg-label" htmlFor={`${uid}-password`}>密码</label>
          <PasswordInput id={`${uid}-password`} name="密码" value={password}
            onChange={(v) => { setPassword(v); setInvalid(false) }}
            invalid={invalid} inputRef={inputRef} describedBy={invalid ? errorId : undefined} />
          {invalid && <p className="dlg-error" id={errorId} role="alert">请输入密码</p>}
        </div>
      </div>
      <div className="dlg-actions">
        <button className="dlg-btn dlg-leading" type="button" onClick={onDirect}>直接连接</button>
        <button className="dlg-btn" type="button" onClick={onCancel}>取消</button>
        <button className="dlg-btn primary" type="submit">连接</button>
      </div>
    </Dialog>
  )
}
