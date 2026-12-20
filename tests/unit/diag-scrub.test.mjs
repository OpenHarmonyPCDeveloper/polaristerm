// 诊断导出脱敏规则的测试：node --test tests/unit/diag-scrub.test.mjs
// （Node 23.6 起可以直接加载 .ts；规则不依赖 Electron）
import assert from 'node:assert/strict'
import test from 'node:test'
import { scrubText } from '../../src/main/diag-scrub.ts'

test('诊断脱敏：各种写法里的凭据值都要遮掉，键名保留', () => {
  const cases = [
    ['token=abc123', 'token=***'],
    ['password: hunter2', 'password: ***'],
    ['worker_token=abcd.efgh.ijkl', 'worker_token=***'],
    ['ticket=ohpcd1.ticket.xyz', 'ticket=***'],
    ['"ticket": "ohpcd1.ticket.xyz"', '"ticket": "***"'],
    ['{"worker_token":"abc","hostname":"h"}', '{"worker_token":"***","hostname":"h"}'],
    // 日志里转义过的 JSON
    ['body=\\"ticket\\":\\"abc.def\\"', 'body=\\"ticket\\":\\"***\\"'],
    ['Authorization: Bearer abc.def.ghi', 'Authorization: *** ***'],
    ['Authorization: Basic dXNlcjpwYXNz', 'Authorization: *** ***'],
    ['api_key: k-12345', 'api_key: ***'],
  ]
  for (const [input, want] of cases) {
    const got = scrubText(input)
    assert.equal(got, want, `输入：${input}`)
  }
})

test('诊断脱敏：遮掉之后，原文里的凭据不能再出现', () => {
  const secrets = ['abc123', 'hunter2', 'abcd.efgh.ijkl', 'ohpcd1.ticket.xyz', 'abc.def.ghi', 'dXNlcjpwYXNz', 'k-12345']
  const text = [
    '[runner] config set via panel: url=http://10.0.0.1:8091 ticket=ohpcd1.ticket.xyz',
    'fetch failed for http://10.0.0.1:8091/v1/heartbeat: Authorization: Bearer abc.def.ghi',
    'saved worker_token=abcd.efgh.ijkl password: hunter2 api_key: k-12345 token=abc123',
  ].join('\n')
  const out = scrubText(text)
  for (const s of secrets) assert.equal(out.includes(s), false, `不应再出现：${s}`)
  // 非凭据的内容照常保留
  assert.ok(out.includes('[runner] config set via panel'))
  assert.ok(out.includes('/v1/heartbeat'))
})

test('诊断脱敏：地址与长十六进制串', () => {
  assert.equal(scrubText('connect 192.0.2.20:22'), 'connect *.*.*.20:22')
  assert.equal(scrubText('sha=0123456789abcdef0123456789abcdef'), 'sha=01234567…')
  // 短的十六进制串（编号一类）不动
  assert.equal(scrubText('id=abcdef12'), 'id=abcdef12')
  // 普通句子里的 ticket、token 一词不带值：不动
  assert.equal(scrubText('waiting for ticket file'), 'waiting for ticket file')
})
