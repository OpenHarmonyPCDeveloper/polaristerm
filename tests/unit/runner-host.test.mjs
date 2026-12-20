// Runner 宿主的集成测试（本机、不依赖鸿蒙与 Electron）：node --test tests/unit/runner-host.test.mjs
// 把平台当作鸿蒙、数据目录放在临时目录里，用替身替换 Electron，真正执行宿主的文件操作与拉起流程。
// 「二进制不存在」用来走到拉起失败这一步：宿主在这之前就要完成对原登记的处理，所以这条路径足以核对顺序。
// 后半部分是工位令牌由系统密钥库保管的方式（身份通道）：关键资产存储与 Runner 都换成替身。
import assert from 'node:assert/strict'
import childProcess, { spawn } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { register, syncBuiltinESMExports } from 'node:module'

register(new URL('./test-stubs/hooks.mjs', import.meta.url))
const REAL_PLATFORM = process.platform
/* 测试中途要临时换回真实的平台（Windows 不保存文件的权限位，有的核对在它上面不做）：所以这一项要能再改 */
Object.defineProperty(process, 'platform', { value: 'openharmony', configurable: true })

const A = 'https://old.example:8443'
const B = 'https://new.example'
const TOKEN = 'WORKER-TOKEN-VALUE'
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/** 建一个全新的宿主实例（每次导入换一个查询串，模块缓存里就是新的一份）。
    opts.beforeInit 在宿主启动之前调用（种子文件已经写好）：比如把包里的 Runner 换成替身 */
async function mk(t, label, seed = {}, opts = {}) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ohpcd-runner-host-test-'))
  const dir = path.join(userData, 'ohpcd-runner')
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true })
  const put = (rel, data) => fs.writeFileSync(path.join(dir, rel), typeof data === 'string' ? data : JSON.stringify(data))
  if (seed.config) put('config.json', seed.config)
  if (seed.identity) put(path.join('state', 'worker.json'), seed.identity)
  if (seed.note) put(path.join('state', 'identity-note.json'), seed.note)
  if (seed.ticket) put('ticket', seed.ticket)
  globalThis.__ohpcdHostTest = { userData, handlers: new Map(), appOn: [], quitCalls: 0 }
  const host = (await import(`../../src/main/runner-host.ts?case=${label}`)).runnerHost
  /* 鸿蒙电脑上作业工作目录在用户主目录下：测试里把「用户主目录」换成临时目录里的一个，不碰真实的主目录 */
  const home = path.join(userData, 'home')
  host.userHome = () => home
  if (opts.beforeInit) opts.beforeInit(host, globalThis.__ohpcdHostTest)
  host.init()
  const files = {
    config: path.join(dir, 'config.json'),
    identity: path.join(dir, 'state', 'worker.json'),
    note: path.join(dir, 'state', 'identity-note.json'),
    ticket: path.join(dir, 'ticket'),
  }
  /** 包里的二进制在测试机上不存在：直接指定一个不存在的路径，走到拉起失败 */
  const armed = () => { host.binary = path.join(userData, 'no-such-runner'); host.selfCheck = true }
  const cleanup = async () => {
    /* 正常流程里子进程一退出宿主就清掉对它的引用（onExit）。测试直接塞给宿主的子进程没有这一步：
       退出事件已经发过了，宿主再去等它就等不到 */
    const child = host.child
    if (child && (child.exitCode !== null || child.signalCode !== null)) host.child = null
    await host.stop()
    fs.unwatchFile(files.config)
    fs.unwatchFile(files.ticket)
    /* 用了替身 Runner 时等它拉起过的子进程全部退出：它们的工作目录在数据目录里，没退出时 Windows 上目录删不掉 */
    if (opts.settled) await opts.settled()
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
  }
  /* 无论测试成败都收尾：宿主登记的文件监视不撤掉，测试进程就退不出去 */
  t.after(cleanup)
  return { host, files, armed, home, state: globalThis.__ohpcdHostTest }
}

test('换了控制面：保存地址先要确认；确认后原登记与未用的票据在 Runner 启动之前清除', async (t) => {
  const ctx = await mk(t, 'switch', {
    config: { enabled: true, url: `${A}/` },
    identity: { worker_id: 'w-1', hostname: 'h1', token: TOKEN },
    note: { origin: A, workerId: 'w-1', hostname: 'h1' },
    ticket: 'TICKET-NOT-USED',
  })
  const { host, files } = ctx
  // 没带确认标记：不保存，原登记与票据都还在
  const first = host.setConfig({ url: B })
  assert.equal(first.ok, false)
  assert.equal(first.code, 'control-plane-changed')
  // 提示里显示的是配置里保存的写法（不带末尾的斜杠）
  assert.equal(first.from, A)
  assert.equal(first.to, B)
  assert.ok(fs.existsSync(files.identity), 'identity kept when not acknowledged')
  assert.ok(fs.existsSync(files.ticket), 'ticket kept when not acknowledged')
  assert.equal(readJson(files.config).url, `${A}/`)
  // 带确认标记：保存。随后的一次启动先清掉原登记与票据，然后才去拉起 Runner
  ctx.armed()
  const second = host.setConfig({ url: B, acknowledgeControlPlaneChange: true })
  assert.equal(second.ok, true)
  await pause(400)
  assert.equal(readJson(files.config).url, B)
  assert.equal(fs.existsSync(files.identity), false, 'identity registered at the old address is removed')
  assert.equal(fs.existsSync(files.ticket), false, 'unused ticket from the old address is removed')
  assert.deepEqual(readJson(files.note), { origin: B, clearedFrom: A })
  const s = host.status()
  assert.equal(s.registeredOrigin, B)
  assert.equal(s.workerId, undefined)
  // 二进制起不来：按拉起失败处理并进入退避，不会一直显示运行中（R-09）
  assert.equal(s.running, false)
  assert.ok(s.spawnError, 'spawn failure is reported')
  assert.ok(s.restartAt, 'spawn failure is retried with back-off')
  // 等票据时把来龙去脉说清楚
  host.lastExit = { code: 5, at: new Date().toISOString() }
  const reason = host.status().needTicketReason || ''
  assert.ok(reason.includes(A) && reason.includes(B), reason)
})

test('同一个控制面只是写法不同：不用确认，也不清除原登记', async (t) => {
  const ctx = await mk(t, 'same-origin', {
    config: { enabled: true, url: `${A}/` },
    identity: { worker_id: 'w-1', hostname: 'h1', token: TOKEN },
    note: { origin: A, workerId: 'w-1', hostname: 'h1' },
  })
  ctx.armed()
  const r = ctx.host.setConfig({ url: `${A}/some/path` })
  assert.equal(r.ok, true)
  assert.equal(r.code, undefined)
  await pause(300)
  assert.ok(fs.existsSync(ctx.files.identity), 'same origin: identity stays')
  assert.deepEqual(readJson(ctx.files.note), { origin: A, workerId: 'w-1', hostname: 'h1' })
})

test('没有登记记录的身份（旧版本登记的，或者记录丢失）：不能确认登记在哪个控制面，启动之前清除，不按现在的地址认领', async (t) => {
  const ctx = await mk(t, 'unverifiable', { config: { enabled: true, url: A } })
  // 应用启动之后才放进去的身份文件：升级之后、Runner 还没有拉起过的那段时间里，本机就是这种状态
  fs.writeFileSync(ctx.files.identity, JSON.stringify({ worker_id: 'w-7', hostname: 'h7', token: TOKEN }))
  ctx.armed()
  ctx.host.start(true)
  await pause(300)
  assert.equal(fs.existsSync(ctx.files.identity), false, 'identity without an origin note is removed before the runner starts')
  assert.deepEqual(readJson(ctx.files.note), { origin: A, unverifiable: true })
  assert.equal(ctx.host.status().workerId, undefined)
  // 等票据时说明原因：用户需要知道为什么要重新登记
  ctx.host.lastExit = { code: 5, at: new Date().toISOString() }
  const reason = ctx.host.status().needTicketReason || ''
  assert.ok(reason.includes('无法确认'), reason)
  assert.equal(reason.includes(TOKEN), false, 'reason never carries the token')
})

test('有身份文件、没有登记记录时改地址：先要求确认；确认之后清除原登记，不把它算作新地址的登记', async (t) => {
  const ctx = await mk(t, 'unverifiable-switch', { config: { enabled: true, url: A } })
  fs.writeFileSync(ctx.files.identity, JSON.stringify({ worker_id: 'w-7', token: TOKEN }))
  // 没带确认标记：不保存，身份文件原样保留
  const first = ctx.host.setConfig({ url: B })
  assert.equal(first.ok, false)
  assert.equal(first.code, 'control-plane-changed')
  assert.equal(first.from, A)
  assert.ok(fs.existsSync(ctx.files.identity), 'identity kept when not acknowledged')
  // 确认之后：原登记清除。它不会留下来跟着新地址使用，登记记录也不会写成「已登记于新地址」
  ctx.armed()
  const second = ctx.host.setConfig({ url: B, acknowledgeControlPlaneChange: true })
  assert.equal(second.ok, true)
  await pause(400)
  assert.equal(fs.existsSync(ctx.files.identity), false, 'identity is cleared instead of being adopted for the new address')
  assert.deepEqual(readJson(ctx.files.note), { origin: B, unverifiable: true })
  assert.equal(ctx.host.status().workerId, undefined)
  // 再改一次地址：本机已经没有登记，不再需要确认
  const third = ctx.host.setConfig({ url: 'https://third.example' })
  assert.equal(third.ok, true)
  assert.equal(third.code, undefined)
})

test('停用状态下改地址：确认之后原登记随即清除，不停留到下一次拉起', async (t) => {
  const ctx = await mk(t, 'disabled-switch', {
    config: { enabled: false, url: A },
    identity: { worker_id: 'w-1', token: TOKEN },
    note: { origin: A, workerId: 'w-1', hostname: 'h1' },
    ticket: 'TICKET-FOR-A',
  })
  const first = ctx.host.setConfig({ url: B })
  assert.equal(first.code, 'control-plane-changed')
  assert.ok(fs.existsSync(ctx.files.identity), 'not saved without acknowledgement')
  const second = ctx.host.setConfig({ url: B, acknowledgeControlPlaneChange: true })
  assert.equal(second.ok, true)
  await pause(400)
  assert.equal(ctx.host.status().enabled, false)
  assert.equal(fs.existsSync(ctx.files.identity), false, 'identity cleared while the runner is disabled')
  assert.equal(fs.existsSync(ctx.files.ticket), false, 'ticket for the old control plane cleared too')
  // 停用期间给新地址录入的票据：启用时保留（清除发生在录入之前）
  const w = ctx.host.writeTicket('TICKET-FOR-B')
  assert.equal(w.ok, true)
  const on = ctx.host.setConfig({ enabled: true })
  assert.equal(on.ok, true)
  await pause(400)
  assert.equal(fs.readFileSync(ctx.files.ticket, 'utf8'), 'TICKET-FOR-B', 'ticket entered after the address change is kept')
})

test('没有身份、留着没用过的票据时改地址：不用确认，票据随地址一起清除', async (t) => {
  const ctx = await mk(t, 'ticket-only', { config: { enabled: false, url: A } })
  assert.equal(ctx.host.writeTicket('TICKET-FOR-A').ok, true)
  const r = ctx.host.setConfig({ url: B })
  assert.equal(r.ok, true)
  assert.equal(r.code, undefined, 'no registration on this device: no confirmation needed')
  await pause(400)
  assert.equal(fs.existsSync(ctx.files.ticket), false, 'ticket issued for the old control plane is not handed to the new one')
  assert.deepEqual(readJson(ctx.files.note), { origin: B, clearedFrom: A })
})

test('票据直接放进数据目录（文件方式）：也算作给现在配置的控制面的，改地址后清除', async (t) => {
  const ctx = await mk(t, 'ticket-file', { config: { enabled: false, url: A } })
  fs.writeFileSync(ctx.files.ticket, 'TICKET-FOR-A')
  // 文件监视是轮询的：直接走宿主的回调
  ctx.host.onTicketChanged()
  assert.equal(readJson(ctx.files.note).origin, A)
  assert.equal(ctx.host.setConfig({ url: B }).ok, true)
  await pause(400)
  assert.equal(fs.existsSync(ctx.files.ticket), false)
})

test('登记记录写不进去：带着票据不拉起，票据也不保存', async (t) => {
  const ctx = await mk(t, 'note-unwritable', { config: { enabled: true, url: A } })
  // 让登记记录写不进去：那个位置换成一个目录
  fs.mkdirSync(ctx.files.note)
  ctx.armed()
  assert.equal(ctx.host.writeTicket('TICKET-XYZ').ok, false, 'ticket is not stored when its control plane cannot be noted')
  assert.equal(fs.existsSync(ctx.files.ticket), false)
  fs.writeFileSync(ctx.files.ticket, 'TICKET-XYZ')
  ctx.host.restarts = 0
  const r = ctx.host.start(true)
  assert.equal(r.ok, false)
  assert.ok(r.err.includes('登记记录写不进去'), r.err)
  assert.equal(ctx.host.status().spawnError, undefined, 'Runner was never spawned')
  assert.equal(ctx.host.status().configError, r.err)
})

test('Runner 运行中改了地址：登记记录仍按 Runner 这一次拉起所带的地址写，随后拉起之前清除这份身份', async (t) => {
  const ctx = await mk(t, 'spawn-origin', { config: { enabled: true, url: A } })
  // 拉起时的地址取自启动那一刻的配置
  ctx.armed()
  ctx.host.start(true)
  assert.equal(ctx.host.spawnOrigin, A)
  // 模拟 Runner 正在运行：子进程收到停止信号后要过一会儿才退出。退出时宿主先清掉对它的引用（与真实的子进程一样）
  const fake = fakeChild(() => { if (ctx.host.child === fake.obj) ctx.host.child = null })
  ctx.host.child = fake.obj
  ctx.host.setConfig({ url: B, acknowledgeControlPlaneChange: true })
  // Runner 停下来之前，输出了一条登记成功（用票据完成了登记）
  ctx.host.noteRegistration({ event: 'registered', at: '', worker_id: 'w-9', hostname: 'h9' })
  assert.deepEqual(readJson(ctx.files.note), { origin: A, workerId: 'w-9', hostname: 'h9' }, 'note keeps the address the runner was started with')
  // Runner 把身份写了下来，然后退出：下一次拉起之前按记录核对，这份身份属于原地址，清除
  fs.writeFileSync(ctx.files.identity, JSON.stringify({ worker_id: 'w-9', token: TOKEN }))
  fake.exit()
  await pause(400)
  assert.equal(fs.existsSync(ctx.files.identity), false, 'identity registered while the address was changing is not kept for the new address')
  assert.deepEqual(readJson(ctx.files.note), { origin: B, clearedFrom: A })
})

/** 一个不会自己退出的子进程替身：停止信号不起作用，测试说退出才退出。退出时先调用 onExit（如有） */
function fakeChild(onExit) {
  const listeners = []
  const obj = {
    pid: 4242, exitCode: null, signalCode: null,
    kill: () => true,
    on: (event, fn) => { listeners.push([event, fn]) },
    once: (event, fn) => { listeners.push([event, fn]) },
  }
  if (onExit) obj.on('exit', onExit)
  return { obj, exit: () => { for (const [event, fn] of listeners) if (event === 'exit') fn(0, null) } }
}

test('应用启动时就核对：应用没有运行的时候改过地址，原登记在启动时清除（停用状态下也是）', async (t) => {
  const ctx = await mk(t, 'settle-at-init', {
    config: { enabled: false, url: B },
    identity: { worker_id: 'w-1', token: TOKEN },
    note: { origin: A, workerId: 'w-1' },
    ticket: 'TICKET-FOR-A',
  })
  assert.equal(ctx.host.status().enabled, false)
  assert.equal(fs.existsSync(ctx.files.identity), false, 'identity registered at the old address is cleared at start-up')
  assert.equal(fs.existsSync(ctx.files.ticket), false, 'ticket for the old address is cleared at start-up')
  assert.deepEqual(readJson(ctx.files.note), { origin: B, clearedFrom: A })
})

test('原登记清不掉：不拉起 Runner，按配置错误说明原因', async (t) => {
  const ctx = await mk(t, 'cannot-clear', { config: { enabled: true, url: B }, note: { origin: A, workerId: 'w-1' } })
  // 让身份文件删不掉：那个位置换成一个目录。登记记录写着这份身份登记在 A
  fs.mkdirSync(ctx.files.identity)
  fs.writeFileSync(ctx.files.note, JSON.stringify({ origin: A, workerId: 'w-1' }))
  ctx.armed()
  const r = ctx.host.start(true)
  assert.equal(r.ok, false)
  assert.ok(r.err.includes(A) && r.err.includes(B) && r.err.includes('没能清除'), r.err)
  assert.equal(ctx.host.status().running, false)
  assert.equal(ctx.host.status().spawnError, undefined, 'Runner was never spawned')
  assert.equal(ctx.host.status().configError, r.err)
  assert.equal(ctx.host.status().lastExit.code, 4)
  assert.ok(fs.existsSync(ctx.files.identity))
})

test('作业工作目录在用户主目录下：定下来之后不再变；应用数据目录里原来的 work 目录不再建，也不迁移', async (t) => {
  const ctx = await mk(t, 'work-home', { config: { enabled: true, url: A } })
  const work = path.join(ctx.home, 'ohpcd-jobs')
  assert.equal(ctx.host.workRoot(), work)
  assert.equal(ctx.host.workRoot(), work)
  assert.ok(fs.statSync(work).isDirectory())
  assert.equal(fs.existsSync(path.join(ctx.state.userData, 'ohpcd-runner', 'work')), false)
  // 配置、登记记录所在的位置没有动
  assert.equal(ctx.host.statusForPanel().locations.data, path.join(ctx.state.userData, 'ohpcd-runner'))
})

test('主目录下建不出作业工作目录：沿用应用数据目录里原来的位置，给页面的两个位置与诊断里写明这是退路', async (t) => {
  let notADir = ''
  const ctx = await mk(t, 'work-fallback', { config: { enabled: true, url: A } }, {
    beforeInit(host, state) {
      /* 「用户主目录」的位置上是一个文件：在那里建不出目录 */
      notADir = path.join(state.userData, 'home-is-a-file')
      fs.writeFileSync(notADir, 'x')
      host.userHome = () => notADir
    },
  })
  const loc = ctx.host.statusForPanel().locations
  assert.deepEqual(loc, {
    jobWork: path.join(ctx.state.userData, 'ohpcd-runner', 'work'), jobWorkInHome: false, jobWorkFallback: true, data: path.join(ctx.state.userData, 'ohpcd-runner'),
  })
  assert.ok(fs.statSync(loc.jobWork).isDirectory())
  const diag = ctx.state.handlers.get('runner:diag')()
  assert.ok(diag.includes(`作业工作目录: ${loc.jobWork}（主目录下建不出目录或写不进去，暂用应用数据目录）`), diag)
  assert.equal(diag.includes('以前的作业工作目录'), false)
})

test('页面只拿得到界面需要的字段：路径、进程号、外部执行器、二进制覆盖项、stderr 尾部都不外出', async (t) => {
  const ctx = await mk(t, 'projection', {
    config: { enabled: true, url: A, path: 'X', taskHome: 'Y', executors: { ci: 'some-command' }, binary: 'Z' },
  })
  // 有子进程在运行时，进程号确实在完整状态里——这样「页面拿不到它」才不是一句空话
  const fake = fakeChild()
  ctx.host.child = fake.obj
  fake.obj.exitCode = 0 // 测试收尾时不必等这个替身退出
  ctx.host.stderrBuf = 'STDERR-TAIL-MUST-STAY-IN-MAIN'
  const full = ctx.host.status()
  assert.equal(full.pid, 4242)
  assert.ok(full.dir && full.stderrTail)
  const view = ctx.host.statusForPanel()
  for (const key of ['dir', 'binary', 'pid', 'stderrTail']) assert.equal(key in view, false, key)
  for (const key of ['path', 'taskHome', 'executors', 'binary']) assert.equal(key in view.config, false, key)
  assert.equal(view.config.url, A)
  const viaIpc = ctx.state.handlers.get('runner:config:get')()
  for (const key of ['path', 'taskHome', 'executors', 'binary']) assert.equal(key in viaIpc, false, key)
  // 两个位置给页面（工作台与设置视图里分别写明）：作业工作目录在用户主目录下，配置、登记记录、凭据、日志在应用数据目录
  assert.deepEqual(view.locations, { jobWork: path.join(ctx.home, 'ohpcd-jobs'), jobWorkInHome: true, jobWorkFallback: false, data: path.join(ctx.state.userData, 'ohpcd-runner') })
  // 诊断文本与状态同一口径：不带进程号和 stderr 尾部。数据目录只出现在写明位置的那几行里
  const diag = ctx.state.handlers.get('runner:diag')()
  const pathLines = diag.split('\n').filter((l) => l.includes(ctx.state.userData))
  assert.ok(pathLines.length >= 3, 'diagnostic text names both locations and the old work directory')
  for (const l of pathLines) assert.match(l, /^(作业工作目录|配置、登记记录、凭据与日志|以前的作业工作目录)/, l)
  assert.ok(diag.includes(`作业工作目录: ${path.join(ctx.home, 'ohpcd-jobs')}（用户主目录）`), 'diagnostic text names the work directory in the home directory')
  assert.equal(diag.includes('pid='), false, 'pid in the diagnostic text')
  assert.equal(diag.includes('STDERR-TAIL'), false, 'stderr tail in the diagnostic text')
  assert.ok(diag.includes('工位:'), 'diagnostic text still carries the useful state')
  // 这些项只可能在配置文件里出现：二进制覆盖项在非开发版构建里不生效
  assert.equal(ctx.host.binary, '')
  for (const channel of ['runner:status', 'runner:config:set', 'runner:ticket:write', 'runner:ticket:clear']) {
    assert.equal(typeof ctx.state.handlers.get(channel), 'function', channel)
  }
})

test('内嵌的 Runner 不在 bundle 里或没有权限访问：状态直接给出原因，不再一直显示「自检中」', async (t) => {
  const ctx = await mk(t, 'binary-missing', { config: { enabled: true, url: A } })
  // 包里的程序在测试机上不存在
  let s = ctx.host.status()
  assert.equal(s.available, false)
  assert.equal(s.selfCheck, false)
  assert.match(s.selfCheckReason, /不在 bundle 里/)
  assert.equal(s.reason, s.selfCheckReason)
  assert.match(ctx.host.start(true).err, /不在 bundle 里/)
  // 程序解压到了安装目录、系统却拒绝应用查看它的属性（stat 报 EACCES）：这不说明它不能运行，
  // 宿主不在这里下结论，照常拿这个路径去执行（自检）
  const fsCjs = (await import('node:fs')).default
  const realStat = fsCjs.statSync
  fsCjs.statSync = (p, ...rest) => {
    // path.join 在 Windows 上用反斜杠；设备上得到的路径用的是斜杠
    if (String(p).replace(/\\/g, '/').startsWith('/data/storage/el1/bundle/')) {
      const e = new Error(`EACCES: permission denied, stat '${p}'`)
      e.code = 'EACCES'
      throw e
    }
    return realStat(p, ...rest)
  }
  syncBuiltinESMExports()
  const realExecFile = childProcess.execFile
  /** 内嵌程序「执行」的结果：下一拍交给宿主的回调（自检与取构建信息都走 execFile） */
  const execResult = (err, out) => {
    childProcess.execFile = (_cmd, _args, _opts, cb) => { setImmediate(() => cb(err, out, '')); return {} }
    syncBuiltinESMExports()
  }
  try {
    // 与 init() 的做法一致：找到的路径记下来，后面的自检与状态都用它
    ctx.host.binary = ctx.host.findBinary()
    const p = ctx.host.binary.replace(/\\/g, '/')
    // 用的是第一个候选位置（系统解压出来的位置）
    assert.equal(p, '/data/storage/el1/bundle/libs/arm64/ohpcd-runner/ohpcd-runner')
    // 执行也被系统拒绝：自检失败。原因写明是权限，带上路径，并写明直接执行的结果
    const e = new Error(`spawnSync ${p} EACCES`)
    e.code = 'EACCES'
    execResult(e, '')
    await ctx.host.probeVersion()
    let s = ctx.host.status()
    assert.equal(s.selfCheck, false)
    // 原因里的路径在 Windows 上是反斜杠（path.join），设备上是斜杠：比较前统一
    assert.equal(s.selfCheckReason.replace(/\\/g, '/'), `内嵌的 ohpcd-runner 在安装目录里，但应用没有权限访问（${p}）；不经检查直接运行它，系统也拒绝（EACCES）`)
    assert.equal(s.reason, s.selfCheckReason)
    assert.equal(s.available, false)
    assert.match(ctx.host.start(true).err, /没有权限访问/)
    // 查看属性被拒、执行没有被拒：自检通过，照常可以启动
    execResult(null, JSON.stringify({ ok: true, version: '0.0.1', os: 'linux', arch: 'arm64', isolation_level: 'workspace', checks: { subprocess: 'ok', state_dir: 'ok' } }))
    await ctx.host.probeVersion()
    s = ctx.host.status()
    assert.equal(s.selfCheck, true)
    assert.equal(s.selfCheckReason, undefined)
    assert.equal(s.available, true)
    assert.equal(s.reason, undefined)
    // 应用日志里自检成功的那一行只写 Runner 自检输出里真有的项：它的自检输出没有协议版本一项，这一行里不再出现 protocol=
    const { debugLines } = await import('./test-stubs/heavy.mjs')
    const okLine = debugLines.filter((l) => l.includes('self-check ok:')).pop()
    assert.match(okLine, / version=0\.0\.1 os=linux\/arm64 isolation=workspace$/, okLine)
    assert.equal(okLine.includes('protocol='), false, okLine)
  } finally {
    childProcess.execFile = realExecFile
    fsCjs.statSync = realStat
    syncBuiltinESMExports()
  }
})

test('地址校验：带用户名口令、非 http 协议、没有主机的地址都不收，报错不回显输入', async (t) => {
  const ctx = await mk(t, 'url', { config: { enabled: false, url: A } })
  // 带账号口令的示例地址拆成两段写：提交前的扫描不把它当成凭据
  const bad = ['https://' + 'user:SECRET-PASS@example.com', 'ftp://example.com', 'https://', 'javascript:alert(1)', 'https://exa mple.com', 'https://example.com?' + 'x'.repeat(600)]
  for (const url of bad) {
    const r = ctx.host.setConfig({ url })
    assert.equal(r.ok, false, url)
    assert.equal(r.err.includes('SECRET-PASS'), false, 'password echoed in the error')
  }
  assert.equal(readJson(ctx.files.config).url, A, 'config untouched by rejected input')
  const ok = ctx.host.setConfig({ url: '  https://example.com:8443/x///  ' })
  assert.equal(ok.ok, true)
  assert.equal(readJson(ctx.files.config).url, 'https://example.com:8443/x')
})

test('未启用时启动不了；录入的票据整份写入、不进日志；票据可以清除', async (t) => {
  const ctx = await mk(t, 'ticket', { config: { enabled: false, url: A } })
  const { host } = ctx
  // 先指定二进制：没有二进制时宿主在此之前就以「内嵌程序不在包里」为由不启动，测不到「未启用」这一条
  ctx.armed()
  assert.equal(host.start(true).err, 'Runner 未启用')
  const w = host.writeTicket('  TICKET-ABC-123  ')
  assert.equal(w.ok, true)
  assert.equal(fs.readFileSync(ctx.files.ticket, 'utf8'), 'TICKET-ABC-123')
  assert.equal(host.status().ticket.present, true)
  assert.equal(host.status().running, false, 'ticket does not start a disabled runner')
  assert.equal(host.writeTicket('   ').ok, false)
  assert.equal(host.clearTicket().ok, true)
  assert.equal(fs.existsSync(ctx.files.ticket), false)
  assert.equal(host.status().ticket.present, false)
  const { debugLines } = await import('./test-stubs/heavy.mjs')
  assert.equal(debugLines.some((l) => l.includes('TICKET-ABC-123')), false, 'ticket value in the debug log')
})

test('自检还没出结果时推迟的启动：这期间用户停了 Runner，自检出结果后也不再拉起', async (t) => {
  const ctx = await mk(t, 'deferred-stop', { config: { enabled: true, url: A } })
  ctx.armed()
  ctx.host.selfCheck = null
  let finishProbe
  ctx.host.probePromise = new Promise((resolve) => { finishProbe = resolve })
  ctx.host.start()
  await ctx.host.userStop()
  finishProbe()
  await pause(300)
  assert.equal(ctx.host.status().running, false)
  assert.equal(ctx.host.status().spawnError, undefined, 'deferred start must not spawn after a user stop')
  assert.equal(ctx.host.status().stopped, true)
})

test('应用退出：先等 Runner 停下来，等到了再退出；只等一次', async (t) => {
  const ctx = await mk(t, 'quit', { config: { enabled: false, url: A } })
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
  await new Promise((resolve) => child.once('spawn', resolve))
  ctx.host.child = child
  const onQuit = ctx.state.appOn.find(([event]) => event === 'before-quit')[1]
  let prevented = 0
  const event = { preventDefault: () => { prevented++ } }
  onQuit(event)
  assert.equal(prevented, 1, 'quit is held while the runner is stopping')
  for (let i = 0; i < 50 && ctx.state.quitCalls === 0; i++) await pause(100)
  assert.equal(ctx.state.quitCalls, 1, 'app quits once the runner has exited')
  // 被信号结束的进程记录的是结束信号，不是退出码
  assert.notEqual(child.exitCode ?? child.signalCode, null, 'runner process was terminated')
  onQuit(event)
  assert.equal(prevented, 1, 'a second quit request is not held')
})

test('应用退出：Runner 正在停止的过程中也要等到它退出', async (t) => {
  const ctx = await mk(t, 'quit-stopping', { config: { enabled: false, url: A } })
  // 停止已经在进行中（比如刚改了配置），子进程还没有退出
  const fake = fakeChild(() => { if (ctx.host.child === fake.obj) ctx.host.child = null })
  ctx.host.child = fake.obj
  const stopping = ctx.host.stop()
  const onQuit = ctx.state.appOn.find(([event]) => event === 'before-quit')[1]
  let prevented = 0
  onQuit({ preventDefault: () => { prevented++ } })
  assert.equal(prevented, 1, 'quit is held while a stop is in progress')
  await pause(200)
  assert.equal(ctx.state.quitCalls, 0, 'the app does not quit before the runner has exited')
  fake.exit()
  await stopping
  for (let i = 0; i < 50 && ctx.state.quitCalls === 0; i++) await pause(100)
  assert.equal(ctx.state.quitCalls, 1, 'the app quits once the runner has exited')
})

/* ---------- 工位令牌由系统密钥库保管（身份通道方式，Runner 协议 1.3） ----------
   本机没有关键资产存储，也没有能跑的 Runner：原生模块换成替身，Runner 换成一个照它的做法
   经 3 号描述符一问一答的 Node 进程（fakeRunnerMain）。宿主按平时的顺序启动
   （自检 → 决定令牌怎么保管 → 迁入旧身份与票据 → 核对身份归属 → 按配置拉起），要核对的是宿主这一侧。 */

const keystoreModule = await import('../../src/main/runner-keystore.ts')

const until = async (check, ms = 10000, what = 'condition') => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (check()) return
    await pause(50)
  }
  assert.fail('timed out waiting for ' + what)
}

/** 关键资产存储原生模块的替身（约束与真模块相同：一条明文 1–1024 字节） */
function fakeAddon() {
  const map = new Map()
  return {
    map,
    put(alias, text) {
      const n = Buffer.byteLength(text, 'utf8')
      if (n < 1 || n > 1024) throw Object.assign(new Error('secret must be 1..1024 bytes'), { code: '24000002' })
      map.set(alias, text)
    },
    get(alias) { return map.has(alias) ? map.get(alias) : null },
    del(alias) { return map.delete(alias) ? 1 : 0 },
    probe() { return 0 },
  }
}

/** 假的 Runner：只实现自检、status 子命令和与身份通道有关的部分，报文与退出码照 ohpcd-runner 的做法
    （有身份就上岗；没有身份时要票据，票据也没有、或者被拒，就以 5 退出；通道另一端关了以 6 退出）。
    环境里 OHPCD_FAKE_RUNNER_VARIANT = no-channel 时，status 不认 --identity-fd（以 3 结束） */
function fakeRunnerMain() {
  const fs = require('node:fs')
  const args = process.argv.slice(1)
  const channel = args.includes('--identity-fd')
  const emit = (o) => fs.writeSync(1, JSON.stringify(o) + '\n')
  if (args[0] === 'self-check') {
    emit({ ok: true, version: '0.0.1', os: 'openharmony', arch: 'arm64', isolation_level: 'workspace', checks: { subprocess: 'ok', state_dir: 'ok' } })
    process.exit(0)
  }
  if (args[0] === 'version') {
    if (process.env.OHPCD_FAKE_RUNNER_VARIANT === 'no-version') process.exit(3)
    emit({ version: '0.0.1', commit: 'f1b2ec39', date: '2026-12-11T03:00:38Z', protocol: '1.3' })
    process.exit(0)
  }
  let buf = ''
  let next = 1
  const gone = () => { emit({ event: 'identity_channel_closed', at: new Date().toISOString() }); process.exit(6) }
  const ask = (op, extra) => {
    const id = next++
    try { fs.writeSync(3, JSON.stringify(Object.assign({ id: id, op: op }, extra || {})) + '\n') } catch { gone() }
    for (;;) {
      const nl = buf.indexOf('\n')
      if (nl >= 0) {
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        if (!line.trim()) continue
        const resp = JSON.parse(line)
        if (resp.id !== id) continue
        return resp
      }
      const chunk = Buffer.alloc(65536)
      let n = 0
      try { n = fs.readSync(3, chunk, 0, chunk.length) } catch { n = 0 }
      if (n <= 0) gone()
      buf += chunk.toString('utf8', 0, n)
    }
  }
  if (args[0] === 'status') {
    if (channel && process.env.OHPCD_FAKE_RUNNER_VARIANT === 'no-channel') process.exit(3)
    const r = channel ? ask('load') : { ok: false }
    if (r.ok && r.identity) { emit({ registered: true }); process.exit(0) }
    emit({ needs_register: true, reason: '尚未登记' })
    process.exit(5)
  }
  if (!channel) process.exit(3)
  let identity = null
  const loaded = ask('load')
  if (loaded.ok) identity = loaded.identity
  if (!identity) {
    const tk = ask('ticket')
    const ticket = tk.ok ? tk.ticket : null
    if (!ticket || ticket === 'REJECT-ME') process.exit(5)
    emit({ event: 'registered', at: new Date().toISOString(), worker_id: 'w-9', hostname: 'h9' })
    identity = { worker_id: 'w-9', hostname: 'h9', worker_token: 'FAKE-NEW-TOKEN-9Q' }
    if (!ask('save', { identity: identity }).ok) process.exit(2)
  }
  emit({ event: 'ready', at: new Date().toISOString(), worker_id: identity.worker_id })
  setInterval(() => ask('load'), 200)
}

/** 让宿主把 fakePath 当作内嵌的 Runner：实际拉起的是一个跑着假 Runner 的 Node 进程
    （自检走 execFile，其余走 spawn；启动选项原样交给它，环境只用宿主给的那几项，再补上 Windows 起进程要用的）。
    main 是假 Runner 的入口函数（缺省是上面这个控制面来源用的；GitHub 来源用下面的 fakeGithubRunnerMain）。
    返回每次拉起时的参数 */
function useFakeRunner(t, fakePath, main = fakeRunnerMain) {
  const realSpawn = childProcess.spawn
  const realExecFile = childProcess.execFile
  const source = `(${main.toString()})()`
  const env = (given) => {
    const out = { ...(given || {}) }
    for (const key of Object.keys(process.env)) {
      if (/^(systemroot|windir|path|temp|tmp|userprofile|appdata|localappdata|comspec|pathtext|ohpcd_fake_runner_variant)$/i.test(key)) out[key] = process.env[key]
    }
    return out
  }
  const spawned = []
  const kids = []
  const track = (child) => { kids.push(child); return child }
  childProcess.spawn = (cmd, args, opts) => {
    if (cmd !== fakePath) return realSpawn(cmd, args, opts)
    spawned.push(args)
    return track(realSpawn(process.execPath, ['-e', source, ...args], { ...opts, env: env(opts && opts.env) }))
  }
  childProcess.execFile = (cmd, args, opts, cb) => {
    if (cmd !== fakePath) return realExecFile(cmd, args, opts, cb)
    return track(realExecFile(process.execPath, ['-e', source, ...args], { ...opts, env: env(opts && opts.env) }, cb))
  }
  syncBuiltinESMExports()
  t.after(() => { childProcess.spawn = realSpawn; childProcess.execFile = realExecFile; syncBuiltinESMExports() })
  /** 等所有拉起过的子进程都退出（Runner 退出之后宿主还会跑一次 status 子进程，收尾时要等它） */
  spawned.settled = () => Promise.all(kids
    .filter((child) => child.exitCode === null && child.signalCode === null)
    .map((child) => new Promise((resolve) => child.once('exit', resolve))))
  return spawned
}

/**
 * 按平时的启动顺序起来的宿主，包里的 Runner 是上面的假 Runner。
 *   addon   关键资产存储原生模块的替身；null 表示本机没有这个模块
 *   prepare 宿主启动之前往关键资产存储里放上一次运行留下的内容
 *   beforeInit 宿主启动之前要做的事（种子文件已经写好）
 * 返回值里 store 是直接读关键资产存储替身用的，spawned 是每次拉起 Runner 时的参数
 */
async function ksHost(t, label, seed = {}, { addon = fakeAddon(), prepare, beforeInit } = {}) {
  keystoreModule.setKeystoreAddon(addon)
  t.after(() => keystoreModule.setKeystoreAddon(undefined))
  let spawned = []
  const ctx = await mk(t, label, seed, {
    beforeInit: (host, state) => {
      host.findBinary = () => path.join(state.userData, 'fake-ohpcd-runner')
      spawned = useFakeRunner(t, host.findBinary())
      if (beforeInit) beforeInit(state)
      if (prepare) prepare(new keystoreModule.AssetSecretStore(addon))
    },
    settled: () => (spawned.settled ? spawned.settled() : Promise.resolve()),
  })
  await ctx.host.probePromise
  return { ...ctx, spawned, addon, store: addon ? new keystoreModule.AssetSecretStore(addon) : null }
}

const NEW_IDENTITY = { worker_id: 'w-9', hostname: 'h9', worker_token: 'FAKE-NEW-TOKEN-9Q' }
const stateFile = (ctx, name) => path.join(ctx.state.userData, 'ohpcd-runner', 'state', name)

test('原生模块在没有这条资产时返回 undefined：照样进入关键资产存储方式（2026-12-10 真机上第一次没有进入的原因）', async (t) => {
  const addon = fakeAddon()
  // 真机上的原生模块在没有这条资产时回调返回空指针，JavaScript 拿到的是 undefined
  addon.get = (alias) => (addon.map.has(alias) ? addon.map.get(alias) : undefined)
  const identity = { worker_id: 'w-1', hostname: 'h1', worker_token: TOKEN }
  // 盘上有向现在配置的控制面登记的身份：迁进关键资产存储
  const withIdentity = await ksHost(t, 'ks-undefined-get', {
    config: { enabled: false, url: A },
    identity,
    note: { origin: A, workerId: 'w-1', hostname: 'h1' },
  }, { addon })
  assert.equal(withIdentity.host.status().identityStore, 'keystore', withIdentity.host.status().identityStoreNote)
  assert.deepEqual(withIdentity.host.channelOps().load(), identity)
  assert.equal(fs.existsSync(withIdentity.files.identity), false)
  // 盘上什么都没有、关键资产存储里也是空的
  const empty = await ksHost(t, 'ks-undefined-get-empty', { config: { enabled: false, url: A } }, { addon })
  assert.equal(empty.host.status().identityStore, 'keystore', empty.host.status().identityStoreNote)
  assert.equal(empty.host.channelOps().load(), null)
  assert.equal(empty.host.channelOps().ticket(), null)
  // 自检时顺带测的「删除一条不存在的资产」：替身没有这个函数，诊断输出里没有这一行
  assert.equal(withIdentity.host.diagnostics().includes('删除一条不存在的资产'), false)
  // 退回文件方式时原因里带服务的结果码，不带错误原文
  const failing = { ...fakeAddon(), get: () => { throw Object.assign(new Error('query failed'), { code: '24000004' }) } }
  const fellBack = await ksHost(t, 'ks-error-code', { config: { enabled: false, url: A }, identity, note: { origin: A, workerId: 'w-1', hostname: 'h1' } }, { addon: failing })
  assert.equal(fellBack.host.status().identityStore, 'file')
  assert.ok(fellBack.host.status().identityStoreNote.includes('结果码 24000004'), fellBack.host.status().identityStoreNote)
  assert.equal(fellBack.host.status().identityStoreNote.includes('query failed'), false)
})

test('升级后第一次启动：向现在配置的控制面登记的身份迁进关键资产存储，身份文件、留底、写了一半的临时文件都删除；票据文件同样迁进去', async (t) => {
  const identity = { worker_id: 'w-1', hostname: 'h1', worker_token: TOKEN }
  const ctx = await ksHost(t, 'ks-migrate', {
    config: { enabled: false, url: A },
    identity,
    note: { origin: A, workerId: 'w-1', hostname: 'h1' },
    ticket: 'TICKET-FOR-A',
  }, {
    // 留底文件与写了一半的临时文件也带着令牌
    beforeInit: (state) => {
      const dir = path.join(state.userData, 'ohpcd-runner', 'state')
      fs.writeFileSync(path.join(dir, 'worker.json.prev'), JSON.stringify({ worker_id: 'w-0', worker_token: 'OLD-' + TOKEN }))
      fs.writeFileSync(path.join(dir, 'worker.json.tmp'), 'half written')
    },
  })
  const { host } = ctx
  assert.equal(host.status().identityStore, 'keystore', host.status().identityStoreNote)
  assert.equal(host.status().selfCheck, true)
  // 身份：关键资产存储里是原样的一份；盘上带令牌的文件都没有了
  assert.equal(ctx.store.get('identity'), JSON.stringify(identity))
  assert.equal(fs.existsSync(ctx.files.identity), false)
  assert.equal(fs.existsSync(stateFile(ctx, 'worker.json.prev')), false)
  assert.equal(fs.existsSync(stateFile(ctx, 'worker.json.tmp')), false)
  assert.deepEqual(host.channelOps().load(), identity)
  assert.equal(host.status().workerId, 'w-1', 'the registration note still tells the worker id')
  assert.equal(host.status().registeredOrigin, A)
  // 票据：迁进去，文件删除；录入时间沿用文件的时间
  assert.equal(host.status().ticket.present, true)
  assert.ok(host.status().ticket.at)
  assert.equal(fs.existsSync(ctx.files.ticket), false)
  assert.equal(host.channelOps().ticket(), 'TICKET-FOR-A')
  // 页面拿得到保管方式；数据目录的路径照旧不出主进程
  const view = host.statusForPanel()
  assert.equal(view.identityStore, 'keystore')
  assert.equal('dir' in view, false)
  // 调试日志里没有令牌、没有票据
  const { debugLines } = await import('./test-stubs/heavy.mjs')
  assert.equal(debugLines.some((l) => l.includes(TOKEN) || l.includes('TICKET-FOR-A')), false)
})

test('关键资产存储方式：登记在别的控制面的身份、无法确认登记在哪个控制面的身份都不迁——文件删除，记录写明原因', async (t) => {
  const atA = await ksHost(t, 'ks-migrate-other', {
    config: { enabled: false, url: B },
    identity: { worker_id: 'w-1', worker_token: TOKEN },
    note: { origin: A, workerId: 'w-1' },
  })
  assert.equal(atA.store.get('identity'), null, 'identity registered at another control plane is not moved into the keystore')
  assert.equal(fs.existsSync(atA.files.identity), false)
  assert.deepEqual(readJson(atA.files.note), { origin: B, clearedFrom: A })
  // 升级之后才放进数据目录的身份文件：没有登记记录
  const unknown = await ksHost(t, 'ks-migrate-unknown', {
    config: { enabled: false, url: A },
    identity: { worker_id: 'w-7', worker_token: TOKEN },
  })
  assert.equal(unknown.store.get('identity'), null, 'identity without an origin note is not adopted')
  assert.equal(fs.existsSync(unknown.files.identity), false)
  assert.deepEqual(readJson(unknown.files.note), { origin: A, unverifiable: true })
  assert.equal(unknown.host.status().workerId, undefined)
})

test('关键资产存储方式：应用没有运行的时候改了地址，上一次存在关键资产存储里的身份与票据在启动时清除', async (t) => {
  const ctx = await ksHost(t, 'ks-stale', { config: { enabled: false, url: B }, note: { origin: A, workerId: 'w-1' } }, {
    prepare: (store) => {
      store.put('identity', JSON.stringify({ worker_id: 'w-1', worker_token: TOKEN }))
      store.put('ticket', A + '\n2026-12-10T00:00:00.000Z\nTICKET-FOR-A')
    },
  })
  assert.equal(ctx.host.status().identityStore, 'keystore', ctx.host.status().identityStoreNote)
  assert.equal(ctx.store.get('identity'), null, 'identity registered at the old address is cleared at start-up')
  assert.equal(ctx.store.get('ticket'), null, 'a ticket issued for the old address is cleared too')
  assert.equal(ctx.host.status().ticket.present, false)
  assert.deepEqual(readJson(ctx.files.note), { origin: B, clearedFrom: A })
})

test('关键资产存储用不了：照旧用文件，原因给界面；上一次留在关键资产存储里的身份不带着用，也不写回盘上', async (t) => {
  // 没有原生模块
  const none = await ksHost(t, 'ks-none', {
    config: { enabled: false, url: A },
    identity: { worker_id: 'w-1', token: TOKEN },
    note: { origin: A, workerId: 'w-1' },
  }, { addon: null })
  assert.equal(none.host.status().identityStore, 'file')
  assert.ok(none.host.status().identityStoreNote.includes('关键资产存储模块'), none.host.status().identityStoreNote)
  assert.ok(fs.existsSync(none.files.identity), 'file mode keeps the identity file')
  // 自检给出结果码
  const rc = await ksHost(t, 'ks-probe-rc', { config: { enabled: false, url: A } }, { addon: { ...fakeAddon(), probe: () => 24000002 } })
  assert.equal(rc.host.status().identityStore, 'file')
  assert.ok(rc.host.status().identityStoreNote.includes('24000002'), rc.host.status().identityStoreNote)
  // 身份文件删不掉：不带着一半的状态进入关键资产存储方式
  const stuck = await ksHost(t, 'ks-stuck', {
    config: { enabled: false, url: A },
    identity: { worker_id: 'w-1', worker_token: TOKEN },
    note: { origin: A, workerId: 'w-1' },
  }, {
    beforeInit: (state) => {
      const file = path.join(state.userData, 'ohpcd-runner', 'state', 'worker.json')
      fs.rmSync(file)
      fs.mkdirSync(file)
    },
  })
  assert.equal(stuck.host.status().identityStore, 'file')
  assert.ok(stuck.host.status().identityStoreNote.includes('没能删除'), stuck.host.status().identityStoreNote)
  assert.equal(stuck.store.get('identity'), null, 'nothing is left in the keystore when file mode is kept')
  // 内嵌的 Runner 不认 --identity-fd：照旧用文件，需要重新登记
  process.env.OHPCD_FAKE_RUNNER_VARIANT = 'no-channel'
  t.after(() => { delete process.env.OHPCD_FAKE_RUNNER_VARIANT })
  const old = await ksHost(t, 'ks-no-channel', { config: { enabled: false, url: A }, note: { origin: A, workerId: 'w-1' } }, {
    prepare: (store) => store.put('identity', JSON.stringify({ worker_id: 'w-1', worker_token: TOKEN })),
  })
  assert.equal(old.host.status().identityStore, 'file')
  assert.ok(old.host.status().identityStoreNote.includes('不支持身份通道'), old.host.status().identityStoreNote)
  assert.equal(old.store.get('identity'), null, 'the keystore copy is not carried into file mode')
  assert.equal(fs.existsSync(old.files.identity), false, 'and it is not written back to disk')
})

test('通道请求的处理：Runner 交来什么，保管处存什么；不完整的身份不收；清除身份不影响还没用的票据', async (t) => {
  const ctx = await ksHost(t, 'ks-ops', { config: { enabled: false, url: A } })
  const ops = ctx.host.channelOps()
  assert.equal(ops.load(), null)
  assert.throws(() => ops.save({ worker_id: 'w-1' }), /不完整/)
  assert.throws(() => ops.save('not an identity'), /不完整/)
  assert.equal(ctx.store.get('identity'), null, 'an incomplete identity is never stored')
  ops.save(NEW_IDENTITY)
  assert.deepEqual(ops.load(), NEW_IDENTITY)
  assert.equal(fs.existsSync(ctx.files.identity), false, 'the identity is not written to disk')
  assert.equal(ctx.host.writeTicket('TICKET-XYZ').ok, true)
  assert.equal(ops.ticket(), 'TICKET-XYZ', 'the runner gets the ticket text only')
  ops.clear()
  assert.equal(ops.load(), null)
  assert.equal(ops.ticket(), 'TICKET-XYZ', 'an unused ticket survives clearing the identity')
  // 录入票据、清除票据：都不落文件
  assert.equal(fs.existsSync(ctx.files.ticket), false)
  assert.equal(ctx.host.clearTicket().ok, true)
  assert.equal(ops.ticket(), null)
  assert.equal(ctx.host.status().ticket.present, false)
})

test('关键资产存储方式：票据直接放进数据目录的，迁进关键资产存储，文件删除', async (t) => {
  const ctx = await ksHost(t, 'ks-ticket-file', { config: { enabled: false, url: A } })
  fs.writeFileSync(ctx.files.ticket, 'TICKET-DROPPED-IN')
  ctx.host.onTicketChanged()
  assert.equal(fs.existsSync(ctx.files.ticket), false)
  assert.equal(ctx.host.status().ticket.present, true)
  assert.equal(ctx.host.channelOps().ticket(), 'TICKET-DROPPED-IN')
})

test('关键资产存储方式：给原来的控制面留着的票据不交给新地址——拉起之前清除，清不掉就不启动', async (t) => {
  const ctx = await ksHost(t, 'ks-ticket-origin', { config: { enabled: true, url: B } })
  const { host } = ctx
  await until(() => host.status().lastExit?.code === 5, 15000, 'the first start (no identity, no ticket)')
  const starts = ctx.spawned.length
  // 票据是给 A 签发的，之后控制面地址改成了 B（票据的归属记在关键资产存储里）
  host.writeTicketStore(A, 'TICKET-FOR-A', '2026-12-10T00:00:00.000Z')
  host.restarts = 0
  const first = host.start(true)
  assert.equal(first.ok, true)
  assert.equal(ctx.store.get('ticket'), null, 'a ticket issued for another control plane is removed before the runner starts')
  await until(() => ctx.spawned.length > starts && !host.status().running, 15000, 'exit 5 without a ticket')
  // 关键资产存储删不掉：Runner 不启动，原因给界面
  host.writeTicketStore(A, 'TICKET-FOR-A', '2026-12-10T00:00:00.000Z')
  const realDel = ctx.addon.del
  ctx.addon.del = (alias) => {
    if (alias.includes('.ticket.')) throw Object.assign(new Error('remove failed'), { code: '24000003' })
    return realDel(alias)
  }
  await host.stop()
  host.restarts = 0
  const starts2 = ctx.spawned.length
  const second = host.start(true)
  assert.equal(second.ok, false)
  assert.ok(second.err.includes('没能清除') && second.err.includes(A), second.err)
  assert.equal(second.err.includes('TICKET-FOR-A'), false, 'the ticket text never appears in an error')
  assert.equal(host.status().configError, second.err)
  assert.equal(host.status().lastExit.code, 4)
  assert.equal(ctx.spawned.length, starts2, 'the runner is never spawned')
  ctx.addon.del = realDel
})

test('关键资产存储方式：改地址之后，给原来的控制面留着的票据随地址一起清除（停用状态下也是）', async (t) => {
  const ctx = await ksHost(t, 'ks-ticket-switch', { config: { enabled: false, url: A } })
  assert.equal(ctx.host.writeTicket('TICKET-FOR-A').ok, true)
  assert.equal(ctx.host.status().ticket.present, true)
  const r = ctx.host.setConfig({ url: B })
  assert.equal(r.ok, true)
  assert.equal(r.code, undefined, 'no registration on this device: no confirmation needed')
  await pause(400)
  assert.equal(ctx.host.status().ticket.present, false)
  assert.equal(ctx.store.get('ticket'), null)
  assert.deepEqual(readJson(ctx.files.note), { origin: B, clearedFrom: A })
})

test('关键资产存储方式下拉起 Runner：身份经通道交给它、新身份经通道交回；盘上没有带令牌的文件；登记成功后票据清除', async (t) => {
  const ctx = await ksHost(t, 'ks-run', { config: { enabled: true, url: A } })
  const { host } = ctx
  // 启用状态下应用启动就拉起。没有身份也没有票据：Runner 以 5 退出，等票据；为什么要票据经通道问出来
  await until(() => host.status().lastExit?.code === 5, 15000, 'exit 5')
  assert.equal(host.status().waitingTicket, true)
  assert.equal(host.status().ticket.present, false)
  await until(() => !!host.status().needTicketReason, 15000, 'need-reason')
  assert.ok(host.status().needTicketReason.includes('尚未登记'), host.status().needTicketReason)
  // 启动参数：带 --identity-fd，不再带票据文件
  assert.equal(ctx.spawned[0].includes('--identity-fd'), true)
  assert.equal(ctx.spawned[0].includes('--ticket-file'), false)
  // 录入票据：进关键资产存储，没有票据文件
  assert.equal(host.writeTicket('TICKET-FOR-A').ok, true)
  assert.equal(fs.existsSync(ctx.files.ticket), false)
  assert.equal(host.status().ticket.present, true)
  await until(() => host.status().workerId === 'w-9', 15000, 'registration')
  // 新的身份是登记之后经身份通道另送回来的，机器负载高时会比登记事件晚到一步：等到它进了关键资产存储再断言
  await until(() => ctx.store.get('identity') !== null, 15000, 'new identity stored')
  const s = host.status()
  assert.equal(s.running, true)
  assert.equal(s.identityStore, 'keystore')
  assert.equal(s.ticket.present, false, 'a ticket is one-shot: dropped once registration succeeded')
  assert.equal(ctx.store.get('ticket'), null)
  assert.deepEqual(JSON.parse(ctx.store.get('identity')), NEW_IDENTITY)
  assert.equal(fs.existsSync(ctx.files.identity), false, 'no identity file on disk')
  assert.deepEqual(readJson(ctx.files.note), { origin: A, workerId: 'w-9', hostname: 'h9' })
  const { debugLines } = await import('./test-stubs/heavy.mjs')
  assert.equal(debugLines.some((l) => l.includes(NEW_IDENTITY.worker_token) || l.includes('TICKET-FOR-A')), false, 'token or ticket in the debug log')
  // 身份通道断开（主进程这一端的套接字关掉）：Runner 以 6 退出，记下「通道已断开」，按退避重新拉起；上岗之后清除
  host.channel.sock.destroy()
  await until(() => host.status().lastExit?.code === 6, 15000, 'exit 6')
  const b = host.status()
  assert.equal(b.channelBroken, true)
  assert.ok(b.restartAt, 'restart is scheduled')
  await until(() => host.status().running && !host.status().channelBroken, 20000, 'restart')
  assert.equal(host.status().workerId, 'w-9')
  assert.equal(host.status().ticket.present, false)
  // 有作业步骤没能装上系统调用过滤：界面看得到是哪次任务、哪一步；用户点启动后清除
  host.onEvent(JSON.stringify({ event: 'seal_unavailable', at: '2026-12-10T00:00:00.000Z', task_id: 'task-1234567890', step: 'run', reason: '装不上' }))
  assert.equal(host.status().sealUnavailable?.step, 'run')
  assert.equal(host.statusForPanel().sealUnavailable?.taskId, 'task-1234567890')
  host.start(true)
  assert.equal(host.status().sealUnavailable, undefined)
  // 控制面把一个正在运行的任务又发了一遍：Runner 不重复执行，只报一条事件——这一条留在「最近事件」里，
  // 不算进正在运行的任务（界面按提醒色显示，见 runnerUi 的测试）
  const runningBefore = host.status().runningTasks.length
  const DUP = { event: 'duplicate_task', at: '2026-12-12T03:30:00.000Z', task_id: 'task-1234567890', task_type: 'ci.actions', error: '任务已在运行，不重复执行' }
  host.onEvent(JSON.stringify(DUP))
  assert.deepEqual(host.status().events.at(-1), DUP)
  assert.deepEqual(host.statusForPanel().events.at(-1), DUP)
  assert.equal(host.status().runningTasks.length, runningBefore)
  // 连不上控制面：Runner 报 control_unreachable 之后状态里有这一项（面板据此把标题换成「连不上控制面」），
  // 给页面的状态里也有；Runner 报 control_reachable 之后清除
  const DOWN = { event: 'control_unreachable', at: '2026-12-11T06:21:30.000Z', error: 'claim：控制面不可达：POST /v1/claim：network is unreachable', attempts: 6 }
  host.onEvent(JSON.stringify(DOWN))
  assert.deepEqual(host.status().controlUnreachable, { since: DOWN.at, attempts: 6, error: DOWN.error })
  assert.deepEqual(host.statusForPanel().controlUnreachable, { since: DOWN.at, attempts: 6, error: DOWN.error })
  assert.ok(host.diagnostics().includes('控制面: 连不上——'), 'diagnostics mention it')
  host.onEvent(JSON.stringify({ event: 'control_reachable', at: '2026-12-11T06:36:58.000Z', attempts: 15, failed_for: '12m30s' }))
  assert.equal(host.status().controlUnreachable, undefined)
  // 报过之后 Runner 退出：这一项不保留（下一次运行重新算）
  host.onEvent(JSON.stringify(DOWN))
  assert.ok(host.status().controlUnreachable)
  // 清理未完成（内嵌的 Runner 0.0.3 起）：任务结束时目录没能删掉，Runner 报 cleanup_pending 之后状态里有这一项
  //（工作台据此显示「清理未完成，暂不接任务」），给页面的状态里也有，诊断里写明；Runner 报 cleanup_finished 之后清除
  const CLEAN = { event: 'cleanup_pending', at: '2026-12-17T12:00:00.000Z', task_id: 'task-1234567890', path: '/users/u/ohpcd-jobs/task-1234567890', clean_error: 'device or resource busy' }
  host.onEvent(JSON.stringify({ event: 'task_finished', at: CLEAN.at, task_id: CLEAN.task_id, outcome: 'reported', conclusion: 'success', cleaned: false, clean_error: CLEAN.clean_error }))
  host.onEvent(JSON.stringify(CLEAN))
  const cleanup = { path: CLEAN.path, cleanError: CLEAN.clean_error, taskId: CLEAN.task_id, at: CLEAN.at }
  assert.deepEqual(host.status().cleanupPending, cleanup)
  assert.deepEqual(host.statusForPanel().cleanupPending, cleanup)
  assert.ok(host.diagnostics().includes('清理未完成: 暂不接任务——任务 task-123 结束时留下的目录没能删掉 ' + CLEAN.path + '（device or resource busy）'), 'diagnostics mention it')
  host.onEvent(JSON.stringify({ event: 'cleanup_finished', at: '2026-12-17T12:00:45.000Z', duration_ms: 45000 }))
  assert.equal(host.status().cleanupPending, undefined)
  assert.equal(host.diagnostics().includes('清理未完成'), false)
  // 启动清扫留下的目录不带任务编号
  host.onEvent(JSON.stringify({ event: 'cleanup_pending', at: CLEAN.at, path: '/users/u/ohpcd-jobs/_helper', clean_error: 'permission denied' }))
  assert.deepEqual(host.status().cleanupPending, { path: '/users/u/ohpcd-jobs/_helper', cleanError: 'permission denied', at: CLEAN.at })
  assert.ok(host.diagnostics().includes('启动时清扫留下的目录没能删掉 /users/u/ohpcd-jobs/_helper（permission denied）'), 'diagnostics name the startup sweep')
  // 名单上的一个目录再清 3 轮仍删不掉：Runner 把它挪到一边（cleanup_set_aside）——挪走的目录记进状态（给页面的状态里也有），
  // 诊断里写明。这一个事件不让「清理未完成」结束：名单上可能还有别的目录（这里还有上面启动清扫留下的那个），等 Runner 报 cleanup_finished
  const ASIDE = { event: 'cleanup_set_aside', at: '2026-12-17T12:01:30.000Z', task_id: CLEAN.task_id, path: CLEAN.path, moved_to: '/users/u/ohpcd-jobs/leftover-task-1234567890', clean_error: CLEAN.clean_error }
  host.onEvent(JSON.stringify(ASIDE))
  const aside = { path: ASIDE.path, movedTo: ASIDE.moved_to, cleanError: ASIDE.clean_error, taskId: ASIDE.task_id, at: ASIDE.at }
  assert.deepEqual(host.status().cleanupSetAside, aside)
  assert.deepEqual(host.statusForPanel().cleanupSetAside, aside)
  assert.ok(host.diagnostics().includes('目录被挪到一边: 任务 task-123 结束时留下的目录再清 3 轮仍删不掉，已从 ' + ASIDE.path + ' 挪到 ' + ASIDE.moved_to + '（device or resource busy）'), 'diagnostics mention it')
  assert.deepEqual(host.status().cleanupPending, { path: '/users/u/ohpcd-jobs/_helper', cleanError: 'permission denied', at: CLEAN.at })
  // 挪走的正是提示里写的那个目录：状态仍在，提示里不再写那个目录与它的原因
  host.onEvent(JSON.stringify(CLEAN))
  host.onEvent(JSON.stringify(ASIDE))
  assert.deepEqual(host.status().cleanupPending, { path: '', cleanError: '', taskId: CLEAN.task_id, at: CLEAN.at })
  // 名单清空：Runner 报 cleanup_finished，「清理未完成」结束；挪走的目录仍记着
  host.onEvent(JSON.stringify({ event: 'cleanup_finished', at: ASIDE.at, duration_ms: 95000 }))
  assert.equal(host.status().cleanupPending, undefined)
  assert.deepEqual(host.status().cleanupSetAside, aside)
  // 报过之后 Runner 退出：这一项同样不保留（下一次启动时 Runner 清扫上一次留下的目录，删不掉会再报）
  await host.stop()
  assert.equal(host.status().controlUnreachable, undefined)
  assert.equal(host.status().cleanupPending, undefined)
  assert.equal(host.status().cleanupSetAside, undefined)
  assert.equal(host.diagnostics().includes('目录被挪到一边'), false)
})

test('换了任务来源：上一个来源留下的事件不再留着（界面上的「上一次作业」不再显示另一个来源的作业）；同一个来源里改设置时事件留着', async (t) => {
  const ctx = await mk(t, 'source-events', { config: { enabled: true, url: A } })
  const { host } = ctx
  ctx.armed()
  const FIN = { event: 'task_finished', at: '2026-12-17T12:00:00.000Z', task_id: 'task-ctl-0001', outcome: 'reported', conclusion: 'success' }
  host.onEvent(JSON.stringify(FIN))
  assert.deepEqual(host.status().events, [FIN])
  // 同一个来源里改设置：留着
  assert.equal(host.setConfig({ hostname: 'polaris-new' }).ok, true)
  assert.deepEqual(host.status().events, [FIN])
  // 换成 GitHub 来源：清掉
  assert.equal(host.setConfig({ source: 'github', enabled: true, github: { repo: GH.repo, name: GH.name } }).ok, true)
  assert.deepEqual(host.status().events, [])
  const GHFIN = { event: 'task_finished', at: FIN.at, task_id: 'gh-7', outcome: 'reported', conclusion: 'succeeded' }
  host.onEvent(JSON.stringify(GHFIN))
  assert.deepEqual(host.status().events, [GHFIN])
  // 换回控制面来源：同样清掉
  assert.equal(host.setConfig({ source: 'control', enabled: true, url: A }).ok, true)
  assert.deepEqual(host.status().events, [])
})

test('关键资产存储方式下票据被拒：票据留在关键资产存储里（界面据此显示「票据被拒」）；清除后不再留着', async (t) => {
  const ctx = await ksHost(t, 'ks-reject', { config: { enabled: true, url: A } })
  await until(() => ctx.host.status().lastExit?.code === 5, 15000, 'exit 5 without a ticket')
  const starts = ctx.spawned.length
  assert.equal(ctx.host.writeTicket('REJECT-ME').ok, true)
  await until(() => ctx.spawned.length > starts && !ctx.host.status().running, 15000, 'the runner giving up on the rejected ticket')
  const s = ctx.host.status()
  assert.equal(s.lastExit.code, 5)
  assert.equal(s.waitingTicket, true)
  assert.equal(s.ticket.present, true, 'a rejected ticket stays until the user clears it')
  assert.equal(s.workerId, undefined)
  assert.equal(ctx.store.get('identity'), null)
  assert.equal(ctx.host.clearTicket().ok, true)
  assert.equal(ctx.host.status().ticket.present, false)
  assert.equal(ctx.store.get('ticket'), null)
})

test('文件方式的启动参数不变：带票据文件，不带身份通道', async (t) => {
  // 关键资产存储用不了时停留在文件方式；包里的 Runner 换成假 Runner 只是为了看得见启动参数
  const ctx = await ksHost(t, 'file-mode-args', { config: { enabled: true, url: A } }, { addon: null })
  await until(() => ctx.spawned.length > 0, 10000, 'spawn')
  assert.equal(ctx.spawned[0].includes('--ticket-file'), true)
  assert.equal(ctx.spawned[0].includes('--identity-fd'), false)
  assert.equal(ctx.host.status().identityStore, 'file')
})

test('主进程在经手令牌之前设成不可转储（2026-12-10 持续集成会话的建议）：诊断输出里写明设没设成，设不成不影响保管方式', async (t) => {
  const hardened = { ...fakeAddon(), setNonDumpable: () => 0 }
  const yes = await ksHost(t, 'ks-non-dumpable', { config: { enabled: false, url: A } }, { addon: hardened })
  assert.equal(yes.host.status().identityStore, 'keystore', yes.host.status().identityStoreNote)
  assert.match(yes.host.diagnostics(), /主进程不可转储: 是/)
  // 系统拒绝：照常进入关键资产存储方式，诊断输出里写明
  const refused = { ...fakeAddon(), setNonDumpable: () => 1 }
  const still = await ksHost(t, 'ks-non-dumpable-refused', { config: { enabled: false, url: A } }, { addon: refused })
  assert.equal(still.host.status().identityStore, 'keystore', still.host.status().identityStoreNote)
  assert.match(still.host.diagnostics(), /主进程不可转储: 否（系统拒绝，错误码 1）/)
  // 模块里没有这个调用
  const plain = await ksHost(t, 'ks-non-dumpable-none', { config: { enabled: false, url: A } })
  assert.match(plain.host.diagnostics(), /主进程不可转储: 否（本机没有关键资产存储模块，或者模块里没有这个调用）/)
  // 关键资产存储自检没通过、退回文件方式时也照样设置：令牌与票据在主进程内存里停留的时间不分保管方式
  const fallback = await ksHost(t, 'ks-non-dumpable-fallback', { config: { enabled: false, url: A } }, { addon: { ...hardened, probe: () => 24000002 } })
  assert.equal(fallback.host.status().identityStore, 'file')
  assert.match(fallback.host.diagnostics(), /主进程不可转储: 是/)
})

test('诊断里写明内嵌程序的提交号与构建时间（2026-12-11 持续集成会话的建议）：取不到时不写这一行，也不影响启动', async (t) => {
  const ok = await ksHost(t, 'ks-build-info', { config: { enabled: false, url: A } })
  assert.match(ok.host.diagnostics(), /内嵌程序构建: 提交 f1b2ec39  构建时间 2026-12-11T03:00:38Z/)
  assert.equal(ok.host.status().identityStore, 'keystore', ok.host.status().identityStoreNote)
  // 版本信息取不到（比如系统不执行这个程序，或者程序里没有编进提交号）：自检与保管方式照常
  process.env.OHPCD_FAKE_RUNNER_VARIANT = 'no-version'
  t.after(() => { delete process.env.OHPCD_FAKE_RUNNER_VARIANT })
  const none = await ksHost(t, 'ks-build-info-none', { config: { enabled: false, url: A } })
  assert.equal(none.host.diagnostics().includes('内嵌程序构建'), false)
  assert.equal(none.host.status().selfCheck, true)
  assert.equal(none.host.status().identityStore, 'keystore', none.host.status().identityStoreNote)
})

/* ---------- GitHub 任务来源（Runner 直接接入一个 GitHub 仓库，不经控制面） ---------- */

/** GitHub 来源用的假 Runner：实现 self-check、version 与 github register / run / forget 三个子命令，报文与退出码照 ohpcd-runner 的做法。
    github run 按「情况」表演（情况写在状态目录旁边的 variant 文件里，没有时用环境变量 OHPCD_FAKE_RUNNER_VARIANT；测试中途可以改）：
      ok           ready → task_started → task_finished（结果已交给 GitHub，结论 succeeded），之后一直等着
      unreported   同上，结束事件的结果是 unreported（没有报上去）
      unreachable  ready → github_unreachable → task_started → task_finished → github_reachable，之后一直等着
      exit0        ready 之后自己以 0 退出（已停止）
      exit4        以 4 退出（本地环境不对）
      reregister   以 3 退出，标准错误里写明要先 github forget（GitHub 不再接受这份登记）
      exit3        以 3 退出（取消息连续出错到上限）
    情况是 register-fails 时登记不成：以 3 退出，标准错误里带着令牌（真的 Runner 有一部分报错不经过它自己的脱敏）。
    登记命令把看到的情况（令牌文件的内容与权限、收到的参数）记在旁边的 seen-register.json 里给测试核对 */
function fakeGithubRunnerMain() {
  const fs = require('node:fs')
  const path = require('node:path')
  const args = process.argv.slice(1)
  const emit = (o) => fs.writeSync(1, JSON.stringify(o) + '\n')
  const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : '' }
  const say = (text) => fs.writeSync(2, text + '\n')
  if (args[0] === 'self-check') {
    emit({ ok: true, version: '0.0.1', os: 'openharmony', arch: 'arm64', isolation_level: 'workspace', checks: { subprocess: 'ok', state_dir: 'ok' } })
    process.exit(0)
  }
  if (args[0] === 'version') {
    emit({ version: '0.0.1', commit: '18b37609', date: '2026-12-14T02:00:00Z', protocol: '1.3' })
    process.exit(0)
  }
  const stateDir = arg('--state-dir')
  const root = path.dirname(stateDir)
  const variant = () => {
    try { return fs.readFileSync(path.join(root, 'variant'), 'utf8').trim() } catch { return process.env.OHPCD_FAKE_RUNNER_VARIANT || '' }
  }
  const credential = path.join(stateDir, 'github.json')
  if (args[1] === 'register') {
    let token = ''
    try {
      token = fs.readFileSync(arg('--token-file'), 'utf8').trim()
    } catch {
      say('ohpcd-runner github register：读不了登记令牌文件')
      process.exit(4)
    }
    fs.writeFileSync(path.join(root, 'seen-register.json'), JSON.stringify({ token, mode: fs.statSync(arg('--token-file')).mode & 0o777, args }))
    if (variant() === 'register-fails') {
      say('ohpcd-runner github register：POST https://api.github.com/actions/registration-token: 404 ' + token + ' (pid 4242)')
      process.exit(3)
    }
    if (fs.existsSync(credential)) {
      say('ohpcd-runner github register：状态目录里已经有一份 GitHub 登记。要重新登记，先执行 ohpcd-runner github forget')
      process.exit(4)
    }
    fs.writeFileSync(credential, '{}', { mode: 0o600 })
    fs.unlinkSync(arg('--token-file'))
    emit({ registered: true, repo: arg('--repo'), runner_id: 7, name: arg('--name'), flow: 'repo', labels: arg('--labels').split(','), state_file: credential })
    process.exit(0)
  }
  if (args[1] === 'forget') {
    let removed = ''
    try { fs.unlinkSync(credential); removed = 'polaris-1897' } catch { /* 本来就没有登记 */ }
    emit(Object.assign({ registered: false }, removed ? { removed } : {}))
    process.exit(0)
  }
  if (args[1] === 'run') {
    if (!fs.existsSync(credential)) {
      say('ohpcd-runner github run：状态目录里没有 GitHub 登记\n  先执行 ohpcd-runner github register')
      process.exit(4)
    }
    const v = variant()
    fs.writeFileSync(path.join(root, 'seen-run.json'), JSON.stringify(args))
    if (v === 'exit4') {
      say('ohpcd-runner github run：进程设不成不可转储（/data/storage/el1/base/haps/entry/files）')
      process.exit(4)
    }
    if (v === 'reregister') {
      say('ohpcd-runner github run：runner not found\n  GitHub 上不再认这个 runner 的登记时：执行 ohpcd-runner github forget 清掉本机的登记，重新登记后再运行')
      process.exit(3)
    }
    if (v === 'exit3') {
      say('ohpcd-runner github run：取消息连续出错到上限')
      process.exit(3)
    }
    emit({ event: 'ready', at: new Date().toISOString(), worker_id: 'polaris-1897' })
    if (v === 'exit0') {
      emit({ event: 'stopped', at: new Date().toISOString() })
      process.exit(0)
    }
    const order = v === 'unreachable' ? ['github_unreachable', 'task_started', 'task_finished', 'github_reachable'] : ['task_started', 'task_finished']
    let i = 0
    setInterval(() => {
      if (i >= order.length) return
      const at = new Date().toISOString()
      const step = order[i++]
      if (step === 'github_unreachable') emit({ event: 'github_unreachable', at, error: '取任务：no such host', attempts: 1 })
      if (step === 'task_started') emit({ event: 'task_started', at, task_id: 'gh-12', task_type: 'ci.actions', job_name: 'build' })
      if (step === 'task_finished') {
        emit({
          event: 'task_finished', at, task_id: 'gh-12', task_type: 'ci.actions', job_name: 'build',
          outcome: v === 'unreported' ? 'unreported' : 'reported', conclusion: v === 'unreported' ? 'failed' : 'succeeded',
          ...(v === 'unreported' ? { error: 'report: connection reset' } : {}),
        })
      }
      if (step === 'github_reachable') emit({ event: 'github_reachable', at, attempts: 2, failed_for: '60s' })
    }, 150)
    process.on('SIGTERM', () => { emit({ event: 'stopped', at: new Date().toISOString() }); process.exit(0) })
    return /* 一直等到被停止，不能落到下面的 exit 2 */
  }
  process.exit(2)
}

/** GitHub 来源的宿主：包里的 Runner 是上面的假 Runner。registered = 数据目录里已经有一份 GitHub 登记；
    beforeInit 在宿主启动之前调用（GitHub 来源的目录已经建好） */
async function ghHost(t, label, config, { variant = '', registered = false, beforeInit } = {}) {
  let spawned = []
  let ghDir = ''
  const ctx = await mk(t, label, { config }, {
    beforeInit: (host, state) => {
      host.findBinary = () => path.join(state.userData, 'fake-ohpcd-runner')
      spawned = useFakeRunner(t, host.findBinary(), fakeGithubRunnerMain)
      ghDir = path.join(state.userData, 'ohpcd-runner', 'runner-github')
      fs.mkdirSync(path.join(ghDir, 'state'), { recursive: true })
      if (registered) fs.writeFileSync(path.join(ghDir, 'state', 'github.json'), '{}', { mode: 0o600 })
      if (variant) fs.writeFileSync(path.join(ghDir, 'variant'), variant)
      if (beforeInit) beforeInit(ghDir)
    },
    settled: () => spawned.settled(),
  })
  await ctx.host.probePromise
  return { ...ctx, spawned, ghDir }
}

const GH = { repo: 'https://github.com/acme/widgets', name: 'polaris-1897' }
const GH_TOKEN = 'GH-REGISTER-TOKEN-7Qx9Zk'
const ghConfig = (over = {}) => ({ enabled: true, source: 'github', github: GH, ...over })
/** 在真实的平台上执行 fn（本文件把平台当作鸿蒙）。登记令牌文件的权限核对在 Windows 上不做：它不保存权限位 */
async function onRealPlatform(fn) {
  if (REAL_PLATFORM === 'openharmony') return fn()
  Object.defineProperty(process, 'platform', { value: REAL_PLATFORM, configurable: true })
  try {
    return await fn()
  } finally {
    Object.defineProperty(process, 'platform', { value: 'openharmony', configurable: true })
  }
}
/** 「--参数 值」对子：值是参数后面那一个不以 -- 开头的项 */
const argPairs = (args) => {
  const out = {}
  for (let i = 2; i < args.length; i++) {
    if (args[i].startsWith('--') && args[i + 1] !== undefined && !args[i + 1].startsWith('--')) out[args[i]] = args[++i]
  }
  return out
}
const ghRuns = (ctx) => ctx.spawned.filter((a) => a[1] === 'run')

test('GitHub 来源、还没有登记：启用也不拉起 Runner；点启动时说明先登记；状态是未登记，用的目录已经建好', async (t) => {
  const ctx = await ghHost(t, 'gh-unregistered', ghConfig())
  await pause(400)
  assert.equal(ghRuns(ctx).length, 0)
  const r = ctx.host.start(true)
  assert.equal(r.ok, false)
  assert.match(r.err, /登记/)
  const s = ctx.host.status()
  assert.equal(s.github.registered, false)
  assert.equal(s.running, false)
  assert.equal(s.config.source, 'github')
  assert.equal(s.config.github.repo, GH.repo)
  assert.equal(s.config.github.name, GH.name)
  // 登记记录与日志留在 Runner 数据目录下的 runner-github 里；作业的工作目录在用户主目录下（两种任务来源共用同一个）
  for (const d of ['', 'state', 'logs']) assert.ok(fs.statSync(path.join(ctx.ghDir, d)).isDirectory(), d)
  assert.ok(fs.statSync(path.join(ctx.home, 'ohpcd-jobs')).isDirectory(), 'work directory in the home directory')
  assert.equal(fs.existsSync(path.join(ctx.ghDir, 'work')), false, 'the old work directory under runner-github is not created any more')
  if (REAL_PLATFORM !== 'win32') {
    for (const d of ['', 'state', 'logs']) assert.equal(fs.statSync(path.join(ctx.ghDir, d)).mode & 0o777, 0o700, d)
  }
  assert.equal(fs.existsSync(path.join(ctx.ghDir, 'register-token')), false)
})

test('向 GitHub 登记：登记令牌写进权限 0600 的临时文件，以文件路径交给 github register；登记之后临时文件删除；令牌不出现在参数、状态、诊断、主进程的调试日志与设置文件里', async (t) => {
  const ctx = await ghHost(t, 'gh-register', ghConfig({ enabled: false }))
  const { debugLines } = await import('./test-stubs/heavy.mjs')
  debugLines.length = 0
  // 不合要求的令牌：不拉起登记命令，原因里不回显令牌
  for (const bad of ['', '   ', undefined, 42, GH_TOKEN + '\nmore']) {
    const r = await ctx.host.githubRegister(bad)
    assert.equal(r.ok, false)
    assert.equal(r.err.includes(GH_TOKEN), false)
  }
  assert.equal(ctx.spawned.filter((a) => a[1] === 'register').length, 0)
  const tokenFile = path.join(ctx.ghDir, 'register-token')
  const credential = path.join(ctx.ghDir, 'state', 'github.json')
  assert.deepEqual(await onRealPlatform(() => ctx.host.githubRegister('  ' + GH_TOKEN + '\n')), { ok: true, name: GH.name })
  const args = ctx.spawned.find((a) => a[1] === 'register')
  assert.deepEqual(args.slice(0, 2), ['github', 'register'])
  assert.equal(args.includes(GH_TOKEN), false, 'token must not be a command-line argument')
  const p = argPairs(args)
  assert.equal(p['--token-file'], tokenFile)
  assert.equal(p['--state-dir'], path.join(ctx.ghDir, 'state'))
  assert.equal(p['--repo'], GH.repo)
  assert.equal(p['--name'], GH.name)
  assert.equal(p['--labels'], 'ohpcd')
  // Runner 那一头看到的：文件里是令牌本身，权限 0600（Windows 不保存权限位，在别的系统上核对）
  const seen = readJson(path.join(ctx.ghDir, 'seen-register.json'))
  assert.equal(seen.token, GH_TOKEN)
  if (REAL_PLATFORM !== 'win32') assert.equal(seen.mode, 0o600)
  assert.equal(fs.existsSync(tokenFile), false, 'token file removed after registering')
  assert.ok(fs.existsSync(credential))
  assert.equal(ctx.host.status().github.registered, true)
  // 已经登记：再登记被拒绝，不留下令牌文件
  const again = await ctx.host.githubRegister(GH_TOKEN)
  assert.equal(again.ok, false)
  assert.match(again.err, /已经登记/)
  assert.equal(ctx.spawned.filter((a) => a[1] === 'register').length, 1)
  assert.equal(fs.existsSync(tokenFile), false)
  // 令牌不外传：交给页面的状态与配置、诊断、调试日志、设置文件里都没有
  const ipcStatus = await ctx.state.handlers.get('runner:status')()
  const ipcConfig = await ctx.state.handlers.get('runner:config:get')()
  const texts = {
    status: JSON.stringify(ctx.host.status()),
    ipcStatus: JSON.stringify(ipcStatus),
    ipcConfig: JSON.stringify(ipcConfig),
    diag: ctx.host.diagnostics(),
    debugLog: debugLines.join('\n'),
    configFile: fs.readFileSync(ctx.files.config, 'utf8'),
  }
  for (const [name, text] of Object.entries(texts)) assert.equal(text.includes(GH_TOKEN), false, name)
  // 页面拿得到的是登记情况与三项设置，拿不到登记文件的内容与数据目录的路径
  assert.equal(ipcStatus.github.registered, true)
  assert.equal(ipcStatus.config.github.repo, GH.repo)
  assert.equal(ipcStatus.config.github.name, GH.name)
  assert.equal(JSON.stringify(ipcStatus).includes(ctx.state.userData), false)
  assert.match(texts.diag, /任务来源: GitHub 仓库/)
  assert.match(texts.diag, /GitHub 仓库: https:\/\/github\.com\/acme\/widgets  Runner 名字: polaris-1897  标签: ohpcd/)
  assert.match(texts.diag, /GitHub 登记: 已登记/)
  // 没有启用：登记之后不启动
  assert.equal(ghRuns(ctx).length, 0)
})

test('登记没有成功：临时文件同样删除，本机不算已登记；Runner 的报错里带着令牌时，交给页面的原因里已经去掉', async (t) => {
  const ctx = await ghHost(t, 'gh-register-fails', ghConfig({ enabled: false }), { variant: 'register-fails' })
  const { debugLines } = await import('./test-stubs/heavy.mjs')
  debugLines.length = 0
  const r = await onRealPlatform(() => ctx.host.githubRegister(GH_TOKEN))
  assert.equal(r.ok, false)
  // 原因里留着是哪一步没有成功（通用的脱敏规则把「registration-token: 404」当成「键: 值」一起遮掉了，状态码看不到，不影响判断）
  assert.ok(r.err.includes('registration-token'), r.err)
  assert.equal(r.err.includes(GH_TOKEN), false)
  assert.equal(readJson(path.join(ctx.ghDir, 'seen-register.json')).token, GH_TOKEN)
  assert.equal(fs.existsSync(path.join(ctx.ghDir, 'register-token')), false, 'token file removed after a failed registration')
  assert.equal(fs.existsSync(path.join(ctx.ghDir, 'state', 'github.json')), false)
  assert.equal(ctx.host.status().github.registered, false)
  assert.equal(debugLines.join('\n').includes(GH_TOKEN), false)
})

test('应用启动时：上一次登记命令被强行结束留下的登记令牌文件删掉；登记文件在就算已登记', async (t) => {
  const ctx = await ghHost(t, 'gh-leftover', ghConfig({ enabled: false }), {
    registered: true,
    beforeInit: (ghDir) => fs.writeFileSync(path.join(ghDir, 'register-token'), GH_TOKEN),
  })
  assert.equal(fs.existsSync(path.join(ctx.ghDir, 'register-token')), false)
  assert.equal(ctx.host.status().github.registered, true)
})

test('已登记的 GitHub 来源启动：拉起的是 github run，参数是状态目录、工作目录、运行记录、查找路径与事件输出（不带令牌，不带隔离级别）；事件变成状态', async (t) => {
  const ctx = await ghHost(t, 'gh-run', ghConfig({ path: '/tools/bin:/bin', logLevel: 'debug' }), { registered: true, variant: 'unreachable' })
  await until(() => ghRuns(ctx).length > 0, 20000, 'github run spawn')
  const args = ghRuns(ctx)[0]
  assert.deepEqual(args.slice(0, 2), ['github', 'run'])
  const p = argPairs(args)
  assert.deepEqual([p['--state-dir'], p['--work-root'], p['--log-file'], p['--base-path'], p['--log-level']], [
    path.join(ctx.ghDir, 'state'), path.join(ctx.home, 'ohpcd-jobs'), path.join(ctx.ghDir, 'logs', 'runner.log'), '/tools/bin:/bin', 'debug',
  ])
  assert.ok(args.includes('--events'))
  assert.equal(args.some((a) => a.includes('--token') || a.includes(GH_TOKEN)), false)
  assert.equal(args.some((a) => a.startsWith('--isolation')), false)
  // 连不上 GitHub：第几次、报错
  await until(() => ctx.host.status().github.unreachable, 15000, 'github_unreachable')
  const down = ctx.host.status().github
  assert.equal(down.ready, true)
  assert.equal(down.unreachable.attempts, 1)
  assert.equal(down.unreachable.error, '取任务：no such host')
  assert.match(down.unreachable.since, /^\d{4}-\d{2}-\d{2}T/)
  // 作业开始：作业名与任务编号
  await until(() => ctx.host.status().github.jobName === 'build', 15000, 'task_started')
  assert.deepEqual([...ctx.host.status().runningTasks], ['gh-12'])
  // 作业结束、GitHub 恢复：不再有作业名与「连不上」，记下上一个作业
  await until(() => ctx.host.status().github.lastJob, 15000, 'task_finished')
  // 恢复事件在作业结束之后才到：等到「连不上」清掉
  await until(() => !ctx.host.status().github.unreachable, 15000, 'github_reachable')
  let s = ctx.host.status().github
  assert.equal(s.jobName, undefined)
  assert.equal(s.unreachable, undefined)
  assert.deepEqual(s.lastJob, { taskId: 'gh-12', jobName: 'build', outcome: 'reported', conclusion: 'succeeded', error: '', at: s.lastJob.at })
  const fin = ctx.host.status().events.find((e) => e.event === 'task_finished')
  assert.equal(fin.job_name, 'build')
  assert.equal(fin.conclusion, 'succeeded')
  assert.equal(ctx.host.status().configError, undefined)
  // 运行期间页面上的状态：已登记、已连上
  assert.equal(ctx.host.status().github.registered, true)
  assert.equal(ctx.host.statusForPanel().github.ready, true)
})

test('作业的结果没有报上去（outcome 是 unreported）：状态里记下这一个作业与报错', async (t) => {
  const ctx = await ghHost(t, 'gh-unreported', ghConfig(), { registered: true, variant: 'unreported' })
  await until(() => ctx.host.status().github.lastJob, 20000, 'task_finished')
  const j = ctx.host.status().github.lastJob
  assert.equal(j.outcome, 'unreported')
  assert.equal(j.conclusion, 'failed')
  assert.equal(j.error, 'report: connection reset')
})

test('GitHub 来源的 Runner 自己退出：以 0 退出是「已停止」，不自动重启；用户再点启动才开始新的一次运行', async (t) => {
  const ctx = await ghHost(t, 'gh-exit0', ghConfig(), { registered: true, variant: 'exit0' })
  await until(() => ctx.host.status().stopped, 20000, 'stopped')
  await pause(700)
  const s = ctx.host.status()
  assert.equal(s.running, false)
  assert.equal(s.lastExit.code, 0)
  assert.equal(s.restartAt, undefined)
  assert.equal(s.restarts, 0)
  assert.equal(s.github.reRegister, undefined)
  assert.equal(ghRuns(ctx).length, 1)
  fs.writeFileSync(path.join(ctx.ghDir, 'variant'), 'ok')
  assert.equal(ctx.host.start(true).ok, true)
  await until(() => ghRuns(ctx).length === 2, 20000, 'second run')
  assert.equal(ctx.host.status().stopped, false)
})

test('以 4 退出（本地环境不对）：把原因给用户，不重启；原因里不带应用数据目录的路径', async (t) => {
  const ctx = await ghHost(t, 'gh-exit4', ghConfig(), { registered: true, variant: 'exit4' })
  await until(() => ctx.host.status().lastExit?.code === 4, 20000, 'exit 4')
  await pause(700)
  const s = ctx.host.status()
  assert.equal(s.running, false)
  assert.match(s.configError, /进程设不成不可转储/)
  assert.equal(s.configError.includes('/data/storage'), false)
  assert.equal(s.restartAt, undefined)
  assert.equal(ghRuns(ctx).length, 1)
})

test('GitHub 不再接受这份登记（以 3 退出，提示要先 github forget）：不重启，状态写明需要重新登记；用户再点启动才算新的一次尝试', async (t) => {
  const ctx = await ghHost(t, 'gh-reregister', ghConfig(), { registered: true, variant: 'reregister' })
  await until(() => ctx.host.status().github.reRegister, 20000, 're-register state')
  await pause(700)
  const s = ctx.host.status()
  assert.equal(s.running, false)
  assert.match(s.github.reRegister, /github forget/)
  assert.equal(s.restartAt, undefined)
  assert.equal(ghRuns(ctx).length, 1)
  // 登记文件还在本机：仍然算已登记（要移除之后才能重新登记）
  assert.equal(s.github.registered, true)
  assert.match(ctx.host.diagnostics(), /GitHub 登记: 已登记——GitHub 已不再接受这份登记/)
  fs.writeFileSync(path.join(ctx.ghDir, 'variant'), 'ok')
  assert.equal(ctx.host.start(true).ok, true)
  await until(() => ghRuns(ctx).length === 2, 20000, 'second run')
  assert.equal(ctx.host.status().github.reRegister, undefined)
})

test('其它以 3 退出（取消息连续出错到上限、本地出错）：按退避重新拉起', async (t) => {
  const ctx = await ghHost(t, 'gh-exit3', ghConfig(), { registered: true, variant: 'exit3' })
  await until(() => ctx.host.status().restartAt, 20000, 'back-off restart scheduled')
  const s = ctx.host.status()
  assert.equal(s.running, false)
  assert.equal(s.lastExit.code, 3)
  assert.equal(s.github.reRegister, undefined)
  assert.equal(s.configError, undefined)
  assert.equal(s.restarts, 1)
})

test('移除登记：正在运行的 Runner 先停下来，再运行 github forget；登记文件删除，返回被移除的 runner 名字；本来就没有登记时也成功', async (t) => {
  const ctx = await ghHost(t, 'gh-forget', ghConfig(), { registered: true })
  await until(() => ghRuns(ctx).length > 0, 20000, 'github run spawn')
  await until(() => ctx.host.status().github.ready, 15000, 'ready')
  assert.deepEqual(await ctx.host.githubForget(), { ok: true, removed: 'polaris-1897' })
  assert.deepEqual(ctx.spawned.find((a) => a[1] === 'forget'), ['github', 'forget', '--state-dir', path.join(ctx.ghDir, 'state'), '--json'])
  assert.equal(fs.existsSync(path.join(ctx.ghDir, 'state', 'github.json')), false)
  const s = ctx.host.status()
  assert.equal(s.github.registered, false)
  assert.equal(s.running, false)
  // 停下之后不再自动拉起；没有登记时再移除也成功，只是没有名字
  assert.deepEqual(await ctx.host.githubForget(), { ok: true, removed: undefined })
  await pause(300)
  assert.equal(ghRuns(ctx).length, 1)
})

test('设置里选 GitHub 来源：仓库地址存成规范写法，名字与标签逐项校验；启用前要有仓库地址和 Runner 名字；明文 http 的提示只属于控制面来源', async (t) => {
  const ctx = await ghHost(t, 'gh-config', { enabled: false })
  const { host } = ctx
  let r = host.setConfig({ source: 'github', enabled: true })
  assert.equal(r.ok, false)
  assert.match(r.err, /仓库地址和 Runner 名字/)
  r = host.setConfig({ source: 'github', enabled: true, github: { repo: 'https://GitHub.com/acme/widgets.git/', name: ' polaris-1897 ', labels: 'ohpcd, arm' } })
  assert.equal(r.ok, true, r.err)
  const saved = readJson(ctx.files.config)
  assert.equal(saved.source, 'github')
  assert.deepEqual(saved.github, { repo: 'https://github.com/acme/widgets', name: 'polaris-1897', labels: ['ohpcd', 'arm'] })
  const view = host.statusForPanel()
  assert.equal(view.config.source, 'github')
  assert.deepEqual(view.config.github, saved.github)
  // 启用了、还没有登记：不拉起
  await pause(400)
  assert.equal(ghRuns(ctx).length, 0)
  // 写法不对的不收，原因里不回显输入
  for (const bad of [
    { repo: 'http://github.com/a/b' }, { repo: 'https://' + 'user:pw-SECRET@github.com/a/b' }, { repo: 'https://github.com/a/b?token=SECRET' },
    { repo: 'https://gitlab.com/a/b' }, { repo: 'https://github.com/a' }, { name: '名字' }, { name: 'polaris.1' }, { labels: ['a b'] }, { labels: 'x:1' },
  ]) {
    r = host.setConfig({ github: { repo: GH.repo, name: GH.name, ...bad } })
    assert.equal(r.ok, false, JSON.stringify(bad))
    assert.equal(r.err.includes('SECRET'), false, r.err)
  }
  assert.equal(host.setConfig({ source: 'nope' }).ok, false)
  assert.equal(host.setConfig({ github: 'https://github.com/a/b' }).ok, false)
  assert.equal((await ctx.state.handlers.get('runner:config:set')(null, { source: 'github', github: [{ repo: GH.repo }] })).ok, false)
  assert.deepEqual(readJson(ctx.files.config).github, saved.github)
  // 明文 http 的提示只属于控制面来源：GitHub 来源不连控制面，同样的地址不提示
  r = host.setConfig({ url: 'http://10.0.0.1:8091' })
  assert.equal(r.ok, true)
  assert.equal(r.warn, undefined)
  r = host.setConfig({ source: 'control', enabled: false })
  assert.equal(r.ok, true)
  assert.match(r.warn, /明文 http/)
  // 切回控制面来源、启用着却没有控制面地址：不保存
  r = host.setConfig({ url: '', enabled: true })
  assert.equal(r.ok, false)
  assert.match(r.err, /控制面地址/)
  assert.equal(readJson(ctx.files.config).enabled, false)
})

test('已经登记时，设置里的仓库地址、Runner 名字与标签不能再改（要换先移除登记）；没有改动的保存照常', async (t) => {
  const ctx = await ghHost(t, 'gh-config-locked', ghConfig({ enabled: false }), { registered: true })
  assert.equal(ctx.host.setConfig({ github: { ...GH, labels: ['ohpcd'] } }).ok, true)
  for (const change of [{ repo: 'https://github.com/acme/other' }, { name: 'polaris-2' }, { labels: ['arm'] }]) {
    const r = ctx.host.setConfig({ github: { ...GH, ...change } })
    assert.equal(r.ok, false)
    assert.match(r.err, /先移除登记/)
  }
  const saved = readJson(ctx.files.config).github
  assert.equal(saved.repo, GH.repo)
  assert.equal(saved.name, GH.name)
})

/* ---------- 记住手动停止、卡死检测 ---------- */

test('记住手动停止：停止之后记进配置文件，文件监视不会因此重新拉起；重新打开应用仍保持停止，点「启动」才再运行', async (t) => {
  const ctx = await ghHost(t, 'remember-stop', ghConfig(), { registered: true })
  await until(() => ghRuns(ctx).length === 1, 20000, 'first run')
  await ctx.host.userStop()
  let s = ctx.host.status()
  assert.equal(s.stopped, true)
  assert.equal(s.stoppedRemembered, true)
  assert.equal(readJson(ctx.files.config).userStopped, true)
  assert.match(ctx.host.diagnostics(), /手动停止: 已记下/)
  // 文件监视（每 2 秒看一次）之后：这次写入不算改配置，Runner 不会自己重新拉起
  await pause(2600)
  assert.equal(ghRuns(ctx).length, 1)
  assert.equal(ctx.host.start().ok, false, 'an automatic start does not resume a manual stop')
  // 重新打开应用：带着同一份配置再起一个宿主
  const again = await ghHost(t, 'remember-stop-again', readJson(ctx.files.config), { registered: true })
  await pause(600)
  assert.equal(ghRuns(again).length, 0, 'the runner stays stopped after the app is reopened')
  s = again.host.status()
  assert.equal(s.stopped, true)
  assert.equal(s.stoppedRemembered, true)
  // 用户点启动：开始新的一次运行，配置里的记录去掉
  assert.equal(again.host.start(true).ok, true)
  await until(() => ghRuns(again).length === 1, 20000, 'run after the user clicks start')
  assert.equal(readJson(again.files.config).userStopped, undefined)
  assert.equal(again.host.status().stoppedRemembered, undefined)
})

test('手动停止之后改设置：仍保持停止；停用之后再启用，才算新的一次开始', async (t) => {
  const ctx = await ghHost(t, 'remember-stop-config', ghConfig(), { registered: true })
  await until(() => ghRuns(ctx).length === 1, 20000, 'first run')
  await ctx.host.userStop()
  assert.equal(ctx.host.setConfig({ logLevel: 'debug' }).ok, true)
  await pause(2600)
  assert.equal(ghRuns(ctx).length, 1, 'changing a setting does not resume a manual stop')
  assert.equal(ctx.host.status().stopped, true)
  assert.equal(ctx.host.status().stoppedRemembered, true)
  assert.equal(readJson(ctx.files.config).userStopped, true)
  assert.equal(readJson(ctx.files.config).logLevel, 'debug')
  // 停用：记录去掉；再启用：重新运行
  assert.equal(ctx.host.setConfig({ enabled: false }).ok, true)
  assert.equal(readJson(ctx.files.config).userStopped, undefined)
  assert.equal(ctx.host.setConfig({ enabled: true }).ok, true)
  await until(() => ghRuns(ctx).length === 2, 20000, 'runs again once the switch is turned back on')
  assert.equal(ctx.host.status().stopped, false)
})

test('GitHub 来源的 Runner 自己停下（以 0 退出）：不算用户手动停的，不记进配置；之后改了设置，仍按新的设置重新运行', async (t) => {
  const ctx = await ghHost(t, 'gh-exit0-not-remembered', ghConfig(), { registered: true, variant: 'exit0' })
  await until(() => ctx.host.status().stopped, 20000, 'stopped')
  assert.equal(ctx.host.status().stoppedRemembered, undefined)
  assert.equal(readJson(ctx.files.config).userStopped, undefined)
  // 自己停下之后改设置：按新的设置再运行一次（只有用户手动停下的才在改设置之后保持停止）
  assert.equal(ctx.host.setConfig({ logLevel: 'debug' }).ok, true)
  await until(() => ghRuns(ctx).length === 2, 20000, 'runs again after a setting changes')
  assert.equal(ctx.host.status().stopped, false)
})

/** 会报心跳的假 Runner（GitHub 来源、已经登记）：ready 之后每隔 every 毫秒报一条 heartbeat，心跳的节奏写在状态目录旁边的 hb.json 里：
    stopAfter = 报了这么多条之后不再报；gapAfter 与 gap = 报到这一条之后停一段再接着报 */
function fakeHeartbeatRunnerMain() {
  const fs = require('node:fs')
  const path = require('node:path')
  const args = process.argv.slice(1)
  const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : '' }
  const emit = (o) => fs.writeSync(1, JSON.stringify(o) + '\n')
  if (args[0] === 'self-check') {
    emit({ ok: true, version: '0.0.4', os: 'openharmony', arch: 'arm64', isolation_level: 'workspace', checks: { subprocess: 'ok', state_dir: 'ok' } })
    process.exit(0)
  }
  if (args[0] === 'version') {
    emit({ version: '0.0.4', commit: 'a1b2c3d4', date: '2026-12-19T03:00:38Z', protocol: '1.3' })
    process.exit(0)
  }
  let plan = { every: 100 }
  try { plan = JSON.parse(fs.readFileSync(path.join(path.dirname(arg('--state-dir')), 'hb.json'), 'utf8')) } catch { /* 每隔 100 毫秒 */ }
  emit({ event: 'ready', at: new Date().toISOString(), worker_id: 'polaris-1897' })
  let n = 0
  let paused = false
  setInterval(() => {
    if (paused) return
    n++
    if (plan.stopAfter !== undefined && n > plan.stopAfter) return
    emit({ event: 'heartbeat', at: new Date().toISOString(), interval_ms: plan.every })
    if (plan.gapAfter !== undefined && n === plan.gapAfter) { paused = true; setTimeout(() => { paused = false }, plan.gap) }
  }, plan.every)
  /* 变体 ignore-stop：不处理停止信号（停止它时只能强杀） */
  if (process.env.OHPCD_FAKE_RUNNER_VARIANT !== 'ignore-stop') process.on('SIGTERM', () => process.exit(0))
}

/** 卡死检测的宿主：包里的 Runner 是上面会报心跳的假 Runner（GitHub 来源、已经登记）。检测用的时间改小：
    400 毫秒没有心跳算无响应，再等 1000 毫秒才处理 */
async function hbHost(t, label, plan) {
  const mod = await import(`../../src/main/runner-host.ts?case=${label}`)
  const saved = { ...mod.runnerHangTimings }
  Object.assign(mod.runnerHangTimings, { silentMs: 400, graceMs: 1000, checkMs: 50, maxCount: 3, stableMs: 600000, stopMs: 800 })
  t.after(() => { Object.assign(mod.runnerHangTimings, saved) })
  let spawned = []
  const ctx = await mk(t, label, { config: ghConfig() }, {
    beforeInit: (host, state) => {
      const fakePath = path.join(state.userData, 'fake-ohpcd-runner')
      host.findBinary = () => fakePath
      spawned = useFakeRunner(t, fakePath, fakeHeartbeatRunnerMain)
      const ghDir = path.join(state.userData, 'ohpcd-runner', 'runner-github')
      fs.mkdirSync(path.join(ghDir, 'state'), { recursive: true })
      fs.writeFileSync(path.join(ghDir, 'state', 'github.json'), '{}', { mode: 0o600 })
      fs.writeFileSync(path.join(ghDir, 'hb.json'), JSON.stringify(plan))
    },
    settled: () => spawned.settled(),
  })
  await ctx.host.probePromise
  return { ...ctx, spawned }
}

const lostEvents = (ctx) => ctx.host.status().events.filter((e) => e.event === 'heartbeat_lost')

test('卡死检测：心跳断了之后先等一段宽限，还没有心跳才重新拉起；连续到第三次不再自动重启，用户点启动才开始新的一次', async (t) => {
  const ctx = await hbHost(t, 'hang-three', { every: 100, stopAfter: 3 })
  await until(() => ghRuns(ctx).length === 1 && ctx.host.status().unresponsive, 20000, 'unresponsive during the grace period')
  // 宽限里：状态写明多久没有心跳、这是连续第几次、接下来重启
  const waiting = ctx.host.status().unresponsive
  assert.equal(waiting.count, 1)
  assert.equal(waiting.restarting, false)
  assert.equal(waiting.final, false)
  assert.ok(waiting.seconds >= 0)
  assert.ok(Number.isFinite(Date.parse(waiting.since)))
  assert.match(ctx.host.diagnostics(), /无响应: Runner 自 .* 没有心跳（已经 \d+ 秒，连续第 1 次）$/m)
  await until(() => ghRuns(ctx).length === 2, 20000, 'first restart after the heartbeat stopped')
  // 重新拉起之后这一项消失
  assert.equal(ctx.host.status().unresponsive, undefined)
  assert.equal(ctx.host.status().hangStopped, undefined)
  // 被应用因无响应结束：没有退出码，记下结束它的信号（界面与「复制诊断」里写的与应用日志一致）
  assert.equal(ctx.host.status().lastExit?.code, null)
  assert.ok(ctx.host.status().lastExit?.signal, 'the signal that ended the unresponsive runner')
  // 状态里记着这一次结束是应用因无响应发起的（界面据此写「无响应，已被应用结束」）
  assert.equal(ctx.host.status().lastExit?.byApp, 'unresponsive')
  assert.match(ctx.host.diagnostics(), /最近退出: code=null signal=\w+ @ /)
  let lost = lostEvents(ctx)
  assert.deepEqual(lost.map((e) => [e.hang_count, e.restarted]), [[1, true]])
  assert.ok(lost[0].silent_ms >= 400, 'the event says how long the runner was silent')
  await until(() => ghRuns(ctx).length === 3, 20000, 'second restart')
  assert.deepEqual(lostEvents(ctx).map((e) => [e.hang_count, e.restarted]), [[1, true], [2, true]])
  await until(() => ctx.host.status().hangStopped, 20000, 'no restart on the third time')
  await until(() => ctx.host.status().running === false, 10000, 'the unresponsive runner is stopped')
  const s = ctx.host.status()
  assert.deepEqual(s.hangStopped, { count: 3, windowMs: 600000 })
  assert.equal(ghRuns(ctx).length, 3)
  assert.deepEqual(lostEvents(ctx).map((e) => [e.hang_count, e.restarted]), [[1, true], [2, true], [3, false]])
  // 不是用户手动停的：状态里的 stopped 不置位
  assert.equal(s.stopped, false)
  assert.equal(s.unresponsive, undefined)
  assert.match(ctx.host.diagnostics(), /多次无响应: 10 分钟内连续 3 次没有心跳，不再自动重启/)
  assert.equal(ctx.host.start().ok, false, 'no automatic start after giving up')
  await pause(500)
  assert.equal(ghRuns(ctx).length, 3)
  assert.equal(ctx.host.start(true).ok, true)
  await until(() => ghRuns(ctx).length === 4, 20000, 'a new run once the user clicks start')
  assert.equal(ctx.host.status().hangStopped, undefined)
})

test('卡死检测：宽限之内心跳回来了（电脑睡眠后醒来）不重启，无响应的状态随之解除', async (t) => {
  // 第 3 条心跳之后停 1200 毫秒：超过 400 毫秒的期限（其间界面上是「无响应」），不到 400 + 1000 毫秒的处理时刻
  const ctx = await hbHost(t, 'hang-resumed', { every: 100, gapAfter: 3, gap: 1200 })
  await until(() => ctx.host.status().unresponsive, 20000, 'unresponsive during the gap')
  assert.equal(ctx.host.status().unresponsive.count, 1)
  await until(() => ctx.host.status().unresponsive === undefined, 10000, 'heartbeat resumed')
  await pause(1500)
  assert.equal(ghRuns(ctx).length, 1)
  assert.deepEqual(lostEvents(ctx), [])
  assert.equal(ctx.host.status().unresponsive, undefined)
  assert.equal(ctx.host.status().running, true)
  assert.equal(ctx.host.status().hangStopped, undefined)
})

test('不发心跳的 Runner：不做无响应的判定', async (t) => {
  const ctx = await ghHost(t, 'no-heartbeat', ghConfig(), { registered: true })
  await until(() => ghRuns(ctx).length === 1, 20000, 'first run')
  await pause(1500)
  assert.equal(ctx.host.status().running, true)
  assert.equal(ctx.host.status().unresponsive, undefined)
  assert.deepEqual(lostEvents(ctx), [])
})
test('停止 Runner 时由应用结束了它（不理会停止信号的假 Runner 要等到宽限期过了被强杀）：状态里记下的原因是停止，不是无响应（界面写「停止超时」，不写「无响应」）', async (t) => {
  process.env.OHPCD_FAKE_RUNNER_VARIANT = 'ignore-stop'
  t.after(() => { delete process.env.OHPCD_FAKE_RUNNER_VARIANT })
  const ctx = await hbHost(t, 'stop-timeout', { every: 100 })
  await until(() => ghRuns(ctx).length === 1, 20000, 'runner started')
  await ctx.host.stop(400)
  const last = ctx.host.status().lastExit
  assert.equal(last?.code, null)
  assert.ok(last?.signal, 'the runner was ended by the app')
  assert.equal(last?.byApp, 'stopping')
  // 没有因无响应重启过：没有这一类事件，也不进入「多次无响应」
  assert.equal(lostEvents(ctx).length, 0)
  assert.equal(ctx.host.status().hangStopped, undefined)
  // 「复制诊断」里仍是原始记录
  assert.match(ctx.host.diagnostics(), /最近退出: code=null signal=\w+ @ /)
})
