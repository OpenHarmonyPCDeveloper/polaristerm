/* 会话录制与回放（CV4 设计）— 录制开关/录像文件/文本回放
   API: sessLogStart/Stop/Status/Files/Read/Delete */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  X, Circle, Square, Play, Trash2, ScrollText, RefreshCw, Pause, Pencil,
} from 'lucide-react'
import { AskDialog, askConfirm, askInput, type AskState } from './Ask'

type LogFile = { file: string; size: number; mtime: number }
type RecStatus = { id: number; file: string; bytes: number }

const fmtSize = (n: number): string => (n < 1048576 ? `${(n / 1024).toFixed(1)} K` : `${(n / 1048576).toFixed(1)} M`)
const fmtTime = (ts: number): string => new Date(ts).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function SessLogPanel({ activeId, onClose }: {
  activeId: number
  onClose: () => void
}): JSX.Element {
  const [files, setFiles] = useState<LogFile[]>([])
  const [rec, setRec] = useState<RecStatus[]>([])
  const [preview, setPreview] = useState<{ file: string; text: string } | null>(null)
  const [ask, setAsk] = useState<AskState | null>(null)
  const [err, setErr] = useState('')

  const reload = useCallback(async (): Promise<void> => {
    try { setFiles(await window.terminal.sessLogFiles()) } catch { /* ignore */ }
    try { setRec(await window.terminal.sessLogStatus()) } catch { /* ignore */ }
  }, [])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    const t = window.setInterval(() => void reload(), 3000)
    return () => { window.clearInterval(t) }
  }, [reload])

  const recording = rec.find((r) => r.id === activeId)

  const start = (): void => {
    if (activeId < 0) { setErr('需要活动的终端标签'); return }
    setErr('')
    void window.terminal.sessLogStart(activeId).then((r) => {
      if (!r.ok) setErr(r.error || '启动失败')
      void reload()
    })
  }
  const stop = (): void => {
    void window.terminal.sessLogStop(activeId).then(() => void reload())
  }
  const openPreview = (f: LogFile): void => {
    void window.terminal.sessLogRead(f.file).then((r) => {
      if (r.ok && r.content !== undefined) setPreview({ file: f.file.split('/').pop() || f.file, text: r.content })
      else setErr(r.error || '读取失败')
    })
  }
  const rename = (f: LogFile): void => {
    void (async () => {
      const cur = f.file.split('/').pop() || ''
      const nn = await askInput(setAsk, `重命名录像（当前 ${cur}）：`, cur.replace(/\.cast$/, ''))
      if (!nn || nn === cur) return
      const r = await window.terminal.sessLogRename(f.file, nn)
      if (!r.ok) setErr(r.error || '重命名失败')
      void reload()
    })()
  }
  const del = (f: LogFile): void => {
    void (async () => {
      if (!(await askConfirm(setAsk, `删除录像 ${f.file.split('/').pop()}？`))) return
      window.terminal.sessLogDelete(f.file)
      void reload()
    })()
  }

  return (
    <div className="panel" style={{ width: 340 }}>
      <div className="panel-head">
        <Circle size={12} strokeWidth={1.5} color={recording ? 'var(--status-danger)' : 'var(--text-muted)'} fill={recording ? 'var(--status-danger)' : 'none'} />
        <span className="panel-title">会话录制</span>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="刷新" onClick={() => void reload()}><RefreshCw size={11} strokeWidth={1.5} /></div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} strokeWidth={1.5} /></div>
      </div>

      <div className="panel-body" style={{ padding: '6px 8px' }}>
        {/* 录制状态 */}
        <div className="hue-card">
          <div className="hue-card-r1">
            {recording
              ? <>
                  <span className="sfx-job-dir up" style={{ background: 'var(--status-danger-soft)', color: 'var(--status-danger)' }}>●</span>
                  <span className="hue-tag">REC 标签 #{activeId}</span>
                  <span className="hue-size">{fmtSize(recording.bytes)}</span>
                </>
              : <span className="hue-stat">当前标签 #{activeId < 0 ? '—' : activeId} 未录制</span>}
            <span className="hue-grow" />
            {recording
              ? <button className="sfx-op danger" onClick={stop}><Square size={10} /> 停止</button>
              : <button className="sfx-op" onClick={start}><Circle size={10} /> 录制</button>}
          </div>
          {recording && <div className="hue-card-r2"><span className="hue-stat">{recording.file.split('/').pop()}</span></div>}
          {err && <div className="hue-card-r2"><span className="hue-stat" style={{ color: 'var(--status-danger)' }}>{err}</span></div>}
        </div>

        {/* 录像文件 */}
        <div className="hue-sec-title">录像文件 · {files.length}</div>
        {files.length === 0 && <div className="sfx-hint">无录像 — 在终端标签上点「录制」开始</div>}
        {files.slice().reverse().map((f) => (
          <div key={f.file} className="hue-card">
            <div className="hue-card-r1">
              <ScrollText size={11} strokeWidth={1.5} color="var(--status-info)" />
              <span className="hue-tag">{f.file.split('/').pop()}</span>
              <span className="hue-size">{fmtSize(f.file && f.size || 0)}</span>
            </div>
            <div className="hue-card-r2">
              <span className="hue-stat">{fmtTime(f.mtime)}</span>
              <span className="hue-grow" />
              <button className="sfx-op" onClick={() => openPreview(f)}><Play size={10} /> 回放</button>
              <button className="sfx-op" onClick={() => rename(f)}><Pencil size={10} /> 重命名</button>
              <button className="sfx-op danger" onClick={() => del(f)}><Trash2 size={10} /></button>
            </div>
          </div>
        ))}
      </div>

      {preview && <ReplayDialog file={preview.file} text={preview.text} onClose={() => setPreview(null)} />}
      {ask && <AskDialog ask={ask} onDone={(v) => { ask.resolve(v); setAsk(null) }} />}
    </div>
  )
}


/* 真回放：渐进渲染录制流（含输入回显与输出），播放/暂停/倍速/进度条 */
function ReplayDialog({ file, text, onClose }: { file: string; text: string; onClose: () => void }): JSX.Element {
  const CHUNK = 96
  const [pos, setPos] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const boxRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!playing) return
    const t = window.setInterval(() => {
      setPos((p) => {
        const n = Math.min(text.length, p + CHUNK * speed)
        if (n >= text.length) setPlaying(false)
        return n
      })
    }, 50)
    return () => { window.clearInterval(t) }
  }, [playing, speed, text])
  useEffect(() => { boxRef.current?.scrollTo(0, boxRef.current.scrollHeight) }, [pos])
  const pct = text.length ? Math.round((pos / text.length) * 100) : 0
  return (
    <div className="overlay" style={{ zIndex: 850 }} onClick={onClose}>
      <div className="dialog" style={{ width: 680, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Play size={13} color="var(--status-info)" />
          <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file}</span>
          <div className="dlg-x" onClick={onClose}><X size={13} /></div>
        </div>
        <div ref={boxRef} className="hue-build-log" style={{
          height: '48vh', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.5,
          background: 'var(--surface-terminal)', color: 'var(--text-primary)',
        }}>
          {ansiStrip(text.slice(0, pos))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
          <div className="dbx-prog-bar" style={{ flex: 1 }}><div className="dbx-prog-fill" style={{ width: `${pct}%` }} /></div>
          <span className="dbx-row-desc">{pct}%</span>
          <button className="dlg-btn" onClick={() => setPos(0)}>重来</button>
          <button className="dlg-btn primary" onClick={() => setPlaying((v) => !v)}>
            {playing ? <Pause size={11} /> : <Play size={11} />} {playing ? '暂停' : '播放'}
          </button>
          <button className="dlg-btn" onClick={() => setSpeed((v) => (v >= 8 ? 1 : v * 2))}>{speed}x</button>
        </div>
      </div>
    </div>
  )
}


/* 录制流 ANSI 清洗：CSI/OSC 转义、振铃、退格、光标控制序列剥离（纯文本回放可视化） */
function ansiStrip(src: string): string {
  return src
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?/g, '')   /* OSC（窗口标题等） */
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')                 /* CSI（颜色/光标） */
    .replace(/\x1b[@-Z\\-_]/g, '')                            /* 其他 ESC 序列 */
    .replace(/\x07/g, '')                                      /* 振铃 */
    .replace(/\x08/g, '')                                      /* 退格 */
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
}
