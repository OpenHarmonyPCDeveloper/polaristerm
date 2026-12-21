/* 开发环境·三方库生态区 v2（2026-11-02 列表化重设计）：传统包管理 GUI 形态
   - 全部列表化：默认展示仓库列表（含已装标记），搜索/过滤只是筛选手段
   - PipEco：[已装库 | 可安装目录]（128 常用包烘焙 + cnb 实查任意包名适配态）
   - NpmEco：[鸿蒙适配仓（@ohos-ports 全量翻页）| 官方搜索]
   - BrewRepo：[仓库（catalog 全量+已装标记，catalog 未命中回退 brew search CLI）| 已装]
   - ConanRepo：通配全量仓库列表（9672 recipe 客户端过滤）+ 已装引导
   - EcoGate：运行时未装引导；ConanGuide：pip 安装引导
   数据真值：全部经发现文档（dvDiscovery：live→cache→构建期种子）——
   平台数据 API=platform_apis（support/packages/npm）、brew formula 目录=repositories(kind=brew).catalog、
   conan remote=repositories(kind=conan).url；渲染层零服务地址硬编码 */

import { useEffect, useRef, useState } from 'react'
import { Package, Play, Search, Download, Trash2, Activity, Boxes, ArrowRight, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

const CNB_PYPI = 'https://pypi.cnb.cool/OpenHarmonyPCDeveloper/pypi/-/packages/simple'

/* 常用库目录（2026-11-02 对 cnb 社区源全量实测：adapted=有 ohos_aarch64 wheel；
   pure=社区源收录（纯 Python 无需适配）；missing=未收录）。版本随目录发布，
   行内「查」可实时刷新适配态。 */


export interface EcoShared {
  task: { status: string } | null
  /* 当前运行任务 label——列表行按包名匹配出"安装中"行（行内 spinner 反馈，替代藏在面板底部的任务卡） */
  taskLabel?: string | null
  startTask: (label: string, cmd: unknown, toolName?: string) => void
  ecoRev: number
  det: { python: string | null; conan: string | null; brewPath: string | null; git: boolean } | null
  say: (msg: string) => void
}

/* 行级安装状态：label 形如「安装 <name>[ <ver>]」——精确取包名全等比较
   （indexOf 子串会把 fasttext-numpy2 误判为 numpy 安装中） */
function rowInstalling(shared: EcoShared, name: string): boolean {
  if (shared.task?.status !== 'run' || !shared.taskLabel) return false
  const m = /^安装 (\S+)/.exec(shared.taskLabel)
  return !!m && m[1] === name
}

/* ---------- 通用小组件 ---------- */
export function EcoGate({ label, sub, action, onAction, secondary }: {
  label: string; sub: string; action?: string; onAction?: () => void; secondary?: { label: string; onClick: () => void }
}): JSX.Element {
  return (
    <div className="dbx-eco-gate">
      <Package size={22} strokeWidth={1.2} color="var(--text-muted)" style={{ flexShrink: 0 }} />
      <div className="dbx-eco-gate-txt">
        <div className="dbx-eco-gate-title">尚未安装 {label}</div>
        <div className="dbx-eco-gate-sub">{sub}</div>
      </div>
      {secondary && <button className="dbx-btn" onClick={secondary.onClick}><ArrowRight size={10} /> {secondary.label}</button>}
      {action && onAction && <button className="dbx-btn primary" onClick={onAction}><Play size={10} /> {action}</button>}
    </div>
  )
}

function EcoTabs({ tabs, cur, onTab }: { tabs: string[]; cur: number; onTab: (i: number) => void }): JSX.Element {
  return (
    <div className="dbx-seg" style={{ marginBottom: 6 }}>
      {tabs.map((t, i) => (
        <div key={t} className={`dbx-seg-it${cur === i ? ' on' : ''}`} onClick={() => onTab(i)}>{t}</div>
      ))}
    </div>
  )
}

function FilterBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }): JSX.Element {
  return (
    <div className="dbx-pullrow" style={{ marginBottom: 4 }}>
      <Search size={10} color="var(--text-muted)" />
      <input value={value} placeholder={placeholder} spellCheck={false} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/* ---------- 折叠生态区容器（标题 + 计数 + 箭头，默认收起） ---------- */
export function EcoFold({ title, count, children }: { title: string; count?: string; children: React.ReactNode }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ marginTop: 10 }}>
      <div className="dbx-adv-toggle" style={{ fontSize: 10.5, padding: '6px 0' }}
        onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={11} strokeWidth={1.5} /> : <ChevronRight size={11} strokeWidth={1.5} />}
        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{title}</span>
        {count && <span style={{ color: 'var(--text-muted)', marginLeft: 4 }}>{count}</span>}
      </div>
      {open && <div style={{ marginTop: 6 }}>{children}</div>}
    </div>
  )
}

/* ---------- Python：安装三方库（已安装 | 安装库 | 热门排行） ----------
 * 安装库：平台 /api/python/packages 服务端搜索+翻页+status 筛选，鸿蒙适配优先排序；
 * 「查询适配」直查 cnb 拿即时 wheel 态（平台快照之外的补充） */
type LibRow = { name: string; ver: string }
type PyLookup = { status: 'adapted' | 'pure' | 'progress' | 'missing' | 'err'; ver?: string; src?: 'catalog' | 'net' }
/* 平台数据 API 端点 = 发现文档 platform_apis（live→cache→构建期种子，主进程 dvDiscovery 已校验白名单）——
 * 渲染层不再持有平台域名硬编码；发现链全挂返回 null，相关页如实显示不可用。
 * 热门榜不在 platform_apis 清单内：仅路径字面量，域来自发现的 base */
type PlatApi = { base: string; support: string; packages: string; npm: string; hot: string }
let platApiCache: PlatApi | null | undefined /* undefined=未查过；null=查过但不可用 */
async function platApi(): Promise<PlatApi | null> {
  if (platApiCache !== undefined) return platApiCache
  try {
    const d = await window.terminal.devenvDiscovery()
    const pa = d?.doc?.platformApis
    if (pa?.base) {
      platApiCache = {
        base: pa.base.replace(/\/+$/, ''),
        support: pa.paths.python_support || '/python/support',
        packages: pa.paths.python_packages || '/python/packages',
        npm: pa.paths.npm_packages || '/npm/packages',
        hot: '/ecosystem/hot-packages',
      }
      return platApiCache
    }
  } catch { /* 发现链全挂（连种子都损坏）→ null */ }
  platApiCache = null
  return null
}
/* 支持列表分类 → 中文（ohos-python-support-list data/categories 权威集） */
const CAT_NAME: Record<string, string> = {
  'ai-ml': 'AI/机器学习', 'data-science': '数据科学', 'database': '数据库',
  'dev-test': '开发测试', 'office': '办公', 'other': '其他',
  'system-cloud': '系统/云', 'web-network': '网络',
}
const PAGE = 25

export function PipEco({ shared, currentVer }: { shared: EcoShared; currentVer?: string }): JSX.Element {
  const [tab, setTab] = useState(0)
  const [libs, setLibs] = useState<LibRow[] | null>(null)
  const [filter, setFilter] = useState('')
  const [lookup, setLookup] = useState<PyLookup | null>(null)
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupVers, setLookupVers] = useState<string[] | null>(null) /* 平台版本清单（python-packages 同名多行）→ 版本选择器 */
  const [selVer, setSelVer] = useState('')
  const [seg, setSeg] = useState<'adapted' | 'pure' | 'progress'>('adapted')
  const [page, setPage] = useState(0)
  /* 三态支持列表（/api/python/support：adapted=鸿蒙适配 pure=无需适配 progress=适配中）
     keyword 参数服务端忽略 → 本页客户端过滤；任意包安装走「查询适配」 */
  const [plat, setPlat] = useState<{ items: Array<{ name: string; version: string; status: string; category?: string }>; total: number } | null>(null)
  const [platBusy, setPlatBusy] = useState(false)
  const [searching, setSearching] = useState(false)  /* ≥2 字切 packages keyword 搜索模式 */
  const [stats, setStats] = useState<{ adapted?: number; pure?: number; progress?: number } | null>(null)
  const [hot, setHot] = useState<Array<{ name: string; downloads: number }> | null>(null)

  const reload = (): void => {
    setLibs(null)
    void window.terminal.devenvExecCollect('python3 -m pip list --format=json --disable-pip-version-check 2>/dev/null', 30000)
      .then((r) => {
        try {
          const arr = JSON.parse((r.out || '[]').trim()) as Array<{ name: string; version: string }>
          setLibs(arr.map((x) => ({ name: x.name, ver: x.version })).sort((a, b) => a.name.localeCompare(b.name)))
        } catch { setLibs([]) }
      }).catch(() => setLibs([]))
  }
  useEffect(() => { reload() }, [shared.ecoRev])
  /* 清单仓预载（幂等）：指纹命中零流量，未命中拉 .gz（~540KB）——查询适配本地秒回的前提 */
  useEffect(() => { void window.terminal.devenvCatalog('ensure').catch(() => undefined) }, [])

  const loadPlat = (p: number, sg: 'adapted' | 'pure' | 'progress'): void => {
    setPlatBusy(true)
    const st = sg === 'adapted' ? 'adapted' : sg === 'pure' ? 'pure_python' : 'in_progress'
    void platApi().then((a) => {
      if (!a) { setPlatBusy(false); setPlat((cur) => cur || { items: [], total: 0 }); return }
      void window.terminal.devenvFetch(`${a.base}${a.support}?limit=${PAGE}&offset=${p * PAGE}&status=${st}`, 15000).then((r) => {
        setPlatBusy(false)
        if (!r.ok || !r.text) { setPlat((cur) => cur || { items: [], total: 0 }); return }
        try {
          const d = JSON.parse(r.text) as { total?: number; items?: Array<{ name: string; version: string; status: string; category?: string }>; stats?: { adapted?: number; inProgress?: number; purePython?: number } }
          if (d.stats) setStats({ adapted: d.stats.adapted, pure: d.stats.purePython, progress: d.stats.inProgress })
          setPlat({ items: d.items || [], total: d.total || 0 })
        } catch { setPlat({ items: [], total: 0 }) }
      }).catch(() => { setPlatBusy(false); setPlat((cur) => cur || { items: [], total: 0 }) })
    })
  }
  /* 搜索模式：packages 端点 keyword 有效（support 端点忽略 keyword，实测），带 summary */
  const loadSearch = (kw: string): void => {
    setPlatBusy(true); setSearching(true); setPage(0)
    void platApi().then((a) => {
      if (!a) { setPlatBusy(false); setPlat({ items: [], total: 0 }); return }
      void window.terminal.devenvFetch(`${a.base}${a.packages}?limit=50&keyword=${encodeURIComponent(kw.trim())}`, 15000).then((r) => {
        setPlatBusy(false)
        if (!r.ok || !r.text) { setPlat({ items: [], total: 0 }); return }
        try {
          const d = JSON.parse(r.text) as { total?: number; items?: Array<{ name: string; version: string; summary: string; status: string }> }
          const items = (d.items || []).map((x) => ({ name: x.name, version: x.version, status: x.status || 'adapted', category: undefined as string | undefined, summary: x.summary }))
          items.sort((x, y) => (x.status === 'adapted' ? 0 : 1) - (y.status === 'adapted' ? 0 : 1) || x.name.localeCompare(y.name))
          setPlat({ items, total: d.total || 0 })
        } catch { setPlat({ items: [], total: 0 }) }
      }).catch(() => { setPlatBusy(false); setPlat({ items: [], total: 0 }) })
    })
  }
  useEffect(() => { if (tab === 1 && plat === null) loadPlat(0, seg) }, [tab])
  useEffect(() => { if (tab === 2 && hot === null) {
    void platApi().then((a) => {
      if (!a) { setHot([]); return }
      void window.terminal.devenvFetch(`${a.base}${a.hot}`, 15000).then((r) => {
        if (!r.ok || !r.text) { setHot([]); return }
        try {
          const d = JSON.parse(r.text) as { pypi?: { top50?: Array<{ name: string; downloads: number }> } }
          setHot((d.pypi?.top50 || []).slice(0, 30))
        } catch { setHot([]) }
      }).catch(() => setHot([]))
    })
  } }, [tab])

  /* cnb 实查任意包名（即时 wheel 态） */
  const check = (name: string): void => {
    const n = name.trim().toLowerCase().replace(/\s+/g, '-')
    if (!n) return
    setLookupBusy(true); setLookupVers(null); setSelVer('')
    /* 本地优先：python-status 清单 51,117 行全带 version——命中即免联网（接入指导 §2/§5 矩阵） */
    void window.terminal.devenvCatalog('lookup', n).then((hit) => {
      const row = hit as { status?: string; version?: string } | null
      const st = row?.status === 'adapted' ? 'adapted' : row?.status === 'pure_python' ? 'pure' : row?.status === 'in_progress' ? 'progress' : null
      if (st) {
        setLookupBusy(false)
        setLookup({ status: st, ver: row?.version || undefined, src: 'catalog' })
        void window.terminal.devenvCatalog('versions', n).then((v) => { setLookupVers(Array.isArray(v) && v.length ? v : null) }).catch(() => undefined)
        return
      }
      /* 清单未收录（新发布包）→ 直连社区源查即时 wheel 态（平台快照之外的补充） */
      void window.terminal.devenvFetch(`${CNB_PYPI}/${n}/`, 15000).then((r) => {
        setLookupBusy(false)
        if (!r.ok || !r.text) { setLookup({ status: r.status === 404 ? 'missing' : 'err', src: 'net' }); return }
        const files = r.text.match(/[\w.-]+-ohos_aarch64\.whl/g) || []
        if (files.length) setLookup({ status: 'adapted', ver: files.map((f) => f.split('-')[1]).sort(versCmp).pop() || '', src: 'net' })
        else setLookup({ status: r.text.includes('<a ') ? 'pure' : 'missing', src: 'net' })
      }).catch(() => { setLookupBusy(false); setLookup({ status: 'err', src: 'net' }) })
    }).catch(() => { setLookupBusy(false); setLookup({ status: 'err', src: 'net' }) })
  }

  const installedSet = new Set((libs || []).map((l) => l.name.toLowerCase()))
  const q = filter.trim().toLowerCase()
  const shownLibs = (libs || []).filter((l) => !q || l.name.toLowerCase().includes(q))
  const shownHot = (hot || []).filter((h) => !q || h.name.toLowerCase().includes(q))
  const lookupName = filter.trim().toLowerCase().replace(/\s+/g, '-')

  return (
    <>
      <EcoTabs tabs={[`已安装 ${libs === null ? '…' : libs.length}`, '安装库', '热门排行']} cur={tab} onTab={setTab} />
      {currentVer && (
        <div className="dbx-hint" style={{ marginBottom: 4 }}>
          当前 Python {currentVer} · 安装的库对该版本生效
          {/* 社区源适配 wheel 按 3.12 编译（cp312）——3.13+ 装适配库会回落源码编译失败（numpy 实测） */}
          {!/^3\.12\./.test(currentVer) && (
            <span style={{ color: 'var(--status-warning-text)' }}> · 注意：鸿蒙适配包按 3.12 编译，建议在「版本管理」安装 3.12.15</span>
          )}
        </div>
      )}

      {tab === 1 ? (
        <>
          <div className="dbx-pullrow" style={{ marginBottom: 4 }}>
            <Search size={10} color="var(--text-muted)" />
            <input value={filter} placeholder="搜索库（回车全库搜索；也可筛选本页）…" spellCheck={false}
              onChange={(e) => { setFilter(e.target.value); if (!e.target.value.trim() && searching) { setSearching(false); loadPlat(0, seg) } }}
              onKeyDown={(e) => { if (e.key === 'Enter' && filter.trim().length >= 2) loadSearch(filter) }} />
            <button className="dbx-btn" disabled={platBusy || filter.trim().length < 2} onClick={() => loadSearch(filter)}>搜索</button>
            <button className="dbx-btn" disabled={lookupBusy || !lookupName} onClick={() => check(lookupName)} title="本地适配清单优先（免联网秒回）；未收录再直连社区源">
              {lookupBusy ? <Activity size={10} className="animate-spin" /> : <Search size={10} />} 查询适配
            </button>
          </div>
          <div className="dbx-seg" style={{ marginBottom: 4 }}>
            {([['adapted', '鸿蒙适配'], ['pure', '无需适配'], ['progress', '适配中']] as const).map(([v, l]) => (
              <div key={v} className={`dbx-seg-it${seg === v && !searching ? ' on' : ''}`}
                onClick={() => { setSeg(v); setPage(0); setSearching(false); setFilter(''); loadPlat(0, v) }}>
                {l}{stats?.[v] !== undefined ? ` ${fmtCnt(stats[v]!)}` : ''}
              </div>
            ))}
          </div>
          <div className="dbx-hint" style={{ marginBottom: 2 }}>
            {searching ? `全库搜索 · 共 ${plat?.total ?? '…'} 个结果（鸿蒙适配优先）` : seg === 'adapted' ? '已适配：制品仓有鸿蒙 wheel，直接安装' : seg === 'pure' ? '纯 Python 库，无需适配直接安装' : '适配进行中（暂不可装，可关注）'}{searching ? '' : ' · 每日同步'}
          </div>
          {lookup && (
            <div className="dbx-lib-row">
              <span className={`dbx-eco-badge${lookup.status === 'adapted' ? '' : lookup.status === 'pure' ? ' pure' : ' warn'}`}
                title={lookup.src === 'catalog' ? '数据源：平台适配快照（本地清单，51,117 行全量）' : '数据源：直连社区源（清单未收录，即时查询）'}>
                {lookup.status === 'adapted' ? `鸿蒙适配 ${lookup.ver}` : lookup.status === 'pure' ? `纯 Python${lookup.ver ? ' ' + lookup.ver : ''}` : lookup.status === 'progress' ? '适配中' : lookup.status === 'missing' ? '未收录' : '查询失败'}
              </span>
              <span className="dbx-lib-name">{lookupName}</span>
              {lookup.status === 'adapted' && lookupVers && lookupVers.length > 0 && (
                <select value={selVer} onChange={(e) => setSelVer(e.target.value)} style={{ maxWidth: 92, fontSize: 8.5 }}
                  title={`可选版本（平台版本清单，共 ${lookupVers.length} 个）——默认最新`}>
                  <option value="">最新（{lookupVers[0]}）</option>
                  {lookupVers.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              )}
              {lookup.status !== 'err' && lookup.status !== 'progress' && !installedSet.has(lookupName) && (
                rowInstalling(shared, lookupName) ? (
                  <span className="dbx-eco-badge warn" title="安装中…"><Activity size={9} className="animate-spin" style={{ verticalAlign: -1 }} /> 安装中</span>
                ) : (
                  <button className="sfx-iconbtn" title={`安装 ${lookupName}${selVer ? '==' + selVer : ''}`} disabled={shared.task?.status === 'run'}
                    onClick={() => shared.startTask(`安装 ${lookupName}${selVer ? '@' + selVer : ''}`, { run: ['python3', '-m', 'pip', 'install', selVer ? `${lookupName}==${selVer}` : lookupName] }, 'auto')}>
                    <Download size={10} />
                  </button>
                )
              )}
            </div>
          )}
          <div className="dbx-pullrow" style={{ marginBottom: 2 }}>
            <span className="dbx-row-desc">共 {plat?.total ?? '…'} 个库 · 来自 OHPCD 社区源</span>
            <span className="hue-grow" />
            <button className="dbx-btn" disabled={platBusy || page === 0} onClick={() => { const p = page - 1; setPage(p); loadPlat(p, seg) }}>
              <ChevronLeft size={10} /> 上一页
            </button>
            <span className="dbx-row-desc">第 {page + 1} 页 · 共 {plat?.total ?? '…'}</span>
            <button className="dbx-btn" disabled={platBusy || (plat?.items.length || 0) < PAGE} onClick={() => { const p = page + 1; setPage(p); loadPlat(p, seg) }}>
              下一页 <ChevronRight size={10} />
            </button>
          </div>
          {platBusy && plat === null && <div className="dbx-hint">载入中…</div>}
          {plat !== null && plat.items.length === 0 && <div className="dbx-hint">没有找到相关库</div>}
          {(plat?.items || []).filter((p) => {
            const fq = filter.trim().toLowerCase()
            return !fq || p.name.toLowerCase().includes(fq)
          }).map((p) => {
            const inst = installedSet.has(p.name.toLowerCase())
            const st = p.status
            const ver = p.version && p.version !== '0.0.0' && p.version !== '-' ? p.version : ''
            const cat = CAT_NAME[p.category || ''] || ''
            return (
              <div key={p.name} className="dbx-lib-row">
                {rowInstalling(shared, p.name) ? <span className="dbx-eco-badge warn" title="安装中…"><Activity size={9} className="animate-spin" style={{ verticalAlign: -1 }} /> 安装中</span>
                  : inst ? <span className="dbx-eco-badge">已装</span>
                  : st === 'adapted' ? <span className="dbx-eco-badge">鸿蒙适配</span>
                  : st === 'pure_python' ? <span className="dbx-eco-badge pure">纯 Python</span>
                  : <span className="dbx-eco-badge warn">适配中</span>}
                <span className="dbx-lib-name">{p.name}{(cat || (p as { summary?: string }).summary) && <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-ui)' }}> · {cat || (p as { summary?: string }).summary?.slice(0, 26)}</span>}</span>
                {ver && <span className="dbx-lib-ver">{ver}</span>}
                {!inst && st !== 'in_progress' && !rowInstalling(shared, p.name) && (
                  <button className="sfx-iconbtn" title={`安装 ${p.name}`} disabled={shared.task?.status === 'run'}
                    onClick={() => shared.startTask(`安装 ${p.name}`, { run: ['python3', '-m', 'pip', 'install', p.name] }, 'auto')}>
                    <Download size={10} />
                  </button>
                )}
              </div>
            )
          })}
        </>
      ) : tab === 0 ? (
        <>
          <FilterBox value={filter} onChange={setFilter} placeholder="筛选已安装…" />
          <div className="dbx-pullrow" style={{ marginBottom: 2 }}>
            <button className="dbx-btn" disabled={shared.task?.status === 'run'}
              onClick={() => shared.startTask('升级 pip', { run: ['python3', '-m', 'pip', 'install', '-U', 'pip'] }, 'auto')}>
              <Download size={10} /> 升级 pip
            </button>
            <button className="dbx-btn" disabled={shared.task?.status === 'run'}
              onClick={() => shared.startTask('清理缓存', { run: ['python3', '-m', 'pip', 'cache', 'purge'] }, 'auto')}>
              <Trash2 size={10} /> 清理缓存
            </button>
            <span className="hue-grow" />
            <button className="dbx-btn" onClick={reload}><Activity size={10} /> 刷新</button>
          </div>
          {libs === null && <div className="dbx-hint">载入中…</div>}
          {libs?.length === 0 && <div className="dbx-hint">还没有安装库</div>}
          {shownLibs.map((l) => (
            <div key={l.name} className="dbx-lib-row">
              <span className="dbx-eco-badge">已装</span>
              <span className="dbx-lib-name">{l.name}</span>
              <span className="dbx-lib-ver">{l.ver}</span>
              <button className="sfx-iconbtn" title={`卸载 ${l.name}`} disabled={shared.task?.status === 'run'}
                onClick={() => shared.startTask(`卸载 ${l.name}`, { run: ['python3', '-m', 'pip', 'uninstall', '-y', l.name] }, 'auto')}>
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </>
      ) : (
        <>
          <FilterBox value={filter} onChange={setFilter} placeholder="筛选热门…" />
          <div className="dbx-hint" style={{ marginBottom: 2 }}>下载量排行（每日更新）</div>
          {hot === null && <div className="dbx-hint">载入中…</div>}
          {shownHot.map((h, i) => {
            const inst = installedSet.has(h.name.toLowerCase())
            return (
              <div key={h.name} className="dbx-lib-row">
                <span className="dbx-lib-ver" style={{ width: 18, textAlign: 'right' }}>{i + 1}</span>
                {rowInstalling(shared, h.name) ? <span className="dbx-eco-badge warn" title="安装中…"><Activity size={9} className="animate-spin" style={{ verticalAlign: -1 }} /> 安装中</span>
                  : inst ? <span className="dbx-eco-badge">已装</span> : <span className="dbx-eco-badge pure">热门</span>}
                <span className="dbx-lib-name">{h.name}</span>
                <span className="dbx-lib-ver">{fmtCnt(h.downloads)}</span>
                {!inst && !rowInstalling(shared, h.name) && (
                  <button className="sfx-iconbtn" title={`安装 ${h.name}`} disabled={shared.task?.status === 'run'}
                    onClick={() => shared.startTask(`安装 ${h.name}`, { run: ['python3', '-m', 'pip', 'install', h.name] }, 'auto')}>
                    <Download size={10} />
                  </button>
                )}
              </div>
            )
          })}
        </>
      )}
    </>
  )
}

/* ---------- Node：安装包（已安装 | 安装包 | 热门排行） ----------
 * 安装包 seg 筛选：鸿蒙适配（type=adapted）/ 官方免适配（type=compatible）
 * ——平台 /api/npm/packages 分页；已安装 = npm 全局包 */
export function NpmEco({ shared, currentVer }: { shared: EcoShared; currentVer?: string }): JSX.Element {
  const [tab, setTab] = useState(0)
  const [filter, setFilter] = useState('')
  const [seg, setSeg] = useState<'adapted' | 'compatible'>('adapted')
  const [counts, setCounts] = useState<{ adapted?: number; compatible?: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(0)
  const [hits, setHits] = useState<Array<{ name: string; ver: string; ohos: boolean }> | null>(null)
  const [globals, setGlobals] = useState<Array<{ name: string; ver: string }> | null>(null)
  const [hot, setHot] = useState<Array<{ name: string; downloads: number }> | null>(null)

  const reloadGlobals = (): void => {
    setGlobals(null)
    void window.terminal.devenvNpmGlobals().then((g) => setGlobals(g || [])).catch(() => setGlobals([]))
  }
  useEffect(() => { reloadGlobals() }, [shared.ecoRev])

  const load = (p: number, sg: 'adapted' | 'compatible'): void => {
    setBusy(true)
    void platApi().then((a) => {
      if (!a) { setBusy(false); shared.say('服务不可用（发现链未取到平台端点）'); return }
      void window.terminal.devenvFetch(`${a.base}${a.npm}?limit=${PAGE}&offset=${p * PAGE}&type=${sg}`, 15000)
        .then((r) => {
          setBusy(false)
          if (!r.ok || !r.text) { shared.say('软件列表暂时不可用'); return }
          try {
            const d = JSON.parse(r.text) as { total?: number; items?: Array<{ name?: string; version?: string }> }
            setHits((d.items || []).map((o) => ({ name: o.name || '', ver: o.version || '', ohos: (o.name || '').startsWith('@ohos-ports/') })).filter((h) => h.name))
            if (typeof d.total === 'number') setCounts((c) => (c && c[sg] !== undefined ? c : { ...c, [sg]: d.total }))
          } catch { shared.say('软件列表解析失败') }
        }).catch(() => { setBusy(false); shared.say('软件列表加载失败') })
    })
  }
  useEffect(() => { if (tab === 1 && hits === null) load(0, seg) }, [tab])
  useEffect(() => { if (tab === 2 && hot === null) {
    void platApi().then((a) => {
      if (!a) { setHot([]); return }
      void window.terminal.devenvFetch(`${a.base}${a.hot}`, 15000).then((r) => {
        if (!r.ok || !r.text) { setHot([]); return }
        try {
          const d = JSON.parse(r.text) as { npm?: { top50?: Array<{ name: string; downloads: number }> } }
          setHot((d.npm?.top50 || []).slice(0, 30))
        } catch { setHot([]) }
      }).catch(() => setHot([]))
    })
  } }, [tab])

  const installedSet = new Set((globals || []).map((g) => g.name))
  const fq = filter.trim().toLowerCase()
  const shownHits = (hits || []).filter((h) => !fq || h.name.toLowerCase().includes(fq))
  const shownGlobals = (globals || []).filter((g) => !fq || g.name.toLowerCase().includes(fq))
  const shownHot = (hot || []).filter((h) => !fq || h.name.toLowerCase().includes(fq))

  return (
    <>
      <EcoTabs tabs={[`已安装 ${globals === null ? '…' : globals.length}`, '安装包', '热门排行']} cur={tab} onTab={setTab} />
      {currentVer && <div className="dbx-hint" style={{ marginBottom: 4 }}>当前 Node {currentVer} · 点击右侧图标安装到全局</div>}

      {tab === 0 && (
        <>
          <FilterBox value={filter} onChange={setFilter} placeholder="筛选已安装…" />
          <div className="dbx-pullrow" style={{ marginBottom: 2 }}>
            <span className="hue-grow" />
            <button className="dbx-btn" onClick={reloadGlobals}><Activity size={10} /> 刷新</button>
          </div>
          {globals?.length === 0 && <div className="dbx-hint">还没有安装全局包</div>}
          {shownGlobals.map((g) => (
            <div key={g.name} className="dbx-lib-row">
              <span className="dbx-eco-badge">已装</span>
              <span className="dbx-lib-name">{g.name}</span>
              <span className="dbx-lib-ver">{g.ver}</span>
              <button className="sfx-iconbtn" title={`卸载 ${g.name}`} disabled={shared.task?.status === 'run'}
                onClick={() => shared.startTask(`卸载 ${g.name}`, { run: ['npm', 'uninstall', '-g', g.name] }, 'auto')}>
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </>
      )}

      {tab === 1 && (
        <>
          <div className="dbx-seg" style={{ marginBottom: 4 }}>
            {([['adapted', '鸿蒙适配'], ['compatible', '官方免适配']] as const).map(([v, l]) => (
              <div key={v} className={`dbx-seg-it${seg === v ? ' on' : ''}`}
                onClick={() => { setSeg(v); setPage(0); setHits(null); load(0, v) }}>
                {l}{counts?.[v] !== undefined ? ` ${fmtCnt(counts[v]!)}` : ''}
              </div>
            ))}
          </div>
          <div className="dbx-pullrow" style={{ marginBottom: 2 }}>
            <Search size={10} color="var(--text-muted)" />
            <input value={filter} placeholder="筛选本页…" spellCheck={false} onChange={(e) => setFilter(e.target.value)} />
            <span className="hue-grow" />
            <button className="dbx-btn" disabled={busy || page === 0} onClick={() => { const p = page - 1; setPage(p); load(p, seg) }}>
              <ChevronLeft size={10} /> 上一页
            </button>
            <span className="dbx-row-desc">第 {page + 1} 页</span>
            <button className="dbx-btn" disabled={busy || (hits || []).length < PAGE} onClick={() => { const p = page + 1; setPage(p); load(p, seg) }}>
              下一页 <ChevronRight size={10} />
            </button>
            <button className="dbx-btn" disabled={busy} onClick={() => load(page, seg)}>
              {busy ? <Activity size={10} className="animate-spin" /> : <Activity size={10} />} 刷新
            </button>
          </div>
          <div className="dbx-hint" style={{ marginBottom: 2 }}>
            {seg === 'adapted' ? '含原生代码的包需使用这些鸿蒙适配版' : '这些官方包不含原生代码，可直接安装使用'}
          </div>
          {hits === null && <div className="dbx-hint">载入中…</div>}
          {shownHits.map((h) => {
            const inst = installedSet.has(h.name)
            return (
              <div key={h.name} className="dbx-lib-row">
                {h.ohos ? <span className="dbx-eco-badge">鸿蒙</span> : <Boxes size={10} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
                {rowInstalling(shared, h.name) ? <span className="dbx-eco-badge warn" title="安装中…"><Activity size={9} className="animate-spin" style={{ verticalAlign: -1 }} /> 安装中</span>
                  : inst && <span className="dbx-eco-badge">已装</span>}
                <span className="dbx-lib-name">{h.name}</span>
                {h.ver && h.ver !== 'latest' && <span className="dbx-lib-ver">{h.ver}</span>}
                {!rowInstalling(shared, h.name) && (
                  <button className="sfx-iconbtn" title={`安装 ${h.name}`} disabled={shared.task?.status === 'run'}
                    onClick={() => shared.startTask(`安装 ${h.name}`, { run: ['npm', 'install', '-g', h.name] }, 'auto')}>
                    <Download size={10} />
                  </button>
                )}
              </div>
            )
          })}
        </>
      )}

      {tab === 2 && (
        <>
          <FilterBox value={filter} onChange={setFilter} placeholder="筛选热门…" />
          <div className="dbx-hint" style={{ marginBottom: 2 }}>下载量排行（每日更新）</div>
          {hot === null && <div className="dbx-hint">载入中…</div>}
          {shownHot.map((h, i) => {
            const inst = installedSet.has(h.name)
            return (
              <div key={h.name} className="dbx-lib-row">
                <span className="dbx-lib-ver" style={{ width: 18, textAlign: 'right' }}>{i + 1}</span>
                {inst ? <span className="dbx-eco-badge">已装</span> : <span className="dbx-eco-badge pure">热门</span>}
                <span className="dbx-lib-name">{h.name}</span>
                <span className="dbx-lib-ver">{fmtCnt(h.downloads)}</span>
                {!inst && (
                  <button className="sfx-iconbtn" title={`安装 ${h.name}`} disabled={shared.task?.status === 'run'}
                    onClick={() => shared.startTask(`安装 ${h.name}`, { run: ['npm', 'install', '-g', h.name] }, 'auto')}>
                    <Download size={10} />
                  </button>
                )}
              </div>
            )
          })}
        </>
      )}
    </>
  )
}

function fmtCnt(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

/* ---------- Conan：仓库列表（通配全量）+ 安装引导 ---------- */
export function ConanRepo({ shared, conanSearchApi, gotoPython }: {
  shared: EcoShared; conanSearchApi?: string; gotoPython: () => void
}): JSX.Element {
  const [all, setAll] = useState<Array<{ name: string; ver: string }> | null>(null)
  const [filter, setFilter] = useState('')
  const [err, setErr] = useState('')
  /* 已安装（本地 cache）：conan list --format=json——装过的包行内翻"已装"徽章
   * （用户反馈装了 2048 看不到——此前只有远端全量目录无本地态） */
  const [installedSet, setInstalledSet] = useState<Set<string>>(new Set())
  const loadInstalled = (): void => {
    void window.terminal.devenvExecCollect('conan list --format=json 2>/dev/null', 30000).then((r) => {
      try {
        /* 实际格式：{"Local Cache": {"2048.c/1.0.3": {...}}}（递归收 ref 键，兼容变体） */
        const d = JSON.parse((r.out || '').trim()) as unknown
        const names = new Set<string>()
        const harvest = (obj: unknown): void => {
          if (!obj || typeof obj !== 'object') return
          for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
            if (k.includes('/')) names.add(k.split('/')[0])
            else harvest(v)
          }
        }
        harvest(d)
        setInstalledSet(names)
      } catch { setInstalledSet(new Set()) }
    }).catch(() => setInstalledSet(new Set()))
  }
  useEffect(() => { loadInstalled() }, [shared.ecoRev])

  const load = (): void => {
    setAll(null); setErr('')
    const api = (conanSearchApi || 'https://conan.cnb.cool/OpenHarmonyPCDeveloper/Conan/-/packages/v2/conans/search?q=*')
      .replace('{name}', '*')
    void window.terminal.devenvFetch(api, 25000).then((r) => {
      if (!r.ok || !r.text) { setErr(r.err || `HTTP ${r.status ?? ''}`); return }
      try {
        const d = JSON.parse(r.text) as { results?: string[] }
        setAll((d.results || []).map((rv) => {
          const at = rv.lastIndexOf('/')
          return { name: at > 0 ? rv.slice(0, at) : rv, ver: at > 0 ? rv.slice(at + 1) : '' }
        }))
      } catch { setErr('解析失败') }
    }).catch(() => setErr('网络不可达'))
  }
  useEffect(() => { if (shared.det?.conan && all === null && !err) load() }, [shared.det?.conan])

  if (!shared.det?.conan) {
    return (
      <div className="dbx-eco-gate">
        <Package size={22} strokeWidth={1.2} color="var(--text-muted)" style={{ flexShrink: 0 }} />
        <div className="dbx-eco-gate-txt">
          <div className="dbx-eco-gate-title">未安装 Conan</div>
          <div className="dbx-eco-gate-sub">
            {shared.det?.python ? 'Python 已就绪，点击安装 Conan' : '需要先安装 Python，之后即可安装 Conan'}
          </div>
        </div>
        {!shared.det?.python && <button className="dbx-btn" onClick={gotoPython}><ArrowRight size={10} /> 前往 Python</button>}
        {shared.det?.python && (
          <button className="dbx-btn primary" disabled={shared.task?.status === 'run'}
            onClick={() => shared.startTask('安装 Conan', { run: ['python3', '-m', 'pip', 'install', 'conan'] }, 'auto')}>
            <Play size={10} /> 一键安装
          </button>
        )}
      </div>
    )
  }

  const q = filter.trim().toLowerCase()
  const shown = (all || []).filter((r) => !q || r.name.toLowerCase().includes(q)).slice(0, 60)
  return (
    <>
      <div className="dbx-pullrow" style={{ marginBottom: 4 }}>
        <Search size={10} color="var(--text-muted)" />
        <input value={filter} placeholder={`搜索软件包（共 ${all === null ? '…' : all.length} 个）…`} spellCheck={false}
          onChange={(e) => setFilter(e.target.value)} />
        <button className="dbx-btn" disabled={shared.task?.status === 'run'} onClick={load}><Activity size={10} /> 刷新</button>
      </div>
      {err && <div className="dbx-hint err">暂时无法获取列表：{err}</div>}
      {all === null && !err && <div className="dbx-hint">载入中…</div>}
      {shown.map((r) => (
        <div key={r.name + '/' + r.ver} className="dbx-lib-row">
          <Boxes size={10} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          <span className="dbx-lib-name">{r.name}</span>
          <span className="dbx-lib-ver">{r.ver}</span>
          {rowInstalling(shared, r.name) ? (
            <span className="dbx-eco-badge warn" title="安装中…"><Activity size={9} className="animate-spin" style={{ verticalAlign: -1 }} /> 安装中</span>
          ) : installedSet.has(r.name) ? (
            <span className="dbx-eco-badge" title="已在本地缓存（conan list）">已装</span>
          ) : (
            <button className="sfx-iconbtn" title={`安装 ${r.name}`} disabled={shared.task?.status === 'run'}
              onClick={() => shared.startTask(`安装 ${r.name} ${r.ver}`, { run: ['conan', 'install', `--requires=${r.name}/${r.ver}`, '--build=missing', '--deployer-package=*'] }, 'auto')}>
              <Download size={10} />
            </button>
          )}
        </div>
      ))}
      {all !== null && all.length > 60 && !q && <div className="dbx-hint">结果较多，输入名称快速定位</div>}
    </>
  )
}

/* ---------- Brew：三栏（鸿蒙 Tap | Homebrew 官方 | 已安装）+ tap 源管理 ---------- */
/* brew formula 目录端点 = 发现文档 repositories(kind=brew).catalog（接入指导 §7）——同 platApi 缓存模式 */
let brewCatCache: string | null | undefined
async function brewCatalogUrl(): Promise<string | null> {
  if (brewCatCache !== undefined) return brewCatCache
  try {
    const d = await window.terminal.devenvDiscovery()
    const br = (d?.doc?.repositories || []).find((r) => r.kind === 'brew' && r.catalog)
    brewCatCache = br?.catalog || null
  } catch { brewCatCache = null }
  return brewCatCache
}

type BrewPkg = { name: string; desc: string; ver?: string; src: 'tap' | 'cli' }

export function BrewRepo({ shared, ecoRev }: { shared: EcoShared; ecoRev: number }): JSX.Element {
  const [tab, setTab] = useState(0)
  const [tapRepo, setTapRepo] = useState<BrewPkg[] | null>(null)
  const [official, setOfficial] = useState<string[] | null>(null)
  const [officialBusy, setOfficialBusy] = useState(false)
  const [installed, setInstalled] = useState<Array<{ name: string; ver: string }> | null>(null)
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [taps, setTaps] = useState<string[]>([])
  const [tapInput, setTapInput] = useState('')

  const loadTap = (): void => {
    setTapRepo(null)
    void brewCatalogUrl().then((catUrl) => {
      if (!catUrl) { setTapRepo([]); return }
      void window.terminal.devenvFetch(catUrl, 15000).then((r) => {
        if (!r.ok || !r.text) { setTapRepo([]); return }
        try {
          const cat = JSON.parse(r.text) as { formulas?: Array<{ name?: string; desc?: string; version?: string }> }
          setTapRepo((cat.formulas || []).map((f) => ({ name: f.name || '', desc: (f.desc || '').slice(0, 40), ver: f.version, src: 'tap' as const })).filter((x) => x.name))
        } catch { setTapRepo([]) }
      }).catch(() => setTapRepo([]))
    })
  }
  const loadInstalled = (): void => {
    if (!shared.det?.brewPath) return
    setInstalled(null)
    void window.terminal.devenvExecCollect('brew list --formula --versions 2>/dev/null', 30000).then((r) => {
      const rows: Array<{ name: string; ver: string }> = []
      for (const ln of (r.out || '').split('\n')) {
        const parts = ln.trim().split(/\s+/)
        if (parts.length >= 2 && parts[0]) rows.push({ name: parts[0], ver: parts.slice(1).sort(versCmp)[0] })
      }
      setInstalled(rows.sort((a, b) => a.name.localeCompare(b.name)))
    }).catch(() => setInstalled([]))
  }
  const loadTaps = (): void => {
    if (!shared.det?.brewPath) return
    void window.terminal.devenvExecCollect('brew tap 2>/dev/null', 20000).then((r) => {
      setTaps((r.out || '').split('\n').map((l) => l.trim()).filter(Boolean))
    }).catch(() => setTaps([]))
  }
  const loadOfficial = (): void => {
    if (!shared.det?.brewPath || official !== null) return
    setOfficialBusy(true)
    void window.terminal.devenvExecCollect('brew search /.+/ 2>/dev/null', 90000).then((r) => {
      setOfficialBusy(false)
      const names = (r.out || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.includes('==>') && !l.includes(' '))
      setOfficial(names)
    }).catch(() => { setOfficialBusy(false); setOfficial([]) })
  }
  useEffect(() => { loadTap(); loadTaps() }, [])
  useEffect(() => { loadInstalled() }, [ecoRev, shared.det?.brewPath])
  useEffect(() => { if (tab === 1) loadOfficial() }, [tab])

  const installedSet = new Set((installed || []).map((i) => i.name))
  const q = filter.trim().toLowerCase()
  const OFF_PAGE = 50
  const officialShown = (official || []).filter((n) => !q || n.toLowerCase().includes(q))
  const officialPage = officialShown.slice(page * OFF_PAGE, (page + 1) * OFF_PAGE)
  const tapShown = (tapRepo || []).filter((p) => !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q))

  return (
    <>
      <EcoTabs tabs={[`鸿蒙 Tap ${tapRepo === null ? '…' : tapRepo.length}`, `Homebrew 官方 ${official === null ? '…' : official.length}`, `已安装 ${installed === null ? '…' : installed.length}`]} cur={tab} onTab={(i) => { setTab(i); setPage(0) }} />
      <FilterBox value={filter} onChange={(v) => { setFilter(v); setPage(0) }}
        placeholder={tab === 0 ? '搜索鸿蒙 Tap…' : tab === 1 ? '搜索官方全库…' : '筛选已安装…'} />

      {tab === 0 && (
        <>
          {tapRepo === null && <div className="dbx-hint">载入中…</div>}
          {tapShown.map((p) => {
            const inst = installedSet.has(p.name)
            return (
              <div key={p.name} className="dbx-lib-row">
                {rowInstalling(shared, p.name) ? <span className="dbx-eco-badge warn" title="安装中…"><Activity size={9} className="animate-spin" style={{ verticalAlign: -1 }} /> 安装中</span>
                  : inst ? <span className="dbx-eco-badge">已装</span> : <span className="dbx-eco-badge pure">Tap</span>}
                <span className="dbx-lib-name">{p.name} <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-ui)' }}>{p.desc}</span></span>
                {p.ver && <span className="dbx-lib-ver">{p.ver}</span>}
                {!rowInstalling(shared, p.name) && (inst
                  ? <button className="sfx-iconbtn" title={`卸载 ${p.name}`} disabled={shared.task?.status === 'run'}
                      onClick={() => shared.startTask(`卸载 ${p.name}`, { run: ['brew', 'uninstall', p.name] }, 'auto')}><Trash2 size={10} /></button>
                  : <button className="sfx-iconbtn" title={shared.det?.brewPath ? `安装 ${p.name}` : `安装 ${p.name}（需先安装 Harmonybrew 本体）`}
                      disabled={shared.task?.status === 'run'}
                      onClick={() => {
                        if (!shared.det?.brewPath) { shared.say('目录来自平台在线索引；安装需先装 Harmonybrew 本体（开发环境 → Harmonybrew）'); return }
                        shared.startTask(`安装 ${p.name}`, { run: ['brew', 'install', p.name] }, 'auto')
                      }}><Download size={10} /></button>)}
              </div>
            )
          })}
        </>
      )}

      {tab === 1 && (
        <>
          <div className="dbx-pullrow" style={{ marginBottom: 2 }}>
            <span className="dbx-row-desc">官方全库 · 含原生代码的包在鸿蒙上优先用鸿蒙 Tap 适配版</span>
            <span className="hue-grow" />
            <button className="dbx-btn" disabled={officialBusy || page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={10} /> 上一页</button>
            <span className="dbx-row-desc">第 {page + 1}/{Math.max(1, Math.ceil(officialShown.length / OFF_PAGE))} 页</span>
            <button className="dbx-btn" disabled={officialBusy || (page + 1) * OFF_PAGE >= officialShown.length} onClick={() => setPage((p) => p + 1)}>下一页 <ChevronRight size={10} /></button>
          </div>
          {officialBusy && official === null && <div className="dbx-hint">载入官方全库索引（首次较慢）…</div>}
          {officialPage.map((n) => {
            const inst = installedSet.has(n)
            return (
              <div key={n} className="dbx-lib-row">
                {rowInstalling(shared, n) ? <span className="dbx-eco-badge warn" title="安装中…"><Activity size={9} className="animate-spin" style={{ verticalAlign: -1 }} /> 安装中</span>
                  : inst ? <span className="dbx-eco-badge">已装</span> : <span className="dbx-eco-badge warn">官方</span>}
                <span className="dbx-lib-name">{n}</span>
                {!rowInstalling(shared, n) && (
                  <button className="sfx-iconbtn" title={shared.det?.brewPath ? `安装 ${n}` : `安装 ${n}（需先安装 Harmonybrew 本体）`}
                    disabled={shared.task?.status === 'run'}
                    onClick={() => {
                      if (!shared.det?.brewPath) { shared.say('目录来自平台在线索引；安装需先装 Harmonybrew 本体（开发环境 → Harmonybrew）'); return }
                      shared.startTask(`安装 ${n}`, { run: ['brew', 'install', n] }, 'auto')
                    }}><Download size={10} /></button>
                )}
              </div>
            )
          })}
        </>
      )}

      {tab === 2 && (
        <>
          {installed?.length === 0 && <div className="dbx-hint">还没有安装任何软件包</div>}
          {(installed || []).filter((i) => !q || i.name.includes(q)).map((it) => (
            <div key={it.name} className="dbx-lib-row">
              <span className="dbx-eco-badge">已装</span>
              <span className="dbx-lib-name">{it.name}</span>
              <span className="dbx-lib-ver">{it.ver}</span>
              <button className="sfx-iconbtn" title={`卸载 ${it.name}`} disabled={shared.task?.status === 'run'}
                onClick={() => shared.startTask(`卸载 ${it.name}`, { run: ['brew', 'uninstall', it.name] }, 'auto')}>
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </>
      )}

      <div className="dbx-sec-title" style={{ marginTop: 8 }}>Tap 源</div>
      {taps.map((t) => (
        <div key={t} className="dbx-lib-row">
          <span className="dbx-eco-badge pure">tap</span>
          <span className="dbx-lib-name">{t}</span>
          <button className="sfx-iconbtn" title={`移除 tap ${t}`} disabled={shared.task?.status === 'run'}
            onClick={() => shared.startTask(`移除 tap ${t}`, { run: ['brew', 'untap', t] }, 'auto')}><Trash2 size={10} /></button>
        </div>
      ))}
      <div className="dbx-pullrow">
        <input value={tapInput} placeholder="添加 tap（如 user/repo）" spellCheck={false}
          onChange={(e) => setTapInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && tapInput.trim()) { shared.startTask(`添加 tap ${tapInput.trim()}`, { run: ['brew', 'tap', tapInput.trim()] }, 'auto'); setTapInput('') } }} />
        <button className="dbx-btn" disabled={!tapInput.trim() || shared.task?.status === 'run'}
          onClick={() => { shared.startTask(`添加 tap ${tapInput.trim()}`, { run: ['brew', 'tap', tapInput.trim()] }, 'auto'); setTapInput('') }}>添加</button>
        <button className="dbx-btn" onClick={loadTaps}>刷新</button>
      </div>
    </>
  )
}

/* 简易版本比较（降序用：返回>0 表示 a>b） */
function versCmp(a: string, b: string): number {
  const pa = a.split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  const pb = b.split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}
