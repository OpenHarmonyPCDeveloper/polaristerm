import { contextBridge, ipcRenderer } from 'electron'

/** Runner 作业实时记录里的一条：种类 event 之外的字段随种类不同，页面按种类取用 */
export type RunnerJobRecord = { event: string } & Record<string, unknown>

const api = {
  createPty: (opts: { cols: number; rows: number; cwd?: string; hue?: string; cname?: string; userShell?: string }): Promise<{ id: number; shell: string }> =>
    ipcRenderer.invoke('pty:create', opts),
  write: (id: number, data: string): void => {
    ipcRenderer.send('pty:write', id, data)
  },
  resize: (id: number, cols: number, rows: number): void => {
    ipcRenderer.send('pty:resize', id, cols, rows)
  },
  kill: (id: number): void => {
    ipcRenderer.send('pty:kill', id)
  },
  onData: (cb: (id: number, data: string | Uint8Array) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, id: number, data: string | Uint8Array): void => cb(id, data)
    ipcRenderer.on('pty:data', l)
    return () => { ipcRenderer.removeListener('pty:data', l) }
  },
  onExit: (cb: (id: number, exitCode: number) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, id: number, exitCode: number): void => cb(id, exitCode)
    ipcRenderer.on('pty:exit', l)
    return () => { ipcRenderer.removeListener('pty:exit', l) }
  },
  sshReconnect: (id: number): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ssh:reconnect', id),
  sshSetCharset: (id: number, cs: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('ssh:set-charset', id, cs),
  onSshStatus: (cb: (idOrHost: string, state: string, attempt: number) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, idOrHost: string, state: string, attempt: number): void => cb(idOrHost, state, attempt)
    ipcRenderer.on('ssh:status', l)
    return () => { ipcRenderer.removeListener('ssh:status', l) }
  },
  sshCreate: (opts: {
    host: string
    port: number
    username: string
    password: string
    keyName?: string
    keyPassphrase?: string
    cols: number
    rows: number
    keepaliveInterval?: number
    jump?: { host: string; port: number; username: string; password: string }
  }): Promise<{ id: number; shell: string }> => ipcRenderer.invoke('ssh:create', opts),
  netScanCancel: (scanId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('net:scan-cancel', scanId),
  netScan: (host: string, startPort: number, endPort: number): Promise<{ ok: boolean; results?: unknown[]; error?: string }> =>
    ipcRenderer.invoke('net:scan', host, startPort, endPort),
  netPing: (host: string, port: number, count: number): Promise<{ ok: boolean; results?: unknown[]; error?: string }> =>
    ipcRenderer.invoke('net:ping', host, port, count),
  netDns: (host: string): Promise<{ ok: boolean; hostname?: string; addresses?: string[]; error?: string }> =>
    ipcRenderer.invoke('net:dns', host),
  netSweep: (base: string, port: number, maskBits: number): Promise<{ ok: boolean; results?: unknown[]; error?: string }> =>
    ipcRenderer.invoke('net:sweep', base, port, maskBits),
  netSweepFingerprint: (base: string, port: number, maskBits: number): Promise<{ ok: boolean; results?: Array<{ ip: string; open: boolean; services?: string[] }>; error?: string }> =>
    ipcRenderer.invoke('net:sweep-fp', base, port, maskBits),
  netTestEcho: (): Promise<number> => ipcRenderer.invoke('net:test-echo'),
  /* M10 开发环境：流式命令执行 + 受控文件访问 + 环境检测 */
  devenvExec: (cmd: string, opts?: { cwd?: string; timeoutMs?: number }): Promise<{ ok: boolean; id?: number; err?: string }> =>
    ipcRenderer.invoke('devenv:exec', cmd, opts),
  devenvExecCollect: (cmd: string, timeoutMs?: number): Promise<{ code: number | null; ms: number; out: string; err: string; killed: boolean }> =>
    ipcRenderer.invoke('devenv:exec-collect', cmd, timeoutMs),
  devenvKill: (id: number): Promise<boolean> => ipcRenderer.invoke('devenv:kill', id),
  onDevenvData: (cb: (ev: { id: number; kind: string; line: string }) => void): (() => void) => {
    const l = (_e: unknown, p: { id: number; kind: string; line: string }): void => cb(p)
    ipcRenderer.on('devenv:data', l)
    return () => { ipcRenderer.removeListener('devenv:data', l) }
  },
  onDevenvExit: (cb: (ev: { id: number; code: number | null; ms: number; killed: boolean }) => void): (() => void) => {
    const l = (_e: unknown, p: { id: number; code: number | null; ms: number; killed: boolean }): void => cb(p)
    ipcRenderer.on('devenv:exit', l)
    return () => { ipcRenderer.removeListener('devenv:exit', l) }
  },
  devenvFsRead: (p: string): Promise<{ ok: boolean; exists?: boolean; content?: string; size?: number; mtime?: number; err?: string }> =>
    ipcRenderer.invoke('devenv:fs-read', p),
  devenvFsWrite: (p: string, content: string, backupKeep?: number): Promise<{ ok: boolean; size?: number; mtime?: number; err?: string }> =>
    ipcRenderer.invoke('devenv:fs-write', p, content, backupKeep),
  devenvFsStat: (p: string): Promise<{ ok: boolean; exists?: boolean; size?: number; mtime?: number; err?: string }> =>
    ipcRenderer.invoke('devenv:fs-stat', p),
  devenvFsDelete: (p: string): Promise<{ ok: boolean; err?: string }> => ipcRenderer.invoke('devenv:fs-delete', p),
  devenvHome: (): Promise<{ home: string; readable: boolean; sandboxed: boolean }> => ipcRenderer.invoke('devenv:home'),
  devenvDetect: (): Promise<{
    home: string; homeReadable: boolean; sandboxed: boolean
    zsh: boolean; brewPath: string | null; brewVersion: string | null
    python: string | null; conan: string | null; curl: boolean; git: boolean; tar: boolean
  }> => ipcRenderer.invoke('devenv:detect'),
  devenvFetch: (url: string, timeoutMs?: number): Promise<{ ok: boolean; status?: number; text?: string; err?: string }> =>
    ipcRenderer.invoke('devenv:fetch', url, timeoutMs),
  /* 生态端点发现（Discovery Protocol v2：artifact_repo/catalogs/platform_apis/repositories/runtimes；
     两级降级 live→cache + 构建期种子缓存（无出厂内容硬编码）；URL 已过 https+host 白名单校验，未知字段已剥除 */
  devenvDiscovery: (): Promise<{
    src: 'live' | 'cache' | 'seed' | 'offline'
    doc: {
      artifactRepo?: { base: string; manifest: string; manifestSchema: number; bootstrap?: string }
      repositories: Array<{ id: string; kind: string; role?: string; scope?: string; languages: string[]; recommended?: boolean; url?: string; catalog?: string; searchApi?: string; installScript?: string; trustedHost?: string }>
      runtimes: Record<string, { bootstrap: string; packageRepos: string[] }>
      catalogs?: Record<string, string>
      platformApis?: { base: string; paths: Record<string, string> }
      updatedAt?: string
      updateCheck?: { url: string }
    }
  }> => ipcRenderer.invoke('devenv:discovery'),
  /* 生态清单仓（catalogs + catalog_fingerprints，CDN 直连+指纹零流量跳过）：
     ensure=幂等加载 stats=状态 lookup(name)=适配态+版本 versions(name)=可选版本列表（降序） */
  devenvCatalog: (op: 'ensure' | 'refresh' | 'lookup' | 'versions' | 'stats', name?: string): Promise<unknown> =>
    ipcRenderer.invoke('devenv:catalog', op, name),
  /* 制品操作原生化（装卸/切换全代码执行：下载流+crypto 校验+fs 布局/链接/PATH；
     事件协议与 devenvExec 一致） */
  devenvPkgOp: (op: Record<string, unknown>): Promise<{ ok: boolean; id?: number; err?: string }> =>
    ipcRenderer.invoke('devenv:pkgop', op),
  devenvPkgOpCancel: (id: number): Promise<boolean> => ipcRenderer.invoke('devenv:pkgop-cancel', id),
  /* 环境探测原生化（纯 fs 扫描，零 shell）：运行时版本/current + 工具命令渠道路径 */
  devenvPkgState: (probeCmds: string[], versionCmds?: string[]): Promise<{
    runtimes: Record<string, { versions: string[]; current: string }> & Record<string, unknown>
    bins: Record<string, string>
    localCh: string[]
  }> => ipcRenderer.invoke('devenv:pkg-state', probeCmds, versionCmds),
  /* 工具直跑（argv 形态不经 sh：brew/pip/npm/conan 等外部包管理器调用） */
  devenvRun: (file: string, args: string[], opts?: { cwd?: string; timeoutMs?: number }): Promise<{ ok: boolean; id?: number; err?: string }> =>
    ipcRenderer.invoke('devenv:run', file, args, opts),
  /* npm 全局包扫描（纯 fs） */
  devenvNpmGlobals: (): Promise<Array<{ name: string; ver: string }>> => ipcRenderer.invoke('devenv:npm-globals'),
  /* 本地安装账本（安装成功落 manifest 快照；卸载/离网/更新感知的依据） */
  devenvPkgRegistry: (op: 'get' | 'put' | 'del', name?: string, entry?: { name: string; ver: string; provides: string[]; installedAt: number; repoBase: string; size?: number }) =>
    ipcRenderer.invoke('devenv:pkg-registry', op, name, entry) as Promise<Record<string, { name: string; ver: string; provides: string[]; installedAt: number; repoBase: string; size?: number }>>,
  /* M11 HUE 用户态容器引擎（P0 模式 v1） */
  hueInfo: (): Promise<{ home: string; images: number; jobs: number; disk: number }> => ipcRenderer.invoke('hue:info'),
  hueImages: (): Promise<Array<{ tag: string; id: string; created: number; size: number; source: string; env: string[]; workdir: string; history: string[]; hasSh?: boolean }>> =>
    ipcRenderer.invoke('hue:images'),
  /* 启动环境前校验（缺 /bin/sh / 镜像不存在 / hue-init 未就绪）：
     失败在面板内报可读错误，不开死标签页 */
  hueEnvCheck: (tag: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('hue:env-check', tag),
  hueJobs: (): Promise<Array<{ id: string; image: string; cmd: string; pid: number; started: number; keep: boolean; status: string; code: number | null; ms: number; running: boolean }>> =>
    ipcRenderer.invoke('hue:jobs'),
  huePull: (ref: string): Promise<{ ok: boolean; evId?: number }> => ipcRenderer.invoke('hue:pull', ref),
  hueImport: (tar: string): Promise<{ ok: boolean; evId?: number }> => ipcRenderer.invoke('hue:import', tar),
  huePickFile: (dir: boolean, title?: string): Promise<{ ok: boolean; path?: string; err?: string }> => ipcRenderer.invoke('hue:pick-file', dir, title),
  huePickTar: (): Promise<{ ok: boolean; path?: string; err?: string }> => ipcRenderer.invoke('hue:pick-tar'),
  hueRmImage: (tag: string): Promise<{ ok: boolean; err?: string }> => ipcRenderer.invoke('hue:rm-image', tag),
  hueRun: (tag: string, cmd: string, opts?: { keep?: boolean; env?: string[]; timeoutMs?: number; evId?: number; trace?: boolean; args?: string[]; }): Promise<{ ok: boolean; jobId?: string; evId?: number; err?: string }> =>
    ipcRenderer.invoke('hue:run', tag, cmd, opts),
  hueEnvs: (): Promise<Array<{ ptyId: number; tag: string; started: number; cid: string; name: string }>> => ipcRenderer.invoke('hue:envs'),
  hueContainerPs: (ptyId: number): Promise<Array<{ pid: number; ppid: number; stat: string; comm: string; args: string }> | { error: string }> =>
    ipcRenderer.invoke('hue:container-ps', ptyId),
  hueGenName: (): Promise<string> => ipcRenderer.invoke('hue:gen-name'),
  hueTransferStart: (): Promise<{ ok: boolean; url?: string; err?: string }> => ipcRenderer.invoke('hue:transfer-start'),
  hueTransferStop: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('hue:transfer-stop'),
  hueTransferInfo: (): Promise<{ running: boolean; url: string; files: Array<{ name: string; size: number }> }> => ipcRenderer.invoke('hue:transfer-info'),
  hueRegistriesGet: (): Promise<string[]> => ipcRenderer.invoke('hue:registries-get'),
  hueRegistriesSet: (list: string[]): Promise<{ ok: boolean }> => ipcRenderer.invoke('hue:registries-set', list),
  hueRegistryTest: (url: string): Promise<{ ok: boolean; status?: number; err?: string }> => ipcRenderer.invoke('hue:registry-test', url),
  hueExport: (tag: string): Promise<{ ok: boolean; err?: string; file?: string }> => ipcRenderer.invoke('hue:export', tag),
  hueEnvStop: (ptyId: number): Promise<{ ok: boolean; killed: number }> => ipcRenderer.invoke('hue:env-stop', ptyId),
  hueEnvsStats: (): Promise<Array<{ ptyId: number; procs: number; cpuPct: number; memKB: number; readB: number; writeB: number }>> =>
    ipcRenderer.invoke('hue:envs-stats'),
  hueKillJob: (jobId: string): Promise<boolean> => ipcRenderer.invoke('hue:kill-job', jobId),
  hueRmJob: (jobId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('hue:rm-job', jobId),
  hueJobLog: (jobId: string): Promise<{ ok: boolean; text?: string }> => ipcRenderer.invoke('hue:job-log', jobId),
  hueBuild: (src: string, ctx: string | null, tag: string): Promise<{ ok: boolean; evId?: number }> => ipcRenderer.invoke('hue:build', src, ctx, tag),
  hueGc: (): Promise<{ ok: boolean; evId?: number }> => ipcRenderer.invoke('hue:gc'),
  hueRegistries: (): Promise<string[]> => ipcRenderer.invoke('hue:registries'),
  hueBasePython: (ver?: string): Promise<{ ok: boolean; evId?: number }> => ipcRenderer.invoke('hue:base-python', ver || null),
  /* localStorage 持久化桥（跨 uninstall 存活） */
  persistSave: (data: Record<string, string>): void => { ipcRenderer.send('persist:save', data); },
  /* ECS 任务环境生命周期 */
  taskEnvGet: (): Promise<Record<string, unknown>> => ipcRenderer.invoke('taskenv:get'),
  taskEnvUpdate: (patch: Record<string, unknown>): Promise<Record<string, unknown>> => ipcRenderer.invoke('taskenv:update', patch),
  taskEnvImages: (): Promise<Array<{ tag: string; size: number; source: string }>> => ipcRenderer.invoke('taskenv:images'),
  taskEnvProfile: (lang: string): Promise<Record<string, unknown>> => ipcRenderer.invoke('taskenv:profile', lang),
  /* ECS Worker 密钥管理（secrets_ref 配套） */
  workerSecretPut: (ref: string, val: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('worker:secret-put', ref, val),
  workerSecretExport: (): Promise<Record<string, string>> => ipcRenderer.invoke('worker:secret-export'),
  workerSaveDialog: (defName: string): Promise<{ ok: boolean; path?: string; canceled?: boolean; unsupported?: boolean }> =>
    ipcRenderer.invoke('worker:save-dialog', defName),
  utilSaveBase64: (defName: string, b64: string): Promise<{ ok: boolean; path?: string; canceled?: boolean; err?: string }> =>
    ipcRenderer.invoke('util:save-base64', defName, b64),
  workerSecretDelete: (ref: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('worker:secret-delete', ref),
  fwdList: (): Promise<Array<Record<string, unknown>>> => ipcRenderer.invoke('fwd:list'),
  fwdAdd: (
    sshId: number,
    localPort: number,
    destHost: string,
    destPort: number
  ): Promise<{ ok: boolean; rule?: unknown; error?: string }> =>
    ipcRenderer.invoke('fwd:add', sshId, localPort, destHost, destPort),
  fwdRemove: (id: number): Promise<{ ok: boolean }> => ipcRenderer.invoke('fwd:remove', id),
  fwdSelftest: (): Promise<{ ok: boolean; result?: string; error?: string }> =>
    ipcRenderer.invoke('fwd:selftest'),
  fwdAddSocks: (sshId: number, localPort: number): Promise<{ ok: boolean; rule?: unknown; error?: string }> =>
    ipcRenderer.invoke('fwd:add-socks', sshId, localPort),
  fwdAddRemote: (
    sshId: number,
    remotePort: number,
    destHost: string,
    destPort: number,
    bindAddr?: string
  ): Promise<{ ok: boolean; rule?: unknown; error?: string }> =>
    ipcRenderer.invoke('fwd:add-remote', sshId, remotePort, destHost, destPort, bindAddr),
  fwdRemoveRemote: (sshId: number, remotePort: number): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('fwd:remove-remote', sshId, remotePort),
  fwdSocksSelftest: (): Promise<{ ok: boolean; result?: string; error?: string }> =>
    ipcRenderer.invoke('fwd:socks-selftest'),
  serialCreate: (opts: {
    host: string
    port: number
    serial: { baud: number; dataSize: number; parity: number; stopBits: number }
  }): Promise<{ id: number; shell: string }> => ipcRenderer.invoke('serial:create', opts),
  fileListNotes: (): Promise<{ ok: boolean; root?: string; files?: Array<{ name: string; size: number }>; error?: string }> =>
    ipcRenderer.invoke('file:list-notes'),
  fileReadNote: (name: string, enc?: string): Promise<{ ok: boolean; content?: string; enc?: string; error?: string }> =>
    ipcRenderer.invoke('file:read-note', name, enc),
  fileWriteNote: (name: string, content: string, enc?: string): Promise<{ ok: boolean; path?: string; bytes?: number; error?: string }> =>
    ipcRenderer.invoke('file:write-note', name, content, enc),
  fileDeleteNote: (name: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('file:delete-note', name),
  fileSearchNotes: (q: string): Promise<{ ok: boolean; hits?: Array<{ name: string; line: number; text: string }>; error?: string }> =>
    ipcRenderer.invoke('file:search-notes', q),
  /* M7 插件框架 */
  pluginList: (): Promise<Array<Record<string, unknown>>> => ipcRenderer.invoke('plugin:list'),
  pluginCommands: (): Promise<Array<Record<string, unknown>>> => ipcRenderer.invoke('plugin:commands'),
  pluginSetEnabled: (id: string, on: boolean): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('plugin:set-enabled', id, on),
  pluginExec: (pluginId: string, commandId: string, args?: unknown[]): Promise<{ ok: boolean; result?: string; error?: string }> =>
    ipcRenderer.invoke('plugin:exec', pluginId, commandId, args),
  pluginPanelRender: (pluginId: string, panelId: string, state?: unknown): Promise<{ ok: boolean; html?: string; error?: string }> =>
    ipcRenderer.invoke('plugin:panel-render', pluginId, panelId, state),
  onPluginTerminalWrite: (cb: (text: string) => void): void => {
    ipcRenderer.on('plugin:terminal-write', (_e, text: string) => cb(text))
  },
  onPluginToast: (cb: (text: string) => void): void => {
    ipcRenderer.on('plugin:toast', (_e, text: string) => cb(text))
  },
  sfxUploadBytes: (sshId: number, remoteDir: string, name: string, b64: string): Promise<{ ok: boolean; bytes?: number; error?: string }> =>
    ipcRenderer.invoke('sfx:upload-bytes', sshId, remoteDir, name, b64),
  onPluginOpenPanel: (cb: (pluginId: string, panelId: string) => void): void => {
    ipcRenderer.on('plugin:open-panel', (_e, info: { pluginId: string; panelId: string }) => cb(info.pluginId, info.panelId))
  },
  pluginTabRender: (pluginId: string, tabId: string, state?: unknown): Promise<{ ok: boolean; html?: string; error?: string }> =>
    ipcRenderer.invoke('plugin:tab-render', pluginId, tabId, state),
  onPluginOpenTab: (cb: (pluginId: string, tabId: string) => void): void => {
    ipcRenderer.on('plugin:open-tab', (_e, info: { pluginId: string; tabId: string }) => cb(info.pluginId, info.tabId))
  },
  appVersion: (): Promise<{ version: string; build: string }> =>
    ipcRenderer.invoke('app:get-version'),
  zmSend: (sshId: number, source: 'notes' | 'recv', names: string[]): Promise<{ ok: boolean; count?: number; error?: string }> =>
    ipcRenderer.invoke('zm:send', sshId, source, names),
  openExternal: (url: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('misc:open-external', url),
  keysList: (): Promise<Array<{ name: string; algo: string; bits: number; hasPub: boolean; fp: string }>> =>
    ipcRenderer.invoke('keys:list'),
  keysGenerate: (kind: 'rsa' | 'ecdsa' | 'ed25519', bits: number, name: string, passphrase: string): Promise<{ ok: boolean; error?: string; meta?: { name: string; algo: string; bits: number; fp: string } }> =>
    ipcRenderer.invoke('keys:generate', kind, bits, name, passphrase),
  keysReadPub: (name: string): Promise<{ ok: boolean; line?: string; error?: string }> =>
    ipcRenderer.invoke('keys:read-pub', name),
  keysDelete: (name: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('keys:delete', name),
  gitBranches: (repo: string): Promise<{ current: string; list: string[] }> =>
    ipcRenderer.invoke('git:branches', repo),
  gitCheckout: (repo: string, branch: string): Promise<{ ok: boolean; branch?: string; error?: string }> =>
    ipcRenderer.invoke('git:checkout', repo, branch),
  gitDiffFile: (repo: string, file: string): Promise<{ ok: boolean; existsInHead?: boolean; added?: number; removed?: number; text?: string; truncated?: boolean; error?: string }> =>
    ipcRenderer.invoke('git:diff-file', repo, file),
  telnetCreate: (opts: {
    host: string
    port: number
    cols: number
    rows: number
  }): Promise<{ id: number; shell: string }> => ipcRenderer.invoke('telnet:create', opts),
  sftpList: (id: number, dir: string): Promise<Array<{ name: string; dir: boolean; size: number }>> =>
    ipcRenderer.invoke('sftp:list', id, dir),
  sessList: (): Promise<unknown> => ipcRenderer.invoke('sess:list'),
  /* 设置持久化：主进程文件（localStorage 有落盘延迟，force-stop 丢最后写入） */
  settingsSave: (st: unknown): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('settings:save', st),
  settingsLoad: (): Promise<unknown> => ipcRenderer.invoke('settings:load'),
  /* A21 布局快照：主进程文件持久化（localStorage 有落盘延迟） */
  layoutSave: (snap: unknown): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('layout:save', snap),
  layoutLoad: (): Promise<unknown> => ipcRenderer.invoke('layout:load'),
  sessSaveGroup: (g: { id?: string; name?: string; parentId?: string | null; order?: number }): Promise<unknown> =>
    ipcRenderer.invoke('sess:save-group', g),
  sessDeleteGroup: (id: string): void => {
    ipcRenderer.send('sess:delete-group', id)
  },
  sessSaveProfile: (
    p: Record<string, unknown>,
    password?: string,
    passphrase?: string
  ): Promise<{ id: string }> => ipcRenderer.invoke('sess:save-profile', p, password, passphrase),
  sessDeleteProfile: (id: string): void => {
    ipcRenderer.send('sess:delete-profile', id)
  },
  sessGetSecret: (id: string): Promise<string | null> => ipcRenderer.invoke('sess:get-secret', id),
  sessGetFtpSecret: (id: string): Promise<string | null> => ipcRenderer.invoke('sess:get-ftp-secret', id),
  sessSaveFwdRules: (host: string, rules: Array<Record<string, unknown>>): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('sess:save-fwd-rules', host, rules),
  sessMarkUsed: (id: string): void => {
    ipcRenderer.send('sess:mark-used', id)
  },
  shotCapture: (): Promise<void> => ipcRenderer.invoke('shot:capture'),
  shotProbe: (expr: string): Promise<string | null> => ipcRenderer.invoke('shot:probe', expr),
  workerSmoke: (url: string): Promise<string> => ipcRenderer.invoke('worker:smoke', url),
  workerBootstrapTest: (url: string, token: string): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('worker:bootstrap-test', url, token),
  workerStatus: (): Promise<Record<string, unknown>> => ipcRenderer.invoke('worker:status'),
  workerEnroll: (cfg: Record<string, unknown>): Promise<string> => ipcRenderer.invoke('worker:enroll', cfg),
  workerStop: (): Promise<string> => ipcRenderer.invoke('worker:stop'),
  ciStart: (cfg: { host: string; port: number; name: string; pass: string }): Promise<{ ok: boolean; err?: string }> =>
    ipcRenderer.invoke('ci:start', cfg),
  ciStepOutput: (taskId: number, stepId: string): Promise<string[] | null> => ipcRenderer.invoke('ci:step-output', taskId, stepId),
  ciExportTask: (taskId: number): Promise<{ ok: boolean; path?: string; err?: string; canceled?: boolean }> => ipcRenderer.invoke('ci:export-task', taskId),
    ciStatus: (): Promise<{ running: boolean; pid: number | null; connected: boolean; error: string; logTail: string[]; tasks?: Array<{ id: number; builder: string; startedAt: number; endedAt: number | null; steps: Array<{ id: string; command: string; status: string; rc: number | null; startedAt: number; endedAt: number | null; output: string[] }> }> }> =>
    ipcRenderer.invoke('ci:status'),
  ciStop: (): Promise<string> => ipcRenderer.invoke('ci:stop'),
  ciAutostartSet: (on: boolean): Promise<string> => ipcRenderer.invoke('ci:autostart-set', on),
  ciCfg: (): Promise<{ autostart: boolean; host: string; port: number; name: string }> => ipcRenderer.invoke('ci:cfg'),
  /* OHPCD Runner 宿主（新面板通道；只暴露需求列出的操作，参数校验在主进程；
     票据只进文件不回显，状态里只有「在不在」与录入时间。
     状态与配置只带界面用得上的字段：数据目录、二进制路径、stderr 尾部、只能改文件设置的配置项都不出主进程。
     GitHub 任务来源：登记令牌只经 runnerGithubRegister 这一个通道进主进程，由主进程写进权限 0600 的临时文件交给 Runner，
     登记之后删除；令牌不出现在任何通道的返回值、状态、事件、诊断里 */
  runnerStatus: (): Promise<{
    available: boolean; reason?: string; version?: string
    selfCheck: boolean | null; selfCheckReason?: string
    enabled: boolean
    config?: { enabled: boolean; url: string; hostname?: string; taskTypes?: string[]; capabilities?: string[]; maxConcurrent?: number; logLevel?: string; allowInsecureHttp?: boolean; source?: 'control' | 'github'; github?: { repo: string; name: string; labels?: string[] } }
    running: boolean; pid?: number; waitingTicket: boolean; restarts: number; startedAt?: string
    lastExit?: { code: number | null; signal?: string | null; at: string; byApp?: 'unresponsive' | 'stopping' }
    lastEvent?: { event: string; at: string; task_id?: string; outcome?: string; error?: string }
    isolation?: string
    ticket: { present: boolean; at?: string }
    events: Array<{ event: string; at: string; worker_id?: string; task_id?: string; task_type?: string; outcome?: string; error?: string; conclusion?: string; job_name?: string }>
    restartAt?: string
    stopped: boolean
    /** 这一次停止是用户手动做的并已记下：重新打开应用后仍保持停止 */
    stoppedRemembered?: boolean
    /** 本次运行里 Runner 太久没有心跳（内嵌的 Runner 发心跳时才有）：最后一次心跳的时刻、已经多少秒、连续第几次、是否正在重启、之后还自动不自动重启 */
    unresponsive?: { since: string; seconds: number; count: number; restarting: boolean; final: boolean }
    /** 连续多次无响应之后不再自动重启 */
    hangStopped?: { count: number; windowMs: number }
    installedToolchains: string[]
    configError?: string; insecureHttp?: boolean; effectiveHostname?: string
    needTicketReason?: string
    workerId?: string; runningTasks: string[]
    /** 内嵌的二进制起不来时的原因（下一次拉起成功后清除） */
    spawnError?: string
    /** 本机的工位身份登记在哪个控制面（协议 + 主机 + 端口） */
    registeredOrigin?: string
    /** 工位令牌与注册票据放在哪里：系统关键资产存储（keystore）或应用数据目录里的文件（file） */
    identityStore?: 'keystore' | 'file'
    /** 退回文件方式的原因 */
    identityStoreNote?: string
    /** 上一次运行时身份通道断开（Runner 以退出码 6 结束），正在重新拉起 */
    channelBroken?: boolean
    /** 本次运行里有作业步骤没能装上系统调用过滤 */
    sealUnavailable?: { taskId: string; step: string; reason: string; at: string }
    /** 本次运行里工位处于「清理未完成」（内嵌的 Runner 0.0.3 起）：有目录没能删掉，这期间不接新任务。目录、原因、从何时起；任务留下的另带任务编号 */
    cleanupPending?: { path: string; cleanError: string; taskId?: string; at: string }
    /** GitHub 任务来源的情况：有没有登记、runner 名字的缺省值、是否已连上 GitHub、正在执行与上一个作业 */
    github: {
      registered: boolean
      suggestedName: string
      ready: boolean
      jobName?: string
      /** 连不上 GitHub（Runner 正在重试；恢复之后不再有） */
      unreachable?: { since: string; attempts: number; error: string }
      /** GitHub 已不再接受这份登记，需要移除登记后重新登记（内容是 Runner 的说明） */
      reRegister?: string
      /** 上一个结束的作业（outcome 为 unreported 时结果没有报上去） */
      lastJob?: { taskId: string; jobName: string; outcome: string; conclusion: string; error: string; at: string }
    }
    /** 两个位置（工作台与设置视图里分别写明）：作业工作目录，与配置、登记记录、凭据、日志所在的应用数据目录 */
    locations?: { jobWork: string; jobWorkInHome: boolean; jobWorkFallback: boolean; data: string }
  }> => ipcRenderer.invoke('runner:status'),
  runnerStart: (): Promise<{ ok: boolean; err?: string }> => ipcRenderer.invoke('runner:start'),
  runnerStop: (): Promise<unknown> => ipcRenderer.invoke('runner:stop'),
  runnerUserStop: (): Promise<unknown> => ipcRenderer.invoke('runner:user-stop'),
  runnerConfigGet: (): Promise<{ enabled: boolean; url: string; hostname?: string; taskTypes?: string[]; capabilities?: string[]; maxConcurrent?: number; logLevel?: string; allowInsecureHttp?: boolean; source?: 'control' | 'github'; github?: { repo: string; name: string; labels?: string[] } }> =>
    ipcRenderer.invoke('runner:config:get'),
  /* 控制面地址变了而本机已有登记时，主进程先回 code = control-plane-changed（带原地址与新地址）；
     用户确认后带上 acknowledgeControlPlaneChange 再提交一次。
     source / github：任务来源与 GitHub 来源的设置（仓库地址、runner 名字、标签——不含任何凭据） */
  runnerConfigSet: (patch: {
    enabled?: boolean; url?: string; hostname?: string; taskTypes?: string[]; capabilities?: string[]; maxConcurrent?: number; logLevel?: string; allowInsecureHttp?: boolean
    source?: 'control' | 'github'
    github?: { repo?: string; name?: string; labels?: string[] | string } | null
    acknowledgeControlPlaneChange?: boolean
  }): Promise<{ ok: boolean; err?: string; warn?: string; code?: 'control-plane-changed'; from?: string; to?: string }> =>
    ipcRenderer.invoke('runner:config:set', patch),
  /* 向 GitHub 仓库登记：登记令牌由用户在仓库的 Actions 页面生成（一小时后失效），只在这里用一次。
     移除登记：removed 是被移除的 runner 名字 */
  runnerGithubRegister: (token: string): Promise<{ ok: boolean; err?: string; name?: string }> => ipcRenderer.invoke('runner:github:register', token),
  runnerGithubForget: (): Promise<{ ok: boolean; err?: string; removed?: string }> => ipcRenderer.invoke('runner:github:forget'),
  runnerTicketWrite: (text: string): Promise<{ ok: boolean; err?: string; at?: string }> => ipcRenderer.invoke('runner:ticket:write', text),
  runnerTicketClear: (): Promise<{ ok: boolean; err?: string }> => ipcRenderer.invoke('runner:ticket:clear'),
  runnerLogTail: (lines?: number): Promise<{ ok: boolean; log: string; truncated: boolean }> => ipcRenderer.invoke('runner:log:tail', lines),
  /* 在系统的文件管理器里打开 Runner 的日志目录；系统打不开时 error 是原因 */
  runnerLogDirOpen: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('runner:log-dir:open'),
  /* 作业的实时记录（Runner 0.0.2 起）：从 offset（字节）起读新增的完整记录；offset 是下一次接着读的位置 */
  runnerJobRead: (taskId: string, offset?: number): Promise<{
    ok: boolean; error?: string; records: RunnerJobRecord[]; offset: number; size: number; exists: boolean
  }> => ipcRenderer.invoke('runner:job:read', taskId, offset ?? 0),
  /* 最近几份记录：各带第一条与最后一条 */
  runnerJobsList: (): Promise<{ ok: boolean; jobs: Array<{ id: string; size: number; mtimeMs: number; first: RunnerJobRecord | null; last: RunnerJobRecord | null }> }> =>
    ipcRenderer.invoke('runner:jobs:list'),
  runnerDiag: (): Promise<string> => ipcRenderer.invoke('runner:diag'),
  sysWelcome: (): Promise<{ greet: string; user: string; host: string; date: string; cores: number; load: string; mem: string; uptime: string }> =>
    ipcRenderer.invoke('sys:welcome'),
  remoteStatus: (): Promise<Record<string, unknown>> => ipcRenderer.invoke('remote:status'),
  remoteConfigSet: (patch: Record<string, unknown>): Promise<Record<string, unknown>> => ipcRenderer.invoke('remote:config-set', patch),
  remoteKeyAdd: (name: string, key: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('remote:key-add', name, key),
  remoteKeyRemove: (name: string): void => {
    ipcRenderer.send('remote:key-remove', name)
  },
  remotePairOpen: (seconds: number): Promise<string> => ipcRenderer.invoke('remote:pair-open', seconds),
  remoteKillAll: (): Promise<string> => ipcRenderer.invoke('remote:kill-all'),
  remoteStop: (): Promise<string> => ipcRenderer.invoke('remote:stop'),
  winMin: (): void => {
    ipcRenderer.send('win:min')
  },
  winMax: (): void => {
    ipcRenderer.send('win:max')
  },
  winClose: (): void => {
    ipcRenderer.send('win:close')
  },
  /* 应用菜单的「退出」：退出应用。关掉窗口（winClose）不退出，应用与内嵌的 Runner 继续运行 */
  appQuit: (): void => {
    ipcRenderer.send('app:quit')
  },
  helpGet: (): Promise<string> => ipcRenderer.invoke('help:get'),
  /* 调试通道的入口只在开发版构建里暴露（构建期常量）：正式包里没有这个入口，主进程里也没有对应的处理者 */
  ...(__OHPCD_DEV_BUILD__ ? {
    e2eDirectEnable: (): void => {
      ipcRenderer.send('e2e-direct:enable')
    },
  } : {}),
  sessLogStart: (id: number): Promise<{ ok: boolean; file?: string; error?: string }> =>
    ipcRenderer.invoke('sesslog:start', id),
  sessLogStop: (id: number): Promise<string> => ipcRenderer.invoke('sesslog:stop', id),
  sessLogStatus: (): Promise<Array<{ id: number; file: string; bytes: number }>> =>
    ipcRenderer.invoke('sesslog:status'),
  sessLogFiles: (): Promise<Array<{ file: string; size: number; mtime: number }>> =>
    ipcRenderer.invoke('sesslog:files'),
  sessLogRead: (file: string): Promise<{ ok: boolean; content?: string; error?: string }> =>
    ipcRenderer.invoke('sesslog:read', file),
  sessLogDelete: (file: string): void => {
    ipcRenderer.send('sesslog:delete', file)
  },
  sessLogRename: (file: string, newName: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('sesslog:rename', file, newName),
  diagExport: (opts: { logs?: boolean; debug?: boolean; sess?: boolean; scrub?: boolean }):
    Promise<{ ok: boolean; file?: string; bytes?: number; error?: string }> =>
    ipcRenderer.invoke('diag:export', opts),
  rdpAvailable: (): Promise<boolean> => ipcRenderer.invoke('rdp:available'),
  rdpSelfTest: (): Promise<{ ok: boolean; detail?: string }> => ipcRenderer.invoke('rdp:selftest'),
  rdpConnect: (o: { host: string; port: number; username?: string; password?: string }): Promise<boolean> =>
    ipcRenderer.invoke('rdp:connect', o),
  rdpMouse: (flags: number, x: number, y: number): void => {
    ipcRenderer.send('rdp:mouse', flags, x, y)
  },
  rdpKey: (down: boolean, code: number): void => {
    ipcRenderer.send('rdp:key', down, code)
  },
  rdpClose: (): void => {
    ipcRenderer.send('rdp:close')
  },
  onRdpEvent: (cb: (e: { type: string; x?: number; y?: number; width?: number; height?: number; bgra?: ArrayBuffer; message?: string }) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, ev: { type: string; x?: number; y?: number; width?: number; height?: number; bgra?: ArrayBuffer; message?: string }): void => cb(ev)
    ipcRenderer.on('rdp:event', l)
    return () => { ipcRenderer.removeListener('rdp:event', l) }
  },
  vncConnect: (host: string, port: number): Promise<{ ok: boolean; bridgeId?: number; wsPort?: number; error?: string }> =>
    ipcRenderer.invoke('vnc:connect', host, port),
  vncDisconnect: (bridgeId: number): Promise<string> => ipcRenderer.invoke('vnc:disconnect', bridgeId),
  vncStatus: (): Promise<Array<{ id: number; port: number }>> => ipcRenderer.invoke('vnc:status'),
  ftpConnect: (o: Record<string, unknown>): Promise<{ ok: boolean; connId?: number; error?: string; cwd?: string }> =>
    ipcRenderer.invoke('ftp:connect', o),
  ftpList: (id: number, p: string): Promise<{ ok: boolean; entries?: Array<{ name: string; isDir: boolean; size: number; mtime: number }>; error?: string; cwd?: string }> =>
    ipcRenderer.invoke('ftp:list', id, p),
  ftpDownload: (id: number, rp: string, lp: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ftp:download', id, rp, lp),
  ftpUpload: (id: number, lp: string, rp: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ftp:upload', id, lp, rp),
  ftpDelete: (id: number, p: string, d: boolean): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ftp:delete', id, p, d),
  ftpRename: (id: number, f: string, t: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ftp:rename', id, f, t),
  ftpMkdir: (id: number, p: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ftp:mkdir', id, p),
  ftpClose: (id: number): Promise<string> => ipcRenderer.invoke('ftp:close', id),
  ftpStatus: (): Promise<Array<{ id: number; info: string }>> => ipcRenderer.invoke('ftp:status'),
  /* SSH advanced options (C24/25/26) */
  sshCreateAdvanced: (opts: Record<string, unknown>): Promise<{ id: number; shell: string }> =>
    ipcRenderer.invoke('ssh:create', opts),
  wolSend: (mac: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('net:wol', mac),
  vaultList: (): Promise<{ items: Array<{ ref: string; mode: string }>; mode: string }> => ipcRenderer.invoke('vault:list'),
  vaultDelete: (ref: string): void => { ipcRenderer.send('vault:delete', ref) },
  agentStatus: (): Promise<{ running: boolean; keys: Array<{ name: string; algo: string }>; mode: string }> => ipcRenderer.invoke('agent:status'),
  agentSelftest: (): Promise<{ ok: boolean; results: Array<{ name: string; algo: string; signed: boolean; verified: boolean; error?: string }> }> =>
    ipcRenderer.invoke('agent:selftest'),
  updateCheck: (): Promise<{ currentVersion: string; ok: boolean; data?: { version?: string; notes?: string; downloadUrl?: string }; error?: string }> => ipcRenderer.invoke('update:check'),
  agentsList: (): Promise<Array<Record<string, unknown>>> => ipcRenderer.invoke('agents:list'),
  agentsSave: (p: Record<string, unknown>): Promise<{ id: string }> =>
    ipcRenderer.invoke('agents:save', p),
  agentsDelete: (id: string): void => {
    ipcRenderer.send('agents:delete', id)
  },
  khList: (): Promise<Array<Record<string, unknown>>> => ipcRenderer.invoke('kh:list'),
  khDelete: (key: string): void => {
    ipcRenderer.send('kh:delete', key)
  },
  khTestRotate: (): void => {
    ipcRenderer.send('ssh:kh-test-rotate')
  },
  sfxRoots: (): Promise<Array<{ name: string; path: string }>> => ipcRenderer.invoke('sfx:roots'),
  sfxLocalList: (
    dir: string
  ): Promise<{ ok: boolean; entries?: Array<{ name: string; dir: boolean; size: number }>; error?: string }> =>
    ipcRenderer.invoke('sfx:local-list', dir),
  sfxLocalMkdir: (dir: string, name: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('sfx:local-mkdir', dir, name),
  sfxLocalRename: (dir: string, oldName: string, newName: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('sfx:local-rename', dir, oldName, newName),
  sfxLocalDelete: (dir: string, name: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('sfx:local-delete', dir, name),
  sfxTestFile: (): Promise<string> => ipcRenderer.invoke('sfx:test-file'),
  sfxSftpList: (
    sshId: number,
    dir: string
  ): Promise<{ ok: boolean; entries?: Array<{ name: string; dir: boolean; size: number }>; path?: string; error?: string }> =>
    ipcRenderer.invoke('sfx:sftp-list', sshId, dir),
  sfxSftpMkdir: (sshId: number, p: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('sfx:sftp-mkdir', sshId, p),
  sfxSftpRename: (sshId: number, oldP: string, newP: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('sfx:sftp-rename', sshId, oldP, newP),
  sfxSftpDelete: (sshId: number, p: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('sfx:sftp-delete', sshId, p),
  sfxSftpChmod: (sshId: number, p: string, mode: number): Promise<{ ok: boolean; mode?: number }> =>
    ipcRenderer.invoke('sfx:sftp-chmod', sshId, p, mode),
  sshConnectHeadless: (o: { host: string; port?: number; username: string; password: string }): Promise<{ ok: boolean; id?: number; host?: string; error?: string }> =>
    ipcRenderer.invoke('ssh:connect-headless', o),
  sshDisconnect: (id: number): Promise<{ ok: boolean }> => ipcRenderer.invoke('ssh:disconnect', id),
  sfxTransfer: (
    kind: 'upload' | 'download',
    sshId: number,
    localPath: string,
    remotePath: string
  ): Promise<{ ok: boolean }> => ipcRenderer.invoke('sfx:transfer', kind, sshId, localPath, remotePath),
  sfxPause: (id: number): Promise<{ ok: boolean }> => ipcRenderer.invoke('sfx:pause', id),
  sfxResume: (id: number): Promise<{ ok: boolean }> => ipcRenderer.invoke('sfx:resume', id),
  sfxCancel: (id: number): Promise<{ ok: boolean }> => ipcRenderer.invoke('sfx:cancel', id),
  sfxJobs: (): Promise<Array<Record<string, unknown>>> => ipcRenderer.invoke('sfx:jobs'),
  sfxSetLimit: (bps: number): Promise<{ ok: boolean; bps: number }> =>
    ipcRenderer.invoke('sfx:set-limit', bps),
  sfxGetLimit: (): Promise<number> => ipcRenderer.invoke('sfx:get-limit'),
  sfxEditFetch: (
    sshId: number,
    p: string
  ): Promise<{ ok: boolean; content?: string; size?: number; error?: string }> =>
    ipcRenderer.invoke('sfx:edit-fetch', sshId, p),
  sfxEditSave: (
    sshId: number,
    p: string,
    content: string
  ): Promise<{ ok: boolean; bytes?: number; error?: string }> =>
    ipcRenderer.invoke('sfx:edit-save', sshId, p, content),
  onSfxXfer: (cb: (j: Record<string, unknown>) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, j: Record<string, unknown>): void => cb(j)
    ipcRenderer.on('sfx:xfer', l)
    return () => { ipcRenderer.removeListener('sfx:xfer', l) }
  },
  sshHostkeyAnswer: (reqId: number, ok: boolean): void => {
    ipcRenderer.send('ssh:hostkey-answer', reqId, ok)
  },
  onSshHostkey: (
    cb: (reqId: number, host: string, port: number, fingerprint: string) => void
  ): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, reqId: number, host: string, port: number, fp: string): void =>
      cb(reqId, host, port, fp)
    ipcRenderer.on('ssh:hostkey', l)
    return () => { ipcRenderer.removeListener('ssh:hostkey', l) }
  },
  acpStart: (profile?: {
    name?: string
    cmd?: string
    args?: string
    env?: string
    cwd?: string
  }): Promise<{
    handleId: string
    protocolVersion: number
    profileName: string
    authMethods: Array<{ id: string; name: string; description?: string }>
  }> => ipcRenderer.invoke('acp:start', profile),
  acpSessionNew: (handleId: string, cwd: string): Promise<{ sessionId: string }> =>
    ipcRenderer.invoke('acp:session-new', handleId, cwd),
  acpAuthenticate: (handleId: string, methodId: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('acp:authenticate', handleId, methodId),
  acpSetMode: (handleId: string, sessionId: string, modeId: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('acp:set-mode', handleId, sessionId, modeId),
  acpSetModel: (handleId: string, sessionId: string, modelId: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('acp:set-model', handleId, sessionId, modelId),
  acpPrompt: (handleId: string, sessionId: string, text: string): Promise<{ stopReason: string }> =>
    ipcRenderer.invoke('acp:prompt', handleId, sessionId, text),
  acpCancel: (handleId: string, sessionId: string): void => {
    ipcRenderer.send('acp:cancel', handleId, sessionId)
  },
  acpClose: (handleId: string): Promise<{ code: number }> => ipcRenderer.invoke('acp:close', handleId),
  acpPermissionResponse: (handleId: string, reqId: number, optionId: string): void => {
    ipcRenderer.send('acp:permission-response', handleId, reqId, optionId)
  },
  onAcpUpdate: (cb: (handleId: string, sessionId: string, update: unknown) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, h: string, s: string, u: unknown): void => cb(h, s, u)
    ipcRenderer.on('acp:update', l)
    return () => { ipcRenderer.removeListener('acp:update', l) }
  },
  onAcpPermission: (
    cb: (handleId: string, reqId: number, question: string, options: Array<{ id: string; name: string }>) => void
  ): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, h: string, r: number, q: string, o: Array<{ id: string; name: string }>): void => cb(h, r, q, o)
    ipcRenderer.on('acp:permission', l)
    return () => { ipcRenderer.removeListener('acp:permission', l) }
  },
  onAcpStop: (cb: (handleId: string, sessionId: string, stopReason: string) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, h: string, sid: string, r: string): void => cb(h, sid, r)
    ipcRenderer.on('acp:stop', l)
    return () => { ipcRenderer.removeListener('acp:stop', l) }
  },
  onAcpExit: (cb: (handleId: string, code: number) => void): (() => void) => {
    const l = (_e: Electron.IpcRendererEvent, h: string, c: number): void => cb(h, c)
    ipcRenderer.on('acp:exit', l)
    return () => { ipcRenderer.removeListener('acp:exit', l) }
  }
}

export type TerminalApi = typeof api

contextBridge.exposeInMainWorld('terminal', api)
