/* VNC 远程桌面视图（CV1 设计）— noVNC 连本地 ws 桥 + 工具条
   主进程: vncConnect(host,port) → {bridgeId, wsPort} → vncDisconnect(bridgeId) */

import { useCallback, useEffect, useRef, useState } from 'react'
import { X, Maximize2, Clipboard, Camera, Gauge } from 'lucide-react'

export default function VncView({ host, port, wsPort, bridgeId, onClose }: {
  host: string
  port: number
  wsPort: number
  bridgeId: number
  onClose: () => void
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const rfbRef = useRef<{
    disconnect: () => void
    sendCredentials: (c: { password: string }) => void
    clipboardPasteFrom?: (text: string) => void
    setQualityLevel?: (q: number) => void
  } | null>(null)
  const [status, setStatus] = useState('连接中…')
  const [quality, setQuality] = useState(6)
  const [full, setFull] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!hostRef.current) return
    let dead = false
    setStatus(`连接 ws://127.0.0.1:${wsPort} …`)
    void (async () => {
      try {
        const mod = await import('@novnc/novnc/core/rfb.js')
        const RFB = (mod as unknown as { default: new (t: HTMLElement, u: string, o?: Record<string, unknown>) => { disconnect: () => void; sendCredentials: (c: { password: string }) => void } }).default
        if (dead || !hostRef.current) return
        const rfb = new RFB(hostRef.current, `ws://127.0.0.1:${wsPort}`, {
          credentials: { password: '' },
        } as Record<string, unknown>) as unknown as { disconnect: () => void; sendCredentials: (c: { password: string }) => void }
        rfbRef.current = rfb
        setStatus(`已连接 ${host}:${port}`)
      } catch (e) {
        setStatus('连接失败：' + (e as Error).message)
      }
    })()
    return () => {
      dead = true
      try { rfbRef.current?.disconnect() } catch { /* noop */ }
      void window.terminal.vncDisconnect(bridgeId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsPort])

  const toggleFull = useCallback((): void => {
    setFull((v) => {
      const next = !v
      const el = hostRef.current?.closest('.vnc-stage') as HTMLElement | null
      if (el) el.classList.toggle('vnc-full', next)
      return next
    })
  }, [])

  /* 本地剪贴板 → 服务器（RFB clipboardPasteFrom，真实下行） */
  const syncClipboard = useCallback((): void => {
    void navigator.clipboard?.readText().then((t) => {
      if (!t) { setToast('本地剪贴板为空'); return }
      rfbRef.current?.clipboardPasteFrom?.(t)
      setToast('已发送到远端剪贴板')
    }).catch(() => setToast('读取剪贴板失败'))
  }, [])

  const cycleQuality = useCallback((): void => {
    setQuality((q) => {
      const next = (q + 3) % 9 || 6
      rfbRef.current?.setQualityLevel?.(next)
      return next
    })
  }, [])

  /* 截图：noVNC canvas → PNG → 原生保存对话框（ArkWeb <a download> 不落盘） */
  const snapshot = useCallback((): void => {
    const canvas = hostRef.current?.querySelector('canvas')
    if (!canvas) { setToast('无画面可截'); return }
    try {
      const url = (canvas as HTMLCanvasElement).toDataURL('image/png')
      const b64 = url.split(',')[1] || ''
      void window.terminal.utilSaveBase64(`vnc-${host.replace(/[^\w.-]+/g, '_')}-${Date.now()}.png`, b64)
        .then((r) => setToast(r.ok ? `已保存 ${r.path}` : (r.canceled ? '已取消' : `保存失败：${r.err}`)))
    } catch (e) {
      setToast('截图失败：' + (e as Error).message)
    }
  }, [host])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(t)
  }, [toast])

  return (
    <div className={`vnc-stage${full ? ' vnc-full' : ''}`} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="vnc-topbar">
        <span className={`vnc-dot${status.startsWith('已连接') ? ' on' : ''}`} />
        <span className="vnc-stat">{status} · RFB</span>
        <span className="vnc-grow" />
        <span className="vnc-stat">双指滚动=滚轮 · 长按=右键</span>
      </div>
      <div style={{ flex: 1, position: 'relative', background: '#000', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />
        {status.startsWith('连接中') && <div className="vnc-center-hint">正在建立 VNC 会话…</div>}
        {status.startsWith('连接失败') && <div className="vnc-center-hint err">{status}</div>}
      </div>
      <div className="vnc-toolbar">
        <button className="vnc-btn danger" onClick={onClose}><X size={11} /> 断开</button>
        <button className="vnc-btn primary" onClick={toggleFull}><Maximize2 size={11} /> {full ? '退出全屏' : '全屏'}</button>
        <button className="vnc-btn" title="本地剪贴板 → 远端" onClick={syncClipboard}><Clipboard size={11} /> 发送剪贴板</button>
        <button className="vnc-btn" title="画质等级（0-9）" onClick={cycleQuality}>
          <Gauge size={11} /> 画质 {quality}
        </button>
        <button className="vnc-btn" onClick={snapshot}><Camera size={11} /> 截图</button>
        {toast && <span className="vnc-stat" style={{ color: 'var(--status-success)' }}>{toast}</span>}
      </div>
    </div>
  )
}
