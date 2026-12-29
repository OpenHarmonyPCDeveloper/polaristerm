# 界面术语核对：文字清单（附录）

2026-12-22。主文档是 `2026-12-22-ui-terminology-check.md`。本附录列出每个文件抽出的文字条数（第一节）与不用改的文字（第二节），用来核对覆盖面。位置是相对应用仓库根目录的路径加行号（提交 accf0e1）。

## 一、每个文件的条数

### 第 1 组：Runner 工作台与 Runner 设置

| 文件 | 行数 | 抽出的文字 | 不用改 | 建议改写 | 待定 |
|---|---|---|---|---|---|
| src/renderer/src/RunnerWorkspace.tsx | 1123 | 133 | 120 | 13 | 0 |
| src/renderer/src/runnerUi.ts | 775 | 70 | 64 | 6 | 0 |
| src/renderer/src/runnerJob.ts | 230 | 7 | 5 | 2 | 0 |
| src/renderer/src/RunnerSettingsPanel.tsx | 627 | 93 | 84 | 9 | 0 |
| src/renderer/src/RunnerSettings.tsx | 74 | 14 | 13 | 1 | 0 |
| src/renderer/src/RunnerLocations.tsx | 89 | 7 | 6 | 1 | 0 |
| src/renderer/src/RunnerModal.tsx | 48 | 1 | 1 | 0 | 0 |
| src/renderer/src/RunnerConfirm.tsx | 42 | 6 | 5 | 1 | 0 |
| src/main/runner-host.ts | 2133 | 59 | 26 | 33 | 0 |
| src/main/runner-github.ts | 338 | 19 | 15 | 4 | 0 |
| src/main/runner-policy.ts | 166 | 7 | 7 | 0 | 0 |
| src/main/runner-keystore.ts | 233 | 1 | 1 | 0 | 0 |
| src/main/runner-channel.ts | 126 | 0 | 0 | 0 | 0 |
| src/main/runner-jobfile.ts | 155 | 0 | 0 | 0 | 0 |
| src/main/runner-workdir.ts | 32 | 0 | 0 | 0 | 0 |

合计：抽出 417 条，不用改 347 条，建议改写 70 条，待定 0 条。

这一组关于怎样计数、哪些文字没有计入的说明（原样保留）：

合计：抽出 417 条，不用改 347 条，建议改写 62 条，待定 8 条。
数法：同一位置上的一组写法（例如按来源切换的「作业 / 任务」、同一张表里的几个状态词）算 1 条；同一条文字在几处重复出现时只算 1 条，并在清单里注明其它行号。
看过但没有计入的：
- `src/renderer/src/runnerUi.ts:168–174`（`MACH_LABEL`）和 `:336–339`（`githubJobResult`）：全仓库没有别处引用，不会显示。
- `src/main/runner-host.ts:581`、`:592`、`:602`、`:734` 和 `src/main/runner-keystore.ts:164`、`:166`、`:171`、`:173`、`:184`：这些原因只写进 `identityStoreNote`，界面不读它，只出现在「复制诊断」的文本里。
- `src/main/runner-host.ts:659`（内部抛出后被接住）、`:781`、`:785`（发给 Runner 的通道应答）、`:2057–2128`（「复制诊断」写进剪贴板的原文，按以前的改写稿保持原样）。
- `src/main/runner-channel.ts:113`（「不认识的操作」是回给 Runner 的）、`src/main/runner-jobfile.ts`、`src/main/runner-workdir.ts`：没有交给界面的中文。

### 第 2 组：设置窗口、新建连接、对话框与命令面板

| 文件 | 行数 | 抽出的文字 | 不用改 | 建议改写 | 待定 | 移到说明 |
|---|---|---|---|---|---|---|
| src/renderer/src/Settings.tsx | 417 | 110 | 94 | 16 | 0 | 0 |
| src/renderer/src/SshConnect.tsx | 155 | 20 | 17 | 3 | 0 | 0 |
| src/renderer/src/Dialog.tsx | 156 | 3 | 3 | 0 | 0 | 0 |
| src/renderer/src/Ask.tsx | 155 | 9 | 8 | 1 | 0 | 0 |
| src/renderer/src/CommandPalette.tsx | 78 | 2 | 2 | 0 | 0 | 0 |
| src/renderer/src/AcpPermissionDialog.tsx | 57 | 7 | 5 | 2 | 0 | 0 |
| src/renderer/src/acpPermission.ts | 62 | 1 | 1 | 0 | 0 | 0 |
| src/renderer/src/SessionManager.tsx | 257 | 29 | 23 | 6 | 0 | 0 |
| src/renderer/src/copyButton.ts | 89 | 1 | 1 | 0 | 0 | 0 |
| src/renderer/src/connectError.ts | 16 | 9 | 6 | 3 | 0 | 0 |
| src/renderer/src/sshAttempt.ts | 60 | 1 | 1 | 0 | 0 | 0 |
| src/renderer/src/profileDelete.ts | 35 | 4 | 4 | 0 | 0 | 0 |
| src/main/index.ts | 1609 | 5 | 3 | 2 | 0 | 0 |
| src/main/ssh.ts | 1086 | 7 | 5 | 1 | 0 | 1 |
| src/main/keys.ts | 193 | 1 | 1 | 0 | 0 | 0 |
| src/main/vault.ts | 187 | 0 | 0 | 0 | 0 | 0 |
| src/main/ssh-agent.ts | 255 | 0 | 0 | 0 | 0 | 0 |
| src/main/acp.ts | 451 | 1 | 1 | 0 | 0 | 0 |
| src/main/agents.ts | 101 | 2 | 2 | 0 | 0 | 0 |
| src/main/sessions.ts | 251 | 2 | 2 | 0 | 0 | 0 |
| src/main/telnet.ts | 465 | 0 | 0 | 0 | 0 | 0 |
| src/main/diag-export.ts | 122 | 0 | 0 | 0 | 0 | 0 |
| src/main/plugins.ts | 356 | 0 | 0 | 0 | 0 | 0 |

合计：抽出 214 条，不用改 179 条，建议改写 34 条，待定 0 条，移到说明 1 条。

这一组关于怎样计数、哪些文字没有计入的说明（原样保留）：

合计：抽出 214 条，不用改 179 条，建议改写 28 条，待定 7 条。
计数与不计入的说明：
- 同一个位置的几种文字（一个函数的几种返回、按钮的两种状态、几个并列的选项）按 1 条计，在第 5 节的清单里用「／」隔开；界面上原来就连在一起的一句仍照原样写（如「默认 · 中性深灰」）。
- Settings.tsx 第 30–36 行的七个配色方案，名称与说明各算 1 条（14 条）；第 67–78 行的十二个分区名各算 1 条；第 114–116 行的九条快捷键说明各算 1 条。
- 无障碍名称（aria-label）和悬停提示（title）也计入，例如密码输入框的无障碍名称「密码」（src/renderer/src/SshConnect.tsx:81、src/renderer/src/SshConnect.tsx:142）。
- 只有英文、数字的选项名照录在清单里（如字体名、协议名），只按术语核对，结果都是不用改。
- Settings.tsx:183 的 `zsh（推荐）` 没有显示：第 226 行显示的是 `p.v`，`label` 字段没有用到，不计。
- sshAttempt.ts:30 的「连接已取消」不会显示：App.tsx:606 收到这个错误后直接返回，不计。同文件第 53 行的「连接失败」会经 App.tsx:609 显示，计入。
- index.ts:1396–1409 的欢迎语、日期与运行时长（「夜深了，注意休息」「早上好」等）由 TermView.tsx:175 用 `term.write` 写进终端画面，按须知第 2 节「终端画面自身的内容」不计。如果要把它们纳入核对，请告知。
- Settings.tsx:309、Settings.tsx:345 的选项文字只有数字与字母（85%、1K 等），SessionManager.tsx:162 的两个占位地址也只有数字和点，都没有中文，不计。
- src/main 下没有应用菜单或托盘菜单的代码（检索 `buildFromTemplate`、`Tray` 没有结果），本组没有菜单项可查。主进程文件里含中文的行绝大多数是注释；vault.ts、ssh-agent.ts、telnet.ts、diag-export.ts、plugins.ts 没有会显示的中文。

### 第 3 组：主窗口、菜单栏与会话侧栏

| 文件 | 行数 | 抽出的文字 | 不用改 | 建议改写 | 待定 | 移到说明 |
|---|---|---|---|---|---|---|
| src/renderer/src/App.tsx | 1653 | 170 | 142 | 26 | 0 | 2 |
| src/renderer/src/SessionSidebar.tsx | 192 | 16 | 13 | 3 | 0 | 0 |
| src/renderer/src/SplitView.tsx | 189 | 4 | 4 | 0 | 0 | 0 |
| src/renderer/src/TermView.tsx | 439 | 8 | 5 | 3 | 0 | 0 |
| src/renderer/src/main.tsx | 29 | 0 | 0 | 0 | 0 | 0 |
| src/renderer/index.html | 23 | 3 | 3 | 0 | 0 | 0 |
| src/main/pty.ts | 148 | 1 | 0 | 1 | 0 | 0 |
| src/main/db-bridge.ts | 208 | 0 | 0 | 0 | 0 | 0 |

合计：抽出 202 条，不用改 167 条，建议改写 33 条，待定 0 条，移到说明 2 条。

这一组关于怎样计数、哪些文字没有计入的说明（原样保留）：

合计：抽出 202 条，不用改 167 条，建议改写 28 条，待定 7 条。
计数与不计入的说明：
- 同一个位置按状态拼出的几种文字（一个表达式的两种状态、几个并列的选项）按 1 条计，在表格里用「／」隔开；模板里的变量用花括号写出（如 `{n}`、`{host}`）。
- 快捷键提示（`Ctrl+Shift+T` 一类）只有英文和符号，不单独计。
- App.tsx 第 1130–1151 行的命令面板条目、第 1521、1523、1540 行的 Quake 下拉终端文字当前停用（src/renderer/src/App.tsx:30、src/renderer/src/App.tsx:31 两个开关都是 `false`），界面上不显示；代码保留、随时可以恢复，所以照录并核对，清单里不另加标记。
- src/renderer/src/App.tsx:106 菜单项「终端编码」的提示文字「SSH 字符集」不显示：src/renderer/src/App.tsx:198 只为不带子菜单的项显示提示，这一项带子菜单。不计。
- TermView.tsx 第 172–177 行的欢迎横幅（「AI 时代的全协议终端」「核」「内存」等）由 `term.write` 写进终端画面，按须知第 2 节「终端画面自身的内容」不计；要纳入核对请告知。横幅里的问候语出自 src/main/index.ts:1396（不在本组）。
- 状态栏 src/renderer/src/App.tsx:392 显示的重连状态来自主进程（src/main/ssh.ts:976 的 `failed`、src/main/ssh.ts:983 的 `reconnecting`、src/main/ssh.ts:1012 的 `reconnected`），文字显示在 App.tsx，计入本组。状态栏 src/renderer/src/App.tsx:371 里 Runner 徽标后面的状态文字出自 src/renderer/src/RunnerWorkspace.tsx，本组只核对「Runner 」这个前缀。删除档案确认框的正文（src/renderer/src/App.tsx:891 调用的 `deleteProfileBody`）出自 src/renderer/src/profileDelete.ts，第 2 组已核对。
- 密码框、跳板机密码框、确认框、新建连接窗口、设置窗口的文字在 SshConnect.tsx、Ask.tsx、SessionManager.tsx、Settings.tsx 里，由其他组核对。
- 应用菜单栏里没有「开发环境」菜单组：「开发环境」是「工具」组下的一个菜单项（src/renderer/src/App.tsx:111），也是工具条上的一个按钮（src/renderer/src/App.tsx:311）。
- db-bridge.ts 交给插件界面的报错说明都是英文（第 73、119、122、165、175 行），没有中文，不计。pty.ts 里只有第 126 行一句中文会交给界面。
- main.tsx 没有界面文字。

### 第 4 组：文件传输、网络工具、容器与远程桌面

| 文件 | 行数 | 抽出的文字 | 不用改 | 建议改写 | 待定 | 移到说明 |
|---|---|---|---|---|---|---|
| src/renderer/src/SftpPanel.tsx | 780 | 80 | 64 | 16 | 0 | 0 |
| src/renderer/src/FtpPanel.tsx | 290 | 46 | 33 | 13 | 0 | 0 |
| src/renderer/src/FwdPanel.tsx | 217 | 37 | 33 | 4 | 0 | 0 |
| src/renderer/src/Panels.tsx | 592 | 65 | 58 | 7 | 0 | 0 |
| src/renderer/src/SessLogPanel.tsx | 189 | 20 | 15 | 5 | 0 | 0 |
| src/renderer/src/NotesPanel.tsx | 123 | 14 | 14 | 0 | 0 | 0 |
| src/renderer/src/RemoteAccessPanel.tsx | 93 | 18 | 16 | 2 | 0 | 0 |
| src/renderer/src/KeysPanel.tsx | 92 | 11 | 9 | 2 | 0 | 0 |
| src/renderer/src/VncView.tsx | 123 | 23 | 23 | 0 | 0 | 0 |
| src/renderer/src/RdpView.tsx | 114 | 16 | 12 | 3 | 0 | 1 |
| src/renderer/src/HuePanel.tsx | 546 | 99 | 79 | 20 | 0 | 0 |
| src/main/xfer.ts | 478 | 4 | 4 | 0 | 0 | 0 |
| src/main/fwd.ts | 419 | 0 | 0 | 0 | 0 | 0 |
| src/main/nettool.ts | 183 | 0 | 0 | 0 | 0 | 0 |
| src/main/ftp-bridge.ts | 162 | 0 | 0 | 0 | 0 | 0 |
| src/main/remote-access.ts | 561 | 0 | 0 | 0 | 0 | 0 |
| src/main/vnc-bridge.ts | 174 | 0 | 0 | 0 | 0 | 0 |
| src/main/rdp-bridge.ts | 182 | 0 | 0 | 0 | 0 | 0 |
| src/main/hue.ts | 1578 | 60 | 48 | 12 | 0 | 0 |
| src/main/session-log.ts | 149 | 0 | 0 | 0 | 0 | 0 |
| src/main/git-bridge.ts | 177 | 1 | 1 | 0 | 0 | 0 |

合计：抽出 494 条，不用改 409 条，建议改写 84 条，待定 0 条，移到说明 1 条。

这一组关于怎样计数、哪些文字没有计入的说明（原样保留）：

合计：抽出 494 条，不用改 410 条，建议改写 69 条，待定 15 条。
主进程文件的几点说明：
- fwd.ts、nettool.ts、ftp-bridge.ts、vnc-bridge.ts、rdp-bridge.ts、session-log.ts 里的中文全部是代码注释，没有交给界面显示的中文。
- remote-access.ts 第 396、409 行有中文，但它们是写给远程会话终端的输出（欢迎语、空闲超时提示），属于终端画面里的内容，没有计入。其中第 409 行提到「设置 → 远程访问」，如果设置页改名，这一行要跟着改。
- xfer.ts 第 63、66、67、68 行是本地根目录的名称（用户目录、数据目录、缓存、临时）。SftpPanel.tsx 调用 sfxRoots 时只取路径，界面目前不显示这些名称；git-bridge.ts 第 159 行的差异说明也是同样情况（preload 已提供 gitDiffFile，界面目前没有调用）。这两处按「会交给界面的文字」计入条数，并注明界面目前未显示。
- hue.ts 第 872–903 行是写进容器内的欢迎横幅和帮助文件，在容器终端里显示，属于终端画面里的内容，没有计入。其中第 888 行用了「终端标签页」，与术语表的「页签」不一致，一并提醒。

### 第 5 组：开发环境面板与软件中心

| 文件 | 行数 | 抽出的文字 | 不用改 | 建议改写 | 待定 |
|---|---|---|---|---|---|
| src/renderer/src/DevEnvPanel.tsx | 1810 | 225 | 187 | 38 | 0 |
| src/renderer/src/DevEnvEco.tsx | 856 | 138 | 105 | 33 | 0 |
| src/renderer/src/SoftwareCenter.tsx | 75 | 7 | 5 | 2 | 0 |
| src/main/devenv.ts | 1506 | 29 | 20 | 9 | 0 |
| src/main/discovery-seed.ts | 8 | 0 | 0 | 0 | 0 |

合计：抽出 399 条，不用改 317 条，建议改写 82 条，待定 0 条。

这一组关于怎样计数、哪些文字没有计入的说明（原样保留）：

合计：抽出 399 条，不用改 317 条，建议改写 64 条，待定 18 条。
计数与不计入的说明：
- 同一个位置的几种文字（一组页签、一组筛选项、同一条提示的几种情况、按钮的两种状态）按 1 条计，在第 5 节里用「／」隔开；同一个位置上不同元素的文字分开计（例如相邻两行的悬停提示与任务名）。
- DevEnvEco.tsx:123–125 的八个分类名各算 1 条；DevEnvPanel.tsx:247–248 的七个运行时名称各算 1 条；导航里只有英文的语言名各算 1 条。
- 只有英文、数字的文字（Python、Node.js、.zshrc 等）照录，只按术语核对。
- 下面这些文字在源码里，但目前不会显示，没有计入：
  - DevEnvPanel.tsx:976–979（Go 页）：Go 页被功能开关关掉（第 36 行 `ENABLE_GO_RUNTIME = false`），导航里没有这一项（第 853 行）。其中第 976 行「制品仓暂暂未提供 Go」多了一个「暂」字，恢复 Go 页之前应改成「暂未提供」。
  - DevEnvPanel.tsx:551、554、570、571：这四句是软件目录加载失败时的说明，写进了 `catErr`，但整个文件没有任何地方显示 `catErr`（只在第 384 行声明）。其中「软件目录版本较新，请升级应用」是协议要求必须明确报出的情况（第 552 行的注释写明「协议 §3.1：不认识的 manifest 版本须显式报错」），现在用户看不到，只会看到第 1285 行的通用提示。看起来是漏了显示的位置，请开发者确认。
  - DevEnvPanel.tsx:1058「探测中」：第 987 行在运行时状态还没取到时已经提前返回，这一处走不到；同类状态在第 1370 行显示为「检测中」。
  - DevEnvPanel.tsx:1400 里的「brew 已装」：按第 1318–1321 行的判断，能显示这一行时 `brewCh` 一定为假，实际只会显示「系统已带」。
  - DevEnvPanel.tsx:1296「（本地安装记录）」：只用来做搜索过滤，列表行里不显示。
  - DevEnvPanel.tsx:49–58（pip、npm 源的预设名单）：只在发现文档完全取不到、连内置快照也损坏时才显示（第 1117–1119、1161–1163 行）。预设名单第 49 行的「OHPCD社区源」中间少了空格，如果保留这份备用名单，建议一并改成「OHPCD 社区源」。
  - DevEnvPanel.tsx:44–45 对照表里的「npm 官方」「OHPCD Conan 源」「Harmonybrew」：对照表只用来给 pip 源和 npm 源取名称，内置快照里没有 `npm-official` 这个源，另外两个是 Conan 和 Harmonybrew 的源，这三个名称没有显示的位置。
  - src/main/devenv.ts:1055「已取消」：取消任务时界面先清掉了任务卡片（DevEnvPanel.tsx:503–510），这一句到不了界面。
- DevEnvEco.tsx:77–90 的折叠容器 `EcoFold` 没有任何地方使用（DevEnvPanel.tsx:16 只是导入），它自己没有文字。
- DevEnvEco.tsx:645 的「暂时无法获取列表：{err}」里，`err` 可能是主进程返回的英文代码（src/main/devenv.ts:1220–1222 的 `bad-url`、`scheme-denied`、`host-denied`），用户会看到「暂时无法获取列表：host-denied」。这些不是中文字符串，没有计入，建议改成中文说明。
- src/main/discovery-seed.ts 只有注释里有中文（第 1–6 行），第 8 行是平台返回的数据，没有交给界面显示的文字。
- 线上的发现文档可能与内置快照（src/main/discovery-seed.ts:8，2026-11-05 的版本）不同，3.12 第 7 条里列出的英文 id 以内置快照为准。

## 二、不用改的文字清单

### 第 1 组：Runner 工作台与 Runner 设置

| 位置 | 文字 |
|---|---|
| 位置 | 文字 |
| src/renderer/src/RunnerWorkspace.tsx:35 | 页签：输出 · 事件 · 日志 · 设置 |
| src/renderer/src/RunnerWorkspace.tsx:78 | 任务失败 / 作业失败 / 作业失败：…（按来源） |
| src/renderer/src/RunnerWorkspace.tsx:85 | 配置错误：… |
| src/renderer/src/RunnerWorkspace.tsx:85 | 按钮：修改设置 |
| src/renderer/src/RunnerWorkspace.tsx:87 | GitHub 已拒绝当前登记：…。请移除登记后，使用新的登记令牌重新登记 |
| src/renderer/src/RunnerWorkspace.tsx:87 | 按钮：打开设置 |
| src/renderer/src/RunnerWorkspace.tsx:95 | 等待注册票据：…（带原因时） |
| src/renderer/src/RunnerWorkspace.tsx:95 | 等待注册票据 · 录入后自动登记（:1052 同） |
| src/renderer/src/RunnerWorkspace.tsx:95 | 按钮：录入票据（src/renderer/src/RunnerSettingsPanel.tsx:249、:269 同） |
| src/renderer/src/RunnerWorkspace.tsx:96 | 注册票据无效或已过期，请重新录入（src/renderer/src/RunnerSettingsPanel.tsx:253 同） |
| src/renderer/src/RunnerWorkspace.tsx:96 | 按钮：重新录入（src/renderer/src/RunnerSettingsPanel.tsx:255、:263 同） |
| src/renderer/src/RunnerWorkspace.tsx:99 | 身份通道已断开，正在重启 Runner |
| src/renderer/src/RunnerWorkspace.tsx:102 | 步骤「…」未在系统调用过滤下运行（任务 …）。重启 Runner 后不再提示 |
| src/renderer/src/RunnerWorkspace.tsx:108–110 | 图标的 aria-label：成功 / 失败 / 已取消 |
| src/renderer/src/RunnerWorkspace.tsx:150 | 执行中（:174、:895 同） |
| src/renderer/src/RunnerWorkspace.tsx:152 | aria-label：最近运行 |
| src/renderer/src/RunnerWorkspace.tsx:155 | 最近运行 |
| src/renderer/src/RunnerWorkspace.tsx:170 | 表头：结论 · 运行 · 工作流 / 作业 · 开始 · 用时 |
| src/renderer/src/RunnerWorkspace.tsx:177 | aria-label：在输出区显示 … 的输出 |
| src/renderer/src/RunnerWorkspace.tsx:220 | title：更多 |
| src/renderer/src/RunnerWorkspace.tsx:253 | {n} 秒 |
| src/renderer/src/RunnerWorkspace.tsx:292 | · 用时 … |
| src/renderer/src/RunnerWorkspace.tsx:322 | 没有匹配的行 |
| src/renderer/src/RunnerWorkspace.tsx:322 | 已清屏 · 仅清除显示，新输出将显示在这里 |
| src/renderer/src/RunnerWorkspace.tsx:328 | {n} 行新内容 |
| src/renderer/src/RunnerWorkspace.tsx:328 | 回到最新 |
| src/renderer/src/RunnerWorkspace.tsx:439 | 输出已复制 |
| src/renderer/src/RunnerWorkspace.tsx:439 | 复制失败（:455、:781 同） |
| src/renderer/src/RunnerWorkspace.tsx:453 | 输出已保存 |
| src/renderer/src/RunnerWorkspace.tsx:455 | 保存失败 |
| src/renderer/src/RunnerWorkspace.tsx:475 | aria-label 与 placeholder：查找（Ctrl+F） |
| src/renderer/src/RunnerWorkspace.tsx:476 | {matches} 行 |
| src/renderer/src/RunnerWorkspace.tsx:481 | aria-label：查找 · title：查找（Ctrl+F） |
| src/renderer/src/RunnerWorkspace.tsx:482 | title：自动滚动到最新输出 · 按钮：跟随 |
| src/renderer/src/RunnerWorkspace.tsx:483 | aria-label 与 title：复制输出 |
| src/renderer/src/RunnerWorkspace.tsx:484 | aria-label：清屏 · title：清屏（不影响记录） |
| src/renderer/src/RunnerWorkspace.tsx:485 | aria-label 与 title：保存到文件 |
| src/renderer/src/RunnerWorkspace.tsx:651 | （空） |
| src/renderer/src/RunnerWorkspace.tsx:652 | （读取失败） |
| src/renderer/src/RunnerWorkspace.tsx:721 | 暂无输出（:724 同） |
| src/renderer/src/RunnerWorkspace.tsx:722 | 正在读取输出… |
| src/renderer/src/RunnerWorkspace.tsx:723 | 该运行的输出未被记录（仅保留最近 20 个任务、7 天内的记录） |
| src/renderer/src/RunnerWorkspace.tsx:737 | 定位到失败步骤 |
| src/renderer/src/RunnerWorkspace.tsx:764 | 已启动 |
| src/renderer/src/RunnerWorkspace.tsx:764 | 已停止（不再自动重启） |
| src/renderer/src/RunnerWorkspace.tsx:764 | 已重启 |
| src/renderer/src/RunnerWorkspace.tsx:764 | 操作失败（:765、:773、:774 同） |
| src/renderer/src/RunnerWorkspace.tsx:773 | 已启用 · Runner 启动中 |
| src/renderer/src/RunnerWorkspace.tsx:780 | 诊断信息已复制 |
| src/renderer/src/RunnerWorkspace.tsx:782 | 诊断信息不可用 |
| src/renderer/src/RunnerWorkspace.tsx:786 | 无法在此设备上打开日志目录（:787 同） |
| src/renderer/src/RunnerWorkspace.tsx:821 | 操作系统 |
| src/renderer/src/RunnerWorkspace.tsx:821 | （0.0.3 起为 HarmonyOS） |
| src/renderer/src/RunnerWorkspace.tsx:825 | （GitHub 上的标签在重新登记后更新） |
| src/renderer/src/RunnerWorkspace.tsx:828 | Runner 名称（GitHub 来源时的栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:829 | 自定义标签 / 能力（按来源） |
| src/renderer/src/RunnerWorkspace.tsx:830 | ohpcd（默认） |
| src/renderer/src/RunnerWorkspace.tsx:830 | · 登记时另带 self-hosted、{os}、ARM64 |
| src/renderer/src/RunnerWorkspace.tsx:833 | 隔离（栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:834 | 并发（栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:837 | 工位令牌（栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:837 | 应用数据目录里的文件 |
| src/renderer/src/RunnerWorkspace.tsx:842 | 清理（栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:853 | 遗留目录（栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:855 | 目录删除失败，已移至别处，可手动删除 |
| src/renderer/src/RunnerWorkspace.tsx:867 | 打开 |
| src/renderer/src/RunnerWorkspace.tsx:870 | 来源 · GitHub / 控制面 |
| src/renderer/src/RunnerWorkspace.tsx:871 | 仓库 / 控制面（栏目名，按来源） |
| src/renderer/src/RunnerWorkspace.tsx:872 | 工作流 |
| src/renderer/src/RunnerWorkspace.tsx:873 | 作业 / 任务（栏目名，按来源） |
| src/renderer/src/RunnerWorkspace.tsx:874 | 运行 / （第 n 次） |
| src/renderer/src/RunnerWorkspace.tsx:875 | 触发 |
| src/renderer/src/RunnerWorkspace.tsx:877 | 提交 |
| src/renderer/src/RunnerWorkspace.tsx:879 | 开始 |
| src/renderer/src/RunnerWorkspace.tsx:880 | 已运行 / 结果 |
| src/renderer/src/RunnerWorkspace.tsx:884 | 步骤 |
| src/renderer/src/RunnerWorkspace.tsx:890 | title：未开始 / 跳转到该步骤的输出 |
| src/renderer/src/RunnerWorkspace.tsx:891 | aria-label：步骤 n 名称（未开始） |
| src/renderer/src/RunnerWorkspace.tsx:893 | aria-label：进行中 |
| src/renderer/src/RunnerWorkspace.tsx:901 | 当前 Runner 版本未报告步骤 / 内嵌 Runner 不提供步骤进度 |
| src/renderer/src/RunnerWorkspace.tsx:905 | 工位（标题） |
| src/renderer/src/RunnerWorkspace.tsx:910 | 位置（标题） |
| src/renderer/src/RunnerWorkspace.tsx:918 | aria-label：Runner 工作台 |
| src/renderer/src/RunnerWorkspace.tsx:924 | Runner（标题） |
| src/renderer/src/RunnerWorkspace.tsx:930 | 此工位 · 尚未配置任务来源 · GitHub / 控制面 · （未配置控制面地址） |
| src/renderer/src/RunnerWorkspace.tsx:937 | title：停止（不再自动重启）· 按钮：停止 |
| src/renderer/src/RunnerWorkspace.tsx:938 | title：重启 Runner · 按钮：重启 |
| src/renderer/src/RunnerWorkspace.tsx:939 | 按钮：启动 |
| src/renderer/src/RunnerWorkspace.tsx:941 | aria-label：更多操作 |
| src/renderer/src/RunnerWorkspace.tsx:942 | 菜单：复制诊断（:1113 的按钮同） |
| src/renderer/src/RunnerWorkspace.tsx:943 | 菜单：刷新状态 |
| src/renderer/src/RunnerWorkspace.tsx:944 | 菜单：查看 Runner 日志 |
| src/renderer/src/RunnerWorkspace.tsx:945 | 菜单：在 GitHub 查看运行记录 |
| src/renderer/src/RunnerWorkspace.tsx:958 | 步骤 n/total · 正在执行 {name} / 正在执行 |
| src/renderer/src/RunnerWorkspace.tsx:959 | 选中的运行 / 上一次作业 / 上一次任务 · 步骤「…」失败 |
| src/renderer/src/RunnerWorkspace.tsx:963 | 按钮：回到当前作业（「作业」要不要按来源改成「任务」见 3.11 第 T3 条） |
| src/renderer/src/RunnerWorkspace.tsx:965 | 已运行 … / 用时 … |
| src/renderer/src/RunnerWorkspace.tsx:990 | aria-label：输出区视图 |
| src/renderer/src/RunnerWorkspace.tsx:999 | （有未保存的更改） |
| src/renderer/src/RunnerWorkspace.tsx:1009 | aria-label：显示或隐藏右侧栏 · title：右侧栏 |
| src/renderer/src/RunnerWorkspace.tsx:1016 | 正在读取状态 |
| src/renderer/src/RunnerWorkspace.tsx:1018 | Runner 不可用 |
| src/renderer/src/RunnerWorkspace.tsx:1019 | 此设备不支持内嵌 Runner |
| src/renderer/src/RunnerWorkspace.tsx:1031 | Runner 未启用 |
| src/renderer/src/RunnerWorkspace.tsx:1033 | 按钮：启用 Runner |
| src/renderer/src/RunnerWorkspace.tsx:1036 | Runner 多次无响应，已停止 |
| src/renderer/src/RunnerWorkspace.tsx:1038 | 遗留的作业进程与目录将在下次启动时清理。 |
| src/renderer/src/RunnerWorkspace.tsx:1039 | 按钮：启动 Runner（:1045 同） |
| src/renderer/src/RunnerWorkspace.tsx:1042 | Runner 已停止 |
| src/renderer/src/RunnerWorkspace.tsx:1043 | 上次退出：… · 重启 n 次 |
| src/renderer/src/RunnerWorkspace.tsx:1044 | 重启应用后仍保持停止，点击「启动 Runner」恢复运行。 |
| src/renderer/src/RunnerWorkspace.tsx:1049 | 当前 Runner 版本 x 不提供实时输出 / 当前 Runner 版本未知，不提供实时输出 |
| src/renderer/src/RunnerWorkspace.tsx:1052 | 任务输出将显示在这里 |
| src/renderer/src/RunnerWorkspace.tsx:1062 | 读取中… |
| src/renderer/src/RunnerWorkspace.tsx:1063 | （仅显示最后 400 行） |
| src/renderer/src/RunnerWorkspace.tsx:1087 | aria-label：收起右侧栏 · title：收起 |
| src/renderer/src/RunnerWorkspace.tsx:1104 | 版本（栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:1105 | 上次事件（栏目名） |
| src/renderer/src/RunnerWorkspace.tsx:1106 | 重启 · 次（栏目名与单位） |
| src/renderer/src/RunnerWorkspace.tsx:1107 | 最近退出（栏目名） |
| src/renderer/src/runnerUi.ts:118 | 已取消：控制面地址没有改，原登记保留 |
| src/renderer/src/runnerUi.ts:188 | 基础隔离（degraded） |
| src/renderer/src/runnerUi.ts:189 | 基础隔离（workspace） |
| src/renderer/src/runnerUi.ts:190 | 内核级隔离（strong） |
| src/renderer/src/runnerUi.ts:206 | 明文连接（本机回环）· 控制面地址、注册票据与工位令牌以明文传输 |
| src/renderer/src/runnerUi.ts:208 | 明文连接 · 控制面地址、注册票据与工位令牌以明文传输 |
| src/renderer/src/runnerUi.ts:209 | 控制面地址为 http 且不在本机，Runner 无法启动。确需使用时，请开启「允许明文连接」。 |
| src/renderer/src/runnerUi.ts:227 | —（没有退出记录时） |
| src/renderer/src/runnerUi.ts:228 | 无响应，已被应用结束 |
| src/renderer/src/runnerUi.ts:229 | 退出码 n |
| src/renderer/src/runnerUi.ts:230 | 停止超时，已被应用结束 |
| src/renderer/src/runnerUi.ts:231 | 异常终止（信号名） |
| src/renderer/src/runnerUi.ts:232 | 未能启动 |
| src/renderer/src/runnerUi.ts:243 | n 分钟 / h 小时 m 分钟 |
| src/renderer/src/runnerUi.ts:253 | …起，不到 1 分钟 / 已持续 … |
| src/renderer/src/runnerUi.ts:287 | …起，不到 1 分钟 / 已持续 …（GitHub 的同一写法） |
| src/renderer/src/runnerUi.ts:294 | 无法连接 GitHub（…）· 暂停领取作业，作业结果暂无法上报，正在自动重连 |
| src/renderer/src/runnerUi.ts:300 | Runner 已 n 秒无响应，正在重启（第 k 次） |
| src/renderer/src/runnerUi.ts:301 | Runner 已 n 秒无响应，即将重启（第 k 次）/ 即将停止，不再自动重启 |
| src/renderer/src/runnerUi.ts:307 | 已保存 · Runner 未启用 |
| src/renderer/src/runnerUi.ts:308 | 已保存 · Runner 保持停止 |
| src/renderer/src/runnerUi.ts:309 | 已保存 · 登记后启动 |
| src/renderer/src/runnerUi.ts:309 | 已保存 · Runner 已重启 |
| src/renderer/src/runnerUi.ts:314 | 有未保存的更改 · 保存后重启 Runner / 有未保存的更改 · Runner 未启用 |
| src/renderer/src/runnerUi.ts:319 | n 分钟内无响应 c 次，已停止自动重启。 |
| src/renderer/src/runnerUi.ts:332 | 成功 / 成功（有警告）/ 失败 / 已取消 / 已跳过 / 已放弃 |
| src/renderer/src/runnerUi.ts:450 | 作业未正常结束，结果可能未上报 |
| src/renderer/src/runnerUi.ts:458–461 | h 小时 / m 分 / s 秒 / 0 秒 |
| src/renderer/src/runnerUi.ts:478 | n 秒无响应 / 长时间无响应，已重启（第 n 次）/ 不再自动重启 |
| src/renderer/src/runnerUi.ts:481 | 无法连接控制面（已失败 n 次） |
| src/renderer/src/runnerUi.ts:482 | 已恢复（中断 …） |
| src/renderer/src/runnerUi.ts:483 | 目录删除失败 |
| src/renderer/src/runnerUi.ts:485 | 重试 3 次仍未删除（…），目录已移至 …，可手动删除 |
| src/renderer/src/runnerUi.ts:486 | 已忽略 |
| src/renderer/src/runnerUi.ts:487 | 无法连接 GitHub（已失败 n 次） |
| src/renderer/src/runnerUi.ts:488 | GitHub 已恢复（中断 …） |
| src/renderer/src/runnerUi.ts:491 | 结果未上报（作业…） |
| src/renderer/src/runnerUi.ts:503 | 目录删除失败 |
| src/renderer/src/runnerUi.ts:557 | 状态不可用 |
| src/renderer/src/runnerUi.ts:560–578 | 状态标签：不可用 · 未启用 · 等待票据 · 票据无效 · 正在登记 · 等待任务 · 执行任务中 · 等待重启 · 启动中 · 已停止 · 无响应 · 多次无响应 · 配置错误 · 无法连接控制面 · 未登记 · 无法连接 GitHub · 执行作业中 · 等待作业 · 登记失效 |
| src/renderer/src/runnerUi.ts:592 | 成功 / 失败 / 超时 / 已取消 |
| src/renderer/src/runnerUi.ts:594 | 任务未完成 |
| src/renderer/src/runnerUi.ts:594 | 结果未上报 |
| src/renderer/src/runnerUi.ts:594 | 任务交还控制面 |
| src/renderer/src/runnerUi.ts:607–615 | 已取消 / 成功 / 失败 / … · 结果未上报 / 结果未上报 |
| src/renderer/src/runnerUi.ts:631 | 任务 xxxxxxxx / 任务 |
| src/renderer/src/runnerUi.ts:704 | 步骤 n |
| src/renderer/src/runnerUi.ts:741 | 启动 |
| src/renderer/src/runnerUi.ts:741 | 登记成功 |
| src/renderer/src/runnerUi.ts:741 | Runner 就绪 |
| src/renderer/src/runnerUi.ts:742 | 已领取作业（GitHub 来源） |
| src/renderer/src/runnerUi.ts:742 | 任务结束 / 作业结束 |
| src/renderer/src/runnerUi.ts:743 | 已停止 |
| src/renderer/src/runnerUi.ts:743 | 工位令牌已续期 |
| src/renderer/src/runnerUi.ts:744 | 无法连接控制面 |
| src/renderer/src/runnerUi.ts:744 | 控制面已恢复 |
| src/renderer/src/runnerUi.ts:745 | 无法连接 GitHub |
| src/renderer/src/runnerUi.ts:745 | GitHub 已恢复 |
| src/renderer/src/runnerUi.ts:746 | 控制面重复下发任务 |
| src/renderer/src/runnerUi.ts:747 | 步骤未在系统调用过滤下运行 |
| src/renderer/src/runnerUi.ts:748 | 登记失效 |
| src/renderer/src/runnerUi.ts:748 | 身份通道断开 |
| src/renderer/src/runnerUi.ts:750 | 目录删除失败，已移至别处 |
| src/renderer/src/runnerUi.ts:751 | Runner 无响应 |
| src/renderer/src/runnerJob.ts:53 | 结论：成功 / 失败 / 已取消 / 超时 / 已跳过 |
| src/renderer/src/runnerJob.ts:65 | 步骤 n |
| src/renderer/src/runnerJob.ts:168 | 步骤 n |
| src/renderer/src/runnerJob.ts:217 | 任务 xxxxxxxx |
| src/renderer/src/runnerJob.ts:227 | 未记录到结束 |
| src/renderer/src/RunnerSettingsPanel.tsx:43 | 请填写仓库地址 |
| src/renderer/src/RunnerSettingsPanel.tsx:44 | 请填写控制面地址 |
| src/renderer/src/RunnerSettingsPanel.tsx:46 | 并发数须为 1–16 |
| src/renderer/src/RunnerSettingsPanel.tsx:136 | 控制面签发的一次性票据，录入后自动登记；登记成功后由 Runner 删除。内容不回显、不保存 |
| src/renderer/src/RunnerSettingsPanel.tsx:141 | 任务来源（栏目名） |
| src/renderer/src/RunnerSettingsPanel.tsx:142 | 同一时间仅使用一种来源，保存后生效。 |
| src/renderer/src/RunnerSettingsPanel.tsx:143 | 来源（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:144 | aria-label：任务来源 |
| src/renderer/src/RunnerSettingsPanel.tsx:145 | 控制面 |
| src/renderer/src/RunnerSettingsPanel.tsx:146 | GitHub 仓库 |
| src/renderer/src/RunnerSettingsPanel.tsx:153 | GitHub 仓库（栏目名） |
| src/renderer/src/RunnerSettingsPanel.tsx:154 | 此工位作为该仓库的自托管 Runner 领取作业，工作流通过 runs-on 选用。 |
| src/renderer/src/RunnerSettingsPanel.tsx:155 | 仓库（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:156 | 已登记后，仓库、Runner 名称与标签不可修改；如需更改，请先移除登记。 |
| src/renderer/src/RunnerSettingsPanel.tsx:159 | placeholder：https://github.com/<所有者>/<仓库> |
| src/renderer/src/RunnerSettingsPanel.tsx:161 | Runner 名称 |
| src/renderer/src/RunnerSettingsPanel.tsx:161 | 在同一仓库内唯一 |
| src/renderer/src/RunnerSettingsPanel.tsx:166 | 标签（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:167 | 逗号分隔，留空则使用 ohpcd；系统标签与架构标签由 Runner 自动添加 |
| src/renderer/src/RunnerSettingsPanel.tsx:170 | placeholder：ohpcd |
| src/renderer/src/RunnerSettingsPanel.tsx:172 | 登记（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:173 | 再次点击确认：将删除本机登记，并取消正在执行的作业 |
| src/renderer/src/RunnerSettingsPanel.tsx:173 | 移除后，还需在 GitHub 仓库的 Settings → Actions → Runners 中删除该 Runner |
| src/renderer/src/RunnerSettingsPanel.tsx:177 | 已登记（:260 同） |
| src/renderer/src/RunnerSettingsPanel.tsx:180 | 确认移除 / 移除登记 |
| src/renderer/src/RunnerSettingsPanel.tsx:185 | 尚未登记 · 登记后启动 |
| src/renderer/src/RunnerSettingsPanel.tsx:187 | title：登记使用已保存的仓库地址与 Runner 名称；有未保存的更改时，请先保存 |
| src/renderer/src/RunnerSettingsPanel.tsx:188 | 按钮：登记 |
| src/renderer/src/RunnerSettingsPanel.tsx:196 | 控制面（栏目名） |
| src/renderer/src/RunnerSettingsPanel.tsx:198 | 控制面地址（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:202 | placeholder：https://…/runner-api |
| src/renderer/src/RunnerSettingsPanel.tsx:204 | 明文连接（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:204 | 仅在隔离网络中确有必要时开启；开启后，控制面地址、注册票据与工位令牌将以明文传输。 |
| src/renderer/src/RunnerSettingsPanel.tsx:205 | 允许明文连接 |
| src/renderer/src/RunnerSettingsPanel.tsx:208 | 用于登记的主机名，如 polaris-1897 |
| src/renderer/src/RunnerSettingsPanel.tsx:211 | placeholder：polaris-<设备号> |
| src/renderer/src/RunnerSettingsPanel.tsx:213 | 工位能力 |
| src/renderer/src/RunnerSettingsPanel.tsx:226 | aria-label：自定义能力 · placeholder：自定义… |
| src/renderer/src/RunnerSettingsPanel.tsx:230 | aria-label 与 title：添加自定义能力 |
| src/renderer/src/RunnerSettingsPanel.tsx:234 | 任务类型 |
| src/renderer/src/RunnerSettingsPanel.tsx:234 | 逗号分隔，留空表示不限 |
| src/renderer/src/RunnerSettingsPanel.tsx:237 | placeholder：ci.job, ci.actions |
| src/renderer/src/RunnerSettingsPanel.tsx:239 | 并发（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:240 | 1–16，此设备同时执行的任务数 |
| src/renderer/src/RunnerSettingsPanel.tsx:244 | 注册票据（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:247 | 等待注册票据 · 录入后自动登记 |
| src/renderer/src/RunnerSettingsPanel.tsx:256 | 按钮：清除 · title：删除被拒绝的票据文件 |
| src/renderer/src/RunnerSettingsPanel.tsx:261 | · 工位令牌自动续期 |
| src/renderer/src/RunnerSettingsPanel.tsx:267 | 尚未登记 |
| src/renderer/src/RunnerSettingsPanel.tsx:277 | 运行（栏目名） |
| src/renderer/src/RunnerSettingsPanel.tsx:278 | 启用（字段名） |
| src/renderer/src/RunnerSettingsPanel.tsx:279 | 关闭窗口后应用与 Runner 继续运行。要结束 Runner，请退出应用或点「停止」。 |
| src/renderer/src/RunnerSettingsPanel.tsx:280 | 在 PolarisTerm 中运行 Runner |
| src/renderer/src/RunnerSettingsPanel.tsx:340 | 带「＋」的是根据此设备已安装的工具链（…）推荐的能力，不会自动勾选 |
| src/renderer/src/RunnerSettingsPanel.tsx:341 | 仅勾选此设备已安装对应工具的能力，否则任务将执行失败 |
| src/renderer/src/RunnerSettingsPanel.tsx:382 | 未保存：… |
| src/renderer/src/RunnerSettingsPanel.tsx:392 | 保存中…（:495 同） |
| src/renderer/src/RunnerSettingsPanel.tsx:405 | 保存失败（:416「未保存：保存失败」同） |
| src/renderer/src/RunnerSettingsPanel.tsx:412 | 已保存 · 控制面已更换，原登记将在下次启动时清除。请录入新控制面签发的注册票据并重新登记 |
| src/renderer/src/RunnerSettingsPanel.tsx:436 | 无法登记：… |
| src/renderer/src/RunnerSettingsPanel.tsx:451 | 已移除本机登记（…）。还需在 GitHub 仓库的 Settings → Actions → Runners 中删除该 Runner |
| src/renderer/src/RunnerSettingsPanel.tsx:452 | 移除登记失败（:453 同） |
| src/renderer/src/RunnerSettingsPanel.tsx:459 | 票据已清除 |
| src/renderer/src/RunnerSettingsPanel.tsx:459 | 清除失败（:460 同） |
| src/renderer/src/RunnerSettingsPanel.tsx:471 | aria-label：Runner 设置 |
| src/renderer/src/RunnerSettingsPanel.tsx:483 | 位置（栏目名） |
| src/renderer/src/RunnerSettingsPanel.tsx:493 | 放弃更改 |
| src/renderer/src/RunnerSettingsPanel.tsx:495 | 按钮：保存 |
| src/renderer/src/RunnerSettingsPanel.tsx:525 | 登记 GitHub Runner（对话框标题） |
| src/renderer/src/RunnerSettingsPanel.tsx:527 | Runner 名称：… |
| src/renderer/src/RunnerSettingsPanel.tsx:530 | 粘贴到这里之后只用于这一次登记：立即删除，不保存、不回显、不写进运行记录。 |
| src/renderer/src/RunnerSettingsPanel.tsx:547 | 录入注册票据（对话框标题） |
| src/renderer/src/RunnerSettingsPanel.tsx:549 | 粘贴控制面签发的注册票据。录入后仅显示「已录入」与时间，不回显内容；登记成功后由 Runner 删除。 |
| src/renderer/src/RunnerSettingsPanel.tsx:570 | aria-label：登记令牌 |
| src/renderer/src/RunnerSettingsPanel.tsx:571 | placeholder：粘贴登记令牌 |
| src/renderer/src/RunnerSettingsPanel.tsx:577 | 按钮：取消 · 点按后的提示：已取消（:614 同） |
| src/renderer/src/RunnerSettingsPanel.tsx:583 | 登记失败，请使用新的登记令牌重试（:586 同） |
| src/renderer/src/RunnerSettingsPanel.tsx:585 | 已登记为 … · Runner 启动中 / 已登记 · Runner 启动中 |
| src/renderer/src/RunnerSettingsPanel.tsx:587 | 登记中… / 按钮：登记 |
| src/renderer/src/RunnerSettingsPanel.tsx:607 | aria-label：注册票据 |
| src/renderer/src/RunnerSettingsPanel.tsx:608 | placeholder：粘贴注册票据 |
| src/renderer/src/RunnerSettingsPanel.tsx:619 | 录入失败（:622 同） |
| src/renderer/src/RunnerSettingsPanel.tsx:621 | 已录入，正在登记… |
| src/renderer/src/RunnerSettingsPanel.tsx:623 | 录入中… / 按钮：录入 |
| src/renderer/src/RunnerSettings.tsx:27 | 正在读取状态… |
| src/renderer/src/RunnerSettings.tsx:30 | 已登记为「…」，正在执行「…」 |
| src/renderer/src/RunnerSettings.tsx:31 | 尚未登记 · 登记后启动 |
| src/renderer/src/RunnerSettings.tsx:33 | 已配置控制面地址，尚未登记 / 尚未配置控制面地址 |
| src/renderer/src/RunnerSettings.tsx:42 | 状态（栏目名） |
| src/renderer/src/RunnerSettings.tsx:42 | 内嵌的 OHPCD Runner，状态、输出、事件与日志见 Runner 页签 |
| src/renderer/src/RunnerSettings.tsx:49 | 版本与工位（栏目名） |
| src/renderer/src/RunnerSettings.tsx:59 | 最近一次运行（栏目名） |
| src/renderer/src/RunnerSettings.tsx:62 | · 重启 n 次 |
| src/renderer/src/RunnerSettings.tsx:66 | 工作台（栏目名） |
| src/renderer/src/RunnerSettings.tsx:66 | 打开 Runner 页签，查看当前作业、输出、事件、日志与设置 |
| src/renderer/src/RunnerSettings.tsx:68 | 按钮：打开 Runner 工作台 |
| src/renderer/src/RunnerSettings.tsx:69 | Runner 设置 |
| src/renderer/src/RunnerLocations.tsx:10 | 配置、登记记录、凭据与日志 |
| src/renderer/src/RunnerLocations.tsx:14 | 应用数据目录 · 主目录不可写，暂用此位置 |
| src/renderer/src/RunnerLocations.tsx:15 | 用户主目录 / 应用数据目录 |
| src/renderer/src/RunnerLocations.tsx:21 | 作业在用户主目录下的工作目录中检出、编译、测试，可使用主目录中的工具链；配置、登记记录、凭据与日志保存在应用数据目录。 |
| src/renderer/src/RunnerLocations.tsx:22 | 作业在自身工作目录中检出、编译、测试；配置、登记记录、凭据与日志保存在应用数据目录。 |
| src/renderer/src/RunnerLocations.tsx:31 | aria-label：复制…的路径 · title：复制路径 |
| src/renderer/src/RunnerModal.tsx:41 | aria-label：关闭 |
| src/renderer/src/RunnerConfirm.tsx:16 | 更换控制面（对话框标题） |
| src/renderer/src/RunnerConfirm.tsx:23 | 当前地址 / （未记录） |
| src/renderer/src/RunnerConfirm.tsx:24 | 新地址 |
| src/renderer/src/RunnerConfirm.tsx:28 | 取消 |
| src/renderer/src/RunnerConfirm.tsx:29 | 确认更换 |
| src/main/runner-host.ts:821 | 内嵌的 ohpcd-runner 在安装目录里，但应用没有权限访问（…） |
| src/main/runner-host.ts:824 | 内嵌的 ohpcd-runner 不在 bundle 里（:1038、:1427、:1471、:1657 是带路径或不带路径的同一句） |
| src/main/runner-host.ts:861 | 见日志 |
| src/main/runner-host.ts:863 | ；不经检查直接运行它，系统也拒绝（…） |
| src/main/runner-host.ts:1040 | Runner 未启用 |
| src/main/runner-host.ts:1041 | Runner 已停止 |
| src/main/runner-host.ts:1042 | Runner 多次无响应，已停止 |
| src/main/runner-host.ts:1260 | Runner 以配置错误退出（退出码 4），详见日志（:1401 同一写法） |
| src/main/runner-host.ts:1408 | GitHub 不再接受这个 runner 的登记 |
| src/main/runner-host.ts:1421 | 正在登记，请稍候 |
| src/main/runner-host.ts:1424 | 先把任务来源选为「GitHub 仓库」并保存配置 |
| src/main/runner-host.ts:1645 | 。Runner 的说明：… |
| src/main/runner-host.ts:1649 | 控制面地址已从 … 改为 …，原登记已清除，需要用新控制面签发的票据重新登记 |
| src/main/runner-host.ts:1860 | 并发数是 1–16 的整数 |
| src/main/runner-host.ts:1873 | 任务来源只能是「控制面」或「GitHub 仓库」 |
| src/main/runner-host.ts:1893 | 启用前要先填控制面地址 |
| src/main/runner-host.ts:1901 | 控制面地址与原登记所在的地址不同 |
| src/main/runner-host.ts:1914 | 写 config.json 失败：… |
| src/main/runner-host.ts:1943 | 「…」只能用字母数字开头，含点、下划线、连字符 |
| src/main/runner-host.ts:1945 | 最多 n 项 |
| src/main/runner-host.ts:1952 | 票据必须是文本 |
| src/main/runner-host.ts:1954 | 票据内容为空——粘贴后再录入 |
| src/main/runner-host.ts:1955 | 票据内容过长 |
| src/main/runner-host.ts:1979 | 写票据文件失败：… |
| src/main/runner-host.ts:1994 | 清除票据失败：… |
| src/main/runner-host.ts:1828、:1833、:1837、:1865、:1869、:1923、:1937、:1940 | 只有程序出错时才会出现的参数校验说明（参数不是对象 · enabled 必须是布尔值 · 控制面地址必须是字符串 · 日志级别不合法 · allowInsecureHttp 必须是布尔值 · GitHub 设置必须是对象… · 该字段必须是字符串数组） |
| src/main/runner-github.ts:60 | 仓库地址过长 |
| src/main/runner-github.ts:61 | 仓库地址里不能有空格或控制字符 |
| src/main/runner-github.ts:66 | 仓库地址不是合法的地址 |
| src/main/runner-github.ts:68 | 仓库地址要以 https:// 开头 |
| src/main/runner-github.ts:69 | 仓库地址里不能带用户名或口令 |
| src/main/runner-github.ts:70 | 仓库地址不能带查询参数或 # 后面的内容 |
| src/main/runner-github.ts:72 | 暂只支持 github.com 上的仓库 |
| src/main/runner-github.ts:74 | 仓库地址要指到某个仓库，如 https://github.com/<所有者>/<仓库> |
| src/main/runner-github.ts:76 | 仓库地址里所有者与仓库的名字只能用字母、数字、点、下划线、连字符 |
| src/main/runner-github.ts:109 | 标签只能由字母、数字、下划线、连字符组成，并且用字母或数字开头（最长 64 个字符） |
| src/main/runner-github.ts:111 | 标签最多 16 个 |
| src/main/runner-github.ts:127 | 登记令牌为空——粘贴后再登记 |
| src/main/runner-github.ts:129 | 登记令牌只能有一行：粘贴令牌本身，不要带其它文字 |
| src/main/runner-github.ts:130 | 登记令牌里只能有英文字母、数字与符号 |
| src/main/runner-github.ts:328 | （应用数据目录）（:329 同；替换报错里的路径时用） |
| src/main/runner-policy.ts:52 | 控制面地址过长 |
| src/main/runner-policy.ts:53 | 控制面地址里不能有空格或控制字符 |
| src/main/runner-policy.ts:58 | 控制面地址不是合法的地址 |
| src/main/runner-policy.ts:60 | 控制面地址要以 http:// 或 https:// 开头 |
| src/main/runner-policy.ts:61 | 控制面地址里不能带用户名或口令 |
| src/main/runner-policy.ts:62 | 控制面地址缺少主机名 |
| src/main/runner-policy.ts:63 | 控制面地址不能带查询参数或 # 后面的内容 |
| src/main/runner-keystore.ts:116 | 内容过长（:118 同；出现在「票据无法写入关键资产存储：」后面） |

### 第 2 组：设置窗口、新建连接、对话框与命令面板

| 位置 | 文字 |
|---|---|
| 位置 | 文字 |
| src/renderer/src/Settings.tsx:30 | 石墨灰 |
| src/renderer/src/Settings.tsx:30 | 默认 · 中性深灰 |
| src/renderer/src/Settings.tsx:31 | 午夜蓝 |
| src/renderer/src/Settings.tsx:31 | 蓝黑 + 品牌蓝 |
| src/renderer/src/Settings.tsx:32 | One Dark |
| src/renderer/src/Settings.tsx:32 | Atom/VS Code 暖灰 |
| src/renderer/src/Settings.tsx:33 | Dracula |
| src/renderer/src/Settings.tsx:33 | 经典紫夜 |
| src/renderer/src/Settings.tsx:34 | Nord |
| src/renderer/src/Settings.tsx:34 | 北欧极简 |
| src/renderer/src/Settings.tsx:35 | Solarized Dark |
| src/renderer/src/Settings.tsx:35 | 终端远古典 |
| src/renderer/src/Settings.tsx:36 | 经典浅色 |
| src/renderer/src/Settings.tsx:36 | 白底 + 品牌蓝 |
| src/renderer/src/Settings.tsx:67 | 通用 |
| src/renderer/src/Settings.tsx:68 | 外观 |
| src/renderer/src/Settings.tsx:69 | 终端 |
| src/renderer/src/Settings.tsx:70 | 快捷键 |
| src/renderer/src/Settings.tsx:71 | SSH 默认 |
| src/renderer/src/Settings.tsx:72 | Agent |
| src/renderer/src/Settings.tsx:73 | 网络 |
| src/renderer/src/Settings.tsx:74 | HUE 容器 |
| src/renderer/src/Settings.tsx:75 | OHPCD Runner |
| src/renderer/src/Settings.tsx:77 | 插件 |
| src/renderer/src/Settings.tsx:78 | 关于 |
| src/renderer/src/Settings.tsx:114 | 聚焦快速连接 |
| src/renderer/src/Settings.tsx:114 | 打开设置 |
| src/renderer/src/Settings.tsx:115 | 新建连接 |
| src/renderer/src/Settings.tsx:115 | 多路输入（键入同步全部窗格） |
| src/renderer/src/Settings.tsx:115 | 终端内搜索 |
| src/renderer/src/Settings.tsx:115 | 左右拆分会话 |
| src/renderer/src/Settings.tsx:115 | 上下拆分会话 |
| src/renderer/src/Settings.tsx:116 | 关闭当前页签 |
| src/renderer/src/Settings.tsx:133 | SSH 服务 |
| src/renderer/src/Settings.tsx:133 | 内置 sshd 运行中（外部可 ssh 连入使用 shell） ／ 内置 sshd 未运行 |
| src/renderer/src/Settings.tsx:136 | SSH 随应用启动 |
| src/renderer/src/Settings.tsx:136 | 应用启动时自动开启 SSH 服务（公钥认证，无密码通道） |
| src/renderer/src/Settings.tsx:139 | SSH 监听范围 |
| src/renderer/src/Settings.tsx:140 | 本机 ／ 局域网 ／ 全部 |
| src/renderer/src/Settings.tsx:142 | SSH 端口 |
| src/renderer/src/Settings.tsx:142 | 当前 {端口} · 监听中 ／ 当前 {端口} |
| src/renderer/src/Settings.tsx:166 | 检查失败 |
| src/renderer/src/Settings.tsx:168 | 已是最新 {版本} ／ 发现新版本 {版本}（当前 {版本}） ／ 当前 {版本} |
| src/renderer/src/Settings.tsx:174 | 检查中… ／ 立即检查 |
| src/renderer/src/Settings.tsx:217 | 系统自带 |
| src/renderer/src/Settings.tsx:226 | 推荐 |
| src/renderer/src/Settings.tsx:232 | 自定义 |
| src/renderer/src/Settings.tsx:234 | 暂无自定义 Shell |
| src/renderer/src/Settings.tsx:242 | 删除 |
| src/renderer/src/Settings.tsx:246 | 输入 Shell 路径（如 /usr/bin/xxx） |
| src/renderer/src/Settings.tsx:248 | 添加 |
| src/renderer/src/Settings.tsx:280 | 设置 |
| src/renderer/src/Settings.tsx:298 | 存在活动 SSH 会话时提示 |
| src/renderer/src/Settings.tsx:301 | 检查更新 |
| src/renderer/src/Settings.tsx:301 | 向发布渠道查询新版本 |
| src/renderer/src/Settings.tsx:308 | 界面缩放 |
| src/renderer/src/Settings.tsx:308 | UI 控件整体缩放（与终端字号互不影响） |
| src/renderer/src/Settings.tsx:322 | 界面字体 |
| src/renderer/src/Settings.tsx:322 | 全局 UI 文字 |
| src/renderer/src/Settings.tsx:323 | 系统字体 |
| src/renderer/src/Settings.tsx:325 | 终端字体 |
| src/renderer/src/Settings.tsx:325 | Shell 等宽字体（JetBrains Mono 内置） |
| src/renderer/src/Settings.tsx:327 | JetBrains Mono ／ Cascadia Mono ／ Consolas |
| src/renderer/src/Settings.tsx:336 | 终端与代码字体大小 |
| src/renderer/src/Settings.tsx:339 | 行距 {数值} |
| src/renderer/src/Settings.tsx:342 | 响铃 |
| src/renderer/src/Settings.tsx:342 | BEL 字符触发提示音 |
| src/renderer/src/Settings.tsx:343 | 光标闪烁 |
| src/renderer/src/Settings.tsx:344 | 回滚行数 |
| src/renderer/src/Settings.tsx:344 | 终端缓冲区大小 |
| src/renderer/src/Settings.tsx:347 | 默认 Shell |
| src/renderer/src/Settings.tsx:364 | 默认端口 |
| src/renderer/src/Settings.tsx:364 | 快速连接未带端口时使用 |
| src/renderer/src/Settings.tsx:368 | 关 |
| src/renderer/src/Settings.tsx:370 | 主机密钥策略 |
| src/renderer/src/Settings.tsx:370 | 首次遇到未知指纹时询问 |
| src/renderer/src/Settings.tsx:370 | 询问 |
| src/renderer/src/Settings.tsx:375 | 默认 Agent |
| src/renderer/src/Settings.tsx:375 | 新会话使用的 ACP Agent |
| src/renderer/src/Settings.tsx:380 | 扫描并发 |
| src/renderer/src/Settings.tsx:380 | 端口扫描同时探测数 |
| src/renderer/src/Settings.tsx:381 | Ping 计数 |
| src/renderer/src/Settings.tsx:382 | 超时 |
| src/renderer/src/Settings.tsx:387 | 镜像存储 |
| src/renderer/src/Settings.tsx:387 | HUE 镜像与应用沙箱 |
| src/renderer/src/Settings.tsx:387 | 应用沙箱 |
| src/renderer/src/Settings.tsx:388 | 传输服务 |
| src/renderer/src/Settings.tsx:388 | 容器文件导入 HTTP 通道 |
| src/renderer/src/Settings.tsx:388 | 手动开启 |
| src/renderer/src/Settings.tsx:389 | 资源采样 |
| src/renderer/src/Settings.tsx:405 | PolarisTerm |
| src/renderer/src/Settings.tsx:406 | PolarisTerm |
| src/renderer/src/Settings.tsx:408 | PolarisTerm — AI 时代的全协议终端 |
| src/renderer/src/Settings.tsx:409 | HarmonyOS PC · ArkWeb + Electron 侧载架构 |
| src/renderer/src/SshConnect.tsx:64 | 输入 SSH 密码 |
| src/renderer/src/SshConnect.tsx:76 | 等待确认主机密钥 |
| src/renderer/src/SshConnect.tsx:80 | 密码 |
| src/renderer/src/SshConnect.tsx:81 | 密码 |
| src/renderer/src/SshConnect.tsx:89 | 密钥名称 |
| src/renderer/src/SshConnect.tsx:91 | 可选，留空用密码 |
| src/renderer/src/SshConnect.tsx:96 | 取消 |
| src/renderer/src/SshConnect.tsx:99 | 正在连接 ／ 连接 |
| src/renderer/src/SshConnect.tsx:131 | 输入跳板机密码 |
| src/renderer/src/SshConnect.tsx:137 | 经跳板机 {地址} 连接 |
| src/renderer/src/SshConnect.tsx:139 | 跳板机没有保存密码。也可以不经跳板机直接连接，但目标主机只能从跳板机访问时会连接失败。 |
| src/renderer/src/SshConnect.tsx:141 | 密码 |
| src/renderer/src/SshConnect.tsx:142 | 密码 |
| src/renderer/src/SshConnect.tsx:145 | 请输入密码 |
| src/renderer/src/SshConnect.tsx:149 | 直接连接 |
| src/renderer/src/SshConnect.tsx:150 | 取消 |
| src/renderer/src/SshConnect.tsx:151 | 连接 |
| src/renderer/src/Dialog.tsx:32 | 关闭 |
| src/renderer/src/Dialog.tsx:105 | 详情 |
| src/renderer/src/Dialog.tsx:150 | 隐藏密码 ／ 显示密码 |
| src/renderer/src/Ask.tsx:46 | 关闭 |
| src/renderer/src/Ask.tsx:61 | 取消 |
| src/renderer/src/Ask.tsx:67 | 内容 |
| src/renderer/src/Ask.tsx:95 | 请输入{名称} ／ 不能为空 |
| src/renderer/src/Ask.tsx:99 | 取消 |
| src/renderer/src/Ask.tsx:145 | 删除 ／ 确定 |
| src/renderer/src/Ask.tsx:150 | 确定 |
| src/renderer/src/Ask.tsx:154 | 知道了 |
| src/renderer/src/CommandPalette.tsx:54 | 输入命令名… |
| src/renderer/src/CommandPalette.tsx:60 | 无匹配命令 |
| src/renderer/src/AcpPermissionDialog.tsx:32 | 关闭（不允许） |
| src/renderer/src/AcpPermissionDialog.tsx:40 | 工作目录 {路径} |
| src/renderer/src/AcpPermissionDialog.tsx:46 | 本次会话不再询问 |
| src/renderer/src/AcpPermissionDialog.tsx:49 | 拒绝 |
| src/renderer/src/AcpPermissionDialog.tsx:53 | 允许 |
| src/renderer/src/acpPermission.ts:53 | 允许 Agent 执行命令？ ／ 允许 Agent 执行操作？ |
| src/renderer/src/SessionManager.tsx:42 | 推荐 |
| src/renderer/src/SessionManager.tsx:42 | SSH ／ SFTP ／ FTP ／ VNC ／ RDP ／ Telnet ／ 串口 |
| src/renderer/src/SessionManager.tsx:126 | 新建连接 |
| src/renderer/src/SessionManager.tsx:143 | 最近连接 |
| src/renderer/src/SessionManager.tsx:144 | 暂无记录 |
| src/renderer/src/SessionManager.tsx:156 | 名称 |
| src/renderer/src/SessionManager.tsx:157 | 连接名称（可选） |
| src/renderer/src/SessionManager.tsx:159 | 桥接地址 ／ 主机 |
| src/renderer/src/SessionManager.tsx:165 | 端口 |
| src/renderer/src/SessionManager.tsx:169 | 用户名 |
| src/renderer/src/SessionManager.tsx:172 | 波特率 |
| src/renderer/src/SessionManager.tsx:180 | 认证 |
| src/renderer/src/SessionManager.tsx:182 | 密码 ／ 密钥 |
| src/renderer/src/SessionManager.tsx:190 | 密码 |
| src/renderer/src/SessionManager.tsx:193 | 留空则连接时询问 |
| src/renderer/src/SessionManager.tsx:200 | 密钥管理中的名称 |
| src/renderer/src/SessionManager.tsx:209 | 高级设置 |
| src/renderer/src/SessionManager.tsx:217 | （无） |
| src/renderer/src/SessionManager.tsx:223 | 编码 |
| src/renderer/src/SessionManager.tsx:240 | 连接后保存为档案 |
| src/renderer/src/SessionManager.tsx:243 | 取消 |
| src/renderer/src/SessionManager.tsx:244 | 仅保存 |
| src/renderer/src/SessionManager.tsx:247 | 连接 |
| src/renderer/src/copyButton.ts:22 | 已复制 ／ 复制失败 |
| src/renderer/src/connectError.ts:7 | 跳板机登录失败，请检查跳板机的用户名和密码 ／ 跳板机连接失败，请检查跳板机的地址和网络 |
| src/renderer/src/connectError.ts:8 | 登录失败，请检查用户名和密码 |
| src/renderer/src/connectError.ts:9 | 连接超时，请检查地址和网络 |
| src/renderer/src/connectError.ts:10 | 对方拒绝了连接，请检查端口 |
| src/renderer/src/connectError.ts:12 | 连接被对方中断，请稍后重试 |
| src/renderer/src/connectError.ts:15 | 连接失败 |
| src/renderer/src/sshAttempt.ts:53 | 连接失败 |
| src/renderer/src/profileDelete.ts:12 | 密码 ／ 密钥口令 ／ FTP 密码 |
| src/renderer/src/profileDelete.ts:31 | 档案删除后无法恢复。 |
| src/renderer/src/profileDelete.ts:32 | 档案里保存的{凭据}会一起删除，删除后无法恢复。 ／ 档案里保存的{凭据}（{数量} 项）会一起删除，删除后无法恢复。 |
| src/renderer/src/profileDelete.ts:33 | 另有 {数量} 个档案把它作为跳板机，删除后这些档案不再经过跳板机连接。 |
| src/main/ssh.ts:638 | 跳板机连接失败：{原因} |
| src/main/ssh.ts:776 | ZMODEM 接收中：{文件名} |
| src/main/ssh.ts:793 | ZMODEM 发送中：{数量} 个文件 |
| src/main/ssh.ts:814 | ZMODEM 发送完成（{数量} 个文件） |
| src/main/ssh.ts:817 | ZMODEM 发送失败 |
| src/main/keys.ts:134 | 名称不能为空 |
| src/main/acp.ts:150 | Agent 请求权限 |
| src/main/agents.ts:43 | 内置 Echo Agent |
| src/main/agents.ts:94 | 内置 Echo Agent |
| src/main/sessions.ts:113 | 新建分组 |
| src/main/sessions.ts:138 | 新会话 |
| src/main/index.ts:637 | MAC 地址格式错误（需要 12 位十六进制） |
| src/main/index.ts:1418 | 保存文件 |
| src/main/index.ts:1435 | 保存文件 |

### 第 3 组：主窗口、菜单栏与会话侧栏

| 位置 | 文字 |
|---|---|
| 位置 | 文字 |
| src/renderer/src/App.tsx:52 | Runner |
| src/renderer/src/App.tsx:61 | 文件 |
| src/renderer/src/App.tsx:63 | 关闭当前页签 |
| src/renderer/src/App.tsx:64 | 会话录制与回放 |
| src/renderer/src/App.tsx:66 | 导出配置… |
| src/renderer/src/App.tsx:68 | 退出 |
| src/renderer/src/App.tsx:70 | 编辑 |
| src/renderer/src/App.tsx:71 | 复制选中 |
| src/renderer/src/App.tsx:72 | 粘贴到终端 |
| src/renderer/src/App.tsx:73 | 全选缓冲区 |
| src/renderer/src/App.tsx:74 | 清屏 |
| src/renderer/src/App.tsx:76 | 终端内搜索 |
| src/renderer/src/App.tsx:78 | 视图 |
| src/renderer/src/App.tsx:79 | 左右拆分当前会话 |
| src/renderer/src/App.tsx:80 | 上下拆分当前会话 |
| src/renderer/src/App.tsx:81 | 关闭当前窗格 |
| src/renderer/src/App.tsx:83 | 会话侧栏 |
| src/renderer/src/App.tsx:84 | 多路输入 |
| src/renderer/src/App.tsx:86 | 设置 |
| src/renderer/src/App.tsx:88 | 会话 |
| src/renderer/src/App.tsx:89 | 快速连接 |
| src/renderer/src/App.tsx:90 | 新建连接 |
| src/renderer/src/App.tsx:91 | 保存当前会话 |
| src/renderer/src/App.tsx:95 | 传输 |
| src/renderer/src/App.tsx:96 | SFTP 文件传输 |
| src/renderer/src/App.tsx:97 | FTP 客户端 |
| src/renderer/src/App.tsx:98 | 端口转发 · WoL |
| src/renderer/src/App.tsx:100 | 远程 |
| src/renderer/src/App.tsx:101 | VNC 远程桌面… |
| src/renderer/src/App.tsx:102 | Telnet 连接… |
| src/renderer/src/App.tsx:103 | 串口连接… |
| src/renderer/src/App.tsx:105 | SSH 重连 |
| src/renderer/src/App.tsx:106 | 终端编码 |
| src/renderer/src/App.tsx:106 | UTF-8（默认）／ GBK（远端中文系统） |
| src/renderer/src/App.tsx:108 | 工具 |
| src/renderer/src/App.tsx:109 | HUE 容器引擎 |
| src/renderer/src/App.tsx:110 | OHPCD Runner |
| src/renderer/src/App.tsx:111 | 开发环境 |
| src/renderer/src/App.tsx:112 | 网络工具箱 |
| src/renderer/src/App.tsx:113 | AppD 服务管理 |
| src/renderer/src/App.tsx:114 | ACP 接入 |
| src/renderer/src/App.tsx:116 | 帮助 |
| src/renderer/src/App.tsx:117 | 快捷键 |
| src/renderer/src/App.tsx:118 | 诊断导出 |
| src/renderer/src/App.tsx:119 | 关于 |
| src/renderer/src/App.tsx:165 | PolarisTerm |
| src/renderer/src/App.tsx:166 | PolarisTerm |
| src/renderer/src/App.tsx:218 | 最小化 |
| src/renderer/src/App.tsx:219 | 最大化 |
| src/renderer/src/App.tsx:220 | 关闭 |
| src/renderer/src/App.tsx:246 | 选择解释器新建 |
| src/renderer/src/App.tsx:263 | 双击重命名 |
| src/renderer/src/App.tsx:274 | ssh://user@host:port ⏎ |
| src/renderer/src/App.tsx:285 | 会话 |
| src/renderer/src/App.tsx:303 | SFTP 文件传输 |
| src/renderer/src/App.tsx:304 | FTP 客户端 |
| src/renderer/src/App.tsx:305 | 网络工具箱 |
| src/renderer/src/App.tsx:306 | 端口转发 · WoL |
| src/renderer/src/App.tsx:308 | HUE 容器引擎 |
| src/renderer/src/App.tsx:309 | OHPCD Runner |
| src/renderer/src/App.tsx:310 | AppD 服务管理 |
| src/renderer/src/App.tsx:311 | 开发环境 |
| src/renderer/src/App.tsx:313 | ACP 接入 |
| src/renderer/src/App.tsx:314 | 会话录制与回放 |
| src/renderer/src/App.tsx:362 | 本地 ／ SSH {host} |
| src/renderer/src/App.tsx:368 | OHPCD Runner：点击打开 Runner 页签 |
| src/renderer/src/App.tsx:371 | Runner {label} ／ Runner {label} · {elapsed} |
| src/renderer/src/App.tsx:383 | SFTP 就绪 |
| src/renderer/src/App.tsx:402 | UTF-8 ／ GBK |
| src/renderer/src/App.tsx:497 | {shell} {n} |
| src/renderer/src/App.tsx:556 | 关闭 SSH 会话 {用户名@主机:端口}？ |
| src/renderer/src/App.tsx:556 | 关闭 |
| src/renderer/src/App.tsx:564 | 关闭 Runner 页签？ |
| src/renderer/src/App.tsx:564 | 关闭页签 |
| src/renderer/src/App.tsx:609 | 连接失败 |
| src/renderer/src/App.tsx:622 | VNC 连接失败 |
| src/renderer/src/App.tsx:626 | VNC {host}:{port} |
| src/renderer/src/App.tsx:635 | RDP {host}:{port} |
| src/renderer/src/App.tsx:645 | 串口连接失败 |
| src/renderer/src/App.tsx:645 | 无法连接串口桥 {host}:{port}。 |
| src/renderer/src/App.tsx:645 | 重试 |
| src/renderer/src/App.tsx:649 | 串口 {host}:{port} @{baud} |
| src/renderer/src/App.tsx:661 | Telnet 连接失败 |
| src/renderer/src/App.tsx:661 | 无法连接 {host}:{port}。 |
| src/renderer/src/App.tsx:661 | 重试 |
| src/renderer/src/App.tsx:680 | {host} 可以改用 VNC（vnc://）连接。 |
| src/renderer/src/App.tsx:739 | 不经跳板机直接连接？ |
| src/renderer/src/App.tsx:742 | 直接连接 |
| src/renderer/src/App.tsx:774 | 可以改用 VNC（vnc://）连接。 |
| src/renderer/src/App.tsx:805 | 无法保存 |
| src/renderer/src/App.tsx:809 | 保存为档案 |
| src/renderer/src/App.tsx:809 | 档案名称 |
| src/renderer/src/App.tsx:809 | 保存这次连接的参数，之后可以从侧栏重新连接。 |
| src/renderer/src/App.tsx:857 | 可以改用 VNC（vnc://）连接。 |
| src/renderer/src/App.tsx:887 | 档案「{name}」 |
| src/renderer/src/App.tsx:891 | 删除{name}？ |
| src/renderer/src/App.tsx:959 | 重命名会话 |
| src/renderer/src/App.tsx:959 | 名称 |
| src/renderer/src/App.tsx:1131 | 新建终端 |
| src/renderer/src/App.tsx:1131 | 终端搜索 |
| src/renderer/src/App.tsx:1131 | 设置 |
| src/renderer/src/App.tsx:1133 | 终端 |
| src/renderer/src/App.tsx:1135 | SFTP ／ FTP ／ 端口转发 ／ HUE ／ 网络工具 ／ 录制 ／ ACP |
| src/renderer/src/App.tsx:1137 | 面板 |
| src/renderer/src/App.tsx:1139 | OHPCD Runner |
| src/renderer/src/App.tsx:1140 | SSH 快速连接 |
| src/renderer/src/App.tsx:1140 | 连接 |
| src/renderer/src/App.tsx:1141 | VNC 连接 |
| src/renderer/src/App.tsx:1142 | Telnet 连接 |
| src/renderer/src/App.tsx:1143 | 串口连接 |
| src/renderer/src/App.tsx:1144 | 保存当前会话 |
| src/renderer/src/App.tsx:1144 | 会话 |
| src/renderer/src/App.tsx:1145 | 新建连接 |
| src/renderer/src/App.tsx:1146 | 切换主题 |
| src/renderer/src/App.tsx:1146 | 外观 |
| src/renderer/src/App.tsx:1147 | 左右分屏 |
| src/renderer/src/App.tsx:1148 | 上下分屏 |
| src/renderer/src/App.tsx:1149 | 四宫格分屏 |
| src/renderer/src/App.tsx:1150 | 切换全屏 |
| src/renderer/src/App.tsx:1383 | 多路输入已开启：键入将同步到全部窗格 ／ 多路输入已关闭 |
| src/renderer/src/App.tsx:1390 | 终端编码已切换为 {编码} |
| src/renderer/src/App.tsx:1391 | 终端编码仅对 SSH 会话生效 |
| src/renderer/src/App.tsx:1471 | 终端 |
| src/renderer/src/App.tsx:1496 | Ctrl+Shift+T 新建终端 |
| src/renderer/src/App.tsx:1497 | 或使用快速连接栏 Ctrl+L |
| src/renderer/src/App.tsx:1498 | 新建连接… |
| src/renderer/src/App.tsx:1521 | ▊ Quake 终端 |
| src/renderer/src/App.tsx:1523 | F2 收起 |
| src/renderer/src/App.tsx:1540 | 终端启动中… |
| src/renderer/src/App.tsx:1565 | 复制选中 |
| src/renderer/src/App.tsx:1566 | 粘贴 |
| src/renderer/src/App.tsx:1567 | 全选 |
| src/renderer/src/App.tsx:1569 | 搜索… |
| src/renderer/src/App.tsx:1570 | 清屏 |
| src/renderer/src/App.tsx:1572 | SFTP 文件… |
| src/renderer/src/App.tsx:1573 | 录制… |
| src/renderer/src/App.tsx:1603 | 忽略 |
| src/renderer/src/App.tsx:1609 | 确认主机密钥 |
| src/renderer/src/App.tsx:1613 | 首次连接 {host}:{port}。请核对下面的密钥指纹，与主机管理员提供的不一致时不要继续。 |
| src/renderer/src/App.tsx:1615 | SHA256 指纹 |
| src/renderer/src/App.tsx:1620 | 取消 |
| src/renderer/src/App.tsx:1621 | 信任并连接 |
| src/renderer/src/SessionSidebar.tsx:38 | — ／ 刚刚 ／ {n} 分钟前 ／ {n} 小时前 ／ {n} 天前 |
| src/renderer/src/SessionSidebar.tsx:88 | {用户名}@{主机}:{端口} |
| src/renderer/src/SessionSidebar.tsx:96 | 删除档案 |
| src/renderer/src/SessionSidebar.tsx:105 | 串口 {host}:{port} @{baud} |
| src/renderer/src/SessionSidebar.tsx:115 | SSH 终端 |
| src/renderer/src/SessionSidebar.tsx:118 | SFTP 文件 |
| src/renderer/src/SessionSidebar.tsx:121 | FTP 文件 |
| src/renderer/src/SessionSidebar.tsx:125 | 转发规则（{n}） |
| src/renderer/src/SessionSidebar.tsx:148 | 会话 |
| src/renderer/src/SessionSidebar.tsx:159 | 我的会话 · {n} |
| src/renderer/src/SessionSidebar.tsx:168 | 收藏 |
| src/renderer/src/SessionSidebar.tsx:174 | 未分组 |
| src/renderer/src/SessionSidebar.tsx:187 | 新建 |
| src/renderer/src/SplitView.tsx:121 | 新窗格 |
| src/renderer/src/SplitView.tsx:129 | 新窗格 · 选择要开启的会话 |
| src/renderer/src/SplitView.tsx:132 | 本地终端 |
| src/renderer/src/SplitView.tsx:135 | 远程连接 |
| src/renderer/src/TermView.tsx:370 | 无匹配 |
| src/renderer/src/TermView.tsx:392 | 搜索… |
| src/renderer/src/TermView.tsx:403 | 终端 |
| src/renderer/src/TermView.tsx:404 | 终端 |
| src/renderer/src/TermView.tsx:424 | 切换本窗格显示的会话 |
| src/renderer/index.html:5 | PolarisTerm |
| src/renderer/index.html:14 | PolarisTerm |
| src/renderer/index.html:18 | 正在启动… |

### 第 4 组：文件传输、网络工具、容器与远程桌面

| 位置 | 文字 |
|---|---|
| 位置 | 文字 |
| src/renderer/src/SftpPanel.tsx:71 | 仅 SFTP 直连 |
| src/renderer/src/SftpPanel.tsx:79 | 主机（占位：192.0.2.20，文档示例地址） |
| src/renderer/src/SftpPanel.tsx:80 | 端口 |
| src/renderer/src/SftpPanel.tsx:82 | 用户名 |
| src/renderer/src/SftpPanel.tsx:83 | 密码 |
| src/renderer/src/SftpPanel.tsx:87 | 取消 |
| src/renderer/src/SftpPanel.tsx:89 | 连接中… |
| src/renderer/src/SftpPanel.tsx:89 | 连接 |
| src/renderer/src/SftpPanel.tsx:139 | 保存中… |
| src/renderer/src/SftpPanel.tsx:141 | 已保存 |
| src/renderer/src/SftpPanel.tsx:142 | 连接已断开 |
| src/renderer/src/SftpPanel.tsx:160 | 关闭 |
| src/renderer/src/SftpPanel.tsx:179 | 继续编辑 |
| src/renderer/src/SftpPanel.tsx:239 | 本地 |
| src/renderer/src/SftpPanel.tsx:239 | 远程 |
| src/renderer/src/SftpPanel.tsx:252 | 上级目录 |
| src/renderer/src/SftpPanel.tsx:253 | 刷新 |
| src/renderer/src/SftpPanel.tsx:256 | 加载中… |
| src/renderer/src/SftpPanel.tsx:258 | (空目录) |
| src/renderer/src/SftpPanel.tsx:270 | 新建 |
| src/renderer/src/SftpPanel.tsx:271 | 重命名 |
| src/renderer/src/SftpPanel.tsx:272 | 删除 |
| src/renderer/src/SftpPanel.tsx:372 | 读取失败 |
| src/renderer/src/SftpPanel.tsx:388 | 读取失败 |
| src/renderer/src/SftpPanel.tsx:461 | 路径无效：{错误}（未切换） |
| src/renderer/src/SftpPanel.tsx:468 | 路径无效：{错误}（未切换） |
| src/renderer/src/SftpPanel.tsx:496 | 新建本地目录名 |
| src/renderer/src/SftpPanel.tsx:505 | 重命名 {名称} |
| src/renderer/src/SftpPanel.tsx:515 | 删除本地 {名称}？ |
| src/renderer/src/SftpPanel.tsx:523 | 新建远程目录名 |
| src/renderer/src/SftpPanel.tsx:532 | 重命名 {名称} |
| src/renderer/src/SftpPanel.tsx:541 | 删除远程 {名称}？ |
| src/renderer/src/SftpPanel.tsx:549 | chmod {名称}（八进制） |
| src/renderer/src/SftpPanel.tsx:564 | 无法打开文件 |
| src/renderer/src/SftpPanel.tsx:605 | 连接失败 |
| src/renderer/src/SftpPanel.tsx:619 | SFTP 文件传输 |
| src/renderer/src/SftpPanel.tsx:625 | 仅 SFTP 直连 · {主机} |
| src/renderer/src/SftpPanel.tsx:628 | SSH |
| src/renderer/src/SftpPanel.tsx:633 | 新建连接 |
| src/renderer/src/SftpPanel.tsx:633 | ＋ 新连接 |
| src/renderer/src/SftpPanel.tsx:642 | 未建立连接 |
| src/renderer/src/SftpPanel.tsx:643 | SFTP 基于 SSH 协议 |
| src/renderer/src/SftpPanel.tsx:646 | 仅文件传输 |
| src/renderer/src/SftpPanel.tsx:651 | SSH 终端 |
| src/renderer/src/SftpPanel.tsx:668 | 上传所选到远程 |
| src/renderer/src/SftpPanel.tsx:669 | 上传 |
| src/renderer/src/SftpPanel.tsx:680 | 下载所选到本地 |
| src/renderer/src/SftpPanel.tsx:681 | 下载 |
| src/renderer/src/SftpPanel.tsx:685 | 编辑 |
| src/renderer/src/SftpPanel.tsx:686 | chmod |
| src/renderer/src/SftpPanel.tsx:694 | 传输中 |
| src/renderer/src/SftpPanel.tsx:694 | 已完成 |
| src/renderer/src/SftpPanel.tsx:694 | 失败 |
| src/renderer/src/SftpPanel.tsx:704 | 点击切换限速 |
| src/renderer/src/SftpPanel.tsx:706 | 限速 关 |
| src/renderer/src/SftpPanel.tsx:706 | 限速 {数值}KB/s |
| src/renderer/src/SftpPanel.tsx:712 | 暂无记录 |
| src/renderer/src/SftpPanel.tsx:716 | 上传 |
| src/renderer/src/SftpPanel.tsx:716 | 下载 |
| src/renderer/src/SftpPanel.tsx:722 | 暂停 |
| src/renderer/src/SftpPanel.tsx:725 | 继续 |
| src/renderer/src/SftpPanel.tsx:728 | 取消 |
| src/renderer/src/SftpPanel.tsx:731 | 重试 |
| src/renderer/src/SftpPanel.tsx:772 | 保存失败 |
| src/renderer/src/FtpPanel.tsx:54 | 读取失败 |
| src/renderer/src/FtpPanel.tsx:74 | 连接中… |
| src/renderer/src/FtpPanel.tsx:83 | 已连接 {主机}:{端口} |
| src/renderer/src/FtpPanel.tsx:86 | 连接失败 |
| src/renderer/src/FtpPanel.tsx:139 | ↓ {文件名} → {路径}… |
| src/renderer/src/FtpPanel.tsx:142 | ✓ 已下载 → {路径} |
| src/renderer/src/FtpPanel.tsx:142 | ✗ {错误} |
| src/renderer/src/FtpPanel.tsx:149 | 选择要上传的文件 |
| src/renderer/src/FtpPanel.tsx:152 | ↑ {文件名}… |
| src/renderer/src/FtpPanel.tsx:155 | ✓ 已上传 {文件名} |
| src/renderer/src/FtpPanel.tsx:155 | ✗ {错误} |
| src/renderer/src/FtpPanel.tsx:162 | {操作}：{错误} |
| src/renderer/src/FtpPanel.tsx:162 | 失败 |
| src/renderer/src/FtpPanel.tsx:169 | 新建目录名 |
| src/renderer/src/FtpPanel.tsx:171 | 新建（出错提示的前缀） |
| src/renderer/src/FtpPanel.tsx:178 | 重命名 {名称} |
| src/renderer/src/FtpPanel.tsx:187 | 删除 {名称}？ |
| src/renderer/src/FtpPanel.tsx:189 | 删除（出错提示的前缀） |
| src/renderer/src/FtpPanel.tsx:198 | FTP |
| src/renderer/src/FtpPanel.tsx:207 | 断开 |
| src/renderer/src/FtpPanel.tsx:220 | 主机（占位：192.0.2.20，文档示例地址） |
| src/renderer/src/FtpPanel.tsx:221 | 端口 |
| src/renderer/src/FtpPanel.tsx:223 | 用户名 |
| src/renderer/src/FtpPanel.tsx:224 | 密码 |
| src/renderer/src/FtpPanel.tsx:227 | 连接中… |
| src/renderer/src/FtpPanel.tsx:227 | 连接 |
| src/renderer/src/FtpPanel.tsx:250 | 刷新 |
| src/renderer/src/FtpPanel.tsx:255 | (空目录) |
| src/renderer/src/FtpPanel.tsx:269 | 上传 |
| src/renderer/src/FtpPanel.tsx:270 | 下载 |
| src/renderer/src/FtpPanel.tsx:271 | 新建 |
| src/renderer/src/FtpPanel.tsx:273 | 删除 |
| src/renderer/src/FtpPanel.tsx:280 | 新连接 |
| src/renderer/src/FwdPanel.tsx:59 | 操作失败 |
| src/renderer/src/FwdPanel.tsx:84 | 自检通过（第 174 行靠「通过」两个字判断显示颜色，不要改） |
| src/renderer/src/FwdPanel.tsx:84 | 自检失败 |
| src/renderer/src/FwdPanel.tsx:91 | 发送中… |
| src/renderer/src/FwdPanel.tsx:93 | ✓ 魔术包已发往 {MAC 地址} |
| src/renderer/src/FwdPanel.tsx:93 | ✗ {错误} |
| src/renderer/src/FwdPanel.tsx:98 | 本地转发 |
| src/renderer/src/FwdPanel.tsx:99 | SOCKS5 |
| src/renderer/src/FwdPanel.tsx:100 | 远程转发 |
| src/renderer/src/FwdPanel.tsx:107 | 端口转发 |
| src/renderer/src/FwdPanel.tsx:108 | 刷新 |
| src/renderer/src/FwdPanel.tsx:123 | 经 SSH {主机} 转发 |
| src/renderer/src/FwdPanel.tsx:123 | （无活动会话） |
| src/renderer/src/FwdPanel.tsx:130 | 本地端口（占位：9999） |
| src/renderer/src/FwdPanel.tsx:131 | 目标主机（占位：127.0.0.1） |
| src/renderer/src/FwdPanel.tsx:134 | 目标端口（占位：80） |
| src/renderer/src/FwdPanel.tsx:137 | 添加 |
| src/renderer/src/FwdPanel.tsx:147 | 本地代理端口（占位：1080） |
| src/renderer/src/FwdPanel.tsx:152 | 启动 |
| src/renderer/src/FwdPanel.tsx:161 | 远端绑定（占位：0.0.0.0） |
| src/renderer/src/FwdPanel.tsx:162 | 远端端口（占位：9998） |
| src/renderer/src/FwdPanel.tsx:165 | 目标主机（占位：127.0.0.1） |
| src/renderer/src/FwdPanel.tsx:166 | 目标端口（占位：80） |
| src/renderer/src/FwdPanel.tsx:178 | 活动规则 · {数量} |
| src/renderer/src/FwdPanel.tsx:180 | 自检 |
| src/renderer/src/FwdPanel.tsx:183 | 无转发规则 |
| src/renderer/src/FwdPanel.tsx:189 | -R :{端口} → {主机}:{端口} |
| src/renderer/src/FwdPanel.tsx:190 | :{端口} → {主机}:{端口} |
| src/renderer/src/FwdPanel.tsx:195 | {主机} · {数量} 连接 |
| src/renderer/src/FwdPanel.tsx:197 | 移除 |
| src/renderer/src/FwdPanel.tsx:206 | 网络唤醒 |
| src/renderer/src/FwdPanel.tsx:210 | MAC 地址 |
| src/renderer/src/FwdPanel.tsx:211 | 唤醒 |
| src/renderer/src/Panels.tsx:76 | 新会话 |
| src/renderer/src/Panels.tsx:123 | ACP 连接已断开 |
| src/renderer/src/Panels.tsx:172 | ✗（出错前缀） |
| src/renderer/src/Panels.tsx:182 | 会话 {序号} |
| src/renderer/src/Panels.tsx:187 | 会话 {序号} |
| src/renderer/src/Panels.tsx:199 | ACP 接入 |
| src/renderer/src/Panels.tsx:201 | {名称} · ACP |
| src/renderer/src/Panels.tsx:201 | 未连接 |
| src/renderer/src/Panels.tsx:201 | 连接中… |
| src/renderer/src/Panels.tsx:204 | ACP 连接管理 |
| src/renderer/src/Panels.tsx:250 | 向 ACP 会话发送… |
| src/renderer/src/Panels.tsx:251 | Shift+Enter 换行 · Enter 发送 |
| src/renderer/src/Panels.tsx:251 | （等待 Agent 启动） |
| src/renderer/src/Panels.tsx:296 | 向 ACP 会话发送…（Shift+Enter 换行） |
| src/renderer/src/Panels.tsx:311 | default |
| src/renderer/src/Panels.tsx:312 | plan |
| src/renderer/src/Panels.tsx:313 | act |
| src/renderer/src/Panels.tsx:329 | 发送 |
| src/renderer/src/Panels.tsx:340 | TCP Ping |
| src/renderer/src/Panels.tsx:340 | 端口扫描 |
| src/renderer/src/Panels.tsx:340 | DNS 解析 |
| src/renderer/src/Panels.tsx:340 | 网段扫描 |
| src/renderer/src/Panels.tsx:354 | ⏹ 正在停止… |
| src/renderer/src/Panels.tsx:363 | 正在 {名称} {主机}… |
| src/renderer/src/Panels.tsx:367 | 失败 |
| src/renderer/src/Panels.tsx:371 | 超时 |
| src/renderer/src/Panels.tsx:372 | --- {成功数}/{总数} 成功 --- |
| src/renderer/src/Panels.tsx:376 | 失败 |
| src/renderer/src/Panels.tsx:380 | ⏹ 已停止（部分结果） |
| src/renderer/src/Panels.tsx:381 | 开放 |
| src/renderer/src/Panels.tsx:381 | (1-1024 无开放端口) |
| src/renderer/src/Panels.tsx:386 | 格式：192.0.2.1/24:22（掩码 /24-/30） |
| src/renderer/src/Panels.tsx:390 | 掩码位支持 /24-/30 |
| src/renderer/src/Panels.tsx:395 | 失败 |
| src/renderer/src/Panels.tsx:401 | --- {数量} 台开放（探测 {数量} 地址）--- |
| src/renderer/src/Panels.tsx:409 | 失败 |
| src/renderer/src/Panels.tsx:410 | (无记录) |
| src/renderer/src/Panels.tsx:419 | 网络工具箱 |
| src/renderer/src/Panels.tsx:427 | TCP Ping |
| src/renderer/src/Panels.tsx:427 | 端口扫描 |
| src/renderer/src/Panels.tsx:427 | 网段扫描 |
| src/renderer/src/Panels.tsx:436 | 192.0.2.1/24:22 … |
| src/renderer/src/Panels.tsx:436 | 主机名或 IP… |
| src/renderer/src/Panels.tsx:450 | 停止 |
| src/renderer/src/Panels.tsx:461 | 执行 |
| src/renderer/src/Panels.tsx:473 | 服务指纹探测 |
| src/renderer/src/Panels.tsx:477 | 输入主机后执行… |
| src/renderer/src/Panels.tsx:510 | (无输出) |
| src/renderer/src/Panels.tsx:516 | 插件 |
| src/renderer/src/Panels.tsx:526 | 内置 |
| src/renderer/src/Panels.tsx:526 | 外部 |
| src/renderer/src/Panels.tsx:526 | {数量} 命令 |
| src/renderer/src/Panels.tsx:541 | 执行 {命令} |
| src/renderer/src/Panels.tsx:543 | 执行中… |
| src/renderer/src/Panels.tsx:543 | ▶ {标题} |
| src/renderer/src/Panels.tsx:561 | 服务管理 · AppD |
| src/renderer/src/Panels.tsx:564 | AppD 服务管理即将上线 |
| src/renderer/src/Panels.tsx:565 | 连接 SSH 后管理远端 systemd 服务单元 |
| src/renderer/src/SessLogPanel.tsx:42 | 启动失败 |
| src/renderer/src/SessLogPanel.tsx:52 | 读取失败 |
| src/renderer/src/SessLogPanel.tsx:58 | 重命名录像（当前 {名称}）： |
| src/renderer/src/SessLogPanel.tsx:61 | 重命名失败 |
| src/renderer/src/SessLogPanel.tsx:67 | 删除录像 {名称}？ |
| src/renderer/src/SessLogPanel.tsx:77 | 会话录制 |
| src/renderer/src/SessLogPanel.tsx:78 | 刷新 |
| src/renderer/src/SessLogPanel.tsx:95 | 停止 |
| src/renderer/src/SessLogPanel.tsx:96 | 录制 |
| src/renderer/src/SessLogPanel.tsx:103 | 录像文件 · {数量} |
| src/renderer/src/SessLogPanel.tsx:115 | 回放 |
| src/renderer/src/SessLogPanel.tsx:116 | 重命名 |
| src/renderer/src/SessLogPanel.tsx:169 | 暂停 |
| src/renderer/src/SessLogPanel.tsx:169 | 播放 |
| src/renderer/src/SessLogPanel.tsx:171 | {倍速}x |
| src/renderer/src/NotesPanel.tsx:29 | 读取失败 |
| src/renderer/src/NotesPanel.tsx:41 | ✓ 已保存 {名称} |
| src/renderer/src/NotesPanel.tsx:41 | ✗ {错误} |
| src/renderer/src/NotesPanel.tsx:49 | 删除笔记 {名称}？ |
| src/renderer/src/NotesPanel.tsx:51 | ✓ 已删除 {名称} |
| src/renderer/src/NotesPanel.tsx:51 | ✗ {错误} |
| src/renderer/src/NotesPanel.tsx:69 | 笔记 |
| src/renderer/src/NotesPanel.tsx:78 | 全文搜索笔记… |
| src/renderer/src/NotesPanel.tsx:79 | 搜索 |
| src/renderer/src/NotesPanel.tsx:94 | （未打开） |
| src/renderer/src/NotesPanel.tsx:96 | 新建 |
| src/renderer/src/NotesPanel.tsx:97 | 保存 |
| src/renderer/src/NotesPanel.tsx:104 | 选择下方笔记或新建… |
| src/renderer/src/NotesPanel.tsx:110 | 笔记 · {数量} |
| src/renderer/src/RemoteAccessPanel.tsx:19 | 已启用远程被控 |
| src/renderer/src/RemoteAccessPanel.tsx:25 | 已停止 |
| src/renderer/src/RemoteAccessPanel.tsx:34 | 配对失败：{错误} |
| src/renderer/src/RemoteAccessPanel.tsx:43 | 远程被控 |
| src/renderer/src/RemoteAccessPanel.tsx:44 | 刷新 |
| src/renderer/src/RemoteAccessPanel.tsx:53 | 运行中 |
| src/renderer/src/RemoteAccessPanel.tsx:53 | 已停止 |
| src/renderer/src/RemoteAccessPanel.tsx:56 | 停止 |
| src/renderer/src/RemoteAccessPanel.tsx:57 | 启用 |
| src/renderer/src/RemoteAccessPanel.tsx:67 | 设备配对 |
| src/renderer/src/RemoteAccessPanel.tsx:68 | 生成配对链接发给控制端，对方打开链接即可连接本设备 |
| src/renderer/src/RemoteAccessPanel.tsx:77 | 已复制到剪贴板 |
| src/renderer/src/RemoteAccessPanel.tsx:83 | 安全说明 |
| src/renderer/src/RemoteAccessPanel.tsx:85 | · 远程被控默认关闭，需手动启用 |
| src/renderer/src/RemoteAccessPanel.tsx:86 | · 配对链接一次性，控制端断开后失效 |
| src/renderer/src/RemoteAccessPanel.tsx:87 | · 所有远程操作记录审计日志 |
| src/renderer/src/KeysPanel.tsx:36 | 密钥名称（如 deploy-key） |
| src/renderer/src/KeysPanel.tsx:38 | 生成中… |
| src/renderer/src/KeysPanel.tsx:40 | ✓ 已生成 {名称}（{算法}） |
| src/renderer/src/KeysPanel.tsx:40 | ✗ {错误} |
| src/renderer/src/KeysPanel.tsx:58 | 密钥管理 |
| src/renderer/src/KeysPanel.tsx:59 | 刷新 |
| src/renderer/src/KeysPanel.tsx:64 | Ed25519 生成（推荐） |
| src/renderer/src/KeysPanel.tsx:65 | 生成密钥 |
| src/renderer/src/KeysPanel.tsx:68 | 密钥 · {数量} |
| src/renderer/src/VncView.tsx:21 | 连接中… |
| src/renderer/src/VncView.tsx:29 | 连接 ws://127.0.0.1:{端口} … |
| src/renderer/src/VncView.tsx:39 | 已连接 {主机}:{端口} |
| src/renderer/src/VncView.tsx:41 | 连接失败：{信息} |
| src/renderer/src/VncView.tsx:64 | 本地剪贴板为空 |
| src/renderer/src/VncView.tsx:66 | 已发送到远端剪贴板 |
| src/renderer/src/VncView.tsx:67 | 读取剪贴板失败 |
| src/renderer/src/VncView.tsx:81 | 无画面可截 |
| src/renderer/src/VncView.tsx:86 | 已保存 {路径} |
| src/renderer/src/VncView.tsx:86 | 已取消 |
| src/renderer/src/VncView.tsx:86 | 保存失败：{错误} |
| src/renderer/src/VncView.tsx:88 | 截图失败：{信息} |
| src/renderer/src/VncView.tsx:102 | · RFB |
| src/renderer/src/VncView.tsx:104 | 双指滚动=滚轮 · 长按=右键 |
| src/renderer/src/VncView.tsx:108 | 正在建立 VNC 会话… |
| src/renderer/src/VncView.tsx:112 | 断开 |
| src/renderer/src/VncView.tsx:113 | 退出全屏 |
| src/renderer/src/VncView.tsx:113 | 全屏 |
| src/renderer/src/VncView.tsx:114 | 本地剪贴板 → 远端 |
| src/renderer/src/VncView.tsx:114 | 发送剪贴板 |
| src/renderer/src/VncView.tsx:115 | 画质等级（0-9） |
| src/renderer/src/VncView.tsx:115 | 画质 {等级} |
| src/renderer/src/VncView.tsx:118 | 截图 |
| src/renderer/src/RdpView.tsx:19 | 连接中… |
| src/renderer/src/RdpView.tsx:30 | 预检端口… |
| src/renderer/src/RdpView.tsx:37 | 连接中… |
| src/renderer/src/RdpView.tsx:41 | 预检失败：{信息} |
| src/renderer/src/RdpView.tsx:55 | 已连接 |
| src/renderer/src/RdpView.tsx:57 | 已连接 · {用户名} |
| src/renderer/src/RdpView.tsx:88 | RDP {主机}:{端口} · {分辨率} · {状态} |
| src/renderer/src/RdpView.tsx:103 | 正在建立 RDP 会话… |
| src/renderer/src/RdpView.tsx:107 | 断开 |
| src/renderer/src/RdpView.tsx:108 | 全屏 |
| src/renderer/src/RdpView.tsx:110 | 重连中… |
| src/renderer/src/RdpView.tsx:110 | 重连 |
| src/renderer/src/HuePanel.tsx:66 | 选择要放入镜像的文件 |
| src/renderer/src/HuePanel.tsx:127 | 停止（确认按钮） |
| src/renderer/src/HuePanel.tsx:134 | 删除镜像 {名称}？ |
| src/renderer/src/HuePanel.tsx:147 | 环境校验失败 |
| src/renderer/src/HuePanel.tsx:166 | ▶ hue build {名称}（基础 {名称} · {数量} 文件） |
| src/renderer/src/HuePanel.tsx:175 | ✗ 构建启动失败 |
| src/renderer/src/HuePanel.tsx:177 | · 构建进行中… |
| src/renderer/src/HuePanel.tsx:184 | ✓ 构建流程结束 |
| src/renderer/src/HuePanel.tsx:196 | ▶ 导入 {路径} |
| src/renderer/src/HuePanel.tsx:198 | ✗ 导入失败 |
| src/renderer/src/HuePanel.tsx:207 | ✓ 已导出 {名称} → {文件} |
| src/renderer/src/HuePanel.tsx:207 | ✗ 导出失败：{错误} |
| src/renderer/src/HuePanel.tsx:214 | 执行 GC？将清理悬空层与可回收空间 |
| src/renderer/src/HuePanel.tsx:214 | 执行（确认按钮） |
| src/renderer/src/HuePanel.tsx:215 | ▶ hue gc… |
| src/renderer/src/HuePanel.tsx:228 | ✓ {地址} → HTTP {状态码} |
| src/renderer/src/HuePanel.tsx:228 | ✗ {地址} → {错误} |
| src/renderer/src/HuePanel.tsx:247 | (无日志) |
| src/renderer/src/HuePanel.tsx:255 | HUE 容器引擎 |
| src/renderer/src/HuePanel.tsx:256 | 帮助 |
| src/renderer/src/HuePanel.tsx:259 | 刷新 |
| src/renderer/src/HuePanel.tsx:268 | 镜像 {数量} |
| src/renderer/src/HuePanel.tsx:269 | · 环境 {数量} |
| src/renderer/src/HuePanel.tsx:271 | · 磁盘 {大小} |
| src/renderer/src/HuePanel.tsx:279 | 镜像 |
| src/renderer/src/HuePanel.tsx:279 | 运行环境 |
| src/renderer/src/HuePanel.tsx:279 | 构建 |
| src/renderer/src/HuePanel.tsx:292 | 镜像引用（如 python:3.12）拉取… |
| src/renderer/src/HuePanel.tsx:296 | 拉取 |
| src/renderer/src/HuePanel.tsx:298 | 从 tar 导入镜像 |
| src/renderer/src/HuePanel.tsx:298 | 导入 |
| src/renderer/src/HuePanel.tsx:299 | GC 清理悬空层 |
| src/renderer/src/HuePanel.tsx:299 | GC |
| src/renderer/src/HuePanel.tsx:301 | 启动失败：{错误} |
| src/renderer/src/HuePanel.tsx:313 | 启动交互环境 |
| src/renderer/src/HuePanel.tsx:313 | 运行 |
| src/renderer/src/HuePanel.tsx:314 | 导出 OCI tar |
| src/renderer/src/HuePanel.tsx:315 | 删除镜像 |
| src/renderer/src/HuePanel.tsx:319 | Registry 白名单 · {数量} |
| src/renderer/src/HuePanel.tsx:324 | 移出白名单 |
| src/renderer/src/HuePanel.tsx:330 | https://…（添加前先测速） |
| src/renderer/src/HuePanel.tsx:352 | 容器内进程 |
| src/renderer/src/HuePanel.tsx:354 | ✗（进程列表出错时的前缀） |
| src/renderer/src/HuePanel.tsx:355 | PID {进程号} PPID {父进程号} {状态} {命令名} {参数} |
| src/renderer/src/HuePanel.tsx:361 | PID {数量} · CPU {百分比}% · MEM {大小} · R/W {读入}/{写入} |
| src/renderer/src/HuePanel.tsx:363 | 采样中… |
| src/renderer/src/HuePanel.tsx:365 | 停止 |
| src/renderer/src/HuePanel.tsx:388 | 查看日志 |
| src/renderer/src/HuePanel.tsx:389 | 终止 |
| src/renderer/src/HuePanel.tsx:390 | 删除记录 |
| src/renderer/src/HuePanel.tsx:398 | 基础镜像 |
| src/renderer/src/HuePanel.tsx:400 | scratch（空基础：仅 COPY） |
| src/renderer/src/HuePanel.tsx:404 | 文件层（要放入镜像的文件） |
| src/renderer/src/HuePanel.tsx:408 | 源文件 |
| src/renderer/src/HuePanel.tsx:414 | 移除 |
| src/renderer/src/HuePanel.tsx:418 | 选择文件… |
| src/renderer/src/HuePanel.tsx:419 | 添加文件 |
| src/renderer/src/HuePanel.tsx:422 | 环境变量（每行 KEY=VALUE） |
| src/renderer/src/HuePanel.tsx:424 | PATH=/opt/bin（换行）LANG=C.UTF-8 |
| src/renderer/src/HuePanel.tsx:425 | 默认解释器（SHELL） |
| src/renderer/src/HuePanel.tsx:428 | 工作目录 |
| src/renderer/src/HuePanel.tsx:429 | /app |
| src/renderer/src/HuePanel.tsx:430 | RUN 命令（每行一条） |
| src/renderer/src/HuePanel.tsx:432 | echo layer-ok > marker |
| src/renderer/src/HuePanel.tsx:434 | 镜像标签 |
| src/renderer/src/HuePanel.tsx:435 | myapp:1.0 |
| src/renderer/src/HuePanel.tsx:442 | 构建中… |
| src/renderer/src/HuePanel.tsx:442 | 构建镜像 |
| src/renderer/src/HuePanel.tsx:474 | HUE 快速入门 |
| src/renderer/src/HuePanel.tsx:483 | ① 获取镜像 |
| src/renderer/src/HuePanel.tsx:485 | 镜像是隔离环境的文件系统模板（OCI 格式，含鸿蒙适配的二进制和库）。 从 Registry 拉取或从 tar 文件导入。拉取的内容是分层的压缩包（tar.gz），解压后形成容器的根文件系统。 |
| src/renderer/src/HuePanel.tsx:491 | ② 启动环境 |
| src/renderer/src/HuePanel.tsx:499 | ③ 使用终端 |
| src/renderer/src/HuePanel.tsx:506 | 快速操作 |
| src/renderer/src/HuePanel.tsx:509 | 拉取 Python |
| src/renderer/src/HuePanel.tsx:510 | 拉取 Node.js |
| src/renderer/src/HuePanel.tsx:511 | 拉取 GCC |
| src/renderer/src/HuePanel.tsx:512 | 从 tar 导入 |
| src/renderer/src/HuePanel.tsx:535 | 开始使用 |
| src/main/xfer.ts:63 | 用户目录（界面目前未显示） |
| src/main/xfer.ts:66 | 数据目录（界面目前未显示） |
| src/main/xfer.ts:67 | 缓存（界面目前未显示） |
| src/main/xfer.ts:68 | 临时（界面目前未显示） |
| src/main/git-bridge.ts:159 | （文件过大，diff 已截断）（界面目前未调用） |
| src/main/hue.ts:187 | HUE 传输（浏览器标签页标题） |
| src/main/hue.ts:193 | HUE 传输 |
| src/main/hue.ts:194 | 拖拽文件到这里，或 |
| src/main/hue.ts:195 | 设备上的文件（点击下载） |
| src/main/hue.ts:199 | 下载 |
| src/main/hue.ts:199 | （空） |
| src/main/hue.ts:200 | 上传中 {文件名} … |
| src/main/hue.ts:202 | 已收到 {文件名} |
| src/main/hue.ts:202 | 失败 {文件名} |
| src/main/hue.ts:287 | 网络不可达 |
| src/main/hue.ts:298 | 镜像不存在 |
| src/main/hue.ts:301 | 导出 {名称}（标准镜像交换格式）… |
| src/main/hue.ts:307 | 打包 rootfs… |
| src/main/hue.ts:320 | 已导出 {名称} → {文件}（{数量}KB） |
| src/main/hue.ts:394 | 镜像 {名称} 不在制品仓中 |
| src/main/hue.ts:401 | 版本 {版本} 不存在 |
| src/main/hue.ts:410 | 无可用版本 |
| src/main/hue.ts:425 | sha256 校验失败 |
| src/main/hue.ts:452 | 下载 {文件名} … |
| src/main/hue.ts:500 | manifest ok · {数量} 层 · config {摘要} |
| src/main/hue.ts:517 | [{序号}/{总数}] 已有 blob {摘要} |
| src/main/hue.ts:518 | [{序号}/{总数}] 下载 {摘要}（{数量}MB） |
| src/main/hue.ts:527 | [层 {序号}/{总数}] 解包 |
| src/main/hue.ts:533 | 镜像就绪 {名称} (root {编号}) |
| src/main/hue.ts:592 | [层 {序号}/{总数}] 解包 |
| src/main/hue.ts:598 | 导入完成 {名称} |
| src/main/hue.ts:834 | 镜像 {名称} 不存在 |
| src/main/hue.ts:836 | hue-init 未提取（重启应用自动提取） |
| src/main/hue.ts:1021 | 容器未运行 |
| src/main/hue.ts:1023 | 容器进程已退出 |
| src/main/hue.ts:1124 | 空 Huefile |
| src/main/hue.ts:1163 | [{序号}/{总数}] FROM {名称}（全量拷贝 rootfs…） |
| src/main/hue.ts:1168 | RUN 前无 FROM |
| src/main/hue.ts:1194 | RUN 失败 (exit {退出码})：{输出} |
| src/main/hue.ts:1196 | COPY 前无 FROM |
| src/main/hue.ts:1200 | COPY 需要 build 上下文目录 |
| src/main/hue.ts:1204 | [{序号}] COPY 警告：{路径} 拷贝异常 |
| src/main/hue.ts:1218 | [{序号}] 忽略不支持的指令 {指令} |
| src/main/hue.ts:1313 | 构建完成 {名称}（root {编号}，{数量} 步） |
| src/main/hue.ts:1334 | 回收 {路径} |
| src/main/hue.ts:1367 | harmony-python 工厂：运行时 {版本} 就绪，拷贝进镜像 rootfs… |
| src/main/hue.ts:1375 | 建立 usr/local/bin 软链（python3/pip3 → 镜像内运行时） |
| src/main/hue.ts:1382 | 软链警告：{错误} |
| src/main/hue.ts:1391 | 镜像就绪 {名称}（root {编号}…，试运行：hue run {名称} "python3 --version"） |
| src/main/hue.ts:1400 | 选择镜像 tar（docker-save / OCI layout） |
| src/main/hue.ts:1407 | 选择文件夹 |
| src/main/hue.ts:1407 | 选择文件 |
| src/main/hue.ts:1512 | 镜像 {名称} 无法启动环境 |

### 第 5 组：开发环境面板与软件中心

| 位置 | 文字 |
|---|---|
| 位置 | 文字 |
| src/renderer/src/DevEnvPanel.tsx:43 | OHPCD 社区源 |
| src/renderer/src/DevEnvPanel.tsx:43 | PyPI 官方 |
| src/renderer/src/DevEnvPanel.tsx:44 | npmmirror |
| src/renderer/src/DevEnvPanel.tsx:107 | 编辑环境变量 |
| src/renderer/src/DevEnvPanel.tsx:112 | 变量名 |
| src/renderer/src/DevEnvPanel.tsx:114 | 如 JAVA_HOME |
| src/renderer/src/DevEnvPanel.tsx:117 | 变量值 |
| src/renderer/src/DevEnvPanel.tsx:126 | Brew ／ Python ／ Java ／ Node ／ 通用 |
| src/renderer/src/DevEnvPanel.tsx:140 | 上移 |
| src/renderer/src/DevEnvPanel.tsx:141 | 下移 |
| src/renderer/src/DevEnvPanel.tsx:143 | 自动归属 {owner} · 用户标签 {label} ／ 用户标签 {label} |
| src/renderer/src/DevEnvPanel.tsx:145 | 删除此项 |
| src/renderer/src/DevEnvPanel.tsx:153 | 文本模式 |
| src/renderer/src/DevEnvPanel.tsx:160 | 变量值（多值用 : 分隔） |
| src/renderer/src/DevEnvPanel.tsx:163 | 列表模式 |
| src/renderer/src/DevEnvPanel.tsx:164 | 切回列表将按 : 重新拆分 |
| src/renderer/src/DevEnvPanel.tsx:172 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:183 | 确定 |
| src/renderer/src/DevEnvPanel.tsx:247 | Python |
| src/renderer/src/DevEnvPanel.tsx:247 | Java（BiShengJDK） |
| src/renderer/src/DevEnvPanel.tsx:247 | Rust |
| src/renderer/src/DevEnvPanel.tsx:247 | Node.js |
| src/renderer/src/DevEnvPanel.tsx:248 | Lua |
| src/renderer/src/DevEnvPanel.tsx:248 | Perl |
| src/renderer/src/DevEnvPanel.tsx:248 | PHP |
| src/renderer/src/DevEnvPanel.tsx:452 | ✗ |
| src/renderer/src/DevEnvPanel.tsx:470 | ✓ {任务名} |
| src/renderer/src/DevEnvPanel.tsx:615 | PATH 已自动去重（去除 {n} 段） |
| src/renderer/src/DevEnvPanel.tsx:621 | ✓ 已保存 {file}（自动备份 ×3） |
| src/renderer/src/DevEnvPanel.tsx:622 | ✗ 保存失败：{err} |
| src/renderer/src/DevEnvPanel.tsx:661 | ✓ 已从 {src} 迁移 {n} 个变量（覆盖 {a} · 新增 {b}） ／ ✗ 迁移失败：{err} |
| src/renderer/src/DevEnvPanel.tsx:699 | 队列已暂停（有失败项）：重试或关闭后继续 |
| src/renderer/src/DevEnvPanel.tsx:713 | 切换 {name} → {ver} |
| src/renderer/src/DevEnvPanel.tsx:719 | 安装 {name} {ver} |
| src/renderer/src/DevEnvPanel.tsx:722 | 卸载 {name} |
| src/renderer/src/DevEnvPanel.tsx:743 | 已加入队列：{n} 项将依次安装／卸载 |
| src/renderer/src/DevEnvPanel.tsx:793 | ✓ pip.conf 已保存（自动备份） ／ ✗ 保存失败：{err} |
| src/renderer/src/DevEnvPanel.tsx:804 | ✓ .npmrc 已保存（自动备份） ／ ✗ 保存失败：{err} |
| src/renderer/src/DevEnvPanel.tsx:848 | 基础工具 |
| src/renderer/src/DevEnvPanel.tsx:850 | 语言环境 |
| src/renderer/src/DevEnvPanel.tsx:851 | Python |
| src/renderer/src/DevEnvPanel.tsx:852 | Java |
| src/renderer/src/DevEnvPanel.tsx:854 | Rust |
| src/renderer/src/DevEnvPanel.tsx:855 | Node.js |
| src/renderer/src/DevEnvPanel.tsx:856 | Lua |
| src/renderer/src/DevEnvPanel.tsx:857 | Perl |
| src/renderer/src/DevEnvPanel.tsx:858 | PHP |
| src/renderer/src/DevEnvPanel.tsx:860 | 包与工具 |
| src/renderer/src/DevEnvPanel.tsx:861 | Conan |
| src/renderer/src/DevEnvPanel.tsx:862 | Harmonybrew |
| src/renderer/src/DevEnvPanel.tsx:864 | 环境 ／ 环境变量 |
| src/renderer/src/DevEnvPanel.tsx:878 | 软件列表未就绪，请稍候重试 |
| src/renderer/src/DevEnvPanel.tsx:881 | {pkg} {ver} 已安装（见版本管理） |
| src/renderer/src/DevEnvPanel.tsx:883 | 安装 {label} {ver} |
| src/renderer/src/DevEnvPanel.tsx:915 | 拖拽调整宽度 |
| src/renderer/src/DevEnvPanel.tsx:918 | 开发环境 |
| src/renderer/src/DevEnvPanel.tsx:919 | 刷新 |
| src/renderer/src/DevEnvPanel.tsx:930 | 保存并离开 |
| src/renderer/src/DevEnvPanel.tsx:931 | 放弃 |
| src/renderer/src/DevEnvPanel.tsx:987 | 加载中… |
| src/renderer/src/DevEnvPanel.tsx:988 | 暂未提供 {label} |
| src/renderer/src/DevEnvPanel.tsx:1000 | 当前 {ver} |
| src/renderer/src/DevEnvPanel.tsx:1002 | 已装 {n} 版 · 未设当前 |
| src/renderer/src/DevEnvPanel.tsx:1003 | 未安装 |
| src/renderer/src/DevEnvPanel.tsx:1006 | 版本管理 |
| src/renderer/src/DevEnvPanel.tsx:1024 | 已排队：{label} {ver} |
| src/renderer/src/DevEnvPanel.tsx:1025 | 安装 {label} {ver} |
| src/renderer/src/DevEnvPanel.tsx:1030 | 已排队：切换到 {ver} |
| src/renderer/src/DevEnvPanel.tsx:1031 | 切换 {label} → {ver} |
| src/renderer/src/DevEnvPanel.tsx:1038 | 已排队：卸载 {ver} |
| src/renderer/src/DevEnvPanel.tsx:1039 | 卸载 {label} {ver} |
| src/renderer/src/DevEnvPanel.tsx:1046 | 当前版本 {ver} |
| src/renderer/src/DevEnvPanel.tsx:1059 | 安装 {label} {ver}（{size}） |
| src/renderer/src/DevEnvPanel.tsx:1064 | 设为当前 ／ 设为当前版本（重开终端生效） |
| src/renderer/src/DevEnvPanel.tsx:1067 | 再次点击确认卸载 |
| src/renderer/src/DevEnvPanel.tsx:1070 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:1075 | 卸载此版本 |
| src/renderer/src/DevEnvPanel.tsx:1088 | {步骤名} ／ 启动中… |
| src/renderer/src/DevEnvPanel.tsx:1089 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:1094 | 失败 {err} |
| src/renderer/src/DevEnvPanel.tsx:1095 | 重试 |
| src/renderer/src/DevEnvPanel.tsx:1096 | 关闭 |
| src/renderer/src/DevEnvPanel.tsx:1111 | 安装后可配置 pip 源、查找并安装三方库 |
| src/renderer/src/DevEnvPanel.tsx:1115 | pip 源（~/.pip/pip.conf） |
| src/renderer/src/DevEnvPanel.tsx:1116 | 当前 index-url：{url} |
| src/renderer/src/DevEnvPanel.tsx:1124 | {源名称}（推荐） |
| src/renderer/src/DevEnvPanel.tsx:1128 | 自定义源 URL（追加） |
| src/renderer/src/DevEnvPanel.tsx:1130 | 保存 pip.conf |
| src/renderer/src/DevEnvPanel.tsx:1140 | 安装三方库 |
| src/renderer/src/DevEnvPanel.tsx:1143 | 打开软件中心 |
| src/renderer/src/DevEnvPanel.tsx:1153 | 安装后可配置 npm 源、查找并安装三方包 |
| src/renderer/src/DevEnvPanel.tsx:1159 | npm 镜像源（~/.npmrc） |
| src/renderer/src/DevEnvPanel.tsx:1160 | 当前：{url} |
| src/renderer/src/DevEnvPanel.tsx:1162 | {源名称}（推荐） |
| src/renderer/src/DevEnvPanel.tsx:1168 | 生效中 |
| src/renderer/src/DevEnvPanel.tsx:1173 | 保存 .npmrc |
| src/renderer/src/DevEnvPanel.tsx:1183 | 安装三方包 |
| src/renderer/src/DevEnvPanel.tsx:1186 | 打开软件中心 |
| src/renderer/src/DevEnvPanel.tsx:1197 | Conan |
| src/renderer/src/DevEnvPanel.tsx:1198 | C/C++ 包管理 |
| src/renderer/src/DevEnvPanel.tsx:1200 | 已安装 ／ 未安装 |
| src/renderer/src/DevEnvPanel.tsx:1207 | 安装 C/C++ 软件包 |
| src/renderer/src/DevEnvPanel.tsx:1210 | 打开软件中心 |
| src/renderer/src/DevEnvPanel.tsx:1221 | 前往 Python |
| src/renderer/src/DevEnvPanel.tsx:1224 | 安装 Conan |
| src/renderer/src/DevEnvPanel.tsx:1238 | 基础工具 |
| src/renderer/src/DevEnvPanel.tsx:1239 | 共 {n} 个工具 ／ 加载中… |
| src/renderer/src/DevEnvPanel.tsx:1246 | 刷新 |
| src/renderer/src/DevEnvPanel.tsx:1269 | 全选 |
| src/renderer/src/DevEnvPanel.tsx:1271 | 清空 |
| src/renderer/src/DevEnvPanel.tsx:1276 | 卸载所选 |
| src/renderer/src/DevEnvPanel.tsx:1278 | 安装所选 |
| src/renderer/src/DevEnvPanel.tsx:1283 | 加载中… |
| src/renderer/src/DevEnvPanel.tsx:1333 | 安装 {name} {ver} |
| src/renderer/src/DevEnvPanel.tsx:1342 | 选择 |
| src/renderer/src/DevEnvPanel.tsx:1345 | 已安装 {ver} ／ 已安装 |
| src/renderer/src/DevEnvPanel.tsx:1347 | 可更新 ／ 已装 {ver}，最新 {sel}（重新安装即升级） |
| src/renderer/src/DevEnvPanel.tsx:1370 | 检测中 |
| src/renderer/src/DevEnvPanel.tsx:1375 | 再次点击确认卸载 |
| src/renderer/src/DevEnvPanel.tsx:1379 | 卸载 {name} |
| src/renderer/src/DevEnvPanel.tsx:1383 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:1389 | 卸载 |
| src/renderer/src/DevEnvPanel.tsx:1395 | 安装 {name} {ver}（{size}） |
| src/renderer/src/DevEnvPanel.tsx:1409 | 卸载 {name}（含命令链接与 PATH）？ |
| src/renderer/src/DevEnvPanel.tsx:1411 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:1416 | 卸载 {name} |
| src/renderer/src/DevEnvPanel.tsx:1417 | 确认卸载 |
| src/renderer/src/DevEnvPanel.tsx:1422 | 启动中… |
| src/renderer/src/DevEnvPanel.tsx:1423 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:1428 | 失败 {err} |
| src/renderer/src/DevEnvPanel.tsx:1429 | 重试 |
| src/renderer/src/DevEnvPanel.tsx:1430 | 关闭 |
| src/renderer/src/DevEnvPanel.tsx:1442 | 已安装 · {n} |
| src/renderer/src/DevEnvPanel.tsx:1448 | 可安装 · {n} |
| src/renderer/src/DevEnvPanel.tsx:1464 | Harmonybrew |
| src/renderer/src/DevEnvPanel.tsx:1465 | 软件包管理器（Harmonybrew 社区源） |
| src/renderer/src/DevEnvPanel.tsx:1467 | 已安装 ／ 未安装 |
| src/renderer/src/DevEnvPanel.tsx:1472 | 系统缺少 zsh 组件，暂无法安装 |
| src/renderer/src/DevEnvPanel.tsx:1475 | 需要先安装 git： |
| src/renderer/src/DevEnvPanel.tsx:1482 | 安装 git {ver} |
| src/renderer/src/DevEnvPanel.tsx:1486 | 安装完成后即可安装 Harmonybrew |
| src/renderer/src/DevEnvPanel.tsx:1504 | 安装软件包 |
| src/renderer/src/DevEnvPanel.tsx:1507 | 打开软件中心 |
| src/renderer/src/DevEnvPanel.tsx:1511 | 升级 |
| src/renderer/src/DevEnvPanel.tsx:1514 | 检查更新 |
| src/renderer/src/DevEnvPanel.tsx:1518 | 批量升级 |
| src/renderer/src/DevEnvPanel.tsx:1519 | 全部升级（{n}） |
| src/renderer/src/DevEnvPanel.tsx:1524 | ✓ 所有包均为最新 |
| src/renderer/src/DevEnvPanel.tsx:1530 | 升级 {name} |
| src/renderer/src/DevEnvPanel.tsx:1531 | 升级 {name} |
| src/renderer/src/DevEnvPanel.tsx:1538 | 体检 |
| src/renderer/src/DevEnvPanel.tsx:1541 | 运行体检 |
| src/renderer/src/DevEnvPanel.tsx:1544 | 检查 Homebrew 环境健康状态 |
| src/renderer/src/DevEnvPanel.tsx:1546 | ✓ 环境健康，无警告 |
| src/renderer/src/DevEnvPanel.tsx:1549 | ✓ ／ ✗ |
| src/renderer/src/DevEnvPanel.tsx:1554 | 维护 |
| src/renderer/src/DevEnvPanel.tsx:1555 | brew update ／ brew cleanup |
| src/renderer/src/DevEnvPanel.tsx:1574 | 环境变量 |
| src/renderer/src/DevEnvPanel.tsx:1575 | {home} · 全部可编辑 ／ HOME |
| src/renderer/src/DevEnvPanel.tsx:1580 | .zshrc ／ .bashrc ／ .profile |
| src/renderer/src/DevEnvPanel.tsx:1585 | 把其他启动文件的变量整体迁移到当前文件 |
| src/renderer/src/DevEnvPanel.tsx:1593 | 筛选变量… |
| src/renderer/src/DevEnvPanel.tsx:1629 | {n} 个重复段 ／ ×{n} |
| src/renderer/src/DevEnvPanel.tsx:1633 | {首段} …（{n} 项） ／（空） |
| src/renderer/src/DevEnvPanel.tsx:1635 | 删除 |
| src/renderer/src/DevEnvPanel.tsx:1641 | 此文件暂无 export 变量 |
| src/renderer/src/DevEnvPanel.tsx:1649 | 选择要迁移到 {file} 的源文件： |
| src/renderer/src/DevEnvPanel.tsx:1652 | .zshrc ／ .bashrc ／ .profile |
| src/renderer/src/DevEnvPanel.tsx:1664 | 从 {src} 迁移到 {file} |
| src/renderer/src/DevEnvPanel.tsx:1666 | {src} 中没有可迁移的变量 |
| src/renderer/src/DevEnvPanel.tsx:1675 | 目标已有同名变量时覆盖其值，其余追加到文件末尾 |
| src/renderer/src/DevEnvPanel.tsx:1677 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:1679 | 迁移 {n} 个变量 |
| src/renderer/src/DevEnvPanel.tsx:1715 | 新变量名（如 JAVA_HOME） |
| src/renderer/src/DevEnvPanel.tsx:1716 | 添加 |
| src/renderer/src/DevEnvPanel.tsx:1725 | 放弃 |
| src/renderer/src/DevEnvPanel.tsx:1728 | 保存（{n} 处） |
| src/renderer/src/DevEnvPanel.tsx:1745 | 执行中 |
| src/renderer/src/DevEnvPanel.tsx:1746 | 成功 |
| src/renderer/src/DevEnvPanel.tsx:1747 | 失败 |
| src/renderer/src/DevEnvPanel.tsx:1750 | 取消 |
| src/renderer/src/DevEnvPanel.tsx:1751 | 关闭 |
| src/renderer/src/DevEnvPanel.tsx:1767 | 正在执行… |
| src/renderer/src/DevEnvPanel.tsx:1773 | 执行失败 |
| src/renderer/src/DevEnvPanel.tsx:1777 | 重试 |
| src/renderer/src/DevEnvPanel.tsx:1778 | 关闭 |
| src/renderer/src/DevEnvPanel.tsx:1798 | ✗ 「{任务名}」失败待处理（{页签}）· 查看 |
| src/renderer/src/DevEnvEco.tsx:48 | 尚未安装 {label} |
| src/renderer/src/DevEnvEco.tsx:123 | AI/机器学习 |
| src/renderer/src/DevEnvEco.tsx:123 | 数据科学 |
| src/renderer/src/DevEnvEco.tsx:123 | 数据库 |
| src/renderer/src/DevEnvEco.tsx:124 | 开发测试 |
| src/renderer/src/DevEnvEco.tsx:124 | 办公 |
| src/renderer/src/DevEnvEco.tsx:125 | 其他 |
| src/renderer/src/DevEnvEco.tsx:125 | 系统/云 |
| src/renderer/src/DevEnvEco.tsx:125 | 网络 |
| src/renderer/src/DevEnvEco.tsx:242 | 已安装 {n} ／ 安装库 ／ 热门排行 |
| src/renderer/src/DevEnvEco.tsx:245 | 当前 Python {ver} · 安装的库对该版本生效 |
| src/renderer/src/DevEnvEco.tsx:248 | 注意：鸿蒙适配包按 3.12 编译，建议在「版本管理」安装 3.12.15 |
| src/renderer/src/DevEnvEco.tsx:257 | 搜索库（回车全库搜索；也可筛选本页）… |
| src/renderer/src/DevEnvEco.tsx:260 | 搜索 |
| src/renderer/src/DevEnvEco.tsx:262 | 查询适配 |
| src/renderer/src/DevEnvEco.tsx:266 | 鸿蒙适配 ／ 无需适配 ／ 适配中 |
| src/renderer/src/DevEnvEco.tsx:280 | 鸿蒙适配 {ver} ／ 纯 Python {ver} ／ 适配中 ／ 未收录 ／ 查询失败 |
| src/renderer/src/DevEnvEco.tsx:286 | 最新（{ver}） |
| src/renderer/src/DevEnvEco.tsx:292 | 安装中… ／ 安装中 |
| src/renderer/src/DevEnvEco.tsx:294 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:295 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:303 | 共 {n} 个库 · 来自 OHPCD 社区源 |
| src/renderer/src/DevEnvEco.tsx:306 | 上一页 |
| src/renderer/src/DevEnvEco.tsx:310 | 下一页 |
| src/renderer/src/DevEnvEco.tsx:325 | 安装中… ／ 安装中 |
| src/renderer/src/DevEnvEco.tsx:326 | 已装 |
| src/renderer/src/DevEnvEco.tsx:327 | 鸿蒙适配 |
| src/renderer/src/DevEnvEco.tsx:328 | 纯 Python |
| src/renderer/src/DevEnvEco.tsx:329 | 适配中 |
| src/renderer/src/DevEnvEco.tsx:333 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:334 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:344 | 筛选已安装… |
| src/renderer/src/DevEnvEco.tsx:347 | 升级 pip |
| src/renderer/src/DevEnvEco.tsx:348 | 升级 pip |
| src/renderer/src/DevEnvEco.tsx:351 | 清理缓存 |
| src/renderer/src/DevEnvEco.tsx:352 | 清理缓存 |
| src/renderer/src/DevEnvEco.tsx:355 | 刷新 |
| src/renderer/src/DevEnvEco.tsx:361 | 已装 |
| src/renderer/src/DevEnvEco.tsx:364 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:365 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:373 | 筛选热门… |
| src/renderer/src/DevEnvEco.tsx:374 | 下载量排行（每日更新） |
| src/renderer/src/DevEnvEco.tsx:381 | 安装中… ／ 安装中 |
| src/renderer/src/DevEnvEco.tsx:382 | 已装 ／ 热门 |
| src/renderer/src/DevEnvEco.tsx:386 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:387 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:459 | 当前 Node {ver} · 点击右侧图标安装到全局 |
| src/renderer/src/DevEnvEco.tsx:463 | 筛选已安装… |
| src/renderer/src/DevEnvEco.tsx:466 | 刷新 |
| src/renderer/src/DevEnvEco.tsx:471 | 已装 |
| src/renderer/src/DevEnvEco.tsx:474 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:475 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:495 | 筛选本页… |
| src/renderer/src/DevEnvEco.tsx:498 | 上一页 |
| src/renderer/src/DevEnvEco.tsx:500 | 第 {n} 页 |
| src/renderer/src/DevEnvEco.tsx:502 | 下一页 |
| src/renderer/src/DevEnvEco.tsx:505 | 刷新 |
| src/renderer/src/DevEnvEco.tsx:516 | 鸿蒙 |
| src/renderer/src/DevEnvEco.tsx:517 | 安装中… ／ 安装中 |
| src/renderer/src/DevEnvEco.tsx:518 | 已装 |
| src/renderer/src/DevEnvEco.tsx:522 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:523 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:535 | 筛选热门… |
| src/renderer/src/DevEnvEco.tsx:536 | 下载量排行（每日更新） |
| src/renderer/src/DevEnvEco.tsx:543 | 已装 ／ 热门 |
| src/renderer/src/DevEnvEco.tsx:547 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:548 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:602 | HTTP {status} |
| src/renderer/src/DevEnvEco.tsx:609 | 解析失败 |
| src/renderer/src/DevEnvEco.tsx:610 | 网络不可达 |
| src/renderer/src/DevEnvEco.tsx:624 | 前往 Python |
| src/renderer/src/DevEnvEco.tsx:627 | 安装 Conan |
| src/renderer/src/DevEnvEco.tsx:641 | 搜索软件包（共 {n} 个）… |
| src/renderer/src/DevEnvEco.tsx:643 | 刷新 |
| src/renderer/src/DevEnvEco.tsx:645 | 暂时无法获取列表：{err} |
| src/renderer/src/DevEnvEco.tsx:653 | 安装中… ／ 安装中 |
| src/renderer/src/DevEnvEco.tsx:655 | 已装 ／ 已在本地缓存（conan list） |
| src/renderer/src/DevEnvEco.tsx:657 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:658 | 安装 {name} {ver} |
| src/renderer/src/DevEnvEco.tsx:664 | 结果较多，输入名称快速定位 |
| src/renderer/src/DevEnvEco.tsx:748 | 鸿蒙 Tap {n} ／ Homebrew 官方 {n} ／ 已安装 {n} |
| src/renderer/src/DevEnvEco.tsx:750 | 搜索鸿蒙 Tap… ／ 搜索官方全库… ／ 筛选已安装… |
| src/renderer/src/DevEnvEco.tsx:759 | 安装中… ／ 安装中 |
| src/renderer/src/DevEnvEco.tsx:760 | 已装 ／ Tap |
| src/renderer/src/DevEnvEco.tsx:764 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:765 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:766 | 安装 {name} ／ 安装 {name}（需先安装 Harmonybrew 本体） |
| src/renderer/src/DevEnvEco.tsx:770 | 安装 {name} |
| src/renderer/src/DevEnvEco.tsx:783 | 上一页 |
| src/renderer/src/DevEnvEco.tsx:785 | 下一页 |
| src/renderer/src/DevEnvEco.tsx:792 | 安装中… ／ 安装中 |
| src/renderer/src/DevEnvEco.tsx:793 | 已装 ／ 官方 |
| src/renderer/src/DevEnvEco.tsx:796 | 安装 {n} ／ 安装 {n}（需先安装 Harmonybrew 本体） |
| src/renderer/src/DevEnvEco.tsx:800 | 安装 {n} |
| src/renderer/src/DevEnvEco.tsx:814 | 已装 |
| src/renderer/src/DevEnvEco.tsx:817 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:818 | 卸载 {name} |
| src/renderer/src/DevEnvEco.tsx:826 | Tap 源 |
| src/renderer/src/DevEnvEco.tsx:831 | 移除 tap {t} |
| src/renderer/src/DevEnvEco.tsx:832 | 移除 tap {t} |
| src/renderer/src/DevEnvEco.tsx:836 | 添加 tap（如 user/repo） |
| src/renderer/src/DevEnvEco.tsx:838 | 添加 tap {t} |
| src/renderer/src/DevEnvEco.tsx:840 | 添加 tap {t} |
| src/renderer/src/DevEnvEco.tsx:840 | 添加 |
| src/renderer/src/DevEnvEco.tsx:841 | 刷新 |
| src/renderer/src/SoftwareCenter.tsx:12 | Python |
| src/renderer/src/SoftwareCenter.tsx:13 | Node.js |
| src/renderer/src/SoftwareCenter.tsx:14 | Conan |
| src/renderer/src/SoftwareCenter.tsx:15 | Harmonybrew |
| src/renderer/src/SoftwareCenter.tsx:51 | 软件中心 |
| src/main/devenv.ts:1015 | [1/6] 下载中… 0% |
| src/main/devenv.ts:1028 | 下载失败 HTTP {status} |
| src/main/devenv.ts:1048 | [1/6] 下载中… {n}% |
| src/main/devenv.ts:1057 | [2/6] 校验 sha256… |
| src/main/devenv.ts:1061 | sha256 不匹配（期望 {a}… 实得 {b}…） |
| src/main/devenv.ts:1064 | [3/6] 解压中… |
| src/main/devenv.ts:1076 | [5/6] 链接命令到 ~/usr/local/bin… |
| src/main/devenv.ts:1105 | 别名 {bare} → {hit} |
| src/main/devenv.ts:1111 | [6/6] 配置 PATH 并验证… |
| src/main/devenv.ts:1122 | ✓ 安装完成 |
| src/main/devenv.ts:1130 | [1/3] 卸载中… |
| src/main/devenv.ts:1137 | [3/3] 完成 |
| src/main/devenv.ts:1138 | ✓ 已卸载（当前 → {next}） |
| src/main/devenv.ts:1145 | [3/3] 完成 |
| src/main/devenv.ts:1146 | ✓ 已卸载 |
| src/main/devenv.ts:1155 | 版本 {ver} 不存在 |
| src/main/devenv.ts:1156 | [1/3] 切换中… |
| src/main/devenv.ts:1159 | [2/3] 确保 PATH… |
| src/main/devenv.ts:1161 | [3/3] 验证… |
| src/main/devenv.ts:1170 | ✓ 已切换到 {ver} |
