// 提问类对话框（共用的外框 Dialog.tsx，以及照它改写的各个对话框）的测试：node --test tests/unit/dialog.test.mjs
// 仓库里没有浏览器类的测试工具。这里把组件渲染成静态标记，核对结构、宽度、文字和焦点落点；
// 显示效果与点击行为在真机上核对。不依赖界面的函数直接测试：连接失败的归类（connectError.ts）、
// Agent 应答选项的归类（acpPermission.ts）、删除档案的确认文字（profileDelete.ts）。其余按源码核对写法（与 shell-source.test.mjs 相同）。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { register } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

register(new URL('./test-stubs/jsx.mjs', import.meta.url))

const { AskDialog } = await import('../../src/renderer/src/Ask.tsx')
const { SshDialog, JumpDialog } = await import('../../src/renderer/src/SshConnect.tsx')
const { AcpPermissionDialog } = await import('../../src/renderer/src/AcpPermissionDialog.tsx')
const { summarizeConnectError } = await import('../../src/renderer/src/connectError.ts')
const perm = await import('../../src/renderer/src/acpPermission.ts')
const del = await import('../../src/renderer/src/profileDelete.ts')

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const render = (component, props) => renderToStaticMarkup(createElement(component, props))
const ask = (extra) => ({ kind: 'notice', title: '', value: '', danger: false, okText: '知道了', resolve: () => {}, ...extra })
const noop = () => {}
const TARGET = { username: 'user', host: 'example.com', port: 22 }
/* 提交按钮（type="submit"）：规范第七节第 12 条，每个对话框里只有主按钮是提交按钮 */
const submitButtons = (html) => html.match(/<button[^>]*type="submit"[^>]*>.*?<\/button>/g) || []
const autofocus = (html) => html.match(/<button[^>]*data-autofocus="true"[^>]*>.*?<\/button>/g) || []

/* ===== 共用的外框 ===== */

test('Dialog frame: a native <dialog> whose accessible name is its title, with a named close button', () => {
  const html = render(SshDialog, { target: TARGET, onConnect: noop, onCancel: noop, connecting: false })
  const title = /<h2 class="dlg-title" id="([^"]+)">输入 SSH 密码<\/h2>/.exec(html)
  assert.ok(title, 'the title is a heading')
  assert.ok(html.includes(`<dialog class="dlg" aria-labelledby="${title[1]}"`), 'the dialog takes its name from the title')
  assert.match(html, /<button type="button" class="dlg-close" aria-label="关闭">/, 'the close button has an accessible name')
})

test('Dialog frame: the hint keeps its place, so the buttons do not move when it appears', () => {
  const html = render(SshDialog, { target: TARGET, onConnect: noop, onCancel: noop, connecting: false })
  const hint = /<p id="([^"]+)" class="dlg-hint">/.exec(html)
  assert.ok(hint, 'the hint is in the dialog from the start')
  assert.ok(html.includes(` aria-describedby="${hint[1]}"`), 'the dialog refers to the hint, so it is read once it is visible')
  const css = read('src/renderer/src/app.css')
  assert.match(css, /\.dlg-hint \{ visibility: hidden;/)
  assert.match(css, /\.dlg-hint\.is-on \{ visibility: visible; \}/)
  assert.equal(/\.dlg-hint[^{]*\{[^}]*display: none/.test(css), false, 'a hidden hint is not removed from the layout')
})

test('Dialog frame: Esc, the close button and backdrop clicks go through the handlers in Dialog.tsx', () => {
  const src = read('src/renderer/src/Dialog.tsx')
  assert.match(src, /onCancel=\{\(e\) => \{ e\.preventDefault\(\); onClose\(\) \}\}/, 'Esc closes the dialog the same way as its cancel button')
  assert.match(src, /if \(dismiss === 'none'\) return/, 'a backdrop click sends nothing when dismiss is none')
  assert.match(src, /if \(dismiss === 'keep' && unsaved\) setHintOn\(true\)/, 'a backdrop click keeps unsaved input and explains why')
  assert.match(src, /getBoundingClientRect\(\)/, 'a backdrop click is detected from the dialog bounds (Chromium 132 has no closedby)')
  assert.match(src, /e\.nativeEvent\.isComposing/, 'Enter does not submit while an input method is composing')
  assert.match(src, /el\.querySelector<HTMLElement>\('\[data-autofocus\]'\)/, 'focus goes to the element marked data-autofocus after the dialog opens')
})

test('Dialog frame: the key that opened the dialog does not press anything in it until it is released', () => {
  /* 在快速连接框里按回车打开纯提示，同一次按键余下的字符事件落在「知道了」上，曾经把它当场按掉 */
  const src = read('src/renderer/src/Dialog.tsx')
  assert.match(src, /keyGuard\(\)\.opened\(\)/, 'the dialog notes whether Enter or Space is still held once it is open')
  assert.match(src, /document\.addEventListener\('keydown', \(e\) => guard\.keyDown\(e\.key\), true\)/, 'keydown is tracked for the whole page')
  assert.match(src, /document\.addEventListener\('keyup', \(e\) => guard\.keyUp\(e\.key\), true\)/, 'so is keyup')
  assert.match(src, /window\.addEventListener\('blur', \(\) => guard\.release\(\)\)/, 'losing the window ends the wait')
  assert.match(src, /onClickCapture=\{\(e\) => \{ if \(e\.detail === 0 && keyGuard\(\)\.blocks\(\)\) \{ e\.preventDefault\(\); e\.stopPropagation\(\) \} \}\}/,
    'a keyboard-triggered click (detail 0) is dropped meanwhile; a mouse click is not')
  assert.match(src, /onSubmit=\{\(e\) => \{ e\.preventDefault\(\); if \(keyGuard\(\)\.blocks\(\)\) return; onSubmit\?\.\(\) \}\}/, 'so is a submit')
})

test('Quick connect: the Enter that opens a notice does not go on to press its button, and Enter that picks an input-method candidate does not connect', () => {
  const src = read('src/renderer/src/App.tsx')
  assert.match(src, /if \(e\.key !== 'Enter'\) return\s+e\.preventDefault\(\)/, 'the key press that opens the dialog produces no keypress of its own')
  assert.match(src, /if \(e\.nativeEvent\.isComposing\) return\s+const input = e\.target as HTMLInputElement\s+onQuickConnect\(input\.value\)\s+input\.value = ''/,
    'Enter while an input method is composing only confirms the candidate')
})

/* ===== 纯提示 ===== */

test('Notice: title, one line and one button; no input; the narrow width', () => {
  const html = render(AskDialog, { ask: ask({ title: '笔记目录为空', body: '请先在「笔记」面板创建要发送的文件。' }), onDone: noop })
  assert.ok(html.includes('<dialog class="dlg dlg--narrow"'), '360 px')
  assert.equal(html.includes('<input'), false, 'a notice has no input')
  assert.match(html, /<p class="dlg-text dlg-text--secondary">请先在「笔记」面板创建要发送的文件。<\/p>/)
  assert.deepEqual(submitButtons(html), ['<button class="dlg-btn primary" type="submit" data-autofocus="true">知道了</button>'], 'one button, focus lands on it')
})

test('Notice with a retry: 「关闭」 next to 「重试」, focus on 「重试」', () => {
  const html = render(AskDialog, { ask: ask({ title: '串口连接失败', body: '无法连接串口桥 example.com:7001。', detail: 'connect ECONNREFUSED', retryText: '重试' }), onDone: noop })
  assert.deepEqual(submitButtons(html), ['<button class="dlg-btn primary" type="submit" data-autofocus="true">重试</button>'])
  assert.match(html, /<button class="dlg-btn" type="button">关闭<\/button>/, '「关闭」 is a plain button')
  assert.match(html, /无法连接串口桥 example\.com:7001。/)
})

test('Notice: the raw error sits collapsed under 「详情」', () => {
  const html = render(AskDialog, { ask: ask({ title: '无法打开文件', body: '读取 notes.md 失败。', detail: 'sftp: open failed: Permission denied' }), onDone: noop })
  assert.match(html, /<details class="dlg-more"><summary>详情<\/summary><pre>sftp: open failed: Permission denied<\/pre><\/details>/)
  assert.equal(/<details[^>]*\sopen/.test(html), false, 'the raw error starts collapsed')
})

/* ===== 确认 ===== */

test('Destructive confirmation: title names the action and the object, the body states the consequence, focus starts on 「取消」', () => {
  const html = render(AskDialog, { ask: ask({ kind: 'confirm', title: '删除档案「生产服务器」？', body: '档案里保存的密码和密钥口令（2 项）会一起删除，删除后无法恢复。', danger: true, okText: '删除' }), onDone: noop })
  assert.ok(html.includes('<dialog class="dlg dlg--narrow"'), '360 px')
  assert.match(html, /<h2 class="dlg-title" id="[^"]+">删除档案「生产服务器」？<\/h2>/)
  assert.match(html, /<p class="dlg-text dlg-text--secondary">档案里保存的密码和密钥口令（2 项）会一起删除，删除后无法恢复。<\/p>/)
  assert.deepEqual(autofocus(html), ['<button class="dlg-btn" type="button" data-autofocus="true">取消</button>'], 'focus starts on the safe action')
  assert.deepEqual(submitButtons(html), ['<button class="dlg-btn primary danger" type="submit">删除</button>'], 'one submit button, styled as destructive')
})

test('Confirmation that is not destructive: focus starts on the primary button, which is not styled as destructive', () => {
  const html = render(AskDialog, { ask: ask({ kind: 'confirm', title: '关闭 SSH 会话 example.com？', danger: true, okText: '关闭' }), onDone: noop })
  assert.deepEqual(autofocus(html).map((b) => b.replace(/<svg[^>]*><\/svg>/g, '')), ['<button class="dlg-btn" type="button" data-autofocus="true">取消</button>'], 'a confirmation styled as destructive keeps focus on 「取消」 whatever its button reads')
  const html2 = render(AskDialog, { ask: ask({ kind: 'confirm', title: '继续？', danger: false, okText: '继续' }), onDone: noop })
  assert.deepEqual(submitButtons(html2), ['<button class="dlg-btn primary" type="submit" data-autofocus="true">继续</button>'])
})

/* ===== 带输入框 ===== */

test('Input dialog: the default width, a label tied to the input, focus and selection on the input, no error shown up front', () => {
  const html = render(AskDialog, { ask: ask({ kind: 'input', title: '重命名会话', label: '名称', value: '旧名称', okText: '确定' }), onDone: noop })
  assert.ok(html.includes('<dialog class="dlg" '), '400 px')
  const label = /<label class="dlg-label" for="([^"]+)">名称<\/label>/.exec(html)
  const input = /<input[^>]*>/.exec(html)
  assert.ok(label && input, 'a label and an input')
  assert.ok(input[0].includes(`id="${label[1]}"`), 'the label points at the input')
  assert.match(input[0], /data-autofocus="true"/, 'focus lands on the input')
  assert.match(input[0], /aria-invalid="false"/, 'the input is not marked invalid before the user interacts')
  assert.equal(html.includes('role="alert"'), false, 'no error is shown before the user interacts')
  assert.deepEqual(submitButtons(html), ['<button class="dlg-btn primary" type="submit">确定</button>'])
})

test('Input dialog: an empty name cannot be submitted', () => {
  const src = read('src/renderer/src/Ask.tsx')
  assert.match(src, /if \(val\.trim\(\) === ''\) \{ setInvalid\(true\); inputRef\.current\?\.focus\(\); return \}/, 'submit stops on an empty value')
  assert.match(src, /onBlur=\{\(\) => \{ if \(val\.trim\(\) === '' && val !== ask\.value\) setInvalid\(true\) \}\}/, 'the error appears when the user leaves an emptied input, not while typing')
})

/* ===== SSH 密码框 ===== */

test('SSH password dialog: the profile and the target are shown, the password is masked and can be revealed', () => {
  const html = render(SshDialog, { target: TARGET, name: '生产服务器', onConnect: noop, onCancel: noop, connecting: false })
  assert.match(html, /<p class="dlg-text">生产服务器<\/p><p class="dlg-target">user@example\.com:22<\/p>/)
  const password = /<input[^>]*aria-label="密码"[^>]*>/.exec(html)
  assert.ok(password, 'the password input has an accessible name')
  assert.match(password[0], /type="password"/, 'the password is masked')
  assert.match(password[0], /data-autofocus="true"/, 'focus lands on the password')
  assert.match(html, /<button type="button" class="dlg-eye" aria-label="显示密码" aria-pressed="false">/, 'a button reveals the password')
  const connect = submitButtons(html)
  assert.equal(connect.length, 1, 'one submit button')
  assert.match(connect[0], /disabled=""[^>]*>连接<\/button>/, '「连接」 is disabled while the password is empty')
})

test('SSH password dialog: a failed connection shows one sentence and keeps the raw error under 「详情」', () => {
  const raw = 'All configured authentication methods failed'
  const html = render(SshDialog, { target: TARGET, onConnect: noop, onCancel: noop, connecting: false, error: raw })
  assert.match(html, /<div class="dlg-status dlg-status--danger" role="alert">/)
  assert.match(html, /登录失败，请检查用户名和密码/)
  assert.match(html, /<details class="dlg-more"><summary>详情<\/summary><pre>All configured authentication methods failed<\/pre><\/details>/)
  assert.match(/<input[^>]*aria-label="密码"[^>]*>/.exec(html)[0], /aria-invalid="true"/, 'the password field is marked invalid')
})

test('SSH password dialog: while the host key is being confirmed the dialog says so and waits', () => {
  const html = render(SshDialog, { target: TARGET, onConnect: noop, onCancel: noop, connecting: false, waitingHostkey: true, error: 'x' })
  assert.match(html, /<div class="dlg-status dlg-status--info" role="status">/)
  assert.match(html, /等待确认主机密钥/)
  assert.equal(html.includes('dlg-status--danger'), false, 'a stale error is not shown while waiting')
  assert.match(submitButtons(html)[0], /disabled=""/, '「连接」 cannot be pressed meanwhile')
})

test('SSH password dialog: 「连接」 reads 「正在连接」 and is disabled while connecting', () => {
  const html = render(SshDialog, { target: TARGET, onConnect: noop, onCancel: noop, connecting: true })
  assert.match(submitButtons(html)[0], /disabled=""[^>]*>.*?正在连接<\/button>/)
})

/* ===== 跳板机密码框 ===== */

test('Jump host password dialog: the target, the jump host and the consequence of connecting directly are stated', () => {
  const html = render(JumpDialog, { targetName: '生产服务器', jump: { host: 'jump.example.com', port: 22 }, onConnect: noop, onDirect: noop, onCancel: noop })
  assert.match(html, /<h2 class="dlg-title" id="[^"]+">输入跳板机密码<\/h2>/)
  assert.match(html, /<p class="dlg-text">生产服务器<\/p><p class="dlg-target">经跳板机 <span class="dlg-mono">jump\.example\.com:22<\/span> 连接<\/p>/)
  assert.match(html, /跳板机没有保存密码。也可以不经跳板机直接连接，但目标主机只能从跳板机访问时会连接失败。/)
  const buttons = html.match(/<button[^>]*>.*?<\/button>/g).map((b) => b.replace(/<svg[^>]*><\/svg>/g, ''))
  assert.deepEqual(buttons.slice(-3), [
    '<button class="dlg-btn dlg-leading" type="button">直接连接</button>',
    '<button class="dlg-btn" type="button">取消</button>',
    '<button class="dlg-btn primary" type="submit">连接</button>',
  ], '「直接连接」 stands at the far left; 「连接」 is the only submit button')
})

test('Jump host password dialog: an empty password cannot connect', () => {
  const src = read('src/renderer/src/SshConnect.tsx')
  assert.match(src, /if \(password === ''\) \{ setInvalid\(true\); inputRef\.current\?\.focus\(\); return \}\s+onConnect\(password\)/, 'submit stops on an empty password')
  const html = render(JumpDialog, { targetName: 'T', jump: { host: 'jump.example.com', port: 22 }, onConnect: noop, onDirect: noop, onCancel: noop })
  assert.equal(html.includes('请输入密码'), false, 'the message appears only after an empty submit')
})

/* ===== 连接失败的归类 ===== */

test('summarizeConnectError: the user gets one sentence that says what to check', () => {
  const cases = [
    ['All configured authentication methods failed', '登录失败，请检查用户名和密码'],
    ['connect ETIMEDOUT', '连接超时，请检查地址和网络'],
    ['connect ECONNREFUSED 10.0.0.1:22', '对方拒绝了连接，请检查端口'],
    ['getaddrinfo ENOTFOUND host.invalid', '找不到这台主机，请检查地址'],
    ['read ECONNRESET', '连接被对方中断，请稍后重试'],
    ['connect EHOSTUNREACH', '网络不通，请检查这台电脑的网络'],
    ['Host key verification failed', '主机密钥核对没有通过'],
    /* 连接库在主机密钥与以前记录的不同、或者用户没有确认时给出的就是这一句；第三十三个包真机核对时它被归成了「连接失败」 */
    ['Host denied (verification failed)', '主机密钥核对没有通过'],
    ['something unexpected', '连接失败'],
  ]
  for (const [raw, text] of cases) assert.equal(summarizeConnectError(raw), text, raw)
})

test('SSH reconnect status: 「已重连」 goes away three seconds after it appears, unless the session is reconnecting again', () => {
  /* 第三十三个包真机核对时看到：重连成功以后状态栏的「已重连」一直留着，下一次断线时还是它 */
  const src = read('src/renderer/src/App.tsx')
  assert.match(src, /if \(state === 'connected' \|\| state === 'reconnected'\) window\.setTimeout\(\(\) => \{/, 'both results are shown for three seconds')
  assert.match(src, /if \(m\.get\(id\)\?\.state !== state\) return m/, 'a newer state of the same session is kept')
})

test('The status bar says 「SFTP 就绪」 only for a session that is connected and is not reconnecting', () => {
  /* 第三十四个包真机核对时看到：连接断开、状态栏写着「重连中」时，旁边的「SFTP 就绪」还在；
     重新打开应用后恢复出来的远程页签没有连接，也写着它 */
  const src = read('src/renderer/src/App.tsx')
  assert.match(
    src,
    /\{active\?\.kind === 'ssh' && active\.alive && sshStates\.get\(activeId\)\?\.state !== 'reconnecting' && <span className="sb-badge">SFTP 就绪<\/span>\}/,
  )
})

test('summarizeConnectError: a failure at the jump host is told apart from a failure at the target', () => {
  assert.equal(summarizeConnectError('跳板机连接失败：All configured authentication methods failed'), '跳板机登录失败，请检查跳板机的用户名和密码')
  assert.equal(summarizeConnectError('跳板机连接失败：jumphost connect timeout'), '跳板机连接失败，请检查跳板机的地址和网络')
  const src = read('src/main/ssh.ts')
  assert.match(src, /throw new Error\('跳板机连接失败：' \+ String\(\(e as Error\)\?\.message \?\? e\)\)/, 'the main process marks a failure at the jump host')
})

/* ===== Agent 权限框 ===== */

test('groupPermissionOptions: options are grouped into allow and reject, by kind or by id', () => {
  /* 内置的演示 Agent 发来的两个选项（没有写种类） */
  assert.deepEqual(perm.groupPermissionOptions([
    { id: 'allow-once', name: '允许一次', kind: 'allow_once' },
    { id: 'reject-once', name: '拒绝', kind: 'reject_once' },
  ]), { allow: { once: 'allow-once' }, reject: { once: 'reject-once' }, other: [] })
  assert.deepEqual(perm.groupPermissionOptions([{ id: 'allow-once', name: '允许一次' }, { id: 'reject-once', name: '拒绝' }]),
    { allow: { once: 'allow-once' }, reject: { once: 'reject-once' }, other: [] }, 'without a kind the id decides')
  assert.deepEqual(perm.groupPermissionOptions([
    { id: 'a', kind: 'allow_always' }, { id: 'b', kind: 'allow_once' }, { id: 'c', kind: 'reject_once' }, { id: 'd', kind: 'reject_always' },
  ]), { allow: { once: 'b', always: 'a' }, reject: { once: 'c', always: 'd' }, other: [] })
  assert.deepEqual(perm.groupPermissionOptions([{ id: 'edit', name: '改一下' }]), { other: [{ id: 'edit', name: '改一下' }] }, 'an option that fits neither group is kept as it is')
})

test('answerOptionId: 「本次会话不再询问」 switches to the always options, only when both sides have one', () => {
  const both = perm.groupPermissionOptions([{ id: 'a', kind: 'allow_always' }, { id: 'b', kind: 'allow_once' }, { id: 'c', kind: 'reject_once' }, { id: 'd', kind: 'reject_always' }])
  assert.equal(perm.canRememberChoice(both), true)
  assert.equal(perm.answerOptionId(both, true, false), 'b', 'allow once')
  assert.equal(perm.answerOptionId(both, true, true), 'a', 'always allow')
  assert.equal(perm.answerOptionId(both, false, true), 'd', 'always reject')
  const once = perm.groupPermissionOptions([{ id: 'allow-once' }, { id: 'reject-once' }])
  assert.equal(perm.canRememberChoice(once), false)
  assert.equal(perm.answerOptionId(once, true, true), 'allow-once', 'without an always option the choice is once')
  assert.equal(perm.answerOptionId({ other: [] }, true, false), undefined)
})

test('permissionTitle: executing a command reads 「执行命令」, anything else reads 「执行操作」', () => {
  assert.equal(perm.permissionTitle(undefined), '允许 Agent 执行命令？')
  assert.equal(perm.permissionTitle('execute'), '允许 Agent 执行命令？')
  assert.equal(perm.permissionTitle('read'), '允许 Agent 执行操作？')
})

test('Agent permission dialog: the request and the working directory are shown; 「拒绝」 has focus, 「允许」 is the submit button', () => {
  const html = render(AcpPermissionDialog, {
    detail: { kind: 'execute', content: 'git push origin main', cwd: '/home/user/projects/demo' },
    options: [{ id: 'allow-once', name: '允许一次', kind: 'allow_once' }, { id: 'reject-once', name: '拒绝', kind: 'reject_once' }],
    onAnswer: noop,
  })
  assert.match(html, /<h2 class="dlg-title" id="[^"]+">允许 Agent 执行命令？<\/h2>/)
  assert.ok(html.includes('<dialog class="dlg dlg--wide"'), '480 px')
  assert.match(html, /<p class="dlg-text">Agent 请求在你的电脑上执行：<\/p>/)
  assert.match(html, /<code class="dlg-code">git push origin main<\/code>/)
  assert.match(html, /<p class="dlg-target">工作目录 \/home\/user\/projects\/demo<\/p>/)
  assert.equal(html.includes('type="checkbox"'), false, 'no 「本次会话不再询问」 unless both choices can be remembered')
  assert.deepEqual(autofocus(html).map((b) => b.replace(/<svg[^>]*><\/svg>/g, '')), ['<button class="dlg-btn" type="button" data-autofocus="true">拒绝</button>'])
  assert.deepEqual(submitButtons(html), ['<button class="dlg-btn primary" type="submit">允许</button>'])
  assert.match(html, /<button type="button" class="dlg-close" aria-label="关闭（不允许）">/, 'closing is labelled as not allowing')
})

test('Agent permission dialog: 「本次会话不再询问」 appears when allow and reject can both be remembered', () => {
  const html = render(AcpPermissionDialog, {
    options: [{ id: 'a', kind: 'allow_always' }, { id: 'b', kind: 'allow_once' }, { id: 'c', kind: 'reject_once' }, { id: 'd', kind: 'reject_always' }],
    onAnswer: noop,
  })
  assert.match(html, /<label class="dlg-check" for="([^"]+)"><input id="\1" type="checkbox"[^>]*>本次会话不再询问<\/label>/)
  assert.match(html, /<h2 class="dlg-title" id="[^"]+">允许 Agent 执行命令？<\/h2>/, 'without a tool kind the title names a command')
})

test('Agent permission dialog: another kind of request reads 「执行操作」; options outside the two groups are listed by name', () => {
  const html = render(AcpPermissionDialog, {
    detail: { title: '读取配置', kind: 'read', content: 'cat ~/.ssh/config' },
    options: [{ id: 'allow', kind: 'allow_once' }, { id: 'reject', kind: 'reject_once' }, { id: 'edit', name: '改一下' }],
    onAnswer: noop,
  })
  assert.match(html, /允许 Agent 执行操作？/)
  assert.match(html, /<p class="dlg-text--secondary">读取配置<\/p>/)
  assert.ok(html.includes('<button class="dlg-btn" type="button">改一下</button>'), 'the other option stays available')
})

test('Agent permission dialog: without any content the dialog says so instead of showing an empty request', () => {
  const html = render(AcpPermissionDialog, { options: [{ id: 'allow', kind: 'allow_once' }, { id: 'reject', kind: 'reject_once' }], onAnswer: noop })
  assert.match(html, /Agent 没有说明要执行的内容。/)
  assert.equal(html.includes('<code class="dlg-code">'), false)
})

test('Agent permission dialog: the main process hands the request content and the working directory to the window', () => {
  const src = read('src/main/acp.ts')
  assert.match(src, /broadcast\('acp:permission', a\.id, reqId, detail\.title \|\| 'Agent 请求权限', options, detail\)/)
  assert.match(src, /id: String\(o\.optionId \?\? o\.id \?\? ''\)/, 'the option id is read the way ACP spells it and the way the bundled demo agent spells it')
  assert.match(src, /cwd: a\.sessionCwd\.get\(String\(p\.sessionId \?\? ''\)\) \?\? ''/, 'the working directory comes from session/new')
  assert.match(src, /perm-request id=' \+ a\.id \+ ' req=' \+ reqId \+ ' options=' \+ options\.length \+ ' kind=' \+ detail\.kind \+ ' len=' \+ content\.length\)/, 'the log records the length of the request content, not the content itself')
})

/* ===== 按源码核对：权限请求排队、演示 Agent、跳板机、删除档案、编辑器 ===== */

test('Agent permission requests: a second request waits until the first one is answered', () => {
  const src = read('src/renderer/src/Panels.tsx')
  assert.match(src, /permQueue\.current\.push\(req\)/, 'a request that arrives while one is shown joins the queue')
  assert.match(src, /setPermReq\(\(cur\) => cur \?\? req\)/, 'it is shown only when no request is being shown')
  assert.match(src, /window\.terminal\.acpPermissionResponse\(handleRef\.current, cur\.reqId, optionId\)\s+permQueue\.current\.shift\(\)\s+setPermReq\(permQueue\.current\[0\] \?\? null\)/, 'answering removes the request that was shown and shows the next one')
  assert.match(src, /<AcpPermissionDialog key=\{permReq\.reqId\}/, 'the next request gets a fresh dialog, so a ticked 「本次会话不再询问」 is not carried over')
  assert.match(src, /setAcpErr\('ACP 连接已断开'\)\s+\/\* Agent 已退出，等待应答的权限请求不会再有结果 \*\/\s+permQueue\.current = \[\]\s+setPermReq\(null\)/, 'requests waiting for an agent that has exited are dropped')
  assert.equal(src.includes('setPermReq({ reqId, options, detail })'), false, 'a new request no longer replaces the one being shown')
})

test('The bundled demo agent offers 「总是允许」 and 「总是拒绝」, and can send two requests at once', () => {
  const src = read('packaging/app/agent/acp-echo-agent.js')
  const block = /const PERMISSION_OPTIONS = \[([\s\S]*?)\]/.exec(src)
  assert.ok(block, 'the options are defined once')
  const options = [...block[1].matchAll(/\{ id: '([a-z-]+)', name: '([^']+)', kind: '([a-z_]+)' \}/g)]
  assert.deepEqual(options.map((m) => [m[1], m[3]]), [
    ['allow-once', 'allow_once'], ['allow-always', 'allow_always'], ['reject-once', 'reject_once'], ['reject-always', 'reject_always'],
  ])
  assert.equal(perm.canRememberChoice(perm.groupPermissionOptions(options.map((m) => ({ id: m[1], kind: m[3] })))), true)
  assert.equal((src.match(/options: PERMISSION_OPTIONS/g) || []).length, 2, 'the single request and the double request both use them')
  assert.ok(src.indexOf("text.indexOf('perm-test-twice')") < src.indexOf("text.indexOf('perm-test') >= 0"), 'the trigger for two requests is checked before the trigger it contains')
})

test('Jump host without a saved password: the user chooses; cancelling stops the connection; a retry keeps the jump host', () => {
  const app = read('src/renderer/src/App.tsx')
  const at = app.indexOf('const resolveJump = useCallback(')
  assert.ok(at >= 0, 'App.tsx resolves the jump host in one place')
  const body = app.slice(at, at + 2200)
  assert.match(body, /if \(jsec\) return \{ jump: \{ host: jp\.host, port: jp\.port, username: jp\.username, password: jsec \}, cancelled: false \}/, 'a saved jump host password is used without asking')
  assert.match(body, /if \(answer === 'cancel'\) return \{ cancelled: true \}/)
  assert.match(body, /if \(answer === 'direct'\) return \{ cancelled: false \}/, '「直接连接」 goes on without the jump host')
  assert.equal((app.match(/await resolveJump\(/g) || []).length, 2, 'profiles and the new connection window both go through it')
  assert.match(app, /sshJump\.current = jump/, 'the resolved jump host is kept for the password dialog')
  assert.match(app, /connectSsh\(sshTarget, password, keyName, undefined, sshJump\.current, sshTargetName/, 'retrying from the password dialog still goes through the jump host')
})

test('Jump host profile that cannot be found: the user is asked before the connection goes ahead without the jump host', () => {
  const app = read('src/renderer/src/App.tsx')
  const at = app.indexOf('const resolveJump = useCallback(')
  const body = app.slice(at, at + 2200)
  assert.match(body, /if \(!jp\) \{[\s\S]*?title: '不经跳板机直接连接？',[\s\S]*?okText: '直接连接',[\s\S]*?\}\)\s+return \{ cancelled: !direct \}/, 'connecting directly needs the user\u2019s confirmation')
  assert.match(body, /listFailed = true/, 'a profile list that cannot be read is treated the same way')
  assert.equal(body.includes('if (!jp) return { cancelled: false }'), false, 'the connection no longer goes ahead silently')
})

test('Deleting a profile: the confirmation names the profile and lists what is deleted with it', () => {
  const app = read('src/renderer/src/App.tsx')
  assert.match(app, /askConfirm\(setAsk, \{ title: `删除\$\{name\}？`, body: deleteProfileBody\(kinds, usedAsJumpBy\) \}\)/)
  assert.match(app, /usedAsJumpBy = all\.profiles\.filter\(\(x\) => x\.jumpProfileId === id\)\.length/, 'other profiles that use it as a jump host are counted')
  assert.match(app, /kinds = await window\.terminal\.sessProfileSecretKinds\(id\)/, 'which credentials are stored comes from the main process')
  assert.equal(app.includes('删除该会话档案（含 vault 凭证）？'), false, 'the old wording without the name is gone')
  assert.equal(app.includes("body: '档案里保存的密码会一起删除，删除后无法恢复。'"), false, 'the wording that named only the password is gone')
})

test('deleteProfileBody: lists the stored credentials the way the design does, and names the profiles that use it as a jump host', () => {
  const none = { password: false, keyPassphrase: false, ftp: false }
  assert.equal(del.deleteProfileBody(none, 0), '档案删除后无法恢复。', 'nothing stored: nothing is claimed to be deleted')
  assert.equal(del.deleteProfileBody({ ...none, password: true }, 0), '档案里保存的密码会一起删除，删除后无法恢复。')
  assert.equal(del.deleteProfileBody({ ...none, password: true, keyPassphrase: true }, 0), '档案里保存的密码和密钥口令（2 项）会一起删除，删除后无法恢复。', 'the wording of the design, naming what is really stored')
  assert.equal(del.deleteProfileBody({ ...none, password: true, keyPassphrase: true, ftp: true }, 0), '档案里保存的密码、密钥口令和 FTP 密码（3 项）会一起删除，删除后无法恢复。')
  assert.equal(del.deleteProfileBody({ ...none, ftp: true }, 2), '档案里保存的 FTP 密码会一起删除，删除后无法恢复。另有 2 个档案把它作为跳板机，删除后这些档案不再经过跳板机连接。')
  assert.equal(del.deleteProfileBody(none, 1), '档案删除后无法恢复。另有 1 个档案把它作为跳板机，删除后这些档案不再经过跳板机连接。')
})

test('Deleting a profile removes its password, key passphrase and FTP password from the vault', () => {
  const src = read('src/main/sessions.ts')
  const at = src.indexOf('export function sessDeleteProfile(')
  const body = src.slice(at, at + 700)
  assert.match(body, /vaultDelete\(cur\.secretRef\)\s+vaultDelete\(cur\.secretRef \+ ':pp'\)/, 'the password and the key passphrase go with the profile')
  assert.match(body, /if \(cur\.ftp\?\.secretRef\) vaultDelete\(cur\.ftp\.secretRef\)/, 'so does the FTP password')
  assert.match(src, /const refs = new Set\(vaultList\(\)\.map\(\(x\) => x\.ref\)\)/, 'which credentials exist is read from the list of references, not by decrypting them')
  assert.match(read('src/main/index.ts'), /ipcMain\.handle\('sess:secret-kinds', \(_e, id: string\) => sessProfileSecretKinds\(id\)\)/)
  assert.match(read('src/preload/index.ts'), /sessProfileSecretKinds: \(id: string\): Promise<\{ password: boolean; keyPassphrase: boolean; ftp: boolean \}>\s*=>\s*ipcRenderer\.invoke\('sess:secret-kinds', id\)/)
})

test('Remote editor: closing with unsaved changes asks first; a clean editor closes when the connection changes', () => {
  const src = read('src/renderer/src/SftpPanel.tsx')
  assert.match(src, /const dirty = val !== savedText/, 'unsaved changes are measured against the last save, not the content the file opened with')
  assert.match(src, /if \(dirty\) setConfirmDiscard\(true\)\s+else onClose\(\)/, 'every way of closing asks when there are unsaved changes')
  assert.match(src, /<Dialog title="放弃未保存的修改？" width=\{360\}/)
  assert.match(src, /data-autofocus="true">继续编辑<\/button>/, 'focus starts on 「继续编辑」')
  assert.match(src, /<button className="dlg-btn primary danger" type="submit">放弃修改<\/button>/)
  assert.match(src, /useEffect\(\(\) => \{ if \(!editorDirtyRef\.current\) setEditor\(null\) \}, \[sshId\]\)/, 'only a clean editor is closed when the connection changes')
  assert.equal(src.includes("askI(r.error || '读取失败')"), false, 'a read failure is no longer shown as a prompt with an input box')
  assert.match(src, /if \(e\) setErr\(connected \? \{ summary: '保存失败。需要保留的内容请先复制出去。', detail: e === '保存失败' \? undefined : e \} : \{ summary: e \}\)/, 'a failed save shows one sentence and keeps the raw error under 「详情」')
  assert.match(src, /summary: '连接失败。请检查主机、端口、用户名和密码。', detail: e === '连接失败' \? undefined : e/, 'the file-transfer guide shows a failed connection the same way')
  assert.equal((src.match(/<DialogError summary=\{err\.summary\} detail=\{err\.detail\} \/>/g) || []).length, 2, 'both places show the error through the shared block')
  assert.equal(/\{err\}<\/div>/.test(src), false, 'no dialog shows the raw error as its only text')
})

/* ===== 按源码核对：第三十一个包真机核对时看到、只改逻辑的几处 ===== */

test('SSH reconnect: only a session that had connected is reconnected, and not after the remote shell exited by itself', () => {
  const src = read('src/main/ssh.ts')
  assert.match(src, /const action = sshEndAction\(\{ connected, exited, stopped: !rc \|\| rc\.stopped, retry \}\)/, 'what to do after the connection ends is decided in one place (sshEnd.ts)')
  assert.match(src, /const retry = !!opts\.reconnectState/, 'a connection that carries the reconnect bookkeeping is a reconnect attempt')
  assert.equal((src.match(/\bconnected = true/g) || []).length, 3, 'a session counts as connected once its shell, its command or its file transfer is up')
  assert.match(src, /stream\.on\('exit', \(_code: number \| null \| undefined, signal: string \| null \| undefined\) => \{ exited = !signal \}\)/, 'an exit status from the remote shell ends the session; a kill by signal does not')
  assert.match(src, /if \(!settled\) \{ settled = true; reject\(err\) \}\s+\}\)\s+\.on\('close', \(\) => \{\s+clearTimeout\(failTimer\)\s+if \(settled\) endOnce\(0\)/,
    'a connection that failed before it was ready also ends up there, where a first connection does nothing and a reconnect attempt is tried again')
  assert.match(src, /void reconnectNow\(session\)\.catch\(/, 'a failed reconnect attempt is logged, not left as an unhandled rejection')
})

test('Menus: a press outside an open menu only closes the menu; it does not reach what is underneath', () => {
  /* 页签的关闭按钮就在菜单下面：核对时点菜单外面三次，三次都关掉了页签 */
  const app = read('src/renderer/src/App.tsx')
  assert.match(app, /if \(openRef\.current === null \|\| !outside\(e\)\) return\s+swallowed = true\s+setOpenGroup\(null\)\s+e\.preventDefault\(\)\s+e\.stopPropagation\(\)/, 'the press that dismisses the menu is swallowed')
  assert.match(app, /if \(!swallowed \|\| !outside\(e\)\) return\s+swallowed = false\s+e\.preventDefault\(\)\s+e\.stopPropagation\(\)/, 'so is the click that follows it')
  assert.match(app, /document\.addEventListener\('mousedown', onDown, true\)/)
  assert.match(app, /document\.addEventListener\('click', onClick, true\)/)
})

test('Closing an SSH tab: the confirmation names the user, the host and the port, and never the password', () => {
  const app = read('src/renderer/src/App.tsx')
  const at = app.indexOf('const handleCloseTab = useCallback(')
  const body = app.slice(at, at + 900)
  assert.match(body, /`关闭 SSH 会话 \$\{cred \? `\$\{cred\.username\}@\$\{t\.host\}:\$\{cred\.port\}` : t\.host\}？`/, 'two tabs of one host are told apart by user and port')
  assert.equal(body.includes('cred.password'), false, 'the password is not part of the title')
})

test('New connection window: it stays until the SSH connection is made, so cancelling the password dialog returns to what was filled in', () => {
  const app = read('src/renderer/src/App.tsx')
  assert.match(app, /if \(d\.proto !== 'ssh' && d\.proto !== 'sftp'\) setSessMgr\(null\)\s+connectDraft\(d, !!d\.save\)/, 'it closes at once for the other protocols')
  assert.match(app, /await connectSsh\(target, d\.password,[^\n]*\n\s+setSessMgr\(null\)/, 'it closes once the connection is made')
  assert.match(app, /if \(sshAttemptSeq\.current !== seq\) return\s+\/\*[^\n]*\*\/\s+setSessMgr\(null\)/, 'also when the password came from the dialog')
})

test('Host key dialog: it is closed once the connection has ended, so it is not left on screen with nothing to answer', () => {
  const app = read('src/renderer/src/App.tsx')
  assert.match(app, /if \(state === 'failed'\) setHostkeyReq\(null\)/, 'reconnecting gave up')
  assert.match(app, /setHostkeyReq\(null\)\s+setSshError\(\(e as Error\)\.message \|\| '连接失败'\)/, 'the connection failed while the dialog was still open')
})

test('New connection form: Enter that picks an input-method candidate does not connect', () => {
  assert.match(read('src/renderer/src/SessionManager.tsx'), /if \(e\.key === 'Enter' && !e\.nativeEvent\.isComposing\) submitConnect\(\)/)
})
