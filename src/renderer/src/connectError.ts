/* 连接失败时，把主进程或系统返回的原始错误归成界面上一句话；归不进去的说「连接失败」。
   原文不丢：照常放进对话框的「详情」里。主进程在跳板机那一步失败时，错误以「跳板机」开头。 */

export function summarizeConnectError(raw: string): string {
  const s = raw.toLowerCase()
  const loginFailed = /authentication|permission denied|publickey|password/.test(s)
  if (s.startsWith('跳板机')) return loginFailed ? '跳板机登录失败，请检查跳板机的用户名和密码' : '跳板机连接失败，请检查跳板机的地址和网络'
  if (loginFailed) return '登录失败，请检查用户名和密码'
  if (/timed? ?out|timeout|etimedout/.test(s)) return '连接超时，请检查地址和网络'
  if (/econnrefused|refused/.test(s)) return '对方拒绝了连接，请检查端口'
  if (/enotfound|getaddrinfo|not known|eai_again|eai_noname/.test(s)) return '找不到这台主机，请检查地址'
  if (/econnreset|reset by peer|epipe/.test(s)) return '连接被对方中断，请稍后重试'
  if (/unreachable|enetwork|ehostunreach|no route to host|network is down/.test(s)) return '网络不通，请检查这台电脑的网络'
  if (/host key|fingerprint|host denied|verification failed/.test(s)) return '主机密钥核对没有通过'
  return '连接失败'
}
