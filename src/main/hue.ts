/* M11 HUE 用户态容器引擎（v1 · P0 环境包模式 + OCI 镜像层）
 *
 * 设计出处：harmony-usermode-container-design.md（HUE = Harmony Usermode Engine）。
 * v1 边界（诚实声明）：
 *  - 沙箱 = P0 语义：env -i 白名单 + 独立 HOME + 一次性 Job 目录 + trap 清理 + 超时看门狗；
 *    无路径隔离（Path Shim 是后续 native 组件，参考 rsp-deps 模式引入）
 *  - 镜像 = OCI：pull（manifest/manifest-list/blobs + sha256 校验）与 docker-save/OCI-layout
 *    tar 导入；rootfs 逐层解包 + whiteout（.wh. / .wh..wh..opq）处理
 *  - build = Dockerfile 子集解释器（FROM scratch|RUNCOPY/ADD(本地)/ENV/WORKDIR/LABEL/ARG），
 *    指令级内容寻址缓存；v1 不生成层 tar（POC 全量拷贝策略，设计 §3.3 路线 3）
 *  - Job 生命周期：默认 --rm 即起即毁；--keep 保留可接续；孤儿自愈在引擎初始化时执行（§4.4）
 */
import { BrowserWindow, ipcMain } from 'electron'
import { dialog } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import * as http from 'http'
import * as os from 'os'
import * as fs from 'fs'
import * as fsp from 'fs/promises'
import * as path from 'path'
import * as crypto from 'crypto'
import { ptyDebugLog } from './pty'

let getWin: () => BrowserWindow | null = () => null
let hueHome = ''
/* 进程内 .node/native tracer 路线已废弃（2026-10-16 真机实证：Electron 运行时 SIGCHLD
 * 处理与进程内 ptrace 不相容，主进程必崩）——容器执行统一走独立 hue-init 子进程。 */

/* ---------------- 存储 ---------------- */

interface HueImageMeta {
  id: string
  tag: string                 /* name:tag */
  created: number
  size: number
  layers: string[]            /* blob digests（pull/import）；build 为 [] */
  env: string[]               /* KEY=VAL */
  workdir: string
  shell?: string              /* 默认解释器，缺省 /bin/sh */
  source: 'pull' | 'import' | 'build'
  history: string[]           /* build 指令记录 */
}
interface HueJobMeta {
  id: string
  image: string
  cmd: string
  pid: number
  started: number
  keep: boolean
  status: 'running' | 'done' | 'failed' | 'killed'
  code: number | null
  ms: number
}

function p(...seg: string[]): string { return path.join(hueHome, ...seg) }
function metaFile(): string { return p('meta', 'images.json') }
function jobsFile(): string { return p('meta', 'jobs.json') }

function ensureDirs(): void {
  for (const d of ['blobs/sha256', 'roots', 'meta', 'tmp', 'cache']) fs.mkdirSync(p(d), { recursive: true })
}
function readJson<T>(f: string, dflt: T): T {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')) as T } catch { return dflt }
}
function writeJson(f: string, v: unknown): void {
  fs.mkdirSync(path.dirname(f), { recursive: true })
  fs.writeFileSync(f, JSON.stringify(v, null, 2), 'utf8')
}
function shOf(cmd: string): { file: string; args: string[] } {
  if (process.platform === 'win32') return { file: process.env.ComSpec || 'cmd.exe', args: ['/c', cmd] }
  if ((process.platform as string) === 'openharmony' || (process.platform as string) === 'ohos')   /* 'openharmony' 不在 Node 的 Platform 类型里 */
    return { file: '/system/bin/sh', args: ['-c', cmd] }
  return { file: '/bin/sh', args: ['-c', cmd] }
}
/** 同步收集式 shell（引擎内部用：tar/du/rm 等） */
function shell(cmd: string, timeoutMs = 120000): Promise<{ code: number | null; out: string; err: string }> {
  return new Promise((resolve) => {
    const sh = shOf(cmd)
    let out = '', err = ''
    try {
      const proc = spawn(sh.file, sh.args, { cwd: hueHome, stdio: ['ignore', 'pipe', 'pipe'] })
      const timer = setTimeout(() => { try { proc.kill('SIGKILL') } catch { /* gone */ } }, timeoutMs)
      proc.stdout!.setEncoding('utf8'); proc.stderr!.setEncoding('utf8')
      proc.stdout!.on('data', (d: string) => { out += d })
      proc.stderr!.on('data', (d: string) => { err += d })
      proc.on('error', () => { clearTimeout(timer); resolve({ code: -1, out, err }) })
      proc.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }) })
    } catch (e) { resolve({ code: -1, out, err: String(e) }) }
  })
}
function send(event: string, payload: unknown): void {
  const w = getWin()
  if (w && !w.isDestroyed()) w.webContents.send(event, payload)
}
/** 进度行（渲染层以 inf 行呈现；id 复用 devenv 事件通道） */
function prog(id: number, line: string): void {
  send('devenv:data', { id, kind: 'inf', line })
}

/* ---------------- 镜像表 ---------------- */

function imagesAll(): Record<string, HueImageMeta> { return readJson<Record<string, HueImageMeta>>(metaFile(), {}) }
function imageSave(m: HueImageMeta): void { const all = imagesAll(); all[m.tag] = m; writeJson(metaFile(), all) }
function imageGet(tag: string): HueImageMeta | null { return imagesAll()[tag] || null }
function newId(): string { return 'i' + crypto.randomBytes(8).toString('hex') }
function dirSize(dir: string, acc = { n: 0 }): number {
  let total = 0
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, e.name)
      if (e.isDirectory()) total += dirSize(fp, acc)
      else { try { total += fs.statSync(fp).size } catch { /* gone */ } }
    }
  } catch { /* gone */ }
  acc.n = total
  return total
}

/* ---------------- OCI 层应用（whiteout） ---------------- */

/** 把一个 layer tar 解进 rootDir，处理 .wh. 删除标记（设计 §3.3 Rootfs Builder） */
async function applyLayer(blob: string, rootDir: string): Promise<string> {
  const r1 = await shell(`tar -tf ${q(blob)} 2>/dev/null | head -20000`)
  const names = r1.out.split('\n').map((s) => s.trim()).filter(Boolean)
  const markers = names.filter((n) => /(^|\/)\.wh\./.test(n))
  const r2 = await shell(`tar -xf ${q(blob)} -C ${q(rootDir)} 2>/dev/null`)
  if (r2.code !== 0 && r1.code !== 0) return 'tar-fail:' + r2.err.slice(0, 80)
  /* 修复执行权限：tar 保留源权限（cmd-pkgs 打包时 644），bin/ 下全部 +x */
  await shell(`chmod -R 755 ${q(path.join(rootDir, 'bin'))} 2>/dev/null; true`)
  /* whiteout：先处理 opq（清空目录下低层内容），再处理普通 .wh.<name>（删同名兄弟） */
  for (const m of markers) {
    const phys = path.join(rootDir, m)
    const dir = path.dirname(phys)
    const base = path.basename(m)
    try {
      if (base === '.wh..wh..opq') {
        for (const e of fs.readdirSync(dir)) {
          if (e !== '.wh..wh..opq') { await shell(`rm -rf ${q(path.join(dir, e))}`) }
        }
        fs.rmSync(phys, { force: true })
      } else if (base.startsWith('.wh.')) {
        const target = path.join(dir, base.slice(4))
        await shell(`rm -rf ${q(target)}`)
        fs.rmSync(phys, { force: true })
      }
    } catch { /* 标记对应内容不存在 */ }
  }
  return ''
}
function q(s: string): string { return "'" + s.replace(/'/g, "'\\''") + "'" }

/* ---------------- OCI Registry 客户端（pull） ---------------- */

interface OciManifest {
  schemaVersion: number
  mediaType?: string
  manifests?: Array<{ digest: string; platform?: { architecture?: string; os?: string } }>
  config?: { digest: string }
  layers?: Array<{ digest: string; size: number }>
}

function registries(): string[] {
  /* 实测（2026-10-09）：registry.cnb.cool 301 跳转不可用；docker.cnb.cool 为标准
   * OCI registry（401+Bearer token 流），但匿名拉取 DENIED——需在 meta/registries.json
   * 配置可匿名访问的 registry 或后续扩展认证。 */
  return readJson<string[]>(p('meta', 'registries.json'), ['https://docker.cnb.cool'])
}

/* ---------------- 传输服务（PC 浏览器 ↔ 设备文件交换） ----------------
 * 向导用：上传构建上下文 / 导入 tar（PC→设备）、下载导出镜像（设备→PC）。
 * 临时 http server：GET / 上传页，POST /up?name= 原始体上传，GET /dl/<f> 下载。 */
let xferServer: http.Server | null = null
let xferPort = 0
function xferDir(): string { return p('transfer') }
function xferUrl(): string {
  const ifs = os.networkInterfaces()
  let ip = ''
  for (const list of Object.values(ifs)) {
    for (const it of list || []) {
      if (it.family === 'IPv4' && !it.internal) { ip = it.address; break }
    }
    if (ip) break
  }
  return 'http://' + (ip || '127.0.0.1') + ':' + xferPort
}
function xferPageHtml(): string {
  return '<!doctype html><html><head><meta charset="utf-8"><title>HUE 传输</title>' +
    '<style>body{font-family:system-ui;background:#12161d;color:#e6e9ef;max-width:640px;margin:40px auto;padding:0 16px}' +
    'h2{font-size:16px}#drop{border:2px dashed #3c4658;border-radius:8px;padding:40px;text-align:center;color:#8b93a1;margin:16px 0}' +
    '#drop.on{border-color:#4c8dff;color:#4c8dff}button{background:#4c8dff;color:#fff;border:none;border-radius:4px;padding:8px 16px;cursor:pointer}' +
    '.f{display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #232a36;font-size:13px}' +
    '.f a{color:#4c8dff;text-decoration:none;margin-left:auto}</style></head><body>' +
    '<h2>HUE 传输</h2><div>把文件拖到下面虚线框（或点击选择），上传后设备端会自动收到。</div>' +
    '<div id="drop">拖拽文件到这里，或 <input type="file" multiple></div>' +
    '<div id="st" style="color:#8b93a1;font-size:12px"></div><h2>设备上的文件（点击下载）</h2><div id="list"></div>' +
    '<script>' +
    'const drop=document.getElementById("drop"),st=document.getElementById("st"),inp=drop.querySelector("input");' +
    'async function refresh(){const r=await fetch("/list");const j=await r.json();' +
    'document.getElementById("list").innerHTML=j.map(f=>"<div class=f><span>"+f.name+"</span><span style=color:#5c6470>"+f.size+"B</span><a href=/dl/"+encodeURIComponent(f.name)+">下载</a></div>").join("")||"<div style=color:#5c6470>（空）</div>"}' +
    'async function up(fs){for(const f of fs){st.textContent="上传中 "+f.name+" …";' +
    'const r=await fetch("/up?name="+encodeURIComponent(f.name),{method:"POST",body:f});' +
    'st.textContent=r.ok?("已收到 "+f.name):("失败 "+f.name)}refresh()}' +
    'drop.onclick=()=>inp.click();inp.onchange=()=>up(inp.files);' +
    'drop.ondragover=e=>{e.preventDefault();drop.classList.add("on")};' +
    'drop.ondragleave=()=>drop.classList.remove("on");' +
    'drop.ondrop=e=>{e.preventDefault();up(e.dataTransfer.files)};refresh()' +
    '</script></body></html>'
}
export function hueTransferStart(): { ok: boolean; url?: string; err?: string } {
  if (xferServer && xferPort) return { ok: true, url: xferUrl() }
  try {
    fs.mkdirSync(xferDir(), { recursive: true })
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url || '/', 'http://x')
      try {
        if (req.method === 'GET' && u.pathname === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(xferPageHtml())
        } else if (req.method === 'POST' && u.pathname === '/up') {
          const name = String(u.searchParams.get('name') || '').replace(/[\/]/g, '_').slice(0, 120) || 'unnamed'
          const dest = path.join(xferDir(), name)
          const out = fs.createWriteStream(dest)
          req.pipe(out)
          out.on('finish', () => {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: true, name, size: fs.statSync(dest).size }))
            ptyDebugLog('hue', `xfer-recv ${name} (${fs.statSync(dest).size}B)`)
          })
          out.on('error', () => { res.writeHead(500); res.end('{}') })
        } else if (req.method === 'GET' && u.pathname === '/list') {
          const list: Array<{ name: string; size: number }> = []
          for (const f of fs.readdirSync(xferDir())) {
            try { list.push({ name: f, size: fs.statSync(path.join(xferDir(), f)).size }) } catch { /* gone */ }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(list))
        } else if (req.method === 'GET' && u.pathname.startsWith('/dl/')) {
          const name = decodeURIComponent(u.pathname.slice(4)).replace(/[\/]/g, '_')
          const fp = path.join(xferDir(), name)
          if (!fs.existsSync(fp)) { res.writeHead(404); res.end('no such file'); return }
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="' + name + '"' })
          fs.createReadStream(fp).pipe(res)
        } else {
          res.writeHead(404); res.end('not found')
        }
      } catch (e) {
        res.writeHead(500); res.end(String(e))
      }
    })
    srv.listen(0, '0.0.0.0', () => {
      xferPort = (srv.address() as { port: number }).port
      ptyDebugLog('hue', `xfer-start ${xferUrl()}`)
    })
    srv.on('error', (e) => { ptyDebugLog('hue', 'xfer-error ' + String(e)) })
    xferServer = srv
    /* 端口就绪前返回（listen 回调毫秒级），渲染层拿到 url 后重试一次即可 */
    return { ok: true, url: 'pending' }
  } catch (e) {
    return { ok: false, err: String(e) }
  }
}
export function hueTransferStop(): void {
  if (xferServer) { try { xferServer.close() } catch { /* noop */ } xferServer = null; xferPort = 0 }
}
export function hueTransferInfo(): { running: boolean; url: string; files: Array<{ name: string; size: number }> } {
  const files: Array<{ name: string; size: number }> = []
  try {
    for (const f of fs.readdirSync(xferDir())) {
      try { files.push({ name: f, size: fs.statSync(path.join(xferDir(), f)).size }) } catch { /* gone */ }
    }
  } catch { /* no dir */ }
  return { running: !!(xferServer && xferPort), url: xferPort ? xferUrl() : '', files }
}

/* ---------------- registry 管理（向导内嵌） ---------------- */
export function hueRegistriesGet(): string[] { return registries() }
export function hueRegistriesSet(list: string[]): { ok: boolean } {
  const clean = list.map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
  fs.mkdirSync(p('meta'), { recursive: true })
  fs.writeFileSync(p('meta', 'registries.json'), JSON.stringify(clean, null, 2))
  return { ok: true }
}
export async function hueRegistryTest(url: string): Promise<{ ok: boolean; status?: number; err?: string }> {
  try {
    const base = url.replace(/\/$/, '')
    const r = await fetch(base + '/v2/', { redirect: 'follow', signal: AbortSignal.timeout(6000) }).catch((e) => null)
    if (!r) return { ok: false, err: '网络不可达' }
    if (r.status === 200 || r.status === 401) return { ok: true, status: r.status }
    return { ok: false, status: r.status, err: 'HTTP ' + r.status }
  } catch (e) {
    return { ok: false, err: String(e) }
  }
}

/* ---------------- 导出 tar（标准镜像交换格式） ---------------- */
export async function hueExport(tag: string, evId: number): Promise<{ ok: boolean; err?: string; file?: string }> {
  const img = imageGet(tag)
  if (!img) return { ok: false, err: '镜像不存在' }
  if (hueEnvList().some((e) => e.tag === tag)) return { ok: false, err: '镜像使用中，先停止容器' }
  await new Promise((r) => setTimeout(r, 150))
  prog(evId, `导出 ${tag}（标准镜像交换格式）…`)
  const stage = p('tmp', 'export-' + Date.now().toString(36))
  fs.mkdirSync(stage, { recursive: true })
  try {
    const safeName = tag.replace(/[/:]/g, '_')
    /* 1) layer.tar：rootfs 全量 */
    prog(evId, '打包 rootfs…')
    let r = await shell(`tar -cf ${q(path.join(stage, 'layer.tar'))} -C ${q(p('roots', img.id))} .`, 600000)
    if (r.code !== 0) return { ok: false, err: 'tar rootfs' }
    /* 2) config.json */
    const cfg = { architecture: 'arm64', os: 'linux', config: { Env: img.env || [], WorkingDir: img.workdir || '/' }, history: (img.history || []).map((c) => { const sp = c.indexOf(' '); return { created_by: c } }) }
    fs.writeFileSync(path.join(stage, 'config.json'), JSON.stringify(cfg))
    /* 3) manifest.json（docker save 单镜像格式） */
    fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify([{ Config: 'config.json', RepoTags: [tag], Layers: ['layer.tar'] }]))
    /* 4) 外层 tar → 传输目录 */
    const outFile = path.join(xferDir(), safeName + '.tar')
    fs.mkdirSync(xferDir(), { recursive: true })
    r = await shell(`tar -cf ${q(outFile)} -C ${q(stage)} layer.tar config.json manifest.json`, 300000)
    if (r.code !== 0) return { ok: false, err: 'tar outer' }
    prog(evId, `已导出 ${tag} → ${outFile}（${Math.round(fs.statSync(outFile).size / 1024)}KB）`)
    ptyDebugLog('hue', `export ${tag} → ${outFile}`)
    return { ok: true, file: outFile }
  } finally {
    await shell(`rm -rf ${q(stage)}`)
  }
}

async function ociGet(base: string, url: string, accept: string, token?: string): Promise<{ ok: boolean; status: number; text?: string; auth?: string }> {
  const headers: Record<string, string> = { Accept: accept }
  if (token) headers.Authorization = 'Bearer ' + token
  const r = await fetch(base + url, { headers, redirect: 'follow' })
  if (r.status === 401) {
    const wa = r.headers.get('www-authenticate') || ''
    const realm = /realm="([^"]+)"/.exec(wa)?.[1]
    const service = /service="([^"]+)"/.exec(wa)?.[1]
    return { ok: false, status: 401, auth: realm ? `${realm}?service=${encodeURIComponent(service || '')}` : undefined }
  }
  const text = await r.text()
  return { ok: r.ok, status: r.status, text }
}

async function ociToken(base: string, repo: string): Promise<string | null> {
  const probe = await fetch(`${base}/v2/`, { redirect: 'follow' }).catch(() => null)
  if (!probe || probe.status !== 401) return null
  const wa = probe.headers.get('www-authenticate') || ''
  const realm = /realm="([^"]+)"/.exec(wa)?.[1]
  const service = /service="([^"]+)"/.exec(wa)?.[1]
  if (!realm) return null
  const scope = `repository:${repo}:pull`
  const turl = `${realm}?service=${encodeURIComponent(service || '')}&scope=${encodeURIComponent(scope)}`
  const tr = await fetch(turl, { redirect: 'follow' }).catch(() => null)
  if (!tr || !tr.ok) return null
  try { const j = JSON.parse(await tr.text()); return j.token || j.access_token || null } catch { return null }
}

/** 流式下载 blob 到 dest 并校验 sha256（设计 §3.2 完整性要求） */
async function fetchToFile(url: string, dest: string, headers: Record<string, string>, digest: string): Promise<{ ok: boolean; err?: string }> {
  try {
    const r = await fetch(url, { headers, redirect: 'follow' })
    if (!r.ok || !r.body) return { ok: false, err: 'HTTP ' + r.status }
    const hash = crypto.createHash('sha256')
    const out = fs.createWriteStream(dest + '.tmp')
    const reader = r.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const buf = Buffer.from(value)
      hash.update(buf)
      if (!out.write(buf)) await new Promise<void>((res) => out.once('drain', () => res()))
    }
    await new Promise<void>((res) => out.end(res))
    const got = 'sha256:' + hash.digest('hex')
    if (got !== digest) { fs.rmSync(dest + '.tmp', { force: true }); return { ok: false, err: `digest mismatch got=${got.slice(7, 19)}` } }
    fs.renameSync(dest + '.tmp', dest)
    return { ok: true }
  } catch (e) { return { ok: false, err: String(e) } }
}

/* ---------------- generic 制品仓拉取（ophcd.pkg 格式） ----------------
 * 从通用制品仓下载 HUE 镜像：manifest.json → 找 category=image 条目
 * → 下载 tar → sha256 校验 → 走 hueImport 导入链路。 */
async function huePullGeneric(ref: string, evId: number): Promise<{ ok: boolean; err?: string }> {
  let name = ref, ver = ''
  const at = ref.lastIndexOf('@')
  if (at > 0) { name = ref.slice(0, at); ver = ref.slice(at + 1) }
  const base = 'https://artifacts-cn-beijing.volces.com/repository/ophcd.pkg'

  const mr = await fetch(`${base}/manifest.json`, { redirect: 'follow' }).catch(() => null)
  if (!mr || !mr.ok) return { ok: false, err: `manifest HTTP ${mr ? mr.status : 'unreachable'}` }
  const manifest = await mr.json().catch(() => null) as { packages: Record<string, { category?: string; versions?: Record<string, { path: string; size?: number; sha256?: string; hue_meta?: { shell?: string; env?: string[] } }> }> } | null
  if (!manifest || !manifest.packages) return { ok: false, err: 'manifest parse' }

  const pkg = manifest.packages[name]
  if (!pkg) return { ok: false, err: `镜像 ${name} 不在制品仓中` }
  if (pkg.category !== 'image') return { ok: false, err: `${name} 不是 image 类型` }

  const versions = pkg.versions || {}
  let vkey = ''
  if (ver) {
    vkey = Object.keys(versions).find((k) => k.endsWith('/' + ver)) || ''
    if (!vkey) return { ok: false, err: `版本 ${ver} 不存在` }
  } else {
    const kernelVer = (() => {
      try { return 'kernel-' + os.release().split('.').slice(0, 3).join('.') } catch { return '' }
    })()
    const keys = Object.keys(versions)
    vkey = keys.find((k) => k.startsWith(kernelVer + '/'))
           || keys.find((k) => k.startsWith('all/'))
           || keys.sort().pop() || ''
    if (!vkey) return { ok: false, err: '无可用版本' }
  }
  const entry = versions[vkey]
  prog(evId, `${name} ${vkey.split('/').pop()} · ${Math.round((entry.size || 0) / 1048576)}MB`)

  const tarUrl = `${base}/${entry.path}`
  const dest = p('transfer', `${name}-${vkey.split('/').pop()}.tar`)
  fs.mkdirSync(p('transfer'), { recursive: true })
  const fr = await fetchToFile(tarUrl, dest, {}, '')
  if (!fr.ok) return { ok: false, err: `下载失败: ${fr.err}` }

  if (entry.sha256) {
    const got = crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex')
    if (got !== entry.sha256) {
      fs.rmSync(dest, { force: true })
      return { ok: false, err: 'sha256 校验失败' }
    }
  }

  const ir = await hueImport(dest, evId)
  if (!ir.ok) return { ok: false, err: `导入失败: ${ir.err}` }

  if (entry.hue_meta) {
    const all = imagesAll()
    const lastTag = Object.keys(all).pop()
    if (lastTag) {
      const m = all[lastTag]
      if (entry.hue_meta.shell) m.shell = entry.hue_meta.shell
      if (entry.hue_meta.env) m.env = entry.hue_meta.env
      writeJson(metaFile(), all)
    }
  }

  ptyDebugLog('hue', `generic-pull ${name}@${vkey}`)
  return { ok: true }
}

/* ---------------- URL 直接下载镜像 ----------------
 * 用户输入完整 URL（http/https）→ 下载 tar → 导入。
 * 支持 docker save 格式与 OCI layout 的 tar。 */
async function huePullUrl(url: string, evId: number): Promise<{ ok: boolean; err?: string }> {
  const fname = url.split('/').pop()?.split('?')[0] || 'image.tar'
  prog(evId, `下载 ${fname} …`)
  const dest = p('transfer', fname)
  fs.mkdirSync(p('transfer'), { recursive: true })
  const fr = await fetchToFile(url, dest, {}, '')
  if (!fr.ok) return { ok: false, err: `下载失败: ${fr.err}` }

  const ir = await hueImport(dest, evId)
  if (!ir.ok) return { ok: false, err: `导入失败: ${ir.err}` }
  ptyDebugLog('hue', `url-pull ${url}`)
  return { ok: true }
}

async function huePull(ref: string, evId: number): Promise<{ ok: boolean; err?: string }> {
  /* URL 直接下载 | generic: 前缀走通用制品仓 */
  if (/^https?:\/\//.test(ref.trim())) return huePullUrl(ref.trim(), evId)
  if (ref.startsWith('generic:')) return huePullGeneric(ref.slice(8), evId)
  /* ref: [registry/]name[:tag] */
  let registry = registries()[0]
  let rest = ref
  /* registry 前缀：host/ 或 host:port/（docker reference 语义：首段含 . 或 : 才是 registry） */
  const m = /^((?:[a-z0-9.-]+\.[a-z]{2,}|[a-z0-9.-]+:[0-9]+)\/)?(.+)$/.exec(ref.trim())
  if (m && m[1]) {
    const host = m[1].replace(/\/$/, '')
    /* 内网/IP registry 走 http（docker 对 localhost 的扩展惯例；公网域名保持 https） */
    const intranet = /^(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
    registry = (intranet ? 'http://' : 'https://') + host
    rest = m[2]
  }
  let name = rest, tag = 'latest'
  const ci = rest.lastIndexOf(':')
  if (ci > 0 && !rest.slice(ci).includes('/')) { name = rest.slice(0, ci); tag = rest.slice(ci + 1) }
  prog(evId, `pull ${name}:${tag} from ${registry}`)
  const token = await ociToken(registry, name)
  const hdr: Record<string, string> = token ? { Authorization: 'Bearer ' + token } : {}
  /* manifest（index → arm64 选择） */
  const ACC = 'application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json'
  let mr = await ociGet(registry, `/v2/${name}/manifests/${tag}`, ACC, token || undefined)
  if (!mr.ok || !mr.text) return { ok: false, err: `manifest HTTP ${mr.status}` }
  let mf: OciManifest
  try { mf = JSON.parse(mr.text) } catch { return { ok: false, err: 'manifest parse' } }
  if (Array.isArray(mf.manifests)) {
    const pick = mf.manifests.find((x) => x.platform?.architecture === 'arm64') || mf.manifests[0]
    if (!pick) return { ok: false, err: 'empty index' }
    mr = await ociGet(registry, `/v2/${name}/manifests/${pick.digest}`, ACC, token || undefined)
    if (!mr.ok || !mr.text) return { ok: false, err: 'arch manifest HTTP ' + mr.status }
    mf = JSON.parse(mr.text)
  }
  const layers = mf.layers || []
  prog(evId, `manifest ok · ${layers.length} 层 · config ${mf.config?.digest?.slice(7, 19) || '?'}`)
  /* config → env/workdir */
  let env: string[] = [], workdir = '/'
  if (mf.config?.digest) {
    const cr = await fetch(`${registry}/v2/${name}/blobs/${mf.config.digest}`, { headers: hdr, redirect: 'follow' }).catch(() => null)
    if (cr && cr.ok) {
      try {
        const cfg = JSON.parse(await cr.text())
        env = (cfg.config?.Env || []).map(String)
        workdir = cfg.config?.WorkingDir || '/'
      } catch { /* 容错 */ }
    }
  }
  /* layers → blobs（digest 去重） */
  for (let i = 0; i < layers.length; i++) {
    const dg = layers[i].digest
    const dest = p('blobs', 'sha256', dg.slice(7))
    if (fs.existsSync(dest)) { prog(evId, `[${i + 1}/${layers.length}] 已有 blob ${dg.slice(7, 19)}`); continue }
    prog(evId, `[${i + 1}/${layers.length}] 下载 ${dg.slice(7, 19)} (${Math.round((layers[i].size || 0) / 1048576)}MB)`)
    const fr = await fetchToFile(`${registry}/v2/${name}/blobs/${dg}`, dest, hdr, dg)
    if (!fr.ok) return { ok: false, err: `blob ${dg.slice(7, 19)}: ${fr.err}` }
  }
  /* rootfs */
  const id = newId()
  const rootDir = p('roots', id)
  fs.mkdirSync(rootDir, { recursive: true })
  for (let i = 0; i < layers.length; i++) {
    prog(evId, `[层 ${i + 1}/${layers.length}] 解包`)
    const err = await applyLayer(p('blobs', 'sha256', layers[i].digest.slice(7)), rootDir)
    if (err) return { ok: false, err: 'layer ' + err }
  }
  const tagFull = `${name.split('/').pop()}:${tag}`
  imageSave({ id, tag: tagFull, created: Date.now(), size: dirSize(rootDir), layers: layers.map((l) => l.digest), env, workdir, source: 'pull', history: [] })
  prog(evId, `镜像就绪 ${tagFull} (root ${id})`)
  ptyDebugLog('hue', `pull ${tagFull} layers=${layers.length}`)
  return { ok: true }
}

/* ---------------- docker-save / OCI-layout 导入 ---------------- */

async function hueImport(tarPath: string, evId: number): Promise<{ ok: boolean; err?: string }> {
  if (!tarPath.startsWith(hueHome)) {
    /* 仅允许 HOME 内的 tar（受控面） */
    if (!tarPath.startsWith(path.dirname(hueHome))) return { ok: false, err: 'path-denied' }
  }
  const stage = p('tmp', 'import-' + Date.now())
  fs.mkdirSync(stage, { recursive: true })
  const r = await shell(`tar -xf ${q(tarPath)} -C ${q(stage)}`)
  if (r.code !== 0) return { ok: false, err: 'tar extract' }
  let layerTars: string[] = [], env: string[] = [], workdir = '/'
  const mfJson = path.join(stage, 'manifest.json')      /* docker save */
  const idxJson = path.join(stage, 'index.json')        /* OCI layout */
  let repoTag = 'imported:' + Date.now().toString(36)
  if (fs.existsSync(mfJson)) {
    try {
      const arr = JSON.parse(fs.readFileSync(mfJson, 'utf8'))
      const first = arr[0] || {}
      if (first.RepoTags?.[0]) repoTag = String(first.RepoTags[0])
      layerTars = (first.Layers || []).map((l: string) => path.join(stage, l))
      const cfgPath = path.join(stage, first.Config || '')
      if (first.Config && fs.existsSync(cfgPath)) {
        const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
        env = (cfg.config?.Env || []).map(String)
        workdir = cfg.config?.WorkingDir || '/'
      }
    } catch (e) { return { ok: false, err: 'manifest.json parse' } }
  } else if (fs.existsSync(idxJson)) {
    try {
      const idx = JSON.parse(fs.readFileSync(idxJson, 'utf8'))
      const mdg = idx.manifests?.[0]?.digest
      if (!mdg) return { ok: false, err: 'index empty' }
      const mfp = path.join(stage, 'blobs', mdg.replace('sha256:', '').slice(0, 2), mdg.replace('sha256:', ''))
      const m2 = JSON.parse(fs.readFileSync(mfp, 'utf8'))
      layerTars = (m2.layers || []).map((l: { digest: string }) => path.join(stage, 'blobs', l.digest.replace('sha256:', '').slice(0, 2), l.digest.replace('sha256:', '')))
      if (m2.annotations?.['org.opencontainers.image.ref.name']) repoTag = String(m2.annotations['org.opencontainers.image.ref.name'])
    } catch (e) { return { ok: false, err: 'index.json parse' } }
  } else {
    /* 裸 rootfs tar：整包作为单层 */
    layerTars = [tarPath]
    repoTag = 'imported:' + Date.now().toString(36)
  }
  /* 层入 blobs（digest 化）+ rootfs */
  const id = newId()
  const rootDir = p('roots', id)
  fs.mkdirSync(rootDir, { recursive: true })
  const digests: string[] = []
  for (let i = 0; i < layerTars.length; i++) {
    const buf = fs.readFileSync(layerTars[i])
    const dg = 'sha256:' + crypto.createHash('sha256').update(buf).digest('hex')
    const dest = p('blobs', 'sha256', dg.slice(7))
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, buf)
    digests.push(dg)
    prog(evId, `[层 ${i + 1}/${layerTars.length}] 解包`)
    const err = await applyLayer(dest, rootDir)
    if (err) return { ok: false, err: 'layer ' + err }
  }
  await shell(`rm -rf ${q(stage)}`)
  imageSave({ id, tag: repoTag, created: Date.now(), size: dirSize(rootDir), layers: digests, env, workdir, source: 'import', history: [] })
  prog(evId, `导入完成 ${repoTag}`)
  ptyDebugLog('hue', `import ${repoTag} layers=${digests.length}`)
  return { ok: true }
}

/* ---------------- Job 运行（Sandbox Runner · P0 语义） ---------------- */

const live = new Map<string, ChildProcess>()
let hueSeq = 800000

function jobsAll(): Record<string, HueJobMeta> { return readJson<Record<string, HueJobMeta>>(jobsFile(), {}) }
function jobSave(j: HueJobMeta): void { const all = jobsAll(); all[j.id] = j; writeJson(jobsFile(), all) }
function pidAlive(pid: number): boolean { try { process.kill(pid, 0); return true } catch { return false } }

/* ── /tmp 自动选择（2026-10-19 新系统 /tmp 已可写，hmfs 持久化）──
 * 择优：真 /tmp（/tmp/hue/<key>/tmp）> 应用沙箱回退。探测一次缓存；
 * 每容器私有子目录保隔离（docker tmpfs 语义），宿主可从 /tmp/hue/<key>/ 查看容器临时文件。 */
let hueRealTmpOk: boolean | null = null
function realTmpUsable(): boolean {
  if (hueRealTmpOk !== null) return hueRealTmpOk
  try {
    fs.mkdirSync('/tmp/hue', { recursive: true })
    const probe = '/tmp/hue/.probe'
    fs.writeFileSync(probe, 'ok')
    fs.rmSync(probe, { force: true })
    hueRealTmpOk = true
  } catch { hueRealTmpOk = false }
  return hueRealTmpOk
}
/** 容器 /tmp 物理落点（同参确定性：探测结果缓存后 key→落点恒定）。
 * key = jobId（一次性任务）或 shell-<tag>（交互容器）；探测失败/建目录失败回退沙箱。 */
function hueTmpBacking(key: string, sandboxFallback: string): string {
  if (realTmpUsable()) {
    const d = path.join('/tmp/hue', key, 'tmp')
    try { fs.mkdirSync(d, { recursive: true }); return d } catch { /* 回退 */ }
  }
  try { fs.mkdirSync(sandboxFallback, { recursive: true }) } catch { /* 已存在 */ }
  return sandboxFallback
}
/** 临时区回收：真 /tmp 落点删整个 <key> 目录（沙箱落点随 jobDir/shells 原有清理走） */
function hueTmpCleanup(backing: string): void {
  if (backing.startsWith('/tmp/hue/')) shell(`rm -rf ${q(path.dirname(backing))}`)
}

/** 引擎启动自愈：清理孤儿 Job（§4.4 异常退出路径） */
function orphanSweep(): number {
  let cleaned = 0
  const all = jobsAll()
  /* 真 /tmp 落点整体回收：应用刚启动无存活容器；hmfs 非 tmpfs、重启不清——不扫会跨启动残留 */
  try { if (fs.existsSync('/tmp/hue')) shell(`rm -rf ${q('/tmp/hue')}`) } catch { /* 旧系统只读 /tmp */ }
  const tmpDir = p('tmp')
  try {
    for (const e of fs.readdirSync(tmpDir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue
      const isJob = /^j[0-9a-z]+$/.test(e.name) || /^import-/.test(e.name)
      if (!isJob) continue
      const meta = all[e.name]
      const stale = !meta || meta.status === 'running' && !pidAlive(meta.pid)
      if (stale) {
        shell(`rm -rf ${q(path.join(tmpDir, e.name))}`)
        if (meta) { meta.status = meta.status === 'running' ? 'killed' : meta.status; jobSave(meta) }
        cleaned++
      }
    }
  } catch { /* tmp 不存在 */ }
  if (cleaned) ptyDebugLog('hue', `orphan-sweep cleaned=${cleaned}`)
  return cleaned
}

function buildEnv(img: HueImageMeta, jobDir: string, userEnv: string[]): Record<string, string> {
  /* env -i 白名单语义（§4.3）：镜像 ENV 为默认，用户注入覆盖；PATH 透传宿主工具（P0） */
  const env: Record<string, string> = {}
  const rootBins = [p('roots', img.id, 'bin'), p('roots', img.id, 'usr', 'bin'), p('roots', img.id, 'usr', 'local', 'bin')]
  env.PATH = rootBins.filter((d) => fs.existsSync(d)).concat(['/usr/bin', '/bin', '/system/bin']).join(':')
  /* 动态库注入：镜像工具的依赖库（与 CI 部署路径同治——clang→libxml2 类问题） */
  const rootLibs = ['lib', 'usr/lib', 'usr/local/lib', 'lib64', 'usr/lib64']
    .map((d) => p('roots', img.id, ...d.split('/')))
    .filter((d) => fs.existsSync(d))
  if (rootLibs.length) env.LD_LIBRARY_PATH = rootLibs.join(':')
  env.HOME = path.join(jobDir, 'home')
  /* ── 垫片注入（策略表 v1.2 + overlay）──
   * LD_PRELOAD 路径：HAP 资源内（resfile/resources/app/libs/arm64-v8a/），只读即够 */
  const shimPath = path.join(__dirname, '..', 'libhueshim.so')
  if (fs.existsSync(shimPath)) {
    env.HUE_SHIM_ON = '1'
    env.LD_PRELOAD = shimPath
    env.HUE_HOME_REAL = '/storage/Users/currentUser'
    env.HUE_HOME_PRIV = env.HOME
    /* /tmp 自动选择：真 /tmp 可写 → /tmp/hue/<jobId>/tmp，否则沙箱回退 */
    const tmpPhys = hueTmpBacking(path.basename(jobDir), path.join(jobDir, 'tmp'))
    env.HUE_TMP_PHYS = tmpPhys
    env.TMPDIR = '/tmp'
    /* G1 应用沙箱屏蔽 */
    env.HUE_DENY = '/data/storage/el2/base/files'
    /* OL overlay（如果镜像有 ~/usr/local 树） */
    const ovView = '/storage/Users/currentUser/usr/local'
    const ovLower = path.join(p('roots', img.id, 'storage', 'Users', 'currentUser', 'usr', 'local'))
    const ovUpper = path.join(jobDir, 'home', '.hue-upper', 'usr', 'local')
    if (fs.existsSync(ovLower)) {
      env.HUE_OV_VIEW = ovView
      env.HUE_OV_LOWER = ovLower
      env.HUE_OV_UPPER = ovUpper
      fs.mkdirSync(ovUpper, { recursive: true })
    }
  }
  env.HUE = '1'
  env.LC_ALL = 'C'
  for (const kv of img.env || []) {
    const eq = kv.indexOf('=')
    if (eq > 0) env[kv.slice(0, eq)] = kv.slice(eq + 1)
  }
  for (const kv of userEnv || []) {
    const eq = kv.indexOf('=')
    if (eq > 0) env[kv.slice(0, eq)] = kv.slice(eq + 1)
  }
  return env
}

export interface HueRunOpts {
  keep?: boolean
  env?: string[]
  timeoutMs?: number
  evId?: number
  /** 用 hue-init（ptrace 拦截器）包裹命令：路径翻译 + overlay。
   * 注意被包裹的外层 exec 必须是用户签名二进制（系统二进制如 /system/bin/sh
   * 在 ptrace 下 exec 会 EPERM）——镜像就绪前用 args 直跑签名工具。 */
  trace?: boolean
  /** 直接 exec 模式（argv 数组，不经 sh 包装）。trace 场景的标准用法：
   * hueRun(tag, prog, { trace: true, args: [prog, ...argv] }) */
  args?: string[]
}

function hueRun(tag: string, cmd: string, opts: HueRunOpts): { ok: boolean; jobId?: string; evId?: number; err?: string } {
  const img = imageGet(tag)
  if (!img) return { ok: false, err: 'no-such-image' }
  const evId = opts.evId ?? ++hueSeq
  const jobId = 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  /* 让渲染层先完成 evId→面板注册再开跑（invoke 往返与事件推送的竞态） */
  setTimeout(() => hueRunGo(img, cmd, opts, evId, jobId), 120)
  return { ok: true, jobId, evId }
}
function hueRunGo(img: HueImageMeta, cmd: string, opts: HueRunOpts, evId: number, jobId: string): void | { ok: boolean; jobId: string; evId: number } {
  const jobDir = p('tmp', jobId)
  try {
    for (const d of ['home', 'workdir', 'out', 'tmp']) fs.mkdirSync(path.join(jobDir, d), { recursive: true })
  } catch (e) {
    send('devenv:data', { id: evId, kind: 'err', line: 'mkdir: ' + String(e) })
    return
  }
  const env = buildEnv(img, jobDir, opts.env || [])
  const tmpBacking = hueTmpBacking(jobId, path.join(jobDir, 'tmp'))   /* 与 buildEnv 内部同参确定性一致 */
  /* hue-init 包裹：ptrace 拦截器做路径翻译/overlay（proot 单阶段模式）。
   * LD_PRELOAD 垫片在 OHOS musl 下不生效，trace 模式下清掉避免误导。 */
  const traceBin = '/storage/Users/currentUser/.hue-bin/hue-init'
  const useTrace = !!opts.trace && ((process.platform as string) === 'openharmony' || (process.platform as string) === 'ohos')   /* 'openharmony' 不在 Node 的 Platform 类型里 */
    && fs.existsSync(traceBin)
  let file: string, spArgs: string[]
  if (useTrace) {
    delete env.LD_PRELOAD
    delete env.HUE_SHIM_ON
    /* 垫片专用变量（LD_PRELOAD 路径）在 ptrace 模式下是死变量——env 最小差异 */
    delete env.HUE_DENY
    delete env.HUE_HOME_PRIV
    delete env.HUE_TMP_PHYS
    env.HUE_IMAGE_ROOT = p('roots', img.id)
    env.HUE_JOB_HOME = path.join(jobDir, 'home')
    env.HUE_JOB_TMP = tmpBacking
    env.HUE_HOME_REAL = '/storage/Users/currentUser'
    /* 翻译调试日志（sc-path 行）默认关闭——仅 e2e 调试通道开启的设备打开，
     * 避免生产任务日志被刷屏（hue-init 读 HUE_TRACE_DEBUG，内部契约名不变） */
    if (process.env.AITERM_E2E_DIRECT === '1') env.HUE_TRACE_DEBUG = '1'
    /* 镜像优先 PATH：/bin /usr/bin /usr/local/bin 都会被翻译进镜像；
     * 不放 /system/bin——ptrace 下系统二进制 exec 必 EPERM。
     * 镜像 ENV 声明的 PATH 前置（工具链版本目录可达），宿主兜底段在后 */
    const imgPath = (img.env || []).find((e) => e.startsWith('PATH='))
    env.PATH = imgPath ? imgPath.slice(5) + ':/bin:/usr/bin' : '/bin:/usr/bin:/usr/local/bin'
    if (opts.args && opts.args.length) {
      file = traceBin; spArgs = opts.args
    } else {
      /* 默认解释器用镜像 SHELL 指令值（bash 镜像无 /bin/sh——硬编码曾致 execvp 127）；
       * 路径由 hue-init 翻译进镜像 rootfs */
      file = traceBin; spArgs = [img.shell || '/bin/sh', '-c', cmd]
    }
  } else {
    const sh = shOf(cmd)
    file = sh.file; spArgs = sh.args
  }
  let proc: ChildProcess
  try {
    proc = spawn(file, spArgs, { cwd: path.join(jobDir, 'workdir'), env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  } catch (e) {
    send('devenv:data', { id: evId, kind: 'err', line: 'spawn: ' + String(e) })
    return
  }
  const started = Date.now()
  const meta: HueJobMeta = { id: jobId, image: img.tag, cmd, pid: proc.pid || -1, started, keep: !!opts.keep, status: 'running', code: null, ms: 0 }
  jobSave(meta)   /* 元数据先行（§4.4） */
  live.set(jobId, proc)
  send('devenv:data', { id: evId, kind: 'cmd', line: `[hue:${jobId}] ${cmd}` })
  const logPath = path.join(jobDir, 'hue.log')
  const onChunk = (stream: NodeJS.ReadableStream, kindIsErr: boolean) => {
    stream.setEncoding('utf8')
    let rem = ''
    stream.on('data', (d: string) => {
      fs.appendFileSync(logPath, d)
      const parts = (rem + d).split(/\r?\n/)
      rem = parts.pop() ?? ''
      for (const ln of parts) send('devenv:data', { id: evId, kind: kindIsErr ? 'err' : 'out', line: ln })
    })
    stream.on('end', () => { if (rem) send('devenv:data', { id: evId, kind: kindIsErr ? 'err' : 'out', line: rem }) })
  }
  onChunk(proc.stdout!, false)
  onChunk(proc.stderr!, true)
  const finish = (code: number | null, killed: boolean) => {
    if (timer) clearTimeout(timer)
    live.delete(jobId)
    meta.code = code
    meta.ms = Date.now() - started
    meta.status = killed ? 'killed' : (code === 0 ? 'done' : 'failed')
    jobSave(meta)
    send('devenv:exit', { id: evId, code, ms: meta.ms, killed })
    if (!meta.keep && !killed) shell(`rm -rf ${q(jobDir)}`)   /* --rm 默认语义 */
    if (!meta.keep) hueTmpCleanup(tmpBacking)   /* 临时区：真 /tmp 落点回收（含 killed） */
    ptyDebugLog('hue', `job ${jobId} code=${code} ms=${meta.ms} keep=${meta.keep}`)
  }
  const timer = opts.timeoutMs ? setTimeout(() => {
    try { if (meta.pid > 0) process.kill(-meta.pid, 'SIGKILL') } catch { /* gone */ }
    try { proc.kill('SIGKILL') } catch { /* gone */ }
  }, Math.min(opts.timeoutMs, 30 * 60 * 1000)) : undefined
  proc.on('error', (e) => { send('devenv:data', { id: evId, kind: 'err', line: String(e) }); finish(null, false) })
  proc.on('close', (code) => finish(code, false))
  return { ok: true, jobId, evId }
}

export function hueShellEnv(tag: string): { file: string; args: string[]; env: Record<string, string>; cwd: string; error?: string } | null {
  const img = imageGet(tag)
  if (!img) return { error: '镜像 ' + tag + ' 不存在', file: '', args: [], env: {}, cwd: '' }
  const traceBin = '/storage/Users/currentUser/.hue-bin/hue-init'
  if (!fs.existsSync(traceBin)) return { error: 'hue-init 未提取（重启应用自动提取）', file: '', args: [], env: {}, cwd: '' }
  const shellRel = (img.shell || '/bin/sh').replace(/^\/+/, '')
  const imageSh = path.join(p('roots', img.id), ...shellRel.split('/'))
  if (!fs.existsSync(imageSh)) {
    return { error: '镜像 ' + tag + ' 内没有 ' + (img.shell || '/bin/sh') + '——容器需要镜像自带默认解释器', file: '', args: [], env: {}, cwd: '' }
  }
  const home = p('shells', tag)
  /* /tmp 自动选择：真 /tmp 可写 → /tmp/hue/shell-<tag>/tmp（宿主可见），否则沙箱回退 */
  const tmpPhys = hueTmpBacking('shell-' + tag, p('shells', tag, 'tmp'))
  try {
    fs.mkdirSync(home, { recursive: true })
    fs.mkdirSync(tmpPhys, { recursive: true })
  } catch { /* 已存在 */ }
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') env[k] = v
  }
  env.HOME = '/storage/Users/currentUser'   /* 与宿主一致：容器内 $HOME = 真实 HOME */
  env.PWD = '/storage/Users/currentUser'
  delete env.OLDPWD
  env.PATH = '/bin:/usr/bin:/usr/local/bin'
  env.TMPDIR = '/tmp'
  /* 动态链接器：系统库路径（白名单透传），镜像库路径（翻译进镜像） */
  env.LD_LIBRARY_PATH = '/system/lib64:/lib64:/usr/lib64'
  env.HUE_IMAGE_ROOT = p('roots', img.id)
  env.HUE_JOB_HOME = home
  env.HUE_JOB_TMP = tmpPhys
  env.HUE_HOME_REAL = '/storage/Users/currentUser'
  env.HUE = '1'
  delete env.LD_PRELOAD
  /* 容器内帮助：注入 welcome（横幅）/help（完整文档）/profile（help 函数，POSIX ENV） */
  try {
    const hd = path.join(home, '.hue')
    fs.mkdirSync(hd, { recursive: true })
    const C = '\u001b[36m', D = '\u001b[2m', R = '\u001b[0m'
    fs.writeFileSync(path.join(hd, 'welcome'),
      `${C}HUE 容器${R} ${D}镜像 ${tag}${R}\n` +
      `持久 /root（停止后保留） · 临时 /tmp（停止即清空） · 工具见 /bin\n` +
      `帮助：${C}cat /root/.hue/help${R}\n\n`)
    fs.writeFileSync(path.join(hd, 'help'),
      'HUE 容器帮助\n' +
      '========\n\n' +
      '路径语义\n' +
      '  /root            容器 HOME。同一镜像的容器共享，停止后保留\n' +
      '  /tmp             容器私有，停止即清空\n' +
      '  /bin /usr/bin    镜像内工具\n' +
      '  /usr/local       镜像内可写层（新增内容重启容器保留）\n' +
      '  /lib /usr/lib    透传设备系统库\n' +
      '  其余路径          镜像内（根语义）\n\n' +
      '可用工具\n' +
      '  /bin 目录下有 GNU 工具集（coreutils / grep / sed / make 等）\n\n' +
      '容器管理（在应用面板操作：Ctrl+Shift+P → 容器引擎 HUE）\n' +
      '  打开/关闭终端标签页   关闭后容器后台运行，可再打开\n' +
      '  停止容器             结束容器内全部进程\n' +
      '  资源监控             容器详情 → 概要（进程/CPU/内存/IO 实时）\n\n' +
      '已知边界\n' +
      '  用户态隔离（无内核 namespace）：/proc 可见设备进程表\n' +
      '  无 CPU/内存配额；网络直用设备栈\n\n' +
      `镜像 ${tag} · 生成于 ${new Date().toISOString().slice(0, 10)}\n`)
    fs.writeFileSync(path.join(hd, 'profile'),
      'help() { cat /root/.hue/help; }\n')
    /* bashrc：交互 bash 初始化（PS1 + help + 提示），供 bash 作默认解释器/用户手动 bash 时读取 */
    try { fs.writeFileSync(path.join(hd, '.bashrc'),
      '# HUE 容器 bashrc\n' +
      "[ -f /root/.hue/profile ] && . /root/.hue/profile\n" +
      "PS1='hue:\\w\\$ '\n" +
      "alias ll='ls -l'\n" +
      "export PAGER=less\n") } catch { /* 尽力 */ }
  } catch { /* 横幅失败不阻断容器 */ }
  /* 横幅先行输出再进入交互 shell；ENV 供支持 POSIX ENV 的 shell 定义 help() */
  env.ENV = '/root/.hue/profile'
  return { file: traceBin, args: [img.shell || '/bin/sh', '-c', 'cat /root/.hue/welcome 2>/dev/null; exec ' + (img.shell || '/bin/sh') + ' -i'], env, cwd: '/storage/Users/currentUser' }
}

/* ── 运行环境注册表（Docker Containers 语义：活着的 HUE shell 会话） ── */
/* ---------------- 容器注册表（docker 语义：容器 = 镜像的运行实例） ----------------
   cid = 12 位随机 hex（docker 容器 ID 同为随机 hex）；name 缺省自动生成
   （docker names-generator 风格：形容词_科学家，如 determined_goldberg）。 */
const hueEnvs = new Map<number, { ptyId: number; tag: string; started: number; cid: string; name: string; tracePid: number; tmpPhys?: string; stopped?: boolean }>()
const HUE_ADJ = ['admiring', 'adoring', 'affectionate', 'agitated', 'amazing', 'angry', 'beautiful', 'blissful', 'bold', 'brave',
  'busy', 'charming', 'clever', 'cool', 'compassionate', 'courageous', 'dazzling', 'determined', 'distracted', 'dreamy',
  'eager', 'ecstatic', 'elated', 'elegant', 'fervent', 'focused', 'friendly', 'frosty', 'gallant', 'gifted',
  'goofy', 'gracious', 'happy', 'humble', 'inspiring', 'intelligent', 'jolly', 'jovial', 'keen', 'kind',
  'laughing', 'loving', 'lucid', 'magical', 'modest', 'mystic', 'nervous', 'nifty', 'nostalgic', 'optimistic',
  'peaceful', 'pedantic', 'pensive', 'practical', 'quirky', 'quizzical', 'relaxed', 'reverent', 'romantic', 'serene',
  'sharp', 'shy', 'silly', 'sleeping', 'stoic', 'stupefied', 'suspicious', 'sweet', 'tender', 'vigilant',
  'vigorous', 'whimsical', 'wonderful', 'zealous']
const HUE_WHO = ['albattani', 'allen', 'almeida', 'antonelli', 'archimedes', 'ardinghelli', 'aryabhata', 'austin', 'babbage', 'bardeen',
  'bassi', 'beaver', 'bell', 'benz', 'bhabha', 'bhaskara', 'blackwell', 'bohr', 'borlaug', 'brahmagupta',
  'brattain', 'brown', 'carson', 'carver', 'chandrasekhar', 'chaplygin', 'cleaver', 'colden', 'curie', 'darwin',
  'davinci', 'dijkstra', 'dubinsky', 'easley', 'edison', 'einstein', 'elbakyan', 'engelbart', 'euclid', 'fermat',
  'fermi', 'feynman', 'franklin', 'gagarin', 'galileo', 'gates', 'goldberg', 'goldstine', 'goldwasser', 'hamilton',
  'hawking', 'heisenberg', 'hermann', 'herschel', 'hertz', 'heyrovsky', 'hodgkin', 'hypatia', 'jackson', 'jang',
  'jennings', 'joliot', 'jones', 'kalam', 'kare', 'keller', 'kepler', 'khayyam', 'kilby', 'kirch',
  'knuth', 'kowalevski', 'lalande', 'lamarr', 'lamport', 'leakey', 'leavitt', 'lederberg', 'lehmann', 'liskov']
export function hueGenName(): string {
  const a = HUE_ADJ[Math.floor(Math.random() * HUE_ADJ.length)]
  const w = HUE_WHO[Math.floor(Math.random() * HUE_WHO.length)]
  return a + '_' + w
}
export function hueEnvRegister(ptyId: number, tag: string, tracePid?: number, name?: string): void {
  const cid = crypto.randomBytes(6).toString('hex')
  /* tmpPhys 与 hueShellEnv 同参确定性（/tmp 自动选择缓存探测） */
  const tmpPhys = hueTmpBacking('shell-' + tag, p('shells', tag, 'tmp'))
  hueEnvs.set(ptyId, { ptyId, tag, started: Date.now(), cid, name: name || hueGenName(), tracePid: tracePid || 0, tmpPhys })
  ptyDebugLog('hue', `env+ pty=${ptyId} tag=${tag} cid=${cid} name=${name || '(auto)'} total=${hueEnvs.size}`)
}
/** 临时区回收（同镜像还有其他**未停止**容器则跳过——共享 shell-<tag> 落点；
 *  停止未注销的条目不算兄弟，否则连环停止时最后一个永远清不掉） */
function hueEnvTmpRelease(e: { tag: string; stopped?: boolean; tmpPhys?: string }): void {
  if (!e.tmpPhys) return
  for (const [, o] of hueEnvs) if (o !== e && o.tag === e.tag && !o.stopped) return
  hueTmpCleanup(e.tmpPhys)
}
export function hueEnvUnregister(ptyId: number): void {
  const e = hueEnvs.get(ptyId)
  if (hueEnvs.delete(ptyId)) {
    if (e) hueEnvTmpRelease(e)   /* 自然退出也兑现"停止即清空" */
    ptyDebugLog('hue', `env- pty=${ptyId} total=${hueEnvs.size}`)
  }
}
export function hueEnvList(): Array<{ ptyId: number; tag: string; started: number; cid: string; name: string }> {
  return Array.from(hueEnvs.values()).map(({ ptyId, tag, started, cid, name }) => ({ ptyId, tag, started, cid, name }))
}

/* 容器进程树（监控器）：宿主侧读 /proc，取 hue-init（容器 init）的整个后代子树。
   ptrace 方案共享宿主 PID 空间，容器内 ps 会看到全系统进程——过滤出子树才是
   docker 语义的容器进程列表；数据为内核真值，不依赖镜像内工具。 */
/* 容器进程子树收集（ps 与 stats 共用）：hue-init 根的全后代，
   含 stat(cpu ticks)/status(RSS)/io(块读写) 三数据源 */
function hueCollectTree(root: number): Array<{ pid: number; ppid: number; stat: string; comm: string; args: string; ticks: number; rssKB: number; readB: number; writeB: number }> {
  const ppidOf = new Map<number, number>()
  const kids = new Map<number, number[]>()
  let entries: string[] = []
  try { entries = fs.readdirSync('/proc') } catch { return [] }
  for (const nm of entries) {
    if (nm.charCodeAt(0) < 48 || nm.charCodeAt(0) > 57) continue
    try {
      const st = fs.readFileSync('/proc/' + nm + '/stat', 'utf8')
      const close = st.lastIndexOf(')')
      if (close < 0) continue
      const rest = st.slice(close + 2).split(' ')
      const pid = Number(nm), pp = Number(rest[1])
      if (!Number.isFinite(pid) || !Number.isFinite(pp)) continue
      ppidOf.set(pid, pp)
      if (!kids.has(pp)) kids.set(pp, [])
      kids.get(pp)!.push(pid)
    } catch { /* raced exit */ }
  }
  const rows: Array<{ pid: number; ppid: number; stat: string; comm: string; args: string; ticks: number; rssKB: number; readB: number; writeB: number }> = []
  const seen = new Set([root])
  const queue = [root]
  while (queue.length) {
    const pid = queue.shift() as number
    let comm = '', stat = '', args = '', ticks = 0, rssKB = 0, readB = 0, writeB = 0
    try {
      const st = fs.readFileSync('/proc/' + pid + '/stat', 'utf8')
      const open = st.indexOf('('), close = st.lastIndexOf(')')
      comm = st.slice(open + 1, close)
      const rest = st.slice(close + 2).split(' ')
      stat = rest[0]
      ticks = (Number(rest[11]) || 0) + (Number(rest[12]) || 0)   /* utime+stime，CLK_TCK=100 */
    } catch { continue }
    try {
      const ss = fs.readFileSync('/proc/' + pid + '/status', 'utf8')
      const m = ss.match(/VmRSS:\s+(\d+) kB/)
      if (m) rssKB = Number(m[1])
    } catch { /* gone */ }
    try {
      const iof = fs.readFileSync('/proc/' + pid + '/io', 'utf8')
      const mr = iof.match(/rchar:\s+(\d+)/), mw = iof.match(/wchar:\s+(\d+)/)
      if (mr) readB = Number(mr[1])
      if (mw) writeB = Number(mw[1])
    } catch { /* 无权限/已退出：不计入 */ }
    try {
      args = fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8').split('\0').filter(Boolean).join(' ')
    } catch { /* kernel thread */ }
    rows.push({ pid, ppid: ppidOf.get(pid) || 0, stat, comm, args: args || '[' + comm + ']', ticks, rssKB, readB, writeB })
    for (const k of kids.get(pid) || []) if (!seen.has(k)) { seen.add(k); queue.push(k) }
  }
  return rows
}

export function hueContainerPs(ptyId: number): Array<{ pid: number; ppid: number; stat: string; comm: string; args: string; rssKB: number }> | { error: string } {
  const e = hueEnvs.get(ptyId)
  if (!e) return { error: '容器未运行' }
  const root = e.tracePid
  if (!root || !fs.existsSync('/proc/' + root)) return { error: '容器进程已退出' }
  return hueCollectTree(root).map(({ pid, ppid, stat, comm, args, rssKB }) => ({ pid, ppid, stat, comm, args, rssKB }))
}

/* 停止容器：按进程信息清理 —— collectTree 拿全部子进程逐一 SIGKILL（不依赖
   PTRACE_O_EXITKILL 的收割链，孤儿进程也清掉），再由 pty 退出链收尾注销。 */
export function hueEnvStop(ptyId: number): { ok: boolean; killed: number } {
  const e = hueEnvs.get(ptyId)
  if (!e) return { ok: false, killed: 0 }
  const root = e.tracePid
  let killed = 0
  if (root) {
    /* 两轮快照补杀：第一轮杀完后可能仍有 reparent 前的漏网进程 */
    for (let round = 0; round < 2; round++) {
      const rows = hueCollectTree(root)
      if (!rows.length) break
      for (const r of rows) {
        try { process.kill(r.pid, 'SIGKILL'); killed++ } catch { /* already gone */ }
      }
    }
  }
  ptyDebugLog('hue', `env-stop pty=${ptyId} tree-killed=${killed}`)
  e.stopped = true
  hueEnvTmpRelease(e)   /* 停止即清空：真 /tmp 落点回收（沙箱落点随 shells 目录留存） */
  return { ok: true, killed }
}

/* 容器资源统计（docker stats 等价，/proc 聚合）：进程数/CPU%（差分）/RSS 和/块读写累积。
   ptrace 共享内核进程表 → 容器子树聚合即容器值；无 cgroup 也能采。 */
const hueCpuLast = new Map<number, { ticks: number; ts: number }>()
const hueIoLast = new Map<number, { readB: number; writeB: number }>()
export function hueEnvsStats(): Array<{ ptyId: number; procs: number; cpuPct: number; memKB: number; readB: number; writeB: number }> {
  const out: Array<{ ptyId: number; procs: number; cpuPct: number; memKB: number; readB: number; writeB: number }> = []
  const now = Date.now()
  for (const e of hueEnvs.values()) {
    const root = e.tracePid
    if (!root || !fs.existsSync('/proc/' + root)) { hueCpuLast.delete(e.ptyId); hueIoLast.delete(e.ptyId); continue }
    const rows = hueCollectTree(root)
    const ticks = rows.reduce((a, r) => a + r.ticks, 0)
    const memKB = rows.reduce((a, r) => a + r.rssKB, 0)
    /* /proc 快照随短命进程退出回落，单调 max 保持累积语义（docker stats 同款） */
    const snapR = rows.reduce((a, r) => a + r.readB, 0)
    const snapW = rows.reduce((a, r) => a + r.writeB, 0)
    const ioL = hueIoLast.get(e.ptyId) || { readB: 0, writeB: 0 }
    const readB = Math.max(ioL.readB, snapR)
    const writeB = Math.max(ioL.writeB, snapW)
    hueIoLast.set(e.ptyId, { readB, writeB })
    const last = hueCpuLast.get(e.ptyId)
    let cpuPct = 0
    if (last && now > last.ts) {
      const dtSec = (now - last.ts) / 1000
      cpuPct = Math.max(0, (ticks - last.ticks) / (100 * dtSec) * 100)
    }
    hueCpuLast.set(e.ptyId, { ticks, ts: now })
    out.push({ ptyId: e.ptyId, procs: rows.length, cpuPct: Math.round(cpuPct * 10) / 10, memKB, readB, writeB })
  }
  return out
}

function hueKillJob(jobId: string): boolean {  const meta = jobsAll()[jobId]
  if (!meta) return false
  try { if (meta.pid > 0) process.kill(-meta.pid, 'SIGTERM') } catch { /* gone */ }
  setTimeout(() => { try { if (meta.pid > 0) process.kill(-meta.pid, 'SIGKILL') } catch { /* gone */ } }, 2000)
  meta.status = 'killed'
  jobSave(meta)
  shell(`rm -rf ${q(p('tmp', jobId))}`)
  return true
}

/* ---------------- Build 解释器（Dockerfile 子集） ---------------- */

interface BuildStep { instr: string; text: string }

function parseHuefile(src: string): BuildStep[] {
  const steps: BuildStep[] = []
  let pending = ''
  for (const raw of src.split('\n')) {
    const line = raw.replace(/\r$/, '')
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    if (pending) {
      pending += ' ' + t
      if (!t.endsWith('\\')) { steps.push(splitStep(pending)); pending = '' }
      continue
    }
    if (t.endsWith('\\')) { pending = t.slice(0, -1); continue }
    steps.push(splitStep(t))
  }
  if (pending) steps.push(splitStep(pending))
  return steps
}
function splitStep(t: string): BuildStep {
  const m = /\s/.exec(t)
  if (!m) return { instr: t.toUpperCase(), text: '' }
  return { instr: t.slice(0, m.index).toUpperCase(), text: t.slice(m.index + 1).trim() }
}

async function hueBuild(src: string, contextDir: string | null, tagOut: string, evId: number): Promise<{ ok: boolean; err?: string }> {
  /* 让渲染层先完成 evId→面板的事件注册（invoke 返回与事件推送的竞态） */
  await new Promise((r) => setTimeout(r, 150))
  const steps = parseHuefile(src)
  if (!steps.length) return { ok: false, err: '空 Huefile' }
  const cache = readJson<Record<string, string>>(p('meta', 'build-cache.json'), {})
  const history: string[] = []
  const envAcc: string[] = []
  let workdir = '/'
  let shInstr = '' /* SHELL 指令值——勿名 shell：会遮蔽外层 shell() 函数（曾致 FROM 后首个 await shell(...) 即 TypeError） */
  let rootDir = ''
  let chainKey = 'init'
  let n = 0
  for (const st of steps) {
    n++
    const canon = st.instr + ' ' + st.text
    let copyHash = ''
    if ((st.instr === 'COPY' || st.instr === 'ADD') && contextDir) {
      const srcGlob = st.text.split(/\s+/)[0]
      const r = await shell(`cd ${q(contextDir)} && find ${q(srcGlob)} -type f 2>/dev/null | head -200 | xargs md5sum 2>/dev/null | md5sum`)
      copyHash = r.out.trim().slice(0, 32)
    }
    const key = crypto.createHash('sha256').update(chainKey + '\n' + canon + '\n' + copyHash).digest('hex')
    history.push(canon)
    if (cache[key] && fs.existsSync(cache[key])) {
      rootDir = cache[key]
      chainKey = key
      prog(evId, `[${n}/${steps.length}] CACHED ${canon.slice(0, 70)}`)
      if (st.instr === 'ENV') envAcc.push(st.text.replace(/\s*=\s*/g, '=').replace(/^(\w+)=/, '$1='))
      continue
    }
    if (st.instr === 'FROM') {
      const base = st.text.split(/\s+/)[0]
      if (base === 'scratch') {
        rootDir = p('roots', newId())
        fs.mkdirSync(rootDir, { recursive: true })
        prog(evId, `[${n}/${steps.length}] FROM scratch → ${path.basename(rootDir)}`)
      } else {
        const bi = imageGet(base)
        if (!bi) return { ok: false, err: `基础镜像不存在: ${base}（先 pull/import）` }
        rootDir = p('roots', newId())
        fs.mkdirSync(rootDir, { recursive: true })
        /* POC 全量拷贝策略（设计 §3.3 路线 3，CoW 定稿前过渡） */
        prog(evId, `[${n}/${steps.length}] FROM ${base}（全量拷贝 rootfs…）`)
        const cp = await shell(`cp -R ${q(p('roots', bi.id))}/. ${q(rootDir)}/`, 300000)
        if (cp.code !== 0) return { ok: false, err: 'rootfs copy' }
      }
    } else if (st.instr === 'RUN') {
      if (!rootDir) return { ok: false, err: 'RUN 前无 FROM' }
      prog(evId, `[${n}/${steps.length}] RUN ${st.text.slice(0, 70)}`)
      /* RUN 容器化（hue-init）：文件效果直接落镜像 rootfs（docker 语义——
         构建期 /root→rootfs/root、/tmp→rootfs/tmp，与运行期的隔离映射区分开） */
      if (!fs.existsSync(path.join(rootDir, 'bin', 'sh')))
        return { ok: false, err: 'RUN 需要基础镜像自带 /bin/sh（FROM scratch 不能 RUN，docker 同语义）' }
      for (const d of ['root', 'tmp', workdir.replace(/^\//, '')]) fs.mkdirSync(path.join(rootDir, d), { recursive: true })
      const wdAbs = path.join(rootDir, workdir.replace(/^\//, ''))
      const env: Record<string, string> = {}
      for (const [k, v] of Object.entries(process.env)) if (typeof v === 'string') env[k] = v
      env.HOME = '/root'; env.PWD = '/root'; delete env.OLDPWD
      env.PATH = '/bin:/usr/bin:/usr/local/bin'
      env.HUE_IMAGE_ROOT = rootDir
      env.HUE_JOB_HOME = path.join(rootDir, 'root')
      env.HUE_JOB_TMP = path.join(rootDir, 'tmp')
      env.HUE = '1'; env.HUE_BUILD = '1'
      const r = await new Promise<{ code: number | null }>((resolve) => {
        try {
          const proc = spawn('/storage/Users/currentUser/.hue-bin/hue-init', [shInstr || '/bin/sh', '-c', st.text], { cwd: wdAbs, env, stdio: ['ignore', 'pipe', 'pipe'] })
          proc.stdout!.setEncoding('utf8'); proc.stderr!.setEncoding('utf8')
          proc.stdout!.on('data', (d: string) => { for (const ln of d.split('\n')) if (ln.trim()) prog(evId, ln) })
          proc.stderr!.on('data', (d: string) => { for (const ln of d.split('\n')) if (ln.trim()) send('devenv:data', { id: evId, kind: 'err', line: ln }) })
          proc.on('error', () => resolve({ code: -1 }))
          proc.on('close', (code) => resolve({ code }))
        } catch { resolve({ code: -1 }) }
      })
      if (r.code !== 0) return { ok: false, err: `RUN 失败 (exit ${r.code})：${st.text.slice(0, 60)}` }
    } else if (st.instr === 'COPY' || st.instr === 'ADD') {
      if (!rootDir) return { ok: false, err: 'COPY 前无 FROM' }
      const parts = st.text.split(/\s+/)
      const srcGlob = parts[0]
      const dst = parts.slice(1).join(' ') || '.'
      if (!contextDir) return { ok: false, err: 'COPY 需要 build 上下文目录' }
      const dstAbs = dst.startsWith('/') ? path.join(rootDir, dst) : path.join(rootDir, workdir, dst)
      fs.mkdirSync(dstAbs, { recursive: true })
      const cp = await shell(`cp -R ${q(path.join(contextDir, srcGlob))}/. ${q(dstAbs)}/ 2>/dev/null || cp -R ${q(path.join(contextDir, srcGlob))} ${q(dstAbs)}/`)
      if (cp.code !== 0) prog(evId, `[${n}] COPY 警告：${srcGlob} 拷贝异常`)
      else prog(evId, `[${n}/${steps.length}] COPY ${srcGlob} → ${dst}`)
    } else if (st.instr === 'ENV') {
      envAcc.push(st.text.replace(/\s*=\s*/g, '='))
      prog(evId, `[${n}/${steps.length}] ENV ${st.text}`)
    } else if (st.instr === 'WORKDIR') {
      workdir = st.text
      prog(evId, `[${n}/${steps.length}] WORKDIR ${workdir}`)
    } else if (st.instr === 'SHELL') {
      shInstr = st.text.trim()
      prog(evId, `[${n}/${steps.length}] SHELL ${shInstr}`)
    } else if (st.instr === 'LABEL' || st.instr === 'ARG' || st.instr === 'USER') {
      prog(evId, `[${n}/${steps.length}] ${st.instr} ${st.text.slice(0, 50)}`)
    } else {
      prog(evId, `[${n}] 忽略不支持的指令 ${st.instr}`)
    }
    cache[key] = rootDir
    chainKey = key
  }
  writeJson(p('meta', 'build-cache.json'), cache)
  const id = path.basename(rootDir)
  /* 宿主绝对软链改写为镜像内相对链：cp -R 保留的 current→/storage/... 与 bin 链接
   * 在容器内逃逸（exec 翻译到宿主副本、PATH 探测 stat 不翻译直接落空）——
   * 统一改写：current→<ver> 相对；bin 链接→镜像内物理相对 */
  try {
    const ulRoot = path.join(rootDir, 'usr', 'local')
    const realPrefix = '/storage/Users/currentUser/'
    for (const fam of fs.readdirSync(ulRoot)) {
      if (fam === 'bin') continue
      const cur = path.join(ulRoot, fam, 'current')
      try {
        const st = fs.lstatSync(cur)
        if (!st.isSymbolicLink()) continue
        const tgt = fs.readlinkSync(cur)
        if (tgt.startsWith('/')) {
          const ver = path.basename(tgt)
          if (fs.existsSync(path.join(ulRoot, fam, ver))) {
            fs.rmSync(cur, { force: true })
            fs.symlinkSync(ver, cur)
          }
        }
      } catch { /* 单项跳过 */ }
    }
    const binDir = path.join(ulRoot, 'bin')
    for (const f of fs.readdirSync(binDir)) {
      const lp = path.join(binDir, f)
      try {
        const tgt = fs.readlinkSync(lp)
        if (tgt.startsWith(realPrefix)) {
          const phys = path.join(rootDir, tgt.slice(realPrefix.length))
          if (fs.existsSync(phys)) {
            fs.rmSync(lp, { force: true })
            fs.symlinkSync(path.relative(binDir, phys), lp)
          }
        }
      } catch { /* 非链接/单项跳过 */ }
    }
  } catch { /* 无 usr/local 布局忽略 */ }
  /* 命令归拢：hue-init 的 exec 翻译白名单是 /bin /usr/bin 前缀——usr/local 工具链
   * 命令在该前缀外一律 ENOENT。统一补相对链到 rootfs/bin（镜像 PATH 即全可达） */
  try {
    /* 双放 /bin 与 /usr/bin：hue-init 把两个前缀都翻译进镜像 rootfs，但很多脚本
     * 硬编码 /usr/bin/xxx——两处都建链最大兼容（宿主系统命令无法直接 exec：
     * ptrace 下 EPERM 实测 + 拷贝副本 EACCES，命令覆盖度靠镜像内签名制品） */
    const rbin = path.join(rootDir, 'bin')
    const rubin = path.join(rootDir, 'usr', 'bin')
    fs.mkdirSync(rbin, { recursive: true })
    fs.mkdirSync(rubin, { recursive: true })
    const ulRoot2 = path.join(rootDir, 'usr', 'local')
    for (const fam of fs.readdirSync(ulRoot2)) {
      if (fam === 'bin') continue
      const cb = path.join(ulRoot2, fam, 'current', 'bin')
      if (!fs.existsSync(cb)) continue
      for (const f of fs.readdirSync(cb)) {
        const src = path.join(cb, f)
        try { if (!fs.lstatSync(src).isFile()) continue } catch { continue }
        const link = path.join(rbin, f)
        if (!fs.existsSync(link)) fs.symlinkSync(path.relative(rbin, src), link)
        const ubLink = path.join(rubin, f)
        if (!fs.existsSync(ubLink)) fs.symlinkSync(path.relative(rubin, src), ubLink)
      }
    }
    /* usr/local/bin（别名/conan 等 pip console-scripts）同样归拢 */
    const ulBin = path.join(ulRoot2, 'bin')
    for (const f of fs.readdirSync(ulBin)) {
      const src = path.join(ulBin, f)
      try { if (!fs.lstatSync(src).isSymbolicLink()) continue } catch { continue }
      const link = path.join(rbin, f)
      if (!fs.existsSync(link)) fs.symlinkSync(path.relative(rbin, src), link)
      const ubLink = path.join(rubin, f)
      if (!fs.existsSync(ubLink)) fs.symlinkSync(path.relative(rubin, src), ubLink)
    }
  } catch { /* 忽略 */ }
  /* SHELL 指令 → 安置为 rootfs/bin/sh（相对软链）：hueRun/构建期 RUN/hue-init 路径翻译
   * 都按 /bin/sh 契约寻址——自定义解释器路径（如 /usr/local/bash/.../bash）不翻译，
   * 直接作 argv[0] 会 ENOENT 127。安置后 meta.shell 回写契约值 */
  if (shInstr && rootDir) {
    try {
      const targetAbs = path.join(rootDir, shInstr.replace(/^\//, ''))
      if (fs.existsSync(targetAbs)) {
        fs.mkdirSync(path.join(rootDir, 'bin'), { recursive: true })
        fs.rmSync(path.join(rootDir, 'bin', 'sh'), { force: true })
        fs.symlinkSync(path.relative(path.join(rootDir, 'bin'), targetAbs), path.join(rootDir, 'bin', 'sh'))
        shInstr = '/bin/sh'
      }
    } catch { /* 尽力安置 */ }
  }
  const tag = tagOut || 'built:' + Date.now().toString(36)
  imageSave({ id, tag, created: Date.now(), size: dirSize(rootDir), layers: [], env: envAcc, workdir, shell: shInstr || undefined, source: 'build', history })
  prog(evId, `构建完成 ${tag}（root ${id}，${history.length} 步）`)
  ptyDebugLog('hue', `build ${tag} steps=${history.length}`)
  return { ok: true }
}

/* ---------------- GC ---------------- */

async function hueGc(evId: number): Promise<number> {
  const imgs = imagesAll()
  const usedRoots = new Set(Object.values(imgs).map((m) => m.id))
  const usedBlobs = new Set<string>()
  for (const m of Object.values(imgs)) for (const dg of m.layers) usedBlobs.add(dg.slice(7))
  let freed = 0
  for (const base of ['roots', 'blobs/sha256']) {
    try {
      for (const e of fs.readdirSync(p(base))) {
        if (base === 'roots' && usedRoots.has(e)) continue
        if (base === 'blobs/sha256' && usedBlobs.has(e)) continue
        const fp = p(base, e)
        freed += dirSize(fp)
        await shell(`rm -rf ${q(fp)}`)
        prog(evId, `回收 ${base}/${e.slice(0, 18)}`)
      }
    } catch { /* 目录不存在 */ }
  }
  ptyDebugLog('hue', `gc freed=${freed}`)
  return freed
}

/* ---------------- harmony-python 基础镜像工厂（签名运行时路线） ----------------
 * §3.4 路线 2（系统快照）在此设备不可行：/system 二进制靠挂载路径门控，
 * 拷贝副本 exec 全部 EACCES（2026-10-09 实测 toybox/sh）；hmdfs 执行凭证
 * = 制品内嵌签名（volces python3 任意副本可执行）。
 * 本工厂把已安装的 OHPCD 适配 Python 运行时打包为自包含镜像：
 * rootfs/usr/local/python/<ver>/ 实体 + usr/local/bin 软链 + PYTHON_HOME ENV。 */
async function hueBasePython(ver: string | null, evId: number): Promise<{ ok: boolean; err?: string }> {
  /* 选版本：显式 > current 符号链接（唯一权威源，不读任何 per-package 注册表） */
  const pyRoot = path.join(hueHome, '..', 'usr', 'local', 'python')
  let version = ver || ''
  if (!version) {
    try {
      const cur = fs.readlinkSync(path.join(pyRoot, 'current'))
      version = path.basename(cur)
    } catch { /* 无 current 链接 */ }
  }
  if (!version) {
    try {
      const dirs = fs.readdirSync(pyRoot).filter((d) => fs.existsSync(path.join(pyRoot, d, 'bin', 'python3')))
      version = dirs[0] || ''
    } catch { /* 无 python 根 */ }
  }
  if (!version || !fs.existsSync(path.join(pyRoot, version, 'bin', 'python3'))) {
    return { ok: false, err: 'runtime-not-installed（先在 Python 模块安装运行时）' }
  }
  prog(evId, `harmony-python 工厂：运行时 ${version} 就绪，拷贝进镜像 rootfs…`)
  const id = newId()
  const rootDir = p('roots', id)
  try {
    fs.mkdirSync(path.join(rootDir, 'usr', 'local', 'bin'), { recursive: true })
  } catch (e) { return { ok: false, err: 'mkdir: ' + String(e) } }
  const cp = await shell(`cp -R ${q(path.join(pyRoot, version))} ${q(path.join(rootDir, 'usr', 'local', 'python-' + version))}`, 300000)
  if (cp.code !== 0) return { ok: false, err: 'cp: ' + cp.err.slice(0, 80) }
  prog(evId, '建立 usr/local/bin 软链（python3/pip3 → 镜像内运行时）')
  const binSrc = path.join(rootDir, 'usr', 'local', 'python-' + version, 'bin')
  const ln = await shell(
    `mkdir -p ${q(binSrc)} && cd ${q(path.join(rootDir, 'usr', 'local', 'bin'))} && ` +
    `ln -sf ../python-${version}/bin/python3 python3 && ln -sf ../python-${version}/bin/pip3 pip3 && ` +
    `chmod -R +x ${q(binSrc)} 2>/dev/null; ls -l`,
  )
  if (ln.code !== 0) prog(evId, '软链警告：' + ln.err.slice(0, 60))
  const tag = `harmony-python:${version}`
  imageSave({
    id, tag, created: Date.now(), size: dirSize(rootDir), layers: [],
    env: [`PYTHON_HOME=/usr/local/python-${version}`],
    workdir: '/work',
    source: 'build',
    history: [`BASE harmony-python ${version}（签名运行时打包，系统快照路线已证不可行）`],
  })
  prog(evId, `镜像就绪 ${tag}（root ${id.slice(0, 10)}…，试运行：hue run ${tag} "python3 --version"）`)
  ptyDebugLog('hue', `base-python ${tag} root=${id}`)
  return { ok: true }
}


/* ---------------- IPC ---------------- */

/** CI worker 用：确保 harmony-python 镜像存在（有则跳过，无则走工厂打包；evId=0 事件无人收，无副作用） */
export async function hueEnsureHarmonyPython(): Promise<{ ok: boolean; err?: string }> {
  const imgs = imagesAll()
  if (Object.values(imgs).some((i) => i.tag.startsWith('harmony-python:'))) return { ok: true }
  return hueBasePython(null, 0)
}

export async function huePickTar(): Promise<{ ok: boolean; path?: string; err?: string }> {
  return huePickFile(false, '选择镜像 tar（docker-save / OCI layout）')
}

/** 系统文件选择器（Electron showOpenDialog）：file=true 选文件，false 选文件夹 */
export async function huePickFile(pickDir: boolean, title?: string): Promise<{ ok: boolean; path?: string; err?: string; canceled?: boolean }> {
  try {
    const r = await dialog.showOpenDialog({
      title: title || (pickDir ? '选择文件夹' : '选择文件'),
      defaultPath: '/storage/Users/currentUser',
      properties: pickDir ? ['openDirectory'] : ['openFile', 'openDirectory']
    })
    if (r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, canceled: true }
    return { ok: true, path: r.filePaths[0] }
  } catch (e) {
    return { ok: false, err: String(e).slice(0, 120) }
  }
}

/* ── 签名二进制提取：HAP 资源 → HOME ──
 * HAP 资源目录（el1）不能执行任何二进制（SELinux data_app_el1_file）。
 * 方案：在 HAP 内打包签名好的 hue-init，app 启动时提取到 HOME（可执行）。
 * 每次启动检查：文件不存在或大小不同则重新提取（保持同步）。 */
function extractSignedBinaries(): void {
  const home = '/storage/Users/currentUser'
  const resDir = path.join(__dirname, '..')  /* HAP resources app/out/ */
  const bins: Array<[string, string]> = [
    /* [资源内文件名, HOME 目标路径] */
    ['hue-init', path.join(home, '.hue-bin', 'hue-init')],
  ]
  /* 旧名残留清除（hue-trace → hue-init 更名迁移；rm 的是旧文件名） */
  try { fs.rmSync(path.join(home, '.hue-bin', 'hue-trace'), { force: true }) } catch { /* 只读则忽略 */ }

  const binDir = path.join(home, '.hue-bin')
  try {
    fs.mkdirSync(binDir, { recursive: true })
    for (const [src, dst] of bins) {
      const srcPath = path.join(resDir, src)
      if (!fs.existsSync(srcPath)) continue
      const srcStat = fs.statSync(srcPath)
      let needCopy = true
      try {
        const dstStat = fs.statSync(dst)
        /* 尺寸同宽不够（v1/v2 曾同为 27008B）——追加 md5 内容比对 */
        if (dstStat.size === srcStat.size) {
          const crypto = require('crypto') as typeof import('crypto')
          const h = (p: string) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex')
          if (h(dst) === h(srcPath)) needCopy = false
        }
      } catch { /* not exists */ }
      if (needCopy) {
        fs.copyFileSync(srcPath, dst)
        fs.chmodSync(dst, 0o755)
        ptyDebugLog('hue', `extracted ${src} → ${dst} (${srcStat.size}B)`)
      }
    }
  } catch (e) {
    ptyDebugLog('hue', `extract-failed: ${String(e).slice(0, 80)}`)
  }
}

export function hueInit(winGetter: () => BrowserWindow | null, home: string): void {
  getWin = winGetter
  /* home 参数直接作为 hueHome（不再自动加 .hue 后缀）——index.ts 传入应用沙箱路径 */
  hueHome = home
  /* stats 后台自采（1s）：短命进程的 I/O 快照才不漏；渲染层 3s 拉的是缓存值 */
  setInterval(() => { if (hueEnvs.size) hueEnvsStats() }, 1000)
  try {
    ensureDirs()
  extractSignedBinaries()
  /* node-pty 加载探测（[OHOS] resfile 对 .node 后缀不可见——正规通道 = libs/arm64
   * 的 .so，hvigor 打包时应用证书签名；进程内 native tracer 路线已废弃，见文件头注） */
  try {
    const m = require('node-pty')
    ptyDebugLog('hue', 'node-pty loaded: ' + JSON.stringify(Object.keys(m)))
  } catch (e) {
    ptyDebugLog('hue', 'node-pty load failed: ' + String(e).slice(0, 120))
  }
    /* 旧版迁移：如果 $HOME/.hue 有镜像且新位置为空，搬移过来 */
    const oldHue = '/storage/Users/currentUser/.hue'
    const newMeta = path.join(hueHome, 'meta', 'images.json')
    if (!fs.existsSync(newMeta)) {
      const oldMeta = path.join(oldHue, 'meta', 'images.json')
      if (fs.existsSync(oldMeta)) {
        try {
          const { execSync } = require('child_process') as typeof import('child_process')
          execSync(`cp -R ${oldHue}/. ${hueHome}/`, { timeout: 120000 })
          ptyDebugLog('hue', `migrated images from ${oldHue} to ${hueHome}`)
        } catch (e) {
          ptyDebugLog('hue', `migration failed: ${String(e).slice(0, 60)}`)
        }
      }
    }
    const cleaned = orphanSweep()
    ptyDebugLog('hue', `init home=${hueHome} orphanCleaned=${cleaned}`)
  } catch (e) {
    ptyDebugLog('hue', 'init-failed: ' + String(e))
    return
  }
  const regs: Array<[string, Parameters<typeof ipcMain.handle>[1]]> = [
    ['hue:info', () => ({ home: hueHome, images: Object.keys(imagesAll()).length, jobs: Object.values(jobsAll()).filter((j) => j.status === 'running').length, disk: dirSize(hueHome) })],
    ['hue:images', () => Object.values(imagesAll()).map((m) => ({ tag: m.tag, id: m.id, created: m.created, size: m.size, source: m.source, env: m.env, workdir: m.workdir, history: m.history,
      /* 镜像默认解释器（SHELL 指令值）——hueRun trace 依赖；曾漏传致渲染层恒 undefined */
      shell: m.shell,
      /* v2 看板：层数列（760 档）与详情页 */
      layers: (m.layers || []).length,
      /* 渲染层用：该镜像能不能跑环境（§5.1 缺 /bin/sh 的镜像行内告警 + 选择器禁用） */
      hasSh: fs.existsSync(path.join(p('roots', m.id), 'bin', 'sh')) }))],
    /* 启动前校验（与 pty:create 的 hue 分支同源）：渲染层先问一次，失败就地报错，
       不产生死标签页；返回 {ok:true} 或 {ok:false, error:'可读原因'} */
    ['hue:env-check', (_e, tag: string) => {
      const hs = hueShellEnv(String(tag))
      if (hs && !hs.error) return { ok: true }
      return { ok: false, error: (hs && hs.error) || ('镜像 ' + tag + ' 无法启动环境') }
    }],
    ['hue:jobs', () => Object.values(jobsAll()).sort((a, b) => b.started - a.started).slice(0, 50).map((j) => ({ ...j, running: j.status === 'running' && pidAlive(j.pid) }))],
    ['hue:envs', () => hueEnvList()],
    /* 容器进程树（监控器）：hue-init 子代全部进程，内核真值 */
    ['hue:container-ps', (_e, ptyId: number) => hueContainerPs(Number(ptyId))],
    /* 容器资源统计（docker stats 等价）：进程数/CPU%/内存/块读写 */
    ['hue:envs-stats', () => hueEnvsStats()],
    /* 停止容器：按进程树清理（SIGKILL 全部子进程后由 pty 退出链收尾） */
    ['hue:env-stop', (_e, ptyId: number) => hueEnvStop(Number(ptyId))],
    ['hue:gen-name', () => hueGenName()],
    /* 传输服务（PC↔设备 文件交换：向导上传上下文/tar、导出下载） */
    ['hue:transfer-start', () => hueTransferStart()],
    ['hue:transfer-stop', () => { hueTransferStop(); return { ok: true } }],
    ['hue:transfer-info', () => hueTransferInfo()],
    /* registry 管理（向导内嵌） */
    ['hue:registries-get', () => hueRegistriesGet()],
    ['hue:registries-set', (_e, list: string[]) => hueRegistriesSet(list)],
    ['hue:registry-test', (_e, url: string) => hueRegistryTest(String(url))],
    /* 导出 tar（docker save 兼容） */
    ['hue:export', (_e, tag: string) => hueExport(String(tag), ++hueSeq)],
    ['hue:pull', (_e, ref: string) => {
      const evId = ++hueSeq; const t0 = Date.now()
      huePull(ref, evId)
        .then((r) => send('devenv:exit', { id: evId, code: r.ok ? 0 : 1, ms: Date.now() - t0, killed: false }))
        .catch((e) => { ptyDebugLog('hue', 'pull-failed: ' + String(e)); send('devenv:exit', { id: evId, code: 1, ms: Date.now() - t0, killed: false }) })
      return { ok: true, evId }
    }],
    ['hue:import', (_e, tar: string) => {
      const evId = ++hueSeq; const t0 = Date.now()
      hueImport(tar, evId)
        .then((r) => send('devenv:exit', { id: evId, code: r.ok ? 0 : 1, ms: Date.now() - t0, killed: false }))
        .catch((e) => { ptyDebugLog('hue', 'import-failed: ' + String(e)); send('devenv:exit', { id: evId, code: 1, ms: Date.now() - t0, killed: false }) })
      return { ok: true, evId }
    }],
    ['hue:rm-image', (_e, tag: string) => {
      const all = imagesAll()
      const m = all[tag]
      if (!m) return { ok: false, err: 'no-such-image' }
      delete all[tag]
      writeJson(metaFile(), all)
      shell(`rm -rf ${q(p('roots', m.id))}`)
      return { ok: true }
    }],
    ['hue:run', (_e, tag: string, cmd: string, opts: HueRunOpts) => hueRun(tag, cmd, opts || {})],
    ['hue:kill-job', (_e, jobId: string) => hueKillJob(jobId)],
    ['hue:rm-job', (_e, jobId: string) => { const m = jobsAll()[jobId]; shell(`rm -rf ${q(p('tmp', jobId))}`); if (m) { m.keep = false; m.status = 'killed'; jobSave(m) } return { ok: true } }],
    ['hue:job-log', (_e, jobId: string) => { try { return { ok: true, text: fs.readFileSync(p('tmp', jobId, 'hue.log'), 'utf8').slice(0, 200000) } } catch { return { ok: false } } }],
    ['hue:build', (_e, src: string, ctx: string | null, tag: string) => {
      const evId = ++hueSeq; const t0 = Date.now()
      hueBuild(src, ctx, tag, evId)
        .then((r) => send('devenv:exit', { id: evId, code: r.ok ? 0 : 1, ms: Date.now() - t0, killed: false }))
        .catch((e) => { ptyDebugLog('hue', 'build-failed: ' + String(e)); send('devenv:exit', { id: evId, code: 1, ms: Date.now() - t0, killed: false }) })
      return { ok: true, evId }
    }],
    ['hue:gc', () => { const evId = ++hueSeq; hueGc(evId); return { ok: true, evId } }],
    ['hue:registries', () => registries()],
    ['hue:base-python', (_e, ver: string | null) => {
      const evId = ++hueSeq
      hueBasePython(ver || null, evId).catch((e) => ptyDebugLog('hue', 'base-python-failed: ' + String(e)))
      return { ok: true, evId }
    }],
  ]
  for (const [chan, fn] of regs) {
    try { ipcMain.handle(chan, fn) } catch (e) { ptyDebugLog('hue', `handle-failed ${chan}: ${String(e)}`) }
  }
}
