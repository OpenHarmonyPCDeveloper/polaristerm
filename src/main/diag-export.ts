/**
 * diag-export — 诊断包导出 (W54)。
 *
 * 用户报告问题时一键收集: 会话日志 / 调试日志 / 会话列表。脱敏默认开启（规则在 diag-scrub.ts）。
 * 产物: userData/diag/diag-<yyyyMMdd-HHmmss>.json — 单文件自包含
 * (manifest + 各节内容), 免 zip 依赖, 用户可直接分享给支持人员。
 *
 * 脱敏规则(设计稿 W54, 规则实现见 diag-scrub.ts):
 *   - IPv4 → *.*.*.<末段> (保留末段便于定位网段)
 *   - SHA/指纹类 hex(>=32 位连续) → 前 8 位 + …
 *   - token / password / ticket / authorization 的值 → ***
 * sessions.json 本身不含密码(vault 单独加密), 但主机名/IP 仍参与脱敏。
 */
import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'
import { ptyDebugLog } from './pty'
import { scrubText } from './diag-scrub'

export interface DiagOptions {
  logs?: boolean   // session-logs/
  debug?: boolean  // pty-debug.log
  sess?: boolean   // sessions.json
  /** 脱敏。缺省开启；只有明确传 false 才导出原文 */
  scrub?: boolean
}

export interface DiagResult {
  ok: boolean
  file?: string
  bytes?: number
  error?: string
}

const MAX_SECTION_BYTES = 256 * 1024  // 单节截断上限, 防诊断包爆炸

/** 读一节内容。超过上限时截断：日志是追加写的，最近的内容在末尾，所以日志保留末尾（from='end'），
    结构化文件保留开头 */
function readCapped(file: string, from: 'start' | 'end' = 'start'): { source: string; content: string; truncated: boolean } {
  const size = fs.statSync(file).size
  const truncated = size > MAX_SECTION_BYTES
  const start = truncated && from === 'end' ? size - MAX_SECTION_BYTES : 0
  const len = size - start
  const buf = Buffer.alloc(len)
  if (len > 0) {
    const fd = fs.openSync(file, 'r')
    try {
      fs.readSync(fd, buf, 0, len, start)
    } finally {
      fs.closeSync(fd)
    }
  }
  return { source: file, content: buf.toString('utf8'), truncated }
}

export function diagExport(opts: DiagOptions): DiagResult {
  try {
    const userData = app.getPath('userData')
    const sections: Array<Record<string, unknown>> = []

    if (opts.logs) {
      const dir = path.join(userData, 'session-logs')
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir).filter((f) => f.endsWith('.log')).sort()
        for (const f of files.slice(-20)) {  // 最近 20 个, 旧日志参考价值低
          try {
            sections.push({ kind: 'session-log', ...readCapped(path.join(dir, f), 'end') })
          } catch { /* unreadable — skip */ }
        }
      }
    }

    if (opts.debug) {
      const dbg = path.join(os.tmpdir(), 'pty-debug.log')
      if (fs.existsSync(dbg)) {
        sections.push({ kind: 'debug-log', ...readCapped(dbg, 'end') })
      }
    }

    if (opts.sess) {
      const sf = path.join(userData, 'sessions.json')
      if (fs.existsSync(sf)) {
        sections.push({ kind: 'sessions', ...readCapped(sf) })
      }
    }

    const scrub = opts.scrub !== false
    if (scrub) {
      for (const sec of sections) {
        if (typeof sec.content === 'string') sec.content = scrubText(sec.content)
      }
    }

    const ts = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    const stamp =
      ts.getFullYear() + pad(ts.getMonth() + 1) + pad(ts.getDate()) + '-' +
      pad(ts.getHours()) + pad(ts.getMinutes()) + pad(ts.getSeconds())
    const outDir = path.join(userData, 'diag')
    fs.mkdirSync(outDir, { recursive: true })
    const bundle = {
      manifest: {
        app: 'PolarisTerm',
        exportedAt: ts.toISOString(),
        platform: `ohos/${os.arch()}`,
        node: process.version,
        options: opts,
        sections: sections.length,
        scrubbed: scrub
      },
      sections
    }
    const file = path.join(outDir, `diag-${stamp}.json`)
    const text = JSON.stringify(bundle, null, 2) + '\n'
    fs.writeFileSync(file, text, 'utf8')
    ptyDebugLog('diag', `export file=${path.basename(file)} sections=${sections.length} scrub=${scrub}`)
    return { ok: true, file: path.basename(file), bytes: Buffer.byteLength(text) }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}
