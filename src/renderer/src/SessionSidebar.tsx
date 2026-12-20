/* 会话管理器 — 在线会话（open tabs 镜像）+ 持久档案（sess API + vault 免密直连）
   数据: sessList()/sessSaveProfile(p,password)/sessDeleteProfile/sessGetSecret/sessMarkUsed */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, Plus, Star, Trash2, Bookmark, ChevronDown, ChevronRight, Terminal as TerminalIcon, FolderOpen, Globe, ArrowLeftRight } from 'lucide-react'

export interface SessProfile {
  id: string
  name: string
  proto?: 'ssh' | 'sftp' | 'ftp' | 'vnc' | 'rdp' | 'telnet' | 'serial'
  host: string
  port: number
  username: string
  auth: 'password' | 'key'
  favorite?: boolean
  groupId: string | null
  order: number
  lastUsed?: number
  color?: string
  keepalive?: number
  jumpProfileId?: string | null
  baud?: number
  fwdRules?: Array<{ kind: string }>
}

export interface SessGroup { id: string; name: string; parentId: string | null; order: number }

export interface OnlineSession {
  ptyId: number
  name: string
  host: string
  connected: boolean
  kind: 'local' | 'ssh'
  active: boolean
}

const relTime = (ts?: number): string => {
  if (!ts) return '—'
  const s = Math.floor(Date.now() / 1000 - ts / 1000)
  if (s < 60) return '刚刚'
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`
  return `${Math.floor(s / 86400)} 天前`
}

export default function SessionSidebar({ open, online, rev, onConnectProfile, onSaveCurrent, onNewProfile, onDeleteProfile, onOpenPanel }: {
  open: boolean
  online: OnlineSession[]
  rev: number
  onConnectProfile: (p: SessProfile) => void
  onSaveCurrent: () => void
  onNewProfile: () => void
  onDeleteProfile: (id: string) => void
  onOpenPanel?: (panel: string, profile: SessProfile) => void
}): JSX.Element {
  const [profiles, setProfiles] = useState<SessProfile[]>([])
  const [groups, setGroups] = useState<SessGroup[]>([])
  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const reload = useCallback(async (): Promise<void> => {
    try {
      const r = (await window.terminal.sessList()) as { groups: SessGroup[]; profiles: SessProfile[] }
      setGroups((r.groups || []).sort((a, b) => a.order - b.order))
      setProfiles((r.profiles || []).sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || a.order - b.order))
    } catch { /* sess API 不可用时仅显示在线区 */ }
  }, [])

  useEffect(() => { void reload() }, [reload, rev])

  /* 过滤（名称/主机/用户名） */
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return profiles
    return profiles.filter((p) =>
      p.name.toLowerCase().includes(q) || p.host.toLowerCase().includes(q) || p.username.toLowerCase().includes(q))
  }, [profiles, filter])

  const favs = visible.filter((p) => p.favorite)
  const ungrouped = visible.filter((p) => !p.favorite && !p.groupId)
  const byGroup = groups
    .map((g) => ({ group: g, items: visible.filter((p) => !p.favorite && p.groupId === g.id) }))
    .filter((x) => x.items.length > 0 || filter === '')

  /* 操作菜单：右键/长按弹出（SSH 终端 / SFTP / FTP / 应用转发规则） */
  const [menuFor, setMenuFor] = useState<SessProfile | null>(null)
  const renderProfile = (p: SessProfile): JSX.Element => (
    <div key={p.id} className="sess-item sess-profile" title={`${p.username}@${p.host}:${p.port}`}
      onClick={() => { setMenuFor(null); onConnectProfile(p) }}
      onContextMenu={(e) => { e.preventDefault(); setMenuFor(menuFor?.id === p.id ? null : p) }}>
      <div className="sess-item-row1">
        {p.favorite
          ? <Star size={10} strokeWidth={1.5} color="var(--status-warning)" fill="var(--status-warning)" style={{ flexShrink: 0 }} />
          : <span className={`tab-dot${online.find((o) => o.kind === 'ssh' && o.host === p.host && o.connected) ? ' connected' : ''}`} />}
        <span className="sess-item-name">{p.name}</span>
        <span className="sess-item-x" title="删除档案" onClick={(e) => { e.stopPropagation(); onDeleteProfile(p.id) }}>
          <Trash2 size={10} strokeWidth={1.5} />
        </span>
      </div>
      <div className="sess-item-row2">
        <span className="sess-item-host">
          {p.proto === 'vnc' || p.proto === 'telnet' || p.proto === 'rdp'
            ? `${p.proto.toUpperCase()} ${p.host}:${p.port}`
            : p.proto === 'serial'
              ? `串口 ${p.host}:${p.port} @${p.baud ?? 115200}`
              : p.proto === 'ftp'
                ? `FTP ${p.username}@${p.host}:${p.port}`
                : `${p.username}@${p.host}:${p.port}`}
        </span>
        <span className="sess-item-time">{relTime(p.lastUsed)}</span>
      </div>
      {menuFor?.id === p.id && (
        <div className="sess-ctx-menu" onClick={(e) => e.stopPropagation()}>
          <div className="sess-ctx-item" onClick={() => { setMenuFor(null); onConnectProfile(p) }}>
            <TerminalIcon size={11} /> SSH 终端
          </div>
          <div className="sess-ctx-item" onClick={() => { setMenuFor(null); onOpenPanel?.('sftp', p) }}>
            <FolderOpen size={11} /> SFTP 文件
          </div>
          <div className="sess-ctx-item" onClick={() => { setMenuFor(null); onOpenPanel?.('ftp', p) }}>
            <Globe size={11} /> FTP 文件
          </div>
          {(p.fwdRules?.length ?? 0) > 0 && (
            <div className="sess-ctx-item" onClick={() => { setMenuFor(null); onOpenPanel?.('fwd', p) }}>
              <ArrowLeftRight size={11} /> 转发规则（{p.fwdRules!.length}）
            </div>
          )}
        </div>
      )}
    </div>
  )

  const groupHeader = (id: string, name: string, count: number): JSX.Element => (
    <div className="sess-group-head" onClick={() => setCollapsed((c) => {
      const n = new Set(c)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })}>
      {collapsed.has(id) ? <ChevronRight size={10} strokeWidth={1.5} /> : <ChevronDown size={10} strokeWidth={1.5} />}
      <span>{name}</span>
      <span className="sess-group-count">{count}</span>
    </div>
  )

  return (
    <div className={`sess-sidebar${open ? '' : ' collapsed'}`}>
      <div className="sess-head">
        <span className="sess-title">会话</span>
        <span className="sess-count">{profiles.length}</span>
      </div>
      <div className="sess-search-wrap">
        <Search size={11} strokeWidth={1.5} className="sess-search-icon" />
        <input className="sess-search" placeholder="过滤名称 / 主机"
          value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>

      <div className="sess-list">
        {/* 档案区 */}
        <div className="sess-sec-title">我的会话 · {profiles.length}</div>
        {profiles.length === 0 && (
          <div className="sess-empty">
            连接 SSH 后点底部「存当前」保存为档案，
            <br />下次单击即可免密直连。
          </div>
        )}
        {favs.length > 0 && (
          <>
            {groupHeader('__fav', '收藏', favs.length)}
            {!collapsed.has('__fav') && favs.map(renderProfile)}
          </>
        )}
        {ungrouped.length > 0 && (
          <>
            {groupHeader('__none', '未分组', ungrouped.length)}
            {!collapsed.has('__none') && ungrouped.map(renderProfile)}
          </>
        )}
        {byGroup.map(({ group, items }) => (
          <div key={group.id}>
            {groupHeader(group.id, group.name, items.length)}
            {!collapsed.has(group.id) && items.map(renderProfile)}
          </div>
        ))}
      </div>

      <div className="sess-foot">
        <button className="sess-btn" onClick={onNewProfile}><Plus size={10} /> 新建</button>
        <button className="sess-btn" onClick={onSaveCurrent}><Bookmark size={10} /> 存当前</button>
      </div>
    </div>
  )
}
