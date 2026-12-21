/* 开发环境面板 v3 — DevBox 体系对齐版（数据源/命令/交互对齐 DevBox v2.1 PRD）
   对齐要点（dev/devbox-alignment-20261029.md）：
   - 安装类操作从「复制命令」升级为 GUI 内长任务真执行（流式输出+取消+成败反馈）
   - 命令体系取 DevBox 源码真值：conan install <name>/<ver>@ohpcd/stable；Python 走 volces 制品仓
   - 数据源取 DevBox 真值：Python 版本=ARTIFACT_BASE/index.json（db/python.json 是安装配置非版本表）
   - pip 源（OHPCD 必选+PyPI+清华+阿里）→ ~/.pip/pip.conf；npm 源（npmmirror 等）→ ~/.npmrc
   - 体检五类：运行时实测 / PATH devbox 标记块 / 镜像连通 / 磁盘占用 / 注册表(DevBox 侧)
   - 环境变量：devbox 标记块只读 + 未保存切换阻断
   - 通用工具（v3.2）：ophcd.pkg manifest 目录驱动；制品仓地址经平台发现服务 /api/discovery 解析
     （三级链 live→cache→default + host 白名单，见 dev/DISCOVERY-API-REQUIREMENTS-20261030.md）；
     已装判定只认 ophpcd/brew 渠道安装（~/usr/local 标记或 brew 路径），系统同名命令标注"系统已带"不算已装；
     安装按 manifest install 步骤语义生成脚本（download→sha256→extract→current 链接→link_bin→PATH→验证）
   API: devenvDetect/devenvExec/devenvExecCollect/devenvFsRead/devenvFsWrite/devenvFetch/devenvDiscovery/onDevenvData/onDevenvExit/devenvKill */

import { useCallback, useEffect, useRef, useState } from 'react'
import { EcoGate, EcoFold, type EcoShared } from './DevEnvEco'
import SoftwareCenter, { type CenterEco } from './SoftwareCenter'
import {
  X, RefreshCw, Play, Save, Plus, Trash2, RotateCcw, Lock,
  Variable, Package, Code2, Boxes, Terminal as TerminalIcon, Wrench,
  Coffee, Hexagon, Cog, Server, Search, Square, Activity, Download, ShieldCheck, ArrowRight, Copy,
} from 'lucide-react'

type DevDetect = {
  home: string; homeReadable: boolean; sandboxed: boolean
  zsh: boolean; brewPath: string | null; brewVersion: string | null
  python: string | null; conan: string | null; curl: boolean; git: boolean; tar: boolean
}

type EnvVar = { name: string; value: string; modified: boolean; deleted: boolean; locked: boolean }

type Mod = 'python' | 'java' | 'go' | 'rust' | 'node' | 'lua' | 'perl' | 'php' | 'conan' | 'tools' | 'brew' | 'env'

/* 功能开关：Go 运行时制品仓暂无源（brew 兜底亦不可用），整页签宏关闭
   —— 制品上架后改 true 即恢复（数据层 RUNTIMES 保留不动） */
const ENABLE_GO_RUNTIME = false

/* 制品仓/平台端点全部来自发现文档（live→cache→构建期种子，见 devenv.ts dvDiscovery）——
 * 渲染层不再持有服务地址硬编码（2026-11-05 接入指导 §0：客户端永久硬编码仅发现端点+host 白名单，均在主进程） */

/* v2 repositories 显示名（id → 中文；未命中显示 id） */
const REPO_NAME: Record<string, string> = {
  'pip-ohpcd': 'OHPCD 社区源', 'pip-official': 'PyPI 官方',
  'npm-mirror': 'npmmirror', 'npm-official': 'npm 官方',
  'conan-ohpcd': 'OHPCD Conan 源', 'brew-harmony': 'Harmonybrew',
}

const PIP_PRESETS = [
  { name: 'OHPCD社区源', url: 'https://pypi.cnb.cool/OpenHarmonyPCDeveloper/pypi/-/packages/simple', trusted: 'pypi.cnb.cool', must: true },
  { name: 'PyPI 官方', url: 'https://pypi.org/simple', trusted: 'pypi.org', must: false },
  { name: '清华镜像', url: 'https://pypi.tuna.tsinghua.edu.cn/simple', trusted: 'pypi.tuna.tsinghua.edu.cn', must: false },
  { name: '阿里镜像', url: 'https://mirrors.aliyun.com/pypi/simple', trusted: 'mirrors.aliyun.com', must: false },
]
const NPM_PRESETS = [
  { name: 'npmmirror（推荐）', url: 'https://registry.npmmirror.com' },
  { name: '华为云', url: 'https://repo.huaweicloud.com/repository/npm/' },
  { name: '腾讯云', url: 'https://mirrors.cloud.tencent.com/npm/' },
  { name: 'npm 官方', url: 'https://registry.npmjs.org' },
]

/* ---- 环境变量编辑小窗（Windows 式：独立子窗承载，含 : 变量子项列表） ---- */
function EnvEditDialog({ name, file, initial, managed, onApply, onClose }: {
  name: string
  file: string
  initial: string
  managed: boolean /* 仅提示：自动管理变量可正常编辑，改动会被收编保留 */
  onApply: (newName: string, value: string) => void
  onClose: () => void
}): JSX.Element {
  const [draftName, setDraftName] = useState(name)
  const [win, setWin] = useState<{ w: number; h: number }>({ w: 520, h: 460 })
  const [raw, setRaw] = useState('')
  const [textMode, setTextMode] = useState(false)
  /* 用户标签持久化：只存 localStorage 映射（文件+变量名+路径→标签）——
     管道符写进 .zshrc 会破坏真实 PATH，故 value 落盘前必剥（此前标签"能输不能存"的根因） */
  const lbKey = 'pt.envlabel.' + file + '.' + name
  const readLabels = (): Record<string, string> => {
    try { return JSON.parse(localStorage.getItem(lbKey) || '{}') as Record<string, string> } catch { return {} }
  }
  const [segs, setSegs] = useState<string[]>(() => {
    const lb = readLabels()
    return initial.split(':').map((p) => { const path = p.split('|')[0].trim(); return lb[path] ? `${p}|${lb[path]}` : p })
  })
  const multi = initial.includes(':') || segs.length > 1
  /* 段可带「路径|标签」注记：保存时剥离标签，只留路径 */
  const value = textMode ? raw : segs.map((x) => x.split('|')[0].trim()).filter(Boolean).join(':')
  const move = (i: number, dir: -1 | 1): void => {
    setSegs((s) => {
      const j = i + dir
      if (!s[j]) return s
      const c = [...s]
      ;[c[i], c[j]] = [c[j], c[i]]
      return c
    })
  }
  return (
    <div className="overlay" style={{ zIndex: 820 }} onClick={onClose}>
      <div className="dialog" style={{ width: win.w, maxWidth: '94vw', height: win.h, maxHeight: '88vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
        <div className="env-dlg-rs" onMouseDown={(e) => {
          e.preventDefault(); e.stopPropagation()
          const st = { x: e.clientX, y: e.clientY, w: win.w, h: win.h }
          const mv = (ev: MouseEvent): void => setWin({ w: Math.min(innerWidth * 0.94, Math.max(420, st.w + ev.clientX - st.x)), h: Math.min(innerHeight * 0.88, Math.max(280, st.h + ev.clientY - st.y)) })
          const up = (): void => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
          window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
        }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>编辑环境变量</span>
          <span className="hue-grow" />
          <span className="dbx-row-desc">{multi ? `${segs.filter(Boolean).length} 项 · 保存时按 : 拼回` : '单值变量'}</span>
        </div>
        {managed && <div className="dbx-row-desc" style={{ marginBottom: 6 }}>ⓘ 自动管理变量（{name}）：可直接修改，工具装卸时会在此基础上收编维护</div>}
        <label className="dlg-field" style={{ marginBottom: 8 }}>变量名
          <input className="dlg-input" value={draftName} spellCheck={false}
            onChange={(e) => setDraftName(e.target.value)} placeholder="如 JAVA_HOME" />
        </label>
        {/* .dlg-field 原生是 display:block：段列表要滚动必须让约束链贯通——label 自身转 flex 列，内层 div 才会被弹窗高度约束（26 段 PATH 实测曾把添加按钮裁出视口） */}
        <label className="dlg-field" style={{ marginBottom: 8, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>变量值
          <div style={{ flex: 1, minWidth: 0, marginTop: 4, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {multi && !textMode ? (
              <>
                <div style={{ flex: 1, minHeight: 60, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, paddingRight: 2 }}>
                  {segs.map((sg, i) => {
                    const segPath = sg.split('|')[0].trim()
                    const segLbl = sg.includes('|') ? sg.split('|').pop()?.trim() : ''
                    const segOwner = (() => {
                      if (segPath.includes('.harmonybrew')) return 'Brew'
                      if (/\/python/i.test(segPath)) return 'Python'
                      if (/BiShengJDK/i.test(segPath)) return 'Java'
                      if (/\/node\//.test(segPath)) return 'Node'
                      const lm = /usr\/local\/([\w.-]+)\/current/.exec(segPath)
                      if (lm) return lm[1]
                      if (/usr\/local\/bin/.test(segPath)) return '通用'
                      return ''
                    })()
                    return (
                    <div key={i} className="dbx-env-seg">
                      <span className="dbx-env-seg-i">{i + 1}</span>
                      <input value={sg} spellCheck={false} style={{ minWidth: 0, flexShrink: 1 }} placeholder="路径（可带 |标签）"
                        onChange={(e) => setSegs((s) => s.map((x, j) => (j === i ? e.target.value : x)))} />
                      <button className="sfx-iconbtn" title="上移" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                      <button className="sfx-iconbtn" title="下移" disabled={i === segs.length - 1} onClick={() => move(i, 1)}>↓</button>
                      <span style={{ width: 44, flexShrink: 0, display: 'inline-flex', justifyContent: 'flex-end' }}>
                        {(segOwner || segLbl) && <span className="dbx-eco-badge pure" style={{ fontSize: 8, padding: '1px 5px' }} title={segOwner ? `自动归属 ${segOwner}${segLbl ? ` · 用户标签 ${segLbl}` : ''}` : `用户标签 ${segLbl}`}>{segLbl || segOwner}</span>}
                      </span>
                      <button className="sfx-iconbtn" title="删除此项" onClick={() => setSegs((s) => s.filter((_, j) => j !== i))}>×</button>
                    </div>
                    )
                  })}
                </div>
                <div className="dbx-pullrow" style={{ marginTop: 5, flexShrink: 0 }}>
                  <button className="dbx-btn" onClick={() => setSegs((s) => [...s, ''])}><Plus size={10} /> 添加一项（路径可带 |标签 注记）</button>
                  <span className="hue-grow" />
                  <button className="dbx-btn" onClick={() => { setRaw(value); setTextMode(true) }}>文本模式</button>
                </div>
              </>
            ) : (
              <>
                <textarea className="dbx-env-ta" rows={4} value={textMode ? raw : initial.includes(':') ? segs.join(':') : initial}
                  onChange={(e) => { if (!textMode) setTextMode(true); setRaw(e.target.value) }} spellCheck={false}
                  placeholder="变量值（多值用 : 分隔）" />
                {multi && textMode && (
                  <div className="dbx-pullrow" style={{ marginTop: 4 }}>
                    <button className="dbx-btn" onClick={() => { setSegs(raw.split(':')); setTextMode(false) }}>列表模式</button>
                    <span className="dbx-row-desc">切回列表将按 : 重新拆分</span>
                  </div>
                )}
              </>
            )}
          </div>
        </label>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="dlg-btn" onClick={onClose}>取消</button>
          <button className="dlg-btn primary" onClick={() => {
            /* 标签落 localStorage（路径→标签映射；变量改名则迁移键），value 仍剥管道写 zshrc */
            const m: Record<string, string> = {}
            segs.forEach((sg) => { const i = sg.indexOf('|'); if (i > 0) { const p = sg.slice(0, i).trim(); const l = sg.slice(i + 1).trim(); if (p && l) m[p] = l } })
            try {
              localStorage.setItem(lbKey, JSON.stringify(m))
              const nn = draftName.trim().replace(/[^A-Za-z0-9_]/g, '_')
              if (nn && nn !== name) { localStorage.removeItem(lbKey); localStorage.setItem('pt.envlabel.' + file + '.' + nn, JSON.stringify(m)) }
            } catch { /* ignore */ }
            onApply(draftName, value)
          }}>确定</button>
        </div>
      </div>
    </div>
  )
}

/* ---- Shell 环境变量解析/序列化（round-trip 安全；devbox 标记块 → locked） ---- */
function envParse(text: string): { lines: string[]; order: string[]; vars: Record<string, EnvVar> } {
  const lines = text.split('\n')
  const order: string[] = []
  const vars: Record<string, EnvVar> = {}
  let inBlock = false
  lines.forEach((ln) => {
    const t = ln.trim()
    /* 块标记：主进程 ENV_BLOCK_BEGIN='ohpcd devenv'（早期写 devbox——两版都认；
     * 只认 devbox 时块内 PATH/LD_LIBRARY_PATH 判为非 locked，手改后被 rewriteEnvBlock 覆盖） */
    if (/^#\s*>>>\s*(devbox|ohpcd devenv)/.test(t)) { inBlock = true; return }
    if (/^#\s*<<<\s*(devbox|ohpcd devenv)/.test(t)) { inBlock = false; return }
    const m = /^export\s+([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(t)
    if (!m) return
    /* 用户附加段（自引用前置行，如 export LD_LIBRARY_PATH=/mylib:${LD_LIBRARY_PATH}）：
       与自动管理块同名共存——跳过，防 vars 拼接语义破坏（serialize 单独保留） */
    if (/\$\{LD_LIBRARY_PATH\}|\$\{PATH\}/.test(m[2])) return
    let val = m[2].trim()
    if (val.length >= 2 && ((val[0] === '"' && val[val.length - 1] === '"') || (val[0] === "'" && val[val.length - 1] === "'"))) val = val.slice(1, -1)
    const name = m[1]
    if (!vars[name]) { vars[name] = { name, value: val, modified: false, deleted: false, locked: inBlock }; order.push(name) }
    else { vars[name].value = vars[name].value + ':' + val }
  })
  return { lines, order, vars }
}

function envQuote(name: string, val: string): string {
  const q = /[^A-Za-z0-9_\/.,=+@%:-]/.test(val) ? '"' : ''
  const esc = q ? val.replace(/(["\\])/g, '\\$1') : val
  return `export ${name}=${q}${esc}${q}`
}

function envSerialize(model: { lines: string[]; order: string[]; vars: Record<string, EnvVar> }, newVars: string[]): string {
  const alive = new Set(model.order.filter((n) => !model.vars[n].deleted))
  const replaced = new Set<string>()
  const out: string[] = []
  model.lines.forEach((ln) => {
    const m = /^export\s+([A-Za-z_][A-Za-z0-9_]*)=/.exec(ln.trim())
    if (m) {
      if (alive.has(m[1]) && !replaced.has(m[1])) { out.push(envQuote(m[1], model.vars[m[1]].value)); replaced.add(m[1]) }
      else if (/\$\{LD_LIBRARY_PATH\}|\$\{PATH\}/.test(ln)) { out.push(ln) } /* 用户附加段：保留 */
      else if (!alive.has(m[1])) { /* 删除的行跳过 */ }
      else { /* 重复出现的行跳过 */ }
    } else out.push(ln)
  })
  newVars.forEach((n) => { if (!replaced.has(n)) out.push(envQuote(n, model.vars[n].value)) })
  let text = out.join('\n')
  if (text.length && text[text.length - 1] !== '\n') text += '\n'
  return text
}

/* ---- 语言运行时（manifest category=runtime 驱动；Go 制品仓暂未提供走 brew 兜底） ---- */
const RT_PKG: Partial<Record<Mod, string | null>> = {
  python: 'python', java: 'BiShengJDK', rust: 'rust', node: 'node',
  lua: 'lua', perl: 'perl', php: 'php', go: null,
}
const RT_LABEL: Record<string, string> = {
  python: 'Python', BiShengJDK: 'Java（BiShengJDK）', rust: 'Rust', node: 'Node.js',
  lua: 'Lua', perl: 'Perl', php: 'PHP',
}
type RuntimeCfg = {
  id: Mod; name: string; cmd: string; ver: string; install: string; includes: string
  Icon: typeof Code2
}
/* Go 未入制品仓：保留 brew 兜底配置 */
const RUNTIMES: RuntimeCfg[] = [
  {
    id: 'go', name: 'Go', cmd: 'go', ver: 'go version', Icon: Hexagon,
    install: 'brew install go', includes: 'Go 编译器 + go 工具链',
  },
]


/* ---- 通用工具：ophcd.pkg manifest 驱动（唯一权威索引，与 OHPCD 平台 /runtimes 同源） ---- */
type PkgVer = {
  ver: string; kernel: string; path: string; sha256: string; size: number
  url?: string /* AtomGit Release 直链（平台制品迁移期：搬完的有 url，未搬走 base+path 旧路径） */
  provides: string[]; requires: string[]
}
type PkgEntry = { name: string; summary: string; license: string; vers: PkgVer[] }

const verCmp = (a: string, b: string): number => {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0)
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return a.localeCompare(b)
}
/* 制品操作 op 构造（主进程原生化执行：下载/校验/布局/链接/PATH 全代码） */
type PkgOpObj = { pkgOp: Record<string, unknown> }
function installOp(e: PkgEntry, v: PkgVer, base: string): PkgOpObj {
  return { pkgOp: { kind: 'install', name: e.name, ver: v.ver, url: v.url && v.url.startsWith('https://') ? v.url : `${base}/${v.path}`, sha256: v.sha256, size: v.size, provides: v.provides } }
}
function uninstallOp(e: PkgEntry, ver: string, remaining: string[]): PkgOpObj {
  const provides = ver
    ? (e.vers.find((x) => x.ver === ver)?.provides ?? [])
    : Array.from(new Set(e.vers.flatMap((x) => x.provides))).filter(Boolean)
  return { pkgOp: { kind: 'uninstall', name: e.name, ver, remaining, provides } }
}
function switchOp(e: PkgEntry, ver: string): PkgOpObj {
  return { pkgOp: { kind: 'switch', name: e.name, ver, provides: e.vers.find((x) => x.ver === ver)?.provides ?? [] } }
}

const fmtPkg = (n: number): string =>
  n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : String(n)

/** 协议徽章短显：复合表达式只留主成分（GitHub 式），完整文本进 tooltip；先剔括号车标再拼 +… */
function shortLicense(lic: string): string {
  const parts = lic.split(' + ')
  let s = parts[0].trim().replace(/\s*\([^)]*\)\s*$/, '')
  if (parts.length > 1) s += ' +…'
  return s.length > 20 ? s.slice(0, 19) + '…' : s
}

/** 从任务日志解析 "[k/N] 步骤名" 进度（安装 6 步 / 卸载 3 步） */
function progOf(lines: string[]): { k: number; n: number; label: string } | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /^\[(\d+)\/(\d+)\]\s*(.+)/.exec(lines[i])
    if (m) return { k: Number(m[1]), n: Number(m[2]), label: m[3].slice(0, 44) }
  }
  return null
}
/** 相位映射进度（防回缩）：下载步骤占 0-70%（按字节百分比），解压/链接/校验等
 * 后续步骤均分 70-100%——旧算法下载 100% 跳到"步骤 2/5=40%"造成进度条回缩 */
function pctOf(pr: { k: number; n: number; label: string } | null): number {
  if (!pr || pr.n <= 0) return 0
  if (pr.k <= 1) {
    const dl = parseInt(/(\d+)%/.exec(pr.label)?.[1] || '0', 10) || 0
    return dl > 0 ? Math.min(70, Math.max(2, Math.round(dl * 0.7))) : 8
  }
  return Math.min(100, 70 + Math.round(((pr.k - 1) / Math.max(1, pr.n - 1)) * 30))
}

/* manifest 解析：schema v3（packages{name:{category,versions{"kernel-x.y.z/ver":{path,sha256,size,provides}}}}）
   tool 与 runtime 两类一并解析（运行时多版本管理）；同版本多 kernel 取最大；缓存按 base 键控 */
let catCache: { at: number; tools: PkgEntry[]; runtimes: PkgEntry[]; base: string } | null = null
let manifestPath = 'manifest.json'
function parsePkgsOfCategory(text: string, category: string): PkgEntry[] {
  const d = JSON.parse(text) as {
    packages?: Record<string, {
      category?: string; summary?: string; license?: string
      versions?: Record<string, { path?: string; sha256?: string; size?: number; provides?: string[]; requires?: string[]; url?: string }>
    }>
  }
  const out: PkgEntry[] = []
  for (const [name, info] of Object.entries(d.packages || {})) {
    if (info.category !== category) continue
    const best = new Map<string, PkgVer>()
    for (const [vk, v] of Object.entries(info.versions || {})) {
      const slash = vk.indexOf('/')
      const kernel = slash > 0 ? vk.slice(0, slash) : ''
      const ver = slash > 0 ? vk.slice(slash + 1) : vk
      if ((!v.path && !v.url) || !v.sha256) continue /* url 直链与 path 旧路径二者有其一即可（迁移期共存） */
      const cur = best.get(ver)
      if (!cur || kernel > cur.kernel) {
        best.set(ver, { ver, kernel, path: v.path || '', url: v.url, sha256: v.sha256, size: v.size || 0, provides: v.provides || [], requires: v.requires || [] })
      }
    }
    const vers = Array.from(best.values()).sort((x, y) => verCmp(y.ver, x.ver))
    if (vers.length) out.push({ name, summary: info.summary || '', license: info.license || '', vers })
  }
  out.sort((a, b) => a.name.localeCompare(b.name))
  return out
}

type Task = { id: number; label: string; lines: string[]; status: 'run' | 'ok' | 'fail'; tool?: string; cmd?: string | PkgOpObj | { run: [string, ...string[]] }; origin?: Mod } | null

export default function DevEnvPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [mod, setMod] = useState<Mod>('tools')
  const [det, setDet] = useState<DevDetect | null>(null)

  /* 轻量操作反馈条（保存成功/失败等；4s 自动消失，替代旧命令窗日志） */
  const [flash, setFlash] = useState('')

  /* 长任务（GUI 内真执行：流式输出 + 取消） */
  const [task, setTask] = useState<Task>(null)
  /* 当前任务对应的工具名（卡片上显示"安装中"状态） */
  const [activeTool, setActiveTool] = useState<string | null>(null)

  /* 环境变量 */
  const [envFile, setEnvFile] = useState('.zshrc')
  const [envModel, setEnvModel] = useState<{ lines: string[]; order: string[]; vars: Record<string, EnvVar> } | null>(null)
  const [envDirty, setEnvDirty] = useState(0)
  const [newVarName, setNewVarName] = useState('')
  const [envSearch, setEnvSearch] = useState('')
  const [pendingNav, setPendingNav] = useState<Mod | null>(null)
  /* 展开编辑的变量名（Windows 式编辑器：单值=输入框；含 : =子项列表 上移/下移/删除/添加） */
  const [envEdit, setEnvEdit] = useState<string | null>(null)

  const [rtProbe, setRtProbe] = useState<Record<string, { ok: boolean; line: string } | null>>({})
  /* 通用工具（manifest 驱动）：目录 + 已装探测（渠道判定；只认 ophpcd/brew 安装，系统同名命令不算已装） */
  const [catalog, setCatalog] = useState<PkgEntry[] | null>(null)
  const [catErr, setCatErr] = useState('')
  const [catSearch, setCatSearch] = useState('')
  const [verSel, setVerSel] = useState<Record<string, string>>({})
  const [toolWhich, setToolWhich] = useState<Record<string, string> | null>(null) /* probeCmd → which 路径 */
  const [localCh, setLocalCh] = useState<Set<string>>(new Set()) /* 工具名 → ophpcd 本地渠道已装 */
  const [confirmRm, setConfirmRm] = useState<string | null>(null)
  const [repoBase, setRepoBase] = useState('')
  const [discSrc, setDiscSrc] = useState<'live' | 'cache' | 'seed' | 'offline'>('offline')
  const catRef = useRef<PkgEntry[] | null>(null)
  /* 语言运行时（manifest category=runtime）：目录 + 已装状态（各版本目录 + current 指向） */
  const [rtCatalog, setRtCatalog] = useState<PkgEntry[] | null>(null)
  const [rtState, setRtState] = useState<Record<string, { versions: string[]; current: string }> | null>(null)
  /* 语言包源 / brew（Discovery v2 repositories 驱动；空则回退硬编码预设） */
  const [discRepos, setDiscRepos] = useState<Array<{ id: string; kind: string; name: string; url: string; recommended: boolean; trustedHost?: string; searchApi?: string }>>([])
  const [discBrew, setDiscBrew] = useState<{ install: string; site: string } | null>(null)
  /* 批量模式：勾选多行 → 队列依次自动装卸（失败暂停，重试/关闭后续跑） */
  const [batchMode, setBatchMode] = useState(false)
  const [selSet, setSelSet] = useState<Record<string, boolean>>({})
  const [queue, setQueue] = useState<Array<{ name: string; kind: 'install' | 'uninstall' | 'switch' }>>([])
  const queueFailNoted = useRef(false)
  /* 本地安装账本：装/卸成功落账（manifest 快照），卸载有据/离网可见/更新感知 */
  const [regMap, setRegMap] = useState<Record<string, { name: string; ver: string; provides: string[]; installedAt: number; repoBase: string; size?: number }> | null>(null)
  const pendingReg = useRef<{ kind: 'install' | 'uninstall' | 'put'; name: string; entry?: { name: string; ver: string; provides: string[]; installedAt: number; repoBase: string; size?: number } } | null>(null)

  const [brewOutdated, setBrewOutdated] = useState<Array<{ name: string; cur: string; latest: string }> | null>(null)
  const [brewDoctor, setBrewDoctor] = useState<Array<{ ok: boolean; line: string }> | null>(null)
  const [pipSel, setPipSel] = useState<string[]>([PIP_PRESETS[0].url])
  const [pipNow, setPipNow] = useState<string>('')
  const [npmSel, setNpmSel] = useState(NPM_PRESETS[0].url)
  const [npmRegistryNow, setNpmRegistryNow] = useState('')
  /* 生态刷新序列号：任一任务成功 bump → 已装库/配方/GUI 列表重载 */
  const [ecoRev, setEcoRev] = useState(0)
  /* 软件中心弹窗：null=关闭 */
  const [center, setCenter] = useState<CenterEco | null>(null)

  const reloadDetect = useCallback(async (): Promise<void> => {
    try { setDet(await window.terminal.devenvDetect()) } catch { setDet(null) }
  }, [])
  useEffect(() => { void reloadDetect() }, [reloadDetect])

  /* 跨应用及时刷新：面板开启期间 30s 轮询（DevBox 与本应用可能同时操作同一套环境） */
  useEffect(() => {
    const t = window.setInterval(() => { void reloadDetect() }, 30000)
    return () => { window.clearInterval(t) }
  }, [reloadDetect])

  const say = (ln: string): void => setFlash(ln)
  useEffect(() => {
    if (!flash) return
    const t = window.setTimeout(() => setFlash(''), 4000)
    return () => { window.clearTimeout(t) }
  }, [flash])

  /* ===== 长任务执行器 ===== */
  const startTask = (label: string, command: string | PkgOpObj | { run: [string, ...string[]] }, toolName?: string): void => {
    if (task && task.status === 'run') return /* 执行中不可重复触发（DevBox §4.7）；已完成的结果盒允许被新任务顶替 */
    setTask({ id: 0, label, lines: [], status: 'run', tool: toolName, cmd: command, origin: mod })
    /* 'auto' = 成功即收（GUI 任务：brew/pip/npm/conan 等非卡片内嵌场景），不占 activeTool */
    if (toolName && toolName !== 'auto') setActiveTool(toolName)
    else if (!toolName) setActiveTool(null)
    /* 任务隔离：队列连续执行时，前一任务的迟到事件（exit/data）不得影响本任务——
       事件按 jobId 过滤（0=invoke 尚未返回的窗口期，此时到达的事件视为本任务） */
    let myId = 0
    const isMine = (id: number): boolean => myId === 0 || id === myId
    const offData = window.terminal.onDevenvData((ev) => {
      if (!isMine(ev.id)) return
      setTask((t) => {
        if (!t || t.id !== ev.id) return t
        const ln = ev.kind === 'err' ? '✗ ' + ev.line : ev.line
        return { ...t, lines: [...t.lines, ln].slice(-60) }
      })
    })
    const offExit = window.terminal.onDevenvExit((ev) => {
      if (!isMine(ev.id)) return /* 他人任务的迟到事件：整体忽略（防串任务清状态/拆监听） */
      myId = ev.id
      setTask((t) => {
        if (!t || t.id !== ev.id) return t
        const ok = ev.code === 0 && !ev.killed
        /* 任务成功 → 整盒清除（Windows 安装器式收起）——含纯 shell 任务（brew 等：
         * 无 tool 的成功卡曾残留且走命令行分支显示尾行=用户所见"命令行式"）；失败保留供重试 */
        if (ok) return null
        return { ...t, status: ok ? 'ok' : 'fail' }
      })
      if (ev.code === 0) {
        /* GUI 任务（'auto'）成功 → toast 反馈 + 生态列表刷新（已装库/配方等） */
        setEcoRev((n) => n + 1)
        if (toolName === 'auto') say('✓ ' + label)
      }
      if (ev.code === 0 && pendingReg.current) {
        const op = pendingReg.current
        pendingReg.current = null
        /* 落账/销账/改账（版本切换）：本地 pkg-registry（manifest 快照），失败不影响主流程 */
        void window.terminal.devenvPkgRegistry(op.kind === 'uninstall' ? 'del' : 'put', op.name, op.entry)
          .then((m) => setRegMap(m))
          .catch(() => undefined)
      }
      setActiveTool((cur) => (ev.code === 0 || ev.killed) ? null : cur) /* 成功/取消即清；失败保留 → 卡片内显示失败行+重试 */
      void reloadDetect() /* 命令可能改变环境（如安装），立即刷新 */
      if (ev.code === 0) { setToolWhich(null); setRtState(null) } /* 装/卸/切换成功 → 工具与运行时自动重探测 */
      offData(); offExit()
    })
    const invoke = typeof command === 'string'
      ? window.terminal.devenvExec(command, { timeoutMs: 600000 })
      : 'pkgOp' in command
        ? window.terminal.devenvPkgOp(command.pkgOp)
        : window.terminal.devenvRun(command.run[0], command.run.slice(1), { timeoutMs: 600000 })
    invoke.then((r) => {
      if (!r.ok || r.id == null) {
        myId = -1
        setTask({ id: 0, label, lines: ['启动失败: ' + (r.err || '')], status: 'fail' })
        offData(); offExit()
        return
      }
      myId = r.id
      /* 仅认领仍是自己的新任务（id=0）；已被后续任务顶替/清空时不复活 */
      setTask((t) => (t && t.status === 'run' && t.id === 0 ? { ...t, id: r.id! } : t))
    })
  }

  const cancelTask = (): void => {
    if (task && task.id) {
      /* 双通道：shell 任务 dvKill，原生 op 任务 pkgop-cancel（其一必返回 false） */
      void window.terminal.devenvKill(task.id).then((k) => { if (!k) void window.terminal.devenvPkgOpCancel(task.id!) })
    }
    setTask(null)
    setActiveTool(null)
  }

  const probeRt = useCallback((cfg: RuntimeCfg): void => {
    setRtProbe((p) => ({ ...p, [cfg.id]: null }))
    void window.terminal.devenvPkgState([cfg.cmd], [cfg.cmd]).then((st) => {
      const p2 = st.bins[cfg.cmd]
      const ver = (st.runtimes as Record<string, unknown>)['__ver__' + cfg.cmd]
      setRtProbe((p) => ({ ...p, [cfg.id]: { ok: !!p2, line: String(ver || cfg.name) } }))
    }).catch(() => setRtProbe((p) => ({ ...p, [cfg.id]: { ok: false, line: cfg.name } })))
  }, [])

  /* 目录加载：发现服务 v2 解析制品仓（artifact_repo.manifest 绝对地址，base 已下线 2026-11-13，
     live→cache→seed 两级+种子），再拉 manifest（缓存 5 分钟按 manifest 地址键控）；
     manifest_schema 非认识版本显式报错（协议 §3.1，现行 1、兼容期 3）；同时重拉安装账本 */
  const loadCatalog = useCallback((force = false): void => {
    setCatalog(null); setCatErr('')
    void window.terminal.devenvPkgRegistry('get').then((m) => setRegMap(m)).catch(() => undefined)
    void (async () => {
      let base = ''
      let src: 'live' | 'cache' | 'seed' | 'offline' = 'offline'
      let schema = 1
      try {
        const d = await window.terminal.devenvDiscovery()
        const ar = d?.doc?.artifactRepo
        if (ar?.base) base = ar.base.replace(/\/+$/, '')
        if (ar?.manifest) manifestPath = ar.manifest
        if (typeof ar?.manifestSchema === 'number') schema = ar.manifestSchema
        src = d?.src || 'offline'
        /* 语言包源 / brew（v2 repositories）：推荐项排前；发现不可用则列表为空（种子兜底常态有值） */
        const rawRepos = d?.doc?.repositories || []
        setDiscRepos(rawRepos.filter((r) => r.url)
          .map((r) => ({ id: r.id, kind: r.kind, name: REPO_NAME[r.id] || r.id, url: r.url!, recommended: !!r.recommended, trustedHost: r.trustedHost, searchApi: r.searchApi }))
          .sort((a, b) => Number(b.recommended) - Number(a.recommended)))
        const brRaw = rawRepos.find((r) => r.kind === 'brew')
        if (brRaw?.installScript) setDiscBrew({ install: brRaw.installScript, site: brRaw.url || '' })
      } catch { /* 发现链全挂（连种子都损坏）——base 为空走下方离线报错 */ }
      setRepoBase(base); setDiscSrc(src)
      /* 2026-11-13 base 下线：manifest 直取绝对地址；旧文档（相对 manifest + base）仍可拼装 */
      const manifestUrl: string = /^https?:\/\//i.test(manifestPath)
        ? manifestPath
        : base ? `${base}/${manifestPath}` : ''
      if (!manifestUrl) { setCatalog([]); setRtCatalog([]); setCatErr('服务不可用（发现链 live/缓存/内置快照均未取到）'); return }
      if (schema !== 1 && schema !== 3) { /* 协议 §3.1：不认识的 manifest 版本须显式报错（现行 1，兼容期 3） */
        setCatalog([]); setRtCatalog([])
        setCatErr('软件目录版本较新，请升级应用')
        return
      }
      if (!force && catCache && catCache.base === manifestUrl && Date.now() - catCache.at < 300000) {
        catRef.current = catCache.tools; setCatalog(catCache.tools)
        setRtCatalog(catCache.runtimes)
        return
      }
      const r = await window.terminal.devenvFetch(manifestUrl, 25000)
      if (r.ok && r.text) {
        try {
          const tools = parsePkgsOfCategory(r.text, 'tool')
          const runtimes = parsePkgsOfCategory(r.text, 'runtime')
          catCache = { at: Date.now(), tools, runtimes, base: manifestUrl }
          catRef.current = tools; setCatalog(tools)
          setRtCatalog(runtimes)
        } catch { setCatalog([]); setRtCatalog([]); setCatErr('软件列表解析失败') }
      } else { setCatalog([]); setRtCatalog([]); setCatErr(r.err || `HTTP ${r.status ?? ''}`) }
    })()
  }, [])

  /* 运行时已装探测（原生化：主进程纯 fs 扫描，零 shell） */
  const probeRuntimes = useCallback((): void => {
    setRtState(null)
    void window.terminal.devenvPkgState([]).then((st) => setRtState(st.runtimes)).catch(() => setRtState({}))
  }, [])

  /* 已装探测（原生化：主进程纯 fs——bins 渠道路径 + localCh 本地渠道标记，零 shell） */
  const probeTools = useCallback((): void => {
    const cat = catRef.current
    if (!cat || !cat.length) return
    const cmds = Array.from(new Set(cat.map((e) => e.vers[0].provides[0] || e.name)))
    setToolWhich(null)
    void window.terminal.devenvPkgState(cmds).then((st) => {
      setToolWhich(st.bins)
      setLocalCh(new Set(st.localCh))
    }).catch(() => { setToolWhich({}); setLocalCh(new Set()) })
  }, [])

  /* ===== 环境变量 ===== */
  const loadEnv = useCallback((file: string): void => {
    const p = (det?.home || '') + '/' + file
    void window.terminal.devenvFsRead(p).then((r) => {
      if (r.ok && r.content !== undefined) { setEnvModel(envParse(r.content)); setEnvDirty(0) }
      else setEnvModel({ lines: [], order: [], vars: {} })
    })
  }, [det])

  useEffect(() => { if (det && mod === 'env' && !envModel) loadEnv(envFile) }, [det, mod, envModel, loadEnv, envFile])

  const saveEnv = (): void => {
    if (!envModel || !det) return
    /* PATH 保存时自动去重（保持顺序、$PATH 尾部保留且仅一次）——无感兜底手动编辑引入的重复 */
    let model = envModel
    if (envModel.vars.PATH && !envModel.vars.PATH.locked) {
      const segs = envModel.vars.PATH.value.split(':')
      const keep: string[] = []
      for (const s of segs) if (s === '$PATH' ? !keep.includes('$PATH') : (s && !keep.includes(s))) keep.push(s)
      const nv = keep.join(':')
      if (nv !== envModel.vars.PATH.value) {
        model = { ...envModel, vars: { ...envModel.vars, PATH: { ...envModel.vars.PATH, value: nv, modified: true } } }
        say(`PATH 已自动去重（去除 ${segs.length - keep.length} 段）`)
      }
    }
    const newVars = model.order.filter((n) => model.vars[n].modified)
    const text = envSerialize(model, newVars)
    void window.terminal.devenvFsWrite(det.home + '/' + envFile, text, 3).then((r) => {
      if (r.ok) { setEnvDirty(0); say('✓ 已保存 ' + envFile + '（自动备份 ×3）') }
      else say('✗ 保存失败：' + (r.err || ''))
    })
  }

  /* 文件级迁移（bashrc→zshrc 等）：读源文件全部 export 变量 → 目标同名覆盖/其余追加 */
  const [migrateOpen, setMigrateOpen] = useState(false)
  const [migrate, setMigrate] = useState<{ src: string; vars: Array<{ name: string; value: string }> } | null>(null)
  const startMigrate = (src: string): void => {
    if (!det) return
    void window.terminal.devenvFsRead(det.home + '/' + src).then((r) => {
      const vars: Array<{ name: string; value: string }> = []
      const seen = new Set<string>()
      for (const ln of (r.content || '').split('\n')) {
        const m = /^\s*export\s+([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(ln)
        if (!m || seen.has(m[1])) continue
        seen.add(m[1])
        let val = m[2].trim()
        if (val.length >= 2 && ((val[0] === '"' && val.endsWith('"')) || (val[0] === "'" && val.endsWith("'")))) val = val.slice(1, -1)
        if (/[$][{](?:LD_LIBRARY_PATH|PATH)[}]/.test(val)) continue /* 自引用用户段不迁移 */
        vars.push({ name: m[1], value: val })
      }
      setMigrate({ src, vars })
    })
  }
  const doMigrate = (): void => {
    if (!det || !migrate) return
    void window.terminal.devenvFsRead(det.home + '/' + envFile).then((r) => {
      const lines = (r.content || '').split('\n')
      let covered = 0, added = 0
      for (const v of migrate.vars) {
        const re = new RegExp('^\\s*export ' + v.name + '=')
        const idx = lines.findIndex((l) => re.test(l))
        const needQuote = /[^A-Za-z0-9_/:.,=+@%-]/.test(v.value)
        const line = 'export ' + v.name + '=' + (needQuote ? '"' + v.value.replace(/(["\\])/g, '\\$1') + '"' : v.value)
        if (idx >= 0) { lines[idx] = line; covered++ }
        else { lines.push(line); added++ }
      }
      const next = lines.join('\n').replace(/\n{3,}/g, '\n\n')
      void window.terminal.devenvFsWrite(det.home + '/' + envFile, next.endsWith('\n') ? next : next + '\n', 3).then((w) => {
        say(w.ok ? `✓ 已从 ${migrate.src} 迁移 ${migrate.vars.length} 个变量（覆盖 ${covered} · 新增 ${added}）` : '✗ 迁移失败：' + (w.err || ''))
        if (w.ok) { setMigrate(null); setEnvModel(null); loadEnv(envFile) }
      })
    })
  }

  const setVar = (name: string, val: string): void => {
    if (!envModel) return
    setEnvModel({ ...envModel, vars: { ...envModel.vars, [name]: { ...envModel.vars[name], value: val, modified: true } } })
    setEnvDirty((d) => d + 1)
  }

  const delVar = (name: string): void => {
    if (!envModel) return
    setEnvModel({ ...envModel, vars: { ...envModel.vars, [name]: { ...envModel.vars[name], deleted: true } } })
    setEnvDirty((d) => d + 1)
  }

  const addVar = (): void => {
    if (!envModel || !newVarName.trim()) return
    const name = newVarName.trim().replace(/[^A-Za-z0-9_]/g, '_')
    if (envModel.vars[name]) return
    setEnvModel({
      lines: envModel.lines, order: [...envModel.order, name],
      vars: { ...envModel.vars, [name]: { name, value: '', modified: true, deleted: false, locked: false } },
    })
    setNewVarName('')
    setEnvEdit(name)
    setEnvDirty((d) => d + 1)
  }

  /* ===== 批量队列：空闲即取队首执行；失败暂停（重试/关闭后续跑） ===== */
  useEffect(() => {
    if (mod !== 'tools') return
    if (task && task.status === 'run') return
    if (task && task.status === 'fail') {
      if (queue.length > 0 && !queueFailNoted.current) {
        queueFailNoted.current = true
        say('队列已暂停（有失败项）：重试或关闭后继续')
      }
      return
    }
    queueFailNoted.current = false
    if (!queue.length) return
    const head = queue[0]
    const e = catRef.current?.find((x) => x.name === head.name)
    setQueue((q) => q.slice(1))
    if (!e) return
    const sel = verSel[e.name] && e.vers.some((v) => v.ver === verSel[e.name]) ? verSel[e.name] : e.vers[0].ver
    const v = e.vers.find((x) => x.ver === sel)!
    if (head.kind === 'switch') {
      pendingReg.current = { kind: 'put', name: e.name, entry: { name: e.name, ver: sel, provides: v.provides, installedAt: Date.now(), repoBase, size: v.size } }
      startTask(`切换 ${e.name} → ${sel}`, switchOp(e, sel), `${e.name}@${sel}`)
    } else if (head.kind === 'install') {
      pendingReg.current = {
        kind: 'install', name: e.name,
        entry: { name: e.name, ver: sel, provides: v.provides, installedAt: Date.now(), repoBase, size: v.size },
      }
      startTask(`安装 ${e.name} ${sel}`, installOp(e, v, repoBase), e.name)
    } else {
      pendingReg.current = { kind: 'uninstall', name: e.name }
      startTask(`卸载 ${e.name}`, uninstallOp(e, '', []), e.name)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, task, mod])

  const isInstalledEntry = (e: PkgEntry): boolean => {
    const pc = e.vers[0].provides[0] || e.name
    const w = toolWhich?.[pc] || ''
    return localCh.has(e.name) || w.includes('/usr/local/') || /brew/i.test(w)
  }

  const enqueue = (kind: 'install' | 'uninstall'): void => {
    const cat = catRef.current
    if (!cat) return
    const picked = cat.filter((e) => selSet[e.name])
      .filter((e) => (kind === 'install' ? !isInstalledEntry(e) : isInstalledEntry(e)))
      .map((e) => ({ name: e.name, kind }))
    if (!picked.length) return
    setQueue((q) => [...q, ...picked])
    setBatchMode(false)
    setSelSet({})
    say(`已加入队列：${picked.length} 项将依次${kind === 'install' ? '安装' : '卸载'}`)
  }

  /* 导航守卫：未保存时阻断（DevBox §3.5） */
  const navTo = (m: Mod): void => {
    if (envDirty > 0 && mod === 'env' && m !== 'env') { setPendingNav(m); return }
    setMod(m)
  }

  /* ===== 数据加载 ===== */
  /* Conan 搜索：v2 search_api（旧 index.json 已 404 下线，改 Conan v2 search 协议） */
  const CONAN_SEARCH_FALLBACK = 'https://conan.cnb.cool/OpenHarmonyPCDeveloper/Conan/-/packages/v2/conans/search?q={name}/*'

  const loadPipConf = useCallback((): void => {
    void window.terminal.devenvFsRead((det?.home || '') + '/.pip/pip.conf').then((r) => {
      const m = /index-url\s*=\s*(\S+)/.exec(r.content || '')
      setPipNow(m ? m[1] : '')
      if (m) setPipSel((prev) => Array.from(new Set([m[1], ...prev])))
      /* 无源配置 → 静默自动写入（OHPCD 必选置顶）——pip 默认走 pypi.org，鸿蒙 wheel
         只在社区源，numpy 安装失败根因之一；自动配置处理掉，用户无需手动保存 */
      if (!m && det) {
        const conf = ['[global]', 'index-url = ' + PIP_PRESETS[0].url, 'trusted-host = ' + PIP_PRESETS[0].trusted]
        void window.terminal.devenvFsWrite(det.home + '/.pip/pip.conf', conf.join('\n') + '\n', 3).then((w) => {
          if (w.ok) setPipNow(PIP_PRESETS[0].url)
        })
      }
    })
  }, [det])

  const loadNpmConf = useCallback((): void => {
    void window.terminal.devenvFsRead((det?.home || '') + '/.npmrc').then((r) => {
      const m = /registry\s*=\s*(\S+)/.exec(r.content || '')
      setNpmRegistryNow(m ? m[1] : '')
      if (m) setNpmSel(m[1])
    })
  }, [det])

  const applyPip = (): void => {
    if (!det) return
    const urls = Array.from(new Set([PIP_PRESETS[0].url, ...pipSel.filter(Boolean)])) /* OHPCD 必选置顶（DevBox §4.2） */
    const conf = ['[global]', 'index-url = ' + urls[0]]
    if (urls.length > 1) conf.push('extra-index-url = ' + urls.slice(1).join(' '))
    const trusted = Array.from(new Set(urls.flatMap((u) => {
      const r = discRepos.find((x) => x.url === u)
      if (r?.trustedHost) return [r.trustedHost]
      const p = PIP_PRESETS.find((x) => x.url === u)
      return p ? [p.trusted] : []
    })))
    if (trusted.length) conf.push('trusted-host = ' + trusted.join(' '))
    void window.terminal.devenvFsWrite(det.home + '/.pip/pip.conf', conf.join('\n') + '\n', 3).then((r) => {
      say(r.ok ? '✓ pip.conf 已保存（自动备份）' : '✗ 保存失败：' + (r.err || ''))
      if (r.ok) loadPipConf()
    })
  }

  const applyNpm = (): void => {
    if (!det) return
    void window.terminal.devenvFsRead(det.home + '/.npmrc').then((cur) => {
      const lines = (cur.content || '').split('\n').filter((l) => l && !/^registry\s*=/.test(l))
      lines.push('registry = ' + npmSel)
      void window.terminal.devenvFsWrite(det.home + '/.npmrc', lines.join('\n') + '\n', 3).then((r) => {
        say(r.ok ? '✓ .npmrc 已保存（自动备份）' : '✗ 保存失败：' + (r.err || ''))
        if (r.ok) loadNpmConf()
      })
    })
  }

  /* 过时包检测：brew outdated --json（纯 argv 直跑收集） */
  const checkOutdated = (): void => {
    setBrewOutdated(null)
    void window.terminal.devenvExecCollect('brew outdated --json 2>/dev/null', 30000).then((r) => {
      try {
        const d = JSON.parse(r.out.trim() || '[]') as Array<{ name: string; installed_versions: string[]; current_version: string }>
        setBrewOutdated(d.map((x) => ({ name: x.name, cur: (x.installed_versions || [])[0] || '', latest: x.current_version || '' })))
      } catch { setBrewOutdated([]) }
    })
  }

  /* 体检：brew doctor（逐行解析 ✓/✗ 前缀） */
  const runDoctor = (): void => {
    setBrewDoctor(null)
    void window.terminal.devenvExecCollect('brew doctor 2>&1', 60000).then((r) => {
      const lines = (r.out + r.err).split('\n').filter((l) => l.trim())
      setBrewDoctor(lines.map((l) => ({ ok: !/error|warning|problem/i.test(l), line: l.trim().slice(0, 100) })))
    })
  }


  useEffect(() => {
    if (mod === 'python' && pipNow === '') loadPipConf()
    if (mod === 'node' && npmRegistryNow === '') loadNpmConf()
    const rtPkg = RT_PKG[mod]
    if (mod === 'tools' || rtPkg !== undefined) {
      /* 工具页与运行时页都需 manifest 目录；目录就绪后各自探测 */
      if (catalog === null) { loadCatalog(); return }
      if (mod === 'tools' && toolWhich === null) probeTools() /* 装/卸成功置 null 触发重探 */
      if (rtState === null) probeRuntimes() /* 任何页签都探测（nav 绿点需要全运行时数据） */
      if (mod === 'tools' && regMap === null) void window.terminal.devenvPkgRegistry('get').then((m) => setRegMap(m)).catch(() => setRegMap({}))
    }
    const rt = RUNTIMES.find((x) => x.id === mod)
    if (rt && rtProbe[mod] === undefined) probeRt(rt)
  }, [mod, catalog, toolWhich, rtState, rtProbe, probeTools, probeRuntimes, probeRt, loadCatalog, loadNpmConf, loadPipConf, pipNow, npmRegistryNow])

  const NAV: Array<{ group: string; items: Array<{ id: Mod; label: string; Icon: typeof Variable }> }> = [
    { group: '', items: [
      { id: 'tools', label: '基础工具', Icon: Wrench },
    ] },
    { group: '语言环境', items: [
      { id: 'python', label: 'Python', Icon: Code2 },
      { id: 'java', label: 'Java', Icon: Coffee },
      ...(ENABLE_GO_RUNTIME ? [{ id: 'go' as Mod, label: 'Go', Icon: Hexagon }] : []),
      { id: 'rust', label: 'Rust', Icon: Cog },
      { id: 'node', label: 'Node.js', Icon: Server },
      { id: 'lua', label: 'Lua', Icon: Boxes },
      { id: 'perl', label: 'Perl', Icon: Variable },
      { id: 'php', label: 'PHP', Icon: Package },
    ] },
    { group: '包与工具', items: [
      { id: 'conan', label: 'Conan', Icon: Boxes },
      { id: 'brew', label: 'Harmonybrew', Icon: Package },
    ] },
    { group: '环境', items: [{ id: 'env', label: '环境变量', Icon: Variable }] },
  ]

  /* 生态区共享句柄 + 一键装推荐版（目录内最高版本，已装则提示）
     taskLabel：当前运行任务的 label——软件中心/生态列表行内按包名匹配出"安装中"行 */
  const ecoShared: EcoShared = {
    task, ecoRev, det, say,
    taskLabel: task?.status === 'run' ? task.label : null,
    startTask: (l, c, t) => startTask(l, c as string | PkgOpObj | { run: [string, ...string[]] }, t),
  }
  const installRecommended = (pkg: string): (() => void) => {
    return () => {
      const entry = rtCatalog?.find((e) => e.name === pkg)
      const st = rtState?.[pkg]
      if (!entry) { say('软件列表未就绪，请稍候重试'); return }
      const v = entry.vers.slice().sort((a, b) => verCmp(b.ver, a.ver))[0]
      if (!v) return
      if (st?.versions.includes(v.ver)) { say(`${pkg} ${v.ver} 已安装（见版本管理）`); return }
      pendingReg.current = { kind: 'install', name: pkg, entry: { name: pkg, ver: v.ver, provides: v.provides, installedAt: Date.now(), repoBase, size: v.size } }
      startTask(`安装 ${RT_LABEL[pkg] || pkg} ${v.ver}`, installOp(entry, v, repoBase), `${pkg}@${v.ver}`)
    }
  }

  const rt = RUNTIMES.find((x) => x.id === mod)

  /* 面板宽度：左缘拖拽调整（380-780），localStorage 持久化——列表化生态需要更宽版面 */
  const [panelW, setPanelW] = useState((): number => {
    const v = Number(localStorage.getItem('pt.devenv.width'))
    return v >= 380 && v <= 780 ? v : 520
  })
  const dragRef = useRef<{ x: number; w: number } | null>(null)
  const onResizeDown = (e: React.MouseEvent): void => {
    e.preventDefault()
    dragRef.current = { x: e.clientX, w: panelW }
    const onMove = (ev: MouseEvent): void => {
      if (!dragRef.current) return
      const w = Math.min(780, Math.max(380, dragRef.current.w + (dragRef.current.x - ev.clientX)))
      setPanelW(w)
    }
    const onUp = (ev: MouseEvent): void => {
      if (dragRef.current) localStorage.setItem('pt.devenv.width', String(Math.round(Math.min(780, Math.max(380, dragRef.current.w + (dragRef.current.x - ev.clientX))))))
      dragRef.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <div className="panel" style={{ width: panelW, position: 'relative' }}>
      <div className="dbx-resize" onMouseDown={onResizeDown} title="拖拽调整宽度" />
      <div className="panel-head">
        <Wrench size={13} strokeWidth={1.5} color="var(--status-info)" />
        <span className="panel-title">开发环境</span>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="刷新"
          onClick={() => { void reloadDetect(); if (mod === 'env') { setEnvModel(null); loadEnv(envFile) } if (rt) probeRt(rt); if (mod === 'tools') { loadCatalog(true); setToolWhich(null) } }}>
          <RefreshCw size={11} />
        </div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} /></div>
      </div>

      {/* 未保存导航阻断条（DevBox §3.5 守卫） */}
      {pendingNav && (
        <div className="dbx-banner" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ flex: 1 }}>环境变量有 {envDirty} 处未保存修改</span>
          <button className="dbx-btn" onClick={() => { saveEnv(); setMod(pendingNav); setPendingNav(null) }}>保存并离开</button>
          <button className="dbx-btn" onClick={() => { setEnvModel(null); setEnvDirty(0); loadEnv(envFile); setMod(pendingNav); setPendingNav(null) }}>放弃</button>
          <button className="dbx-btn" onClick={() => setPendingNav(null)}>留下</button>
        </div>
      )}

      <div className="dbx-shell">
        <div className="dbx-nav">
          {NAV.map((g, gi) => (
            <div key={gi}>
              {g.group && <div className="dbx-nav-group">{g.group}</div>}
              {g.items.map((it) => (
                <div key={it.id} className={`dbx-nav-item${mod === it.id ? ' on' : ''}`} onClick={() => navTo(it.id)}>
                  <it.Icon size={11} strokeWidth={1.6} />
                  <span className="dbx-nav-label">{it.label}</span>
                  {it.id === 'tools' && Object.keys(regMap || {}).length > 0 && <span className="dbx-nav-dot" />}
                  {/* 没有这一项时不显示圆点；「!」只为通过类型检查 */}
                  {RT_PKG[it.id] !== undefined && rtState?.[RT_PKG[it.id] || '']?.versions.length! > 0 && <span className="dbx-nav-dot" />}
                  {it.id === 'brew' && det?.brewPath && <span className="dbx-nav-dot" />}
                  {it.id === 'conan' && det?.conan && <span className="dbx-nav-dot" />}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="dbx-content">
          {/* 轻量操作反馈条（保存/复制等，4s 自动消失） */}
          {flash && <div className="dbx-flash">{flash}</div>}

          {/* --- 语言运行时（manifest 驱动：多版本安装/切换/卸载；Go 制品仓暂未提供走 brew） --- */}
          {(() => {
            const pkg = RT_PKG[mod]
            if (pkg === undefined) return null
            if (pkg === null) {
              const go = RUNTIMES.find((x) => x.id === 'go')!
              return (
                <>
                  <div className="dbx-pagehead">
                    <div>
                      <div className="dbx-page-title">{go.name}</div>
                      <div className="dbx-page-sub">{go.includes}</div>
                    </div>
                  </div>
                  <div className="dbx-empty">
                    <go.Icon size={22} strokeWidth={1.2} color="var(--text-muted)" />
                    <div className="dbx-empty-title">制品仓暂暂未提供 Go</div>
                    <div className="dbx-card-desc">可用 Harmonybrew 安装。</div>
                    <button className="dbx-btn primary" disabled={task?.status === 'run'} onClick={() => startTask(go.name + ' 安装', { run: ['brew', 'install', 'go'] })}>
                      <Play size={10} /> brew install go
                    </button>
                  </div>
                </>
              )
            }
            const entry = rtCatalog?.find((e) => e.name === pkg)
            const label = RT_LABEL[pkg] || pkg
            if (rtCatalog === null || rtState === null) return <div className="dbx-hint">加载中…</div>
            if (!entry) return <div className="dbx-hint">暂未提供 {label}</div>
            /* 探测失败、或软件目录里有而运行时目录里没有的包：没有状态记录，按未安装显示 */
            const st = rtState[pkg] || { versions: [], current: '' }
            return (
              <>
                <div className="dbx-pagehead">
                  <div>
                    <div className="dbx-page-title">{label}</div>
                    <div className="dbx-page-sub">{entry.summary}</div>
                  </div>
                  <span className="hue-grow" />
                  {st.current
                    ? <span className="dbx-badge ok">当前 {st.current}</span>
                    : st.versions.length
                      ? <span className="dbx-badge warn">已装 {st.versions.length} 版 · 未设当前</span>
                      : <span className="dbx-badge warn">未安装</span>}
                  {entry.license && <span className="dbx-license" title={entry.license}>{shortLicense(entry.license)}</span>}
                </div>
                <div className="dbx-sec-title">版本管理</div>
                {entry.vers.slice().sort((a, b) => {
                  const ca = st.current === a.ver ? 1 : 0
                  const cb = st.current === b.ver ? 1 : 0
                  return cb - ca || verCmp(b.ver, a.ver) /* 当前版本置顶，其余按版本号降序 */
                }).map((v) => {
                  const key = `${pkg}@${v.ver}`
                  const installed = st.versions.includes(v.ver)
                  const isCurrent = st.current === v.ver
                  const busyThis = (task?.status === 'run' || task?.status === 'fail') && activeTool === key
                  const anyRunning = task?.status === 'run'
                  const pr = task ? progOf(task.lines) : null
                  const pct = pctOf(pr) || 8
                  const lastErr = task ? [...task.lines].reverse().find((l) => l.startsWith('✗')) || '' : ''
                  const remaining = st.versions.filter((x) => x !== v.ver)
                  const doInstall = (): void => {
                    setConfirmRm(null)
                    pendingReg.current = { kind: 'install', name: pkg, entry: { name: pkg, ver: v.ver, provides: v.provides, installedAt: Date.now(), repoBase, size: v.size } }
                    if (task?.status === 'run') { setQueue((q) => [...q, { name: `${pkg}@${v.ver}`, kind: 'install' }]); say(`已排队：${label} ${v.ver}`); return }
                    startTask(`安装 ${label} ${v.ver}`, installOp(entry, v, repoBase), key)
                  }
                  const doSwitch = (): void => {
                    setConfirmRm(null)
                    pendingReg.current = { kind: 'put', name: pkg, entry: { name: pkg, ver: v.ver, provides: v.provides, installedAt: Date.now(), repoBase, size: v.size } }
                    if (task?.status === 'run') { setQueue((q) => [...q, { name: `${pkg}@${v.ver}`, kind: 'switch' }]); say(`已排队：切换到 ${v.ver}`); return }
                    startTask(`切换 ${label} → ${v.ver}`, switchOp(entry, v.ver), key)
                  }
                  const doUninstall = (): void => {
                    setConfirmRm(null)
                    pendingReg.current = remaining.length
                      ? { kind: 'put', name: pkg, entry: { name: pkg, ver: remaining.slice().sort((a, b) => verCmp(b, a))[0], provides: v.provides, installedAt: Date.now(), repoBase } }
                      : { kind: 'uninstall', name: pkg }
                    if (task?.status === 'run') { setQueue((q) => [...q, { name: `${pkg}@${v.ver}`, kind: 'uninstall' }]); say(`已排队：卸载 ${v.ver}`); return }
                    startTask(`卸载 ${label} ${v.ver}`, uninstallOp(entry, v.ver, remaining), key)
                  }
                  return (
                    <div key={key} className="dbx-trow">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className="dbx-card-main">
                          <div className="dbx-trow-title">
                            {isCurrent && <span className="dbx-trow-dot" title={`当前版本 ${v.ver}`} />}
                            <span style={{ flex: 'none', fontFamily: 'var(--font-mono)' }}>{v.ver}</span>
                            <span className="dbx-trow-meta" style={{ flex: 'none' }}>{fmtPkg(v.size)}</span>
                          </div>
                          {v.provides.length > 0 && (
                            <div className="dbx-trow-chips">
                              {v.provides.slice(0, 4).map((c) => <span key={c} className="dbx-badge muted">{c}</span>)}
                            </div>
                          )}
                        </div>
                        {!busyThis && (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: 'none' }}>
                            {rtState === null ? <span className="dbx-badge muted">探测中</span> : !installed ? (
                              <button className="sfx-iconbtn"  title={`安装 ${label} ${v.ver}（${fmtPkg(v.size)}）`} onClick={doInstall}>
                                <Download size={11} />
                              </button>
                            ) : (
                              <>
                                {!isCurrent && <button className="dbx-btn"  title="设为当前版本（重开终端生效）" onClick={doSwitch}>设为当前</button>}
                                {confirmRm === key ? (
                                  <>
                                    <button className="sfx-iconbtn" style={{ color: 'var(--status-danger-text, #e5484d)' }}  title="再次点击确认卸载" onClick={doUninstall}>
                                      <Trash2 size={11} />
                                    </button>
                                    <button className="sfx-iconbtn"  title="取消" onClick={() => setConfirmRm(null)}>
                                      <X size={11} />
                                    </button>
                                  </>
                                ) : (
                                  <button className="sfx-iconbtn"  title="卸载此版本" onClick={() => setConfirmRm(key)}>
                                    <Trash2 size={11} />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                      <div className={'dbx-prog' + (busyThis && task && task.status !== 'ok' ? ' open' : '') + (task?.status === 'fail' && busyThis ? ' fail' : '')}>
                        {task && task.status === 'run' ? (
                          <>
                            <div className="dbx-prog-bar"><div className="dbx-prog-fill" style={{ width: pct + '%' }} /></div>
                            <span className="dbx-prog-label">{pr ? `${pr.label}` : '启动中…'}</span>
                            <button className="dbx-btn" onClick={cancelTask}>取消</button>
                          </>
                        ) : task && task.status === 'fail' ? (
                          <>
                            <div className="dbx-prog-bar"><div className="dbx-prog-fill" style={{ width: '100%' }} /></div>
                            <span className="dbx-prog-label" title={lastErr}>失败 {lastErr.slice(1, 50)}</span>
                            <button className="dbx-btn" onClick={doInstall}>重试</button>
                            <button className="dbx-btn" onClick={() => { setTask(null); setActiveTool(null) }}>关闭</button>
                          </>
                        ) : <div className="dbx-prog-bar"><div className="dbx-prog-fill" style={{ width: '0%' }} /></div>}
                      </div>
                    </div>
                  )
                })}
              </>
            )
          })()}

          {/* --- Python（版本管理见上方运行时管理器；此处为 pip 源配置） --- */}
          {mod === 'python' && (
            <>
              {!det?.python ? (
                <EcoGate label="Python" sub="安装后可配置 pip 源、查找并安装三方库"
                  action="安装推荐版本" onAction={installRecommended('python')} />
              ) : (
                <>
              <div className="dbx-sec-title">pip 源（~/.pip/pip.conf）</div>
              {pipNow && <div className="dbx-hint">当前 index-url：{pipNow}</div>}
              {(discRepos.filter((r) => r.kind === 'pip').length
                ? discRepos.filter((r) => r.kind === 'pip').map((r) => ({ name: r.name, url: r.url, rec: r.recommended }))
                : PIP_PRESETS.map((p) => ({ name: p.name, url: p.url, rec: !!p.must }))
              ).map((p) => (
                <label key={p.url} className="dbx-row" style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={pipSel.includes(p.url)}
                    onChange={(e) => setPipSel((s) => e.target.checked ? [...s, p.url] : s.filter((u) => u !== p.url))} />
                  <span className="dbx-row-cmd" style={{ flex: 1 }}>{p.name}{p.rec ? '（推荐）' : ''}</span>
                </label>
              ))}
              <div className="dbx-pullrow">
                <input value={pipSel.length > 1 ? pipSel[pipSel.length - 1] : ''} placeholder="自定义源 URL（追加）" spellCheck={false}
                  onChange={(e) => setPipSel((s) => { const rest = s.slice(0, -1); return e.target.value ? [...rest, e.target.value] : rest })} />
                <button className="dbx-btn primary" onClick={applyPip}><Save size={10} /> 保存 pip.conf</button>
              </div>

                </>
              )}

              {det?.python && (
                <div className="dbx-eco-gate" style={{ marginTop: 10 }}>
                  <Package size={20} strokeWidth={1.2} color="var(--status-info)" style={{ flexShrink: 0 }} />
                  <div className="dbx-eco-gate-txt">
                    <div className="dbx-eco-gate-title">安装三方库</div>
                    <div className="dbx-eco-gate-sub">鸿蒙适配 6.7k · 无需适配 42k · 适配中 243{rtState?.python?.current ? ` · 当前 ${rtState.python.current}` : ''}</div>
                  </div>
                  <button className="dbx-btn primary" onClick={() => setCenter('python')}><Play size={10} /> 打开软件中心</button>
                </div>
              )}
            </>
          )}

          {/* --- Node.js（版本管理见上方运行时管理器；此处为 npm 源与全局包） --- */}
          {mod === 'node' && (
            <>
              {rtState !== null && !(rtState.node?.versions?.length) && (
                <EcoGate label="Node.js" sub="安装后可配置 npm 源、查找并安装三方包"
                  action="安装推荐版本" onAction={installRecommended('node')} />
              )}

              {(rtState === null || (rtState.node?.versions?.length ?? 0) > 0) && (
                <>
              <div className="dbx-sec-title">npm 镜像源（~/.npmrc）</div>
              {npmRegistryNow && <div className="dbx-hint">当前：{npmRegistryNow}</div>}
              {(discRepos.filter((r) => r.kind === 'npm').length
                ? discRepos.filter((r) => r.kind === 'npm').map((r) => ({ name: r.name + (r.recommended ? '（推荐）' : ''), url: r.url }))
                : NPM_PRESETS
              ).map((p) => (
                <label key={p.url} className="dbx-row" style={{ cursor: 'pointer' }}>
                  <input type="radio" checked={npmSel === p.url} onChange={() => setNpmSel(p.url)} />
                  <span className="dbx-row-cmd" style={{ flex: 1 }}>{p.name}</span>
                  {npmRegistryNow === p.url && <span className="dbx-row-desc" style={{ color: 'var(--status-success)' }}>生效中</span>}
                </label>
              ))}
              <div className="dbx-pullrow">
                <input value={npmSel} onChange={(e) => setNpmSel(e.target.value)} placeholder="registry URL" spellCheck={false} />
                <button className="dbx-btn primary" onClick={applyNpm}><Save size={10} /> 保存 .npmrc</button>
              </div>

                </>
              )}

              {rtState !== null && (rtState.node?.versions?.length ?? 0) > 0 && (
                <div className="dbx-eco-gate" style={{ marginTop: 10 }}>
                  <Package size={20} strokeWidth={1.2} color="var(--status-info)" style={{ flexShrink: 0 }} />
                  <div className="dbx-eco-gate-txt">
                    <div className="dbx-eco-gate-title">安装三方包</div>
                    <div className="dbx-eco-gate-sub">鸿蒙适配 2900+ · 官方免适配 4.5 万+ · 热门排行{rtState?.node?.current ? ` · 当前 ${rtState.node.current}` : ''}</div>
                  </div>
                  <button className="dbx-btn primary" onClick={() => setCenter('node')}><Play size={10} /> 打开软件中心</button>
                </div>
              )}
            </>
          )}

          {/* --- Conan（仓库全量列表 + 安装引导） --- */}
          {mod === 'conan' && (
            <>
              <div className="dbx-pagehead">
                <div>
                  <div className="dbx-page-title">Conan</div>
                  <div className="dbx-page-sub">C/C++ 包管理</div>
                </div>
                <span className={`dbx-badge ${det?.conan ? 'ok' : 'warn'}`}>{det?.conan ? '已安装' : '未安装'}</span>
              </div>

              {det?.conan && (
                <div className="dbx-eco-gate">
                  <Package size={20} strokeWidth={1.2} color="var(--status-info)" style={{ flexShrink: 0 }} />
                  <div className="dbx-eco-gate-txt">
                    <div className="dbx-eco-gate-title">安装 C/C++ 软件包</div>
                    <div className="dbx-eco-gate-sub">9000+ 配方 · 搜索安装</div>
                  </div>
                  <button className="dbx-btn primary" onClick={() => setCenter('conan')}><Play size={10} /> 打开软件中心</button>
                </div>
              )}
              {!det?.conan && (
                /* 未装引导：此前入口包在 det?.conan 里——未装时页面全空（正需要安装入口时反而没有） */
                <div className="dbx-eco-gate">
                  <Package size={20} strokeWidth={1.2} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                  <div className="dbx-eco-gate-txt">
                    <div className="dbx-eco-gate-title">未安装 Conan</div>
                    <div className="dbx-eco-gate-sub">{det?.python ? 'Python 已就绪，一键安装 Conan' : '需要先安装 Python 运行时'}</div>
                  </div>
                  {!det?.python && <button className="dbx-btn" onClick={() => setMod('python')}><ArrowRight size={10} /> 前往 Python</button>}
                  {det?.python && (
                    <button className="dbx-btn primary" disabled={task?.status === 'run'}
                      onClick={() => startTask('安装 Conan', { run: ['python3', '-m', 'pip', 'install', 'conan'] }, 'auto')}>
                      <Play size={10} /> 一键安装
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* --- 通用工具（manifest 目录驱动） --- */}
          {mod === 'tools' && (
            <>
              <div className="dbx-pagehead">
                <div>
                  <div className="dbx-page-title">基础工具</div>
                  <div className="dbx-page-sub">共 {catalog ? `${catalog.length} 个工具` : '加载中…'}</div>
                </div>
                <button className="dbx-btn" onClick={() => { setBatchMode((b) => !b); setSelSet({}) }}>
                  {batchMode ? '退出批量' : '批量'}
                </button>
                <button className="dbx-btn" title={`刷新软件列表（数据来源：${{ live: '在线', cache: '缓存（可能过期）', seed: '内置快照（可能过期）', offline: '离线' }[discSrc]}）`}
                  onClick={() => { loadCatalog(true); setToolWhich(null) }}>
                  <RefreshCw size={10} /> 刷新
                </button>
              </div>

              <div className="dbx-pullrow" style={{ marginBottom: 6 }}>
                <Search size={10} color="var(--text-muted)" />
                <input value={catSearch} onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="搜索工具名 / 描述 / 命令…" spellCheck={false} />
              </div>

              {/* 批量操作栏（固定布局·两行：r1 信息+选择操作 / r2 主动作右对齐；270px 窄列单行放不下） */}
              {batchMode && (() => {
                const cat = catRef.current || []
                const pickedNames = cat.filter((e) => selSet[e.name])
                const instSel = pickedNames.filter((e) => isInstalledEntry(e)).length
                const availSel = pickedNames.length - instSel
                const running = task?.status === 'run'
                return (
                  <div className="dbx-batch-bar">
                    <div className="dbx-batch-row">
                      <span className="dbx-row-desc">已选 {pickedNames.length} · 可装 {availSel} · 可卸 {instSel}</span>
                      <span className="hue-grow" />
                      <button className="dbx-btn" disabled={running}
                        onClick={() => setSelSet(Object.fromEntries(cat.map((e) => [e.name, true])))}>全选</button>
                      <button className="dbx-btn" disabled={running || pickedNames.length === 0}
                        onClick={() => setSelSet({})}>清空</button>
                    </div>
                    <div className="dbx-batch-row">
                      <span className="hue-grow" />
                      <button className="dbx-btn" disabled={running || instSel === 0}
                        onClick={() => enqueue('uninstall')}>卸载所选</button>
                      <button className="dbx-btn primary" disabled={running || availSel === 0}
                        onClick={() => enqueue('install')}>安装所选</button>
                    </div>
                  </div>
                )
              })()}
              {catalog === null && <div className="dbx-hint">加载中…</div>}
              {catalog !== null && catalog.length === 0 && (!regMap || Object.keys(regMap).length === 0) && (
                <div className="dbx-hint err">软件列表加载失败，点右上「刷新」重试</div>
              )}

              {catalog !== null && (() => {
                /* 分组：已安装在前（绿点+轻底色区分），可安装在后；
                   账本合并：manifest 已下架/离网时由本地 pkg-registry 合成条目（卸载有据） */
                const q = catSearch.trim().toLowerCase()
                const reg = regMap || {}
                const regOnly = Object.values(reg)
                  .filter((r) => !catalog.some((e) => e.name === r.name) && !rtCatalog?.some((e) => e.name === r.name))
                  .map((r) => ({
                    name: r.name, summary: '（本地安装记录）', license: '',
                    vers: [{ ver: r.ver, kernel: '', path: '', sha256: '', size: r.size || 0, provides: r.provides, requires: [] }],
                  }))
                const base = catalog.length ? [...catalog, ...regOnly] : regOnly
                const offline = catalog.length === 0 && regOnly.length > 0
                const filtered = base.filter((e) => !q
                  || e.name.toLowerCase().includes(q) || e.summary.toLowerCase().includes(q)
                  || e.vers.some((v) => v.provides.some((c) => c.toLowerCase().includes(q))))
                const isInst = (e: PkgEntry): boolean => {
                  if (reg[e.name]) return true
                  const probeCmd = e.vers[0].provides[0] || e.name
                  const whichPath = toolWhich?.[probeCmd] || ''
                  return localCh.has(e.name) || whichPath.includes('/usr/local/') || /brew/i.test(whichPath)
                }
                const inst = filtered.filter(isInst)
                const avail = filtered.filter((e) => !isInst(e))
                const renderTool = (e: PkgEntry, instFlag: boolean) => {
                  const sel = verSel[e.name] && e.vers.some((v) => v.ver === verSel[e.name]) ? verSel[e.name] : e.vers[0].ver
                  const v = e.vers.find((x) => x.ver === sel)!
                  const probeCmd = v.provides[0] || e.name
                  const whichPath = toolWhich?.[probeCmd] || ''
                  /* 已装判定只认 ophpcd/brew 渠道安装；系统同名命令（/usr/bin 等）不算已装 */
                  const ophpcdCh = localCh.has(e.name) || whichPath.includes('/usr/local/')
                  const brewCh = !ophpcdCh && /brew/i.test(whichPath)
                  const installed = ophpcdCh || brewCh
                  const sysOnly = !installed && !!whichPath
                  const busyThis = (task?.status === 'run' || task?.status === 'fail') && activeTool === e.name
                  const anyRunning = task?.status === 'run'
                  const p = task ? progOf(task.lines) : null
                  const pct = pctOf(p) || 8
                  const lastErr = task ? [...task.lines].reverse().find((l) => l.startsWith('✗')) || '' : ''
                  const doInstall = (): void => {
                    setConfirmRm(null)
                    pendingReg.current = {
                      kind: 'install', name: e.name,
                      entry: { name: e.name, ver: sel, provides: v.provides, installedAt: Date.now(), repoBase, size: v.size },
                    }
                    startTask(`安装 ${e.name} ${sel}`, installOp(e, v, repoBase), e.name)
                  }
                  return (
                    <div key={e.name} className={'dbx-trow' + (instFlag ? ' installed' : '')}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className="dbx-card-main">
                          {/* 第一行：勾选（批量模式）+ 名称 + 版本 + 大小 */}
                          <div className="dbx-trow-title">
                            {batchMode && (
                              <input type="checkbox" style={{ flex: 'none', margin: 0 }} checked={!!selSet[e.name]} title="选择"
                                onChange={(ev) => setSelSet((s) => ({ ...s, [e.name]: ev.target.checked }))} />
                            )}
                            {instFlag && <span className="dbx-trow-dot" title={reg[e.name] ? `已安装 ${reg[e.name].ver}` : '已安装'} />}
                            {instFlag && reg[e.name] && sel !== reg[e.name].ver && (
                              <span className="dbx-badge warn" style={{ flex: 'none' }} title={`已装 ${reg[e.name].ver}，最新 ${sel}（重新安装即升级）`}>可更新</span>
                            )}
                            <span style={{ flex: 'none', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.name}</span>
                            {e.vers.length > 1 ? (
                              <select value={sel} style={{ maxWidth: 78, fontSize: 8.5 }}
                                onChange={(ev) => setVerSel((s) => ({ ...s, [e.name]: ev.target.value }))}>
                                {e.vers.map((x) => <option key={x.ver} value={x.ver}>{x.ver}</option>)}
                              </select>
                            ) : (
                              <span className="dbx-trow-meta" style={{ flex: 'none' }}>{sel}</span>
                            )}
                            <span className="dbx-trow-meta" style={{ flex: 'none' }}>{fmtPkg(v.size)}</span>
                          </div>
                          {/* 第二行：提供命令（小号 chips）+ 协议徽章 */}
                          <div className="dbx-trow-chips">
                            {v.provides.slice(0, 6).map((c) => <span key={c} className="dbx-badge muted">{c}</span>)}
                            {e.license && <span className="dbx-license" title={e.license}>{shortLicense(e.license)}</span>}
                          </div>
                        </div>
                        {/* 操作：图标按钮（hover 提示）；进行中隐藏（第三行承载） */}
                        {!busyThis && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end', flex: 'none' }}>
                            {toolWhich === null ? (
                              <span className="dbx-badge muted">检测中</span>
                            ) : installed ? (
                              confirmRm === e.name ? (
                                <div style={{ display: 'flex', gap: 3, flex: 'none' }}>
                                  <button className="sfx-iconbtn" style={{ color: 'var(--status-danger-text, #e5484d)' }}
                                     title="再次点击确认卸载"
                                    onClick={() => {
                                      setConfirmRm(null)
                                      pendingReg.current = { kind: 'uninstall', name: e.name }
                                      startTask(`卸载 ${e.name}`, uninstallOp(e, '', []), e.name)
                                    }}>
                                    <Trash2 size={11} />
                                  </button>
                                  <button className="sfx-iconbtn"  title="取消"
                                    onClick={() => setConfirmRm(null)}>
                                    <X size={11} />
                                  </button>
                                </div>
                              ) : (
                                <button className="sfx-iconbtn"  title="卸载"
                                  onClick={() => setConfirmRm(e.name)}>
                                  <Trash2 size={11} />
                                </button>
                              )
                            ) : (
                              <button className="sfx-iconbtn"  title={`安装 ${e.name} ${sel}（${fmtPkg(v.size)}）`}
                                onClick={doInstall}>
                                <Download size={11} />
                              </button>
                            )}
                            {sysOnly && <span className="dbx-row-desc" style={{ fontSize: 8.5 }} title={whichPath}>{brewCh ? 'brew 已装' : '系统已带'} {probeCmd}</span>}
                          </div>
                        )}
                      </div>
                      {/* 第三行：内嵌进度（常驻挂载 + 出入场动效；装卸时展开；卸载确认条在此——
                          操作列两小钮曾在 26px 图标位挤成一团） */}
                      <div className={'dbx-prog' + (busyThis && task && task.status !== 'ok' ? ' open' : '') + (task?.status === 'fail' && busyThis ? ' fail' : '') + (confirmRm === e.name ? ' open' : '')}>
                        {confirmRm === e.name ? (
                          <>
                            <span className="dbx-prog-label" style={{ color: 'var(--status-danger-text)' }}>卸载 {e.name}（含命令链接与 PATH）？</span>
                            <span className="hue-grow" />
                            <button className="dbx-btn" onClick={() => setConfirmRm(null)}>取消</button>
                            <button className="dbx-btn" style={{ color: 'var(--status-danger-text)' }}
                              onClick={() => {
                                setConfirmRm(null)
                                pendingReg.current = { kind: 'uninstall', name: e.name }
                                startTask(`卸载 ${e.name}`, uninstallOp(e, '', []), e.name)
                              }}>确认卸载</button>
                          </>
                        ) : task && task.status === 'run' ? (
                          <>
                            <div className="dbx-prog-bar"><div className="dbx-prog-fill" style={{ width: pct + '%' }} /></div>
                            <span className="dbx-prog-label">{p ? `${p.label}` : '启动中…'}</span>
                            <button className="dbx-btn" onClick={cancelTask}>取消</button>
                          </>
                        ) : task && task.status === 'fail' ? (
                          <>
                            <div className="dbx-prog-bar"><div className="dbx-prog-fill" style={{ width: '100%' }} /></div>
                            <span className="dbx-prog-label" title={lastErr}>失败 {lastErr.slice(1, 50)}</span>
                            <button className="dbx-btn" onClick={doInstall}>重试</button>
                            <button className="dbx-btn" onClick={() => { setTask(null); setActiveTool(null) }}>关闭</button>
                          </>
                        ) : <div className="dbx-prog-bar"><div className="dbx-prog-fill" style={{ width: '0%' }} /></div>}
                      </div>
                    </div>
                  )
                }
                return (
                  <>
                    {offline && <div className="dbx-hint">网络不可用——显示已安装的软件，可正常卸载</div>}
                    {inst.length > 0 && (
                      <>
                        <div className="dbx-sec-title">已安装 · {inst.length}</div>
                        {inst.map((e) => renderTool(e, true))}
                      </>
                    )}
                    {avail.length > 0 && (
                      <>
                        <div className="dbx-sec-title">可安装 · {avail.length}</div>
                        {avail.map((e) => renderTool(e, false))}
                      </>
                    )}
                  </>
                )
              })()}

            </>
          )}

          {/* --- Homebrew --- */}
          {mod === 'brew' && (
            <>
              <div className="dbx-pagehead">
                <div>
                  <div className="dbx-page-title">Harmonybrew</div>
                  <div className="dbx-page-sub">软件包管理器（Harmonybrew 社区源）</div>
                </div>
                <span className={`dbx-badge ${det?.brewPath ? 'ok' : 'warn'}`}>{det?.brewPath ? (det.brewVersion || '已安装') : '未安装'}</span>
              </div>

              {!det?.brewPath ? (
                <>
                  {!det?.zsh && <div className="dbx-hint err">系统缺少 zsh 组件，暂无法安装</div>}
                  {!det?.git && (
                    <div className="dbx-hint" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>需要先安装 git：</span>
                      {(() => {
                        const g = catalog?.find((e) => e.name === 'git')   /* 软件目录还没加载时找不到 git：按钮保持不可用 */
                        const v = g?.vers[0]
                        return (
                          <button className="dbx-btn" disabled={task?.status === 'run' || !v}
                            onClick={() => g && v && startTask('git 前置安装', installOp(g, v, repoBase), 'git')}>
                            <Play size={10} /> 安装 git {v ? v.ver : ''}
                          </button>
                        )
                      })()}
                      <span>安装完成后即可安装 Harmonybrew</span>
                    </div>
                  )}
                  <div className="dbx-empty">
                    <Package size={22} strokeWidth={1.2} color="var(--text-muted)" />
                    <div className="dbx-empty-title">未安装 Harmonybrew</div>
                    <button className="dbx-btn primary" disabled={task?.status === 'run' || !det?.git || !discBrew?.install}
                      title={!det?.git ? '需先安装 git 前置' : !discBrew?.install ? '安装脚本地址未就绪（发现服务不可用）' : undefined}
                      onClick={() => discBrew?.install && startTask('Harmonybrew 安装', `sh -c '/usr/bin/curl -fsSL ${discBrew.install} -o /tmp/hb-install.sh && /usr/bin/zsh /tmp/hb-install.sh'`)}>
                      <Play size={10} /> 一键安装（流式）
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="dbx-eco-gate">
                    <Package size={20} strokeWidth={1.2} color="var(--status-info)" style={{ flexShrink: 0 }} />
                    <div className="dbx-eco-gate-txt">
                      <div className="dbx-eco-gate-title">安装软件包</div>
                      <div className="dbx-eco-gate-sub">常用精选 + Homebrew 全库搜索 · 已装管理</div>
                    </div>
                    <button className="dbx-btn primary" onClick={() => setCenter('brew')}><Play size={10} /> 打开软件中心</button>
                  </div>

                  {/* 过时包检测 + 批量升级（BrewUI Upgrades 模块参照） */}
                  <div className="dbx-sec-title">升级</div>
                  <div className="dbx-pullrow" style={{ marginBottom: 4 }}>
                    <button className="dbx-btn" disabled={task?.status === 'run'} onClick={checkOutdated}>
                      <RefreshCw size={10} /> 检查更新
                    </button>
                    {brewOutdated !== null && brewOutdated.length > 0 && (
                      <button className="dbx-btn primary" disabled={task?.status === 'run'}
                        onClick={() => startTask('批量升级', { run: ['brew', 'upgrade'] }, 'auto')}>
                        <Download size={10} /> 全部升级（{brewOutdated.length}）
                      </button>
                    )}
                  </div>
                  {brewOutdated === null && <div className="dbx-hint">点击「检查更新」查看过时包</div>}
                  {brewOutdated !== null && brewOutdated.length === 0 && <div className="dbx-hint">✓ 所有包均为最新</div>}
                  {brewOutdated?.map((o) => (
                    <div key={o.name} className="dbx-row">
                      <Package size={10} color="var(--text-muted)" />
                      <span className="dbx-row-cmd" style={{ flex: 1 }}>{o.name}</span>
                      <span className="dbx-row-desc">{o.cur} → {o.latest}</span>
                      <button className="sfx-iconbtn" disabled={task?.status === 'run'} title={`升级 ${o.name}`}
                        onClick={() => startTask(`升级 ${o.name}`, { run: ['brew', 'upgrade', o.name] }, 'auto')}>
                        <Download size={10} />
                      </button>
                    </div>
                  ))}

                  {/* 体检：过滤 boilerplate 行，只保留有信息量的诊断 */}
                  <div className="dbx-sec-title">体检</div>
                  <div className="dbx-pullrow" style={{ marginBottom: 4 }}>
                    <button className="dbx-btn" disabled={task?.status === 'run'} onClick={runDoctor}>
                      <ShieldCheck size={10} /> 运行体检
                    </button>
                  </div>
                  {brewDoctor === null && <div className="dbx-hint">检查 Homebrew 环境健康状态</div>}
                  {brewDoctor !== null && brewDoctor.filter((d) => !/please note|don.t worry|file an issue|working fine|debugging if/i.test(d.line)).length === 0
                    && <div className="dbx-hint">✓ 环境健康，无警告</div>}
                  {brewDoctor?.filter((d) => !/please note|don.t worry|file an issue|working fine|debugging if/i.test(d.line)).map((d, i) => (
                    <div key={i} className="dbx-check-row">
                      <span className={d.ok ? 'dbx-check-ok' : 'dbx-check-bad'}>{d.ok ? '✓' : '✗'}</span>
                      <span className="dbx-check-name" style={{ flex: 1, fontSize: 9 }}>{d.line}</span>
                    </div>
                  ))}

                  <div className="dbx-sec-title">维护</div>
                  {[['brew update', '更新索引'], ['brew cleanup', '清缓存']].map(([c, d]) => (
                    <div key={c} className="dbx-row">
                      <Package size={10} color="var(--text-muted)" />
                      <span className="dbx-row-cmd" style={{ flex: 1 }}>{d}</span>
                      {/* 上面的命令都至少以一个词开头 */}
                      <button className="sfx-iconbtn" disabled={task?.status === 'run'} title={c}
                        onClick={() => startTask(d, { run: c.split(' ') as [string, ...string[]] }, 'auto')}><Play size={10} /></button>
                    </div>
                  ))}
                </>
              )}
            </>
          )}

          {/* --- 环境变量 --- */}
          {mod === 'env' && (
            <>
              <div className="dbx-pagehead">
                <div>
                  <div className="dbx-page-title">环境变量</div>
                  <div className="dbx-page-sub">{det?.home || 'HOME'} · 全部可编辑</div>
                </div>
              </div>

              <div className="dbx-seg">
                {['.zshrc', '.bashrc', '.profile'].map((f) => (
                  <div key={f} className={`dbx-seg-it${envFile === f ? ' on' : ''}`}
                    onClick={() => { if (envDirty > 0) { setPendingNav(mod); return } setEnvFile(f); setEnvModel(null); setEnvSearch(''); loadEnv(f) }}>{f}</div>
                ))}
                <span className="hue-grow" />
                <button className="dbx-btn" title="把其他启动文件的变量整体迁移到当前文件"
                  onClick={() => { setMigrate(null); setMigrateOpen(true) }}><Copy size={10} /> 从其他文件迁移…</button>
              </div>

              {!det?.homeReadable && <div className="dbx-hint err">无法直读 {det?.home}（沙箱限制）</div>}

              <div className="dbx-pullrow">
                <Search size={10} color="var(--text-muted)" />
                <input value={envSearch} onChange={(e) => setEnvSearch(e.target.value)} placeholder="筛选变量…" spellCheck={false} />
              </div>

              <div className="dbx-env-list">
                {envModel?.order
                  .filter((n) => !envModel.vars[n].deleted)
                  .filter((n) => !envSearch.trim() || n.toLowerCase().includes(envSearch.trim().toLowerCase()))
                  .map((n) => {
                    const v = envModel.vars[n]
                    const multi = v.value.includes(':') ? v.value.split(':').filter(Boolean).length : 0
                    const preview = v.value.split(':').filter(Boolean)[0] || ''
                    /* PATH 段归属标注（brew / 运行时 / 通用工具 / 具体工具名） */
                    const owners = n === 'PATH'
                      ? Array.from(new Set(v.value.split(':').filter(Boolean).map((seg) => {
                          if (seg.includes('.harmonybrew')) return 'Brew'
                          if (/\/python/i.test(seg)) return 'Python'
                          if (/BiShengJDK/i.test(seg)) return 'Java'
                          if (/\/node\//.test(seg)) return 'Node'
                          const lm = /\/(lua|perl|php|rust)\//i.exec(seg)
                          if (lm) return lm[1].toUpperCase()
                          if (/usr\/local\/bin/.test(seg)) return '通用'
                          const m = /usr\/local\/([\w.-]+)\/current/.exec(seg)
                          return m ? m[1] : ''
                        }).filter(Boolean)))
                      : []
                    const dupCount = n === 'PATH' ? v.value.split(':').filter(Boolean).length - new Set(v.value.split(':').filter(Boolean)).size : 0
                    return (
                      <div key={n} className="dbx-env-row"
                        onClick={() => setEnvEdit(n)}>
                        {v.locked ? <Lock size={9} color="var(--text-muted)" /> : v.modified ? <span className="dbx-dot-mod" title="已修改" /> : null}
                        <span className="dbx-env-name" title={n + (v.locked ? '（自动管理，只读）' : '点击编辑')}>{n}</span>
                        {owners.length > 0 && (
                          <span style={{ display: 'inline-flex', gap: 3, flexShrink: 0 }}>
                            {owners.slice(0, 5).map((o) => (
                              <span key={o} className="dbx-eco-badge pure" style={{ fontSize: 8, padding: '1px 5px' }}>{o}</span>
                            ))}
                            {dupCount > 0 && <span className="dbx-eco-badge warn" style={{ fontSize: 8, padding: '1px 5px' }} title={`${dupCount} 个重复段`}>×{dupCount}</span>}
                          </span>
                        )}
                        <span className="dbx-env-val" title={v.value}>
                          {multi > 1 ? `${preview} …（${multi} 项）` : v.value || '（空）'}
                        </span>
                        {!v.locked && <button className="sfx-iconbtn" title="删除" onClick={(ev) => { ev.stopPropagation(); delVar(n) }}><Trash2 size={9} /></button>}
                        <span className="dbx-env-caret">›</span>
                      </div>
                    )
                  })}
                {envModel && envModel.order.filter((n) => !envModel.vars[n].deleted).length === 0 && (
                  <div className="dbx-hint">此文件暂无 export 变量</div>
                )}
              </div>

              {/* 迁移源选择（第一步：选源文件 → 第二步预览变量列表） */}
              {migrateOpen && !migrate && (
                <div className="overlay" style={{ zIndex: 830 }} onClick={() => setMigrateOpen(false)}>
                  <div className="dialog" style={{ minWidth: 300 }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ fontSize: 12, color: 'var(--text-primary)', marginBottom: 10 }}>选择要迁移到 {envFile} 的源文件：</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {['.zshrc', '.bashrc', '.profile'].filter((f) => f !== envFile).map((f) => (
                        <button key={f} className="dbx-btn primary" onClick={() => { setMigrateOpen(false); startMigrate(f) }}><Copy size={10} /> {f}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 文件级迁移弹窗（源变量预览 → 一键迁移到当前文件） */}
              {migrate && (
                <div className="overlay" style={{ zIndex: 830 }} onClick={() => setMigrate(null)}>
                  <div className="dialog" style={{ minWidth: 380, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 10 }}>
                      从 {migrate.src} 迁移到 {envFile}
                    </div>
                    {migrate.vars.length === 0 && <div className="dbx-hint">{migrate.src} 中没有可迁移的变量</div>}
                    <div style={{ maxHeight: '40vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
                      {migrate.vars.map((v) => (
                        <div key={v.name} className="dbx-env-seg" title={v.value}>
                          <span className="dbx-lib-name" style={{ fontFamily: 'var(--font-mono)', fontSize: 10, minWidth: 0, flexShrink: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name}</span>
                          <span className="dbx-row-desc" style={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.value}</span>
                        </div>
                      ))}
                    </div>
                    <div className="dbx-row-desc" style={{ marginBottom: 8 }}>目标已有同名变量时覆盖其值，其余追加到文件末尾</div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button className="dlg-btn" onClick={() => setMigrate(null)}>取消</button>
                      <button className="dlg-btn primary" disabled={migrate.vars.length === 0} onClick={doMigrate}>
                        <Copy size={12} /> 迁移 {migrate.vars.length} 个变量
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {envEdit && envModel?.vars[envEdit] && (
                <EnvEditDialog
                  name={envEdit}
                  file={envFile}
                  managed={!!envModel.vars[envEdit].locked}
                  initial={envModel.vars[envEdit].value}
                  onClose={() => setEnvEdit(null)}
                  onApply={(newName, value) => {
                    const old = envEdit
                    setEnvEdit(null)
                    if (!envModel) return
                    const nn = newName.trim().replace(/[^A-Za-z0-9_]/g, '_')
                    if (!nn) return
                    /* 重命名 + 改值合并为一次模型更新（单次 dirty 计数） */
                    const rename = nn !== old && !envModel.vars[nn]
                    const order = rename ? envModel.order.map((x) => (x === old ? nn : x)) : envModel.order
                    const vars = { ...envModel.vars }
                    vars[rename ? nn : old] = { ...vars[old], name: rename ? nn : old, value, modified: true }
                    if (rename) delete vars[old]
                    setEnvModel({ ...envModel, order, vars })
                    setEnvDirty((d) => d + 1)
                  }}
                />
              )}

              <div className="dbx-pullrow">
                <Plus size={10} color="var(--text-muted)" />
                <input value={newVarName} onChange={(e) => setNewVarName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addVar() }}
                  placeholder="新变量名（如 JAVA_HOME）" spellCheck={false} />
                <button className="dbx-btn" disabled={!newVarName.trim()} onClick={addVar}>添加</button>
              </div>

              <div className="dbx-footer">
                {/* PATH 去重已并入保存动作（保存时自动去重+提示）——自动配置链（rewriteEnvBlock）
                   本就收编散行去重，手动按钮只对手工编辑兜底，改为无感自动更符合"自动处理掉" */}
                <span className="dbx-footer-note">保存自动备份 ×3 · 自动管理块只读 · PATH 保存时自动去重</span>
                <span className="hue-grow" />
                <button className="dbx-btn" disabled={envDirty === 0} onClick={() => { setEnvModel(null); loadEnv(envFile) }}>
                  <RotateCcw size={10} /> 放弃
                </button>
                <button className="dbx-btn primary" disabled={envDirty === 0} onClick={saveEnv}>
                  <Save size={10} /> 保存{envDirty > 0 ? `（${envDirty} 处）` : ''}
                </button>
              </div>
            </>
          )}

          {/* ===== 长任务卡片（作用域吸底：仅任务来源页显示；工具页有卡片内嵌进度时让位隐藏） ===== */}
          {task && !activeTool && (!task.origin || task.origin === mod) && (() => {
            const pr = task.status === 'run' ? progOf(task.lines) : null
            const pct = pctOf(pr)
            /* 失败摘要：最后一条 ✗ 行（去前缀截断），无则回退提示 */
            const errLines = task.lines.filter((l) => l.startsWith('✗'))
            const errSummary = errLines.length ? errLines[errLines.length - 1].replace(/^✗\s*/, '').slice(0, 90) : ''
            const lastErrFull = errLines.length ? errLines[errLines.length - 1].slice(0, 200) : ''
            return (
              <div className="dbx-task dbx-task-sticky">
                <div className="dbx-task-head">
                  {task.status === 'run' && <span className="dbx-badge warn"><Activity size={9} className="animate-spin" style={{ marginRight: 2, verticalAlign: -1 }} />执行中</span>}
                  {task.status === 'ok' && <span className="dbx-badge ok">成功</span>}
                  {task.status === 'fail' && <span className="dbx-badge" style={{ background: 'var(--status-danger-soft)', color: 'var(--status-danger-text)' }}>失败</span>}
                  <span className="dbx-task-label">{task.label}</span>
                  {task.status === 'run'
                    ? <button className="dbx-btn" onClick={cancelTask}><Square size={9} /> 取消</button>
                    : <button className="dbx-btn" onClick={() => { setTask(null); setActiveTool(null) }}>关闭</button>}
                </div>
                {pr && (
                  <div className="dbx-prog open" style={{ marginTop: 2 }}>
                    <div className="dbx-prog-bar"><div className="dbx-prog-fill" style={{ width: `${pct}%` }} /></div>
                    <span className="dbx-prog-label">{pr.label}</span>
                  </div>
                )}
                {/* 全任务 GUI 渲染：凡有命令（auto/pkgOp/纯 shell 串）一律进度条+spinner——
                    进度来源不同：安装=下载字节百分比（0-70%），卸载/切换=阶段步进，
                    brew 等 shell 任务=git/curl 自带百分比行（progOf k=1 分支兼容） */}
                {task.cmd && task.status !== 'ok' ? (
                  /* GUI 任务（auto）：运行中仅进度/spinner、失败仅摘要+重试——全程零命令行 */
                  task.status === 'run' ? (
                    !pr && <div className="dbx-hint" style={{ marginTop: 2 }}>
                      <Activity size={9} className="animate-spin" style={{ verticalAlign: -1, marginRight: 4 }} />
                      正在执行…
                    </div>
                  ) : (
                    <div className="dbx-eco-result" style={{ background: 'var(--status-danger-soft)' }}>
                      <span className="dbx-eco-badge warn">✗</span>
                      <span className="dbx-lib-name" style={{ fontSize: 10 }} title={lastErrFull}>
                        {errSummary || '执行失败'}
                      </span>
                      {/* 这个分支里 status 是 'fail'；判断方式与运行中的分支一致 */}
                      {task.cmd && <button className="dbx-btn" disabled={(task?.status as string) === 'run'}
                        onClick={() => startTask(task.label, task.cmd!, 'auto')}><RotateCcw size={10} /> 重试</button>}
                      <button className="dbx-btn" onClick={() => { setTask(null); setActiveTool(null) }}>关闭</button>
                    </div>
                  )
                ) : (
                  <div className="dbx-task-log">
                    {task.lines.slice(-3).map((ln, i) => (
                      <div key={i} className={'hue-log-line' + (ln.startsWith('✗') ? ' bad' : '')}>{(ln || ' ').slice(0, 120)}</div>
                    ))}
                    {task.lines.length === 0 && <div className="hue-log-line">…</div>}
                  </div>
                )}
              </div>
            )
          })()}

          {/* 跨页失败提示：任务失败于其他页时，本页仅显示小胶囊（点击跳回源页处理） */}
          {task && task.status === 'fail' && task.origin && task.origin !== mod && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
              <button className="dbx-btn" onClick={() => setMod(task.origin!)}
                style={{ fontSize: 9.5 }}>
                ✗ 「{task.label}」失败待处理（{NAV.find((g) => g.items.some((it) => it.id === task.origin))?.items.find((it) => it.id === task.origin)?.label || task.origin}）· 查看
              </button>
            </div>
          )}
        </div>
      </div>
      {center && (
        <SoftwareCenter eco={center} shared={ecoShared} onClose={() => setCenter(null)}
          conanSearchApi={discRepos.find((r) => r.kind === 'conan')?.searchApi} />
      )}
    </div>
  )
}
