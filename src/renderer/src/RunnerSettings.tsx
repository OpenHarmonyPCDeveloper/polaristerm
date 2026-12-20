/* 设置窗口 →「OHPCD Runner」分区：Runner 现在是一个占满终端页签的工作台（RunnerWorkspace），状态、输出、事件、日志
   与设置都在那里（设置是与另外三个视图并排的第四个视图）；设置窗口里这一项只留下入口与一眼能看到的现状。
   任务来源两种，同一时间只运行一个 Runner：控制面（登记为控制面的工位，领控制面派的任务）、
   GitHub 仓库（作为 GitHub Actions 的自托管 runner 直接接入一个仓库）。 */

import { ExternalLink, Settings2 } from 'lucide-react'
import { useRunnerStatus, pillOf, isolationLabel, fmtTime, exitText, type RunnerStatusView } from './runnerUi'

/* labelStyle / ctrlStyle：个别行要改两栏的排法时用。缺省时右侧一栏不换行、不收缩，宽度由里面的内容决定 */
function Row({ label, hint, children, top, labelStyle, ctrlStyle }: {
  label: string; hint?: string; children: React.ReactNode; top?: boolean
  labelStyle?: React.CSSProperties; ctrlStyle?: React.CSSProperties
}): JSX.Element {
  return (
    <div className="set-row" style={top ? { alignItems: 'flex-start' } : undefined}>
      <div className="set-label" style={labelStyle}>
        <div>{label}</div>
        {hint && <div className="set-hint">{hint}</div>}
      </div>
      <div className="set-ctrl" style={ctrlStyle}>{children}</div>
    </div>
  )
}

/** 状态一行的说明文字（导出给 dev/runner-settings.test.mjs 核对两种来源各怎么说） */
export function oneLine(s: RunnerStatusView | null): string {
  if (!s) return '正在读取状态…'
  const gh = s.config?.source === 'github'
  if (gh) return s.github?.registered
    ? `已登记为「${s.config?.github?.name || s.github?.suggestedName}」${s.github.jobName ? `，正在执行「${s.github.jobName}」` : ''}`
    : '尚未登记 · 登记后启动'
  if (s.workerId) return `已登记到控制面 · 工位编号 ${s.workerId.slice(0, 8)}${s.runningTasks.length ? ` · ${s.runningTasks.length} 个任务执行中` : ''}`
  return s.config?.url ? '已配置控制面地址，尚未登记' : '尚未配置控制面地址'
}

export default function RunnerSettings({ onOpenRunner }: { onOpenRunner?: (opts?: { settings?: boolean }) => void }): JSX.Element {
  const { status: s } = useRunnerStatus()
  const pill = pillOf(s)
  const open = (settings?: boolean): void => { onOpenRunner?.({ settings }) }
  return (
    <>
      <Row label="状态" hint="内嵌的 OHPCD Runner，状态、输出、事件与日志见 Runner 页签">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{oneLine(s)}</span>
          <span style={{ fontSize: 11, color: 'var(--status-success)', fontWeight: 500 }}>● {pill.label}</span>
        </div>
      </Row>

      <Row label="版本与工位">
        <span className="set-value" style={{ fontFamily: 'var(--font-mono)' }}>
          {s?.version || '—'}
          {s?.config?.source === 'github'
            ? ` · ${s.config.github?.name || s?.github?.suggestedName || ''}`
            : `${s?.effectiveHostname || s?.config?.hostname ? ` · ${s.effectiveHostname || s.config?.hostname}` : ''}`}
          {s?.isolation ? ` · ${isolationLabel(s.isolation)}` : ''}
        </span>
      </Row>

      <Row label="最近一次运行">
        <span className="set-value" style={{ fontFamily: 'var(--font-mono)' }}>
          {s?.lastExit ? `${exitText(s.lastExit)} · ${fmtTime(s.lastExit.at)}` : '—'}
          {s?.restarts ? ` · 重启 ${s.restarts} 次` : ''}
        </span>
      </Row>

      <Row label="工作台" hint="打开 Runner 页签，查看当前作业、输出、事件、日志与设置">
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="dbx-btn primary" onClick={() => open()}><ExternalLink size={10} /> 打开 Runner 工作台</button>
          <button className="dbx-btn" onClick={() => open(true)}><Settings2 size={10} /> Runner 设置</button>
        </div>
      </Row>
    </>
  )
}
