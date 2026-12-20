/* 删除档案的确认框正文（App.tsx 的 deleteProfile 调用）。
   随档案删除的凭证有哪几样，按 vault 里的实际情况写：密码、密钥口令、FTP 密码；
   有别的档案把它作为跳板机时一并说明 */

export interface ProfileSecretKinds {
  password: boolean
  keyPassphrase: boolean
  ftp: boolean
}

const SECRET_NAMES: Array<[keyof ProfileSecretKinds, string]> = [
  ['password', '密码'],
  ['keyPassphrase', '密钥口令'],
  ['ftp', 'FTP 密码'],
]

/* 英文开头的名称前后留一个空格（如「 FTP 密码」），与界面里其余的文字一致 */
function spaced(name: string): string {
  return /^[A-Za-z]/.test(name) ? ` ${name}` : name
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.map(spaced).join('')
  return `${names.slice(0, -1).join('、')}和${spaced(names[names.length - 1])}`
}

/** kinds：这个档案存了哪几样凭证；usedAsJumpBy：有几个别的档案把它作为跳板机 */
export function deleteProfileBody(kinds: ProfileSecretKinds, usedAsJumpBy: number): string {
  const names = SECRET_NAMES.filter(([k]) => kinds[k]).map(([, name]) => name)
  let body = names.length === 0
    ? '档案删除后无法恢复。'
    : `档案里保存的${joinNames(names)}${names.length > 1 ? `（${names.length} 项）` : ''}会一起删除，删除后无法恢复。`
  if (usedAsJumpBy > 0) body += `另有 ${usedAsJumpBy} 个档案把它作为跳板机，删除后这些档案不再经过跳板机连接。`
  return body
}
