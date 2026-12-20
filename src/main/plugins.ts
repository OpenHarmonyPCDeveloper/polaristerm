/* ---------------- M7 插件框架 P0 ----------------
   简版 VS Code 模型：manifest 声明（id/版本/权限/贡献点）+ vm 沙箱执行
   （插件不共享主进程 require）+ IPC 通道白名单（权限审批粒度）。
   v1 沙箱 = node:vm 隔离上下文；utilityProcess 为 v2 升级路径（鸿蒙 CPF
   Electron 的 utilityProcess 可用性未验证，先不依赖）。 */
import { app, type BrowserWindow } from 'electron'
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'
import { ptyDebugLog } from './pty'
import * as gitb from './git-bridge'
import * as dbb from './db-bridge'

export interface PluginPanelContribution {
  id: string
  title: string
  render: string /* exported fn returning panel HTML */
}

export interface PluginCommandContribution {
  id: string
  title: string
  run: string /* exported function name in the plugin script */
}

export interface PluginTabContribution {
  id: string
  title: string
  render: string /* exported fn returning tab HTML */
}

export interface PluginManifest {
  id: string /* kebab-case, unique; MUST equal the directory name */
  name: string
  version: string
  description?: string
  builtin?: boolean
  permissions: string[]
  contributes?: {
    commands?: PluginCommandContribution[]
    panels?: PluginPanelContribution[]
    tabs?: PluginTabContribution[]
  }
}

/* the whitelist itself: a permission key is only valid if the host implements
   its bridge; anything else in the manifest = load rejected */
type BridgeFn = (pluginId: string, ...args: unknown[]) => unknown
const BRIDGES: Record<string, BridgeFn> = {
  'terminal.write': (pid, text) => {
    sendToRenderer('plugin:terminal-write', String(text ?? ''))
    return true
  },
  'ui.toast': (pid, text) => {
    sendToRenderer('plugin:toast', String(text ?? ''))
    return true
  },
  'ui.panel': (pid, panelId) => {
    sendToRenderer('plugin:open-panel', { pluginId: pid, panelId: String(panelId ?? '') })
    return true
  },
  /* M7 tab contribution: plugin asks the host to open one of its tabs */
  'ui.tab': (pid, tabId) => {
    sendToRenderer('plugin:open-tab', { pluginId: pid, tabId: String(tabId ?? '') })
    return true
  },
  /* the git ENGINE stays host-side (isomorphic-git bundled into main); the
     sandbox gets only these async, path-clamped calls */
  'git.engine': (pid) => ({
    init: (p: string) => gitb.gitInit(p),
    writeFile: (p: string, f: string, c: string) => gitb.gitWriteFile(p, f, c),
    status: (p: string) => gitb.gitStatus(p),
    add: (p: string, f: string) => gitb.gitAdd(p, f),
    commit: (p: string, m: string) => gitb.gitCommit(p, m),
    log: (p: string, n?: number) => gitb.gitLog(p, n || 20),
    branches: (p: string) => gitb.gitBranches(p),
    checkout: (p: string, b: string) => gitb.gitCheckout(p, b),
    diffFile: (p: string, f: string) => gitb.gitDiffFile(p, f)
  }),
  /* SQL engine (pg + mysql2, bundled into main): network-only, result-capped */
  'db.engine': () => ({
    connect: (o: Record<string, unknown>) => dbb.dbConnect({
      driver: o && o.driver === 'mysql' ? 'mysql' : 'pg',
      host: String((o && o.host) || '127.0.0.1'),
      port: Number((o && o.port) || 5432),
      user: String((o && o.user) || ''),
      password: String((o && o.password) || ''),
      database: String((o && o.database) || '')
    }),
    query: (connId: number, sql: string) => dbb.dbQuery(Number(connId), String(sql || '')),
    schema: (connId: number) => dbb.dbSchema(Number(connId)),
    close: (connId: number) => {
      dbb.dbClose(Number(connId))
      return true
    }
  })
}

interface PluginEntry {
  manifest: PluginManifest
  state: 'active' | 'disabled' | 'error'
  error?: string
  exports?: Record<string, unknown>
}

let win: BrowserWindow | null = null
function sendToRenderer(channel: string, payload: unknown): void {
  try { win?.webContents.send(channel, payload) } catch { /* window gone */ }
}

/* ---------- enable/disable state (persisted) ---------- */
const stateFile = (): string => join(app.getPath('userData'), 'plugins-state.json')
let enabledMap: Record<string, boolean> = {}
function loadState(): void {
  try { enabledMap = JSON.parse(readFileSync(stateFile(), 'utf8')) || {} } catch { enabledMap = {} }
}
function saveState(): void {
  try { writeFileSync(stateFile(), JSON.stringify(enabledMap), 'utf8') } catch { /* best effort */ }
}

/* ---------- host ---------- */
const plugins = new Map<string, PluginEntry>()

function pluginDirs(): Array<{ dir: string; builtin: boolean }> {
  const out: Array<{ dir: string; builtin: boolean }> = []
  try {
    /* runtime layout: <resfile>/resources/app/out/main -> plugins at app/plugins */
    const builtin = join(__dirname, '..', '..', 'plugins')
    if (existsSync(builtin)) out.push({ dir: builtin, builtin: true })
  } catch { /* packaged layout differs */ }
  try {
    const user = join(app.getPath('userData'), 'plugins')
    if (existsSync(user)) out.push({ dir: user, builtin: false })
  } catch { /* no userData yet */ }
  return out
}

function log(tag: string, detail?: unknown): void {
  ptyDebugLog('plugin', `${tag}${detail !== undefined ? ' ' + String(detail) : ''}`)
}

function makeApi(entry: PluginEntry): Record<string, unknown> {
  /* the ONLY surface a plugin script can touch; each permission-gated call
     throws instead of silently no-op'ing (fail loud, audit-friendly) */
  const gated = (perm: string, fn: BridgeFn) => (...args: unknown[]): unknown => {
    if (!entry.manifest.permissions.includes(perm)) {
      throw new Error(`permission denied: ${perm} (not declared in manifest)`)
    }
    return fn(entry.manifest.id, ...args)
  }
  const denied = (perm: string): Record<string, unknown> =>
    new Proxy({}, { get: () => () => { throw new Error(`permission denied: ${perm} (not declared in manifest)`) } }) as Record<string, unknown>
  return {
    log: (...a: unknown[]) => log(`[${entry.manifest.id}]`, a.map(String).join(' ')),
    terminal: { write: gated('terminal.write', BRIDGES['terminal.write']) },
    ui: {
      toast: gated('ui.toast', BRIDGES['ui.toast']),
      openPanel: gated('ui.panel', BRIDGES['ui.panel']),
      openTab: gated('ui.tab', BRIDGES['ui.tab'])
    },
    /* namespace bridges expand to a methods object once (NOT a callable);
       unpermitted plugins get all-throwing stubs that fail loud */
    git: entry.manifest.permissions.includes('git.engine')
      ? BRIDGES['git.engine'](entry.manifest.id)
      : denied('git.engine'),
    db: entry.manifest.permissions.includes('db.engine')
      ? BRIDGES['db.engine'](entry.manifest.id)
      : denied('db.engine')
  }
}

function activate(entry: PluginEntry, dir: string): void {
  const m = entry.manifest
  try {
    const src = readFileSync(join(dir, m.id, 'main.js'), 'utf8')
    const ctx = vm.createContext({
      console: {
        log: (...a: unknown[]) => log(`[${m.id}]`, a.map(String).join(' ')),
        error: (...a: unknown[]) => log(`[${m.id}] err`, a.map(String).join(' '))
      }
    })
    const wrapper = vm.runInContext(
      '(function(module, exports, aiterm){\n' + src + '\n})',
      ctx, { timeout: 5000, filename: m.id + '/main.js' }
    ) as (module: { exports: Record<string, unknown> }, exports: Record<string, unknown>, aiterm: unknown) => void
    const moduleObj = { exports: {} as Record<string, unknown> }
    const api = makeApi(entry)
    wrapper(moduleObj, moduleObj.exports, api)
    /* manifest-declared commands/panels must resolve to exported functions */
    for (const c of m.contributes?.commands || []) {
      if (typeof moduleObj.exports[c.run] !== 'function') {
        throw new Error(`command ${c.id}: export "${c.run}" is not a function`)
      }
    }
    for (const p of m.contributes?.panels || []) {
      if (typeof moduleObj.exports[p.render] !== 'function') {
        throw new Error(`panel ${p.id}: export "${p.render}" is not a function`)
      }
    }
    for (const tb of m.contributes?.tabs || []) {
      if (typeof moduleObj.exports[tb.render] !== 'function') {
        throw new Error(`tab ${tb.id}: export "${tb.render}" is not a function`)
      }
    }
    entry.exports = moduleObj.exports
    entry.state = 'active'
    log(`activated id=${m.id} v=${m.version} perms=[${m.permissions.join(',')}] cmds=${(m.contributes?.commands || []).length}`)
  } catch (err) {
    entry.state = 'error'
    entry.error = String((err as Error).message || err)
    log(`activate-failed id=${m.id} ${entry.error}`)
  }
}

export function pluginsInit(mainWindow: Electron.BrowserWindow | null): void {
  win = mainWindow
  loadState()
  log(`init __dirname=${__dirname}`)
  for (const cand of [join(__dirname, '..', '..', 'plugins'), join(app.getPath('userData'), 'plugins')]) {
    log(`probe ${cand} exists=${existsSync(cand)}`)
  }
  for (const { dir, builtin } of pluginDirs()) {
    let ids: string[] = []
    try { ids = readdirSync(dir).filter((d) => existsSync(join(dir, d, 'plugin.json'))) } catch { continue }
    for (const id of ids) {
      try {
        const manifest = JSON.parse(readFileSync(join(dir, id, 'plugin.json'), 'utf8')) as PluginManifest
        if (!manifest.id || !manifest.version || !Array.isArray(manifest.permissions)) {
          throw new Error('manifest missing id/version/permissions')
        }
        /* invariant: the directory name IS the plugin id (activation reads
           <dir>/<manifest.id>/main.js; a mismatch fails with a confusing
           ENOENT one level deeper) */
        if (manifest.id !== id) {
          throw new Error(`manifest id "${manifest.id}" must match directory name "${id}"`)
        }
        const unknown = manifest.permissions.filter((p) => !BRIDGES[p])
        if (unknown.length) throw new Error(`unknown permissions: ${unknown.join(',')}`)
        if (plugins.has(manifest.id)) throw new Error('duplicate id')
        manifest.builtin = manifest.builtin || builtin
        const entry: PluginEntry = { manifest, state: 'disabled' }
        plugins.set(manifest.id, entry)
        const enabled = manifest.builtin ? enabledMap[manifest.id] !== false : enabledMap[manifest.id] === true
        if (enabled) activate(entry, dir)
        else log(`loaded-disabled id=${manifest.id}`)
      } catch (err) {
        plugins.set(id, {
          manifest: { id, name: id, version: '?', permissions: [], builtin },
          state: 'error',
          error: String((err as Error).message || err)
        })
        log(`manifest-failed id=${id} ${String((err as Error).message || err)}`)
      }
    }
  }
}

export function pluginsList(): Array<Record<string, unknown>> {
  return Array.from(plugins.values()).map((e) => ({
    id: e.manifest.id, name: e.manifest.name, version: e.manifest.version,
    description: e.manifest.description || '', builtin: !!e.manifest.builtin,
    permissions: e.manifest.permissions,
    commands: (e.manifest.contributes?.commands || []).map((c) => ({ id: c.id, title: c.title })),
    panels: (e.manifest.contributes?.panels || []).map((p) => ({ id: p.id, title: p.title })),
    tabs: (e.manifest.contributes?.tabs || []).map((tb) => ({ id: tb.id, title: tb.title })),
    state: e.state, error: e.error || ''
  }))
}

export function pluginsCommands(): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = []
  for (const e of plugins.values()) {
    if (e.state !== 'active') continue
    for (const c of e.manifest.contributes?.commands || []) {
      out.push({ pluginId: e.manifest.id, id: c.id, title: c.title, source: `${e.manifest.name} ${e.manifest.version}` })
    }
  }
  return out
}

export function pluginsSetEnabled(id: string, on: boolean): { ok: boolean; error?: string } {
  const e = plugins.get(id)
  if (!e) return { ok: false, error: 'no such plugin' }
  if (e.state === 'error') return { ok: false, error: e.error || 'plugin failed to load' }
  enabledMap[id] = on
  saveState()
  if (on && e.state === 'disabled') {
    for (const { dir } of pluginDirs()) {
      if (existsSync(join(dir, id, 'main.js'))) { activate(e, dir); break }
    }
  } else if (!on) {
    e.state = 'disabled'
    e.exports = undefined
  }
  log(`set-enabled id=${id} on=${on ? 1 : 0} state=${e.state}`)
  return { ok: true }
}

export async function pluginsExec(pluginId: string, commandId: string, args?: unknown[]): Promise<{ ok: boolean; result?: string; error?: string }> {
  const e = plugins.get(pluginId)
  if (!e) return { ok: false, error: 'no such plugin' }
  if (e.state !== 'active' || !e.exports) return { ok: false, error: `plugin not active (${e.state})` }
  const c = (e.manifest.contributes?.commands || []).find((x) => x.id === commandId)
  if (!c) return { ok: false, error: 'no such command' }
  const fn = e.exports[c.run] as (...a: unknown[]) => unknown
  try {
    const r = await fn(makeApi(e), args || [])
    const result = typeof r === 'string' ? r : JSON.stringify(r ?? '')
    log(`exec id=${pluginId} cmd=${commandId} -> ${String(result).slice(0, 80)}`)
    return { ok: true, result }
  } catch (err) {
    const msg = String((err as Error).message || err)
    log(`exec-failed id=${pluginId} cmd=${commandId} ${msg}`)
    return { ok: false, error: msg }
  }
}

/* tab rendering (M7 last contribution point): same render contract as panels
   but the renderer mounts the HTML as a full workspace tab */
export async function pluginsTabRender(pluginId: string, tabId: string, state?: unknown): Promise<{ ok: boolean; html?: string; error?: string }> {
  const e = plugins.get(pluginId)
  if (!e) return { ok: false, error: 'no such plugin' }
  if (e.state !== 'active' || !e.exports) return { ok: false, error: `plugin not active (${e.state})` }
  const tb = (e.manifest.contributes?.tabs || []).find((x) => x.id === tabId)
  if (!tb) return { ok: false, error: 'no such tab' }
  const fn = e.exports[tb.render] as (...a: unknown[]) => unknown
  try {
    const html = await fn(makeApi(e), state || {})
    log(`tab-render id=${pluginId} tab=${tabId} bytes=${String(html ?? '').length}`)
    return { ok: true, html: String(html ?? '') }
  } catch (err) {
    const msg = String((err as Error).message || err)
    log(`tab-render-failed id=${pluginId} tab=${tabId} ${msg}`)
    return { ok: false, error: msg }
  }
}

/* panel rendering: the sandbox exports renderPanel(api, state) -> HTML string;
   the renderer injects it into the host-provided shell (no script runs) */
export async function pluginsPanelRender(pluginId: string, panelId: string, state?: unknown): Promise<{ ok: boolean; html?: string; error?: string }> {
  const e = plugins.get(pluginId)
  if (!e) return { ok: false, error: 'no such plugin' }
  if (e.state !== 'active' || !e.exports) return { ok: false, error: `plugin not active (${e.state})` }
  const p = (e.manifest.contributes?.panels || []).find((x) => x.id === panelId)
  if (!p) return { ok: false, error: 'no such panel' }
  const fn = e.exports[p.render] as (...a: unknown[]) => unknown
  try {
    const html = await fn(makeApi(e), state || {})
    log(`panel-render id=${pluginId} panel=${panelId} bytes=${String(html ?? '').length}`)
    return { ok: true, html: String(html ?? '') }
  } catch (err) {
    const msg = String((err as Error).message || err)
    log(`panel-render-failed id=${pluginId} panel=${panelId} ${msg}`)
    return { ok: false, error: msg }
  }
}
