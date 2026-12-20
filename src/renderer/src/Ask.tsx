/* 应用内确认/输入对话框（替代原生 confirm/prompt——原生弹窗阻塞渲染线程、
   e2e 无法驱动、且与应用设计体系不一致）。SFTP 面板与会话管理器共用。 */

import { useState } from 'react'

export interface AskState {
  kind: 'confirm' | 'input'
  title: string
  value: string
  danger: boolean
  okText: string
  resolve: (v: string | boolean | null) => void
}

export function AskDialog({ ask, onDone }: { ask: AskState; onDone: (v: string | boolean | null) => void }): JSX.Element {
  const [val, setVal] = useState(ask.value)
  return (
    <div className="overlay" style={{ zIndex: 800 }} onClick={() => onDone(null)}>
      <div className="dialog" style={{ minWidth: 320 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.5, marginBottom: 14 }}>{ask.title}</div>
        {ask.kind === 'input' && (
          <input
            autoFocus
            value={val}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && val) onDone(val) }}
            spellCheck={false}
            className="dlg-input"
            style={{ marginBottom: 14 }}
          />
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="dlg-btn" onClick={() => onDone(null)}>取消</button>
          <button
            className={`dlg-btn primary${ask.danger ? ' danger' : ''}`}
            style={ask.danger ? { background: 'var(--status-danger)', borderColor: 'var(--status-danger)' } : undefined}
            onClick={() => onDone(ask.kind === 'confirm' ? true : val || null)}
          >
            {ask.okText}
          </button>
        </div>
      </div>
    </div>
  )
}

/* Promise 化 helper：setAsk 包装（SftpPanel 式用法） */
export type AskSetter = (a: AskState | null) => void

/* okText 缺省按 danger 兜底（删除/确定）——非删除语义的危险确认必须显式传动词
   （关闭/断开/停止…），否则红钮文案与动作不符（SSH 关窗显示"删除"的教训） */
export function askConfirm(setAsk: AskSetter, title: string, danger = true, okText = ''): Promise<boolean> {
  return new Promise((resolve) => setAsk({ kind: 'confirm', title, value: '', danger, okText: okText || (danger ? '删除' : '确定'), resolve: (v) => resolve(v === true) }))
}

export function askInput(setAsk: AskSetter, title: string, def = ''): Promise<string | null> {
  return new Promise((resolve) => setAsk({ kind: 'input', title, value: def, danger: false, okText: '确定', resolve: (v) => resolve(typeof v === 'string' ? v : null) }))
}
