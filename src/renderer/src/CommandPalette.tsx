/* 命令面板（35 屏设计）— Ctrl+Shift+P 全局命令快速执行 */

import { useEffect, useRef, useState } from 'react'
import { Search, CornerDownLeft } from 'lucide-react'

export interface CmdEntry {
  id: string
  label: string
  hint?: string
  group: string
  run: () => void
}

export default function CommandPalette({ open, entries, onClose }: {
  open: boolean
  entries: CmdEntry[]
  onClose: () => void
}): JSX.Element | null {
  const [query, setQuery] = useState('')
  const [idx, setIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) { setQuery(''); setIdx(0); window.setTimeout(() => inputRef.current?.focus(), 50) }
  }, [open])

  const filtered = entries.filter((e) =>
    !query.trim() || e.label.toLowerCase().includes(query.toLowerCase()) || e.id.includes(query.toLowerCase())
  )

  const exec = (i: number): void => {
    const e = filtered[i]
    if (e) { onClose(); e.run() }
  }

  if (!open) return null

  return (
    <div className="overlay" style={{ zIndex: 1700, alignItems: 'flex-start', paddingTop: '10vh' }} onClick={onClose}>
      <div className="cmdk" onClick={(e) => e.stopPropagation()}>
        <div className="cmdk-input-row">
          <Search size={14} strokeWidth={1.5} color="var(--text-muted)" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIdx(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, filtered.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)) }
              if (e.key === 'Enter') { e.preventDefault(); exec(idx) }
              if (e.key === 'Escape') onClose()
            }}
            placeholder="输入命令名…"
            spellCheck={false}
          />
          <span className="cmdk-count">{filtered.length}</span>
        </div>
        <div ref={listRef} className="cmdk-list">
          {filtered.length === 0 && <div className="cmdk-empty">无匹配命令</div>}
          {filtered.map((e, i) => (
            <div
              key={e.id}
              className={`cmdk-item${i === idx ? ' sel' : ''}`}
              onMouseEnter={() => setIdx(i)}
              onClick={() => exec(i)}
            >
              <span className="cmdk-group">{e.group}</span>
              <span className="cmdk-label">{e.label}</span>
              {e.hint && <span className="cmdk-hint">{e.hint}</span>}
              {i === idx && <CornerDownLeft size={10} color="var(--text-muted)" style={{ marginLeft: 'auto' }} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
