/**
 * 诊断导出的脱敏规则（diag-export.ts 用）。不依赖 Electron，可以直接用 node 跑测试
 * （dev/diag-scrub.test.mjs）。
 *
 *   - IPv4 → *.*.*.<末段>（保留末段便于定位网段）
 *   - SHA / 指纹类长十六进制串 → 前 8 位 + …
 *   - token / password / ticket / authorization 这类键后面的值 → ***
 *   - HTTP 认证头里的 Bearer / Basic <凭据> → Bearer ***
 */

/** 「键 = 值」：token=…、password: …、"ticket": "…"，以及日志里转义过的 JSON（\"token\":\"…\"） */
const SECRET_KEY_RE = /([\w-]*(?:token|password|passwd|secret|ticket|authorization|api[_-]?key|private[_-]?key)[\w-]*)((?:\\?["'])?\s*[=:]\s*)(\\?"(?:[^"\\]|\\.)*?\\?"|'[^']*'|\S+)/gi
const AUTH_SCHEME_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi

/** 值带引号时把引号留下来：遮掉之后那一行仍然是合法的 JSON */
function maskValue(_m: string, key: string, sep: string, value: string): string {
  const dq = /^(\\?)"/.exec(value)
  if (dq && value.endsWith(dq[1] + '"') && value.length > 2 * (dq[1].length + 1)) return `${key}${sep}${dq[1]}"***${dq[1]}"`
  if (value.length > 2 && value[0] === "'" && value.endsWith("'")) return `${key}${sep}'***'`
  return `${key}${sep}***`
}

export function scrubText(s: string): string {
  return s
    // 认证头：Bearer <凭据>。要先于「键后面跟值」那条处理，否则只会遮掉 Bearer 这个词
    .replace(AUTH_SCHEME_RE, '$1 ***')
    // IPv4 → *.*.*.last
    .replace(/\b(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})\b/g, '*.*.*.$2')
    // 长十六进制串(指纹/摘要) → 前 8 位 + …
    .replace(/\b[0-9a-fA-F]{32,}\b/g, (m) => m.slice(0, 8) + '…')
    .replace(SECRET_KEY_RE, maskValue)
}
