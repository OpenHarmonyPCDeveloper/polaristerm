// Runner 宿主纯规则的测试：node --test tests/unit/runner-policy.test.mjs
// （Node 23.6 起可以直接加载 .ts；这些规则不依赖 Electron）
import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import {
  parseControlPlaneUrl, publicConfig, fileOnlyConfigKeys, isRunnerDataPath, isDevBuild, RUNNER_DIR_NAME, decideIdentityOrigin,
  jobWorkDir, JOB_WORK_DIR_NAME,
} from '../../src/main/runner-policy.ts'

test('身份归属：登记在别的控制面的身份要先清除，令牌不能跟着地址走', () => {
  const A = 'https://a.example', B = 'https://b.example', C = 'https://c.example'
  // 登记所在的地址 = 现在配置的地址
  assert.deepEqual(decideIdentityOrigin({ origin: A, workerId: 'w1' }, true, A), { action: 'keep' })
  // 身份登记在 A，现在配置的是 B：清除
  assert.deepEqual(decideIdentityOrigin({ origin: A, workerId: 'w1' }, true, B), { action: 'clear', note: { origin: B, clearedFrom: A } })
  // 同一台服务器只改了路径前缀之外的东西不影响；端口不同 = 另一个控制面
  assert.equal(decideIdentityOrigin({ origin: 'https://a.example', workerId: 'w1' }, true, 'https://a.example').action, 'keep')
  assert.equal(decideIdentityOrigin({ origin: 'https://a.example', workerId: 'w1' }, true, 'https://a.example:8443').action, 'clear')
  // 没有登记记录的身份（旧版本登记的，或者记录写失败、丢失、损坏）：不能确认登记在哪个控制面，一律清除，不按现在的地址认领
  assert.deepEqual(decideIdentityOrigin(null, true, A), { action: 'clear', note: { origin: A, unverifiable: true } })
  assert.deepEqual(decideIdentityOrigin(null, true, B), { action: 'clear', note: { origin: B, unverifiable: true } })
  // 没有身份也没有记录
  assert.deepEqual(decideIdentityOrigin(null, false, B), { action: 'keep' })
  // 因为改地址清除过、正在等待重新登记
  assert.deepEqual(decideIdentityOrigin({ origin: B, clearedFrom: A }, false, B), { action: 'keep' })
  // 清除过无法确认归属的身份：在同一个地址等待重新登记
  assert.deepEqual(decideIdentityOrigin({ origin: A, unverifiable: true }, false, A), { action: 'keep' })
  // 身份没了（过期后 Runner 自己删的）：记录里不再留工位编号；同一个地址，票据不动
  assert.deepEqual(decideIdentityOrigin({ origin: A, workerId: 'w1', hostname: 'h' }, false, A), { action: 'write', note: { origin: A } })
  // 等待重新登记时地址又变了：仍记着最早登记的那个地址；留着没用的票据是给原来那个控制面的，一并删除
  assert.deepEqual(decideIdentityOrigin({ origin: B, clearedFrom: A }, false, C), { action: 'write', note: { origin: C, clearedFrom: A }, dropTicket: true })
  assert.deepEqual(decideIdentityOrigin({ origin: A }, false, B), { action: 'write', note: { origin: B, clearedFrom: A }, dropTicket: true })
  // 改回原来登记的那个地址：不再带着「从 A 改为 A」
  assert.deepEqual(decideIdentityOrigin({ origin: B, clearedFrom: A }, false, A), { action: 'write', note: { origin: A }, dropTicket: true })
  // 没有配置地址：不做判断（调用方在更前面就已经拒绝拉起）
  assert.deepEqual(decideIdentityOrigin({ origin: A }, true, ''), { action: 'keep' })
})

test('控制面地址：规范写法与登记地址', () => {
  const a = parseControlPlaneUrl('http://192.0.2.20:8093/')
  assert.equal(a.ok, true)
  assert.equal(a.url, 'http://192.0.2.20:8093')
  assert.equal(a.origin, 'http://192.0.2.20:8093')
  // 带路径：路径保留（同一台服务器），登记地址只看协议 + 主机 + 端口
  const b = parseControlPlaneUrl('https://ci.example.org/runner-api')
  assert.equal(b.url, 'https://ci.example.org/runner-api')
  assert.equal(b.origin, 'https://ci.example.org')
  // 缺省端口、大小写、末尾斜杠不构成地址变更
  assert.equal(parseControlPlaneUrl('http://Host.EXAMPLE:80/').origin, 'http://host.example')
  assert.equal(parseControlPlaneUrl('HTTP://host.example').origin, 'http://host.example')
  // 同一主机换了端口 = 换了控制面
  assert.notEqual(parseControlPlaneUrl('http://h:8091').origin, parseControlPlaneUrl('http://h:8093').origin)
  // http 改 https = 换了控制面
  assert.notEqual(parseControlPlaneUrl('http://h').origin, parseControlPlaneUrl('https://h').origin)
  // IPv6
  assert.equal(parseControlPlaneUrl('http://[::1]:8093/x').origin, 'http://[::1]:8093')
  // 空地址 = 未配置，算合法
  assert.deepEqual(parseControlPlaneUrl('  '), { ok: true, url: '', origin: '' })
})

test('控制面地址：该拒的都要拒，而且报错不回显输入', () => {
  const bad = [
    'http://' + 'user:secret-pass@192.0.2.20:8093',      // 带用户名或口令（拆成两段写，提交前的扫描不把它当成凭据）
    'ftp://192.0.2.20',                          // 协议不对
    '192.0.2.20:8093',                           // 缺协议
    'http://',                                      // 缺主机
    'http://host/api?token=abc',                    // 查询参数
    'http://host/api#frag',                         // 井号后的内容
    'http://host /api',                             // 空格
    'http://host/a\tb',                             // 控制字符
    'x'.repeat(600),                                // 过长
  ]
  for (const u of bad) {
    const r = parseControlPlaneUrl(u)
    assert.equal(r.ok, false, `应当拒绝：${JSON.stringify(u)}`)
    assert.ok(!r.err.includes('secret-pass'), '报错不应带出输入里的口令')
    assert.ok(!r.err.includes('token=abc'), '报错不应带出输入里的参数')
    assert.ok(r.err.length < 40, `报错应是一句固定的说明，而不是回显输入：${r.err}`)
  }
})

test('配置：页面只拿到用得上的字段', () => {
  const full = {
    enabled: true, url: 'http://h:1', hostname: 'w', taskTypes: ['ci.job'], capabilities: ['shell'],
    maxConcurrent: 2, logLevel: 'debug', allowInsecureHttp: true,
    path: '/tmp/evil:/bin', taskHome: '/tmp/home', executors: { 'ci.job': '/tmp/evil' }, binary: '/tmp/evil'
  }
  const p = publicConfig(full)
  assert.deepEqual(Object.keys(p).sort(), ['allowInsecureHttp', 'capabilities', 'enabled', 'hostname', 'logLevel', 'maxConcurrent', 'taskTypes', 'url'])
  assert.equal(JSON.stringify(p).includes('/tmp/evil'), false)
  assert.equal(publicConfig(null), undefined)
  assert.deepEqual(publicConfig({ enabled: 'yes' }), { enabled: false, url: '' })
})

test('配置：只能改文件设置的字段，诊断里只提示字段名', () => {
  assert.deepEqual(fileOnlyConfigKeys({ binary: '/x', executors: {}, path: '', taskHome: undefined }), ['binary'])
  assert.deepEqual(fileOnlyConfigKeys({ executors: { a: 'b' }, path: '/p' }), ['executors', 'path'])
  assert.deepEqual(fileOnlyConfigKeys({}), [])
  assert.deepEqual(fileOnlyConfigKeys(null), [])
})

test('Runner 数据目录：目录里面的都算，外面的都不算，同名前缀不算', () => {
  const userData = path.resolve('/data/storage/el2/base')
  const sep = path.sep
  assert.equal(RUNNER_DIR_NAME, 'ohpcd-runner')
  assert.equal(isRunnerDataPath(`${userData}${sep}ohpcd-runner${sep}state${sep}worker.json`, userData), true)
  assert.equal(isRunnerDataPath(`${userData}${sep}ohpcd-runner${sep}ticket`, userData), true)
  assert.equal(isRunnerDataPath(`${userData}${sep}ohpcd-runner`, userData), true)
  assert.equal(isRunnerDataPath(`${userData}${sep}ohpcd-runner${sep}..${sep}ohpcd-runner${sep}ticket`, userData), true)
  assert.equal(isRunnerDataPath(`${userData}${sep}ohpcd-runner-backup${sep}x`, userData), false)
  assert.equal(isRunnerDataPath(`${userData}${sep}ohpcd-runner${sep}..${sep}sessions.json`, userData), false)
  assert.equal(isRunnerDataPath(`${path.resolve('/storage/Users/me')}${sep}.zshrc`, userData), false)
  assert.equal(isRunnerDataPath('', userData), false)
  assert.equal(isRunnerDataPath(undefined, userData), false)
})

test('开发版判定：没有注入构建期常量时按非开发版处理', () => {
  assert.equal(isDevBuild(), false)
})

test('作业工作目录的位置：鸿蒙电脑上、取得到用户主目录时在主目录下；别的平台、取不到主目录时仍是应用数据目录里原来的位置', () => {
  const userData = path.join('data', 'user')
  const home = path.join('home', 'me')
  // 鸿蒙电脑：主目录下的 ohpcd-jobs
  for (const platform of ['openharmony', 'ohos']) {
    assert.deepEqual(jobWorkDir(platform, home, userData), { dir: path.join(home, JOB_WORK_DIR_NAME), inHome: true })
    assert.equal(JOB_WORK_DIR_NAME, 'ohpcd-jobs')
  }
  // 取不到用户主目录：沿用原来的位置
  assert.deepEqual(jobWorkDir('openharmony', undefined, userData), { dir: path.join(userData, RUNNER_DIR_NAME, 'work'), inHome: false })
  assert.deepEqual(jobWorkDir('openharmony', '', userData), { dir: path.join(userData, RUNNER_DIR_NAME, 'work'), inHome: false })
  // 别的平台（开发机）：与原来相同，即使取得到主目录
  for (const platform of ['win32', 'darwin', 'linux']) {
    assert.deepEqual(jobWorkDir(platform, home, userData), { dir: path.join(userData, RUNNER_DIR_NAME, 'work'), inHome: false })
  }
  // 作业工作目录不在页面文件通道拦截的范围内（那里只有配置、登记记录、凭据、日志）；
  // 配置、登记记录、凭据、日志所在的应用数据目录仍被拦着
  assert.equal(isRunnerDataPath(path.join(home, JOB_WORK_DIR_NAME), userData), false)
  assert.equal(isRunnerDataPath(path.join(userData, RUNNER_DIR_NAME, 'state'), userData), true)
  assert.equal(isRunnerDataPath(path.join(userData, RUNNER_DIR_NAME, 'config.json'), userData), true)
})
