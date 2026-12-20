// M4-AGT Agent profile 存储层。userData/agents.json；
// [agents] 埋点供 E2E 断言。cmd 为空 = 内置 echo agent；cmd 以 .js 结尾 =
// 相对 resfile agent/ 目录（utilityProcess）；否则视为外部命令（spawn，M6 桌面）。

const fs = require('node:fs') as typeof import('node:fs')
const path = require('node:path')
const crypto = require('node:crypto') as typeof import('node:crypto')
import { app } from 'electron'
import { ptyDebugLog } from './pty'

export interface AgentProfile {
  id: string
  name: string
  cmd: string
  args: string
  env: string
  cwd: string
  def?: boolean
}

interface AgentsFile {
  v: 1
  profiles: AgentProfile[]
}

let filePath = ''
let cache: AgentsFile = { v: 1, profiles: [] }

function log(msg: string): void {
  ptyDebugLog('agents', msg)
}

export function agentsInit(): void {
  filePath = path.join(app.getPath('userData'), 'agents.json')
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as AgentsFile
    if (raw && Array.isArray(raw.profiles)) cache = { v: 1, profiles: raw.profiles }
  } catch {
    /* first boot */
  }
  if (!cache.profiles.length) {
    cache.profiles = [
      { id: 'ag-echo', name: '内置 Echo Agent', cmd: '', args: '', env: '', cwd: '', def: true }
    ]
    save()
  }
  if (!cache.profiles.some((p) => p.def)) cache.profiles[0].def = true
  log(`loaded n=${cache.profiles.length}`)
}

function save(): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = filePath + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(cache), 'utf8')
  fs.renameSync(tmp, filePath)
}

export function agentsList(): AgentProfile[] {
  return cache.profiles
}

export function agentsDefault(): AgentProfile {
  return cache.profiles.find((p) => p.def) || cache.profiles[0]
}

export function agentsSave(p: Partial<AgentProfile>): AgentProfile {
  let cur: AgentProfile | undefined
  if (p.id) cur = cache.profiles.find((x) => x.id === p.id)
  if (!cur) {
    cur = { id: 'ag-' + crypto.randomBytes(4).toString('hex'), name: '', cmd: '', args: '', env: '', cwd: '' }
    cache.profiles.unshift(cur)
  }
  if (p.name !== undefined) cur.name = String(p.name)
  if (p.cmd !== undefined) cur.cmd = String(p.cmd)
  if (p.args !== undefined) cur.args = String(p.args)
  if (p.env !== undefined) cur.env = String(p.env)
  if (p.cwd !== undefined) cur.cwd = String(p.cwd)
  if (p.def) {
    cache.profiles.forEach((x) => {
      x.def = x.id === cur!.id
    })
  }
  if (!cur.name) cur.name = 'Agent'
  save()
  log(`saved id=${cur.id} name=${cur.name} def=${cur.def ? 1 : 0}`)
  return cur
}

export function agentsDelete(id: string): void {
  const wasDef = cache.profiles.some((p) => p.id === id && p.def)
  cache.profiles = cache.profiles.filter((p) => p.id !== id)
  if (!cache.profiles.length) {
    cache.profiles = [
      { id: 'ag-echo', name: '内置 Echo Agent', cmd: '', args: '', env: '', cwd: '', def: true }
    ]
  } else if (wasDef) {
    cache.profiles[0].def = true
  }
  save()
  log(`deleted id=${id} left=${cache.profiles.length}`)
}
