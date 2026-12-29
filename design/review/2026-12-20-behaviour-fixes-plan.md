# 六处行为缺陷修复方案

状态：2026-12-20 写成。是否在设计稿之前先修这六处，待评审定；确认之前不改代码。文中的行号对应应用仓库的提交 `bcb4179`。

本文只讨论总报告（`design/review/2026-12-20-ui-review-report.md`）前 20 条中的第 1、2、8、9、16、20 条，对应分区发现 S-33、M-22、S-29、S-30、S-14、F-05、F-07、T-15（原文在 `design/review/findings/` 下的 sessions.md、misc.md、transfer.md、settings.md）。所读代码是应用仓库提交 `bcb4179`，工作区没有未提交的改动，文中的行号都以这个提交为准。应用仓库的测试用 Node 自带的测试器运行（`npm test`，即 `node --test tests/unit/*.test.mjs`），新增的测试文件放进 `tests/unit/` 就会自动执行；持续集成每次都会运行类型检查、测试和提交前扫描。

结论：六处都可以通过修改现有函数里的条件和几处调用完成，不新增界面元素和样式，主进程与渲染进程之间也不新增调用通道。渲染进程的改动集中在 `src/renderer/src/` 下的 `App.tsx`、`SshConnect.tsx`、`Panels.tsx`、`SftpPanel.tsx`、`KeysPanel.tsx`，另新增一个纯逻辑模块 `sshAttempt.ts`；主进程改 `src/main/index.ts` 里一处漏传的参数，另建议一起改 `src/main/ssh.ts` 一处。

| 处 | 对应发现 | 改动的文件 | 改动量 | 需要留意 |
|---|---|---|---|---|
| 一 | S-33 | `src/renderer/src/App.tsx` | 1 行 | 无 |
| 二 | M-22 | `src/renderer/src/Panels.tsx` | 删 1 行 | 对话框只能通过点选项关闭 |
| 三 | S-29、S-30 | `App.tsx`、`SshConnect.tsx`、`src/main/index.ts`，新增 `src/renderer/src/sshAttempt.ts`；建议连 `src/main/ssh.ts` | 约 25 行，另新增约 20 行的模块 | 取消后主进程里的登录仍会完成；失败判断的现状没有在真机核实 |
| 四 | S-14 | `App.tsx` | 约 25 行 | FTP 的保存时点需要裁决 |
| 五 | F-05、F-07 | `src/renderer/src/SftpPanel.tsx` | 6 处各改 1 行，另加约 10 行 | 连接断开时，打开着的远程编辑器会关闭 |
| 六 | T-15 | `src/renderer/src/KeysPanel.tsx` | 约 8 行 | 失败时没有提示 |

测试方面新增 4 个文件：`tests/unit/shell-source.test.mjs`、`tests/unit/ssh-connect.test.mjs`、`tests/unit/sftp-instances.test.mjs`、`tests/unit/keys-copy-pub.test.mjs`，并在 `tests/unit/test-stubs/icons.mjs` 里补 15 个图标名。

动手之前有三点需要知道：

1. 第 3、4 处依赖一个现有的约定：SSH 连接失败时，主进程不报错，而是正常返回 `id: -1` 和错误信息。渲染进程的 SSH 路径现在没有判断这个值，从代码看连接失败也会按成功处理。这一点没有在真机上核实，两处都把补上这个判断当作前提。
2. 第 3 处的「取消」能做到的是：连接一建立就立即把它关掉。主进程里已经开始的登录过程仍会完成，要中途打断需要新增一条主进程调用，不在这一批。
3. 第 4 处的 FTP 协议没有明确的「连接成功」时点，需要先裁决（见第四节）。

这六处都没有对应的说明文档。按仓库的约定（`CONTRIBUTING.zh-CN.md`），提交时在 `CHANGELOG.md` 的 `## [Unreleased]` 下各补一条即可。

## 一、主机密钥确认框被 SSH 密码框压住（S-33）

### 现在的做法

- 主机密钥确认框在 `src/renderer/src/App.tsx:1486-1503`，遮罩的层级写的是 `zIndex: 900`（1487 行）。
- SSH 密码框在 `src/renderer/src/SshConnect.tsx:48`，遮罩没有单独指定层级，用的是 `.overlay` 的默认值 `z-index: 1000`（`src/renderer/src/app.css:966`）。
- 两个框同时出现时密码框在上面：确认框被压暗，「拒绝」「信任并连接」两个按钮点不到；点击落在外面的遮罩上，触发的是密码框的「取消」（`SshConnect.tsx:48` 的 `onClick={onCancel}`）。

### 改法

- `src/renderer/src/App.tsx:1487`：把 `zIndex: 900` 改成 `1100`。取 1000 到 1400 之间的值都符合要求：高于密码框，低于各类提示和菜单（`App.tsx` 里是 1400、1450、1500、1600）。
- 只改这一个数字。不改样式表，不改主进程与渲染进程之间的调用。
- 外观：两个对话框的样子都不变，变的只是同时出现时哪一个在上面。

### 要加的测试

- 新增 `tests/unit/shell-source.test.mjs`，按源码核对应用外壳里加载不进测试环境的几处（写法参考 `tests/unit/app-version.test.mjs`）。
- 这一条的用例：在 `App.tsx` 里找到「主机密钥确认」，向前找到最近的遮罩并读出 `zIndex`；从 `app.css` 读出 `.overlay` 的 `z-index`；断言前者大于后者，并且小于 1400。
- 只能按源码核对的原因：仓库没有浏览器类的测试工具，`App.tsx` 又依赖大量运行时对象，无法在测试里渲染和点击。

### 风险与要一起改的地方

- 同类的问题还有两处，不在本条范围：通用提问框（`src/renderer/src/Ask.tsx:18`，800）和设置窗口（`src/renderer/src/Settings.tsx:277`，900）也在 SSH 密码框下面。统一安排各个对话框的先后顺序属于设计阶段的工作。
- 评审里提到的「密码框显示『等待确认主机密钥』」是文字改动，不属于这一批。
- `docs/security.zh-CN.md` 描述了主机密钥确认的流程，这次不改流程，文档不用动。

## 二、ACP 权限框：点对话框外面等于「允许」（M-22）

### 现在的做法

- `src/renderer/src/Panels.tsx:253`：权限框的遮罩上绑了点击处理，点到遮罩时把第一个选项作为应答发给主进程，然后关闭对话框。
- 主进程收到什么应答，就原样交给 Agent（`src/main/acp.ts:409-418`）。
- 结果：用户想关掉对话框，或者只是点偏了，Agent 得到的都是「允许」。

### 改法

- 删掉 `src/renderer/src/Panels.tsx:253` 遮罩上的 `onClick`，其余不动。对话框只能通过点某一个选项关闭，点外面不发送任何应答。
- 不改主进程与渲染进程之间的调用，不改外观。

### 要加的测试

- 在第一条新增的 `tests/unit/shell-source.test.mjs` 里加一个用例：在 `Panels.tsx` 里找到「ACP 权限请求弹窗」这一段，断言它的遮罩（这一段的第一个 `className="overlay"`）上没有 `onClick`，并且源码里不再有用第一个选项充当应答的写法（`permReq.options[0]`）。
- 按源码核对的测试只能防止改回去，不能验证点击行为。如果希望有行为测试，可以把 `Panels.tsx:252-266` 这段对话框原样移成一个不带状态的小组件，把「发送应答」和「关闭」作为两个参数传进去（约 18 行，界面不变）；测试里直接调用它，断言遮罩上没有点击处理，每个选项发出的应答是它自己的名字。这一步不是必须的。

### 风险与要一起改的地方

- 改完后这个对话框没有「不选就关掉」的办法。如果需要「稍后再说」，要由 Agent 协议一侧提供对应的选项，不在这一批。
- Agent 退出时，主进程会清掉等待中的权限请求（`src/main/acp.ts:237-247`），但界面上已经打开的权限框不会自动消失（`Panels.tsx:114-117` 只更新状态文字）。以前可以点外面把它关掉，改后只能点其中一个选项关掉；这时发出的应答主进程不会采用，没有副作用。
- `Panels.tsx:65` 的 `permReq` 只能保存一个请求，同时来两个请求时后一个会覆盖前一个。这是现状，不在本条范围。

## 三、SSH 密码框：取消不撤回连接；选了密钥仍然要填密码（S-30、S-29）

### 现在的做法

- (a) `src/renderer/src/App.tsx:632-635` 的 `handleSshConnect` 调用 `connectSsh`（`App.tsx:530-566`）。连接过程中点「取消」只是关掉对话框（`App.tsx:1506`），`connectSsh` 继续执行，连接成功后照样新开一个标签（`App.tsx:553-557`）。
- (a) 「连接中…」是一个全局状态（`App.tsx:389` 的 `sshConnecting`），`connectSsh` 不管从哪里被调用都会改它。所以取消之后，只要那一次连接还没有结束，再打开的密码框也显示「连接中…」。
- (a) `connectSsh` 不检查主进程返回的会话编号。SSH 连接失败时主进程返回 `{ id: -1, shell: 错误信息 }`（`src/main/index.ts:356-359`），按代码会继续走到新开标签那一步。串口连接有这个判断（`App.tsx:596`），SSH 没有。
- (b) `src/renderer/src/SshConnect.tsx:120` 的「连接」按钮写的是 `disabled={!password || connecting}`，78 行按回车也要求已经填了密码。只填密钥名称时按钮是灰的，按回车也没有反应。
- (b) 主进程的 `ssh:create` 处理（`src/main/index.ts:315-336`）的参数里没有 `keyName` 和 `keyPassphrase`，也没有把它们传给 `connectSsh`。渲染进程传来的密钥名称在这里被丢掉，实际连接时只带密码和本机的密钥代理（`src/main/ssh.ts:839-864`）。预加载层已经带着这两个字段（`src/preload/index.ts:36-47`）。

### 改法

- (a) 让每一次连接都可以被标记为「已取消」。
  - 新增纯逻辑模块 `src/renderer/src/sshAttempt.ts`（约 20 行），提供 `requestSsh(bridge, opts, live)`。它调用 `bridge.sshCreate(opts)` 并等待结果：结果返回时如果 `live()` 已经不成立，就调用 `bridge.kill` 关掉结果里的会话，然后抛出 `SshAttemptWithdrawn`；如果返回的编号小于 0，抛出结果里的错误信息；其余情况返回结果。
  - `App.tsx` 的 `connectSsh`：末尾增加一个参数 `live`（默认永远成立），把直接调用 `window.terminal.sshCreate` 的地方（`App.tsx:533-538`）换成 `requestSsh`；遇到 `SshAttemptWithdrawn` 时直接返回，不显示错误；去掉 531 行和 564 行对 `sshConnecting` 的改动。
  - `App.tsx` 的 `handleSshConnect`（632-635 行）：每次点击时把一个序号加一，设置「连接中」，把「序号没有变」作为 `live` 传给 `connectSsh`；结束时序号没有变，才清除「连接中」。
  - `App.tsx:1506` 的取消处理：序号加一，清除「连接中」，关闭对话框。
  - 主进程在返回结果之前已经登记好会话（`src/main/index.ts:353-354`），所以结果一到就能按编号关闭（`pty:kill`，`src/main/index.ts:295-307`）。
- (b) 在 `sshAttempt.ts` 里提供 `canConnectSsh(password, keyName)`：密码或者去掉首尾空格后的密钥名称，至少有一个非空。`SshConnect.tsx` 的 78 行和 120 行改用它；密钥名称输入框（`SshConnect.tsx:94-102`）里按回车，也按同样的条件发起连接。
- (b) `src/main/index.ts:315-336`：参数类型补上 `keyName` 和 `keyPassphrase`，并原样传给 `connectSsh`。
- (b) 建议同时改 `src/main/ssh.ts:844`：填了密钥名称并且没有填密码时，不把空密码交给连接库。原因是连接库先试密码再试密钥，空密码会让服务器多记录一次失败的登录。
- 改后的表现：点「取消」后对话框关闭，那一次连接如果随后建立，会立即被关闭，不开标签；密码框里的「连接中…」只在它自己发起的连接期间出现；只填密钥名称也能点「连接」。主进程与渲染进程之间不新增调用，对话框的样子不变。

### 要加的测试

- 新增 `tests/unit/ssh-connect.test.mjs`，直接导入 `src/renderer/src/sshAttempt.ts`（纯 `.ts` 模块可以直接导入，写法参考 `tests/unit/runner-ui.test.mjs`；模块里只能用运行前会被擦除的类型写法），用一个假的连接对象测试：
  - 没有取消：`requestSsh` 返回结果，不调用关闭。
  - 连接期间被取消：结果返回后调用了关闭，编号与结果里的一致，并抛出 `SshAttemptWithdrawn`。
  - 返回的编号是 -1：抛出的信息就是结果里的错误信息，不调用关闭。
  - `canConnectSsh`：只填密码、只填密钥名称、密钥名称只有空格、都不填，四种情况各自的判断结果。
- 在 `tests/unit/shell-source.test.mjs` 里加一个用例：`src/main/index.ts` 的 `ssh:create` 处理把 `keyName` 传给了 `connectSsh`。
- 假的连接对象只写在测试文件里（提交前的扫描脚本对测试文件以外的口令赋值会报命中），主机名用 `.example` 结尾的示例域名。
- `connectSsh`、`handleSshConnect` 和取消处理都在 `App.tsx` 里，加载不进测试环境，这部分靠上面的纯逻辑测试和真机手工验证。

### 风险与要一起改的地方

- 取消之后，主进程里已经开始的登录仍会完成，然后连接被关闭，服务器的登录日志里会有这一条。要真正中途打断，需要新增一条「取消连接」的主进程调用，不在这一批。
- 如果连接正停在主机密钥确认那一步时点了取消：确认框仍然开着。点「信任并连接」后连接建立并立即被关闭；点「拒绝」则连接失败。两种情况都不会留下标签。
- 「编号小于 0 按失败处理」是从代码读出来的现状，没有在真机核实。改后连接失败时对话框不关闭，在已有的错误提示区（`SshConnect.tsx:106-110`）显示错误。如果真机上现在的表现不是「新开一个没有内容的标签」，这一条可以先单独确认，再决定是否一起改。
- 只填密钥名称时不再传空密码，有一个例外：`src/main/ssh.ts` 里留了一个只接受密码登录的回环测试入口，带着密钥名称去连它会失败。这个入口只用于自动化测试。
- 密钥名称在密码框里是手工填写的，没有列表可选。名称填错时，主进程会退回到密钥代理去尝试（`src/main/ssh.ts:852-856`），连接失败并在密码框里显示错误。这是现状，不在本条范围。
- 新建连接窗口里填的密钥名称走的是同一个参数（`App.tsx:735`），主进程补上以后它才开始起作用。档案里没有保存密钥名称的字段（`src/main/sessions.ts:23-55`），从档案发起的连接不带密钥名称（`App.tsx:674`），这一点不在本条范围。
- 第四节的「连接成功后保存」依赖这里的失败判断和取消逻辑，两处要在同一次提交里完成。

## 四、新建连接窗口：连接失败也把档案存下来（S-14）

### 现在的做法

- `src/renderer/src/App.tsx:757-761` 的 `handleSessMgr`：只要是「连接」并且勾选了「连接后保存为档案」，就先保存档案，然后才发起连接。保存与连接的成败无关。
- 勾选框默认是勾选的（`src/renderer/src/SessionManager.tsx:76`）。
- `connectDraft`（`App.tsx:717-755`）按协议分发。SSH 和 SFTP：需要补密码时，打开密码框后直接返回（733 行）；否则发起连接，失败时打开密码框让用户改密码重试（734-740 行）。FTP：只是把内容填进 FTP 面板并打开它（743-748 行）。VNC、Telnet、串口：各自发起连接后立即返回（749-751 行）。

### 改法

- `App.tsx:757-761`：`handleSessMgr` 只在「仅保存」模式下保存档案；「连接」模式下先连接。
- 连接成功之后，如果勾选了保存，再保存档案。按协议分别处理：
  - SSH、SFTP，没有出现密码框：`connectDraft` 里 `connectSsh` 正常返回之后保存（`App.tsx:735` 之后）。
  - SSH、SFTP，需要补密码：在 733 行和失败分支（`App.tsx:737-740`）记下「这份草稿连接成功后要保存」，由 `handleSshConnect` 在连接成功后保存。密码用用户在密码框里实际填写的那个，只填密钥时沿用草稿里的密码。点「取消」时清除这条记录。
  - VNC、Telnet、串口：让 `connectVnc`（`App.tsx:570-583`）、`connectTelnetHost`（`App.tsx:603-608`）、`connectSerialHost`（`App.tsx:593-600`）返回是否连接成功，成功后保存。其中 Telnet 要补上「编号小于 0 按失败处理」的判断：现在没有这个判断，按代码失败时同样会新开一个标签。
- FTP 需要裁决：在新建连接窗口里点「连接」，对 FTP 来说只是打开 FTP 面板，真正的连接在面板里完成，这里没有「连接失败」可言。本文建议保持现状（打开面板时保存），因为改成「在面板里连接成功后保存」需要修改 FTP 面板的连接流程，超出最小改动。
- 勾选框的默认值和档案重复检查不在本条范围。不改主进程与渲染进程之间的调用，不改外观。

### 要加的测试

- 第三处新增的 `requestSsh` 测试已经覆盖「连接失败时不会返回成功」，这是这一条的前提。
- 在 `tests/unit/shell-source.test.mjs` 里加一个用例：`App.tsx` 里不再有 `mode === 'save' || d.save` 这种在连接之前保存的写法。
- 完整的流程测试需要把 `connectDraft` 里的协议分发抽成一个不依赖界面状态的函数（约 35 行），超出最小改动，这一批不做。这一条主要靠真机手工验证：勾选保存后连接一个不存在的地址，档案列表里不应出现新档案；连接一个正常的主机，连接成功后应出现新档案，保存的密码与密码框里填写的一致；连接过程中点「取消」，不应出现新档案。

### 风险与要一起改的地方

- 依赖第三处的两项改动：连接失败按 `id: -1` 判断，以及密码框的取消逻辑。
- 档案在连接成功之后才出现，档案列表的刷新时间比现在晚。这是这条缺陷要求的结果。
- Telnet 连接失败时怎么提示需要确定：按代码现在没有任何提示；改后可以像串口那样，用现有的提示框显示失败原因（`App.tsx:596` 的做法），不新增界面。
- 「仅保存」模式的行为不变。

## 五、文件传输：没有选中文件也能点按钮；SSH 标签关闭后仍显示旧的文件列表（F-05、F-07）

### 现在的做法

- (a) `src/renderer/src/SftpPanel.tsx` 里，选中的文件用集合表示（252 行、258 行），没有选中任何文件时是一个空集合。六个按钮的禁用条件写的是 `disabled={!localSel}`、`disabled={!remoteSel}`（619、631、636、637 行）和 `disabled={!selected}`（238、239 行）。空集合在条件判断里算「有值」，取反之后是「不禁用」，所以按钮一直可以点。点击之后，处理函数发现没有选中的文件，什么也不做（例如 `SftpPanel.tsx:426-440`）。
- (b) 面板为每个连接保存一个传输目标（`SftpPanel.tsx:271`）。跟随 SSH 标签的那个目标，在标签关闭后如果还有别的 SSH 连接，会切换到另一条连接（`SftpPanel.tsx:286-296`）；如果已经没有 SSH 连接，就原样保留（294 行），编号仍然指向已经关闭的会话。远程的文件列表、选中项和路径都没有被清除，面板继续显示上一次的列表。此时点刷新，主进程返回「没有这个会话」的错误（`src/main/index.ts:1245-1247`）。

### 改法

- (a) 六处禁用条件改为按集合里有多少项判断（`SftpPanel.tsx:238、239、619、631、636、637`）：`disabled={selected.size === 0}`、`disabled={localSel.size === 0}`、`disabled={remoteSel.size === 0}`。
- (b) 把 `SftpPanel.tsx:286-296` 里的改写规则抽成一个导出的纯函数 `retargetInstances(insts, sshSessions)`；最后一种情况（已经没有 SSH 连接）改为把编号置为空，不再原样保留。面板里增加一处：当前连接的编号变化时，清空远程的文件列表、选中项、锚点和错误信息（约 8 行）。连接断开之后，面板显示已有的「未建立连接」状态（`SftpPanel.tsx:590-608`）。
- 外观：(a) 没有选中文件时，这六个按钮显示为禁用的样式；选中文件后恢复。禁用样式在样式表里已经有了（`src/renderer/src/app.css:1153`、`app.css:1180`、`app.css:1955`），不新增样式。这是缺陷本身要求的结果。(b) 用的是已有的空状态，不新增文字。评审里提到的「已断开 / 重新连接」提示属于设计改动，不在这一批。

### 要加的测试

- 新增 `tests/unit/sftp-instances.test.mjs`，像 `tests/unit/runner-settings.test.mjs` 那样先注册 `tests/unit/test-stubs/jsx.mjs`，再导入 `SftpPanel.tsx`，测试 `retargetInstances`：
  - 目标连接还在：原样返回。
  - 目标连接已关闭，还有别的 SSH 连接：切换到新的连接。
  - 目标连接已关闭，没有 SSH 连接：编号变为空。
  - 仅用于文件传输的连接（不跟随 SSH 标签）：不受影响。
- 导入 `SftpPanel.tsx` 需要在 `tests/unit/test-stubs/icons.mjs` 里补上它用到的 15 个图标名（ArrowUp、FolderPlus、Pencil、ArrowRight、ArrowLeft、Upload、Download、Plug、RotateCcw、Folder、FileText、Pause、XCircle、HardDrive、Server），按现有写法每个渲染成一个空的 svg。
- 在 `tests/unit/shell-source.test.mjs` 里加一个用例：`SftpPanel.tsx` 里不再有 `disabled={!localSel}`、`disabled={!remoteSel}`、`disabled={!selected}`。

### 风险与要一起改的地方

- 连接断开时，如果远程编辑器正开着，编辑器会一起关闭（编辑器只在有连接时显示，`SftpPanel.tsx:712`），没有保存的修改会丢失。这与 F-08 相关，需要一并考虑。
- 面板顶部的连接页签会保留，内容变为「未建立连接」。
- 目标切换到另一条连接时，远程路径沿用原来的路径，等新连接的列表载入后才更新。这是现状，不在本条范围。
- 连接断开后，队列里未完成的传输任务怎么处理属于 F-09，不在本条范围。
- FTP 面板（`src/renderer/src/FtpPanel.tsx`）的选中项是单个值（39 行），同样的写法在那里是正确的，不需要改。

## 六、「复制公钥」复制出来的是 `[object Object]`（T-15）

### 现在的做法

- 主进程的 `keysReadPub`（`src/main/keys.ts:176-184`）返回的是 `{ ok, line }` 或者 `{ ok: false, error }`，公钥内容在 `line` 里。
- `src/renderer/src/KeysPanel.tsx:31-37` 的 `copyPub` 把整个返回值转成字符串写进剪贴板，得到的是 `[object Object]`；并且不管成功与否，都把按钮切换成「已复制」的样子。

### 改法

- `KeysPanel.tsx:31-37`：返回值里 `ok` 为真并且 `line` 非空时，把 `line` 写进剪贴板，写入完成之后再把按钮切换成「已复制」的样子（1.5 秒后恢复，与现在相同）；其他情况什么都不做。
- 为了能测试，把这段逻辑抽成一个导出的纯函数 `copyPublicKey(readPub, writeText, name)`，返回是否复制成功（约 8 行）；按钮的处理函数只在它返回成功时切换图标。
- 不改主进程与渲染进程之间的调用，不改外观。

### 要加的测试

- 新增 `tests/unit/keys-copy-pub.test.mjs`，先注册 `tests/unit/test-stubs/jsx.mjs`，再导入 `KeysPanel.tsx`（它用到的图标在 `tests/unit/test-stubs/icons.mjs` 里都已经有了），测试 `copyPublicKey`：
  - 读取成功：写入剪贴板的内容与 `line` 完全一致，返回成功。
  - 读取失败（`ok` 为假）或者 `line` 为空：不写剪贴板，返回失败。
  - 写入剪贴板时出错：返回失败，按钮不应切换成「已复制」。

### 风险与要一起改的地方

- 失败时界面上没有任何提示。面板里现在没有显示失败信息的位置，增加提示属于新增界面，不在这一批。
- 主进程的返回值类型不需要改：渲染进程里的类型跟着预加载层的定义（`src/preload/index.ts:247`），`line` 本来就是可选字段。
- 设备上剪贴板接口是否可用，没有核实。

## 七、没能核实的地方

- 真机上的表现都没有验证，这次只读了代码。包括：SSH 连接失败时现在的实际表现；两个对话框同时出现时的叠放和点击；连接过程中点「取消」之后的实际结果；设备上剪贴板接口是否可用；SSH 标签关闭后文件传输面板的实际状态。
- 测试没有运行，这次不构建、不运行测试。新增测试的写法（直接导入纯 `.ts` 模块；注册 `tests/unit/test-stubs/jsx.mjs` 之后导入 `.tsx`）是按仓库现有测试的做法判断的，没有实际执行过。
- 仓库里的端到端脚本 `tests/e2e/run-e2e.ps1` 查找的还是旧的界面文字（例如菜单项「SSH 连接」、按钮「立即连接」），与现在的界面不一致，不能用来验证这几处。真机验证需要按手工清单进行。
- 行号对应提交 `bcb4179`。之后的提交如果改动了这些文件，需要重新对照。
- 第四节 FTP 的保存时点需要裁决，本文按「保持现状」写。
