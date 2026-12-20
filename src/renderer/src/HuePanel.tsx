/* HUE 容器引擎面板 — 镜像库 / 运行环境(带资源占用) / 后台任务
   API: hueInfo hueImages hueEnvs hueEnvsStats hueEnvStop hueRmImage huePull hueJobs */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  X, Box, RefreshCw, Trash2, Download, Play, Square, Activity, Container,
  Upload, Hammer, Sparkles, Ban, ScrollText, Globe, Plus,
} from 'lucide-react'
import { AskDialog, askConfirm, type AskState } from './Ask'
import { HelpCircle, ArrowRight } from 'lucide-react'

type HueImage = { tag: string; id: string; created: number; size: number; source: string; env: string[]; workdir: string }
type HueEnv = { ptyId: number; tag: string; started: number; cid: string; name: string }
type HueStat = { ptyId: number; procs: number; cpuPct: number; memKB: number; readB: number; writeB: number }
type HueJob = { id: string; image: string; cmd: string; pid: number; started: number; keep: boolean; status: string; code: number | null; ms: number; running: boolean }

const fmtSize = (n: number): string => {
  if (n < 1024) return `${n} B`
  if (n < 1048576) return `${(n / 1024).toFixed(0)} K`
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} M`
  return `${(n / 1073741824).toFixed(2)} G`
}

const fmtUp = (ts: number): string => {
  const s = Math.floor(Date.now() / 1000 - ts)
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}

export default function HuePanel({ onOpenShell, onClose }: {
  onOpenShell: (ptyId: number, name: string) => void
  onClose: () => void
}): JSX.Element {
  const [tab, setTab] = useState<'images' | 'envs' | 'jobs' | 'build'>('images')
  const [info, setInfo] = useState<{ home: string; images: number; jobs: number; disk: number } | null>(null)
  const [images, setImages] = useState<HueImage[]>([])
  const [envs, setEnvs] = useState<HueEnv[]>([])
  const [stats, setStats] = useState<Map<number, HueStat>>(new Map())
  const [jobs, setJobs] = useState<HueJob[]>([])
  const [pullRef, setPullRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<AskState | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  /* 首次使用 HUE 自动弹帮助 */
  useEffect(() => {
    if (images.length === 0 && envs.length === 0 && !localStorage.getItem('hue-help-seen')) {
      setHelpOpen(true)
      localStorage.setItem('hue-help-seen', '1')
    }
  }, [])
  const [bf, setBf] = useState<{ base: string; files: Array<{ src: string; dst: string }>; envs: string; workdir: string; runs: string; tag: string; shell: string }>({
    base: 'scratch', files: [], envs: '', workdir: '', runs: '', tag: '', shell: '',
  })
  const huefilePreview = (): string[] => {
    const lines = ['FROM ' + (bf.base || 'scratch')]
    bf.files.forEach((f) => { if (f.src.trim()) lines.push('COPY ' + f.src.trim() + ' ' + (f.dst.trim() || '/opt/')) })
    bf.envs.split('\n').map((x) => x.trim()).filter(Boolean).forEach((kv) => lines.push('ENV ' + kv))
    if (bf.shell.trim()) lines.push('SHELL ' + bf.shell.trim())
    if (bf.workdir.trim()) lines.push('WORKDIR ' + bf.workdir.trim())
    bf.runs.split('\n').map((x) => x.trim()).filter(Boolean).forEach((c) => lines.push('RUN ' + c))
    return lines
  }
  const pickFileForImage = (): void => {
    void window.terminal.huePickFile(false, '选择要放入镜像的文件').then((r) => {
      if (!r.ok || !r.path) return
      const nm = r.path.split('/').pop() || 'file'
      setBf((b) => ({ ...b, files: [...b.files.filter((f) => f.src !== nm), { src: nm, dst: '' }] }))
    })
  }
  const [buildRun, setBuildRun] = useState(false)
  const [logLines, setLogLines] = useState<string[]>([])
  const evRef = useRef(-1)
  const logBoxRef = useRef<HTMLDivElement | null>(null)
  const [registries, setRegistries] = useState<string[]>([])
  const [regAdd, setRegAdd] = useState('')
  const [regBusy, setRegBusy] = useState('')
  const [jobLog, setJobLog] = useState<{ id: string; text: string } | null>(null)

  const reload = useCallback(async (): Promise<void> => {
    try { setInfo(await window.terminal.hueInfo()) } catch { /* ignore */ }
    try { setImages(await window.terminal.hueImages()) } catch { /* ignore */ }
    try { setEnvs(await window.terminal.hueEnvs()) } catch { /* ignore */ }
    try { setJobs(await window.terminal.hueJobs()) } catch { /* ignore */ }
    try { setRegistries(await window.terminal.hueRegistriesGet()) } catch { /* ignore */ }
  }, [])

  useEffect(() => { void reload() }, [reload])

  /* evId 进度流：build/import/pull/gc 共用 devenv:data inf 行 */
  useEffect(() => {
    const off = window.terminal.onDevenvData((e) => {
      if (e.id !== evRef.current) return
      setLogLines((ls) => [...ls, e.line].slice(-200))
    })
    return () => { off() }
  }, [])
  useEffect(() => {
    if (logBoxRef.current) logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight
  }, [logLines.length])

  /* 环境资源占用 2s 轮询 */
  useEffect(() => {
    if (tab !== 'envs') return
    const t = window.setInterval(async () => {
      try {
        const arr = await window.terminal.hueEnvsStats()
        setStats(new Map(arr.map((s) => [s.ptyId, s])))
      } catch { /* ignore */ }
    }, 2000)
    return () => { window.clearInterval(t) }
  }, [tab])

  const doPull = (): void => {
    const ref = pullRef.trim()
    if (!ref || busy) return
    setBusy(true)
    void window.terminal.huePull(ref).finally(() => {
      setBusy(false); setPullRef('')
      window.setTimeout(() => void reload(), 800)
    })
  }

  const stopEnv = (ptyId: number, name: string): void => {
    void (async () => {
      if (!(await askConfirm(setAsk, `停止容器环境 ${name}？（进程树将被清理）`, false, '停止'))) return
      void window.terminal.hueEnvStop(ptyId).then(() => void reload())
    })()
  }

  const rmImage = (tag: string): void => {
    void (async () => {
      if (!(await askConfirm(setAsk, `删除镜像 ${tag}？`))) return
      void window.terminal.hueRmImage(tag).then(() => void reload())
    })()
  }

  /* 运行镜像 = 容器内交互终端（createPty hue 模式 → 独立标签页，hueEnvs 自动登记） */
  const [runErr, setRunErr] = useState('')
  const runEnv = (tag: string): void => {
    void (async () => {
      setRunErr('')
      /* 启动前校验（缺 /bin/sh、hue-init 未提取等） */
      try {
        const chk = await window.terminal.hueEnvCheck(tag)
        if (!chk.ok) { setRunErr(chk.error || '环境校验失败'); return }
      } catch { /* 校验不可用不阻断 */ }
      let name = ''
      try { name = await window.terminal.hueGenName() } catch { name = 'hue-' + Date.now().toString(36) }
      try {
        const r = await window.terminal.createPty({ cols: 80, rows: 24, hue: tag, cname: name })
        if (r.id < 0) { setRunErr(String(r.shell)); return }
        onOpenShell(r.id, name)
        window.setTimeout(() => void reload(), 600)
      } catch (e) {
        setRunErr((e as Error).message)
      }
    })()
  }

  /* 构建（hueBuild → evId → 流式日志） */
  const doBuild = (): void => {
    const { tag } = bf
    if (!tag.trim() || buildRun) return
    setBuildRun(true); setLogLines(['▶ hue build ' + tag.trim() + '（基础 ' + (bf.base || 'scratch') + ' · ' + bf.files.length + ' 文件）'])
    void (async () => {
      const content = huefilePreview().join('\n')
      const r = await window.terminal.hueBuild(content, null, tag.trim())
      afterBuild(r, tag)
    })()
  }
  const afterBuild = (r: { ok: boolean; evId?: number }, tag: string): void => {
    void tag
    if (!r.ok) { setLogLines((ls) => [...ls, '✗ 构建启动失败']); setBuildRun(false); return }
      evRef.current = r.evId ?? -1
      setLogLines((ls) => [...ls, '· 构建进行中…'])
      const done = window.setInterval(async () => {
        try {
          const js = await window.terminal.hueJobs()
          if (!js.some((j) => j.running && j.cmd.indexOf('build') >= 0)) {
            window.clearInterval(done)
            setBuildRun(false)
            setLogLines((ls) => [...ls, '✓ 构建流程结束'])
            void reload()
          }
        } catch { window.clearInterval(done); setBuildRun(false) }
      }, 2000)
  }

  /* 导入 tar */
  const doImport = (): void => {
    void (async () => {
      const pick = await window.terminal.huePickTar()
      if (!pick.ok || !pick.path) return
      setTab('build'); setLogLines(['▶ 导入 ' + pick.path]); setBuildRun(true)
      const r = await window.terminal.hueImport(pick.path)
      if (!r.ok) { setLogLines((ls) => [...ls, '✗ 导入失败']); setBuildRun(false); return }
      evRef.current = r.evId ?? -1
      window.setTimeout(() => { setBuildRun(false); void reload() }, 1500)
    })()
  }

  /* 导出镜像（OCI tar） */
  const doExport = (tag: string): void => {
    void window.terminal.hueExport(tag).then((r) => {
      setLogLines(r.ok && r.file ? ['✓ 已导出 ' + tag + ' → ' + r.file] : ['✗ 导出失败：' + (r.err || '')])
      setTab('build')
    })
  }

  const doGc = (): void => {
    void (async () => {
      if (!(await askConfirm(setAsk, '执行 GC？将清理悬空层与可回收空间', false, '执行'))) return
      setTab('build'); setLogLines(['▶ hue gc…']); setBuildRun(true)
      const r = await window.terminal.hueGc()
      evRef.current = r.evId ?? -1
      window.setTimeout(() => { setBuildRun(false); void reload() }, 1200)
    })()
  }

  /* Registry 白名单 */
  const regAddDo = (): void => {
    const u = regAdd.trim()
    if (!u || regBusy) return
    setRegBusy(u)
    void window.terminal.hueRegistryTest(u).then((r) => {
      setLogLines([r.ok ? '✓ ' + u + ' → HTTP ' + r.status : '✗ ' + u + ' → ' + (r.err || '不通')])
      setTab('build')
      if (r.ok) {
        void window.terminal.hueRegistriesSet([...registries, u]).then(() => {
          setRegistries((l) => [...l, u]); setRegAdd(''); void reload()
        })
      }
    }).finally(() => setRegBusy(''))
  }

  const regRemove = (u: string): void => {
    void window.terminal.hueRegistriesSet(registries.filter((x) => x !== u)).then(() =>
      setRegistries((l) => l.filter((x) => x !== u)))
  }

  const jobKill = (id: string): void => { void window.terminal.hueKillJob(id).then(() => void reload()) }
  const jobRm = (id: string): void => { void window.terminal.hueRmJob(id).then(() => void reload()) }
  const jobLogShow = (id: string): void => {
    void window.terminal.hueJobLog(id).then((r) => {
      setJobLog({ id, text: r.ok && r.text !== undefined ? r.text.slice(-3000) : '(无日志)' })
    })
  }

  return (
    <div className="panel" style={{ width: 380 }}>
      <div className="panel-head">
        <Container size={13} strokeWidth={1.5} color="var(--status-info)" />
        <span className="panel-title">HUE 容器引擎</span>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="帮助" onClick={() => setHelpOpen(true)}>
          <HelpCircle size={11} strokeWidth={1.5} />
        </div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} title="刷新" onClick={() => void reload()}>
          <RefreshCw size={11} strokeWidth={1.5} />
        </div>
        <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={onClose}><X size={12} strokeWidth={1.5} /></div>
      </div>

      {/* 概览条 */}
      {info && (
        <div className="hue-overview">
          <span title={info.home}>镜像 {info.images}</span>
          <span>· 环境 {envs.length}</span>
          <span>· 任务 {info.jobs}</span>
          <span>· 磁盘 {fmtSize(info.disk)}</span>
        </div>
      )}

      {/* 页签 */}
      <div className="hue-tabs">
        {(['images', 'envs', 'jobs', 'build'] as const).map((t) => (
          <div key={t} className={`hue-tab${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>
            {t === 'images' ? '镜像' : t === 'envs' ? '运行环境' : t === 'jobs' ? '后台任务' : '构建'}
          </div>
        ))}
      </div>

      <div className="panel-body" style={{ padding: '6px 8px' }}>
        {tab === 'images' && (
          <>
            <div className="hue-pullrow">
              <input
                value={pullRef}
                onChange={(e) => setPullRef(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') doPull() }}
                placeholder="镜像引用（如 python:3.12）拉取…"
                spellCheck={false}
              />
              <button disabled={busy || !pullRef.trim()} onClick={doPull}>
                {busy ? <Activity size={11} className="animate-spin" /> : <Download size={11} />} 拉取
              </button>
              <button title="从 tar 导入镜像" onClick={doImport}><Upload size={11} /> 导入</button>
              <button title="GC 清理悬空层" onClick={doGc}><Sparkles size={11} /> GC</button>
            </div>
            {runErr && <div className="sfx-hint err" title={runErr}>启动失败：{runErr.slice(0, 80)}</div>}
            {images.length === 0 && <div className="sfx-hint">无镜像 — 通过上方拉取或从 tar 导入</div>}
            {images.map((im) => (
              <div key={im.tag} className="hue-card">
                <div className="hue-card-r1">
                  <Box size={12} strokeWidth={1.5} color="var(--status-info)" />
                  <span className="hue-tag" title={im.tag}>{im.tag}</span>
                  <span className="hue-size">{fmtSize(im.size)}</span>
                </div>
                <div className="hue-card-r2">
                  <span>{im.source}</span>
                  <span className="hue-grow" />
                  <button className="sfx-op" title="启动交互环境" onClick={() => runEnv(im.tag)}><Play size={10} /> 运行</button>
                  <button className="sfx-op" title="导出 OCI tar" onClick={() => doExport(im.tag)}><Upload size={10} /></button>
                  <button className="sfx-op danger" title="删除镜像" onClick={() => rmImage(im.tag)}><Trash2 size={10} /></button>
                </div>
              </div>
            ))}
            <div className="hue-sec-title">Registry 白名单 · {registries.length}</div>
            {registries.map((u) => (
              <div key={u} className="hue-reg-row">
                <Globe size={10} strokeWidth={1.5} color="var(--status-success)" />
                <span className="hue-stat" style={{ flex: 1, textAlign: 'left' }}>{u}</span>
                <button className="sfx-op" title="移出白名单" onClick={() => regRemove(u)}><X size={10} /></button>
              </div>
            ))}
            <div className="hue-pullrow" style={{ marginTop: 4 }}>
              <input value={regAdd} onChange={(e) => setRegAdd(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') regAddDo() }}
                placeholder="https://…（添加前先测速）" spellCheck={false} />
              <button disabled={!regAdd.trim() || !!regBusy} onClick={regAddDo}>
                {regBusy ? <Activity size={11} className="animate-spin" /> : <Globe size={11} />} 测速并添加
              </button>
            </div>
          </>
        )}

        {tab === 'envs' && (
          <>
            {envs.length === 0 && <div className="sfx-hint">无运行环境 — 从「镜像」页启动</div>}
            {envs.map((en) => {
              const st = stats.get(en.ptyId)
              return (
                <div key={en.ptyId} className="hue-card">
                  <div className="hue-card-r1">
                    <span className="hue-envdot" />
                    <span className="hue-tag" title={`${en.name} (${en.cid})`}>{en.name}</span>
                    <span className="hue-size">{en.tag}</span>
                    <span className="hue-size">{fmtUp(en.started)}</span>
                  </div>
                  <div className="hue-card-r2">
                    <button className="sfx-op" title="容器内进程" onClick={() => {
                      void window.terminal.hueContainerPs(en.ptyId).then((ps) => {
                        if (!Array.isArray(ps)) { setLogLines(['✗ ' + ((ps as { error: string }).error)]); setTab('build'); return }
                        setLogLines(ps.slice(0, 12).map((p) => 'PID ' + p.pid + ' PPID ' + p.ppid + ' ' + p.stat + ' ' + p.comm + ' ' + p.args.slice(0, 40)))
                        setTab('build')
                      })
                    }}>进程</button>
                    {st ? (
                      <span className="hue-stat">
                        PID {st.procs} · CPU {st.cpuPct.toFixed(1)}% · MEM {fmtSize(st.memKB * 1024)} · R/W {fmtSize(st.readB)}/{fmtSize(st.writeB)}
                      </span>
                    ) : <span className="hue-stat">采样中…</span>}
                    <span className="hue-grow" />
                    <button className="sfx-op danger" onClick={() => stopEnv(en.ptyId, en.name)}><Square size={10} /> 停止</button>
                  </div>
                </div>
              )
            })}
          </>
        )}

        {tab === 'jobs' && (
          <>
            {jobs.length === 0 && <div className="sfx-hint">无后台任务</div>}
            {jobs.slice().reverse().map((j) => (
              <div key={j.id} className="hue-card">
                <div className="hue-card-r1">
                  <span className={`sfx-job-dir${j.running ? ' up' : ''}`}>{j.running ? '▸' : '·'}</span>
                  <span className="hue-tag" title={j.cmd}>{j.cmd}</span>
                  <span className={`hue-size${j.running ? '' : j.code === 0 ? ' ok' : ' bad'}`}>
                    {j.status}{j.code !== null ? ` (${j.code})` : ''}
                  </span>
                </div>
                <div className="hue-card-r2">
                  <span className="hue-stat">{j.image} · {j.ms > 0 ? `${(j.ms / 1000).toFixed(1)}s` : fmtUp(j.started)}</span>
                  <span className="hue-grow" />
                  <button className="sfx-op" title="查看日志" onClick={() => jobLogShow(j.id)}><ScrollText size={10} /></button>
                  {j.running && <button className="sfx-op danger" title="终止" onClick={() => jobKill(j.id)}><Ban size={10} /></button>}
                  {!j.running && <button className="sfx-op" title="删除记录" onClick={() => jobRm(j.id)}><Trash2 size={10} /></button>}
                </div>
              </div>
            ))}
          </>
        )}
        {tab === 'build' && (
          <>
            <div className="hue-sec-title">基础镜像</div>
            <select className="hue-sel" value={bf.base} onChange={(e) => setBf({ ...bf, base: e.target.value })}>
              <option value="scratch">scratch（空基础：仅 COPY）</option>
              {images.map((im) => <option key={im.tag} value={im.tag}>{im.tag}</option>)}
            </select>

            <div className="hue-sec-title">文件层（要放入镜像的文件）</div>
            {bf.files.length === 0 && <div className="sfx-hint">（未添加——「选择文件…」从设备挑选，或「添加文件」手填）</div>}
            {bf.files.map((f, fi) => (
              <div key={fi} className="hue-fm-row">
                <input className="hue-fm-src" value={f.src} placeholder="源文件"
                  onChange={(e) => { const files = [...bf.files]; files[fi] = { ...f, src: e.target.value }; setBf({ ...bf, files }) }}
                  spellCheck={false} />
                <input className="hue-fm-dst" value={f.dst} placeholder="镜像内位置 如 /usr/local/bin/"
                  onChange={(e) => { const files = [...bf.files]; files[fi] = { ...f, dst: e.target.value }; setBf({ ...bf, files }) }}
                  spellCheck={false} />
                <button className="sfx-iconbtn" title="移除" onClick={() => setBf({ ...bf, files: bf.files.filter((_, j) => j !== fi) })}><X size={10} /></button>
              </div>
            ))}
            <div className="hue-pullrow" style={{ marginTop: 4 }}>
              <button onClick={pickFileForImage}><Upload size={11} /> 选择文件…</button>
              <button onClick={() => setBf({ ...bf, files: [...bf.files, { src: '', dst: '' }] })}><Plus size={11} /> 添加文件</button>
            </div>

            <div className="hue-sec-title">环境变量（每行 KEY=VALUE）</div>
            <textarea className="hue-build-ta" rows={2} value={bf.envs}
              onChange={(e) => setBf({ ...bf, envs: e.target.value })} placeholder={'PATH=/opt/bin\nLANG=C.UTF-8'} spellCheck={false} />
            <div className="hue-sec-title">默认解释器（SHELL）</div>
            <input value={bf.shell} onChange={(e) => setBf({ ...bf, shell: e.target.value })}
              placeholder="镜像内绝对路径，如 /usr/local/bash/current/bin/bash（空 = /bin/sh，构建时自动安置为 /bin/sh）" spellCheck={false} />
            <div className="hue-sec-title">工作目录</div>
            <input value={bf.workdir} onChange={(e) => setBf({ ...bf, workdir: e.target.value })} placeholder="/app" spellCheck={false} />
            <div className="hue-sec-title">RUN 命令（每行一条）</div>
            <textarea className="hue-build-ta" rows={2} value={bf.runs}
              onChange={(e) => setBf({ ...bf, runs: e.target.value })} placeholder="echo layer-ok > marker" spellCheck={false} />

            <div className="hue-sec-title">镜像标签</div>
            <input value={bf.tag} onChange={(e) => setBf({ ...bf, tag: e.target.value })} placeholder="myapp:1.0" spellCheck={false} />

            <div className="hue-sec-title">生成 Huefile 预览</div>
            <div className="hue-build-log" style={{ height: 90 }}>
              {huefilePreview().map((ln, li) => <div key={li} className="hue-log-line">{ln}</div>)}
            </div>
            <button className="hue-build-btn" style={{ marginTop: 8 }} disabled={!bf.tag.trim() || buildRun} onClick={doBuild}>
              <Hammer size={11} /> {buildRun ? '构建中…' : '构建镜像'}
            </button>

            <div className="hue-sec-title" style={{ marginTop: 10 }}>构建 / 导入日志（流式）</div>
            <div ref={logBoxRef} className="hue-build-log" style={{ height: 140 }}>
              {logLines.length === 0 && <span className="hue-log-dim">Step 日志将在此流式显示</span>}
              {logLines.map((ln, li) => (
                <div key={li} className={'hue-log-line' + (ln.startsWith('✓') ? ' ok' : ln.startsWith('✗') ? ' bad' : ln.startsWith('▶') ? ' head' : '')}>{ln}</div>
              ))}
            </div>
          </>
        )}
      </div>
      {jobLog && (
        <div className="overlay" style={{ zIndex: 850 }} onClick={() => setJobLog(null)}>
          <div className="dialog" style={{ width: 520, maxWidth: '90vw' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <ScrollText size={13} color="var(--status-info)" />
              <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', flex: 1 }}>任务日志 · {jobLog.id}</span>
              <div className="menubar-ctrl" style={{ width: 22, height: 22 }} onClick={() => setJobLog(null)}><X size={12} /></div>
            </div>
            <div className="hue-build-log" style={{ height: '40vh' }}>
              {jobLog.text.split('\n').map((ln, i) => <div key={i} className="hue-log-line">{ln}</div>)}
            </div>
          </div>
        </div>
      )}
      {helpOpen && (
        <div className="overlay" style={{ zIndex: 820 }} onClick={() => setHelpOpen(false)}>
          <div className="dialog" style={{ minWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <HelpCircle size={16} strokeWidth={1.5} color="var(--status-info)" />
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>HUE 快速入门</span>
              <div style={{ flex: 1 }} />
              <div className="dlg-x" onClick={() => setHelpOpen(false)}><X size={13} strokeWidth={1.5} /></div>
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginBottom: 16, lineHeight: 1.5 }}>
              HUE 是用户态隔离引擎——在同一台设备上为每个任务创建独立的运行环境，互不干扰。
            </div>

            <div className="dlg-field" style={{ marginBottom: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--status-info)' }}>① 获取镜像</span>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 3 }}>
                镜像是隔离环境的文件系统模板（OCI 格式，含鸿蒙适配的二进制和库）。
                从 Registry 拉取或从 tar 文件导入。拉取的内容是分层的压缩包（tar.gz），解压后形成容器的根文件系统。
              </div>
            </div>

            <div className="dlg-field" style={{ marginBottom: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--status-info)' }}>② 启动环境</span>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 3 }}>
                镜像就绪后点「运行」——每个环境有独立的文件系统、环境变量和进程空间，
                与宿主机和其他环境完全隔离。环境出现在「运行环境」页签。
              </div>
            </div>

            <div className="dlg-field" style={{ marginBottom: 14 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--status-info)' }}>③ 使用终端</span>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 3 }}>
                环境在 PolarisTerm 终端标签页中运行（和 SSH 一样），可在隔离的文件系统里
                安装依赖、编译代码、运行测试——不影响设备本身的系统文件。
              </div>
            </div>

            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>快速操作</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
              {[
                { ref: 'python:3.12', label: '拉取 Python' },
                { ref: 'node:20', label: '拉取 Node.js' },
                { ref: 'gcc:13', label: '拉取 GCC' },
                { ref: '', label: '从 tar 导入', action: 'import' },
              ].map((m) => (
                <button key={m.ref || m.action} className="dbx-btn" onClick={() => {
                  setHelpOpen(false)
                  if (m.action === 'import') {
                    doImport()
                      } else {
                        setTab('build')
                        setPullRef(m.ref)
                        setBusy(true)
                        void window.terminal.huePull(m.ref).finally(() => {
                          setBusy(false)
                          window.setTimeout(() => void reload(), 800)
                        })
                      }
                }}>
                  {m.label} <ArrowRight size={9} />
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="dlg-btn primary" onClick={() => setHelpOpen(false)}>
                开始使用
              </button>
            </div>
          </div>
        </div>
      )}
      {ask && (
        <AskDialog ask={ask} onDone={(v) => { ask.resolve(v); setAsk(null) }} />
      )}
    </div>
  )
}
