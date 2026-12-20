'use strict'
/*
 * ACP echo agent - the self-hosted counterpart for on-device E2E.
 * Minimal Agent Client Protocol v1 agent over NDJSON JSON-RPC:
 *   agent-side:  initialize, authenticate, session/new, session/prompt,
 *                session/cancel, session/set_mode, session/set_model
 *   client-side: session/update (notification), session/request_permission,
 *                fs/read_text_file
 * Transports:
 *   - utilityProcess (HarmonyOS bundled mode): messages arrive via
 *     process.parentPort postMessage; lines are sent back as strings.
 *   - stdio (desktop / real-agent parity): newline-delimited JSON on fd 0/1.
 *     (Enabled automatically when process.parentPort is absent.)
 * Triggers for E2E:
 *   - default: echoes input back word-by-word (streaming session/update chunks)
 *   - "perm-test": drives a session/request_permission round-trip and echoes
 *     the selected option id
 *   - "perm-test-twice": sends two permission requests at once and echoes
 *     both outcomes (the interface shows one request at a time)
 *   - "fs-read <path>": drives a fs/read_text_file round-trip and echoes the
 *     first 200 chars
 * Self-test: `--self-test` prints ACP-ECHO-AGENT-SELFTEST-OK and exits 0.
 */
const readline = require('readline')

const PROTOCOL_VERSION = 1
/* 权限请求附带的四个应答选项。「总是允许」和「总是拒绝」都有，界面上的「本次会话不再询问」才会出现 */
const PERMISSION_OPTIONS = [
  { id: 'allow-once', name: '允许一次', kind: 'allow_once' },
  { id: 'allow-always', name: '总是允许', kind: 'allow_always' },
  { id: 'reject-once', name: '拒绝', kind: 'reject_once' },
  { id: 'reject-always', name: '总是拒绝', kind: 'reject_always' }
]
const sessions = new Map()
let authed = false // authenticate 后解锁 session/new（ACP auth_required 流程）

function emit(msg) {
  if (process.parentPort) {
    process.parentPort.postMessage(JSON.stringify(msg))
  } else {
    process.stdout.write(JSON.stringify(msg) + '\n')
  }
}
function reply(id, result) { emit({ jsonrpc: '2.0', id, result }) }
function replyErr(id, code, message) { emit({ jsonrpc: '2.0', id, error: { code, message } }) }
function notify(method, params) { emit({ jsonrpc: '2.0', method, params }) }

let nextId = 1
const pending = new Map() // id -> resolve

function request(method, params, timeoutMs) {
  const id = nextId++
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      pending.delete(id)
      reject(new Error('client request timeout: ' + method))
    }, timeoutMs || 10000)
    pending.set(id, (v) => { clearTimeout(t); resolve(v) })
    emit({ jsonrpc: '2.0', id, method, params })
  })
}

function chunk(sessionId, text) {
  notify('session/update', {
    sessionId: sessionId,
    update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: text } }
  })
}

async function handle(msg) {
  const { id, method, params } = msg
  if (method === 'initialize') {
    reply(id, {
      protocolVersion: PROTOCOL_VERSION,
      agentCapabilities: { loadSession: false, promptCapabilities: { embeddedContext: true } },
      authMethods: [
        { id: 'mock-api-key', name: 'Mock API Key', description: 'no-op key, unlocks session/new' }
      ]
    })
    return
  }
  if (method === 'authenticate') {
    authed = true
    reply(id, {})
    return
  }
  if (method === 'session/new') {
    if (!authed) {
      replyErr(id, -32000, 'Authentication required: use one of the authMethods returned by initialize')
      return
    }
    const sid = 's' + (sessions.size + 1)
    sessions.set(sid, { cwd: (params && params.cwd) || '/tmp', cancelled: false, mode: 'echo', model: 'mock-small' })
    reply(id, {
      sessionId: sid,
      modes: {
        currentModeId: 'echo',
        availableModes: [
          { id: 'echo', name: 'Echo', description: 'echoes input as-is' },
          { id: 'reverse', name: 'Reverse', description: 'echoes input reversed' }
        ]
      },
      models: {
        currentModelId: 'mock-small',
        availableModels: [
          { id: 'mock-small', name: 'Mock Small', description: 'fast mock model' },
          { id: 'mock-large', name: 'Mock Large', description: 'slow mock model' }
        ]
      }
    })
    return
  }
  if (method === 'session/set_mode') {
    const sid = params.sessionId
    const s = sessions.get(sid)
    if (!s) { replyErr(id, -32002, 'unknown session: ' + sid); return }
    if (params.modeId !== 'echo' && params.modeId !== 'reverse') {
      replyErr(id, -32002, 'unknown mode: ' + params.modeId)
      return
    }
    s.mode = params.modeId
    reply(id, {})
    notify('session/update', {
      sessionId: sid,
      update: { sessionUpdate: 'current_mode_update', currentModeId: s.mode }
    })
    return
  }
  if (method === 'session/set_model') {
    const sid = params.sessionId
    const s = sessions.get(sid)
    if (!s) { replyErr(id, -32002, 'unknown session: ' + sid); return }
    if (params.modelId !== 'mock-small' && params.modelId !== 'mock-large') {
      replyErr(id, -32002, 'unknown model: ' + params.modelId)
      return
    }
    s.model = params.modelId
    reply(id, {})
    return
  }
  if (method === 'session/prompt') {
    const sid = params.sessionId
    const s = sessions.get(sid)
    if (!s) { replyErr(id, -32000, 'unknown session: ' + sid); return }
    const text = (params.prompt || [])
      .filter(function (b) { return b.type === 'text' })
      .map(function (b) { return b.text })
      .join(' ')
    if (text.indexOf('perm-test-twice') >= 0) {
      // 同时发出两个权限请求：界面一次只显示一个，答完一个再显示下一个
      notify('session/update', {
        sessionId: sid,
        update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'requesting permission twice' } }
      })
      const ask = (label) => request('session/request_permission', { sessionId: sid, options: PERMISSION_OPTIONS }, 60000)
        .then((r) => 'permission ' + label + ': ' + (r && r.outcome ? r.outcome.optionId : 'unknown'),
          (err) => 'permission ' + label + ' failed: ' + String((err && err.message) || err))
      const first = ask('first')
      const second = ask('second')
      chunk(sid, await first)
      chunk(sid, await second)
      reply(id, { stopReason: 'end_turn' })
      return
    }
    if (text.indexOf('perm-test') >= 0 || text.trim() === '7777') {
      notify('session/update', {
        sessionId: sid,
        update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'requesting permission' } }
      })
      let resp = null
      try {
        resp = await request('session/request_permission', {
          sessionId: sid,
          options: PERMISSION_OPTIONS
        }, 15000)
      } catch (err) {
        chunk(sid, 'permission request failed: ' + String((err && err.message) || err))
        reply(id, { stopReason: 'refusal' })
        return
      }
      const outcomeId = resp && resp.outcome ? resp.outcome.optionId : 'unknown'
      chunk(sid, 'permission outcome: ' + outcomeId)
      reply(id, { stopReason: 'end_turn' })
      return
    }
    if (text.indexOf('fs-read') === 0 || text.trim() === '8888') {
      // 沙箱内路径: hdc 看到的 /data/app/... 与应用沙箱命名空间不同, 必须用进程内 tmpdir
      const p = text.trim() === '8888'
        ? require('os').tmpdir() + '/pty-debug.log'
        : text.slice('fs-read'.length).trim()
      try {
        const r = await request('fs/read_text_file', { sessionId: sid, path: p, line: null }, 10000)
        chunk(sid, 'file content: ' + String(r.content).slice(0, 200))
      } catch (err) {
        chunk(sid, 'fs-read failed: ' + String((err && err.message) || err))
      }
      reply(id, { stopReason: 'end_turn' })
      return
    }
    if (s.cancelled) {
      reply(id, { stopReason: 'cancelled' })
      return
    }
    if (text.trim() === '5555') {
      // slow stream: 12 chunks at 300ms, cancellable mid-flight (E2E T18.12)
      let n = 0
      const slowTimer = setInterval(function () {
        if (s.cancelled) {
          clearInterval(slowTimer)
          reply(id, { stopReason: 'cancelled' })
          return
        }
        n++
        if (n > 12) {
          clearInterval(slowTimer)
          reply(id, { stopReason: 'end_turn' })
          return
        }
        chunk(sid, 'tick i=' + n)
      }, 300)
      return
    }
    // default: stream the echo word by word, then end_turn
    // mode 变换: reverse 模式整体反转(数字 sentinel 可观测), echo 原样
    const payload = s.mode === 'reverse' ? 'echo: ' + text.split('').reverse().join('') : 'echo: ' + text
    const words = payload.split(/(\s+)/).filter(function (w) { return w.length > 0 })
    let i = 0
    const timer = setInterval(function () {
      if (s.cancelled) {
        clearInterval(timer)
        reply(id, { stopReason: 'cancelled' })
        return
      }
      if (i >= words.length) {
        clearInterval(timer)
        reply(id, { stopReason: 'end_turn' })
        return
      }
      chunk(sid, words[i])
      i++
    }, 30)
    return
  }
  if (method === 'session/cancel') {
    const s = sessions.get(params.sessionId)
    if (s) s.cancelled = true
    return
  }
  if (method === 'session/set_mode') { reply(id, {}); return }
  if (method === 'session/set_model') { reply(id, {}); return }
  if (id !== undefined) replyErr(id, -32601, 'method not found: ' + method)
}

function handleLine(line) {
  const t = String(line).trim()
  if (!t) return
  let msg
  try { msg = JSON.parse(t) } catch (e) { return }
  if (msg.id !== undefined && pending.has(msg.id)) {
    const r = pending.get(msg.id)
    pending.delete(msg.id)
    r(msg.result)
    return
  }
  if (msg.method) {
    Promise.resolve(handle(msg)).catch(function (e) {
      if (msg.id !== undefined) replyErr(msg.id, -32000, String((e && e.message) || e))
    })
  }
}

if (process.parentPort) {
  process.parentPort.on('message', function (m) {
    handleLine(typeof m.data === 'string' ? m.data : JSON.stringify(m.data))
  })
  if (process.parentPort.start) process.parentPort.start()
} else {
  const rl = readline.createInterface({ input: process.stdin, terminal: false })
  rl.on('line', handleLine)
  rl.on('close', function () { process.exit(0) })
}

if (process.argv.indexOf('--self-test') >= 0) {
  process.stdout.write('ACP-ECHO-AGENT-SELFTEST-OK\n')
  process.exit(0)
}
process.on('SIGTERM', function () { process.exit(0) })
