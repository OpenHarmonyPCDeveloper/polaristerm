/* 笔记系统面板 — fileWriteNote/fileReadNote/fileSearchNotes/fileListNotes */

import { useCallback, useEffect, useState } from 'react'
import { X, NotebookPen, Search, Save, Trash2, FileText } from 'lucide-react'
import { askConfirm, type AskState } from './Ask'
import { AskDialog } from './Ask'

export default function NotesPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [notes, setNotes] = useState<Array<{ name: string; size: number }>>([])
  const [sel, setSel] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [dirty, setDirty] = useState(false)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Array<{ name: string; line: number; text: string }>>([])
  const [msg, setMsg] = useState('')
  const [ask, setAsk] = useState<AskState | null>(null)

  const reload = useCallback(async (): Promise<void> => {
    try {
      const r = await window.terminal.fileListNotes()
      if (r.ok && r.files) setNotes(r.files)
    } catch { /* ignore */ }
  }, [])
  useEffect(() => { void reload() }, [reload])

  const openNote = (name: string): void => {
    void window.terminal.fileReadNote(name).then((r) => {
      if (r.ok && r.content !== undefined) { setSel(name); setText(r.content); setDirty(false) }
      else setMsg(r.error || '读取失败')
    })
  }

  const newNote = (): void => {
    const name = `note-${new Date().toISOString().slice(5, 16).replace('T', '_')}.md`
    setSel(name); setText(''); setDirty(true)
  }

  const save = (): void => {
    if (!sel) return
    void window.terminal.fileWriteNote(sel, text).then((r) => {
      setMsg(r.ok ? `✓ 已保存 ${sel}` : `✗ ${r.error}`)
      setDirty(false)
      void reload()
    })
  }

  const del = (name: string): void => {
    void (async () => {
      if (!(await askConfirm(setAsk, `删除笔记 ${name}？`))) return
      const r = await window.terminal.fileDeleteNote(name)
      setMsg(r.ok ? `✓ 已删除 ${name}` : `✗ ${r.error}`)
      if (sel === name) { setSel(null); setText('') }
      void reload()
    })()
  }

  const search = (): void => {
    if (!query.trim()) { setHits([]); return }
    void window.terminal.fileSearchNotes(query.trim()).then((r) => {
      if (r.ok && r.hits) setHits(r.hits)
      else setHits([])
    })
  }

  return (
    <div className="panel" style={{ width: 380 }}>
      <div className="panel-head">
        <NotebookPen size={13} strokeWidth={1.5} color="var(--status-info)" />
        <span className="panel-title">笔记</span>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} /></div>
      </div>

      <div className="panel-body" style={{ padding: '6px 8px', display: 'flex', flexDirection: 'column' }}>
        {/* 搜索 */}
        <div className="hue-pullrow">
          <input value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') search() }}
            placeholder="全文搜索笔记…" spellCheck={false} />
          <button onClick={search}><Search size={11} /> 搜索</button>
        </div>
        {hits.length > 0 && (
          <div style={{ marginBottom: 6 }}>
            {hits.slice(0, 5).map((h, i) => (
              <div key={i} className="hue-card-r2" style={{ cursor: 'pointer' }} onClick={() => openNote(h.name)}>
                <span className="hue-stat">{h.name}:{h.line} {h.text.slice(0, 36)}</span>
              </div>
            ))}
          </div>
        )}

        {/* 编辑区 */}
        <div className="hue-pullrow">
          <span className="hue-stat" style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {sel || '（未打开）'}{dirty ? ' *' : ''}
          </span>
          <button onClick={newNote}>新建</button>
          <button onClick={save} disabled={!dirty || !sel}><Save size={11} /> 保存</button>
        </div>
        <textarea
          className="hue-build-ta"
          style={{ flex: 1, minHeight: 180, height: 'auto' }}
          value={text}
          onChange={(e) => { setText(e.target.value); setDirty(true) }}
          placeholder="选择下方笔记或新建…"
          spellCheck={false}
        />
        {msg && <div className="sfx-hint">{msg}</div>}

        {/* 文件列表 */}
        <div className="hue-sec-title">笔记 · {notes.length}</div>
        {notes.map((n) => (
          <div key={n.name} className="hue-card-r2" style={{ cursor: 'pointer' }} onClick={() => openNote(n.name)}>
            <FileText size={10} color="var(--text-muted)" />
            <span className="hue-stat" style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.name}</span>
            <span className="hue-size">{(n.size / 1024).toFixed(1)}K</span>
            <button className="sfx-iconbtn" onClick={(e) => { e.stopPropagation(); del(n.name) }}><Trash2 size={9} /></button>
          </div>
        ))}
      </div>
      {ask && <AskDialog ask={ask} onDone={(v) => { ask.resolve(v); setAsk(null) }} />}
    </div>
  )
}
