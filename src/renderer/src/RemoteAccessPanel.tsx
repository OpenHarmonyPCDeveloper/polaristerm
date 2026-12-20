/* 远程被控面板（37 屏设计）— sshd 审计 + 配对
   API: remoteStatus/remoteConfigSet/remotePairOpen/remoteStop */

import { useCallback, useEffect, useState } from 'react'
import { X, ShieldCheck, QrCode, Square, RefreshCw, Globe } from 'lucide-react'

export default function RemoteAccessPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [status, setStatus] = useState<Record<string, unknown> | null>(null)
  const [pairUrl, setPairUrl] = useState('')
  const [msg, setMsg] = useState('')

  const reload = useCallback(async (): Promise<void> => {
    try { setStatus(await window.terminal.remoteStatus()) } catch { setStatus(null) }
  }, [])
  useEffect(() => { void reload() }, [reload])

  const enable = (): void => {
    void window.terminal.remoteConfigSet({ enabled: true }).then(() => {
      setMsg('已启用远程被控')
      void reload()
    })
  }
  const disable = (): void => {
    void window.terminal.remoteStop().then(() => {
      setMsg('已停止')
      void reload()
    })
  }
  const pair = (): void => {
    void window.terminal.remotePairOpen(300).then((url) => {
      const u = String(url || '')
      setPairUrl(u)
      if (u) void navigator.clipboard?.writeText(u).catch(() => undefined)
    }).catch((e: Error) => setMsg('配对失败：' + e.message))
  }

  const enabled = Boolean(status?.enabled ?? status?.running)

  return (
    <div className="panel" style={{ width: 340 }}>
      <div className="panel-head">
        <ShieldCheck size={13} strokeWidth={1.5} color={enabled ? 'var(--status-success)' : 'var(--text-muted)'} />
        <span className="panel-title">远程被控</span>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="刷新" onClick={() => void reload()}><RefreshCw size={11} /></div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} /></div>
      </div>

      <div className="panel-body" style={{ padding: '6px 8px' }}>
        {/* 状态 */}
        <div className="hue-card">
          <div className="hue-card-r1">
            <span className={`hue-envdot${enabled ? '' : '" style="background:var(--text-muted)'}`} />
            <span className="hue-tag">{enabled ? '运行中' : '已停止'}</span>
            <span className="hue-grow" />
            {enabled
              ? <button className="sfx-op danger" onClick={disable}><Square size={10} /> 停止</button>
              : <button className="sfx-op" onClick={enable}>启用</button>}
          </div>
          {status && (
            <div className="hue-card-r2">
              <span className="hue-stat">{JSON.stringify(status).slice(0, 100)}</span>
            </div>
          )}
        </div>

        {/* 配对 */}
        <div className="hue-sec-title">设备配对</div>
        <div className="sfx-hint">生成配对链接发给控制端，对方打开链接即可连接本设备</div>
        <div className="hue-pullrow" style={{ marginTop: 6 }}>
          <button onClick={pair} style={{ flex: 1 }}><QrCode size={11} /> 生成配对链接</button>
        </div>
        {pairUrl && (
          <>
            <div className="hue-build-log" style={{ height: 32, marginTop: 6 }}>
              <div className="hue-log-line" style={{ wordBreak: 'break-all' }}>{pairUrl}</div>
            </div>
            <div className="sfx-hint">已复制到剪贴板</div>
          </>
        )}
        {msg && <div className="sfx-hint">{msg}</div>}

        {/* 安全提示 */}
        <div className="hue-sec-title">安全说明</div>
        <div className="sfx-hint" style={{ textAlign: 'left', lineHeight: 1.6 }}>
          · 远程被控默认关闭，需手动启用<br />
          · 配对链接一次性，控制端断开后失效<br />
          · 所有远程操作记录审计日志<br />
          · 随时可点「停止」立即断开
        </div>
      </div>
    </div>
  )
}
