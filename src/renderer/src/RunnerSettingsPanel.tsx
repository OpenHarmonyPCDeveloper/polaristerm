/* Runner 设置视图：与「输出」「事件」「日志」并排的第四个视图（RunnerWorkspace 里选中的视图是 'set'）。
   任务来源两种，同一时间只运行一个 Runner：控制面（登记为控制面的工位，领控制面派的任务）、GitHub 仓库
   （作为 GitHub Actions 的自托管 runner 直接接入一个仓库，不经控制面）。两种来源的字段在同一个表单里切换。
   表单里的改动只记在表单里，按面板底部的「保存」才生效（保存会按新的设置重启 Runner，所以不自动保存）；
   切换视图不丢，关掉 Runner 页签才丢（关闭之前 App 先问一句，靠 onDirty 交上去的标记）。
   登记令牌与注册票据在两个小对话框里输入：只在输入框里待到按下按钮，提交即清空，不回显、不保存。
   校验在离开输入框（改过而且仍不合要求）或按「保存」时做，输入的时候只清掉错误；不合要求的输入框写 aria-invalid，
   原因写在它下面的说明里和保存栏里（状态区），保存没有成功时把焦点移到保存栏。
   表单的各行（RunnerFormRows）、校验（violationsOf）与令牌输入框单独导出：本机没有浏览器的测试库，
   dev/runner-settings.test.mjs 把它们渲染成静态标记，核对两种来源各显示哪些内容、登记令牌的输入框不回显。 */

import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { AlertTriangle, KeyRound, Plus, Settings2, X } from 'lucide-react'
import {
  saveRunnerConfig, runnerFormFromConfig, switchRunnerSource, httpHint, suggestedCapabilities, isUnconfigured,
  ghTokenDraft, EMPTY_GH_TOKEN_DRAFT, savedNoticeText, dirtyNoticeText,
  type RunnerStatusView, type RunnerForm, type RunnerSourceView,
} from './runnerUi'
import { RunnerModal } from './RunnerModal'
import { useRunnerConfirm } from './RunnerConfirm'
import { LocationFields, locationIntro } from './RunnerLocations'

export const DEFAULT_CAPS = ['harmonyos', 'shell']

/* 表单 → 交给主进程的改动。GitHub 来源的三项只在选了 GitHub 来源时提交；选控制面时不提交，原来的 GitHub 设置原样留着 */
export function patchOf(f: RunnerForm): Parameters<typeof window.terminal.runnerConfigSet>[0] {
  return {
    source: f.source,
    ...(f.source === 'github' ? { github: { repo: f.repo.trim(), name: f.gname.trim(), labels: f.labels } } : {}),
    url: f.url.trim().replace(/\/+$/, ''),
    hostname: f.hostname.trim(),
    taskTypes: f.types.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean),
    maxConcurrent: Number(f.conc) || 1,
    capabilities: f.caps,
    allowInsecureHttp: f.allowInsecure,
  }
}

/* 有要求的几项：必须填的（GitHub 来源没有登记时要有仓库地址；控制面来源要有控制面地址与工位名），取值有范围的（并发 1 到 16） */
export type FieldKey = 'repo' | 'url' | 'hostname' | 'conc'
const RULES: Array<{ key: FieldKey; need: (f: RunnerForm, ghRegistered: boolean) => boolean; reason: string }> = [
  /* GitHub 来源登记之后，仓库地址是这份登记的内容（输入框锁住），不再要求必填 */
  { key: 'repo', need: (f, ghRegistered) => f.source === 'github' && !ghRegistered, reason: '请填写仓库地址' },
  { key: 'url', need: (f) => f.source === 'control', reason: '请填写控制面地址' },
  { key: 'hostname', need: (f) => f.source === 'control', reason: '请填写工位名' },
  { key: 'conc', need: (f) => f.source === 'control', reason: '并发数须为 1–16' },
]
export type FieldErrors = Partial<Record<FieldKey, string>>

/** 表单里不合要求的地方：哪一项、原因是什么。只查当前选中的来源要用的项 */
export function violationsOf(f: RunnerForm, ghRegistered: boolean): FieldErrors {
  const out: FieldErrors = {}
  for (const r of RULES) {
    if (!r.need(f, ghRegistered)) continue
    const v = f[r.key].trim()
    const bad = r.key === 'conc' ? !/^[0-9]+$/.test(v) || Number(v) < 1 || Number(v) > 16 : !v
    if (bad) out[r.key] = r.reason
  }
  return out
}

type Tone = '' | 'warn' | 'bad'

/* 一行：左边是名称，右边是控件，说明文字在控件下面；note 是说明下面另起一行的补充说明。
   htmlFor 是输入框的 id：说明文字的 id 跟在它后面，输入框用 aria-describedby 指向它；
   invalid 时说明文字写的就是不合要求的原因，用醒目的颜色（不只靠颜色：文字本身换了） */
function Field({ label, htmlFor, hint, note, tone, invalid, children }: {
  label: string; htmlFor?: string; hint?: React.ReactNode; note?: React.ReactNode; tone?: Tone; invalid?: boolean; children: React.ReactNode
}): JSX.Element {
  return (
    <div className="sv-field">
      {htmlFor ? <label className="sv-lbl" htmlFor={htmlFor}>{label}</label> : <span className="sv-lbl">{label}</span>}
      <div className="sv-ctl">
        {children}
        {hint ? <span id={htmlFor ? `${htmlFor}-hint` : undefined} className={`sv-hint${invalid ? ' bad' : tone ? ` ${tone}` : ''}`}>{hint}</span> : null}
        {note ? <span className="sv-hint">{note}</span> : null}
      </div>
    </div>
  )
}

/* 开关与它的说明文字在同一行，各靠一边 */
function SwitchRow({ text, on, onChange }: { text: string; on: boolean; onChange: (v: boolean) => void }): JSX.Element {
  const id = useId()
  return (
    <div className="sv-switch">
      <span id={id}>{text}</span>
      <button type="button" className="switch" role="switch" aria-checked={on} aria-labelledby={id} onClick={() => onChange(!on)} />
    </div>
  )
}

export type RunnerTicketState = 'wait' | 'rejected' | 'registered' | 'none'

/** 表单的各行：任务来源；选 GitHub 时是仓库地址、Runner 名字、标签与登记，选控制面时是控制面地址、明文连接、工位名、工位能力、
    任务类型、并发与注册票据；最后是「运行」的开关。纯展示（由传入的表单值决定显示哪些行） */
export function RunnerFormRows(p: {
  form: RunnerForm; setForm: (f: RunnerForm) => void
  enabled: boolean; setEnabled: (v: boolean) => void
  suggestions: string[]; suggestTip: string
  /** suggestedName 是 Runner 名字输入框的占位文字；nameSuggestion 是主进程给的建议名字（没有时为空），切到 GitHub 来源而名字还空着时把它填成名字 */
  gh: { registered: boolean; suggestedName: string; nameSuggestion?: string }
  ticket: RunnerTicketState
  forgetArmed: boolean; onForget: () => void; onRegister: () => void; onTicket: () => void; onClearTicket: () => void
  busy: boolean
  /** 现在标出来的不合要求的项；改过这一项之后由调用方清掉 */
  errors: FieldErrors
  /** 改了一项；离开一项（改过而且仍不合要求时把这一项标出来） */
  onEdit: (k: FieldKey) => void; onBlur: (k: FieldKey) => void
}): JSX.Element {
  const { form, setForm } = p
  const uid = useId()
  const gh = form.source === 'github'
  /* 已经登记之后，仓库地址、Runner 名字与标签就是这份登记的内容：要换，先移除登记 */
  const locked = gh && p.gh.registered
  /* 任务来源是一组单选：方向键在两个选项之间移动并选中 */
  const pickSource = (src: RunnerSourceView): void => {
    setForm(switchRunnerSource(form, src, p.gh.nameSuggestion))
    document.getElementById(`${uid}-${src}`)?.focus()
  }
  const radioKey = (e: React.KeyboardEvent, src: RunnerSourceView): void => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
    if (keys.includes(e.key)) { e.preventDefault(); pickSource(e.key === 'Home' ? 'control' : e.key === 'End' ? 'github' : src === 'control' ? 'github' : 'control') }
  }
  /* 有要求的输入框共用的几项：标出不合要求、说明文字挂在它下面（described 为假时这一项下面没有说明文字）、改过与离开时告诉调用方 */
  const req = (k: FieldKey, id: string, described = true): React.InputHTMLAttributes<HTMLInputElement> => ({
    id, required: true, 'aria-invalid': p.errors[k] ? true : undefined, 'aria-describedby': described ? `${id}-hint` : undefined,
    onBlur: () => p.onBlur(k),
  })
  const caps = [...new Set([...DEFAULT_CAPS, ...form.caps, ...p.suggestions])]
  const urlHint = httpHint(form.url, form.allowInsecure)
  /* 控制面地址下面的说明：不合要求的原因，或者地址的提示（明文连接等）；两样都没有时这一项下面没有说明文字 */
  const urlHintNode = p.errors.url
    || (urlHint.text ? <span className={urlHint.blocked ? 'bad' : 'warn'}>{urlHint.text}</span> : null)
  const ticketHint = p.ticket === 'wait'
    ? '控制面签发的一次性票据，录入后自动登记；登记成功后由 Runner 删除。内容不回显、不保存'
    : '仅在更换控制面或登记失效时需要重新录入。'
  return (
    <>
      <section className="sv-sec">
        <h2 className="sv-h">任务来源</h2>
        <p className="sv-desc">同一时间仅使用一种来源，保存后生效。</p>
        <Field label="来源">
          <div className="seg2" role="radiogroup" aria-label="任务来源">
            <button type="button" id={`${uid}-control`} role="radio" aria-checked={!gh} tabIndex={!gh ? 0 : -1} onClick={() => pickSource('control')} onKeyDown={(e) => radioKey(e, 'control')}>控制面</button>
            <button type="button" id={`${uid}-github`} role="radio" aria-checked={gh} tabIndex={gh ? 0 : -1} onClick={() => pickSource('github')} onKeyDown={(e) => radioKey(e, 'github')}>GitHub 仓库</button>
          </div>
        </Field>
      </section>

      {gh ? (
        <section className="sv-sec">
          <h2 className="sv-h">GitHub 仓库</h2>
          <p className="sv-desc">此工位作为该仓库的自托管 Runner 领取作业，工作流通过 <span className="mono">runs-on</span> 选用。</p>
          <Field label="仓库" htmlFor={`${uid}-repo`} invalid={Boolean(p.errors.repo)}
            hint={p.errors.repo || (locked ? '已登记后，仓库、Runner 名称与标签不可修改；如需更改，请先移除登记。' : '')}>
            <input className="dr-inp" {...req('repo', `${uid}-repo`)} type="text" inputMode="url" value={form.repo} spellCheck={false}
              autoComplete="off" autoCapitalize="none" autoCorrect="off" disabled={locked}
              placeholder="https://github.com/<所有者>/<仓库>" onChange={(e) => { p.onEdit('repo'); setForm({ ...form, repo: e.target.value }) }} />
          </Field>
          <Field label="Runner 名称" htmlFor={`${uid}-name`} hint={locked ? undefined : '在同一仓库内唯一'}>
            <input className="dr-inp short" id={`${uid}-name`} value={form.gname} spellCheck={false} disabled={locked}
              autoComplete="off" autoCapitalize="none" autoCorrect="off" aria-describedby={`${uid}-name-hint`}
              placeholder={p.gh.suggestedName} onChange={(e) => setForm({ ...form, gname: e.target.value })} />
          </Field>
          <Field label="标签" htmlFor={`${uid}-labels`}
            hint="逗号分隔，留空则使用 ohpcd；系统标签与架构标签由 Runner 自动添加">
            <input className="dr-inp" id={`${uid}-labels`} value={form.labels} spellCheck={false} disabled={locked}
              autoComplete="off" autoCapitalize="none" autoCorrect="off" aria-describedby={`${uid}-labels-hint`}
              placeholder="ohpcd" onChange={(e) => setForm({ ...form, labels: e.target.value })} />
          </Field>
          <Field label="登记" hint={p.gh.registered
            ? p.forgetArmed ? '再次点击确认：将删除本机登记，并取消正在执行的作业' : '移除后，还需在 GitHub 仓库的 Settings → Actions → Runners 中删除该 Runner'
            : undefined}>
            {p.gh.registered ? (
              <div className="statusline">
                <span className="glyph ok" aria-hidden="true">✓</span><span className="ok">已登记</span>
                <span className="grow" />
                <button type="button" className="btn sm danger" disabled={p.busy} onClick={p.onForget}>
                  <X /> {p.forgetArmed ? '确认移除' : '移除登记'}
                </button>
              </div>
            ) : (
              <div className="statusline">
                <span className="warn">尚未登记 · 登记后启动</span>
                <span className="grow" />
                <button type="button" className="btn sm primary" disabled={p.busy} onClick={p.onRegister} title="登记使用已保存的仓库地址与 Runner 名称；有未保存的更改时，请先保存">
                  <KeyRound /> 登记
                </button>
              </div>
            )}
          </Field>
        </section>
      ) : (
        <section className="sv-sec">
          <h2 className="sv-h">控制面</h2>
          <p className="sv-desc">登记到 OHPCD 控制面，领取平台派发的任务。</p>
          <Field label="控制面地址" htmlFor={`${uid}-url`} invalid={Boolean(p.errors.url)}
            tone={urlHint.blocked ? 'bad' : 'warn'} hint={urlHintNode}>
            <input className="dr-inp" {...req('url', `${uid}-url`, Boolean(urlHintNode))} type="text" inputMode="url" value={form.url} spellCheck={false}
              autoComplete="off" autoCapitalize="none" autoCorrect="off"
              placeholder="https://…/runner-api" onChange={(e) => { p.onEdit('url'); setForm({ ...form, url: e.target.value }) }} />
          </Field>
          <Field label="明文连接" hint="仅在隔离网络中确有必要时开启；开启后，控制面地址、注册票据与工位令牌将以明文传输。">
            <SwitchRow text="允许明文连接" on={form.allowInsecure} onChange={(v) => setForm({ ...form, allowInsecure: v })} />
          </Field>
          <Field label="工位名" htmlFor={`${uid}-host`} invalid={Boolean(p.errors.hostname)}
            hint={p.errors.hostname || '用于登记的主机名，如 polaris-1897'}>
            <input className="dr-inp short" {...req('hostname', `${uid}-host`)} type="text" value={form.hostname} spellCheck={false}
              autoComplete="off" autoCapitalize="none" autoCorrect="off"
              placeholder="polaris-<设备号>" onChange={(e) => { p.onEdit('hostname'); setForm({ ...form, hostname: e.target.value }) }} />
          </Field>
          <Field label="工位能力" hint={p.suggestTip}>
            <div className="tags">
              {caps.map((cap) => {
                const on = form.caps.includes(cap)
                const sug = p.suggestions.includes(cap) && !DEFAULT_CAPS.includes(cap)
                return (
                  <button type="button" key={cap} className={`tag${sug ? ' suggest' : ''}`} aria-pressed={on}
                    onClick={() => setForm({ ...form, caps: on ? form.caps.filter((x) => x !== cap) : [...form.caps, cap] })}>
                    {sug ? '＋' : ''}{cap}
                  </button>
                )
              })}
              <span className="tagadd">
                <input className="dr-inp" aria-label="自定义能力" value={form.custom} spellCheck={false} placeholder="自定义…"
                  onChange={(e) => setForm({ ...form, custom: e.target.value })}
                  /* 这一个输入框里按回车是「添加这项能力」，不是保存表单 */
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }} />
                <button type="button" className="tag" aria-label="添加自定义能力" title="添加自定义能力" onClick={addCustom}><Plus /></button>
              </span>
            </div>
          </Field>
          <Field label="任务类型" htmlFor={`${uid}-types`} hint="逗号分隔，留空表示不限">
            <input className="dr-inp" id={`${uid}-types`} value={form.types} spellCheck={false}
              autoComplete="off" autoCapitalize="none" autoCorrect="off" aria-describedby={`${uid}-types-hint`}
              placeholder="ci.job, ci.actions" onChange={(e) => setForm({ ...form, types: e.target.value })} />
          </Field>
          <Field label="并发" htmlFor={`${uid}-conc`} invalid={Boolean(p.errors.conc)}
            hint={p.errors.conc || '1–16，此设备同时执行的任务数'}>
            <input className="dr-inp short num" {...req('conc', `${uid}-conc`)} type="number" inputMode="numeric" min={1} max={16} step={1}
              value={form.conc} onChange={(e) => { p.onEdit('conc'); setForm({ ...form, conc: e.target.value.replace(/[^0-9]/g, '') }) }} />
          </Field>
          <Field label="注册票据" hint={ticketHint}>
            {p.ticket === 'wait' ? (
              <div className="statusline">
                <span className="glyph warn" aria-hidden="true">!</span><span className="warn">等待注册票据 · 录入后自动登记</span>
                <span className="grow" />
                <button type="button" className="btn sm primary" disabled={p.busy} onClick={p.onTicket}><KeyRound /> 录入票据</button>
              </div>
            ) : p.ticket === 'rejected' ? (
              <div className="statusline">
                <span className="glyph fail" aria-hidden="true">✕</span><span className="bad">注册票据无效或已过期，请重新录入</span>
                <span className="grow" />
                <button type="button" className="btn sm" disabled={p.busy} onClick={p.onTicket}>重新录入</button>
                <button type="button" className="btn sm" disabled={p.busy} title="删除被拒绝的票据文件" onClick={p.onClearTicket}>清除</button>
              </div>
            ) : p.ticket === 'registered' ? (
              <div className="statusline">
                <span className="glyph ok" aria-hidden="true">✓</span><span className="ok">已登记</span>
                <span className="dim">· 工位令牌自动续期</span>
                <span className="grow" />
                <button type="button" className="btn sm" disabled={p.busy} onClick={p.onTicket}>重新录入</button>
              </div>
            ) : (
              <div className="statusline">
                <span className="dim">尚未登记</span>
                <span className="grow" />
                <button type="button" className="btn sm" disabled={p.busy} onClick={p.onTicket}><KeyRound /> 录入票据</button>
              </div>
            )}
          </Field>
        </section>
      )}

      <section className="sv-sec">
        <h2 className="sv-h">运行</h2>
        <Field label="启用" hint="关闭后 Runner 停止，不再领取任务；设置将保留。"
          note="关闭窗口后应用与 Runner 继续运行。要结束 Runner，请退出应用或点「停止」。">
          <SwitchRow text="在 PolarisTerm 中运行 Runner" on={p.enabled} onChange={p.setEnabled} />
        </Field>
      </section>
    </>
  )

  function addCustom(): void {
    const v = form.custom.trim()
    if (v && /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(v) && !form.caps.includes(v)) setForm({ ...form, caps: [...form.caps, v], custom: '' })
  }
}

/** 保存栏里的一句：kind 是 ''（中性）、ok（做成了）、err（没有做成）；没有时按有没有未保存的改动写 */
type Notice = { kind: '' | 'ok' | 'err'; text: string }

/* 表单与「上次保存时的表单」（base，用来判断有没有未保存的改动）；「启用」的开关单独记 */
type Draft = { form: RunnerForm; base: string; enabled: boolean; baseEnabled: boolean }
const draftOf = (f: RunnerForm): string => JSON.stringify({ ...f, custom: '' })
const startFrom = (s: RunnerStatusView): Draft => {
  const form = runnerFormFromConfig(s.config, DEFAULT_CAPS, s.github?.suggestedName || '')
  return { form, base: draftOf(form), enabled: s.enabled !== false, baseEnabled: s.enabled !== false }
}

/** 注册票据的情况（只有控制面来源有）：已登记；Runner 以「要票据」退出而盘上没有票据 = 等待票据，有 = 被拒；
    正在登记（刚录入票据、还没登记上）时按「还没有登记」显示 */
function ticketOf(s: RunnerStatusView): RunnerTicketState {
  if (s.config?.source === 'github') return 'none'
  if (s.workerId) return 'registered'
  return !s.running && s.lastExit?.code === 5 ? (s.ticket.present ? 'rejected' : 'wait') : 'none'
}

/** 设置视图。表单的初值在挂载那一刻从状态里取一次；之后状态轮询带来的更新不覆盖正在编辑的表单，
    登记与票据的情况（随状态变）照常跟着状态走 */
export function RunnerSettingsPanel({ status: s, reload, onDirty }: {
  status: RunnerStatusView
  reload: () => Promise<void>
  /** 表单里有没有没保存的改动：工作台据此在「设置」页签上做标记，关页签之前先问一句 */
  onDirty: (dirty: boolean) => void
}): JSX.Element {
  const uid = useId()
  const [d, setD] = useState<Draft>(() => startFrom(s))
  const [errs, setErrs] = useState<FieldErrors>({})
  /* 改过的项：离开它的时候才看它合不合要求 */
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({})
  const [busy, setBusy] = useState<'' | 'save' | 'forget'>('')
  /* 保存栏里的话：保存、移除登记、录入票据的结果。没有时写有没有未保存的改动 */
  const [notice, setNotice] = useState<Notice | null>(null)
  /* 「移除登记」分两步：第一次按下只是进入待确认（按钮变成「确认移除」），几秒内再按一次才移除 */
  const [forgetArmed, setForgetArmed] = useState(false)
  const [ghOpen, setGhOpen] = useState(false)
  const [ticketOpen, setTicketOpen] = useState(false)
  const { dialog: confirmDialog, ask: askConfirm } = useRunnerConfirm()
  const msg = useRef<HTMLSpanElement>(null)

  const form = d.form
  const dirty = draftOf(form) !== d.base || d.enabled !== d.baseEnabled
  const ghRegistered = s.github?.registered === true
  const suggestedName = s.github?.suggestedName || ''
  const suggestions = suggestedCapabilities(s.installedToolchains)
  const suggestTip = suggestions.length
    ? `带「＋」的是根据此设备已安装的工具链（${s.installedToolchains.join('、')}）推荐的能力，不会自动勾选`
    : '仅勾选此设备已安装对应工具的能力，否则任务将执行失败'

  useEffect(() => { onDirty(dirty) }, [dirty]) // eslint-disable-line react-hooks/exhaustive-deps
  /* 「做成了」的话几秒后收起，回到有没有未保存的改动；「没有做成」的话留到改表单或再次保存 */
  useEffect(() => {
    if (notice?.kind !== 'ok') return undefined
    const t = window.setTimeout(() => setNotice((n) => (n?.kind === 'ok' ? null : n)), 4000)
    return () => { window.clearTimeout(t) }
  }, [notice])
  useEffect(() => { if (notice?.kind === 'err') msg.current?.focus() }, [notice])
  useEffect(() => {
    if (!forgetArmed) return undefined
    const t = window.setTimeout(() => setForgetArmed(false), 6000)
    return () => { window.clearTimeout(t) }
  }, [forgetArmed])

  const edit = (f: RunnerForm): void => {
    setNotice(null)
    /* 换了任务来源：前一个来源里标出来的不合要求不再相关 */
    if (f.source !== form.source) { setErrs({}); setTouched({}) }
    setD((x) => ({ ...x, form: f }))
  }
  const setEnabled = (v: boolean): void => { setNotice(null); setD((x) => ({ ...x, enabled: v })) }
  const onEditKey = (k: FieldKey): void => {
    setTouched((t) => ({ ...t, [k]: true }))
    setErrs((e) => { if (!e[k]) return e; const n = { ...e }; delete n[k]; return n })
  }
  const onBlurKey = (k: FieldKey): void => {
    if (!touched[k]) return
    const why = violationsOf(form, ghRegistered)[k]
    if (why) setErrs((e) => (e[k] === why ? e : { ...e, [k]: why }))
  }

  const submit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault()
    if (busy) return
    const bad = violationsOf(form, ghRegistered)
    const first = RULES.find((r) => bad[r.key])
    if (first) {
      setErrs(bad)
      setTouched({ repo: true, url: true, hostname: true, conc: true })
      setNotice({ kind: 'err', text: `未保存：${first.reason}` })
      return
    }
    if (dirty) save()
  }

  /* 保存：成功之后表单里的值就是已保存的值（「放弃更改」回到这一份） */
  const save = (after?: () => void): void => {
    if (busy) return
    setBusy('save')
    setNotice({ kind: '', text: '保存中…' })
    const gh = form.source === 'github'
    /* 「启用」有改动时才提交它：只改别的设置时，启用与否保持原样 */
    const patch = { ...patchOf(form), ...(d.enabled !== s.enabled ? { enabled: d.enabled } : {}) }
    /* 保存那一刻的表单：保存期间继续输入的改动不算已保存 */
    const sent = draftOf(form)
    const sentEnabled = d.enabled
    let switched = false
    void saveRunnerConfig(patch, (c) => { switched = true; return askConfirm(c) }).then((r) => {
      setBusy('')
      void reload()
      if (!r.ok) {
        /* 在「更换控制面」的确认框里选了取消：地址没有改，表单里的改动还在 */
        setNotice(/^已取消/.test(r.err || '') ? { kind: '', text: r.err || '' } : { kind: 'err', text: `未保存：${r.err || '保存失败'}` })
        return
      }
      setD((x) => ({ ...x, base: sent, baseEnabled: sentEnabled }))
      setErrs({})
      setTouched({})
      setNotice(switched
        ? { kind: 'ok', text: '已保存 · 控制面已更换，原登记将在下次启动时清除。请录入新控制面签发的注册票据并重新登记' }
        : r.warn ? { kind: 'err', text: r.warn }
          : { kind: 'ok', text: savedNoticeText({ githubUnregistered: gh && !ghRegistered, keptStopped: s.stoppedRemembered === true && sentEnabled, enabled: sentEnabled }) })
      after?.()
    }).catch(() => { setBusy(''); setNotice({ kind: 'err', text: '未保存：保存失败' }) })
  }

  /* 「放弃更改」：表单回到上次保存时的值 */
  const discard = (): void => {
    if (busy || !dirty) return
    setD({ form: { ...(JSON.parse(d.base) as RunnerForm), custom: '' }, base: d.base, enabled: d.baseEnabled, baseEnabled: d.baseEnabled })
    setErrs({})
    setTouched({})
    setForgetArmed(false)
    setNotice(null)
  }

  /* 打开登记对话框。登记用的是已保存的仓库地址与 Runner 名字：表单里还有没保存的改动时，先保存再打开 */
  const openRegister = (): void => {
    if (busy) return
    const bad = violationsOf(form, false)
    if (bad.repo) {
      setErrs(bad)
      setTouched((t) => ({ ...t, repo: true }))
      setNotice({ kind: 'err', text: `无法登记：${bad.repo}` })
      return
    }
    if (dirty) { save(() => setGhOpen(true)); return }
    setGhOpen(true)
  }

  const doForget = (): void => {
    if (!forgetArmed) { setForgetArmed(true); return }
    setForgetArmed(false)
    setBusy('forget')
    void window.terminal.runnerGithubForget().then((r) => {
      setBusy('')
      void reload()
      setNotice(r.ok
        ? { kind: 'ok', text: `已移除本机登记${r.removed ? `（${r.removed}）` : ''}。还需在 GitHub 仓库的 Settings → Actions → Runners 中删除该 Runner` }
        : { kind: 'err', text: r.err || '移除登记失败' })
    }).catch(() => { setBusy(''); setNotice({ kind: 'err', text: '移除登记失败' }) })
  }

  const clearTicket = (): void => {
    void window.terminal.runnerTicketClear().then((r) => {
      void reload()
      setNotice(r.ok ? { kind: 'ok', text: '票据已清除' } : { kind: 'err', text: r.err || '清除失败' })
    }).catch(() => setNotice({ kind: 'err', text: '清除失败' }))
  }

  const saving = busy === 'save'
  const kind = notice ? notice.kind : dirty ? 'dirty' : ''
  const text = notice ? notice.text : dirty ? dirtyNoticeText({ enabled: d.enabled }) : '没有未保存的更改。'

  return (
    <div className="sv">
      <div className="sv-scroll">
        {/* 保存栏在表单元素之外（它不跟着内容滚动），「保存」靠 form 属性归到这张表单上：没有这一项，按下不会提交 */}
        <form id={`${uid}-form`} className="sv-form" aria-label="Runner 设置" noValidate onSubmit={submit}>
          {isUnconfigured(s) && (
            <p className="sv-intro"><Settings2 aria-hidden="true" /><span>尚未配置任务来源。选择来源并填写所需信息，保存后 Runner 将在此页签中领取并执行任务。</span></p>
          )}
          <RunnerFormRows form={form} setForm={edit} enabled={d.enabled} setEnabled={setEnabled}
            suggestions={suggestions} suggestTip={suggestTip}
            gh={{ registered: ghRegistered, suggestedName: suggestedName || 'polaris-<设备号>', nameSuggestion: suggestedName }}
            ticket={ticketOf(s)} forgetArmed={forgetArmed} onForget={doForget} onRegister={openRegister}
            onTicket={() => setTicketOpen(true)} onClearTicket={clearTicket} busy={busy !== ''}
            errors={errs} onEdit={onEditKey} onBlur={onBlurKey} />
          {s.locations && (
            <section className="sv-sec">
              <h2 className="sv-h">位置</h2>
              <p className="sv-desc">{locationIntro(s.locations)}</p>
              <LocationFields loc={s.locations} />
            </section>
          )}
        </form>
      </div>
      <div className="sv-foot">
        <div className="sv-foot-in">
          <span ref={msg} id={`${uid}-msg`} tabIndex={-1} role="status" className={`sv-msg${kind ? ` ${kind}` : ''}`}>{text}</span>
          <button type="button" className="btn" aria-disabled={!dirty || busy !== '' ? true : undefined} onClick={discard}>放弃更改</button>
          <button type="submit" form={`${uid}-form`} className="btn primary" aria-disabled={saving ? true : undefined} aria-describedby={notice?.kind === 'err' ? `${uid}-msg` : undefined}>
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
      {confirmDialog}
      {ticketOpen && (
        <TicketDialog onClose={() => setTicketOpen(false)}
          onDone={(m) => { setTicketOpen(false); void reload(); if (!/^已取消/.test(m.text)) setNotice(m.bad ? { kind: 'err', text: m.text } : { kind: 'ok', text: m.text }) }} />
      )}
      {ghOpen && (
        <GithubRegisterDialog repo={form.repo.trim()} name={form.gname.trim()}
          onClose={() => setGhOpen(false)}
          onDone={(m) => { setGhOpen(false); void reload(); if (!/^已取消/.test(m.text)) setNotice(m.bad ? { kind: 'err', text: m.text } : { kind: 'ok', text: m.text }) }} />
      )}
    </div>
  )
}

/* 输入框与按钮分给对话框的两处（正文、底部）：令牌、票据和它们的状态都记在这个组件里，
   对话框决定版式（ children 把输入框、出错时的话、底部按钮交给对话框去摆） */
type BoxParts = { field: JSX.Element; error: JSX.Element; foot: JSX.Element }

/** GitHub 登记对话框：说明登记令牌在哪里生成、只登记到自己信任的仓库；下面是令牌的输入框 */
export function GithubRegisterDialog({ repo, name, onClose, onDone }: {
  repo: string; name: string
  onClose: () => void
  onDone: (m: { text: string; bad?: boolean }) => void
}): JSX.Element {
  return (
    <GithubTokenBox onDone={onDone}>{({ field, error, foot }: BoxParts) => (
      <RunnerModal label="登记 GitHub Runner" onClose={onClose} icon={<KeyRound className="dr-ico" aria-hidden="true" />}
        body={<>
          <div className="dr-meta">{repo}{name ? `　Runner 名称：${name}` : ''}</div>
          <p className="dr-hint">
            登记令牌在仓库的 Settings → Actions → Runners → New self-hosted runner 页面生成，一小时后失效；应用不替你生成。
            粘贴到这里之后只用于这一次登记：立即删除，不保存、不回显、不写进运行记录。
          </p>
          <div className="dr-warn"><AlertTriangle className="dr-ico sm" aria-hidden="true" /><span>工作目录隔离级别下，作业脚本可读取此登记信息，请仅登记到可信仓库。</span></div>
          {field}{error}
        </>}
        foot={foot} />
    )}</GithubTokenBox>
  )
}

/** 录入注册票据的对话框（只有控制面来源有） */
export function TicketDialog({ onClose, onDone }: {
  onClose: () => void
  onDone: (m: { text: string; bad?: boolean }) => void
}): JSX.Element {
  return (
    <TicketBox onDone={onDone}>{({ field, error, foot }: BoxParts) => (
      <RunnerModal label="录入注册票据" onClose={onClose}
        body={<>
          <p className="dr-hint">粘贴控制面签发的注册票据。录入后仅显示「已录入」与时间，不回显内容；登记成功后由 Runner 删除。</p>
          {field}{error}
        </>}
        foot={foot} />
    )}</TicketBox>
  )
}

/* 登记令牌的输入框：口令框；按下「登记」时输入框立即清空（登记失败时也不回填，只显示原因），关闭对话框时清空。
   出错时的话一直占着一行（平时是空的），输入框用 aria-describedby 指着它 */
export function GithubTokenBox({ onDone, children }: {
  onDone: (m: { text: string; bad?: boolean }) => void
  children: (parts: BoxParts) => JSX.Element
}): JSX.Element {
  const [d, dispatch] = useReducer(ghTokenDraft, EMPTY_GH_TOKEN_DRAFT)
  const uid = useId()
  const field = useRef<HTMLInputElement>(null)
  /* 没有登记成功：输入框和按钮在提交期间是禁用的，焦点会掉到对话框外面去；把焦点放回输入框，好接着粘贴新的令牌 */
  useEffect(() => { if (d.err) field.current?.focus() }, [d.err])
  return children({
    field: (
      <input ref={field} type="password" className="dr-inp" id={`${uid}-field`} data-autofocus autoComplete="off" aria-label="登记令牌"
        aria-describedby={`${uid}-err`} value={d.text} spellCheck={false} placeholder="粘贴登记令牌" disabled={d.busy}
        onChange={(e) => dispatch({ type: 'edit', text: e.target.value })} />
    ),
    error: <p id={`${uid}-err`} className="sfx-hint" role="alert">{d.err}</p>,
    foot: (
      <>
        <button type="button" className="btn" onClick={() => onDone({ text: '已取消' })}>取消</button>
        <button type="button" className="btn primary" disabled={d.busy || !d.text.trim()} onClick={() => {
          /* 令牌只留在这一个局部变量里，交给主进程；输入框里已经清空 */
          const token = d.text
          dispatch({ type: 'submit' })
          void window.terminal.runnerGithubRegister(token).then((r) => {
            if (!r.ok) { dispatch({ type: 'fail', err: r.err || '登记失败，请使用新的登记令牌重试' }); return }
            dispatch({ type: 'reset' })
            onDone({ text: r.name ? `已登记为 ${r.name} · Runner 启动中` : '已登记 · Runner 启动中' })
          }).catch(() => { dispatch({ type: 'fail', err: '登记失败，请使用新的登记令牌重试' }) })
        }}>{d.busy ? '登记中…' : '登记'}</button>
      </>
    ),
  })
}

/* 票据输入框：提交即清空，不回显不保存（brief §2.7） */
export function TicketBox({ onDone, children }: {
  onDone: (m: { text: string; bad?: boolean }) => void
  children: (parts: BoxParts) => JSX.Element
}): JSX.Element {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const uid = useId()
  const area = useRef<HTMLTextAreaElement>(null)
  /* 没有录入成功：焦点放回输入框（提交期间输入框是禁用的，焦点会掉出去） */
  useEffect(() => { if (err) area.current?.focus() }, [err])
  return children({
    field: (
      <textarea ref={area} className="dr-inp area" id={`${uid}-field`} data-autofocus aria-label="注册票据" aria-describedby={`${uid}-err`} spellCheck={false}
        placeholder="粘贴注册票据" value={text} disabled={busy}
        onChange={(e) => { setText(e.target.value); setErr('') }} />
    ),
    error: <p id={`${uid}-err`} className="sfx-hint" role="alert">{err}</p>,
    foot: (
      <>
        <button type="button" className="btn" onClick={() => onDone({ text: '已取消' })}>取消</button>
        <button type="button" className="btn primary" disabled={busy || !text.trim()} onClick={() => {
          setBusy(true)
          void window.terminal.runnerTicketWrite(text).then((r) => {
            setBusy(false)
            if (!r.ok) { setErr(r.err || '录入失败'); return }
            setText('')
            onDone({ text: '已录入，正在登记…' })
          }).catch(() => { setBusy(false); setErr('录入失败') })
        }}>{busy ? '录入中…' : '录入'}</button>
      </>
    ),
  })
}
