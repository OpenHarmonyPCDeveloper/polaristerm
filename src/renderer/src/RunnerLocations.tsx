/* Runner 的两个位置，各占一行、写明在哪里（工作台右栏与设置视图共用这一份）：
   - 作业工作目录：鸿蒙电脑上在用户主目录下，作业在那里检出、编译、测试；主目录下建不出目录或写不进去时，暂时用应用数据目录里原来的位置
   - 配置、登记记录、各类凭据与日志：始终在应用数据目录（那里的权限管得住）
   每行带一个复制路径的按钮。路径原样显示，太长时折行，不截断。 */
import { useId, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { useCopyButtons } from './copyButton'
import type { RunnerLocationsView } from './runnerUi'

const DATA_LABEL = '配置、登记记录、凭据与日志'

/** 作业工作目录所在的位置，一句话 */
export function workLocationNote(loc: Pick<RunnerLocationsView, 'jobWorkInHome' | 'jobWorkFallback'>): string {
  if (loc.jobWorkFallback) return '应用数据目录 · 主目录不可写，暂用此位置'
  return loc.jobWorkInHome ? '用户主目录' : '应用数据目录'
}

/** 这两个位置的说明（设置视图里写在两行的上面） */
export function locationIntro(loc: Pick<RunnerLocationsView, 'jobWorkInHome'>): string {
  return loc.jobWorkInHome
    ? '作业在用户主目录下的工作目录中检出、编译、测试，可使用主目录中的工具链；配置、登记记录、凭据与日志保存在应用数据目录。'
    : '作业在自身工作目录中检出、编译、测试；配置、登记记录、凭据与日志保存在应用数据目录。'
}

/* 复制路径的按钮：按 Invoker Commands 写明复制的是哪个元素里的文字（不支持它的内核退回点击，见 copyButton.ts）；
   结果写在按钮旁边的提示里。按钮本身一直可以按 */
function CopyButton({ target, label }: { target: string; label: string }): JSX.Element {
  return (
    <span className="copy">
      <button type="button" className="copy-btn" {...({ command: '--copy', commandfor: target } as Record<string, string>)}
        aria-label={`复制${label}的路径`} title="复制路径">
        <Copy className="i-copy" aria-hidden="true" />
        <Check className="i-check" aria-hidden="true" />
      </button>
      <span className="tip" role="status" />
    </span>
  )
}

/* 右栏里的两行：名称 · 在哪里 [复制]，下面是路径 */
function Row({ label, note, text }: { label: string; note: ReactNode; text: string }): JSX.Element {
  const id = useId()
  return (
    <div className="loc">
      <div className="loc-k">
        <span className="loc-label">{label}</span>
        <span className="loc-note">{note}</span>
        <CopyButton target={id} label={label} />
      </div>
      <code id={id} className="loc-v">{text}</code>
    </div>
  )
}

export function LocationRows({ loc }: { loc: RunnerLocationsView }): JSX.Element {
  useCopyButtons()
  return (
    <div className="locs">
      <Row label="作业工作目录" note={workLocationNote(loc)} text={loc.jobWork} />
      <Row label={DATA_LABEL} note="应用数据目录" text={loc.data} />
    </div>
  )
}

/* 设置视图「位置」一节里的两行：左边是名称与它所在的位置，右边是路径与复制按钮（与表单的其他各行同一个排法） */
function LocationField({ label, note, text }: { label: string; note: string; text: string }): JSX.Element {
  const id = useId()
  return (
    <div className="sv-field">
      <span className="sv-lbl">{label}<span className="sv-lbl-note">{note}</span></span>
      <div className="sv-ctl">
        <div className="sv-path">
          <code id={id}>{text}</code>
          <CopyButton target={id} label={label} />
        </div>
      </div>
    </div>
  )
}

export function LocationFields({ loc }: { loc: RunnerLocationsView }): JSX.Element {
  useCopyButtons()
  return (
    <>
      <LocationField label="作业工作目录" note={workLocationNote(loc)} text={loc.jobWork} />
      <LocationField label={DATA_LABEL} note="应用数据目录" text={loc.data} />
    </>
  )
}
