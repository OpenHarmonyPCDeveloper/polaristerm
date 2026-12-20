/* FTP 客户端 v2：多实例（与 SFTP 同构）+ 连接/浏览/传输
   实例 = 一个 FTP 连接目标（host:port + 用户），路径随实例保存/恢复
   API: ftpConnect/List/Upload/Download/Delete/Rename/Mkdir/Close/Status */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  X, ArrowUp, RefreshCw, FolderPlus, Pencil, Trash2, Folder, FileText,
  Download, Upload, Globe, LogOut, Plug,
} from 'lucide-react'
import { AskDialog, askConfirm, askInput, type AskState } from './Ask'

type FtpEntry = { name: string; isDir: boolean; size: number; mtime: number }

/* 实例：一个 FTP 连接（连接后记录 host 与 cwd） */
type FtpInst = {
  key: number
  connId: number | null
  host: string
  user: string
  cwd: string
}

let ftpInstSeq = 1

export default function FtpPanel({ initial, onClose }: {
  /* 新建连接引导窗/档案直连预填：nonce 变化时应用（有密码则直接连接） */
  initial?: { host: string; port: number; user: string; password?: string; nonce: number } | null
  onClose: () => void
}): JSX.Element {
  /* 表单（未连接实例时显示） */
  const [form, setForm] = useState({ host: '', port: '21', user: 'anonymous', password: '' })
  /* 多实例 */
  const [insts, setInsts] = useState<FtpInst[]>([])
  const [instKey, setInstKey] = useState(-1)
  const inst = insts.find((i) => i.key === instKey)
  const connId = inst?.connId ?? null
  const [cwd, setCwd] = useState('')
  const [entries, setEntries] = useState<FtpEntry[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ask, setAsk] = useState<AskState | null>(null)
  const [showForm, setShowForm] = useState(true)

  const list = useCallback(async (id: number, p: string): Promise<void> => {
    setBusy(true); setErr('')
    try {
      const r = await window.terminal.ftpList(id, p)
      if (r.ok && r.entries) {
        setEntries(r.entries.sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1)))
        if (r.cwd) setCwd(r.cwd)
        setSel(null)
      } else setErr(r.error || '读取失败')
    } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }, [])

  const connect = (): void => connectVals(form.host, form.port, form.user, form.password)

/* 网络错误码 → 中文提示 */
const ftpErrZh = (e: string): string => {
  if (/ENETUNREACH/i.test(e)) return '无法连接服务器（网络不可达）——请检查网络或服务器地址'
  if (/ECONNREFUSED/i.test(e)) return '连接被拒绝——端口未开放或 FTP 服务未启动'
  if (/ETIMEDOUT/i.test(e)) return '连接超时——服务器无响应'
  if (/EHOSTUNREACH/i.test(e)) return '主机不可达——检查地址与路由'
  if (/EAI_AGAIN|getaddrinfo/i.test(e)) return '域名解析失败——检查地址拼写'
  if (/530/i.test(e)) return '登录失败——账号或密码错误'
  if (/220|421/i.test(e)) return '服务不可用或过多连接——稍后重试'
  return e
}
  const connectVals = (host: string, port: string, user: string, password: string): void => {
    if (!host.trim() || busy) return
    setBusy(true); setErr(''); setStatus('连接中…')
    void window.terminal.ftpConnect({ host: host.trim(), port: Number(port) || 21, user: user.trim() || 'anonymous', password }).then((r) => {
      setBusy(false)
      if (r.ok && r.connId !== undefined) {
        const key = ftpInstSeq++
        setInsts((cur) => [...cur, { key, connId: r.connId!, host: `${host.trim()}:${port}`, user: user.trim(), cwd: r.cwd || '/' }])
        setInstKey(key)
        setShowForm(false)
        setCwd(r.cwd || '/')
        setStatus(`已连接 ${host.trim()}:${port}`)
        void list(r.connId!, r.cwd || '/')
      } else {
        setStatus(''); setErr(ftpErrZh(r.error || '连接失败'))
      }
    })
  }

  /* 引导窗预填（nonce 驱动）：有密码直连，无密码仅回填表单 */
  const lastNonce = useRef(0)
  useEffect(() => {
    if (!initial || initial.nonce === lastNonce.current) return
    lastNonce.current = initial.nonce
    setForm({ host: initial.host, port: String(initial.port || 21), user: initial.user || 'anonymous', password: initial.password || '' })
    setShowForm(true)
    if (initial.password) connectVals(initial.host, String(initial.port || 21), initial.user, initial.password)
  }, [initial])

  const disconnectInst = (k: number): void => {
    const target = insts.find((i) => i.key === k)
    if (target?.connId !== null) void window.terminal.ftpClose(target!.connId!)
    setInsts((cur) => {
      const next = cur.filter((i) => i.key !== k)
      if (k === instKey) {
        const fb = next[0]
        if (fb) { setInstKey(fb.key); setCwd(fb.cwd); void list(fb.connId!, fb.cwd) }
        else { setInstKey(-1); setCwd(''); setEntries([]); setStatus('') }
      }
      return next
    })
  }

  const switchInst = (k: number): void => {
    if (k === instKey) return
    setInsts((cur) => cur.map((i) => i.key === instKey ? { ...i, cwd } : i))
    const target = insts.find((i) => i.key === k)
    if (target) {
      setInstKey(k); setCwd(target.cwd); setSel(null); setErr('')
      if (target.connId !== null) void list(target.connId, target.cwd || '/')
    }
  }

  const parent = (): void => {
    if (connId === null || !cwd) return
    const norm = cwd.replace(/\/+$/, '')
    const i = norm.lastIndexOf('/')
    void list(connId, i <= 0 ? '/' : norm.slice(0, i))
  }

  const downloadSel = (): void => {
    if (connId === null || !sel) return
    const e = entries.find((x) => x.name === sel)
    if (!e || e.isDir) return
    /* 保存路径走原生对话框：默认填源文件名，用户可改名改目录 */
    void window.terminal.workerSaveDialog(e.name).then((p0) => {
      if (!p0.ok || !p0.path) return
      setStatus(`↓ ${e.name} → ${p0.path}…`); setBusy(true)
      void window.terminal.ftpDownload(connId, `${cwd}/${e.name}`, p0.path).then((r) => {
        setBusy(false)
        setStatus(r.ok ? `✓ 已下载 → ${p0.path}` : `✗ ${r.error}`)
      })
    })
  }

  const uploadPick = (): void => {
    if (connId === null) return
    void window.terminal.huePickFile(false, '选择要上传的文件').then((pk) => {
      if (!pk.ok || !pk.path) return
      const name = pk.path.split('/').pop() || 'file'
      setStatus(`↑ ${name}…`); setBusy(true)
      void window.terminal.ftpUpload(connId, pk.path, `${cwd}/${name}`).then((r) => {
        setBusy(false)
        setStatus(r.ok ? `✓ 已上传 ${name}` : `✗ ${r.error}`)
        void list(connId, cwd)
      })
    })
  }

  const opErr = (r: { ok: boolean; error?: string }, what: string): boolean => {
    if (!r.ok) { setErr(`${what}：${r.error || '失败'}`); return false }
    setErr('')
    return true
  }
  const mkdir = (): void => {
    if (connId === null) return
    void (async () => {
      const name = await askInput(setAsk, '新建目录名')
      if (!name) return
      if (!opErr(await window.terminal.ftpMkdir(connId, `${cwd}/${name}`), '新建')) return
      void list(connId, cwd)
    })()
  }
  const rename = (): void => {
    if (connId === null || !sel) return
    void (async () => {
      const nn = await askInput(setAsk, `重命名 ${sel}`, sel)
      if (!nn || nn === sel) return
      if (!opErr(await window.terminal.ftpRename(connId, `${cwd}/${sel}`, `${cwd}/${nn}`), '改名')) return
      void list(connId, cwd)
    })()
  }
  const del = (): void => {
    if (connId === null || !sel) return
    void (async () => {
      if (!(await askConfirm(setAsk, `删除 ${sel}？`))) return
      const e = entries.find((x) => x.name === sel)
      if (!opErr(await window.terminal.ftpDelete(connId, `${cwd}/${sel}`, !!e && e.isDir), '删除')) return
      void list(connId, cwd)
    })()
  }

  return (
    <div className="panel" style={{ width: 380 }}>
      <div className="panel-head">
        <Globe size={13} strokeWidth={1.5} color="var(--status-info)" />
        <span className="panel-title">FTP</span>
        {insts.length > 0 && (
          <div className="sfx-itabs">
            {insts.map((i) => (
              <div key={i.key} className={`sfx-itab${i.key === instKey ? ' on' : ''}`}
                onClick={() => switchInst(i.key)}
                title={`${i.user}@${i.host}`}>
                <Globe size={9} strokeWidth={1.6} />
                <span className="sfx-itab-host">{i.host}</span>
                <span className="sfx-itab-x" title="断开"
                  onClick={(e) => { e.stopPropagation(); disconnectInst(i.key) }}>×</span>
              </div>
            ))}
          </div>
        )}
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} strokeWidth={1.5} /></div>
      </div>

      {showForm ? (
        <div className="panel-body" style={{ padding: 10 }}>
          <div className="hue-build-form">
            <div className="dlg-grid">
              <label className="dlg-field" style={{ flex: 2 }}>主机<input className="dlg-input" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} placeholder="192.0.2.20" autoFocus spellCheck={false} /></label>
              <label className="dlg-field" style={{ flex: 1 }}>端口<input className="dlg-input" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} spellCheck={false} /></label>
            </div>
            <label className="dlg-field">用户名<input className="dlg-input" value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} spellCheck={false} /></label>
            <label className="dlg-field">密码<input className="dlg-input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
              onKeyDown={(e) => { if (e.key === 'Enter') connect() }} /></label>
            <button className="hue-build-btn" disabled={!form.host.trim() || busy} onClick={connect}>
              <Plug size={11} /> {busy ? '连接中…' : '连接'}
            </button>
          </div>
          {err && <div className="sfx-hint err" style={{ marginTop: 8 }}>{err}</div>}
          <div className="sfx-hint">连接后可添加更多实例</div>
        </div>
      ) : (
        <>
          <div className="hue-overview">{status || cwd}</div>
          {/* 已连接实例视图 */}
          {inst && inst.connId === null ? (
            <div className="sfx-hint" style={{ padding: 20 }}>连接断开</div>
          ) : (
            <>
              <div className="sfx-pathrow" style={{ padding: '6px 8px' }}>
                <input
                  className="sfx-path"
                  value={cwd}
                  onChange={(e) => setCwd(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && connId !== null) void list(connId, (e.target as HTMLInputElement).value) }}
                  spellCheck={false}
                />
                <button className="sfx-iconbtn" title="上级" onClick={parent}><ArrowUp size={11} /></button>
                <button className="sfx-iconbtn" title="刷新" onClick={() => connId !== null && void list(connId, cwd)}><RefreshCw size={11} /></button>
              </div>
              <div className="sfx-list" style={{ flex: 1, minHeight: 0 }}>
                {busy && <div className="sfx-hint">读取中…</div>}
                {!busy && err && <div className="sfx-hint err">{err}</div>}
                {!busy && !err && entries.length === 0 && <div className="sfx-hint">(空目录)</div>}
                {entries.map((e) => (
                  <div key={e.name} className={`sfx-row${sel === e.name ? ' sel' : ''}`}
                    onClick={() => setSel(e.name)}
                    onDoubleClick={() => { if (e.isDir && connId !== null) void list(connId, `${cwd}/${e.name}`) }}>
                    {e.isDir
                      ? <Folder size={12} strokeWidth={1.5} color="var(--status-info)" style={{ flexShrink: 0 }} />
                      : <FileText size={12} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
                    <span className="sfx-name">{e.name}</span>
                    <span className="sfx-size">{e.isDir ? '' : `${(e.size / 1024).toFixed(1)} K`}</span>
                  </div>
                ))}
              </div>
              <div className="sfx-ops">
                <button className="sfx-op" onClick={uploadPick}><Upload size={10} /> 上传</button>
                <button className="sfx-op" disabled={!sel} onClick={downloadSel}><Download size={10} /> 下载</button>
                <button className="sfx-op" onClick={mkdir}><FolderPlus size={10} /> 新建</button>
                <button className="sfx-op" disabled={!sel} onClick={rename}><Pencil size={10} /> 改名</button>
                <button className="sfx-op danger" disabled={!sel} onClick={del}><Trash2 size={10} /> 删除</button>
              </div>
            </>
          )}
          {/* 新实例入口 */}
          <div style={{ padding: '4px 8px', borderTop: '1px solid var(--border-subtle)' }}>
            <button className="sfx-iadd" style={{ width: '100%' }} onClick={() => setShowForm(true)}>
              <Plug size={10} /> 新连接
            </button>
          </div>
        </>
      )}
      {ask && (
        <AskDialog ask={ask} onDone={(v) => { ask.resolve(v); setAsk(null) }} />
      )}
    </div>
  )
}
