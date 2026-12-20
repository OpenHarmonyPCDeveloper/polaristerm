/**
 * 两个不带类型定义的依赖的声明：`pg`（只有 db-bridge.ts 用到的 Client）和 `zmodem.js`
 * （只有 ssh.ts 用到的 Sentry）。这个文件没有顶层的 import 或 export，所以是环境声明。
 */
declare module 'pg' {
  class Client {
    constructor(config?: Record<string, unknown>)
    connect(): Promise<void>
    query(sql: string): Promise<{ rows: unknown[]; fields: Array<{ name: string }>; rowCount: number | null }>
    end(): Promise<void>
  }
  export { Client }
}

declare module 'zmodem.js' {
  const Zmodem: {
    Sentry: new (cfg: {
      to_terminal(octets: number[]): void
      sender(octets: number[]): void
      on_retract(): void
      on_detect(detection: { confirm: () => unknown; get_session_role: () => string }): void
    }) => { consume(input: Uint8Array): void }
  }
  export default Zmodem
}
