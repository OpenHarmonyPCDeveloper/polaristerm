/* 提问类的对话框共用的外框：确认、带输入框、纯提示（Ask.tsx）、输入密码（SshConnect.tsx）、
   确认主机密钥（App.tsx）、Agent 权限（Panels.tsx）、放弃未保存的修改（SftpPanel.tsx）。
   用原生 <dialog> 调 showModal()，做法与 RunnerModal.tsx 相同：置顶、遮罩、把键盘焦点留在对话框里、
   按 Esc 关闭、关闭后把焦点还给打开它的位置，都由浏览器完成；同时打开几个时，后打开的在上面。
   点遮罩的行为分三种（规范第七节第 5 条）。Chromium 134 起才有声明式的写法（closedby），
   这里自己判断点击有没有落在对话框之外：
   close —— 纯提示、没有未保存的内容时关闭；keep —— 有未保存的输入时不关闭，在对话框里说明原因；
   none —— 授权类对话框不作应答。
   按 Esc 和右上角的关闭按钮，在所有对话框里都等同「取消」。
   对话框是在回车或空格还按着的时候打开的，这一次按键触发的点击与提交不算（见 dialogKeyGuard.ts）。
   版式照设计稿 ai-terminal/dev/ui-design/dialogs。 */

import { useEffect, useId, useRef, useState } from 'react'
import { Eye, EyeOff, X } from 'lucide-react'
import { createOpeningKeyGuard, type OpeningKeyGuard } from './dialogKeyGuard'

export type DialogWidth = 360 | 400 | 480
export type DialogDismiss = 'close' | 'keep' | 'none'

/* 整个应用共用一份：记着回车、空格是不是还按着 */
let openingKeyGuard: OpeningKeyGuard | null = null
function keyGuard(): OpeningKeyGuard {
  if (openingKeyGuard) return openingKeyGuard
  openingKeyGuard = createOpeningKeyGuard()
  const guard = openingKeyGuard
  document.addEventListener('keydown', (e) => guard.keyDown(e.key), true)
  document.addEventListener('keyup', (e) => guard.keyUp(e.key), true)
  window.addEventListener('blur', () => guard.release())
  return guard
}

export function Dialog({ title, width = 400, dismiss = 'close', unsaved = false, hint, closeLabel = '关闭', onSubmit, onClose, children }: {
  /** 标题：确认框写「动作 + 对象」，提示写出了什么事，提问写要决定的事 */
  title: string
  /** 360 纯提示与删除确认，400 带输入框，480 带指纹或请求内容 */
  width?: DialogWidth
  dismiss?: DialogDismiss
  /** 有没有未保存的输入；只在 dismiss 为 keep 时起作用 */
  unsaved?: boolean
  /** 点遮罩而没有关闭时，对话框里说明原因的一句话 */
  hint?: string
  /** 右上角关闭按钮的无障碍名称。关闭不等于取消的对话框要写明（如「关闭（不允许）」） */
  closeLabel?: string
  /** 回车和提交按钮（type="submit"）触发。「取消」、关闭按钮和文字按钮都写成普通按钮 */
  onSubmit?: () => void
  onClose: () => void
  children: React.ReactNode
}): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const hintId = useId()
  const [hintOn, setHintOn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || el.open) return
    try { el.showModal() } catch { el.setAttribute('open', '') }
    /* 打开之后把焦点放到标了 data-autofocus 的那一个上（做法与原因见 RunnerModal.tsx）；
       是输入框时连同里面的内容一起选中，直接输入即可替换 */
    const target = el.querySelector<HTMLElement>('[data-autofocus]')
    target?.focus()
    if (target instanceof HTMLInputElement) target.select()
    keyGuard().opened()
  }, [])
  const clickBackdrop = (e: React.MouseEvent<HTMLDialogElement>): void => {
    if (e.target !== e.currentTarget) return
    const r = e.currentTarget.getBoundingClientRect()
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    if (inside) return
    if (dismiss === 'none') return
    if (dismiss === 'keep' && unsaved) setHintOn(true)
    else onClose()
  }
  return (
    <dialog
      ref={ref}
      className={`dlg${width === 360 ? ' dlg--narrow' : width === 480 ? ' dlg--wide' : ''}`}
      aria-labelledby={titleId}
      /* 说明出现时由对话框带出来，焦点移进来时读屏软件会读到它 */
      aria-describedby={hint ? hintId : undefined}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={clickBackdrop}
      /* 对话框是在回车或空格还按着的时候打开的：这一次按键触发的点击不算（键盘触发的点击 detail 为 0） */
      onClickCapture={(e) => { if (e.detail === 0 && keyGuard().blocks()) { e.preventDefault(); e.stopPropagation() } }}
      onInput={() => setHintOn(false)}
      /* 输入法正在输入时按回车不提交 */
      onKeyDown={(e) => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault() }}
    >
      <form className="dlg-form" onSubmit={(e) => { e.preventDefault(); if (keyGuard().blocks()) return; onSubmit?.() }}>
        <div className="dlg-head">
          <h2 className="dlg-title" id={titleId}>{title}</h2>
          <button type="button" className="dlg-close" aria-label={closeLabel} onClick={onClose}><X size={16} strokeWidth={1.5} /></button>
        </div>
        {children}
        {hint && <p id={hintId} className={`dlg-hint${hintOn ? ' is-on' : ''}`}>{hint}</p>}
      </form>
    </dialog>
  )
}

/* 原始的错误信息：默认收起，点「详情」才展开（规范第八节第 3 条） */
export function ErrorDetail({ detail }: { detail: string }): JSX.Element | null {
  if (!detail) return null
  return (
    <details className="dlg-more">
      <summary>详情</summary>
      <pre>{detail}</pre>
    </details>
  )
}

/* 对话框里的失败提示：一句话说明该怎么办，原始的错误信息收在「详情」里 */
export function DialogError({ summary, detail }: { summary: string; detail?: string }): JSX.Element {
  return (
    <div className="dlg-status dlg-status--danger" role="alert">
      <div>
        {summary}
        {detail && detail !== summary && <ErrorDetail detail={detail} />}
      </div>
    </div>
  )
}

/* 带显示、隐藏按钮的密码输入框。id 用来和外面的名称（label）对应，name 是它的无障碍名称 */
export function PasswordInput({ id, name, value, onChange, invalid, inputRef, describedBy }: {
  id: string
  name: string
  value: string
  onChange: (value: string) => void
  invalid?: boolean
  inputRef?: React.RefObject<HTMLInputElement>
  describedBy?: string
}): JSX.Element {
  const [show, setShow] = useState(false)
  return (
    <div className="dlg-input-wrap">
      <input
        ref={inputRef}
        id={id}
        className="dlg-input"
        type={show ? 'text' : 'password'}
        aria-label={name}
        aria-invalid={!!invalid}
        aria-describedby={describedBy}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-autofocus="true"
      />
      <button type="button" className="dlg-eye" aria-label={show ? '隐藏密码' : '显示密码'} aria-pressed={show}
        onClick={() => setShow((v) => !v)}>
        {show ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
      </button>
    </div>
  )
}
