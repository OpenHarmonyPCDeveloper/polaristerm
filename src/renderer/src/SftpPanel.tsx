/* SFTP 双栏文件面板 — 本地/远程浏览 + 传输队列
   API: sfxRoots/sfxLocalList/sfxLocalMkdir/Rename/Delete
        sfxSftpList/Mkdir/Rename/Delete/Chmod  sfxTransfer/Pause/Resume/Cancel/Jobs/onSfxXfer */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  X, ArrowUp, RefreshCw, FolderPlus, Pencil, Trash2, ArrowRight, ArrowLeft, Upload, Download, Plug, RotateCcw,
  Folder, FileText, Pause, Play, XCircle, HardDrive, Server,
} from 'lucide-react'
import { AskDialog, askConfirm, askInput, askNotice, type AskState } from './Ask'
import { Dialog, DialogError } from './Dialog'

type Entry = { name: string; dir: boolean; size: number }

type XferJob = {
  id: number
  kind: 'upload' | 'download'
  state: string // queued | running | paused | done | error | canceled
  localPath: string
  remotePath: string
  bytes: number
  total: number
  speed: number
  error?: string
}

const fmtSize = (n: number): string => {
  if (n < 1024) return `${n} B`
  if (n < 1048576) return `${(n / 1024).toFixed(1)} K`
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} M`
  return `${(n / 1073741824).toFixed(2)} G`
}

const parentOf = (p: string): string => {
  const norm = p.replace(/\/+$/, '')
  const i = norm.lastIndexOf('/')
  if (i <= 0) return '/'
  return norm.slice(0, i)
}

const joinPath = (dir: string, name: string): string =>
  dir.endsWith('/') ? dir + name : dir + '/' + name

/* 远程文件内联编辑器（SFTP-08 通道 sfxEditFetch/sfxEditSave，上限 1MB） */
/* 仅 SFTP 直连引导子窗：不开终端标签，直接建立文件传输通道 */
function SftpGuide({ onClose, onConnect }: {
  onClose: () => void
  onConnect: (o: { host: string; port: number; username: string; password: string }) => Promise<string | undefined>
}): JSX.Element {
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  /* 连接失败时的一句话说明；原始的错误信息收在「详情」里 */
  const [err, setErr] = useState<{ summary: string; detail?: string } | null>(null)
  const go = (): void => {
    if (!host.trim() || !username.trim() || busy) return
    setBusy(true); setErr(null)
    void onConnect({ host: host.trim(), port: Number(port) || 22, username: username.trim(), password }).then((e) => {
      setBusy(false)
      if (e) setErr({ summary: '连接失败。请检查主机、端口、用户名和密码。', detail: e === '连接失败' ? undefined : e })
      else onClose()
    })
  }
  return (
    <div className="overlay" style={{ zIndex: 820 }} onClick={onClose}>
      <div className="dialog" style={{ minWidth: 360 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Plug size={16} strokeWidth={1.5} color="var(--status-info)" />
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>仅 SFTP 直连</span>
          <div style={{ flex: 1 }} />
          <div className="menubar-ctrl" onClick={onClose}><X size={14} /></div>
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginBottom: 16, lineHeight: 1.5 }}>
          建立文件传输通道，不打开终端。
        </div>
        <div className="dlg-grid">
          <label className="dlg-field" style={{ flex: 2 }}>主机<input className="dlg-input" value={host} onChange={(e) => setHost(e.target.value)} placeholder="192.0.2.20" autoFocus spellCheck={false} /></label>
          <label className="dlg-field" style={{ flex: 1 }}>端口<input className="dlg-input" value={port} onChange={(e) => setPort(e.target.value)} spellCheck={false} /></label>
        </div>
        <label className="dlg-field">用户名<input className="dlg-input" value={username} onChange={(e) => setUsername(e.target.value)} spellCheck={false} /></label>
        <label className="dlg-field">密码<input className="dlg-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') go() }} /></label>
        {err && <div style={{ marginBottom: 10 }}><DialogError summary={err.summary} detail={err.detail} /></div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="dlg-btn" onClick={onClose}>取消</button>
          <button className="dlg-btn primary" disabled={!host.trim() || !username.trim() || busy} onClick={go}>
            {busy ? '连接中…' : '连接'}
          </button>
        </div>
      </div>
    </div>
  )
}

function RemoteEditor({ path, initial, connected, onClose, onSave, onDirtyChange }: {
  path: string
  initial: string
  /** 编辑的文件所在的那条连接是否还是当前连接；不是时保存不了 */
  connected: boolean
  /** 关闭编辑器。有没保存的修改时先由编辑器询问，用户确认放弃后才调用 */
  onClose: () => void
  onSave: (content: string) => Promise<string | undefined>  // 返回错误文本（成功为 undefined）
  onDirtyChange: (dirty: boolean) => void
}): JSX.Element {
  const [val, setVal] = useState(initial)
  /* 最近一次保存（或打开时）的内容：当前内容与它不同就是有没保存的修改 */
  const [savedText, setSavedText] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(0)
  /* 保存失败时的一句话说明；原始的错误信息收在「详情」里 */
  const [err, setErr] = useState<{ summary: string; detail?: string } | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const dirty = val !== savedText
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  const save = (): void => {
    if (!dirty || saving) return
    setSaving(true); setErr(null)
    void onSave(val).then((e) => {
      setSaving(false)
      /* 连接已断开时 onSave 返回的就是完整的说明；其余情况返回原始的错误信息 */
      if (e) setErr(connected ? { summary: '保存失败。需要保留的内容请先复制出去。', detail: e === '保存失败' ? undefined : e } : { summary: e })
      else { setSavedText(val); setSaved(Date.now()) }
    })
  }
  /* 右上角的关闭、底部的「关闭」、点编辑器外面，都走这里 */
  const requestClose = (): void => {
    if (dirty) setConfirmDiscard(true)
    else onClose()
  }
  return (
    <>
    <div className="overlay" style={{ zIndex: 850 }} onClick={requestClose}>
      <div className="dialog" style={{ width: 640, maxWidth: '90vw' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <FileText size={13} strokeWidth={1.5} color="var(--status-info)" />
          <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{path}</span>
          {saving && <span style={{ fontSize: 9, color: 'var(--status-info)' }}>保存中…</span>}
          {!saving && dirty && <span style={{ fontSize: 9, color: 'var(--status-warning)' }}>已修改</span>}
          {!saving && !dirty && saved > 0 && <span style={{ fontSize: 9, color: 'var(--status-success)' }}>已保存</span>}
          {!connected && <span style={{ fontSize: 9, color: 'var(--status-danger)' }}>连接已断开</span>}
          <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={requestClose}><X size={12} /></div>
        </div>
        <textarea
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => { if (e.ctrlKey && e.key === 's') { e.preventDefault(); save() } }}
          spellCheck={false}
          style={{
            width: '100%', height: '48vh', resize: 'vertical',
            border: '1px solid var(--border-default)', borderRadius: 8,
            background: 'var(--surface-terminal)', color: 'var(--text-primary)',
            fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.5,
            padding: 10, outline: 'none', tabSize: 4,
          }}
        />
        {err && <div style={{ marginTop: 8 }}><DialogError summary={err.summary} detail={err.detail} /></div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
          <button className="dlg-btn" onClick={requestClose}>关闭</button>
          <button
            className="dlg-btn primary"
            disabled={!dirty || saving}
            onClick={save}
          >
            保存 (Ctrl+S)
          </button>
        </div>
      </div>
    </div>
    {/* 询问框放在编辑器的遮罩之外：点它的遮罩等同「继续编辑」，不会连带触发编辑器的关闭 */}
    {confirmDiscard && (
      <Dialog title="放弃未保存的修改？" width={360}
        onClose={() => setConfirmDiscard(false)} onSubmit={onClose}>
        <div className="dlg-body">
          <p className="dlg-text dlg-text--secondary">{path.split('/').pop()} 里的修改还没有保存，关闭后将丢掉。</p>
        </div>
        <div className="dlg-actions">
          <button className="dlg-btn" type="button" onClick={() => setConfirmDiscard(false)} data-autofocus="true">继续编辑</button>
          <button className="dlg-btn primary danger" type="submit">放弃修改</button>
        </div>
      </Dialog>
    )}
    </>
  )
}

function EntryRow({ e, selected, onClick, onDoubleClick }: {
  e: Entry; selected: boolean; onClick: (ev: React.MouseEvent) => void; onDoubleClick: () => void
}): JSX.Element {
  return (
    <div
      className={`sfx-row${selected ? ' sel' : ''}`}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      {e.dir
        ? <Folder size={12} strokeWidth={1.5} color="var(--status-info)" style={{ flexShrink: 0 }} />
        : <FileText size={12} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
      <span className="sfx-name" title={e.name}>{e.name}</span>
      <span className="sfx-size">{e.dir ? '' : fmtSize(e.size)}</span>
    </div>
  )
}

function FileColumn({ tag, path, setPath, onCommitPath, onRefresh, entries, loading, error, selected, onPick, lastAnchor, onMkdir, onRename, onDelete, extraOps, headAction }: {
  tag: string
  path: string
  setPath: (p: string) => void
  onCommitPath: (p: string) => void
  onRefresh: () => void
  entries: Entry[]
  loading: boolean
  error?: string
  selected: Set<string>
  onPick: (name: string, ev: React.MouseEvent) => void
  lastAnchor: string | null
  onMkdir: () => void
  onRename: () => void
  onDelete: () => void
  extraOps?: React.ReactNode
  headAction?: React.ReactNode
}): JSX.Element {
  /* 本地路径编辑态：编辑期间不跟随外部 path，失焦/回车提交，无效则回退 */
  const [editPath, setEditPath] = useState(path)
  useEffect(() => { setEditPath(path) }, [path])
  const commit = (): void => {
    const v = editPath.trim()
    if (!v || v === path) { setEditPath(path); return }
    onCommitPath(v)
    /* 400ms 后拉回：成功时 path 已更新（useEffect 同步）；失败时 path 不变（手动复位） */
    window.setTimeout(() => setEditPath((cur) => cur === v ? path : cur), 400)
  }
  const sorted = [...entries].sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
  return (
    <div className="sfx-col">
      <div className="sfx-colhead">
        {tag === 'local' ? <HardDrive size={10} strokeWidth={1.5} /> : <Server size={10} strokeWidth={1.5} />}
        {tag === 'local' ? '本地' : '远程'}
        <span className="sfx-grow" />
        {headAction}
      </div>
      <div className="sfx-pathrow">
        <input
          className="sfx-path"
          value={editPath}
          onChange={(e) => setEditPath(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); commit() } if (e.key === 'Escape') setEditPath(path) }}
          onBlur={commit}
          spellCheck={false}
        />
        <button className="sfx-iconbtn" title="上级目录" onClick={() => setPath(parentOf(path))}><ArrowUp size={11} /></button>
        <button className="sfx-iconbtn" title="刷新" onClick={onRefresh}><RefreshCw size={11} /></button>
      </div>
      <div className="sfx-list">
        {loading && <div className="sfx-hint">加载中…</div>}
        {!loading && error && <div className="sfx-hint err">{error}</div>}
        {!loading && !error && sorted.length === 0 && <div className="sfx-hint">(空目录)</div>}
        {sorted.map((e) => (
          <EntryRow
            key={e.name}
            e={e}
            selected={selected.has(e.name)}
            onClick={(ev) => onPick(e.name, ev)}
            onDoubleClick={() => { if (e.dir) { setPath(joinPath(path, e.name)); } }}
          />
        ))}
      </div>
      <div className="sfx-ops">
        <button className="sfx-op" onClick={onMkdir}><FolderPlus size={10} /> 新建</button>
        <button className="sfx-op" disabled={selected.size === 0} onClick={onRename}><Pencil size={10} /> 重命名</button>
        <button className="sfx-op danger" disabled={selected.size === 0} onClick={onDelete}><Trash2 size={10} /> 删除</button>
        {extraOps}
      </div>
    </div>
  )
}

type Inst = { key: number; sid: number | null; host: string; standalone: boolean; localPath: string; remotePath: string }

/* 跟随 SSH 标签的传输目标：它跟随的连接关闭后改跟另一条连接；已经没有连接时编号置空，面板显示「未建立连接」。
   仅用于文件传输的连接不跟随标签，不受影响 */
export function retargetInstances(insts: Inst[], sshSessions: Array<{ ptyId: number; host: string }>): Inst[] {
  return insts.map((i) => {
    if (i.standalone) return i
    const alive = sshSessions.some((x) => x.ptyId === i.sid)
    if (alive) return i
    const next = sshSessions[0]
    return next ? { ...i, sid: next.ptyId, host: next.host } : { ...i, sid: null }
  })
}

export default function SftpPanel({ sshId: propSshId, sshHost, sshSessions = [], onClose }: {
  sshId: number | null; sshHost?: string; sshSessions?: Array<{ ptyId: number; host: string }>; onClose: () => void
}): JSX.Element {
  /* 本地侧 */
  const [localPath, setLocalPath] = useState('')
  const [localEntries, setLocalEntries] = useState<Entry[]>([])
  const [localSel, setLocalSel] = useState<Set<string>>(new Set())
  const [localAnchor, setLocalAnchor] = useState<string | null>(null)
  const [localErr, setLocalErr] = useState<string | undefined>()
  /* 远程侧 */
  const [remotePath, setRemotePath] = useState('')
  const [remoteEntries, setRemoteEntries] = useState<Entry[]>([])
  const [remoteSel, setRemoteSel] = useState<Set<string>>(new Set())
  const [remoteAnchor, setRemoteAnchor] = useState<string | null>(null)
  const [remoteErr, setRemoteErr] = useState<string | undefined>()
  const [loading, setLoading] = useState({ local: false, remote: false })
  /* 刷新序列号：同路径刷新时 bump 触发 effect 重载（setPath(同值) 不会触发） */
  const [localSeq, setLocalSeq] = useState(0)
  const [remoteSeq, setRemoteSeq] = useState(0)
  const [limitKb, setLimitKb] = useState(0)
  useEffect(() => { void window.terminal.sfxGetLimit().then((bps) => setLimitKb(bps > 0 ? Math.round(bps / 1024) : 0)).catch(() => undefined) }, [])
  /* 队列 */
  const [jobs, setJobs] = useState<XferJob[]>([])
  const [ask, setAsk] = useState<AskState | null>(null)
  /* 多实例：每个实例一个传输目标（跟随 SSH 标签 或 仅SFTP直连）；路径随实例保存/恢复 */
  const [insts, setInsts] = useState<Inst[]>([])
  const [instKey, setInstKey] = useState(-1)
  const [guide, setGuide] = useState(false)
  const instSeq = useRef(1)
  const inst = insts.find((i) => i.key === instKey)
  const sshId = inst?.sid ?? null
  /* 默认实例：跟随当前活动 SSH 标签（其 sid 随标签存亡同步） */
  useEffect(() => {
    setInsts((cur) => {
      if (cur.length > 0 || propSshId === null) return cur
      const k = instSeq.current++
      setInstKey(k)
      return [{ key: k, sid: propSshId, host: sshHost || String(propSshId), standalone: false, localPath: '', remotePath: '.' }]
    })
  }, [propSshId, sshHost])
  useEffect(() => {
    setInsts((cur) => retargetInstances(cur, sshSessions))
  }, [sshSessions])
  /* 换了连接，或连接关闭：远程的列表与选中项属于原来那条连接，清掉 */
  useEffect(() => {
    setRemoteEntries([]); setRemoteSel(new Set()); setRemoteAnchor(null); setRemoteErr(undefined)
  }, [sshId])
  /* 队列分类 TAB（迅雷式）：传输中 / 已完成 / 失败 */
  const [qtab, setQtab] = useState<'active' | 'done' | 'fail'>('active')
  /* 打开着的远程文件编辑器：路径、打开时的内容、编辑的是哪条连接（sid）上的文件 */
  const [editor, setEditor] = useState<{ path: string; content: string; sid: number } | null>(null)
  /* 编辑器里有没有未保存的修改（RemoteEditor 报上来的最新值） */
  const editorDirtyRef = useRef(false)
  /* 换了连接，或连接关闭：没有未保存修改的编辑器一并关闭；有修改的留着，让用户先复制走或确认放弃 */
  useEffect(() => { if (!editorDirtyRef.current) setEditor(null) }, [sshId])
  const jobsRef = useRef<XferJob[]>([])
  const setJobsBoth = (js: XferJob[]): void => { jobsRef.current = js; setJobs(js) }

  /* 初始：本地 roots / 远程 home（实例路径为空时落默认） */
  useEffect(() => {
    void (async () => {
      let root = ''
      try {
        const roots = await window.terminal.sfxRoots()
        root = roots[0]?.path || '/'
      } catch { root = '/' }
      setLocalPath((cur) => cur || root)
      setInsts((cur) => cur.map((i) => i.key === instKey && !i.localPath ? { ...i, localPath: root } : i))
      if (sshId !== null && !remotePath) setRemotePath('.')
    })()
  }, [sshId, instKey, remotePath])

  /* 本地列表 */
  const reloadLocal = useCallback(async (dir: string): Promise<void> => {
    if (!dir) return
    setLoading((l) => ({ ...l, local: true })); setLocalErr(undefined)
    try {
      const r = await window.terminal.sfxLocalList(dir)
      if (r.ok && r.entries) { setLocalEntries(r.entries); setLocalSel(new Set()); setLocalAnchor(null); lastGoodLocal.current = dir }
      else { setLocalErr(r.error || '读取失败'); setLocalPath(lastGoodLocal.current) }
    } catch (e) { setLocalErr((e as Error).message); setLocalPath(lastGoodLocal.current) }
    setLoading((l) => ({ ...l, local: false }))
  }, [])

  /* 远程列表（"." 首载时用 realpath 返回的绝对路径替换显示） */
  const reloadRemote = useCallback(async (dir: string): Promise<void> => {
    if (!dir || sshId === null) return
    setLoading((l) => ({ ...l, remote: true })); setRemoteErr(undefined)
    try {
      const r = await window.terminal.sfxSftpList(sshId, dir)
      if (r.ok && r.entries) {
        setRemoteEntries(r.entries); setRemoteSel(new Set()); setRemoteAnchor(null)
        lastGoodRemote.current = r.path || dir
        if (r.path && r.path !== dir) setRemotePath(r.path)
      }
      else { setRemoteErr(r.error || '读取失败'); setRemotePath(lastGoodRemote.current) }
    } catch (e) { setRemoteErr((e as Error).message); setRemotePath(lastGoodRemote.current) }
    setLoading((l) => ({ ...l, remote: false }))
  }, [sshId])

  /* path 或刷新序列变化即重载 */
  useEffect(() => { void reloadLocal(localPath) }, [localPath, localSeq, reloadLocal])
  useEffect(() => { if (remotePath) void reloadRemote(remotePath) }, [remotePath, remoteSeq, reloadRemote])

  /* 队列：轮询 + 事件双通道 */
  useEffect(() => {
    const off = window.terminal.onSfxXfer((j) => {
      const row = j as unknown as XferJob
      setJobsBoth(jobsRef.current.map((x) => (x.id === row.id ? { ...x, ...row } : x)))
    })
    const poll = window.setInterval(async () => {
      try {
        const js = (await window.terminal.sfxJobs()) as unknown as XferJob[]
        setJobsBoth(js)
      } catch { /* 主进程不可用时静默 */ }
    }, 1500)
    return () => { off(); window.clearInterval(poll) }
  }, [])

  const pushHint = (msg: string): void => {
    console.log('[sftp]', msg)
  }


  /* 多选：普通=单选，Ctrl=切换，Shift=从锚点范围选 */
  const sortedNames = (arr: Entry[]): string[] =>
    [...arr].sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1)).map((e) => e.name)
  const pickLocal = (name: string, ev: React.MouseEvent): void => {
    setLocalSel((cur) => {
      if (ev.ctrlKey || ev.metaKey) {
        const next = new Set(cur)
        if (next.has(name)) next.delete(name); else next.add(name)
        setLocalAnchor(name)
        return next
      }
      if (ev.shiftKey && localAnchor) {
        const names = sortedNames(localEntries)
        const i1 = names.indexOf(localAnchor); const i2 = names.indexOf(name)
        if (i1 >= 0 && i2 >= 0) { const next = new Set<string>(); for (let i = Math.min(i1, i2); i <= Math.max(i1, i2); i++) next.add(names[i]); return next }
      }
      setLocalAnchor(name)
      return new Set([name])
    })
  }
  const pickRemote = (name: string, ev: React.MouseEvent): void => {
    setRemoteSel((cur) => {
      if (ev.ctrlKey || ev.metaKey) {
        const next = new Set(cur)
        if (next.has(name)) next.delete(name); else next.add(name)
        setRemoteAnchor(name)
        return next
      }
      if (ev.shiftKey && remoteAnchor) {
        const names = sortedNames(remoteEntries)
        const i1 = names.indexOf(remoteAnchor); const i2 = names.indexOf(name)
        if (i1 >= 0 && i2 >= 0) { const next = new Set<string>(); for (let i = Math.min(i1, i2); i <= Math.max(i1, i2); i++) next.add(names[i]); return next }
      }
      setRemoteAnchor(name)
      return new Set([name])
    })
  }

  /* 路径提交：先验证可列出，失败不切换（输入框由 editPath useEffect 同步回有效路径） */
  const lastGoodLocal = useRef('')
  const lastGoodRemote = useRef('')
  const commitLocalPath = (v: string): void => {
    void window.terminal.sfxLocalList(v).then((r) => {
      if (r.ok) { setLocalPath(v) }
      else setLocalErr('路径无效：' + (r.error || '').slice(0, 60) + '（未切换）')
    })
  }
  const commitRemotePath = (v: string): void => {
    if (sshId === null) return
    void window.terminal.sfxSftpList(sshId, v).then((r) => {
      if (r.ok) { setRemotePath(r.path || v) }
      else setRemoteErr('路径无效：' + (r.error || '').slice(0, 60) + '（未切换）')
    })
  }

  /* 传输 */

  const doUpload = useCallback((): void => {
    if (sshId === null || localSel.size === 0) return
    for (const name of localSel) {
      void window.terminal.sfxTransfer('upload', sshId, joinPath(localPath, name), joinPath(remotePath, name))
    }
    pushHint(`上传 ${localSel.size} 项`)
  }, [sshId, localSel, localPath, remotePath])

  const doDownload = useCallback((): void => {
    if (sshId === null || remoteSel.size === 0) return
    for (const name of remoteSel) {
      void window.terminal.sfxTransfer('download', sshId, joinPath(localPath, name), joinPath(remotePath, name))
    }
    pushHint(`下载 ${remoteSel.size} 项`)
  }, [sshId, remoteSel, localPath, remotePath])

  /* 文件操作（应用内对话框交互，不阻塞渲染线程） */
  const askC = (title: string, danger = true): Promise<boolean> => askConfirm(setAsk, title, danger)
  const askI = (title: string, def = ''): Promise<string | null> => askInput(setAsk, title, def)

  const localMkdir = (): void => {
    void (async () => {
      const name = await askI('新建本地目录名')
      if (!name) return
      await window.terminal.sfxLocalMkdir(localPath, name)
      void reloadLocal(localPath)
    })()
  }
  const localRename = (): void => {
    if (localSel.size === 0) return
    void (async () => {
      const cur0 = [...localSel][0]; const nn = await askI(`重命名 ${cur0}`, cur0)
      if (!nn || nn === cur0) return
      await window.terminal.sfxLocalRename(localPath, cur0, nn)
      void reloadLocal(localPath)
    })()
  }
    const localDelete = (): void => {
    if (localSel.size === 0) return
    void (async () => {
      const cur0 = [...localSel][0]
      if (!(await askC(`删除本地 ${cur0}？`))) return
      await window.terminal.sfxLocalDelete(localPath, cur0)
      void reloadLocal(localPath)
    })()
  }
  const remoteMkdir = (): void => {
    if (sshId === null) return
    void (async () => {
      const name = await askI('新建远程目录名')
      if (!name) return
      await window.terminal.sfxSftpMkdir(sshId, joinPath(remotePath, name))
      void reloadRemote(remotePath)
    })()
  }
  const remoteRename = (): void => {
    if (sshId === null || remoteSel.size === 0) return
    void (async () => {
      const cur1 = [...remoteSel][0]; const nn = await askI(`重命名 ${cur1}`, cur1)
      if (!nn || nn === cur1) return
      await window.terminal.sfxSftpRename(sshId, joinPath(remotePath, cur1), joinPath(remotePath, nn))
      void reloadRemote(remotePath)
    })()
  }
  const remoteDelete = (): void => {
    if (sshId === null || remoteSel.size === 0) return
    void (async () => {
      if (!(await askC(`删除远程 ${[...remoteSel][0]}？`))) return
      await window.terminal.sfxSftpDelete(sshId, joinPath(remotePath, [...remoteSel][0]))
      void reloadRemote(remotePath)
    })()
  }
  const remoteChmod = (): void => {
    if (sshId === null || remoteSel.size === 0) return
    void (async () => {
      const mode = await askI(`chmod ${[...remoteSel][0]}（八进制）`, '644')
      if (!mode) return
      await window.terminal.sfxSftpChmod(sshId, joinPath(remotePath, [...remoteSel][0]), parseInt(mode, 8))
    })()
  }

  /* 远程文件内联编辑（>1MB 由主进程拒绝） */
  const remoteEdit = (): void => {
    if (sshId === null || remoteSel.size === 0) return
    const entry = remoteEntries.find((e) => remoteSel.has(e.name))
    if (!entry || entry.dir) return
    void (async () => {
      const p = joinPath(remotePath, [...remoteSel][0])
      const r = await window.terminal.sfxEditFetch(sshId, p)
      if (!r.ok || r.content === undefined) {
        void askNotice(setAsk, { title: '无法打开文件', body: `读取 ${[...remoteSel][0]} 失败。`, detail: r.error })
        return
      }
      editorDirtyRef.current = false
      setEditor({ path: p, content: r.content, sid: sshId })
    })()
  }

  /* 实例切换：当前路径写回，目标实例路径恢复 */
  const switchInst = (k: number): void => {
    if (k === instKey) return
    setInsts((cur) => cur.map((i) => i.key === instKey ? { ...i, localPath, remotePath } : i))
    const target = insts.find((i) => i.key === k)
    if (target) {
      setLocalPath(target.localPath)
      setRemotePath(target.remotePath)
      setLocalSel(new Set()); setRemoteSel(new Set())
      setInstKey(k)
    }
  }
  const closeInst = (k: number): void => {
    const target = insts.find((i) => i.key === k)
    if (target?.standalone && target.sid !== null) void window.terminal.sshDisconnect(target.sid)
    setInsts((cur) => {
      const next = cur.filter((i) => i.key !== k)
      if (k === instKey) {
        const fallback = next[0]
        if (fallback) {
          setLocalPath(fallback.localPath); setRemotePath(fallback.remotePath)
          setLocalSel(new Set()); setRemoteSel(new Set())
          setInstKey(fallback.key)
        } else {
          setInstKey(-1); setRemotePath('')
        }
      }
      return next
    })
  }
  /* 仅 SFTP 直连（headless：无终端标签） */
  const directConnect = async (o: { host: string; port: number; username: string; password: string }): Promise<string | undefined> => {
    const r = await window.terminal.sshConnectHeadless(o)
    if (!r.ok || r.id === undefined) return r.error || '连接失败'
    const key = instSeq.current++
    setInsts((cur) => [...cur, { key, sid: r.id!, host: o.host, standalone: true, localPath: '', remotePath: '.' }])
    setLocalPath((c) => c || localPath)
    setRemotePath('.')
    setInstKey(key)
    return undefined
  }

  const jobPct = (j: XferJob): number => (j.total > 0 ? Math.min(100, (j.bytes / j.total) * 100) : 0)

  return (
    <div className="panel" style={{ width: 560 }}>
      <div className="panel-head">
        <span className="panel-title">SFTP 文件传输</span>
        {insts.length > 0 && (
          <div className="sfx-itabs">
            {insts.map((i) => (
              <div key={i.key} className={`sfx-itab${i.key === instKey ? ' on' : ''}`}
                onClick={() => switchInst(i.key)}
                title={i.standalone ? `仅 SFTP 直连 · ${i.host}` : `跟随 SSH 标签 · ${i.host}`}>
                <Plug size={9} strokeWidth={1.6} />
                <span className="sfx-itab-host">{i.host}</span>
                {!i.standalone && <span className="sfx-itab-tag">SSH</span>}
                <span className="sfx-itab-x" title="关闭实例"
                  onClick={(e) => { e.stopPropagation(); closeInst(i.key) }}>×</span>
              </div>
            ))}
            <button className="sfx-iadd" title="新建连接" onClick={() => setGuide(true)}>＋ 新连接</button>
          </div>
        )}
        <div className="menubar-ctrl" onClick={onClose} style={{ width: 24, height: 24 }}><X size={12} strokeWidth={1.5} /></div>
      </div>

      {sshId === null ? (
        <div className="empty-state" style={{ height: '100%' }}>
          <Server size={28} strokeWidth={1} opacity={0.35} />
          <div className="empty-state-text">未建立连接</div>
          <div className="empty-state-hint">SFTP 基于 SSH 协议</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="sfx-xbtn" onClick={() => setGuide(true)}>
              <Plug size={12} /> 仅文件传输
            </button>
            <button className="sfx-xbtn" onClick={() => {
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, bubbles: true }))
            }}>
              <ArrowRight size={12} /> SSH 终端
            </button>
          </div>
          <div className="empty-state-hint" style={{ maxWidth: 340, lineHeight: 1.5 }}>
            仅文件传输：不打开终端，直接传输；SSH 终端：命令行与文件管理并用。
          </div>
        </div>
      ) : (
        <>
          <div className="sfx-cols">
            <FileColumn
              tag="local" path={localPath} setPath={setLocalPath} onCommitPath={commitLocalPath}
              onRefresh={() => setLocalSeq((n) => n + 1)}
              entries={localEntries} loading={loading.local} error={localErr}
              selected={localSel} onPick={pickLocal} lastAnchor={localAnchor}
              onMkdir={localMkdir} onRename={localRename} onDelete={localDelete}
              headAction={(
                <button className="sfx-xbtn mini" title="上传所选到远程" disabled={localSel.size === 0} onClick={doUpload}>
                  <Upload size={10} /> 上传
                </button>
              )}
            />
            <FileColumn
              tag="remote" path={remotePath} setPath={setRemotePath} onCommitPath={commitRemotePath}
              onRefresh={() => setRemoteSeq((n) => n + 1)}
              entries={remoteEntries} loading={loading.remote} error={remoteErr}
              selected={remoteSel} onPick={pickRemote} lastAnchor={remoteAnchor}
              onMkdir={remoteMkdir} onRename={remoteRename} onDelete={remoteDelete}
              headAction={(
                <button className="sfx-xbtn mini" title="下载所选到本地" disabled={remoteSel.size === 0} onClick={doDownload}>
                  <Download size={10} /> 下载
                </button>
              )}
              extraOps={<>
                <button className="sfx-op" disabled={remoteSel.size === 0} onClick={remoteEdit}><Pencil size={10} /> 编辑</button>
                <button className="sfx-op" disabled={remoteSel.size === 0} onClick={remoteChmod}>chmod</button>
              </>}
            />
          </div>

          <div className="sfx-queue">
            <div className="sfx-colhead">
              <div className="sfx-qtabs">
                {([['active', '传输中'], ['done', '已完成'], ['fail', '失败']] as const).map(([k, label]) => {
                  const n = jobs.filter((j) => k === 'active' ? ['queued', 'running', 'paused'].includes(j.state) : k === 'done' ? j.state === 'done' : ['error', 'canceled'].includes(j.state)).length
                  return (
                    <div key={k} className={`sfx-qtab${qtab === k ? ' on' : ''}`} onClick={() => setQtab(k)}>
                      {label}{n > 0 && <span className={`sfx-qtab-n${k === 'fail' ? ' bad' : ''}`}>{n}</span>}
                    </div>
                  )
                })}
              </div>
              <span className="sfx-grow" />
              <span className="sfx-qn" style={{ cursor: 'pointer', color: 'var(--text-tertiary)' }} title="点击切换限速"
                onClick={() => { const next = limitKb === 0 ? 512 : (limitKb === 512 ? 2048 : 0); setLimitKb(next); void window.terminal.sfxSetLimit(next * 1024) }}>
                {limitKb === 0 ? '限速 关' : `限速 ${limitKb}KB/s`}
              </span>
            </div>
            <div className="sfx-jobs">
              {(() => {
                const shown = jobs.filter((j) => qtab === 'active' ? ['queued', 'running', 'paused'].includes(j.state) : qtab === 'done' ? j.state === 'done' : ['error', 'canceled'].includes(j.state))
                if (shown.length === 0) return <div className="sfx-hint">{qtab === 'active' ? '暂无任务' : qtab === 'done' ? '暂无记录' : '无失败任务'}</div>
                return shown.slice().reverse().map((j) => (
                <div key={j.id} className="sfx-job">
                  <div className="sfx-job-r1">
                    <span className={`sfx-job-dir${j.kind === 'upload' ? ' up' : ''}`} title={j.kind === 'upload' ? '上传' : '下载'}>{j.kind === 'upload' ? <Upload size={10} /> : <Download size={10} />}</span>
                    <span className="sfx-name" title={j.kind === 'upload' ? j.localPath : j.remotePath}>
                      {(j.kind === 'upload' ? j.localPath : j.remotePath).split('/').pop() || j.localPath}
                    </span>
                    <span className={`sfx-job-state st-${j.state}`}>{j.state}</span>
                    {j.state === 'running' && (
                      <button className="sfx-iconbtn" title="暂停" onClick={() => void window.terminal.sfxPause(j.id)}><Pause size={10} /></button>
                    )}
                    {j.state === 'paused' && (
                      <button className="sfx-iconbtn" title="继续" onClick={() => void window.terminal.sfxResume(j.id)}><Play size={10} /></button>
                    )}
                    {(j.state === 'running' || j.state === 'paused') && (
                      <button className="sfx-iconbtn" title="取消" onClick={() => void window.terminal.sfxCancel(j.id)}><XCircle size={10} /></button>
                    )}
                    {(j.state === 'error' || j.state === 'canceled') && sshId !== null && (
                      <button className="sfx-iconbtn" title="重试"
                        onClick={() => { void window.terminal.sfxTransfer(j.kind, sshId, j.localPath, j.remotePath) }}>
                        <RotateCcw size={10} />
                      </button>
                    )}
                  </div>
                  <div className="sfx-job-bar">
                    <div className="sfx-job-fill" style={{ width: `${jobPct(j)}%` }} />
                  </div>
                  <div className="sfx-job-r2">
                    {fmtSize(j.bytes)}{j.total > 0 ? ` / ${fmtSize(j.total)}` : ''}
                    {j.speed > 0 ? ` · ${fmtSize(j.speed)}/s` : ''}
                    {j.error ? ` · ${j.error}` : ''}
                  </div>
                </div>
                ))
              })()}
            </div>
          </div>
        </>
      )}
      {guide && (
        <SftpGuide onClose={() => setGuide(false)} onConnect={directConnect} />
      )}
      {ask && (
        <AskDialog
          ask={ask}
          onDone={(v) => { ask.resolve(v); setAsk(null) }}
        />
      )}
      {editor && (
        <RemoteEditor
          path={editor.path}
          initial={editor.content}
          connected={sshId !== null && sshId === editor.sid}
          onClose={() => setEditor(null)}
          onDirtyChange={(d) => { editorDirtyRef.current = d }}
          onSave={async (content): Promise<string | undefined> => {
            /* 连接换了或断了：内容留在编辑器里，可以复制走，但存不回去 */
            if (sshId === null || sshId !== editor.sid) return '连接已断开，无法保存。需要保留的内容请先复制出去。'
            const r = await window.terminal.sfxEditSave(sshId, editor.path, content)
            if (!r.ok) return r.error || '保存失败'
            void reloadRemote(remotePath)
            return undefined
          }}
        />
      )}
    </div>
  )
}
