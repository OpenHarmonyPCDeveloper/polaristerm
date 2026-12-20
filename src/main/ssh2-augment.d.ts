/**
 * 对 `ssh2` 的模块扩充：给 `Connection` 补上服务端 `direct-tcpip`、`tcpip-forward`
 * 两个事件的监听写法，并补上连接选项 `compress`；`@types/ssh2` 里没有这三项声明。
 */
export {}

declare module 'ssh2' {
  interface Connection {
    on(event: 'direct-tcpip', listener: (accept: () => ServerChannel, reject: (reason?: string) => void, info: TcpipRequestInfo) => void): this
    on(event: 'tcpip-forward', listener: (accept: () => import('net').Server, reject: (reason?: string) => void, info: { addr: string; port: number }) => void): this
  }
  interface ConnectConfig {
    compress?: boolean
  }
}
