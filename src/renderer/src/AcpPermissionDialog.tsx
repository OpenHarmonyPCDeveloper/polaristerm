/* Agent 权限框（规范第七节第 14 条；版式照设计稿 ai-terminal/dev/ui-design/dialogs 的 permission）。
   显示 Agent 要执行的内容和所在的工作目录，用户在「拒绝」「允许」里选一个；
   两边都有「总是」的选项时多一个「本次会话不再询问」，勾上后这次的选择在本次会话里一直有效。
   按 Esc 和右上角的关闭按钮都按「拒绝」应答；点遮罩不作应答——应答只来自用户点的那个按钮。 */

import { useId, useState } from 'react'
import { Dialog } from './Dialog'
import { answerOptionId, canRememberChoice, groupPermissionOptions, permissionTitle, type PermissionDetail, type PermissionOption } from './acpPermission'

export function AcpPermissionDialog({ detail, options, onAnswer }: {
  detail?: PermissionDetail
  options: PermissionOption[]
  /** 用户作出的应答：Agent 给的选项编号 */
  onAnswer: (optionId: string) => void
}): JSX.Element | null {
  const [remember, setRemember] = useState(false)
  const uid = useId()
  const choices = groupPermissionOptions(options)
  const canRemember = canRememberChoice(choices)
  /* Agent 没有给出任何能应答的选项时，这个对话框无从应答，不显示 */
  if (options.length === 0) return null
  /* 「拒绝」。Agent 没有给出拒绝类的选项时，关闭对话框不作应答，请求留给用户点列出的选项 */
  const reject = (): void => {
    const id = answerOptionId(choices, false, remember)
    if (id !== undefined) onAnswer(id)
  }
  const allow = (): void => {
    const id = answerOptionId(choices, true, remember)
    if (id !== undefined) onAnswer(id)
  }
  return (
    <Dialog title={permissionTitle(detail?.kind)} width={480} dismiss="none" closeLabel="关闭（不允许）"
      onClose={reject} onSubmit={allow}>
      <div className="dlg-body">
        <p className="dlg-text">Agent 请求在你的电脑上执行：</p>
        {detail?.title && <p className="dlg-text--secondary">{detail.title}</p>}
        {detail?.content
          ? <code className="dlg-code">{detail.content}</code>
          : !detail?.title && <p className="dlg-text--secondary">Agent 没有说明要执行的内容。</p>}
        {detail?.cwd && <p className="dlg-target">工作目录 {detail.cwd}</p>}
      </div>
      <div className="dlg-actions">
        {canRemember && (
          <label className="dlg-check" htmlFor={`${uid}-remember`}>
            <input id={`${uid}-remember`} type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            本次会话不再询问
          </label>
        )}
        <button className="dlg-btn" type="button" onClick={reject} data-autofocus="true">拒绝</button>
        {choices.other.map((o) => (
          <button key={o.id} className="dlg-btn" type="button" onClick={() => onAnswer(o.id)}>{o.name}</button>
        ))}
        {choices.allow && <button className="dlg-btn primary" type="submit">允许</button>}
      </div>
    </Dialog>
  )
}
