/* SSH 连接请求：发起一次连接并处理它的结果。写成不依赖界面状态的函数，应用外壳和测试都用它。 */

export interface SshCreateOptions {
  host: string
  port: number
  username: string
  password: string
  keyName?: string
  keyPassphrase?: string
  cols: number
  rows: number
  keepaliveInterval?: number
  jump?: { host: string; port: number; username: string; password: string }
}

export interface SshCreateResult {
  id: number
  shell: string
}

/* 发起连接与关闭会话这两个调用（主进程经预加载层提供的接口里用到的两个） */
export interface SshBridge {
  sshCreate(opts: SshCreateOptions): Promise<SshCreateResult>
  kill(id: number): unknown
}

/* 这次连接在等待结果期间被取消了 */
export class SshAttemptWithdrawn extends Error {
  constructor() {
    super('连接已取消')
    this.name = 'SshAttemptWithdrawn'
  }
}

/**
 * 发起一次 SSH 连接并返回主进程登记的会话。
 * live() 在等待结果期间变为 false，说明用户已经取消了这次连接：主进程在返回结果之前已经登记了会话，
 * 所以结果一到就把它关闭，然后抛出 SshAttemptWithdrawn。
 * 主进程连接失败时返回的编号小于 0，shell 里是失败原因：抛出一个带这个原因的错误。
 */
export async function requestSsh(bridge: SshBridge, opts: SshCreateOptions, live: () => boolean): Promise<SshCreateResult> {
  const result = await bridge.sshCreate(opts)
  if (!live()) {
    if (result.id >= 0) {
      try {
        bridge.kill(result.id)
      } catch {
        /* 会话可能已经结束 */
      }
    }
    throw new SshAttemptWithdrawn()
  }
  if (result.id < 0) throw new Error(result.shell || '连接失败')
  return result
}

/* 密码或密钥名称至少填了一个，才能发起连接 */
export function canConnectSsh(password: string, keyName?: string): boolean {
  return password.length > 0 || (keyName?.trim().length ?? 0) > 0
}
