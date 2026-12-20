/* Runner 界面里的对话框（登记、录入票据、确认更换控制面）都用原生 <dialog> 调 showModal()：
   工作台占满一个终端页签，输出区与设置视图都是自己滚动的容器，普通定位加层级的遮罩（.overlay）会被裁住或者压在别的层下；
   最上层里的对话框不受这些影响，按打开的先后叠放，后打开的在上面。
   遮住页面其余部分、把键盘焦点留在对话框里、Esc 关闭、关闭后把焦点还给打开它的按钮，这些都是浏览器给的。
   版式照设计稿（dev/design-runner-workspace/settings-view.html 里的 .modal）：标题一行、正文、底部一行按钮。 */

import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'

export function RunnerModal({ label, icon, onClose, width = 440, body, foot }: {
  label: string
  /** 标题前的图标（登记是一把钥匙、确认是一个警告）；没有就不占位 */
  icon?: React.ReactNode
  onClose: () => void
  width?: number
  /** 正文 */
  body: React.ReactNode
  /** 底部一行按钮（右对齐） */
  foot: React.ReactNode
}): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const uid = useId()
  useEffect(() => {
    const el = ref.current
    if (!el || el.open) return
    try { el.showModal() } catch { el.setAttribute('open', '') }
    /* 打开之后把焦点放到标了 data-autofocus 的那一个上（登记对话框是令牌的输入框，确认框是「取消」）。
       不用 React 的 autoFocus：它在挂载那一刻就移焦点，那时对话框还没有打开，焦点移不进去，结果落在关闭按钮上 */
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [])
  return (
    <dialog ref={ref} className="dr-sub" aria-labelledby={`${uid}-title`}
      /* Esc：先交给 onClose（有的对话框关之前要问一句） */
      onCancel={(e) => { e.preventDefault(); onClose() }}
      /* 点在对话框外面（落在遮罩上）：事件的目标就是对话框自己 */
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dr-box" style={{ width, maxWidth: 'calc(100vw - 32px)' }}>
        <div className="dr-head">
          {icon}
          <h2 id={`${uid}-title`}>{label}</h2>
          <button type="button" className="btn icon ghost" aria-label="关闭" onClick={onClose}><X /></button>
        </div>
        <div className="dr-body">{body}</div>
        <div className="dr-foot">{foot}</div>
      </div>
    </dialog>
  )
}
