/* 设置中心 — 全屏 overlay，左导航 12 区 + 右内容（对应设计 SET-01..12）
   已落地区: 外观(主题/强调色) 终端(字号/行距/铃声/回滚) — localStorage 持久化
   其余区: 结构占位 + 关键状态展示（后续接 preload 深设置） */

import { useCallback, useEffect, useState } from 'react'
import appIcon from './assets/app_icon.png'
import { X, Check, Monitor, Palette, TerminalSquare, Keyboard, Server, Bot, Globe, Container, Cpu, KeyRound, Puzzle, Info } from 'lucide-react'
import RunnerSettings from './RunnerSettings'

export interface PtSettings {
  theme: 'dark' | 'light'
  accent: string
  fontSize: number
  lineHeight: number
  bell: boolean
  scrollback: number
  defaultShell?: string
  cursorBlink: boolean
  defaultPort: number
  defaultKeepalive: number
  closeConfirm: boolean
  termFont: string
  uiZoom?: number
  /* 用户自定义 Shell 路径列表（两段式选择第二段；与系统自带 zsh/sh 并存） */
  customShells?: string[]
}

/* 配色方案 v3：整套方案制（明暗内嵌），业界经典；sw = 预览色点 [bg, raised, primary, accent] */
export const SCHEMES: Array<{ id: string; name: string; sub: string; dark: boolean; sw: string[] }> = [
  { id: 'graphite', name: '石墨灰', sub: '默认 · 中性深灰', dark: true, sw: ['#18181B', '#202024', '#A1A1AA', '#4ADE80'] },
  { id: 'midnight', name: '午夜蓝', sub: '蓝黑 + 品牌蓝', dark: true, sw: ['#0F172A', '#1B2336', '#2563EB', '#60A5FA'] },
  { id: 'onedark', name: 'One Dark', sub: 'Atom/VS Code 暖灰', dark: true, sw: ['#282C34', '#2E333D', '#61AFEF', '#98C379'] },
  { id: 'dracula', name: 'Dracula', sub: '经典紫夜', dark: true, sw: ['#282A36', '#343746', '#BD93F9', '#50FA7B'] },
  { id: 'nord', name: 'Nord', sub: '北欧极简', dark: true, sw: ['#2E3440', '#353C4A', '#88C0D0', '#A3BE8C'] },
  { id: 'solarized', name: 'Solarized Dark', sub: '终端远古典', dark: true, sw: ['#002B36', '#073642', '#268BD2', '#859900'] },
  { id: 'light', name: '经典浅色', sub: '白底 + 品牌蓝', dark: false, sw: ['#FAFAFA', '#FFFFFF', '#2563EB', '#16A34A'] },
]
export function schemeOf(id: string | undefined): { id: string; name: string; dark: boolean } {
  return SCHEMES.find((x) => x.id === id) || SCHEMES[0]
}

export const DEFAULT_SETTINGS: PtSettings = {
  theme: 'dark', accent: 'graphite', fontSize: 13, lineHeight: 1.0,
  bell: true, scrollback: 2000, cursorBlink: true,
  defaultPort: 22, defaultKeepalive: 30, closeConfirm: true,
  termFont: 'JetBrains Mono',
  uiZoom: 100,
  customShells: [],
}

export function loadSettings(): PtSettings {
  try {
    const raw = localStorage.getItem('pt.settings')
    if (raw) {
      const stored = JSON.parse(raw) as Partial<PtSettings>
      /* v3 方案制迁移：旧 强调色/深浅 组合 → 就近方案 */
      const LEGACY: Record<string, string> = { blue: 'midnight', violet: 'dracula', green: 'nord', orange: 'solarized', cyan: 'graphite' }
      let accent = stored.accent
      if (!accent || !SCHEMES.some((x) => x.id === accent)) accent = LEGACY[accent || ''] || (stored.theme === 'light' ? 'light' : 'graphite')
      return { ...DEFAULT_SETTINGS, ...stored, accent }
    }
  } catch { /* ignore */ }
  return { ...DEFAULT_SETTINGS }
}

const ZONES: Array<{ id: string; name: string; Icon: typeof Monitor }> = [
  { id: 'general', name: '通用', Icon: Monitor },
  { id: 'appearance', name: '外观', Icon: Palette },
  { id: 'terminal', name: '终端', Icon: TerminalSquare },
  { id: 'keys', name: '快捷键', Icon: Keyboard },
  { id: 'ssh', name: 'SSH 默认', Icon: Server },
  { id: 'agent', name: 'Agent', Icon: Bot },
  { id: 'network', name: '网络', Icon: Globe },
  { id: 'hue', name: 'HUE 容器', Icon: Container },
  { id: 'worker', name: 'OHPCD Runner', Icon: Cpu },
  { id: 'vault', name: '凭证与密钥', Icon: KeyRound },
  { id: 'plugin', name: '插件', Icon: Puzzle },
  { id: 'about', name: '关于', Icon: Info },
]

function Row({ label, hint, children, top }: { label: string; hint?: string; children: React.ReactNode; top?: boolean }): JSX.Element {
  return (
    <div className="set-row" style={top ? { alignItems: 'flex-start' } : undefined}>
      <div className="set-label">
        <div>{label}</div>
        {hint && <div className="set-hint">{hint}</div>}
      </div>
      <div className="set-ctrl">{children}</div>
    </div>
  )
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }): JSX.Element {
  return (
    <div className={`set-toggle${on ? ' on' : ''}`} onClick={() => onChange(!on)}>
      <div className="set-toggle-knob" />
    </div>
  )
}

function Seg<T extends string | number>({ value, options, onChange }: {
  value: T; options: Array<{ v: T; label: string }>; onChange: (v: T) => void
}): JSX.Element {
  return (
    <div className="set-seg">
      {options.map((o) => (
        <div key={String(o.v)} className={`set-seg-item${value === o.v ? ' on' : ''}`} onClick={() => onChange(o.v)}>{o.label}</div>
      ))}
    </div>
  )
}

const KEYMAP: Array<[string, string]> = [
  ['Ctrl+Shift+T', '新建终端标签'], ['Ctrl+L', '聚焦快速连接'], ['Ctrl+,', '打开设置'],
  ['Ctrl+N', '新建连接'], ['Ctrl+Shift+B', '多路输入（键入同步全部窗格）'], ['Ctrl+Shift+F', '终端内搜索'], ['Ctrl+Alt+2', '左右拆分会话'], ['Ctrl+Shift+D', '上下拆分会话'],
  ['Ctrl+W', '关闭当前页签'],
]

/* 内置 SSH 服务（sshd）：随应用启动开关 + 绑定范围 + 端口 —— 外部可 ssh 入并使用本机 shell */
function SshServiceRow(): JSX.Element {
  const [st, setSt] = useState<Record<string, unknown> | null>(null)
  const reload = useCallback(async (): Promise<void> => {
    try { setSt(await window.terminal.remoteStatus()) } catch { setSt(null) }
  }, [])
  useEffect(() => { void reload() }, [reload])
  const cfg = (st?.config ?? {}) as Record<string, unknown>
  const running = Boolean(st?.running)
  const patchCfg = (p: Record<string, unknown>): void => {
    void window.terminal.remoteConfigSet({ enabled: cfg.enabled === undefined ? undefined : Boolean(cfg.enabled), ...p }).then(() => void reload())
  }
  return (
    <>
      <Row label="SSH 服务" hint={running ? '内置 sshd 运行中（外部可 ssh 连入使用 shell）' : '内置 sshd 未运行'}>
        <Toggle on={Boolean(cfg.enabled)} onChange={(v) => patchCfg({ enabled: v })} />
      </Row>
      <Row label="SSH 随应用启动" hint="应用启动时自动开启 SSH 服务（公钥认证，无密码通道）">
        <Toggle on={Boolean(cfg.enabled)} onChange={(v) => patchCfg({ enabled: v })} />
      </Row>
      <Row label="SSH 监听范围" hint="local=仅本机 · lan=局域网 · all=全部">
        <Seg value={String(cfg.bind || 'local')} options={[{ v: 'local', label: '本机' }, { v: 'lan', label: '局域网' }, { v: 'all', label: '全部' }]} onChange={(v) => patchCfg({ bind: v })} />
      </Row>
      <Row label="SSH 端口" hint={`当前 ${String(cfg.port || 2222)}${running ? ' · 监听中' : ''}`}>
        <input className="set-input-num" type="number" defaultValue={String(cfg.port || 2222)} min={1} max={65535}
          onBlur={(e) => { const n = Number(e.target.value); if (n > 0 && n < 65536 && n !== cfg.port) patchCfg({ port: n }) }} />
      </Row>
    </>
  )
}

/* 「关于」里的版本号：取运行时的值（与「复制诊断」、更新检查是同一个来源），不在这里写死一个数 */
function AppVersionLine(): JSX.Element {
  const [ver, setVer] = useState('')
  useEffect(() => {
    void window.terminal.appVersion().then((r) => setVer(r.version)).catch(() => { /* 取不到时这一行只显示后面的文字 */ })
  }, [])
  return <div className="set-about-ver">{ver ? `v${ver} · ` : ''}React Shell v4</div>
}

/* 系统自带 Shell（两段式第一段；第二段为用户自定义列表） */
/* 检查更新（update:check 后端真实存在，此前是假开关） */
function UpdateCheckRow(): JSX.Element {
  const [st, setSt] = useState<{ busy?: boolean; text?: string }>({})
  const run = (): void => {
    setSt({ busy: true })
    void window.terminal.updateCheck().then((r) => {
      if (!r.ok) { setSt({ text: r.error || '检查失败' }); return }
      const v = r.data?.version
      setSt({ text: v ? (v === r.currentVersion ? `已是最新 ${v}` : `发现新版本 ${v}（当前 ${r.currentVersion}）`) : `当前 ${r.currentVersion}` })
    }).catch((e: Error) => setSt({ text: e.message }))
  }
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <button className="dlg-btn" style={{ height: 26, padding: '0 10px' }} disabled={st.busy} onClick={run}>
        {st.busy ? '检查中…' : '立即检查'}
      </button>
      {st.text && <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>{st.text}</span>}
    </div>
  )
}

/* 默认 Shell 选择（列表化表单）：系统自带单选 + 自定义路径列表（增删选） */
const SYS_SHELLS = [
  { v: 'zsh', label: 'zsh（推荐）' },
  { v: 'sh', label: 'sh' },
]

function ShellPicker({ s, patch }: { s: PtSettings; patch: (p: Partial<PtSettings>) => void }): JSX.Element {
  const [draft, setDraft] = useState('')
  const cur = s.defaultShell || 'zsh'
  const custom = Array.from(new Set([
    ...(s.customShells || []),
    ...(!SYS_SHELLS.some((p) => p.v === cur) && cur ? [cur] : []),
  ]))
  const isSys = SYS_SHELLS.some((p) => p.v === cur)
  const add = (): void => {
    const v = draft.trim()
    if (!v) return
    patch({ customShells: Array.from(new Set([...(s.customShells || []), v])), defaultShell: v })
    setDraft('')
  }
  const del = (v: string): void => {
    const p: Partial<PtSettings> = { customShells: (s.customShells || []).filter((x) => x !== v) }
    if (cur === v) p.defaultShell = 'zsh'
    patch(p)
  }
  const radio = (act: boolean): JSX.Element => (
    <span style={{
      width: 10, height: 10, borderRadius: 999, flexShrink: 0, marginRight: 6,
      border: `1.5px solid ${act ? 'var(--status-info)' : 'var(--border-default)'}`,
      background: act ? 'var(--status-info)' : 'transparent',
      display: 'inline-block',
    }} />
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <span style={{ width: 52, fontSize: 10, color: 'var(--text-tertiary)', flexShrink: 0, lineHeight: '26px', alignSelf: 'flex-start' }}>系统自带</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          {SYS_SHELLS.map((p) => (
            <div key={p.v} style={{
              display: 'flex', alignItems: 'center', height: 26, padding: '0 10px', borderRadius: 6, cursor: 'pointer',
              background: isSys && cur === p.v ? 'var(--bg-muted)' : 'transparent',
              fontFamily: 'var(--font-mono)', fontSize: 10.5,
              color: isSys && cur === p.v ? 'var(--text-primary)' : 'var(--text-secondary)',
            }} onClick={() => patch({ defaultShell: p.v })}>
              {radio(isSys && cur === p.v)}{p.v}{p.v === 'zsh' && <span style={{ color: 'var(--text-muted)', marginLeft: 6, fontFamily: 'var(--font-ui)' }}>推荐</span>}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <span style={{ width: 52, fontSize: 10, color: 'var(--text-tertiary)', flexShrink: 0, lineHeight: '26px', alignSelf: 'flex-start' }}>自定义</span>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {custom.length === 0 && <div className="set-hint" style={{ margin: 0 }}>暂无自定义 Shell</div>}
          {custom.map((v) => (
            <div key={v} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                className={`set-seg-item${!isSys && cur === v ? ' on' : ''}`}
                style={{ flex: 1, fontFamily: 'var(--font-mono)', justifyContent: 'flex-start' }}
                onClick={() => patch({ defaultShell: v })}
              >{radio(!isSys && cur === v)}{v}</span>
              <button className="dlg-btn" style={{ height: 26, padding: '0 8px' }} onClick={() => del(v)}>删除</button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="set-shell-input" placeholder="输入 Shell 路径（如 /usr/bin/xxx）" value={draft} spellCheck={false}
              onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
            <button className="dlg-btn" style={{ height: 28 }} disabled={!draft.trim()} onClick={add}>添加</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Settings({ settings, onSave, onClose, onOpenRunner }: {
  settings: PtSettings; onSave: (s: PtSettings) => void; onClose: () => void
  /* 「OHPCD Runner」分区里的两个入口：打开 Runner 页签（带 settings 时直接切到工作台的「设置」视图） */
  onOpenRunner?: (opts?: { settings?: boolean }) => void
}): JSX.Element {
  const [zone, setZone] = useState('appearance')
  const [s, setS] = useState<PtSettings>(settings)
  useEffect(() => { setS(settings) }, [settings])
  /* 外部跳分区（帮助菜单→快捷键/关于） */
  useEffect(() => {
    const h = (e: Event): void => { setZone((e as CustomEvent<string>).detail) }
    window.addEventListener('pt-goto-zone', h)
    return () => window.removeEventListener('pt-goto-zone', h)
  }, [])
  const patch = (p: Partial<PtSettings>): void => {
    const next = { ...s, ...p }
    setS(next)
    onSave(next)
  }

  return (
    <div className="overlay" style={{ zIndex: 900 }}>
      <div className="settings-win">
        <div className="settings-nav">
          <div className="settings-nav-title">设置</div>
          {ZONES.map((z) => (
            <div key={z.id} className={`settings-nav-item${zone === z.id ? ' on' : ''}`} onClick={() => setZone(z.id)}>
              <z.Icon size={13} strokeWidth={1.5} />
              <span>{z.name}</span>
            </div>
          ))}
        </div>
        <div className="settings-main">
          <div className="settings-main-head">
            <span>{ZONES.find((z) => z.id === zone)?.name}</span>
            <span className="hue-grow" />
            <div className="dlg-x" title="关闭 (Esc)" onClick={onClose}><X size={13} strokeWidth={1.5} /></div>
          </div>
          <div className="settings-body">
            {zone === 'general' && (
              <>
                <SshServiceRow />
                <Row label="关闭标签前确认" hint="存在活动 SSH 会话时提示">
                  <Toggle on={s.closeConfirm} onChange={(v) => patch({ closeConfirm: v })} />
                </Row>
                <Row label="检查更新" hint="向发布渠道查询新版本">
                  <UpdateCheckRow />
                </Row>
              </>
            )}
            {zone === 'appearance' && (
              <>
                <Row label="界面缩放" hint="UI 控件整体缩放（与终端字号互不影响）">
                  <Seg value={s.uiZoom ?? 100} options={[85, 100, 115, 125, 150].map((z) => ({ v: z, label: z + '%' }))} onChange={(v) => patch({ uiZoom: Number(v) })} />
                </Row>
                <div className="set-schemes">
                  {SCHEMES.map((x) => (
                    <div key={x.id} data-id={x.id} className={`set-scheme${s.accent === x.id ? ' on' : ''}`} onClick={() => patch({ accent: x.id, theme: x.dark ? 'dark' : 'light' })}>
                      <span className="set-scheme-dots">{x.sw.map((c) => <i key={c} style={{ background: c }} />)}</span>
                      <span>
                        <div className="set-scheme-name">{x.name}</div>
                        <div className="set-scheme-sub">{x.sub}</div>
                      </span>
                    </div>
                  ))}
                </div>
                <Row label="界面字体" hint="全局 UI 文字">
                  <Seg value={'sans' as string} options={[{ v: 'sans', label: 'HarmonyOS Sans' }]} onChange={() => undefined} />
                </Row>
                <Row label="终端字体" hint="Shell 等宽字体（JetBrains Mono 内置）">
                  <Seg value={s.termFont} options={[
                    { v: 'JetBrains Mono', label: 'JetBrains Mono' },
                    { v: 'Cascadia Mono', label: 'Cascadia Mono' },
                    { v: 'Consolas', label: 'Consolas' },
                  ]} onChange={(v) => patch({ termFont: v })} />
                </Row>
              </>
            )}
            {zone === 'terminal' && (
              <>
                <Row label={`字号 ${s.fontSize}px`} hint="终端与代码字体大小">
                  <input type="range" min={10} max={20} value={s.fontSize} onChange={(e) => patch({ fontSize: Number(e.target.value) })} />
                </Row>
                <Row label={`行距 ${s.lineHeight.toFixed(2)}`}>
                  <input type="range" min={1} max={2} step={0.05} value={s.lineHeight} onChange={(e) => patch({ lineHeight: Number(e.target.value) })} />
                </Row>
                <Row label="响铃" hint="BEL 字符触发提示音"><Toggle on={s.bell} onChange={(v) => patch({ bell: v })} /></Row>
                <Row label="光标闪烁"><Toggle on={s.cursorBlink} onChange={(v) => patch({ cursorBlink: v })} /></Row>
                <Row label="回滚行数" hint="终端缓冲区大小">
                  <Seg value={s.scrollback} options={[{ v: 1000, label: '1K' }, { v: 2000, label: '2K' }, { v: 5000, label: '5K' }, { v: 10000, label: '10K' }]} onChange={(v) => patch({ scrollback: v })} />
                </Row>
                <Row label="默认 Shell" hint="新终端标签使用的解释器，随时可切换" top>
                  <ShellPicker s={s} patch={patch} />
                </Row>
              </>
            )}
            {zone === 'keys' && (
              <div className="set-keymap">
                {KEYMAP.map(([k, d]) => (
                  <div key={k} className="set-key-row">
                    <span>{d}</span>
                    <span className="keycap">{k}</span>
                  </div>
                ))}
              </div>
            )}
            {zone === 'ssh' && (
              <>
                <Row label="默认端口" hint="快速连接未带端口时使用">
                  <Seg value={s.defaultPort} options={[{ v: 22, label: '22' }, { v: 2222, label: '2222' }, { v: 36000, label: '36000' }]} onChange={(v) => patch({ defaultPort: v })} />
                </Row>
                <Row label="Keepalive 秒" hint="空闲保活间隔（新连接生效，0=关）">
                  <Seg value={s.defaultKeepalive} options={[{ v: 0, label: '关' }, { v: 15, label: '15' }, { v: 30, label: '30' }, { v: 60, label: '60' }]} onChange={(v) => patch({ defaultKeepalive: v })} />
                </Row>
                <Row label="主机密钥策略" hint="首次遇到未知指纹时询问"><span className="set-value">询问</span></Row>
              </>
            )}
            {zone === 'agent' && (
              <>
                <Row label="默认 Agent" hint="新会话使用的 ACP Agent"><span className="set-value">内置 Echo</span></Row>
              </>
            )}
            {zone === 'network' && (
              <>
                <Row label="扫描并发" hint="端口扫描同时探测数"><span className="set-value">100</span></Row>
                <Row label="Ping 计数"><span className="set-value">4</span></Row>
                <Row label="超时"><span className="set-value">1200ms</span></Row>
              </>
            )}
            {zone === 'hue' && (
              <>
                <Row label="镜像存储" hint="HUE 镜像与应用沙箱"><span className="set-value">应用沙箱</span></Row>
                <Row label="传输服务" hint="容器文件导入 HTTP 通道"><span className="set-value">手动开启</span></Row>
                <Row label="资源采样" hint="环境 CPU/内存采样间隔"><span className="set-value">1s</span></Row>
              </>
            )}
            {zone === 'worker' && <RunnerSettings onOpenRunner={onOpenRunner} />}
            {zone === 'vault' && (
              <div className="sfx-hint" style={{ padding: '12px 0' }}>
                凭证保管库加密存储 SSH 密码 / 私钥 / Token。管理与轮换入口将在凭证页开放，此区展示只读状态。
              </div>
            )}
            {zone === 'plugin' && (
              <div className="sfx-hint" style={{ padding: '12px 0' }}>
                插件的启用/禁用与命令面板入口在右侧「插件」面板中操作，此处提供全局开关。
              </div>
            )}
            {zone === 'about' && (
              <div className="set-about">
                <img className="set-about-mark" src={appIcon} alt="PolarisTerm" />
                <div className="set-about-name">PolarisTerm</div>
                <AppVersionLine />
                <div className="set-about-row">PolarisTerm — AI 时代的全协议终端</div>
                <div className="set-about-row dim">HarmonyOS PC · ArkWeb + Electron 侧载架构</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
