// Runner 的 GitHub 任务来源：宿主用到的纯规则与小工具的测试。node --test tests/unit/runner-github.test.mjs
// 登记令牌只在测试里是假值；要核对的是它不出现在参数、报错与状态里，以及临时文件的权限与删除。
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import * as os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { register } from 'node:module'

/* 源码里的相对导入省略了扩展名：先装上补扩展名的加载钩子，再（动态）导入 */
register(new URL('./test-stubs/hooks.mjs', import.meta.url))

const {
  parseGithubRepo, githubActionsUrl, parseGithubName, parseGithubLabels, effectiveGithubLabels, validateGithubToken,
  githubDirs, ensureGithubDirs, githubRegisterArgs, githubRunArgs, githubForgetArgs, writeGithubTokenFile, removeGithubTokenFile,
  githubExitAction, reduceGithubEvent, emptyGithubRunState, scrubGithubError, defaultGithubName, GITHUB_TOKEN_MAX,
} = await import('../../src/main/runner-github.ts')

const TOKEN = 'GH-REGISTER-TOKEN-7Qx9Zk'

test('仓库地址：指到 github.com 上的一个仓库，存成规范写法；末尾的斜杠与 .git 都认', () => {
  assert.deepEqual(parseGithubRepo('https://github.com/OpenHarmonyPCDeveloper/ohpcd-action-runner-test'), {
    ok: true, url: 'https://github.com/OpenHarmonyPCDeveloper/ohpcd-action-runner-test', owner: 'OpenHarmonyPCDeveloper', repo: 'ohpcd-action-runner-test',
  })
  assert.equal(parseGithubRepo('  https://GitHub.com/a/b/  ').url, 'https://github.com/a/b')
  assert.equal(parseGithubRepo('https://github.com/a/b.git').url, 'https://github.com/a/b')
  assert.equal(parseGithubRepo('https://github.acme.ghe.com/a/b').url, 'https://github.acme.ghe.com/a/b')
  // 没有填：算合法的空值，启用与登记之前必须填（由调用方判断）
  assert.deepEqual(parseGithubRepo(''), { ok: true, url: '', owner: '', repo: '' })
  assert.deepEqual(parseGithubRepo(undefined), { ok: true, url: '', owner: '', repo: '' })
})

test('仓库地址：不是仓库地址、带口令或查询参数、不是 github.com 的都不收，原因里不回显输入', () => {
  // 带账号口令的示例地址拆成两段写：提交前的扫描不把它当成凭据
  const bad = [
    'http://github.com/a/b', 'ftp://github.com/a/b', 'https://github.com/a', 'https://github.com/a/b/c', 'https://github.com/',
    'github.com/a/b', 'https://' + 'user:pw0rd-SECRET@github.com/a/b', 'https://github.com/a/b?token=SECRET-QUERY', 'https://github.com/a/b#SECRET',
    'https://gitlab.com/a/b', 'https://github.com/a b', 'https://github.com/a/<b>', 'x'.repeat(600),
  ]
  for (const input of bad) {
    const r = parseGithubRepo(input)
    assert.equal(r.ok, false, input)
    assert.ok(!r.err.includes('SECRET') && !r.err.includes('pw0rd'), r.err)
  }
})

test('Actions 页面的地址：仓库地址规范写法的后面加 /actions；地址没填或写法不对时为空串', () => {
  assert.equal(githubActionsUrl('https://github.com/a/b/'), 'https://github.com/a/b/actions')
  assert.equal(githubActionsUrl(''), '')
  assert.equal(githubActionsUrl('not a url'), '')
})

test('Runner 名字与标签：字母、数字、下划线、连字符', () => {
  assert.deepEqual(parseGithubName(' polaris-1897 '), { ok: true, name: 'polaris-1897' })
  assert.deepEqual(parseGithubName(''), { ok: true, name: '' })
  for (const bad of ['polaris.1897', 'polaris 1897', '名字', 'a'.repeat(65), '--x', '_x']) {
    assert.equal(parseGithubName(bad).ok, false, bad)
  }
  assert.deepEqual(parseGithubLabels(['ohpcd', ' ohpcd ', '', 'arm']), { ok: true, labels: ['ohpcd', 'arm'] })
  assert.deepEqual(parseGithubLabels('ohpcd, self-hosted，x_y-1  arm'), { ok: true, labels: ['ohpcd', 'self-hosted', 'x_y-1', 'arm'] })
  assert.deepEqual(parseGithubLabels(undefined), { ok: true, labels: [] })
  assert.equal(parseGithubLabels(['a b']).ok, false)
  assert.equal(parseGithubLabels('x:1').ok, false)
  assert.equal(parseGithubLabels(['-x']).ok, false)
  assert.equal(parseGithubLabels(Array.from({ length: 17 }, (_, i) => 'l' + i)).ok, false)
  // 没有填标签时用缺省标签
  assert.deepEqual(effectiveGithubLabels([]), ['ohpcd'])
  assert.deepEqual(effectiveGithubLabels(undefined), ['ohpcd'])
  assert.deepEqual(effectiveGithubLabels(['arm']), ['arm'])
})

test('登记令牌的校验：出错的原因里不回显令牌', () => {
  assert.deepEqual(validateGithubToken(`  ${TOKEN}\n`), { ok: true, token: TOKEN })
  for (const bad of ['', '   ', undefined, 42, `${TOKEN} 换了一行`, `${TOKEN}\nmore`, '令牌', 'a'.repeat(GITHUB_TOKEN_MAX + 1)]) {
    const r = validateGithubToken(bad)
    assert.equal(r.ok, false, String(bad))
    assert.ok(!r.err.includes(TOKEN), r.err)
  }
})

test('作业的工作目录可以另指位置（用户主目录下的作业工作目录）；登记结果、日志、登记令牌文件的位置不跟着动', () => {
  const root = path.join(os.tmpdir(), 'runner-data')
  const dflt = githubDirs(root)
  assert.equal(dflt.work, path.join(root, 'runner-github', 'work'))
  const work = path.join(os.tmpdir(), 'home', 'ohpcd-jobs')
  const d = githubDirs(root, work)
  assert.equal(d.work, work)
  for (const k of ['root', 'state', 'logs', 'logFile', 'tokenFile', 'credential']) assert.equal(d[k], dflt[k], k)
  // 运行参数里的工作目录就是另指的那一个
  const pairs = (args) => {
    const out = {}
    for (let i = 2; i < args.length; i++) {
      if (args[i].startsWith('--') && args[i + 1] !== undefined && !args[i + 1].startsWith('--')) out[args[i]] = args[++i]
    }
    return out
  }
  const p = pairs(githubRunArgs(d, { basePath: '/tools/bin:/bin' }))
  assert.equal(p['--work-root'], work)
  assert.equal(p['--state-dir'], path.join(root, 'runner-github', 'state'))
})

test('参数的拼装：登记令牌只以文件路径出现；运行参数带状态目录、工作目录、运行记录、查找路径与事件输出', () => {
  const d = githubDirs(path.join(os.tmpdir(), 'runner-data'))
  assert.equal(d.root, path.join(os.tmpdir(), 'runner-data', 'runner-github'))
  assert.equal(d.credential, path.join(d.state, 'github.json'))
  const cfg = { repo: 'https://github.com/a/b', name: 'polaris-1897', labels: ['ohpcd', 'arm'] }
  const reg = githubRegisterArgs(d, cfg)
  assert.equal(reg.slice(0, 2).join(' '), 'github register')
  /* 「--参数 值」对子：值是参数后面那一个不以 -- 开头的项 */
  const pairs = (args) => {
    const out = {}
    for (let i = 2; i < args.length; i++) {
      if (args[i].startsWith('--') && args[i + 1] !== undefined && !args[i + 1].startsWith('--')) out[args[i]] = args[++i]
    }
    return out
  }
  const r = pairs(reg)
  assert.equal(r['--repo'], cfg.repo)
  assert.equal(r['--name'], cfg.name)
  assert.equal(r['--labels'], 'ohpcd,arm')
  assert.equal(r['--token-file'], d.tokenFile)
  assert.equal(r['--state-dir'], d.state)
  assert.ok(reg.includes('--json'))
  assert.ok(!reg.some((a) => a.includes(TOKEN)))
  // 没有填标签时带缺省标签
  assert.equal(pairs(githubRegisterArgs(d, { ...cfg, labels: [] }))['--labels'], 'ohpcd')

  const run = githubRunArgs(d, { basePath: '/tools/bin:/bin' })
  assert.equal(run.slice(0, 2).join(' '), 'github run')
  const q = pairs(run)
  assert.deepEqual([q['--state-dir'], q['--work-root'], q['--log-file'], q['--base-path'], q['--log-level']], [d.state, d.work, d.logFile, '/tools/bin:/bin', 'info'])
  assert.ok(run.includes('--events'))
  assert.equal(q['--task-home'], undefined)
  const run2 = githubRunArgs(d, { basePath: '/bin', taskHome: '/home/x', logLevel: 'debug' })
  assert.equal(pairs(run2)['--task-home'], '/home/x')
  assert.equal(pairs(run2)['--log-level'], 'debug')
  // 隔离级别不传：用 Runner 的缺省值（工作目录，作业步骤要联网）
  assert.equal(run.some((a) => a.startsWith('--isolation')), false)

  assert.deepEqual(githubForgetArgs(d), ['github', 'forget', '--state-dir', d.state, '--json'])
})

test('登记令牌的临时文件：权限 0600、只有一行令牌；上一次留下的文件会被换掉；删除之后确实不在了', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ohpcd-gh-token-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const d = githubDirs(root)
  ensureGithubDirs(d)
  for (const dir of [d.root, d.state, d.work, d.logs]) assert.ok(fs.statSync(dir).isDirectory(), dir)
  writeGithubTokenFile(d, TOKEN)
  assert.equal(fs.readFileSync(d.tokenFile, 'utf8'), TOKEN + '\n')
  if (process.platform !== 'win32') assert.equal(fs.statSync(d.tokenFile).mode & 0o777, 0o600)
  // 上一次登记命令被强行结束留下的文件：先放一个，再写新的；直接换掉，不会因为文件已存在而登记不了
  writeGithubTokenFile(d, 'OLD-TOKEN-LEFT-OVER')
  writeGithubTokenFile(d, TOKEN)
  assert.equal(fs.readFileSync(d.tokenFile, 'utf8'), TOKEN + '\n')
  assert.equal(removeGithubTokenFile(d), true)
  assert.equal(fs.existsSync(d.tokenFile), false)
  // 本来就没有文件时也返回「已经不在了」
  assert.equal(removeGithubTokenFile(d), true)
})

test('github run 的退出码：0 已停止；2 用法错误；4 输入或本地环境不对；3 要看标准错误里有没有重新登记的提示；其它重新拉起', () => {
  const hint = 'ohpcd-runner github run：runner not found\n  GitHub 上不再认这个 runner 的登记时：执行 ohpcd-runner github forget 清掉本机的登记，重新登记后再运行\n'
  assert.equal(githubExitAction(0, ''), 'stopped')
  assert.equal(githubExitAction(2, 'flag provided but not defined'), 'usage')
  assert.equal(githubExitAction(4, 'ohpcd-runner github run：状态目录里没有 GitHub 登记'), 'config')
  assert.equal(githubExitAction(3, hint), 're-register')
  assert.equal(githubExitAction(3, 'ohpcd-runner github run：取消息连续出错到上限'), 'restart')
  assert.equal(githubExitAction(1, ''), 'restart')
  assert.equal(githubExitAction(null, ''), 'restart')
})

test('事件到运行状态的映射：七种事件', () => {
  let st = emptyGithubRunState()
  assert.deepEqual(st, { ready: false, jobName: '' })
  // ready：连上 GitHub，开始等作业（只记一次）
  st = reduceGithubEvent(st, { event: 'ready', at: '2026-12-14T01:00:00Z', worker_id: 'polaris-1897' })
  assert.equal(st.ready, true)
  assert.equal(reduceGithubEvent(st, { event: 'ready', at: '2026-12-14T01:00:01Z' }), st)
  // task_started：记下作业名
  st = reduceGithubEvent(st, { event: 'task_started', at: '2026-12-14T01:00:02Z', task_id: 'gh-12', task_type: 'ci.actions', job_name: 'build' })
  assert.equal(st.jobName, 'build')
  // task_finished：作业名清空，记下结论与结果有没有报上去
  st = reduceGithubEvent(st, { event: 'task_finished', at: '2026-12-14T01:01:00Z', task_id: 'gh-12', task_type: 'ci.actions', job_name: 'build', outcome: 'reported', conclusion: 'succeeded' })
  assert.equal(st.jobName, '')
  assert.deepEqual(st.lastJob, { taskId: 'gh-12', jobName: 'build', outcome: 'reported', conclusion: 'succeeded', error: '', at: '2026-12-14T01:01:00Z' })
  // github_unreachable：每出一次错记一次（次数与报错更新）
  st = reduceGithubEvent(st, { event: 'github_unreachable', at: '2026-12-14T01:02:00Z', error: '建会话没有成功：no such host', attempts: 1 })
  assert.deepEqual(st.unreachable, { since: '2026-12-14T01:02:00Z', attempts: 1, error: '建会话没有成功：no such host' })
  st = reduceGithubEvent(st, { event: 'github_unreachable', at: '2026-12-14T01:03:00Z', error: 'x'.repeat(500), attempts: 2 })
  assert.equal(st.unreachable.attempts, 2)
  assert.equal(st.unreachable.error.length, 300)
  // github_reachable：恢复之后不再有「连不上」；再收到一次也不变
  const back = reduceGithubEvent(st, { event: 'github_reachable', at: '2026-12-14T01:04:00Z', attempts: 2, failed_for: '60s' })
  assert.equal(back.unreachable, undefined)
  assert.equal(reduceGithubEvent(back, { event: 'github_reachable', at: '2026-12-14T01:04:01Z' }), back)
  // 上一个作业的记录还在（恢复不影响它）
  assert.equal(back.lastJob.taskId, 'gh-12')
  // stopped、seal_unavailable 与别的来源才有的控制面事件：不改变这里的状态
  assert.equal(reduceGithubEvent(back, { event: 'stopped', at: '2026-12-14T01:05:00Z' }), back)
  assert.equal(reduceGithubEvent(back, { event: 'seal_unavailable', at: '2026-12-14T01:05:00Z', task_id: 'gh-13', step: 'run', reason: 'r' }), back)
  assert.equal(reduceGithubEvent(back, { event: 'control_unreachable', at: '2026-12-14T01:05:00Z' }), back)
  // 结果没有报上去的作业
  const unreported = reduceGithubEvent(back, { event: 'task_finished', at: '2026-12-14T01:06:00Z', task_id: 'gh-14', job_name: 'test', outcome: 'unreported', conclusion: 'failed', error: 'report: connection reset' })
  assert.equal(unreported.lastJob.outcome, 'unreported')
  assert.equal(unreported.lastJob.error, 'report: connection reset')
})

test('Runner 的报错给界面之前：去掉令牌、把应用数据目录的路径换成一句话、按诊断导出的规则脱敏，只留末尾几行', () => {
  const text = [
    'time="2026-12-14T01:00:00Z" level=INFO msg="开始"',
    `ohpcd-runner github register：POST https://api.github.com/actions/registration-token: 404 ${TOKEN} (pid 123)`,
    'ohpcd-runner github register：状态目录里已经有一份 GitHub 登记（/data/storage/el1/base/ohpcd/runner-github/state/github.json）。要重新登记，先执行 ohpcd-runner github forget',
    'ohpcd-runner github register：登记没有成功',
  ].join('\n')
  const out = scrubGithubError(text, TOKEN)
  assert.ok(!out.includes(TOKEN), out)
  assert.ok(!out.includes('/data/storage/el1'), out)
  assert.ok(out.includes('（应用数据目录）'), out)
  assert.ok(out.includes('登记没有成功'), out)
  // 只留末尾三行，接成一段
  assert.ok(!out.includes('level=INFO'), out)
  assert.equal(out.split(' | ').length, 3, out)
  // 没有令牌可去掉时照常处理；空输入得到空串；很长的文字截到 600 个字符以内
  assert.equal(scrubGithubError(''), '')
  assert.equal(scrubGithubError(undefined), '')
  assert.equal(scrubGithubError('x'.repeat(5000)).length, 600)
  assert.equal(scrubGithubError('token=' + TOKEN).includes(TOKEN), false)
})

test('Runner 名字的缺省值：polaris- 加四个十六进制字符，同一台设备每次算出的值相同', () => {
  const a = defaultGithubName('device-a')
  assert.match(a, /^polaris-[0-9a-f]{4}$/)
  assert.equal(defaultGithubName('device-a'), a)
  assert.notEqual(defaultGithubName('device-b'), a)
})
