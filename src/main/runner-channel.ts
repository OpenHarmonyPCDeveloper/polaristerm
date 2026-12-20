/**
 * Runner 的身份通道：主进程与内嵌 Runner 之间的一条套接字（Runner 启动时给它的 3 号描述符，协议见
 * ohpcd-runner/protocol/PROTOCOL.md §3.24）。Runner 不再把工位令牌写进文件，而是经这条通道向主进程要、
 * 把登记或续期得到的新身份交给主进程保存。
 *
 * 报文一行一个 JSON 对象，一问一答：Runner 发来 {"id":n,"op":"load"|"save"|"clear"|"ticket", ...}，
 * 主进程回 {"id":n,"ok":true,...} 或 {"id":n,"ok":false,"error":"一句话说明"}（说明里不带令牌）。
 *
 * 这里的三条规矩：
 *   - 只在收到请求之后写。Runner 把「对端发来没有对应请求的数据」当作通道已断开，会直接退出。
 *   - 按收到的顺序应答。前一个请求的处理还没完时，后面的请求排队等着。
 *   - 一行最多 64 KiB。超过这么多还没有换行，就不是 Runner 发来的报文：关掉通道。
 */
import type { Duplex } from 'stream'

export interface IdentityChannelOps {
  /** 取出保存的工位身份（原样交回）；没有返回 null */
  load(): unknown
  /** 保存工位身份（先写进保管处再返回） */
  save(identity: unknown): void
  /** 删除保存的工位身份 */
  clear(): void
  /** 取出一次性注册票据；没有返回 null */
  ticket(): string | null
}

/** 一行报文的上限（与 Runner 一致） */
export const MAX_CHANNEL_LINE = 64 * 1024

/** 通道在主进程这一端的套接字（启动子进程时多要的那条标准流） */
export type ChannelSock = Pick<Duplex, 'setEncoding' | 'on' | 'write' | 'destroy'>

export class IdentityChannel {
  /** 通道断开后记下原因：end / close / error … */
  closed = ''
  /** 收到的请求（按顺序，只记操作名） */
  readonly seen: string[] = []
  private buf = ''
  private chain: Promise<void> = Promise.resolve()
  private readonly sock: ChannelSock
  private readonly ops: IdentityChannelOps
  private readonly log: (line: string) => void

  constructor(sock: ChannelSock, ops: IdentityChannelOps, log: (line: string) => void = () => {}) {
    this.sock = sock
    this.ops = ops
    this.log = log
    sock.setEncoding('utf8')
    sock.on('data', (text: string) => this.onData(text))
    sock.on('end', () => this.markClosed('end'))
    sock.on('close', () => this.markClosed('close'))
    sock.on('error', (e: NodeJS.ErrnoException) => this.markClosed('error ' + String(e?.code || e)))
  }

  private markClosed(why: string): void {
    if (this.closed) return
    this.closed = why
    this.log('identity channel closed: ' + why)
  }

  private onData(text: string): void {
    this.buf += text
    let nl = this.buf.indexOf('\n')
    while (nl >= 0) {
      const line = this.buf.slice(0, nl)
      this.buf = this.buf.slice(nl + 1)
      /* 一行报文最多 64 KiB。超过的不会是 Runner 发来的：关掉通道 */
      if (Buffer.byteLength(line, 'utf8') > MAX_CHANNEL_LINE) {
        this.markClosed('oversize')
        this.buf = ''
        this.sock.destroy()
        return
      }
      nl = this.buf.indexOf('\n')
      if (!line.trim()) continue
      /* 排队应答：前一个请求处理完（保管处的读写结束）再处理下一个 */
      this.chain = this.chain.then(() => this.answer(line))
    }
    if (Buffer.byteLength(this.buf, 'utf8') > MAX_CHANNEL_LINE) {
      this.markClosed('oversize')
      this.buf = ''
      this.sock.destroy()
    }
  }

  private async answer(line: string): Promise<void> {
    /* 排在后面的请求轮到时通道已经关了：不去动保管处 */
    if (this.closed) return
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      this.log('identity channel: request is not JSON')
      return
    }
    if (!parsed || typeof parsed !== 'object') return
    const req = parsed as { id?: unknown; op?: unknown; identity?: unknown }
    /* 编号对不上的应答 Runner 同样当作通道断开，所以没有编号的请求不回。Runner 的编号是从 1 起的整数 */
    const id = req.id
    const hasId = typeof id === 'number' && Number.isSafeInteger(id) && id >= 1
    if (!hasId) {
      this.log('identity channel: request without an id')
      return
    }
    const op = typeof req.op === 'string' ? req.op : ''
    this.seen.push(op)
    let resp: Record<string, unknown>
    try {
      if (op === 'load') resp = { id, ok: true, identity: this.ops.load() }
      else if (op === 'save') { this.ops.save(req.identity); resp = { id, ok: true } }
      else if (op === 'clear') { this.ops.clear(); resp = { id, ok: true } }
      else if (op === 'ticket') resp = { id, ok: true, ticket: this.ops.ticket() }
      else resp = { id, ok: false, error: '不认识的操作' }
    } catch (e) {
      /* 说明文字不带内容：保管处的错误说明里只有操作名与结果码 */
      resp = { id, ok: false, error: String((e as Error)?.message || e).slice(0, 200) }
    }
    if (this.closed) return
    try {
      this.sock.write(JSON.stringify(resp) + '\n')
    } catch (e) {
      this.markClosed('write ' + String((e as NodeJS.ErrnoException)?.code || e))
    }
    this.log(`identity channel: ${op} -> ok=${String(resp.ok)}`)
  }
}
