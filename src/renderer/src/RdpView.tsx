/* RDP 远程桌面视图（CV2 设计）— BGRA 软件帧 canvas 重绘 + 鼠键映射
   主进程: rdpConnect({host,port,username,password}) → onRdpEvent 帧/消息；rdpMouse/rdpKey/rdpClose */

import { useEffect, useRef, useState } from 'react'
import { X, Maximize2, Monitor, RotateCcw } from 'lucide-react'

type RdpEv = { type: string; x?: number; y?: number; width?: number; height?: number; bgra?: ArrayBuffer; message?: string }

/* Windows 鼠标标志位 */
const MF = { MOVE: 0x8000, LEFT: 1, RIGHT: 2 }

export default function RdpView({ host, port, username, onClose }: {
  host: string
  port: number
  username?: string
  onClose: () => void
}): JSX.Element {
  const cvRef = useRef<HTMLCanvasElement | null>(null)
  const [status, setStatus] = useState('连接中…')
  const [res, setRes] = useState('')
  const fullRef = useRef(false)

  useEffect(() => {
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let dead = false
    /* 预检：rdp native 在连接失败路径会段错误打死主进程（10-27 实测）——TCP 先探 */
    setStatus('预检端口…')
    void window.terminal.netPing(host, port, 1).then((pr) => {
      const rows = (pr.results || []) as Array<{ ok: boolean }>
      if (!rows.some((x) => x.ok)) {
        setStatus(`端口 ${port} 不可达（RDP 预检拦截，未调用 native）`)
        return
      }
      setStatus('连接中…')
      return window.terminal.rdpConnect({ host, port, username }).then((ok) => {
        if (!ok) setStatus('连接失败（检查端口/凭据）')
      })
    }).catch((e: Error) => setStatus('预检失败：' + e.message))
    const off = window.terminal.onRdpEvent((ev: RdpEv) => {
      if (dead) return
      if (ev.type === 'frame' && ev.bgra && ev.width && ev.height) {
        if (cv.width !== ev.width || cv.height !== ev.height) {
          cv.width = ev.width
          cv.height = ev.height
          setRes(`${ev.width}×${ev.height}`)
        }
        const img = new ImageData(new Uint8ClampedArray(ev.bgra), ev.width, ev.height)
        /* BGRA→RGBA 就地交换 */
        const d = img.data
        for (let i = 0; i < d.length; i += 4) { const t = d[i]; d[i] = d[i + 2]; d[i + 2] = t }
        ctx.putImageData(img, ev.x ?? 0, ev.y ?? 0)
        setStatus('已连接')
      } else if (ev.type === 'connected') {
        setStatus('已连接' + (username ? ` · ${username}` : ''))
      } else if (ev.type === 'message' && ev.message) {
        setStatus(ev.message)
      }
    })
    return () => {
      dead = true
      off()
      window.terminal.rdpClose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, port])

  const sendMouse = (flags: number, e: React.MouseEvent<HTMLCanvasElement>): void => {
    const cv = cvRef.current
    if (!cv) return
    const r = cv.getBoundingClientRect()
    const sx = Math.round(((e.clientX - r.left) / r.width) * cv.width)
    const sy = Math.round(((e.clientY - r.top) / r.height) * cv.height)
    window.terminal.rdpMouse(flags, sx, sy)
  }

  const sendKey = (down: boolean, e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    /* e.keyCode 已废弃但 FreeRDP 映射最直接；常见键兜底 */
    window.terminal.rdpKey(down, e.keyCode || e.which || 0)
  }

  return (
    <div className="vnc-stage" style={{ flex: 1, display: 'flex', flexDirection: 'column' }} tabIndex={0}>
      <div className="vnc-topbar">
        <span className={`vnc-dot${status.startsWith('已连接') ? ' on' : ''}`} />
        <span className="vnc-stat">RDP {host}:{port}{res ? ` · ${res}` : ''} · {status}</span>
        <span className="vnc-grow" />
        <span className="vnc-stat">BGRA 软件帧 · 键码 US 映射</span>
      </div>
      <div style={{ flex: 1, position: 'relative', background: '#000', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <canvas
          ref={cvRef}
          style={{ maxWidth: '100%', maxHeight: '100%', outline: 'none' }}
          onMouseMove={(e) => sendMouse(MF.MOVE, e)}
          onMouseDown={(e) => sendMouse(MF.MOVE | (e.button === 2 ? MF.RIGHT : MF.LEFT), e)}
          onMouseUp={(e) => sendMouse(MF.MOVE, e)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { e.preventDefault(); sendKey(true, e) }}
          onKeyUp={(e) => { e.preventDefault(); sendKey(false, e) }}
        />
        {status === '连接中…' && <div className="vnc-center-hint">正在建立 RDP 会话…</div>}
        {status.startsWith('连接失败') && <div className="vnc-center-hint err">{status}</div>}
      </div>
      <div className="vnc-toolbar">
        <button className="vnc-btn danger" onClick={onClose}><X size={11} /> 断开</button>
        <button className="vnc-btn" onClick={() => { const el = cvRef.current?.closest('.vnc-stage') as HTMLElement | null; el?.classList.toggle('vnc-full'); fullRef.current = !fullRef.current }}><Maximize2 size={11} /> 全屏</button>
        <button className="vnc-btn"><Monitor size={11} /> 分辨率 720p</button>
        <button className="vnc-btn" onClick={() => { window.terminal.rdpClose(); setStatus('重连中…'); void window.terminal.rdpConnect({ host, port, username }) }}><RotateCcw size={11} /> 重连</button>
      </div>
    </div>
  )
}
