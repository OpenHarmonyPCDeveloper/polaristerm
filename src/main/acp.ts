/*
 * ACP (Agent Client Protocol) host - main process.
 *
 * Owns agent processes and speaks JSON-RPC (NDJSON framing) with them.
 * Two transports:
 *  - utilityProcess (postMessage-wrapped NDJSON): used for bundled agents
 *    on HarmonyOS, where child_process cannot execute JS (the electron
 *    binary hides behind /system/bin/appspawn, ELECTRON_RUN_AS_NODE fails)
 *  - child_process stdio: for real agent CLIs on desktop (M6), where a
 *    node binary exists. Selected via agent descriptor.
 *
 * The agent side speaks the same NDJSON lines either on stdio or through
 * its parentPort (see agent/acp-echo-agent.js shim).
 */
import { utilityProcess, UtilityProcess } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import { ptyDebugLog } from './pty'

export function acpLog(msg: string): void {
  // 静态导入: 打包后运行时 require('./pty') 解析不到单文件 bundle 内的模块, 会静默丢失日志
  try {
    ptyDebugLog(msg)
  } catch {
    /* logging must never break the host */
  }
}

interface AgentDesc {
  /** bundled = resfile agent via utilityProcess; cli = external command via stdio */
  kind: 'bundled' | 'cli'
  /** resfile-relative module for bundled, command for cli */
  path?: string
  args?: string[]
}

interface AcpAgent {
  id: string
  desc: AgentDesc
  up?: UtilityProcess
  cp?: import('node:child_process').ChildProcess
  nextReqId: number
  pending: Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; method: string }>
  sessions: Set<string>
  /** 每个会话的工作目录（session/new 时的 cwd），权限请求里显示给用户 */
  sessionCwd: Map<string, string>
  protocolVersion?: number
  exited: boolean
  /** pending permission requests waiting for the renderer */
  permWaiters: Map<number, (v: unknown) => void>
  /** transport send (NDJSON line) - installed by attachAgent */
  rawSend: (line: string) => void
}

const agents = new Map<string, AcpAgent>()
let nextAgentId = 1
let nextPermReqId = 1

/* 权限请求里交给界面显示的文字上限：够用户看清是什么操作，也不让一段超长的输入撑满对话框 */
function clipPermissionText(s: string, max = 4000): string {
  return s.length > max ? s.slice(0, max) + '\n…' : s
}

function bundledAgentPath(): string {
  return path.join(__dirname, '..', '..', 'agent', 'acp-echo-agent.js')
}

/* "a b 'c d'" -> ["a","b","c d"] (single-quote grouping; IME-free input) */
function splitArgs(s?: string): string[] {
  if (!s) return []
  const out: string[] = []
  const re = /'([^']*)'|"([^"]*)"|(\S+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3] ?? '')
  return out.filter((x) => x !== '')
}

export function getAgentDesc(name: string): AgentDesc {
  /* the bundled echo agent is the on-device test counterpart; real agent
   * CLIs (claude-code-acp, gemini) arrive with M6 via the 'cli' kind */
  if (name === 'echo') return { kind: 'bundled', path: bundledAgentPath() }
  throw new Error('unknown agent: ' + name)
}

function agentRawLine(a: AcpAgent, line: string): void {
  const t = line.trim()
  if (!t) return
  let msg: {
    jsonrpc?: string
    id?: number
    method?: string
    params?: {
      sessionId?: string
      update?: { sessionUpdate?: string; content?: { type?: string; text?: string } }
      options?: Array<{ id: string; name: string; kind?: string }>
    }
    result?: unknown
    error?: { code?: number; message?: string }
  }
  try {
    msg = JSON.parse(t)
  } catch {
    acpLog('[acp] bad-json from agent id=' + a.id)
    return
  }
  if (msg.id !== undefined && a.pending.has(msg.id)) {
    const w = a.pending.get(msg.id)!
    a.pending.delete(msg.id)
    if (msg.error) w.reject(new Error(msg.error.message || 'agent error'))
    else w.resolve(msg.result)
    return
  }
  if (msg.method === 'session/update') {
    const sid = msg.params?.sessionId ?? ''
    const kind = msg.params?.update?.sessionUpdate ?? ''
    const text = msg.params?.update?.content?.text ?? ''
    acpLog('[acp] chunk id=' + a.id + ' session=' + sid + ' kind=' + kind + ' len=' + text.length)
    broadcast('acp:update', a.id, sid, msg.params?.update ?? {})
    return
  }
  if (msg.method === 'session/request_permission') {
    const reqId = nextPermReqId++
    const p = (msg.params ?? {}) as {
      sessionId?: string
      toolCall?: { title?: string; kind?: string; rawInput?: unknown }
      options?: Array<{ optionId?: string; id?: string; name?: string; kind?: string }>
    }
    /* ACP 规定选项的编号字段叫 optionId；内置的演示 Agent 发的是 id。两种都认 */
    const options = (p.options ?? []).map((o) => ({
      id: String(o.optionId ?? o.id ?? ''),
      name: String(o.name ?? o.optionId ?? o.id ?? ''),
      kind: String(o.kind ?? ''),
    }))
    const tool = p.toolCall ?? {}
    /* 请求的内容交给界面显示，用户据此决定是否允许。内容太长时截断（完整内容不写日志） */
    const raw = tool.rawInput
    const content = clipPermissionText(typeof raw === 'string' ? raw : raw !== undefined && raw !== null ? JSON.stringify(raw, null, 2) : '')
    const detail = {
      title: clipPermissionText(String(tool.title ?? '')),
      kind: String(tool.kind ?? ''),
      content,
      cwd: a.sessionCwd.get(String(p.sessionId ?? '')) ?? '',
    }
    acpLog('[acp] perm-request id=' + a.id + ' req=' + reqId + ' options=' + options.length + ' kind=' + detail.kind + ' len=' + content.length)
    a.permWaiters.set(reqId, (v) => {
      /* resolve the JSON-RPC request back to the agent */
      const result = v as { outcome: { outcome: string; optionId: string } }
      a.rawSend(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }))
    })
    broadcast('acp:permission', a.id, reqId, detail.title || 'Agent 请求权限', options, detail)
    return
  }
  if (msg.method === 'fs/write_text_file') {
    const wp = String((msg.params as { path?: string })?.path ?? '')
    const wc = String((msg.params as { content?: string })?.content ?? '')
    try {
      fs.mkdirSync(path.dirname(wp), { recursive: true })
      fs.writeFileSync(wp, wc, 'utf8')
      acpLog('[acp] fs-write id=' + a.id + ' path=' + wp + ' bytes=' + wc.length)
      a.rawSend(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} }))
    } catch (err) {
      a.rawSend(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: String((err as Error).message) } }))
    }
    return
  }
  if (msg.method === 'fs/read_text_file') {
    const p = String((msg.params as { path?: string })?.path ?? '')
    let content = ''
    try {
      const st = fs.statSync(p)
      if (!st.isFile()) throw new Error('not a file')
      const cap = Math.min(st.size, 262144)
      const fh = fs.openSync(p, 'r')
      const buf = Buffer.alloc(cap)
      const n = fs.readSync(fh, buf, 0, cap, 0)
      fs.closeSync(fh)
      content = buf.subarray(0, n).toString('utf8')
      acpLog('[acp] fs-read id=' + a.id + ' path=' + p + ' ok=1 bytes=' + n)
    } catch (err) {
      acpLog('[acp] fs-read id=' + a.id + ' path=' + p + ' ok=0 ' + String((err as Error).message))
      a.rawSend(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          error: { code: -32000, message: String((err as Error).message) }
        })
      )
      return
    }
    a.rawSend(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { content } }))
    return
  }
  if (msg.method !== undefined) {
    acpLog('[acp] agent-method id=' + a.id + ' method=' + msg.method + ' (unsupported, err returned)')
    a.rawSend(
      JSON.stringify({
        jsonrpc: '2.0',
        id: msg.id,
        error: { code: -32601, message: 'method not found: ' + msg.method }
      })
    )
  }
}

function broadcast(ch: string, ...args: unknown[]): void {
  const { BrowserWindow } = require('electron') as typeof import('electron')
  for (const w of BrowserWindow.getAllWindows()) {
    try {
      w.webContents.send(ch, ...args)
    } catch {
      /* window may be closing */
    }
  }
}

function requestAgent<T>(a: AcpAgent, method: string, params: unknown, timeoutMs: number): Promise<T> {
  const id = a.nextReqId++
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (a.pending.has(id)) {
        a.pending.delete(id)
        acpLog('[acp] timeout id=' + a.id + ' method=' + method)
        reject(new Error('agent request timeout: ' + method))
      }
    }, timeoutMs)
    a.pending.set(id, {
      resolve: (v) => {
        clearTimeout(timer)
        resolve(v as T)
      },
      reject: (e) => {
        clearTimeout(timer)
        reject(e)
      },
      method
    })
    a.rawSend(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
  })
}

function attachAgent(a: AcpAgent): void {
  a.rawSend = (line: string): void => {    if (a.exited) return
    try {
      if (a.up) a.up.postMessage(line)
      else if (a.cp) a.cp.stdin?.write(line + '\n')
    } catch (err) {
      acpLog('[acp] send-failed id=' + a.id + ' ' + String((err as Error).message))
    }
  }
  const onLine = (chunkStr: string): void => {
    for (const line of chunkStr.split('\n')) agentRawLine(a, line)
  }
  if (a.up) {
    a.up.on('message', (m: unknown) => onLine(typeof m === 'string' ? m : String(m)))
    a.up.on('exit', (code) => agentExit(a, code))
  } else if (a.cp) {
    a.cp.stdout?.on('data', (d: Buffer) => onLine(String(d)))
    a.cp.stderr?.on('data', (d: Buffer) => acpLog('[acp] agent-stderr id=' + a.id + ' ' + String(d).trim().slice(0, 120)))
    a.cp.on('error', (e) => acpLog('[acp] agent-error id=' + a.id + ' ' + String(e.message)))
    a.cp.on('exit', (code) => agentExit(a, code))
  }
}

function agentExit(a: AcpAgent, code: number | null): void {
  if (a.exited) return
  a.exited = true
  for (const [, w] of a.pending) w.reject(new Error('agent exited'))
  for (const [, w] of a.permWaiters) w(new Error('agent exited'))
  a.pending.clear()
  a.permWaiters.clear()
  agents.delete(a.id)
  acpLog('[acp] agent-exit id=' + a.id + ' code=' + code)
  broadcast('acp:exit', a.id, code)
}

export async function acpStart(profile?: {
  name?: string
  cmd?: string
  args?: string
  env?: string
  cwd?: string
}): Promise<{
  handleId: string
  protocolVersion: number
  authMethods: Array<{ id: string; name: string; description?: string }>
  profileName: string
}> {
  let desc: AgentDesc
  const profileName = (profile && profile.name) || 'echo'
  if (profile && profile.cmd) {
    if (/\.js$/i.test(profile.cmd)) {
      /* relative cmds resolve against the bundled agent dir */
      desc = {
        kind: 'bundled',
        path: path.isAbsolute(profile.cmd)
          ? profile.cmd
          : path.join(__dirname, '..', '..', 'agent', profile.cmd),
        args: splitArgs(profile.args)
      }
    } else {
      desc = { kind: 'cli', path: profile.cmd, args: splitArgs(profile.args) }
    }
  } else {
    desc = getAgentDesc('echo')
  }
  const envExtra: Record<string, string> = {}
  splitArgs(profile?.env).forEach((kv) => {
    const i = kv.indexOf('=')
    if (i > 0) envExtra[kv.slice(0, i)] = kv.slice(i + 1)
  })
  const a: AcpAgent = {
    id: 'h' + nextAgentId++,
    desc,
    nextReqId: 1,
    pending: new Map(),
    sessions: new Set(),
    sessionCwd: new Map(),
    exited: false,
    permWaiters: new Map(),
    rawSend: () => {
      /* replaced by attachAgent */
    }
  }
  acpLog(
    '[acp] agent-start id=' + a.id + ' profile=' + profileName + ' kind=' + desc.kind + ' path=' + (desc.path ?? '')
  )
  if (desc.kind === 'bundled') {
    /* CPF utilityProcess rejects an explicit `env: undefined` ("Invalid value
       for env") even though upstream Electron accepts it - only set it when
       the profile actually carries env vars */
    const forkOpts: { serviceName: string; env?: Record<string, string> } = {
      serviceName: 'acp-agent-' + a.id
    }
    if (Object.keys(envExtra).length) forkOpts.env = { ...process.env, ...envExtra } as Record<string, string>
    const up = utilityProcess.fork(desc.path!, desc.args ?? [], forkOpts)
    a.up = up
  } else {
    const { spawn } = require('node:child_process') as typeof import('node:child_process')
    a.cp = spawn(desc.path!, desc.args ?? [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: Object.keys(envExtra).length ? { ...process.env, ...envExtra } : process.env,
      cwd: profile?.cwd || undefined
    })
  }
  attachAgent(a)
  agents.set(a.id, a)
  const init = await requestAgent<{
    protocolVersion: number
    authMethods?: Array<{ id: string; name: string; description?: string }>
  }>(
    a,
    'initialize',
    {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: true, writeTextFile: false }, terminal: false }
    },
    10000
  )
  a.protocolVersion = init.protocolVersion
  const authMethods = init.authMethods ?? []
  acpLog('[acp] init-ok id=' + a.id + ' version=' + init.protocolVersion + ' auth=' + authMethods.length)
  return { handleId: a.id, protocolVersion: init.protocolVersion, authMethods, profileName }
}

export async function acpAuthenticate(aid: string, methodId: string): Promise<{ ok: boolean }> {
  const a = agents.get(aid)
  if (!a) throw new Error('no such agent: ' + aid)
  await requestAgent(a, 'authenticate', { methodId }, 10000)
  acpLog('[acp] auth ok id=' + aid + ' method=' + methodId)
  return { ok: true }
}

export async function acpSetMode(aid: string, sid: string, modeId: string): Promise<{ ok: boolean }> {
  const a = agents.get(aid)
  if (!a) throw new Error('no such agent: ' + aid)
  await requestAgent(a, 'session/set_mode', { sessionId: sid, modeId }, 10000)
  acpLog('[acp] set-mode ok id=' + aid + ' session=' + sid + ' mode=' + modeId)
  return { ok: true }
}

export async function acpSetModel(aid: string, sid: string, modelId: string): Promise<{ ok: boolean }> {
  const a = agents.get(aid)
  if (!a) throw new Error('no such agent: ' + aid)
  await requestAgent(a, 'session/set_model', { sessionId: sid, modelId }, 10000)
  acpLog('[acp] set-model ok id=' + aid + ' session=' + sid + ' model=' + modelId)
  return { ok: true }
}

export async function acpSessionNew(aid: string, cwd: string): Promise<{ sessionId: string }> {
  const a = agents.get(aid)
  if (!a) throw new Error('no such agent: ' + aid)
  const r = await requestAgent<{ sessionId: string }>(a, 'session/new', { cwd, mcpServers: [] }, 10000)
  a.sessions.add(r.sessionId)
  a.sessionCwd.set(r.sessionId, cwd)
  acpLog('[acp] session-new id=' + aid + ' session=' + r.sessionId + ' cwd=' + cwd)
  return r
}

export async function acpPrompt(aid: string, sid: string, text: string): Promise<{ stopReason: string }> {
  const a = agents.get(aid)
  if (!a) throw new Error('no such agent: ' + aid)
  acpLog('[acp] prompt id=' + aid + ' session=' + sid + ' len=' + text.length)
  const r = await requestAgent<{ stopReason: string }>(
    a,
    'session/prompt',
    { sessionId: sid, prompt: [{ type: 'text', text }] },
    30000
  )
  acpLog('[acp] stop id=' + aid + ' session=' + sid + ' reason=' + r.stopReason)
  broadcast('acp:stop', aid, sid, r.stopReason)
  return r
}

export function acpCancel(aid: string, sid: string): void {
  const a = agents.get(aid)
  if (!a) return
  a.rawSend(JSON.stringify({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId: sid } }))
  acpLog('[acp] cancel id=' + aid + ' session=' + sid)
}

export async function acpClose(aid: string): Promise<{ code: number }> {
  const a = agents.get(aid)
  if (!a) return { code: -1 }
  let code = 0
  const once = new Promise<number>((resolve) => {
    if (a.up) a.up.once('exit', (c) => resolve(c))
    else if (a.cp) a.cp.once('exit', (c) => resolve(c ?? 0))
    else resolve(-1)
    setTimeout(() => resolve(-2), 4000)
  })
  if (a.up) a.up.kill()
  else if (a.cp) a.cp.kill('SIGTERM')
  code = await once
  agentExit(a, code)
  return { code }
}

export function acpPermissionResponse(aid: string, reqId: number, optionId: string): void {
  const a = agents.get(aid)
  if (!a) return
  acpLog('[acp] perm-response id=' + aid + ' req=' + reqId + ' option=' + optionId)
  const w = a.permWaiters.get(reqId)
  if (w) {
    a.permWaiters.delete(reqId)
    w({ outcome: { outcome: 'selected', optionId } })
  }
}

export function hasAgent(aid: string): boolean {
  return agents.has(aid)
}
