/* Runner 工作台：占满一个终端页签的视图（App 里的 Tab.view.kind === 'runner'）。
   顶部是状态、身份与操作；下面是当前作业（作业条）、失败或异常的提示条、输出区的四个视图（输出 / 事件 / 日志 / 设置）、
   右侧的当前作业、步骤与工位、底部的最近运行与诊断。设置是与另外三个视图并排的第四个视图（RunnerSettingsPanel），
   表单里有没保存的改动时「设置」页签上有标记，改动经 onSummary 交上去，App 在关闭这个页签之前先问一句。
   状态每 2 秒向主进程查询一次（useRunnerStatus）；页签开着的时候一直在查，窗口回到前台时立即再查一次，作业失败而用户没在看这个页签时，
   页签上出现标记（由 App 显示，这个组件经 onSummary 把现状交上去）。
   设计稿：dev/design-runner-workspace/mock.html（工作台）与 settings-view.html（设置视图）。 */

import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown, ChevronDown, ClipboardCopy, Copy, Eraser, ExternalLink, MoreHorizontal, PanelRight, Play, RefreshCw, RotateCw,
  Save, ScrollText, Search, Square, TerminalSquare, X,
} from 'lucide-react'
import {
  useRunnerStatus, useWindowReturned, machineOf, pillOf, isUnconfigured, runningJob, lastJob, recentJobs, stepsOf, jobElapsed, failureKey,
  eventTitle, eventTone, eventTail, hostOf, githubActionsUrl, controlDownHint, githubDownHint, cleanupPendingHint, hangHint, hangStoppedText,
  isolationLabel, fmtTime, versionAtLeast, stepNo, exitText,
  type JobStepView, type JobView, type RunnerEventView, type RunnerStatusView,
} from './runnerUi'
import { jobLines, jobHead, jobSteps, runRowOf, conclusionText, type JobRecord, type OutLine, type RunRow } from './runnerJob'
import { RunnerSettingsPanel } from './RunnerSettingsPanel'
import { LocationRows } from './RunnerLocations'

/** 交给 App 的现状：页签圆点的颜色与状态文字、是否正在执行（状态栏里显示用时）、有没有没被看过的失败、设置里有没有没保存的改动 */
export type RunnerSummary = {
  tone: '' | 'info' | 'success' | 'danger' | 'warning'
  label: string
  busy: boolean
  elapsed: string
  failedKey: string
  /** 设置视图的表单里有没保存的改动：关掉这个页签会丢掉它们，App 先问一句 */
  settingsDirty: boolean
}

const VIEWS = [['out', '输出'], ['ev', '事件'], ['log', '日志'], ['set', '设置']] as const
type ViewKey = typeof VIEWS[number][0]

/* 要在浏览器把这一次的改动画出来之前做完的效果用这个：静态渲染（组件测试把工作台渲染成标记）里没有画这一步，退回普通的效果 */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

/* 窗口较窄时（与样式表里把右栏改成浮层的那个断点同宽，见 runner.css 的「窄一些的窗口」），右栏不再占输出区旁边的位置，
   而是浮在输出区上面的一层：由工具栏上的开关打开，默认收起。静态渲染（组件测试把工作台渲染成标记）里没有 window，按宽窗口算 */
const NARROW_WINDOW = '(max-width: 1180px)'
function useNarrowWindow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(NARROW_WINDOW).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(NARROW_WINDOW)
    const onChange = (): void => setNarrow(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return narrow
}

type Msg = { text: string; bad?: boolean }

/* 提示条：作业失败，或者 Runner 自己出了状况。同一时间只显示最要紧的一条；要改设置的几条带一个切到「设置」视图的按钮 */
type Notice = { tone: 'danger' | 'warning'; text: string; actions?: Array<{ label: string; onClick: () => void }> }

function shortId(key: string): string {
  return key.startsWith('gh-') ? `#${key.slice(3)}` : key ? `#${key.slice(0, 8)}` : ''
}

function openExternal(url: string): void {
  void window.terminal.openExternal(url)
}

function noticeOf(s: RunnerStatusView | null, openSettings: () => void): Notice | null {
  if (!s) return null
  const gh = s.config?.source === 'github'
  const job = lastJob(s)
  const actionsUrl = gh ? githubActionsUrl(s.config?.github?.repo) : ''
  if (job && !runningJob(s) && job.result === 'failure') {
    return {
      tone: 'danger',
      text: `${gh ? '作业' : '任务'}${job.error ? `失败：${job.error}` : '失败'}`,
      actions: actionsUrl ? [{ label: '在 GitHub 查看', onClick: () => openExternal(actionsUrl) }] : undefined,
    }
  }
  /* Runner 还在运行却太久没有心跳：应用正在处理（等它恢复，或者重启它），这件事排在其它的前面 */
  if (s.unresponsive) return { tone: 'warning', text: hangHint(s.unresponsive) }
  const mach = machineOf(s)
  if (mach === 'cfgerr' && s.configError) return { tone: 'danger', text: `配置错误：${s.configError}`, actions: [{ label: '修改设置', onClick: openSettings }] }
  if (s.github?.reRegister) {
    return { tone: 'danger', text: `GitHub 已拒绝当前登记：${s.github.reRegister}。请移除登记后，使用新的登记令牌重新登记`, actions: [{ label: '打开设置', onClick: openSettings }] }
  }
  if (s.controlUnreachable) return { tone: 'danger', text: controlDownHint(s) }
  if (s.github?.unreachable) return { tone: 'danger', text: githubDownHint(s) }
  /* 清理未完成：有目录没能删掉，这期间不接新任务（上一次任务失败、连不上控制面或 GitHub 的提示排在前面） */
  if (s.cleanupPending) return { tone: 'warning', text: cleanupPendingHint(s) }
  if (mach === 'wait' || mach === 'rejected') {
    return mach === 'wait'
      ? { tone: 'warning', text: `等待注册票据${s.needTicketReason ? `：${s.needTicketReason}` : ' · 录入后自动登记'}`, actions: [{ label: '录入票据', onClick: openSettings }] }
      : { tone: 'danger', text: '注册票据无效或已过期，请重新录入', actions: [{ label: '重新录入', onClick: openSettings }] }
  }
  if (s.spawnError) return { tone: 'danger', text: `启动失败：${s.spawnError}` }
  if (s.channelBroken) return { tone: 'warning', text: '身份通道已断开，正在重启 Runner' }
  if (s.sealUnavailable) {
    const seal = s.sealUnavailable
    return { tone: 'warning', text: `步骤「${seal.step}」未在系统调用过滤下运行（任务 ${seal.taskId.slice(0, 8)}${seal.reason ? `，${seal.reason}` : ''}）。重启 Runner 后不再提示` }
  }
  return null
}

function ResultGlyph({ result }: { result?: JobView['result'] }): JSX.Element | null {
  return result === 'success' ? <span className="glyph ok" role="img" aria-label="成功">✓</span>
    : result === 'failure' ? <span className="glyph fail" role="img" aria-label="失败">✕</span>
      : result === 'cancelled' ? <span className="glyph skip" role="img" aria-label="已取消">⊘</span> : null
}

/** 事件视图：一条一行，新的在最上面；左边是时间，中间是事件名，右边是说明（事件的中文名 + 结果或原因） */
function EventRows({ events, gh }: { events: RunnerEventView[]; gh: boolean }): JSX.Element {
  const now = Date.now()
  if (!events.length) return <div className="ev"><div className="ln placeholder" style={{ margin: '10px 20px' }}>还没有事件</div></div>
  return (
    <div className="ev">
      {events.map((ev, i) => {
        const age = now - new Date(ev.at).getTime()
        const title = eventTitle(ev, gh)
        const tail = eventTail(ev)
        return (
          <div key={`${ev.at}-${i}`} className={`evr${Number.isFinite(age) && age < 60000 ? ' fresh' : ''}`} data-tone={eventTone(ev)}>
            <span className="t num">{fmtTime(ev.at)}</span>
            <span className="g" aria-hidden="true"><i /></span>
            <span className="k" title={ev.event}>{ev.event}</span>
            <span className="d">{title && <strong>{title}</strong>}{title && tail ? ' ' : ''}{tail && <span className="why">{tail}</span>}</span>
          </div>
        )
      })}
    </div>
  )
}

/** 运行的编号：作业带运行编号时写 #12，没有编号时写任务编号的前几位 */
function runLabel(j: { key: string; runNumber?: number }): string {
  return j.runNumber !== undefined ? `#${j.runNumber}` : shortId(j.key)
}

/** 最近运行列表里的一行：作业之外，可能还带工作流名、运行编号、这次运行在平台上的地址 */
type RecentRow = JobView & Pick<RunRow, 'workflow' | 'runNumber' | 'runUrl'>

/** 底部的最近运行：几条概要，展开后是一张表。点一条，输出区换成那一次运行的输出 */
function RecentRuns({ jobs, current, onPick }: { jobs: RecentRow[]; current: string; onPick: (key: string) => void }): JSX.Element | null {
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  if (!jobs.length) return null
  const cls = (r?: JobView['result']): string => `chip ${r === 'failure' ? 'fail' : r === 'cancelled' ? 'cancel' : 'ok'}`
  const spent = (j: JobView): string => (j.running ? '执行中' : jobElapsed(j) || '—')
  return (
    <section className="recent" data-open={open ? 'true' : 'false'} aria-label="最近运行">
      <div className="recent-head">
        <button type="button" className="recent-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
          最近运行<span className="n">{jobs.length}</span><ChevronDown />
        </button>
        <div className="chips">
          {jobs.slice(0, 4).map((j) => (
            <button type="button" key={j.key} className={cls(j.result)} data-current={j.key === current ? 'true' : undefined}
              title={`${j.name} · ${fmtTime(j.startedAt)} · ${j.resultText || ''}`} onClick={() => onPick(j.key)}>
              <ResultGlyph result={j.result} /><span className="run">{runLabel(j)}</span><span>{j.name}</span>
              <span className="du">{spent(j)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="recent-body" id={bodyId}>
        <div>
          <table className="runs">
            <thead><tr><th>结论</th><th>运行</th><th>工作流 / 作业</th><th>开始</th><th>用时</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.key} data-current={j.key === current ? 'true' : undefined}>
                  <td><span className={cls(j.result)}><ResultGlyph result={j.result} />{j.running ? '执行中' : j.resultText || '—'}</span></td>
                  <td className="mono">{runLabel(j)}</td>
                  <td>
                    <button type="button" className="pick" onClick={() => onPick(j.key)} aria-label={`在输出区显示${j.workflow ? ` ${j.workflow} 的` : ''} ${j.name} ${runLabel(j)} 的输出`}>
                      {j.workflow ? <>{j.workflow} <span className="sep" aria-hidden="true">›</span> </> : null}{j.name}
                    </button>
                  </td>
                  <td className="num">{fmtTime(j.startedAt) || '—'}</td>
                  <td className="mono num">{spent(j)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

/* 「更多」菜单：贴在按钮下面的一个普通菜单。上下方向键在几项之间移动，Esc 关闭并把焦点还给按钮；
   点在别处、或键盘焦点移到别处时关闭 */
function MoreMenu({ items, label }: { items: Array<{ label: string; icon: JSX.Element; onClick: () => void } | null>; label: string }): JSX.Element {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const down = (e: PointerEvent): void => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    const out = (e: FocusEvent): void => { if (!wrap.current?.contains(e.relatedTarget as Node)) setOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('focusout', out)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('focusout', out) }
  }, [open])
  const keys = (e: React.KeyboardEvent): void => {
    const btns = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button') || [])
    const i = btns.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      btns[(i + (e.key === 'ArrowDown' ? 1 : btns.length - 1) + btns.length) % btns.length]?.focus()
    } else if (e.key === 'Tab') setOpen(false)
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus() }
  }
  return (
    <div className="rw-menu-wrap" ref={wrap}>
      <button ref={trigger} type="button" className="btn icon ghost" aria-label={label} title="更多" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } }}>
        <MoreHorizontal />
      </button>
      {open && (
        <div ref={menu} className="rw-menu" role="menu" aria-label={label} onKeyDown={keys}>
          {items.map((it, i) => it === null
            ? <div key={i} className="sep" role="separator" />
            : <button key={i} type="button" role="menuitem" onClick={() => { setOpen(false); it.onClick() }}>{it.icon}<span>{it.label}</span></button>)}
        </div>
      )}
    </div>
  )
}

/** 空状态：图标、标题、一句说明、后面的按钮。tone = danger 时图标底是警示的红（出了状况、要人来处理） */
function EmptyState({ icon, title, tone, children }: { icon: JSX.Element; title: string; tone?: 'danger'; children?: React.ReactNode }): JSX.Element {
  return (
    <div className="empty">
      <div className="in">
        <span className={`big${tone === 'danger' ? ' danger' : ''}`}>{icon}</span>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  )
}

/* 输出视图里最多画多少行：再多的只画最近的（前面的可以「保存」到文件） */
const MAX_RENDER_LINES = 3000

/** 一段时间的写法：不到一分钟写「4.3 秒」，更长的写 m:ss */
export function msText(ms: number): string {
  if (ms < 60000) return `${(ms / 1000).toFixed(1)} 秒`
  const sec = Math.round(ms / 1000)
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/* 查找的关键字在行里标出来（不分大小写） */
function highlight(text: string, q: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const lower = text.toLowerCase()
  let i = 0
  for (;;) {
    const hit = lower.indexOf(q, i)
    if (hit < 0) break
    if (hit > i) out.push(text.slice(i, hit))
    out.push(<mark key={hit}>{text.slice(hit, hit + q.length)}</mark>)
    i = hit + q.length
  }
  if (i < text.length) out.push(text.slice(i))
  return out
}

/* 查找时用来比较的文字：输出行与说明行是文字，步骤分隔行与结论行是步骤名 */
function lineText(l: OutLine): string {
  return l.kind === 'step' || l.kind === 'end' ? l.step : l.text
}

function Line({ line, q, no }: { line: OutLine; q: string; no: string }): JSX.Element {
  if (line.kind === 'note') return <div className="ln sys"><span className="m">{line.text}</span></div>
  if (line.kind === 'step') {
    return (
      <div className="ln mark" data-step={line.stepIndex}>
        <span className="m"><span className="g"><span className="name">{no} · {line.step}</span>{line.at ? <span className="dur">{fmtTime(line.at)}</span> : null}</span></span>
      </div>
    )
  }
  if (line.kind === 'end') {
    const bad = line.conclusion === 'failure' || line.conclusion === 'timed_out'
    return (
      <div className={'ln mark end' + (bad ? ' bad' : '')} data-end={line.stepIndex}>
        <span className="m"><span className="g"><span className="name">{line.step}</span><span className="dur">{conclusionText(line.conclusion)}{line.durationMs !== undefined ? ` · 用时 ${msText(line.durationMs)}` : ''}</span></span></span>
      </div>
    )
  }
  const text = line.text || ' '
  return (
    <div className={'ln out' + (line.stream === 'stderr' ? ' err' : '')} data-stream={line.stream}>
      <span className="m">{q && text.toLowerCase().includes(q) ? highlight(text, q) : text}</span>
    </div>
  )
}

/* 输出的正文。记录与关键字没有变时不重新画（工作台在作业执行时每秒重画一次） */
const OutputBody = memo(function OutputBody({ lines, q, empty, cleared, stepNoOf, unseen, onToEnd }: {
  lines: OutLine[]
  q: string
  empty: string
  /** 用户点过「清屏」：正文里没有行是清屏造成的，不是还没有输出 */
  cleared: boolean
  stepNoOf: (l: OutLine) => string
  unseen: number
  onToEnd: () => void
}): JSX.Element {
  const shown = q ? lines.filter((l) => lineText(l).toLowerCase().includes(q)) : lines
  const from = Math.max(0, shown.length - MAX_RENDER_LINES)
  return (
    <>
      <div className="sentinel" aria-hidden="true" />
      <div className="log">
        {from > 0 && <div className="ln placeholder">前面的 {from} 行没有显示，只显示最近的 {MAX_RENDER_LINES} 行；「保存」可以存下全部输出</div>}
        {shown.length === 0 && <div className="ln placeholder">{q ? '没有匹配的行' : cleared ? '已清屏 · 仅清除显示，新输出将显示在这里' : empty}</div>}
        {shown.slice(from).map((l) => <Line key={l.key} line={l} q={q} no={stepNoOf(l)} />)}
      </div>
      <div className="sentinel sentinel-end" aria-hidden="true" />
      <div className="to-bottom-row">
        <button type="button" className="to-bottom" onClick={onToEnd}>
          <ArrowDown /><span>{unseen > 0 ? <><span className="n">{unseen}</span> 行新内容</> : '回到最新'}</span>
        </button>
      </div>
    </>
  )
})

/* 末尾哨兵现在是否在滚动区的底部附近（与观察器的 24 像素余量一致） */
function nearEnd(box: Element, target: Element): boolean {
  return target.getBoundingClientRect().top - box.getBoundingClientRect().bottom <= 24
}

/* 输出视图：状态放在这里，交出三样东西——工具栏里的查找框（search）与几个按钮（tools）、滚动区里的正文（body）。
   停在底部时跟着新内容往下走；离开底部之后不再跟着，底部出现「N 行新内容 / 回到最新」——
   是否停在底部由观察末尾哨兵元素的 IntersectionObserver 判断（root 设成滚动区自己）；
   窗口变窄、变宽时停在底部的还停在底部（ResizeObserver）。
   查找只留下含关键字的行；「清屏」只清掉显示，记录还在，新来的输出照常显示 */
function useOutputView(args: {
  lines: OutLine[]
  jobId: string
  /** 一行输出都还没有时显示的话 */
  empty: string
  /** 输出区的滚动容器 */
  boxRef: React.RefObject<HTMLDivElement>
  /** 正文现在画在页面里（没有作业时滚动区是空的，没有可以观察的哨兵元素） */
  mounted: boolean
  onMsg: (m: Msg) => void
  stepNoOf: (l: OutLine) => string
  /** 要跳到某一步的输出：切换到那一步的分隔行，并停止跟随 */
  locate: { step: number } | null
}): { search: JSX.Element; tools: JSX.Element | null; body: JSX.Element; onConsoleKey: (e: React.KeyboardEvent<HTMLDivElement>) => void } {
  const { lines, jobId, empty, boxRef, mounted, onMsg, stepNoOf, locate } = args
  const [atEnd, setAtEnd] = useState(true)
  const [follow, setFollow] = useState(true)
  const [find, setFind] = useState(false)
  const [query, setQuery] = useState('')
  /* 「清屏」之后不再显示的行数 */
  const [clearedAt, setClearedAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  /* 停在底部时已经看过的行数（按清屏之后的清单算）：离开底部之后多出来的行就是「新内容」 */
  const seen = useRef(0)
  /* 观察器的回调里要读的最新值 */
  const latest = useRef({ len: lines.length, cleared: clearedAt, follow, atEnd })
  latest.current = { len: lines.length, cleared: clearedAt, follow, atEnd }

  const visible = useMemo(() => lines.slice(clearedAt), [lines, clearedAt])

  /* 换了一个作业：查找、清屏都从头来，跟着新作业的输出走（上一个作业里可能翻到了前面、停了跟随）。
     新作业已经读到的行接着都会显示在底部，都算看过的（不算「新内容」） */
  useEffect(() => { setClearedAt(0); setQuery(''); seen.current = latest.current.len; setFollow(true); setAtEnd(true) }, [jobId])

  useEffect(() => {
    const el = boxRef.current
    const target = el?.querySelector('.sentinel-end')
    if (!mounted || !el || !target || typeof IntersectionObserver === 'undefined') return undefined
    const ob = new IntersectionObserver((entries) => {
      let on = entries.some((e) => e.isIntersecting)
      /* 通知说的是这一帧排版时的位置，送到时可能已经过时：窗口变窄、正文折行变高的同一帧里，下面的尺寸观察器
         已经把滚动位置拉回底部。跟着输出时收到「离开底部」，按现在的实际位置复核 */
      if (!on && latest.current.follow && nearEnd(el, target)) on = true
      if (on) seen.current = latest.current.len - latest.current.cleared
      setAtEnd(on)
    }, { root: el, rootMargin: '0px 0px 24px 0px' })
    ob.observe(target)
    return () => { ob.disconnect() }
  }, [boxRef, mounted])
  /* 不在底部时给滚动区加上 .scrolled：「回到最新」才出现 */
  useEffect(() => { boxRef.current?.classList.toggle('scrolled', !atEnd) }, [atEnd, boxRef])
  /* 有新内容：跟着并且停在底部时滚到底。要在浏览器画出来之前就滚（同步地设置滚动位置）。
     等到下一帧再滚的话，这一帧里浏览器先按「滚动位置没变、内容变长了」画出来，帧末尾的观察哨兵看到末尾不在视野里，
     就把「停在底部」改成否、取消了那次滚动：一次到了很多行的时候（打开页签、在最近运行里选一次运行、记录读得慢）
     输出就停在最开头，还显示「N 行新内容」 */
  useBeforePaint(() => {
    const el = boxRef.current
    if (!follow || !atEnd || !mounted || !el) return
    el.scrollTop = el.scrollHeight
    /* 跟着滚到底的行都显示过，都算看过的 */
    seen.current = latest.current.len - latest.current.cleared
  }, [lines.length, follow, atEnd, mounted, boxRef])
  /* 窗口变窄、变宽：正文折行，变高或变矮。停在底部时还停在底部——不处理的话末尾被推到视野外面，输出停在中途，
     还显示「N 行新内容」。尺寸观察器的回调在浏览器画出来之前运行，这里改滚动位置不会闪 */
  useEffect(() => {
    const el = boxRef.current
    if (!mounted || !el || typeof ResizeObserver === 'undefined') return undefined
    const ob = new ResizeObserver(() => {
      if (!latest.current.follow || !latest.current.atEnd) return
      el.scrollTop = el.scrollHeight
    })
    ob.observe(el)
    return () => { ob.disconnect() }
  }, [boxRef, mounted])
  /* 跳到某一步：那一步的分隔行贴着滚动区顶部 */
  useEffect(() => {
    if (!locate) return undefined
    setFollow(false)
    setQuery('')
    const raf = requestAnimationFrame(() => { boxRef.current?.querySelector(`.ln.mark[data-step="${locate.step}"]`)?.scrollIntoView({ block: 'start' }) })
    return () => { cancelAnimationFrame(raf) }
  }, [locate])

  const q = query.trim().toLowerCase()
  const matches = q ? visible.filter((l) => lineText(l).toLowerCase().includes(q)).length : 0
  const unseen = atEnd ? 0 : Math.max(0, visible.length - seen.current)

  const toEnd = useCallback((): void => {
    setFollow(true)
    const el = boxRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [boxRef])
  const plain = useCallback((): string => visible.filter((l): l is Extract<OutLine, { kind: 'out' }> => l.kind === 'out').map((l) => l.text).join('\n'), [visible])
  const copy = (): void => {
    void navigator.clipboard?.writeText(plain()).then(() => onMsg({ text: '输出已复制' }), () => onMsg({ text: '复制失败', bad: true }))
  }
  const clear = (): void => {
    setClearedAt(lines.length)
    seen.current = lines.length
    const el = boxRef.current
    if (el) el.scrollTop = 0
  }
  /* 保存到文件：走应用已有的保存通道（原生保存对话框；这台设备的网页下载不落盘） */
  const save = (): void => {
    const bytes = new TextEncoder().encode(plain() + '\n')
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    void window.terminal.utilSaveBase64(`runner-${jobId}.txt`, btoa(bin)).then((r) => {
      if (r.ok) onMsg({ text: '输出已保存' })
      else if (!r.canceled) onMsg({ text: r.err || '保存失败', bad: true })
    }).catch(() => onMsg({ text: '保存失败', bad: true }))
  }
  const findKey = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Escape') { setQuery(''); setFind(false); boxRef.current?.focus({ preventScroll: true }) }
  }
  /* 滚动区里有焦点时 Ctrl+F（⌘F）打开这里的查找，不交给页面 */
  const onConsoleKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'f' || e.shiftKey || e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    setFind(true)
    input.current?.focus()
    input.current?.select()
  }
  /* 查找框从关到开：它要等这次改动画出来才显示得出来，显示之后再把焦点放进去（框还藏着的时候取不到焦点） */
  useEffect(() => { if (find) { input.current?.focus(); input.current?.select() } }, [find])

  const search = (
    <div className="searchbox" data-open={find ? 'true' : 'false'}>
      <Search />
      <input ref={input} type="search" aria-label="查找（Ctrl+F）" placeholder="查找（Ctrl+F）" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={findKey} />
      {q ? <span className="n">{matches} 行</span> : null}
    </div>
  )
  const tools = (
    <>
      <button type="button" className="tool icon" aria-pressed={find} aria-label="查找" title="查找（Ctrl+F）" onClick={() => setFind((v) => !v)}><Search /></button>
      <button type="button" className="tool" aria-pressed={follow} title="自动滚动到最新输出" onClick={() => setFollow((v) => !v)}><ArrowDown />跟随</button>
      <button type="button" className="tool icon" aria-label="复制输出" title="复制输出" onClick={copy}><Copy /></button>
      <button type="button" className="tool icon" aria-label="清屏" title="清屏（不影响记录）" onClick={clear}><Eraser /></button>
      <button type="button" className="tool icon" aria-label="保存到文件" title="保存到文件" onClick={save}><Save /></button>
    </>
  )
  const body = <OutputBody lines={visible} q={q} empty={empty} cleared={clearedAt > 0} stepNoOf={stepNoOf} unseen={unseen} onToEnd={toEnd} />
  return { search, tools, body, onConsoleKey }
}

export function RunnerWorkspace({ active, settingsRequest, onSummary, initialStatus, initialJob }: {
  /** 这个页签是不是当前显示的页签 */
  active: boolean
  /** 第一次渲染时用的一份状态：只给 dev/runner-workspace.test.mjs 的静态渲染用，应用里不传 */
  initialStatus?: RunnerStatusView | null
  /** 显示着的作业的实时记录：同样只给静态渲染用（应用里由页面自己从主进程读） */
  initialJob?: JobRecord[]
  /** App 要求切到「设置」视图的次数（每加一次切过去一回；设置窗口里的「Runner 设置」入口用） */
  settingsRequest: number
  onSummary: (s: RunnerSummary) => void
}): JSX.Element {
  const { status: s, reload } = useRunnerStatus(2000, initialStatus)
  /* 窗口回到前台（页面重新可见、窗口获得焦点）时，日志与实时记录也立即读一次，不等下一次定时读取 */
  const returned = useWindowReturned()
  const uid = useId()
  /* 第一次渲染就选对视图：进来时状态里还没有配置任务来源，就直接停在「设置」（不然会先画出一下什么都没有的输出区再切过去） */
  const [view, setView] = useState<ViewKey>(() => initialStatus && isUnconfigured(initialStatus) ? 'set' : 'out')
  const [side, setSide] = useState(true)
  /* 窄窗口里右栏浮在输出区上面（useNarrowWindow）：peek 是这一层有没有被打开 */
  const narrow = useNarrowWindow()
  const [peek, setPeek] = useState(false)
  const mainRef = useRef<HTMLDivElement>(null)
  const sideToggle = useRef<HTMLButtonElement>(null)
  const sideClose = useRef<HTMLButtonElement>(null)
  /* 窗口变宽之后右栏回到输出区旁边：浮层这一层算收起 */
  useEffect(() => { if (!narrow) setPeek(false) }, [narrow])
  const closeSideDrawer = useCallback((): void => setPeek(false), [])
  /* 设置视图的表单里有没有没保存的改动（由设置视图交上来） */
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [busy, setBusy] = useState('')
  /* 操作之后的回执（已启动、已停止、没有保存的原因…）：在底部信息条里显示几秒 */
  const [flash, setFlash] = useState<Msg | null>(null)
  /* 用时每秒走一格：只在页签显示着、又有作业在执行时计时 */
  const [tick, setTick] = useState(0)
  const [log, setLog] = useState<{ lines: string[]; truncated: boolean } | null>(null)
  const outRef = useRef<HTMLDivElement>(null)
  const evRef = useRef<HTMLDivElement>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const setRef = useRef<HTMLDivElement>(null)
  const panelRef = (k: ViewKey): React.RefObject<HTMLDivElement> => (k === 'out' ? outRef : k === 'ev' ? evRef : k === 'log' ? logRef : setRef)
  /* 作业的实时记录：显示着的那个作业读到的记录（接着上次读到的位置读新增的）、最近几份记录的清单、在清单里选中的那一次 */
  const [tail, setTail] = useState<{ id: string; records: JobRecord[]; exists: boolean; done: boolean; loaded: boolean }>({ id: '', records: [], exists: false, done: false, loaded: false })
  const [history, setHistory] = useState<RunRow[]>([])
  const [picked, setPicked] = useState<string | null>(null)
  const [locate, setLocate] = useState<{ step: number } | null>(null)

  const mach = s ? machineOf(s) : null
  const pill = pillOf(s)
  const gh = s?.config?.source === 'github'
  const job = runningJob(s)
  const last = lastJob(s)
  /* 在最近运行里选中的那一次：选了之后输出区、作业条、步骤清单都换成它的，「回到当前作业」取消 */
  const pickedRun = picked ? history.find((h) => h.key === picked) ?? null : null
  const shown = pickedRun ?? job ?? last
  const shownId = shown?.key || ''
  const shownRunning = job !== null && job.key === shownId
  /* tick 只是让界面每秒重画一次；用时按当前时刻算 */
  void tick
  const now = Date.now()
  const elapsed = job ? jobElapsed(job, now) : ''
  /* 提示条上「修改设置 / 打开设置 / 录入票据 / 重新录入」：切到「设置」视图（录入票据的按钮就在那里的「注册票据」一行） */
  const openSettings = (): void => setView('set')
  const notice = noticeOf(s, openSettings)
  const unconfigured = isUnconfigured(s)
  /* 整个输出区换成空状态的两种情况：读不到状态、这台设备上用不了。
     还没有配置任务来源时直接停在「设置」视图（另外三个视图不可选）；没有启用与「已停止」的空状态只盖住「输出」这一个视图，
     事件、日志与设置照常能看 */
  const wholeEmpty: 'loading' | 'unavail' | null = !s ? 'loading' : mach === 'unavail' ? 'unavail' : null
  const actionsUrl = gh ? githubActionsUrl(s?.config?.github?.repo) : ''
  /* 右栏的浮层打开着：窄窗口、被打开过、又有作业可看。它只盖住输出区：打开期间输出区不响应键盘与鼠标（inert），顶栏、「最近运行」
     与底部信息条照常可用，所以按非模态的对话框标注（不带 aria-modal）。打开时焦点在栏里的收起按钮上；收起之后焦点回到工具栏的开关上 */
  const drawerOpen = narrow && peek && Boolean(shown) && !wholeEmpty
  const drawerWasOpen = useRef(false)
  useEffect(() => {
    if (mainRef.current) mainRef.current.inert = drawerOpen
    if (drawerOpen) sideClose.current?.focus({ preventScroll: true })
    else if (drawerWasOpen.current) sideToggle.current?.focus({ preventScroll: true })
    drawerWasOpen.current = drawerOpen
    return () => { if (mainRef.current) mainRef.current.inert = false }
  }, [drawerOpen])
  /* 没有作业可看时浮层无从显示，「打开」的状态一并清掉：之后来了作业记录，浮层不自己弹出来 */
  useEffect(() => { if (!shown || wholeEmpty) setPeek(false) }, [shown, wholeEmpty])
  /* 焦点不在浮层里时（例如点过底部的按钮）按 Esc 也能收起。浮层里的按键由浮层自己处理（事件到不了这里）；这里接住其余的，
     不再往下传，应用里别处按 Esc 的动作不跟着触发 */
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopPropagation(); closeSideDrawer() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen, closeSideDrawer])
  /* 显示着的作业的实时记录（应用里由下面读文件的效果填进来；静态渲染用 initialJob） */
  const records = initialJob ?? (tail.id === shownId ? tail.records : [])
  const head = jobHead(records)
  const lines = useMemo(() => jobLines(records), [records])
  /* 步骤清单：有实时记录时是完整的清单（job_started 带着全部步骤，还没开始的也在）；没有记录时从事件里归 */
  const steps: JobStepView[] = records.length
    ? jobSteps(records).map((st) => ({ ...st, taskType: head?.taskType }))
    : shown ? stepsOf(s, shown.key) : []
  const runningStep = steps.find((x) => x.state === 'running')
  const failedStep = steps.find((x) => x.state === 'failed')
  const startedEv = s?.events.find((e) => e.event === 'task_started' && e.task_id === shownId)
  const stepsTotal = head?.steps.length || startedEv?.steps_total
  /* 运行编号与这次运行在平台上的地址：记录里有就用记录的，其次事件里的，再退到仓库的动作页 */
  const runNumber = head?.runNumber ?? startedEv?.run_number
  const runUrl = head?.runUrl || startedEv?.run_url || actionsUrl
  /* 作业的名字：记录里有 job_name 时用它（事件里被截短成「任务 编号」的情况就不出现了） */
  const shownName = head?.jobName || shown?.name || ''
  const name = gh
    ? (s?.config?.github?.name || s?.github?.suggestedName || '')
    : (s?.effectiveHostname || s?.config?.hostname || '')

  /* 现状交给 App（页签圆点、状态栏、失败标记、设置里有没有没保存的改动）。内容没有变就不重复提交 */
  const sig = JSON.stringify({ tone: pill.tone, label: pill.label, busy: Boolean(job), elapsed, failedKey: failureKey(s), settingsDirty })
  useEffect(() => { onSummary(JSON.parse(sig)) }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps
  /* 设置窗口里的「Runner 设置」入口：切到这个页签的「设置」视图，焦点放在「设置」页签上（原来的按钮随设置窗口一起没了） */
  useEffect(() => {
    if (settingsRequest <= 0) return
    setView('set')
    document.getElementById(`${uid}-t-set`)?.focus()
  }, [settingsRequest]) // eslint-disable-line react-hooks/exhaustive-deps
  /* 还没有配置任务来源：另外三个视图不可选，停在「设置」 */
  useEffect(() => { if (unconfigured) setView('set') }, [unconfigured])
  useEffect(() => {
    if (!job || !active) return
    const t = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => { window.clearInterval(t) }
  }, [job?.key, active]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!flash) return
    const t = window.setTimeout(() => setFlash(null), 4000)
    return () => { window.clearTimeout(t) }
  }, [flash])

  /* 四个视图面板叠在输出区的同一个位置：没有选中的面板用 hidden="until-found" 藏起来——
     在页面里查找（Ctrl+F）找到里面的文字时浏览器会展开它，这时切到那个视图。
     面板是状态到了之后才挂上来的（还没有配置任务来源时另外三个面板不在页面里，配置之后才挂上来），所以监听要跟着重装 */
  const hasStatus = s !== null
  useEffect(() => {
    VIEWS.forEach(([k]) => {
      const el = panelRef(k).current
      if (el) el.hidden = view === k ? false : ('until-found' as unknown as boolean)
    })
  }, [view, wholeEmpty])
  useEffect(() => {
    const onMatch = (k: ViewKey) => (): void => setView(k)
    const offs = VIEWS.map(([k]) => {
      const el = panelRef(k).current
      el?.addEventListener('beforematch', onMatch(k))
      return (): void => el?.removeEventListener('beforematch', onMatch(k))
    })
    return () => { offs.forEach((f) => f()) }
  }, [unconfigured, hasStatus])

  /* 日志视图：显示着的时候每 4 秒读一次尾部；窗口回到前台时立即读一次 */
  const loadLog = useCallback(async (): Promise<void> => {
    try {
      const r = await window.terminal.runnerLogTail(400)
      setLog({ lines: (r.log || '（空）').split('\n'), truncated: r.truncated })
    } catch { setLog({ lines: ['（读取失败）'], truncated: false }) }
  }, [])
  useEffect(() => {
    if (!active || view !== 'log' || wholeEmpty) return
    void loadLog()
    const t = window.setInterval(() => void loadLog(), 4000)
    return () => { window.clearInterval(t) }
  }, [active, view, wholeEmpty, loadLog, returned])

  /* ---------- 作业的实时记录 ---------- */
  /* 作业在不在执行，要在异步读回来的那一刻知道：用 ref 保存最新值 */
  const runningNow = useRef(shownRunning)
  runningNow.current = shownRunning
  /* 读到了文件的第几个字节、文件在不在、有没有读到作业的结论 */
  const tailPos = useRef({ offset: 0, exists: false, done: false })
  /* 换了显示的那次运行才从头读、清掉已经读到的记录 */
  useEffect(() => {
    tailPos.current = { offset: 0, exists: false, done: false }
    setTail({ id: shownId, records: [], exists: false, done: false, loaded: false })
  }, [shownId, initialJob])
  /* 接着上一次读到的位置读新增的记录；窗口回到前台时（returned 变了）立即读一次 */
  useEffect(() => {
    let stop = false
    let timer = 0
    let misses = 0
    let idle = 0
    if (!shownId || initialJob) return undefined
    const pull = async (): Promise<void> => {
      let got: Awaited<ReturnType<typeof window.terminal.runnerJobRead>> | null = null
      try { got = await window.terminal.runnerJobRead(shownId, tailPos.current.offset) } catch { got = null }
      if (stop) return
      const r = got && got.ok ? got : null
      if (r) {
        tailPos.current.offset = r.offset
        tailPos.current.exists = r.exists
        if (r.records.some((x) => x.event === 'job_finished')) tailPos.current.done = true
        if (r.records.length || r.exists) {
          const done = tailPos.current.done
          setTail((t) => (t.id === shownId ? { id: shownId, records: r.records.length ? [...t.records, ...r.records] : t.records, exists: r.exists, done, loaded: true } : t))
        }
      }
      misses = r && r.exists ? 0 : misses + 1
      idle = r && r.records.length ? 0 : idle + 1
      /* 作业在执行：每秒接着读。作业结束了：读到结论就停；记录文件一直没有出现（旧的 Runner、记录已经清理）
         或者连着几次都没有新内容，也停 */
      if (!runningNow.current && (tailPos.current.done || misses >= 4 || idle >= 3)) return
      timer = window.setTimeout(() => void pull(), runningNow.current ? 1000 : 2500)
    }
    void pull()
    return () => { stop = true; window.clearTimeout(timer) }
  }, [shownId, initialJob, returned])

  /* 最近几份记录（最近运行列表用）：显示着这个页签时每 5 秒列一次；窗口回到前台时立即列一次 */
  useEffect(() => {
    if (initialJob || wholeEmpty) return undefined
    let stop = false
    const pull = async (): Promise<void> => {
      try {
        const r = await window.terminal.runnerJobsList()
        if (!stop && r.ok) setHistory(r.jobs.map((h) => runRowOf(h.id, h.first, h.last)))
      } catch { /* 列不出来就沿用上一次的 */ }
    }
    void pull()
    const t = window.setInterval(() => void pull(), 5000)
    return () => { stop = true; window.clearInterval(t) }
  }, [initialJob, wholeEmpty, returned])

  /* 输出区一行输出都还没有时说的话 */
  const outputEmpty = shownRunning
    ? records.length ? '暂无输出' : '等待作业输出…'
    : !initialJob && (tail.id !== shownId || !tail.loaded) ? '正在读取输出…'
      : tail.id === shownId && !tail.exists ? '该运行的输出未被记录（仅保留最近 20 个任务、7 天内的记录）'
        : '暂无输出'
  /* 内嵌的 Runner 从 0.0.2 起才写作业的实时记录 */
  const liveOutput = Boolean(s?.version) && versionAtLeast(s?.version, '0.0.2')
  const stepNoOf = useCallback((l: OutLine): string => (l.kind === 'note' ? '' : String(stepNo({ index: l.stepIndex }))), [])
  const out = useOutputView({
    lines, jobId: shownId, empty: outputEmpty, boxRef: outRef,
    mounted: liveOutput && Boolean(shown) && mach !== 'stopped' && mach !== 'hang_stopped',
    onMsg: (m) => setFlash(m), stepNoOf, locate,
  })
  /* 跳到某一步的输出：切到输出视图，那一步的分隔行贴着滚动区顶部 */
  const jumpTo = (step: number): void => { setView('out'); setLocate({ step }) }
  /* 作业失败了、显示着的又是这个失败的作业：提示条上多一个「定位到失败步骤」 */
  const noticeAll = notice && failedStep && last && !job && last.result === 'failure' && last.key === shownId
    ? { ...notice, actions: [...(notice.actions || []), { label: '定位到失败步骤', onClick: () => jumpTo(failedStep.index) }] }
    : notice
  /* 最近运行：记录文件里的几份（带工作流名与运行编号），加上事件里还有、记录里已经没有的 */
  const recent = useMemo<RecentRow[]>(() => {
    const rows: RecentRow[] = history.map((h) => ({ ...h, running: false }))
    for (const j of recentJobs(s)) if (!rows.some((r) => r.key === j.key)) rows.push(j)
    if (job && !rows.some((r) => r.key === job.key)) rows.unshift({ ...job })
    return rows.map((r) => {
      const ev = s?.events.find((e) => e.event === 'task_started' && e.task_id === r.key)
      return { ...r, runUrl: r.runUrl || ev?.run_url, runNumber: r.runNumber ?? ev?.run_number, running: r.key === job?.key }
    })
  }, [history, s, job])
  const pick = (key: string): void => { setPicked(key); setView('out') }

  const flashMsg = (m: Msg): void => setFlash(m)

  /* 停止返回的是状态；其余两个返回 { ok, err }——拉不起来时把原因告诉用户，不要报「已启动」 */
  const doOp = (op: 'start' | 'stop' | 'restart'): void => {
    setBusy(op)
    const run = op === 'stop'
      ? window.terminal.runnerUserStop().then(() => ({ ok: true as const, err: undefined }))
      : op === 'restart'
        ? window.terminal.runnerUserStop().then(() => window.terminal.runnerStart())
        : window.terminal.runnerStart()
    void run.then((r) => {
      setBusy('')
      void reload()
      flashMsg(r.ok ? { text: op === 'start' ? '已启动' : op === 'stop' ? '已停止（不再自动重启）' : '已重启' } : { text: r.err || '操作失败', bad: true })
    }).catch(() => { setBusy(''); flashMsg({ text: '操作失败', bad: true }) })
  }

  const doEnable = (): void => {
    setBusy('enable')
    void window.terminal.runnerConfigSet({ enabled: true }).then((r) => {
      setBusy('')
      void reload()
      flashMsg(r.ok ? { text: '已启用 · Runner 启动中' } : { text: r.err || '操作失败', bad: true })
    }).catch(() => { setBusy(''); flashMsg({ text: '操作失败', bad: true }) })
  }

  const copyDiag = (): void => {
    void window.terminal.runnerDiag().then((text) =>
      navigator.clipboard?.writeText(text).then(
        () => flashMsg({ text: '诊断信息已复制' }),
        () => flashMsg({ text: '复制失败', bad: true }),
      )).catch(() => flashMsg({ text: '诊断信息不可用', bad: true }))
  }

  const openLogDir = (): void => {
    void window.terminal.runnerLogDirOpen().then((r) => { if (!r.ok) flashMsg({ text: r.error || '无法在此设备上打开日志目录', bad: true }) })
      .catch(() => flashMsg({ text: '无法在此设备上打开日志目录', bad: true }))
  }

  /* 视图切换：选中跟着焦点走；方向键在几个视图之间移动，跳过不可选的（还没有配置时只有「设置」可选） */
  const canPick = (k: ViewKey): boolean => !(unconfigured && k !== 'set')
  const tabKey = (k: ViewKey) => (e: React.KeyboardEvent): void => {
    const i = VIEWS.findIndex(([x]) => x === k)
    /* 往一个方向找下一个可选的视图；到头就绕到另一头，一个都找不到时停在原地 */
    const step = (dir: 1 | -1): number => {
      let n = i
      do { n = (n + dir + VIEWS.length) % VIEWS.length } while (!canPick(VIEWS[n][0]) && n !== i)
      return n
    }
    let n: number | null = null
    if (e.key === 'ArrowRight') n = step(1)
    if (e.key === 'ArrowLeft') n = step(-1)
    if (e.key === 'Home') { n = 0; while (!canPick(VIEWS[n][0]) && n < VIEWS.length - 1) n++ }
    if (e.key === 'End') { n = VIEWS.length - 1; while (!canPick(VIEWS[n][0]) && n > 0) n-- }
    if (n === null || n === i) return
    e.preventDefault()
    setView(VIEWS[n][0])
    document.getElementById(`${uid}-t-${VIEWS[n][0]}`)?.focus()
  }

  const lastEvent = s?.events.length ? s.events[s.events.length - 1] : null
  /* 事件视图里只留状态事件：每一步的开始与结束在输出视图和步骤清单里看 */
  const stateEvents = (s?.events || []).filter((e) => e.event !== 'step_started' && e.event !== 'step_finished')
  const runHref = runUrl || ''
  const live = Boolean(s?.running) && mach !== 'unavail' && mach !== 'off'
  const stopBusy = busy !== ''
  /* 作业看到的操作系统：鸿蒙电脑的构建从 Runner 0.0.3 起是 HarmonyOS（GitHub 上按自定义标签登记），更早的版本报 Linux */
  const runnerOs = s?.version && versionAtLeast(s.version, '0.0.3') ? 'HarmonyOS' : 'Linux'
  /* GitHub 来源多一行操作系统：登记时报给 GitHub 的系统标签跟它一致 */
  const osRow: Array<[string, React.ReactNode]> = gh
    ? [['操作系统', <span className="mono">{runnerOs}{runnerOs === 'Linux' && s?.version ? <span style={{ color: 'var(--text-muted)' }}>（0.0.3 起为 HarmonyOS）</span> : null}</span>]]
    : []
  /* GitHub 上的标签在登记时定下：用 0.0.3 之前的 Runner 登记过的工位，GitHub 上还是原来的标签 */
  const labelNote = gh && s?.github?.registered && runnerOs === 'HarmonyOS'
    ? <span style={{ color: 'var(--text-muted)' }}>（GitHub 上的标签在重新登记后更新）</span>
    : null
  const workerRows: Array<[string, React.ReactNode]> = [
    [gh ? 'Runner 名称' : '工位名', <span className="mono">{name || '—'}</span>],
    [gh ? '自定义标签' : '能力', gh
      ? <span className="mono">{s?.config?.github?.labels?.length ? s.config.github.labels.join(', ') : 'ohpcd（默认）'}<span style={{ color: 'var(--text-muted)' }}> · 登记时另带 self-hosted、{runnerOs}、ARM64</span>{labelNote}</span>
      : <span className="mono">{s?.config?.capabilities?.length ? s.config.capabilities.join(', ') : '—'}</span>],
    ...osRow,
    ['隔离', s?.isolation ? isolationLabel(s.isolation) : '（自检后显示）'],
    ['并发', <span className="num">{s?.config?.maxConcurrent || 1}</span>],
  ]
  if (!gh && s?.identityStore) {
    workerRows.push(['工位令牌', s.identityStore === 'keystore' ? '系统关键资产存储' : '应用数据目录里的文件'])
  }
  /* 清理未完成：一句话、没能删掉的原因、没删掉的目录（这期间工位不接新任务） */
  if (s?.cleanupPending) {
    const cp = s.cleanupPending
    workerRows.push(['清理', (
      <span className="cleanup">
        <span className="cleanup-text">清理未完成，暂停领取任务</span>
        {cp.cleanError ? <span className="cleanup-why">{cp.cleanError}</span> : null}
        {cp.path ? <code className="cleanup-path">{cp.path}</code> : null}
      </span>
    )])
  }
  /* 有目录没能删掉、被挪到了一边：目录还在盘上、占着磁盘，可以手动删（名单上还有别的目录没清掉时，上面「清理」那一行照旧显示） */
  if (s?.cleanupSetAside) {
    const ca = s.cleanupSetAside
    workerRows.push(['遗留目录', (
      <span className="cleanup">
        <span className="cleanup-text">目录删除失败，已移至别处，可手动删除</span>
        {ca.movedTo ? <code className="cleanup-path">{ca.movedTo}</code> : null}
      </span>
    )])
  }

  /* 右栏的内容（当前作业、步骤、工位、位置）。宽窗口里它是输出区右边的一栏，窄窗口里它浮在输出区上面（见下面渲染的地方）；
     没有作业可看时右栏不出现。点一步是为了看那一步的输出，浮层开着时输出区被盖住，所以浮层里点一步之后浮层随之收起 */
  const sideBody = shown ? (
    <>
      <section>
        <h2 className="side-h">当前作业
          {actionsUrl && <button type="button" className="tool" onClick={() => openExternal(actionsUrl)}><ExternalLink />打开</button>}
        </h2>
        <dl className="kv">
          <dt>来源</dt><dd>{gh ? 'GitHub' : '控制面'}</dd>
          <dt>{gh ? '仓库' : '控制面'}</dt><dd className="mono">{gh ? (s?.config?.github?.repo || '—') : (hostOf(s?.config?.url) || '—')}</dd>
          <FragmentRows k="工作流" v={head?.workflow || '—'} />
          <dt>{gh ? '作业' : '任务'}</dt><dd>{shownName}</dd>
          <dt>运行</dt><dd className="mono">{runNumber !== undefined ? `#${runNumber}${head?.runAttempt && head.runAttempt > 1 ? `（第 ${head.runAttempt} 次）` : ''}` : shortId(shown.key) || '—'}</dd>
          {startedEv?.event_name ? <FragmentRows k="触发" v={startedEv.event_name} /> : null}
          {startedEv?.ref || startedEv?.sha ? (
            <FragmentRows k="提交" v={<span className="mono">{[startedEv.ref, startedEv.sha?.slice(0, 7)].filter(Boolean).join(' @ ')}</span>} />
          ) : null}
          <dt>开始</dt><dd className="num">{fmtTime(shown.startedAt) || '—'}</dd>
          <dt>{shownRunning ? '已运行' : '结果'}</dt><dd>{shownRunning ? elapsed : `${shown.resultText || '—'}${shown.error ? ` · ${shown.error}` : ''}`}</dd>
        </dl>
      </section>
      <section>
        <h2 className="side-h">步骤{steps.length ? <span className="n">{runningStep ? `${stepNo(runningStep)}/${stepsTotal || steps.length}` : `${steps.length}`}</span> : null}</h2>
        {steps.length ? (
          <ol className="steps">
            {steps.map((st) => (
              <li key={st.index} className={st.state}>
                <button type="button" className="step" disabled={!records.length || st.state === 'pending'}
                  title={st.state === 'pending' ? '未开始' : records.length ? '跳转到该步骤的输出' : undefined}
                  aria-label={`步骤 ${stepNo(st)} ${st.name}${st.state === 'pending' ? '（未开始）' : ''}`}
                  onClick={() => { jumpTo(st.index); if (drawerOpen) closeSideDrawer() }}>
                  <span className="glyph" aria-hidden="true">{st.state === 'done' ? '✓' : st.state === 'running' ? <progress className="spin" aria-label="进行中" /> : st.state === 'failed' ? '✕' : st.state === 'skipped' ? '⊘' : '○'}</span>
                  <span className="nm">{st.name}</span>
                  <span className="du num">{st.state === 'running' ? '进行中' : st.durationMs !== undefined ? msText(st.durationMs) : jobElapsed(st)}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="placeholder">{s?.version && versionAtLeast(s.version, '0.0.2') ? '当前 Runner 版本未报告步骤' : '内嵌 Runner 不提供步骤进度'}</p>
        )}
      </section>
      <section>
        <h2 className="side-h">工位</h2>
        <dl className="kv">{workerRows.map(([k, v]) => <FragmentRows key={k} k={k} v={v} />)}</dl>
      </section>
      {s?.locations && (
        <section>
          <h2 className="side-h">位置</h2>
          <LocationRows loc={s.locations} />
        </section>
      )}
    </>
  ) : null

  return (
    <section className="rw" aria-label="Runner 工作台">
      <header className="rw-head">
        <div className="rw-id">
          <span className="rw-logo" data-off={live ? 'false' : 'true'} aria-hidden="true"><TerminalSquare /></span>
          <div className="rw-titles">
            <div className="rw-title">
              Runner
              <span className="state-pill" data-tone={pill.tone} data-live={pill.live ? 'true' : 'false'}>
                <span className="dot" aria-hidden="true" /><span>{pill.label}</span>
              </span>
            </div>
            <p className="rw-sub">
              <b>{name || '此工位'}</b> · {unconfigured ? '尚未配置任务来源' : gh ? 'GitHub' : '控制面'}
              {!unconfigured && (gh ? (s?.config?.github?.repo ? ` · ${s.config.github.repo.replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/+$/, '')}` : '')
                : ` · ${hostOf(s?.config?.url) || '（未配置控制面地址）'}`)}
            </p>
          </div>
        </div>
        <div className="rw-actions">
          {live && <button type="button" className="btn danger" disabled={stopBusy} onClick={() => doOp('stop')} title="停止（不再自动重启）"><Square />停止</button>}
          {live && <button type="button" className="btn" disabled={stopBusy} onClick={() => doOp('restart')} title="重启 Runner"><RotateCw />重启</button>}
          {(mach === 'stopped' || mach === 'hang_stopped') && <button type="button" className="btn primary" disabled={stopBusy} onClick={() => doOp('start')}><Play />启动</button>}
          <span className="sep" aria-hidden="true" />
          <MoreMenu label="更多操作" items={[
            { label: '复制诊断', icon: <ClipboardCopy />, onClick: copyDiag },
            { label: '刷新状态', icon: <RefreshCw />, onClick: () => void reload() },
            { label: '查看 Runner 日志', icon: <ScrollText />, onClick: () => setView('log') },
            actionsUrl ? { label: '在 GitHub 查看运行记录', icon: <ExternalLink />, onClick: () => openExternal(actionsUrl) } : null,
          ]} />
        </div>
      </header>

      {shown && (
        <div className="rw-jobbar" data-result={shownRunning ? '' : shown.result}>
          <div className="job-path">
            <span className="job">{head?.workflow ? `${head.workflow} · ` : ''}{shownName}</span>
            <span className="job-run">{runNumber !== undefined ? `#${runNumber}` : shortId(shown.key)}</span>
          </div>
          <span className="job-step" data-result={shownRunning ? '' : shown.result}>
            {shownRunning
              ? runningStep ? <>步骤 {stepNo(runningStep)}{stepsTotal ? `/${stepsTotal}` : ''} · 正在执行 <b>{runningStep.name}</b></> : '正在执行'
              : <>{pickedRun ? '选中的运行' : `上一次${gh ? '作业' : '任务'}`} · <b>{shown.resultText}</b>{failedStep ? ` · 步骤「${failedStep.name}」失败` : ''}</>}
          </span>
          <span className="spacer" />
          {pickedRun && (
            <button type="button" className="btn link sm" onClick={() => setPicked(null)}><span>回到当前作业</span></button>
          )}
          <span className="job-elapsed num">{shownRunning ? `已运行 ${elapsed}` : `用时 ${jobElapsed(shown)}`}</span>
          {runHref && (
            <button type="button" className="btn link sm" onClick={() => openExternal(runHref)}><ExternalLink /><span>{gh ? '在 GitHub 查看' : '在平台上查看'}</span></button>
          )}
          <span className="track" aria-hidden="true"><i style={{ width: steps.length && stepsTotal ? `${Math.round(steps.filter((x) => x.state !== 'running' && x.state !== 'pending').length / stepsTotal * 100)}%` : '0%' }} /></span>
        </div>
      )}

      {noticeAll && (
        <div className={`rw-notice`} data-tone={noticeAll.tone} role={noticeAll.tone === 'danger' ? 'alert' : 'status'}>
          <span className="lead">
            <span className={`glyph ${noticeAll.tone === 'danger' ? 'fail' : 'warn'}`} aria-hidden="true">{noticeAll.tone === 'danger' ? '✕' : '!'}</span>
            <span className="txt" title={noticeAll.text}>{noticeAll.text}</span>
          </span>
          <span className="spacer" />
          {noticeAll.actions?.map((a) => (
            <button type="button" key={a.label} className="btn sm" onClick={a.onClick}>{a.label}</button>
          ))}
        </div>
      )}

      <div className="rw-body">
        <div className="rw-main" ref={mainRef}>
          {!wholeEmpty && (
            <div className="rw-toolbar">
              <div className="vtabs" role="tablist" aria-label="输出区视图">
                {VIEWS.map(([k, text]) => (
                  <button type="button" key={k} role="tab" id={`${uid}-t-${k}`} className="vtab" aria-selected={view === k}
                    aria-controls={`${uid}-p-${k}`} tabIndex={view === k ? 0 : -1} disabled={!canPick(k)}
                    data-dirty={k === 'set' && settingsDirty ? 'true' : undefined} onClick={() => setView(k)} onKeyDown={tabKey(k)}>
                    {text}{k === 'ev' && stateEvents.length ? <span className="count">{stateEvents.length}</span> : null}
                    {k === 'set' && (
                      <>
                        <span className="dirty" aria-hidden="true" />
                        {settingsDirty && <span className="visually-hidden">（有未保存的更改）</span>}
                      </>
                    )}
                  </button>
                ))}
              </div>
              <span className="spacer" />
              {liveOutput && shown && view === 'out' ? out.search : null}
              <span className="tools">
                {liveOutput && shown && view === 'out' ? out.tools : null}
                <button ref={sideToggle} type="button" className="tool icon" aria-pressed={narrow ? peek : side} aria-label="显示或隐藏右侧栏" title="右侧栏" disabled={!shown}
                  onClick={() => (narrow ? setPeek((v) => !v) : setSide((v) => !v))}><PanelRight /></button>
              </span>
            </div>
          )}
          {wholeEmpty ? (
            <div className="rw-stage">
              {wholeEmpty === 'loading' && <EmptyState icon={<TerminalSquare />} title="正在读取状态" />}
              {wholeEmpty === 'unavail' && (
                <EmptyState icon={<TerminalSquare />} title="Runner 不可用">
                  <p className="why">{s?.reason || s?.selfCheckReason || '此设备不支持内嵌 Runner'}</p>
                </EmptyState>
              )}
            </div>
          ) : (
            <div className="rw-stage">
              {/* 还没有配置任务来源时只有「设置」这一个面板：另外三个没有内容可看，也不留在页面里被页面内查找翻出来 */}
              {!unconfigured && (
                <>
                  <div ref={outRef} className="rw-console" role="tabpanel" id={`${uid}-p-out`} aria-labelledby={`${uid}-t-out`}
                    tabIndex={view === 'out' ? 0 : undefined} hidden={view !== 'out'} onKeyDown={out.onConsoleKey}>
                    {mach === 'off' ? (
                      <EmptyState icon={<Square />} title="Runner 未启用">
                        <p>启用后，此工位将在此领取并执行任务。</p>
                        <div className="row"><button type="button" className="btn primary" disabled={stopBusy} onClick={doEnable}><Play />启用 Runner</button></div>
                      </EmptyState>
                    ) : mach === 'hang_stopped' ? (
                      <EmptyState icon={<RotateCw />} title="Runner 多次无响应，已停止" tone="danger">
                        {s?.hangStopped && <p>{hangStoppedText(s.hangStopped)}</p>}
                        <p className="note">遗留的作业进程与目录将在下次启动时清理。</p>
                        <div className="row"><button type="button" className="btn primary" disabled={stopBusy} onClick={() => doOp('start')}><Play />启动 Runner</button></div>
                      </EmptyState>
                    ) : mach === 'stopped' ? (
                      <EmptyState icon={<Square />} title="Runner 已停止">
                        <p>上次退出：{s?.lastExit ? exitText(s.lastExit) : '—'} · 重启 {s?.restarts ?? 0} 次</p>
                        {s?.stoppedRemembered && <p className="note">重启应用后仍保持停止，点击「启动 Runner」恢复运行。</p>}
                        <div className="row"><button type="button" className="btn primary" disabled={stopBusy} onClick={() => doOp('start')}><Play />启动 Runner</button></div>
                      </EmptyState>
                    ) : shown ? (
                      liveOutput ? out.body : (
                        <div className="log"><div className="ln placeholder">{s?.version ? `当前 Runner 版本 ${s.version} 不提供实时输出` : '当前 Runner 版本未知，不提供实时输出'}</div></div>
                      )
                    ) : (
                      <div className="log"><div className="ln placeholder">{mach === 'wait' ? '等待注册票据 · 录入后自动登记' : '任务输出将显示在这里'}</div></div>
                    )}
                  </div>
                  <div ref={evRef} className="rw-console" role="tabpanel" id={`${uid}-p-ev`} aria-labelledby={`${uid}-t-ev`}
                    tabIndex={view === 'ev' ? 0 : undefined} hidden={view !== 'ev'}>
                    <EventRows events={[...stateEvents].reverse()} gh={gh} />
                  </div>
                  <div ref={logRef} className="rw-console" role="tabpanel" id={`${uid}-p-log`} aria-labelledby={`${uid}-t-log`}
                    tabIndex={view === 'log' ? 0 : undefined} hidden={view !== 'log'}>
                    <div className="log">
                      {(log?.lines || ['读取中…']).map((ln, i) => <div key={i} className="ln dim"><span className="m">{ln}</span></div>)}
                      {log?.truncated && <div className="ln placeholder">（仅显示最后 400 行）</div>}
                    </div>
                  </div>
                </>
              )}
              {/* 设置视图：面板本身不带内边距与背景（hidden="until-found" 的面板仍会画出自己的盒子），这两样在里面的 .sv 上 */}
              {s && (
                <div ref={setRef} className="rw-settings" role="tabpanel" id={`${uid}-p-set`} aria-labelledby={`${uid}-t-set`} hidden={view !== 'set'}>
                  <RunnerSettingsPanel status={s} reload={reload} onDirty={setSettingsDirty} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 右栏：宽窗口里是输出区右边的一栏（工具栏上的开关控制显示与否）；窄窗口里是浮在输出区上面的一层（样式表按窗口宽度区分），
            只盖住输出区：打开时输出区不响应操作，顶栏、最近运行与底部信息条照常可用（非模态的对话框）；点栏外面、按 Esc 或点栏里的按钮收起，
            点某一步之后也收起 */}
        {shown && !wholeEmpty && (drawerOpen ? (
          <div className="rw-side-layer" onClick={(e) => { if (e.target === e.currentTarget) closeSideDrawer() }}>
            <aside className="rw-side" role="dialog" aria-label="作业详情"
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSideDrawer() } }}>
              <div className="side-top">
                <span>作业详情</span>
                <button ref={sideClose} type="button" className="tool icon" aria-label="收起右侧栏" title="收起" onClick={closeSideDrawer}><X /></button>
              </div>
              {sideBody}
            </aside>
          </div>
        ) : narrow ? null : (
          <aside className="rw-side" aria-label="作业详情" hidden={!side}>{sideBody}</aside>
        ))}
      </div>

      {!wholeEmpty && <RecentRuns jobs={recent} current={shownId} onPick={pick} />}

      <footer className="rw-foot">
        {flash ? (
          <span role="status" className="flash" style={{ color: flash.bad ? 'var(--status-danger)' : 'var(--text-secondary)' }}>{flash.text}</span>
        ) : (
          <>
            <span><span className="k">版本</span> <span className="mono">{s?.version || '—'}</span></span>
            <span><span className="k">上次事件</span> <span className="mono num">{lastEvent ? `${fmtTime(lastEvent.at)} ${lastEvent.event}` : '—'}</span></span>
            <span><span className="k">重启</span> <span className="num">{s?.restarts ?? 0}</span> 次</span>
            <span><span className="k">最近退出</span> <span className="mono num">{s?.lastExit ? `${exitText(s.lastExit)} · ${fmtTime(s.lastExit.at)}` : '—'}</span></span>
            <span><span className="k">自检</span> {s?.selfCheck === false ? <span style={{ color: 'var(--status-danger)' }}>失败</span> : s?.selfCheck === null ? '进行中' : '通过'}</span>
          </>
        )}
        {/* 两个操作放在一组、靠右：窗口窄、这一行放不下时整组换到下一行，不会被截掉 */}
        <span className="foot-actions">
          <button type="button" onClick={copyDiag}>复制诊断</button>
          <button type="button" onClick={openLogDir}>打开日志目录</button>
        </span>
      </footer>
    </section>
  )
}

function FragmentRows({ k, v }: { k: string; v: React.ReactNode }): JSX.Element {
  return <><dt>{k}</dt><dd>{v}</dd></>
}
