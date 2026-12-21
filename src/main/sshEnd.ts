/* SSH 会话结束之后怎么办。写成不依赖连接库的函数，主进程（ssh.ts）和测试都用它。
   自动重连只针对「连上过之后断线」（规范里的断线重连）：
   - 远程的终端自己退出了（exit、Ctrl+D）：会话结束，不重连。连接没有断，重连只会再开一个终端；
   - 第一次连接没有连上（密码不对、主机密钥没有确认、网络不通）：失败已经交给了发起连接的一方，不重连。
     曾经把这样的失败也当成断线去重连：密码输错一次，服务器在几十秒里收到 6 次失败的登录；
     主机密钥框被取消之后又弹出 5 次；
   - 重连的尝试没有连上：交给重连的流程，按间隔接着试，次数用完就放弃；
   - 用户关掉了页签：会话结束。 */

import type { ConnectOpts, SshSession } from './ssh'

export interface SshEndFacts {
  /** 这次连接连上过（远程已经开出了终端，或者只作文件传输的连接已经就绪） */
  connected: boolean
  /** 远程的终端报告了退出状态，不是被信号结束的 */
  exited: boolean
  /** 用户关掉了页签，或者已经放弃重连 */
  stopped: boolean
  /** 这是一次重连的尝试，不是第一次连接 */
  retry: boolean
}

/** reconnect：交给重连的流程（次数用完时它会放弃并报告失败）；end：报告会话结束；nothing：什么都不做 */
export type SshEndAction = 'reconnect' | 'end' | 'nothing'

export function sshEndAction(f: SshEndFacts): SshEndAction {
  if (f.stopped) return 'end'
  if (!f.connected) return f.retry ? 'reconnect' : 'nothing'
  if (f.exited) return 'end'
  return 'reconnect'
}

/** 重连的一次尝试用的连接选项（ssh.ts 的 reconnectNow 调用）。
    主机、端口、认证方式照原来的连接；结束、数据、状态三个回调都用被替换的那次连接上的；重连的记录沿用，试过的次数才会累加。
    状态回调必须一起带上：最初那份连接选项里的状态回调发出去的是主机名，页面只认会话编号。
    漏掉它时，重连的尝试沿用最初那一份，后面的「重连中」「已重连」页面都收不到，状态栏一直留着上一次的状态 */
export function reconnectOptions(
  origin: ConnectOpts,
  from: SshSession,
  rc: NonNullable<SshSession['reconnect']>
): ConnectOpts {
  return { ...origin, onEnd: from.onEnd, onData: from.onData, onStatus: from.onStatus, reconnectState: rc }
}
