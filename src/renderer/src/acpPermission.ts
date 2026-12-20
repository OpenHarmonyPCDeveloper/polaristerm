/* Agent 权限请求的应答选项怎么归类（界面见 AcpPermissionDialog.tsx）。
   Agent 每次请求都附上一组应答选项，每个选项有一个编号、一句显示的文字和一个种类
   （allow_once 允许一次、allow_always 总是允许、reject_once 拒绝一次、reject_always 总是拒绝）。
   界面把它们归成「拒绝」「允许」两组；归不进去的选项照 Agent 给的样子单独列出。 */

export interface PermissionOption { id: string; name: string; kind?: string }

/** Agent 这项请求的内容：标题、种类（execute、read、edit…）、输入的内容，以及所在会话的工作目录 */
export interface PermissionDetail { title?: string; kind?: string; content?: string; cwd?: string }

export interface PermissionChoices {
  allow?: { once?: string; always?: string }
  reject?: { once?: string; always?: string }
  /** 归不进「允许」「拒绝」的选项 */
  other: PermissionOption[]
}

/* 选项没写种类时按编号判断：内置的演示 Agent 发的是 allow-once、allow-always、reject-once、reject-always */
function kindOf(o: PermissionOption): string {
  if (o.kind) return o.kind.toLowerCase()
  const id = o.id.toLowerCase()
  if (/^(allow|approve)/.test(id)) return /always/.test(id) ? 'allow_always' : 'allow_once'
  if (/^(reject|deny|block)/.test(id)) return /always/.test(id) ? 'reject_always' : 'reject_once'
  return ''
}

export function groupPermissionOptions(options: PermissionOption[]): PermissionChoices {
  const out: PermissionChoices = { other: [] }
  for (const o of options) {
    const kind = kindOf(o)
    if (kind === 'allow_once' || kind === 'allow_always') {
      out.allow ??= {}
      if (kind === 'allow_always') out.allow.always ??= o.id
      else out.allow.once ??= o.id
    } else if (kind === 'reject_once' || kind === 'reject_always') {
      out.reject ??= {}
      if (kind === 'reject_always') out.reject.always ??= o.id
      else out.reject.once ??= o.id
    } else {
      out.other.push(o)
    }
  }
  return out
}

/* 「允许」和「拒绝」两边都有「总是」的选项时，「本次会话不再询问」才对两种选择都成立 */
export function canRememberChoice(choices: PermissionChoices): boolean {
  return !!(choices.allow?.always && choices.reject?.always)
}

/* 执行命令写成「执行命令」，其余（读文件、改文件……）写成「执行操作」 */
export function permissionTitle(toolKind: string | undefined): string {
  return !toolKind || toolKind === 'execute' ? '允许 Agent 执行命令？' : '允许 Agent 执行操作？'
}

/* 用户选「允许」或「拒绝」时应答的选项编号；Agent 没给这一组的选项时返回 undefined */
export function answerOptionId(choices: PermissionChoices, allow: boolean, remember: boolean): string | undefined {
  const group = allow ? choices.allow : choices.reject
  if (!group) return undefined
  if (remember && canRememberChoice(choices)) return group.always
  return group.once ?? group.always
}
