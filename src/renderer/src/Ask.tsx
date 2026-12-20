/* 应用里的确认、带输入框和纯提示对话框（替代原生 confirm/prompt——原生弹窗阻塞渲染线程、
   e2e 无法驱动、且与应用设计体系不一致）。外壳、文件传输面板、会话管理等共用。
   外框是共用的 Dialog（原生 <dialog>），版式与行为照设计稿 ai-terminal/dev/ui-design/dialogs：
   纯提示只有标题、一句说明和「知道了」，没有输入框；确认框的标题写「动作 + 对象」，正文写后果，
   删除类确认框打开后焦点先落在「取消」；带输入框的对话框里名称为空不能提交，有没保存的输入时点遮罩不关闭；
   出错时原始的错误信息收在「详情」里。 */

import { useId, useRef, useState } from 'react'
import { Dialog, ErrorDetail } from './Dialog'

export interface AskState {
  /** confirm：确认一件事；input：请用户填一项；notice：纯提示 */
  kind: 'confirm' | 'input' | 'notice'
  title: string
  /** 标题下面的一句说明：确认框写后果，提示写该怎么办 */
  body?: string
  /** 原始的错误信息，收在「详情」里 */
  detail?: string
  /** 纯提示带重试时重试按钮上的字；不写时只有一个按钮 */
  retryText?: string
  value: string
  /** 输入框的名称（如「名称」）；不写时只有标题 */
  label?: string
  danger: boolean
  okText: string
  resolve: (v: string | boolean | null) => void
}

export function AskDialog({ ask, onDone }: { ask: AskState; onDone: (v: string | boolean | null) => void }): JSX.Element {
  const [val, setVal] = useState(ask.value)
  const [invalid, setInvalid] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const uid = useId()
  const errorId = `${uid}-error`
  const cancel = (): void => onDone(null)
  if (ask.kind === 'notice') {
    return (
      <Dialog title={ask.title} width={360} onClose={cancel} onSubmit={() => onDone(true)}>
        <div className="dlg-body">
          {ask.body && <p className="dlg-text dlg-text--secondary">{ask.body}</p>}
          {ask.detail && <ErrorDetail detail={ask.detail} />}
        </div>
        <div className="dlg-actions">
          {/* 带重试时：「关闭」在左，焦点先落在「重试」上 */}
          {ask.retryText
            ? <button className="dlg-btn" type="button" onClick={cancel}>关闭</button>
            : null}
          <button className="dlg-btn primary" type="submit" data-autofocus="true">{ask.retryText || ask.okText}</button>
        </div>
      </Dialog>
    )
  }
  if (ask.kind === 'confirm') {
    return (
      <Dialog title={ask.title} width={360} onClose={cancel} onSubmit={() => onDone(true)}>
        <div className="dlg-body">
          {ask.body && <p className="dlg-text dlg-text--secondary">{ask.body}</p>}
        </div>
        <div className="dlg-actions">
          {/* 删除类的确认框，焦点先落在「取消」 */}
          <button className="dlg-btn" type="button" onClick={cancel} data-autofocus={ask.danger ? 'true' : undefined}>取消</button>
          <button className={`dlg-btn primary${ask.danger ? ' danger' : ''}`} type="submit" data-autofocus={ask.danger ? undefined : 'true'}>{ask.okText}</button>
        </div>
      </Dialog>
    )
  }
  const name = ask.label ?? '内容'
  const submit = (): void => {
    if (val.trim() === '') { setInvalid(true); inputRef.current?.focus(); return }
    onDone(val)
  }
  return (
    <Dialog title={ask.title} width={400} dismiss="keep" unsaved={val !== ask.value}
      hint={`${name}还没有保存，对话框保持打开。要放弃请点「取消」。`}
      onClose={cancel} onSubmit={submit}>
      <div className="dlg-body">
        {ask.body && <p className="dlg-text dlg-text--secondary">{ask.body}</p>}
        <div className="dlg-field">
          {ask.label && <label className="dlg-label" htmlFor={`${uid}-input`}>{ask.label}</label>}
          <input
            ref={inputRef}
            id={`${uid}-input`}
            className="dlg-input"
            aria-label={ask.label ?? ask.title}
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            autoComplete="off"
            spellCheck={false}
            value={val}
            onChange={(e) => { setVal(e.target.value); setInvalid(false) }}
            /* 离开输入框时才提示错误，输入过程中不提示 */
            onBlur={() => { if (val.trim() === '' && val !== ask.value) setInvalid(true) }}
            data-autofocus="true"
          />
          {invalid && <p className="dlg-error" id={errorId} role="alert">{ask.label ? `请输入${ask.label}` : '不能为空'}</p>}
        </div>
      </div>
      <div className="dlg-actions">
        <button className="dlg-btn" type="button" onClick={cancel}>取消</button>
        <button className="dlg-btn primary" type="submit">{ask.okText}</button>
      </div>
    </Dialog>
  )
}

/* Promise 化 helper：setAsk 包装（SftpPanel 式用法） */
export type AskSetter = (a: AskState | null) => void

export interface AskConfirmOptions {
  /** 动作 + 对象，如「删除档案「生产服务器」？」 */
  title: string
  /** 后果，如「档案里保存的密码会一起删除，删除后无法恢复。」 */
  body?: string
  danger?: boolean
  okText?: string
}

export interface AskInputOptions {
  /** 要做的事，如「重命名会话」 */
  title: string
  /** 输入框的名称，如「名称」 */
  label?: string
  body?: string
  value?: string
}

export interface AskNoticeOptions {
  /** 出了什么事，如「串口连接失败」 */
  title: string
  /** 该怎么办 */
  body?: string
  /** 原始的错误信息，收在「详情」里 */
  detail?: string
  okText?: string
  /** 写了就多一个「关闭」按钮，主按钮改成这个字（如「重试」）；点它时返回 true */
  retryText?: string
}

/* okText 缺省按 danger 兜底（删除/确定）——非删除语义的危险确认必须显式传动词
   （关闭/断开/停止…），否则红钮文案与动作不符（SSH 关窗显示"删除"的教训） */
export function askConfirm(setAsk: AskSetter, ask: AskConfirmOptions | string, danger = true, okText = ''): Promise<boolean> {
  const o: { title: string; body?: string; danger?: boolean; okText?: string } =
    typeof ask === 'string' ? { title: ask, danger, okText } : { danger: true, okText: '', ...ask }
  const d = o.danger ?? true
  return new Promise((resolve) => setAsk({ kind: 'confirm', title: o.title, body: o.body, value: '', danger: d, okText: o.okText || (d ? '删除' : '确定'), resolve: (v) => resolve(v === true) }))
}

export function askInput(setAsk: AskSetter, ask: AskInputOptions | string, def = ''): Promise<string | null> {
  const o: AskInputOptions = typeof ask === 'string' ? { title: ask, value: def } : ask
  return new Promise((resolve) => setAsk({ kind: 'input', title: o.title, body: o.body, label: o.label, value: o.value ?? '', danger: false, okText: '确定', resolve: (v) => resolve(typeof v === 'string' ? v : null) }))
}

export function askNotice(setAsk: AskSetter, ask: AskNoticeOptions): Promise<boolean> {
  return new Promise((resolve) => setAsk({ kind: 'notice', title: ask.title, body: ask.body, detail: ask.detail, retryText: ask.retryText, value: '', danger: false, okText: ask.okText || '知道了', resolve: (v) => resolve(v === true) }))
}
