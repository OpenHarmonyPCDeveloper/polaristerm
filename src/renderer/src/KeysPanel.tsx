/* SSH 密钥管理面板 — keysList/keysGenerate/keysReadPub/khTestRotate */

import { useCallback, useEffect, useState } from 'react'
import { X, KeyRound, Plus, RefreshCw, Copy, Check } from 'lucide-react'
import { AskDialog, askInput, type AskState } from './Ask'

type KeyMeta = { name: string; algo: string; bits: number; hasPub: boolean; fp: string }

/* 「复制公钥」：读到公钥内容并且写进了剪贴板才算成功；读不到、或者写不进去时返回失败 */
export async function copyPublicKey(
  readPub: (name: string) => Promise<{ ok: boolean; line?: string }>,
  writeText: (text: string) => Promise<void>,
  name: string,
): Promise<boolean> {
  try {
    const pub = await readPub(name)
    if (!pub.ok || !pub.line) return false
    await writeText(pub.line)
  } catch { return false }
  return true
}

export default function KeysPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [keys, setKeys] = useState<KeyMeta[]>([])
  const [ask, setAsk] = useState<AskState | null>(null)
  const [copied, setCopied] = useState('')
  const [err, setErr] = useState('')

  const reload = useCallback(async (): Promise<void> => {
    try { setKeys(await window.terminal.keysList()) } catch { setKeys([]) }
  }, [])
  useEffect(() => { void reload() }, [reload])

  const gen = (): void => {
    void (async () => {
      const name = await askInput(setAsk, '密钥名称（如 deploy-key）')
      if (!name) return
      setErr('生成中…')
      const r = await window.terminal.keysGenerate('ed25519', 256, name, '')
      setErr(r.ok ? `✓ 已生成 ${r.meta?.name}（${r.meta?.algo}）` : `✗ ${r.error}`)
      void reload()
    })()
  }

  /* 只有复制成功才把按钮切换成「已复制」 */
  const copyPub = (name: string): void => {
    void copyPublicKey((n) => window.terminal.keysReadPub(n), (text) => navigator.clipboard.writeText(text), name).then((ok) => {
      if (!ok) return
      setCopied(name)
      window.setTimeout(() => setCopied(''), 1500)
    })
  }

  return (
    <div className="panel" style={{ width: 340 }}>
      <div className="panel-head">
        <KeyRound size={13} strokeWidth={1.5} color="var(--status-info)" />
        <span className="panel-title">密钥管理</span>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="刷新" onClick={() => void reload()}><RefreshCw size={11} /></div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} /></div>
      </div>
      <div className="panel-body" style={{ padding: '6px 8px' }}>
        <div className="hue-pullrow">
          <input disabled placeholder="Ed25519 生成（推荐）" style={{ flex: 1 }} />
          <button onClick={gen}><Plus size={11} /> 生成密钥</button>
        </div>
        {err && <div className="sfx-hint" style={{ color: err.startsWith('✓') ? 'var(--status-success)' : 'var(--status-danger)' }}>{err}</div>}
        <div className="hue-sec-title">密钥 · {keys.length}</div>
        {keys.length === 0 && <div className="sfx-hint">无密钥——点上方「生成密钥」创建 Ed25519</div>}
        {keys.map((k) => (
          <div key={k.name} className="hue-card">
            <div className="hue-card-r1">
              <KeyRound size={11} color="var(--status-info)" />
              <span className="hue-tag">{k.name}</span>
              <span className="hue-size">{k.algo} {k.bits}</span>
            </div>
            <div className="hue-card-r2">
              <span className="hue-stat" title={k.fp}>{k.fp.slice(0, 24)}…</span>
              <span className="hue-grow" />
              {k.hasPub && (
                <button className="sfx-op" onClick={() => copyPub(k.name)}>
                  {copied === k.name ? <Check size={10} color="var(--status-success)" /> : <Copy size={10} />} 公钥
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {ask && <AskDialog ask={ask} onDone={(v) => { ask.resolve(v); setAsk(null) }} />}
    </div>
  )
}
