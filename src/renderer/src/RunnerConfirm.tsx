/* Runner 专用确认框。它从 Runner 工作台的设置视图里弹出来；通用的 AskDialog 是普通定位加层级的遮罩，
   在工作台所在的页签里会被输出区（自己滚动的容器）裁住或者压在别的层下，所以这里用原生 <dialog>（见 RunnerModal）。
   版式照设计稿里「更换控制面」的确认框（dev/design-runner-workspace/settings-view.html 的 #dlg-confirm）。
   默认焦点放在「取消」上：直接按回车不应更换控制面。 */

import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { RunnerModal } from './RunnerModal'

export interface RunnerConfirmAsk { from: string; to: string }

interface Pending extends RunnerConfirmAsk { resolve: (v: boolean) => void }

export function RunnerConfirmDialog({ ask, onDone }: { ask: RunnerConfirmAsk; onDone: (v: boolean) => void }): JSX.Element {
  return (
    <RunnerModal label="更换控制面" onClose={() => onDone(false)} icon={<AlertTriangle className="dr-ico" aria-hidden="true" />}
      body={<>
        <p className="dr-hint">
          这台设备上已有 Runner 的登记。更换地址后，原登记和还没有用掉的票据都会被清除（清不掉时 Runner 不会启动），
          工位令牌不会被发往新地址；之后需要用新控制面签发的票据重新登记。
        </p>
        <div className="dr-addr">
          <div><span>当前地址　</span>{ask.from || '（未记录）'}</div>
          <div><span>新地址　　</span>{ask.to}</div>
        </div>
      </>}
      foot={<>
        <button type="button" className="btn" data-autofocus onClick={() => onDone(false)}>取消</button>
        <button type="button" className="btn primary" onClick={() => onDone(true)}>确认更换</button>
      </>} />
  )
}

/** ask() 弹出确认框并等用户选择；dialog 渲染在调用它的组件里 */
export function useRunnerConfirm(): { dialog: JSX.Element | null; ask: (c: RunnerConfirmAsk) => Promise<boolean> } {
  const [pending, setPending] = useState<Pending | null>(null)
  const ask = (c: RunnerConfirmAsk): Promise<boolean> => new Promise<boolean>((resolve) => setPending({ ...c, resolve }))
  const dialog = pending
    ? <RunnerConfirmDialog ask={pending} onDone={(v) => { pending.resolve(v); setPending(null) }} />
    : null
  return { dialog, ask }
}
