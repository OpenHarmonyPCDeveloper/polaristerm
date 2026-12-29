# 会话侧栏与连接对话框（sessions）：界面审视

- 审视时间：2026-12-20（最终一批截图在 16:37 之后拍完；报告首次落盘前后读时钟为 19:12 与 19:20；之后对照源码逐条核对并修订，修订完成时读时钟为 19:24）
- 截图目录（没有带进仓库）：sessions-04/（124 张截图加 index.json）
- 涉及的组件（polaristerm 仓库，只读）：
  - `src/renderer/src/SessionSidebar.tsx`（会话侧栏）
  - `src/renderer/src/SessionManager.tsx`（新建连接引导窗）
  - `src/renderer/src/SshConnect.tsx`（快速连接地址解析、SSH 密码框）
  - `src/renderer/src/Ask.tsx`（确认框与输入框）
  - `src/renderer/src/App.tsx`（主机密钥确认框、连接流程、「存当前」、快速连接框所在的标签页栏）
  - `src/renderer/src/app.css`、`src/renderer/src/styles/tokens.css`（样式）

说明：下文的尺寸都是界面上的逻辑像素（截图是 2 倍像素），文字的字号、颜色、对比度取自截图目录里的 `index.json`；标着「实测」的数值是另用脚本在加载环境里量的。示例数据里的主机名、账号都是示例值。

## 一、结论

1. 侧栏本身的结构是清楚的（收藏、未分组、按组、过滤、在线圆点、相对时间都在），最弱的是两处：地址几乎每条都被截断，端口看不到；出错和加载中都显示成「没有档案」。
2. 连接流程里有七处会让人卡住或误解，应当最先改：主机密钥确认框被密码框的遮罩盖住，按钮点不到；SSH 密码框的标题在深色主题下几乎看不见；连接过程中点「取消」不会撤回连接；只填密钥名称、不填密码时无法连接；在新建连接窗点「连接」时，连接失败也会把档案存下来；配置了跳板机的档案在跳板机没有密码时不声不响地直连；快速连接框里无法识别的输入被直接清空，没有任何提示。
3. 新建连接窗的问题集中在反馈：必填项为空时按钮变灰却不说明原因，保存失败和 VNC、Telnet 连接失败都没有任何提示，关闭按钮和禁用按钮在深色主题下显示不对。
4. 已保存的档案、收藏、分组在界面上都不能修改，只能删除后重建；右键菜单在列表底部会被裁掉，点别处也不关闭。
5. 共 40 条问题：P1（影响使用或理解）11 条，P2（影响观感与效率）21 条，P3（细节打磨）8 条。

## 二、覆盖清单

| 界面块 | 状态 | 截图文件名 | 说明 |
|---|---|---|---|
| 会话侧栏 | 正常显示（收藏 1、未分组 1、两个分组共 3 条） | sessions-sidebar-main.png、sessions-sidebar-sidebar.png、sessions-sidebar-list.png | 启动后的样子 |
| 会话侧栏 | 底部「新建」「存当前」按钮 | sessions-sidebar-foot.png、sessions-sidebar-main.png | 在列表下方，始终可见 |
| 会话侧栏 | 收起一个组、全部收起 | sessions-sidebar-group-collapsed.png、sessions-sidebar-sidebar-group-collapsed.png、sessions-sidebar-all-collapsed.png、sessions-sidebar-sidebar-all-collapsed.png | 箭头方向随之变化 |
| 会话侧栏 | 过滤有结果、按用户名匹配、没有结果 | sessions-sidebar-search-hit.png、sessions-sidebar-sidebar-search-hit.png、sessions-sidebar-search-user.png、sessions-sidebar-search-miss.png、sessions-sidebar-sidebar-search-miss.png | 没有结果时列表区空白 |
| 会话侧栏 | 没有档案 | sessions-empty-sidebar-empty.png、sessions-empty-sidebar.png | 空状态文字 |
| 会话侧栏 | 加载中、加载完成 | sessions-loading-sidebar-loading.png、sessions-loading-sidebar.png、sessions-loading-sidebar-loaded.png | 接口延迟 6 秒；加载中的样子与没有档案相同 |
| 会话侧栏 | 读取出错 | sessions-error-sidebar-error.png、sessions-error-sidebar.png | 接口报错；界面上没有出错说明 |
| 会话侧栏 | 在线圆点与相对时间 | sessions-sidebar-online.png、sessions-sidebar-sidebar-online.png、sessions-sidebar-online-unfavorite.png、sessions-sidebar-sidebar-online-unfavorite.png | 没有收藏的档案在线时出现绿点；收藏的档案没有绿点 |
| 会话侧栏 | 鼠标停在档案上 | sessions-sidebar-hover-item.png、sessions-sidebar-list-hover.png | 出现删除图标 |
| 会话侧栏 | 右键菜单 | sessions-sidebar-ctx-menu.png、sessions-sidebar-list-ctx.png、sessions-sidebar-ctx-ftp.png、sessions-sidebar-list-ctx-ftp.png、sessions-sidebar-ctx-menu-stays.png | 带转发规则的档案、FTP 档案、点别处之后 |
| 会话侧栏 | 菜单项的结果 | sessions-sidebar-ctx-sftp-result.png、sessions-sidebar-ctx-fwd-result.png | 只打开了对应的面板 |
| 会话侧栏 | 侧栏收起 | sessions-sidebar-sidebar-collapsed.png、sessions-sidebar-tabbar-collapsed.png | 标签页栏右侧的「会话」按钮 |
| 会话侧栏 | 档案很多、名称很长、其他协议的档案 | sessions-sidebar-more-main.png、sessions-sidebar-more-sidebar.png、sessions-sidebar-more-scrolled-bottom.png、sessions-sidebar-more-ctx-bottom.png、sessions-sidebar-more-sidebar-ctx-bottom.png | 32 条档案；列表底部右键时菜单被裁掉 |
| 会话侧栏 | 单击档案 | sessions-sidebar-click-profile.png、sessions-jump-skip-direct.png、sessions-jump-skip-via-jump.png | 没有存密码时弹出密码框；配置了跳板机的档案直连与经跳板机时界面相同 |
| 会话侧栏 | 点 RDP 档案 | sessions-sidebar-more-rdp-profile.png、sessions-sidebar-more-rdp-profile-dialog.png | 弹出带输入框的提示 |
| 新建连接窗 | SSH，主机留空、用户名清空、填好 | sessions-manager-ssh.png、sessions-manager-ssh-dialog.png、sessions-manager-ssh-foot.png、sessions-manager-ssh-no-user.png、sessions-manager-ssh-filled.png | 前两种状态按钮变灰 |
| 新建连接窗 | SSH，密钥认证、高级设置与跳板机 | sessions-manager-ssh-key.png、sessions-manager-ssh-key-dialog.png、sessions-manager-ssh-adv.png、sessions-manager-ssh-adv-dialog.png | |
| 新建连接窗 | SFTP、FTP、VNC、RDP、Telnet、串口 | sessions-manager-sftp.png、sessions-manager-ftp.png、sessions-manager-vnc.png、sessions-manager-rdp.png、sessions-manager-rdp-dialog.png、sessions-manager-telnet.png、sessions-manager-serial.png、sessions-manager-serial-dialog.png | 七个协议的表单都有 |
| 新建连接窗 | 最近连接为空、点最近连接的一条 | sessions-empty-manager-empty.png、sessions-empty-manager-empty-dialog.png、sessions-empty-manager-empty-adv.png、sessions-manager-recent-fill.png | |
| 新建连接窗 | 仅保存：之前、成功、接口报错 | sessions-manager-before-save.png、sessions-manager-after-save.png、sessions-manager-after-save-sidebar.png、sessions-manager-save-error-save-failed.png | 成功时没有提示；失败时没有说明 |
| 新建连接窗 | 点「连接」：SSH 要密码、VNC 成功、VNC 失败、串口失败 | sessions-manager-connect-ssh-asks-password.png、sessions-manager-vnc-ok-connect-vnc-ok.png、sessions-manager-connect-vnc-failed.png、sessions-manager-connect-serial-failed.png、sessions-manager-connect-serial-failed-dialog.png | |
| 新建连接窗 | 填了内容后点窗口外面 | sessions-manager-dismiss-loses-input.png | 窗口关闭，内容丢失 |
| SSH 密码框 | 空、密钥认证、已输入、连接中、连接失败 | sessions-ssh-dialog-idle.png、sessions-ssh-dialog-dialog.png、sessions-ssh-dialog-key-auth.png、sessions-ssh-dialog-dialog-key.png、sessions-ssh-dialog-filled.png、sessions-ssh-dialog-connecting.png、sessions-ssh-dialog-dialog-connecting.png、sessions-ssh-dialog-failed.png、sessions-ssh-dialog-dialog-failed.png | |
| SSH 密码框 | 连接中取消、取消后再连、请求随后返回、按 Esc | sessions-ssh-dialog-cancelled.png、sessions-ssh-dialog-reopen-stuck.png、sessions-ssh-dialog-dialog-reopen-stuck.png、sessions-ssh-dialog-cancel-then-connected.png、sessions-ssh-dialog-escape.png | |
| 主机密钥确认 | 出现、按 Esc、点「信任并连接」 | sessions-hostkey-hostkey.png、sessions-hostkey-dialog.png、sessions-hostkey-hostkey-escape.png、sessions-hostkey-hostkey-trusted.png | |
| 主机密钥确认 | 密码框还开着时出现 | sessions-hostkey-over-ssh-under-dialog.png、sessions-hostkey-over-ssh-click-through.png | 确认框被压在密码框下面 |
| 确认与输入框 | 删除档案确认、删除之后 | sessions-ask-delete-confirm.png、sessions-ask-delete-confirm-dialog.png、sessions-ask-deleted.png | |
| 确认与输入框 | 重命名会话 | sessions-ask-rename.png、sessions-ask-rename-dialog.png、sessions-ask-rename-typed.png、sessions-ask-renamed.png | |
| 确认与输入框 | 存当前：有活动连接、没有活动连接 | sessions-ask-save-current.png、sessions-ask-save-current-dialog.png、sessions-ask-save-current-done.png、sessions-empty-save-current-nossh.png、sessions-empty-save-current-nossh-dialog.png | |
| 快速连接框 | 占位、获得焦点、输入之后、只输入主机名 | sessions-quick-placeholder.png、sessions-quick-focused.png、sessions-quick-typed.png、sessions-quick-host-only.png、sessions-quick-box.png、sessions-quick-box-focused.png、sessions-quick-box-typed.png | |
| 快速连接框 | 输入无法识别的内容、输入 rdp:// 地址 | sessions-quick-unparsed.png、sessions-quick-rdp-url.png、sessions-quick-rdp-url-dialog.png | |
| 浅色主题对照 | 侧栏、新建连接窗、密码框、主机密钥、删除确认 | sessions-light-sidebar.png、sessions-light-manager.png、sessions-light-manager-dialog.png、sessions-light-ssh-dialog.png、sessions-light-hostkey.png、sessions-light-ask.png | 缺省是深色主题，这里只做对照 |

## 三、问题清单

### 会话侧栏

**S-01 读取档案出错、还在读取时，侧栏都显示成「没有档案」**
- 类别：操作流程与反馈　　先后：P1
- 位置：会话侧栏的列表区；sessions-error-sidebar-error.png、sessions-loading-sidebar-loading.png，对照 sessions-empty-sidebar-empty.png。
- 现象：接口报错（替身返回「读取会话档案失败：数据库被锁定」）和接口迟迟不返回这两种情况下，侧栏显示的内容与真的没有档案时完全相同：标题旁的计数是 0，「我的会话 · 0」，下面是同一段引导文字。
- 为什么是问题：用户会以为档案丢了或者从未保存过，看不出是出错了还是在读取，也没有办法重试。出错没有说明，属于影响理解的问题。
- 证据：三张截图的侧栏部分相同；`index.json` 里出错那张与空状态那张的侧栏文字一致（空状态文字 9.5px，对比度 3.51:1）。代码里读取失败时什么都不做（`catch` 里只有注释），也没有「正在读取」的状态。
- 建议：分成三种显示。读取中显示「正在读取档案…」；读取失败显示「档案读取失败」和原因，并给出「重试」按钮；只有确认没有档案时才显示引导文字。
- 代码位置：`SessionSidebar.tsx:61–69`（读取与出错处理）、`160–165`（空状态文字）。

**S-02 过滤没有结果时列表区一片空白，计数也不跟着变**
- 类别：操作流程与反馈　　先后：P2
- 位置：会话侧栏；sessions-sidebar-search-miss.png、sessions-sidebar-sidebar-search-miss.png，对照 sessions-sidebar-search-hit.png。
- 现象：在过滤框里输入「zzz」后，列表区什么都没有，没有「没有匹配的档案」之类的说明。输入「build」匹配到 1 条时，「我的会话 · 5」和标题旁的「5」仍然是 5。
- 为什么是问题：空白不能区分「没有匹配」和「加载失败」；计数与看到的条数不一致，让人怀疑过滤是否生效。
- 证据：截图；计数取的是档案总数而不是过滤后的数量（`SessionSidebar.tsx:149`、`159`）。另外占位文字写的是「过滤名称 / 主机」，但按用户名「dba」也能搜到（sessions-sidebar-search-user.png）。
- 建议：没有结果时在列表区显示「没有匹配「zzz」的档案」；过滤时计数显示「1 / 5」；占位文字改成与实际一致的「筛选名称、地址或用户名」。
- 代码位置：`SessionSidebar.tsx:72–83`（过滤）、`149`、`153–154`、`159`。

**S-03 档案地址几乎每条都被截断，端口看不到**
- 类别：布局与信息层级　　先后：P2
- 位置：会话侧栏每个档案的第二行；sessions-sidebar-list.png、sessions-sidebar-more-sidebar.png。
- 现象：五条示例档案的地址全部显示成「deploy@jump.exam…」「FTP anonymous@fi…」「dba@db1.example.c…」这样，端口都被截掉。VNC、RDP、串口档案的地址以协议名开头（「VNC vnc.example…」），同样看不到端口。
- 为什么是问题：地址是用来区分档案的主要信息；同一台主机的 22 端口和 2222 端口、用户名不同的两个账号，在列表里看不出区别。
- 证据（实测）：侧栏宽 172px；地址行能用的宽度是 92–101px，完整地址需要 119–184px（「deploy@jump.example.com:22」需要 140px，只显示了一部分）。右侧的相对时间占 24–38px。地址字号 9px。
- 建议：把时间从地址行挪走（放到名称行的右侧，或只在鼠标停上时显示），把整行宽度让给地址；地址字号从 9px 提到 10.5–11px；空间仍不够时在行尾用省略号，并在鼠标停上时显示完整地址（现在已有悬停提示，可以保留）。
- 代码位置：`SessionSidebar.tsx:100–111`（第二行的结构）、`app.css:714–723`（侧栏宽度）、`774–781`、`1927–1928`、`1943`。

**S-04 侧栏文字偏小，辅助文字的对比度不够**
- 类别：字体与排版　　先后：P2
- 位置：会话侧栏各处；sessions-sidebar-list.png、sessions-empty-sidebar.png。
- 现象：档案名称 10.5px，地址 9px，相对时间和分组计数 8.5px，区块标题「我的会话 · 5」和标题旁的计数 9px。区块标题、计数、分组计数、空状态文字都是深灰色，对比度只有 3.1–3.5。
- 为什么是问题：常用的辨识标准是文字对比度不低于 4.5:1；这些文字是理解列表结构（哪个组、有几条）和上手引导（空状态）的关键，却最难看清。8.5px 在 2 倍屏幕上相当于很小的印刷字号，长时间看容易累。
- 证据（`index.json`）：「我的会话 · 5」9px，rgb(113,113,122) 在 rgb(28,28,32) 上，对比度 3.51:1；标题旁计数 9px，3.12:1；分组计数 8.5px，3.51:1；空状态文字 9.5px，3.51:1；地址与时间 rgb(161,161,170)，6.63:1；名称 rgb(250,250,250)，16.27:1。
- 建议：名称不小于 11.5px，地址不小于 10.5px，时间与计数不小于 9.5px；辅助文字改用对比度不低于 4.5:1 的颜色（现在地址用的 rgb(161,161,170) 就够）。
- 代码位置：`app.css:1617–1624`（区块标题）、`1651–1656`（分组计数）、`1657–1662`（空状态）、`773`、`780–781`、`1943`；`SessionSidebar.tsx:149`（标题旁计数，样式在 `app.css:732`）。

**S-05 收藏的档案看不出是否在线**
- 类别：各部分之间的一致性　　先后：P2
- 位置：会话侧栏「收藏」组；sessions-sidebar-online.png（对照 sessions-sidebar-online-unfavorite.png）。
- 现象：连上 jump.example.com 之后，「跳板机」前面仍然只是黄色的星标；再连上 build.example.com，没有收藏的「构建服务器」前面出现了绿点。
- 为什么是问题：同一个列表里，有的档案能显示在线状态，有的不能；用户会以为收藏的档案没有连上。
- 证据：截图；代码里收藏的档案固定画星标，其余的档案才画带在线状态的圆点。
- 建议：星标与在线圆点并排显示（星标在前、圆点在后），或者在线时给整行加一个左边框或底色，与是否收藏无关。
- 代码位置：`SessionSidebar.tsx:92–94`。

**S-06 删除图标只有鼠标停上去才出现，可点击的范围只有 14×14**
- 类别：操作流程与反馈　　先后：P2
- 位置：每个档案名称行的右端；sessions-sidebar-hover-item.png、sessions-sidebar-list-hover.png。
- 现象：鼠标停在档案上时右端出现垃圾桶图标；鼠标移开就消失。
- 为什么是问题：功能只能靠鼠标发现，触屏和键盘用户找不到；可点击的范围太小，容易点偏，而点偏的后果是直接发起连接。
- 证据（实测）：图标容器是 14×14 的 `span`（里面的图标 10px，内边距 2px），平时不透明度为 0，不能通过 Tab 键选中。常用的可点击目标建议不小于 24×24。
- 建议：图标改为始终可见的按钮（可以比名称淡一些），点击范围不小于 24×24，并支持键盘聚焦；删除入口同时放进右键菜单。
- 代码位置：`SessionSidebar.tsx:96–98`；`app.css:1630–1639`。

**S-07 已保存的档案、收藏和分组都不能在界面上修改**
- 类别：操作流程与反馈　　先后：P1
- 位置：会话侧栏、右键菜单、「会话」菜单；sessions-sidebar-ctx-menu.png、sessions-sidebar-main.png。
- 现象：侧栏能显示收藏和分组，但界面上没有收藏或取消收藏、新建或改名分组、把档案移到分组的入口。档案保存后也不能修改：主机、端口、用户名写错了，只能删除后重新填写，存好的密码会一起删掉。
- 为什么是问题：这是保存档案之后必然会用到的操作，现在找不到做法。
- 证据：右键菜单只有「SSH 终端」「SFTP 文件」「FTP 文件」「转发规则」四项（`SessionSidebar.tsx:112–129`）；「会话」菜单只有「快速连接」「新建连接」「保存当前会话」「凭证保管库」（`App.tsx:82–88`）；界面代码只调用了保存、删除、读取密码、标记使用这四个档案接口，主进程提供的 `sessSaveGroup`、`sessDeleteGroup` 没有任何界面调用；「favorite」「groupId」两个属性只在侧栏里用于显示。
- 建议：右键菜单增加「编辑」「重命名」「收藏 / 取消收藏」「移动到分组」「删除」；「新建连接」窗复用为编辑窗；侧栏标题旁增加管理分组的入口。
- 代码位置：`SessionSidebar.tsx:112–129`；`App.tsx:82–88`、`757–761`；`src/preload/index.ts`（`sessSaveGroup`、`sessDeleteGroup`）。

**S-08 配置了跳板机的档案，在跳板机没有存密码时不声不响地直连目标主机**
- 类别：操作流程与反馈　　先后：P1
- 位置：单击档案后的连接过程；sessions-jump-skip-direct.png、sessions-jump-skip-via-jump.png。
- 现象：「数据库主库」设置了经「跳板机」连接。跳板机没有存密码时单击它，应用直接去连目标主机，没有任何提示；新开的标签页与经跳板机连接时完全一样，都叫「数据库主库」。
- 为什么是问题：用户设置跳板机通常是因为目标主机只能从跳板机访问。直连会以「连接超时」之类的错误失败，用户却不知道原因；能连上的时候，连接又绕开了用户指定的路线。
- 证据（实测，在加载环境里记录连接参数）：跳板机没有密码时，发出的连接参数里没有跳板机；跳板机有密码时才有。两张截图的界面相同。代码里跳板机取不到密码时按直连处理，注释写的是「跳板解析失败按直连」。
- 说明：这条的界面证据是「看不出区别」，连接参数的证据来自加载环境里替身记录的调用，需要在真机上确认一次。
- 建议：跳板机没有可用凭证时弹出一个说明框（「跳板机『跳板机』没有保存密码」），让用户选择「输入跳板机密码」「直接连接」「取消」；连接成功后在标签页标题或状态栏标出「经跳板机」。
- 代码位置：`App.tsx:660–670`（单击档案）、`720–729`（新建连接窗点「连接」）。

**S-09 空状态的引导文字折行别扭，只提到一个入口**
- 类别：文案　　先后：P2
- 位置：会话侧栏没有档案时；sessions-empty-sidebar.png。
- 现象：文字是「连接 SSH 后点底部「存当前」保存为档案，」换行「下次单击即可免密直连。」，第一行以逗号结尾被硬生生断开。
- 为什么是问题：底部有两个按钮，文字只提到「存当前」，没有提到「新建」；第一次使用的人不知道可以从哪里建立第一个档案。文字的对比度只有 3.51:1（见 S-04）。
- 证据：截图；文字 9.5px，对比度 3.51:1；代码里用 `<br />` 固定了折行位置。
- 建议：改为「还没有会话档案。点「新建连接」创建一个，或连接 SSH 后点「存当前」保存当前连接。」，不加固定折行，按宽度自动换行。
- 代码位置：`SessionSidebar.tsx:160–165`。

### 右键菜单

**S-10 对列表靠下的档案右键时，菜单被裁掉，完全看不到**
- 类别：操作流程与反馈　　先后：P1
- 位置：档案较多、列表滚动到底部时，对最后几条档案右键；sessions-sidebar-more-ctx-bottom.png、sessions-sidebar-more-sidebar-ctx-bottom.png。
- 现象：对最后一条「节点 28」右键后，界面上看不到菜单，只在条目下方露出一条细细的圆角边。
- 为什么是问题：右键之后什么都不出现，用户会以为菜单坏了或这条档案没有菜单。
- 证据：截图；菜单固定画在条目的下方（`top: 100%`），而列表区域会裁掉超出自己范围的内容（`overflow: auto`），条目靠近底部时菜单就落在列表外面。
- 建议：菜单改为画在列表之外（跟随整个窗口定位），靠近底部时向上展开；或者按鼠标位置弹出。
- 代码位置：`app.css:2519–2530`（菜单位置）、`752`（列表的裁切）、`2537`；`SessionSidebar.tsx:112–129`。

**S-11 右键菜单点别处不关闭**
- 类别：操作流程与反馈　　先后：P2
- 位置：右键菜单打开后；sessions-sidebar-ctx-menu-stays.png。
- 现象：菜单打开后，按 Esc、点侧栏标题、点终端区域，菜单都还开着。点另一条档案会关掉菜单，但同时也连接了那条档案。
- 为什么是问题：菜单一直挡着下面的档案；想关掉菜单时点到别的档案会直接发起连接。
- 证据：截图（点标题之后菜单还在）；实测按 Esc、点菜单栏空白处、点侧栏标题、点终端区域之后菜单都仍然存在。代码里只有再次右键同一条档案或点菜单项才会关闭。
- 建议：打开菜单时监听窗口上的点击、Esc 和滚动，任何一处触发都关闭菜单；点另一条档案时只切换菜单，不连接。
- 代码位置：`SessionSidebar.tsx:86–90`、`112–129`。

**S-12 菜单项不随档案的协议变化，其中两项只打开面板**
- 类别：操作流程与反馈　　先后：P2
- 位置：右键菜单；sessions-sidebar-ctx-ftp.png、sessions-sidebar-ctx-sftp-result.png、sessions-sidebar-ctx-fwd-result.png。
- 现象：对 FTP 档案「文件服务器」右键，菜单里照样有「SSH 终端」和「SFTP 文件」。点「SFTP 文件」只是打开了文件传输面板，没有用这条档案发起连接；「FTP 文件」「转发规则（2）」同样只是打开面板。
- 为什么是问题：菜单项承诺的动作没有发生，用户会以为档案坏了；对 FTP 档案显示「SSH 终端」会误导。
- 证据：截图；代码里前三项对所有档案都显示，点下去只是切换到对应的面板，旁边的注释写着「TODO 自动连接（等签名修好后实现）」。
- 建议：按协议显示菜单项（SSH 档案显示「连接」「SFTP 文件」，FTP 档案显示「FTP 文件」）；面板与档案的联动做完之前，先不显示做不到的菜单项。
- 代码位置：`SessionSidebar.tsx:112–129`；`App.tsx:1318–1323`。

**S-13 右键菜单盖住下面的档案**
- 类别：布局与信息层级　　先后：P3
- 位置：右键菜单；sessions-sidebar-list-ctx.png。
- 现象：菜单画在档案的下方、靠右对齐，压住了下面的组标题「开发环境」和档案「构建服务器」。
- 为什么是问题：菜单不是出现在鼠标旁边，而是固定在条目下方，会遮住相邻的内容。
- 证据（实测）：条目位于 x 6、y 329，宽 159、高 40；菜单位于 x 31、y 369，宽 130、高 100，正好从条目底边开始，盖住两行。
- 建议：菜单按鼠标位置弹出，空间不够时换方向。
- 代码位置：`app.css:2519–2530`。

### 新建连接窗

**S-14 点「连接」时，连接失败也会把档案存下来，而且默认勾选、不判重**
- 类别：操作流程与反馈　　先后：P1
- 位置：新建连接窗底部的复选框「连接后保存为档案」；sessions-manager-connect-vnc-failed.png、sessions-manager-connect-serial-failed.png，对照 sessions-manager-before-save.png。
- 现象：复选框默认是勾选的。场景里先点一次「仅保存」，再点三次「连接」（SSH 要密码、VNC 被拒绝、串口失败），侧栏的档案数从 5 涨到 9。三次点「连接」各新增一条档案：「ask.example.com」「vnc.example.com」「serial-bridge.example.com」（名称留空时用主机名当名称），其中后两条对应的连接其实都失败了。
- 为什么是问题：文字说的是「连接后保存」，实际在连接之前就保存了，失败也照存不误；每次连接都会新增一条，不检查是否已有同主机、同账号的档案，侧栏很快被重复和无用的档案塞满。
- 证据：`index.json` 记录的侧栏内容：点「仅保存」前 5 条，保存后 6 条，点「连接」连接 SSH 后 7 条，VNC 失败后 8 条，串口失败后 9 条。代码里保存发生在连接之前，不看连接结果。复选框的初始值是勾选。
- 建议：连接成功后再保存；复选框默认不勾选，或改名为「同时保存为档案」；保存前按「协议、主机、端口、用户名」判重，已有相同的档案时更新那一条。
- 代码位置：`App.tsx:757–761`（先保存再连接）、`707–714`（保存）；`SessionManager.tsx:76`（默认勾选）、`238–241`。

**S-15 保存失败、VNC 和 Telnet 连接失败时，界面上没有任何说明**
- 类别：操作流程与反馈　　先后：P1
- 位置：新建连接窗点「仅保存」或「连接」之后；sessions-manager-save-error-save-failed.png、sessions-manager-connect-vnc-failed.png。
- 现象：保存时接口报错（替身返回「写入档案失败：磁盘已满」），窗口照常关闭，侧栏里没有这条档案，没有出错说明。VNC 连接被拒绝时，窗口关闭后什么也没有发生。
- 为什么是问题：用户以为已经保存或正在连接，实际都没有成功，而且无从得知原因。出错没有说明，是影响使用的问题。
- 证据：截图；代码里保存档案没有出错处理，错误只出现在控制台（上一批截图的运行记录里有一条未处理的页面错误「写入档案失败：磁盘已满」）；VNC 和 Telnet 失败时只把错误写进一个状态变量，没有任何界面显示它。
- 建议：保存失败时窗口不关闭，在按钮上方显示「保存失败：原因」和「重试」；VNC、Telnet 连接失败时在窗口顶部或右下角显示一条提示，写明主机和原因，停留几秒钟。
- 代码位置：`App.tsx:707–714`（保存）、`570–583`（VNC）、`603–608`（Telnet）。

**S-16 必填项为空时按钮变灰，没有说明原因，也没有必填标记**
- 类别：操作流程与反馈　　先后：P2
- 位置：新建连接窗的底栏与「主机」「用户名」两项；sessions-manager-ssh-dialog.png、sessions-manager-ssh-foot.png、sessions-manager-ssh-no-user.png。
- 现象：窗口刚打开时主机为空，「仅保存」「连接」都是灰的；把用户名清空后两个按钮又变灰。两个字段旁边没有必填标记，也没有「请填写主机」之类的提示。
- 为什么是问题：按钮为什么不能点，要靠用户自己猜；这是新手第一次打开窗口就会遇到的状态。
- 证据：截图；底栏里没有任何说明文字；字段标签是 10px 的灰色文字「名称」「主机」「用户名」，没有区分必填和选填。
- 建议：必填项的标签加星号或「必填」；按钮变灰时在底栏左侧显示原因（「请填写主机地址」「请填写用户名」）；或者在用户离开字段时就在字段下方提示。
- 代码位置：`SessionManager.tsx:102`（判定条件）、`243–248`（按钮）。

**S-17 右上角的关闭按钮在深色主题下是一块白色方块**
- 类别：颜色与风格　　先后：P2
- 位置：新建连接窗右上角；sessions-manager-ssh-dialog.png（右上角）。
- 现象：关闭按钮是一个浅白色的方块，里面的叉号很淡，几乎看不清。SSH 密码框右上角的关闭按钮没有底色，叉号是灰色的，两者明显不是同一种样式。
- 为什么是问题：这是深色界面里唯一一块白色，很抢眼，像是一个没画完的控件；叉号与底色的对比度只有约 2.3:1，不容易认出是关闭按钮。
- 证据（实测）：这个关闭按钮是 `button` 元素，26×26，背景 rgb(240,240,240)，边框 2px 突起的黑色，图标颜色 rgb(161,161,170)；样式表里给它的类没有写背景和边框（注释写的是「全应用对话框统一」），所以这个 `button` 元素显示的是浏览器给按钮的默认外观；SSH 密码框里用同一样式的是一个 `div`，没有这个问题。
- 建议：关闭按钮统一用透明底、无边框的样式（同 SSH 密码框），图标颜色用次要文字色，鼠标停上时再加浅色底。
- 代码位置：`SessionManager.tsx:129`；`app.css:189–195`；对照 `SshConnect.tsx:54`。

**S-18 禁用状态的「连接」按钮是一块实心灰色，字看不清**
- 类别：颜色与风格　　先后：P2
- 位置：新建连接窗和 SSH 密码框的底栏；sessions-manager-ssh-dialog.png、sessions-ssh-dialog-dialog.png。
- 现象：不能点的「连接」仍然是一块实心的灰色，比旁边能点的「取消」还显眼；按钮上的字很淡。
- 为什么是问题：实心按钮通常表示可以操作，这里却是不能点的；字与按钮底的对比度很低，认不出按钮上写的是什么。SSH 密码框一打开就是这个状态。
- 证据（实测）：按钮底色 rgb(161,161,170)，文字 rgb(24,24,27)，整个按钮的不透明度是 0.55；按不透明度合成后，文字与按钮底的对比度约为 1.3:1。禁用样式里虽然写了改文字颜色，但它的优先级低于主按钮自己的文字颜色，对主按钮不起作用，只有不透明度生效。
- 建议：禁用状态改为浅色描边、灰色文字（同「仅保存」禁用时的样子），不保留实心底色；并配合 S-16 的原因说明。
- 代码位置：`app.css:97–102`（主按钮）、`1955`（禁用样式）；`SessionManager.tsx:245`；`SshConnect.tsx:117–125`。

**S-19 填了内容后点窗口外面，窗口直接关闭，内容全部丢失**
- 类别：操作流程与反馈　　先后：P2
- 位置：新建连接窗；sessions-manager-dismiss-loses-input.png。
- 现象：填好名称「生产跳板」和主机后，在窗口外面点了一下，窗口关闭，再打开是空的，没有询问。
- 为什么是问题：填了半截的表单因为一次误点就没了。
- 证据：截图；窗口的遮罩层绑定了关闭动作。
- 建议：表单有内容时点窗口外面不关闭，或者先询问「放弃已填写的内容？」；窗口用 Esc 或关闭按钮关闭时同样处理。
- 代码位置：`SessionManager.tsx:121`。

**S-20 表单内容少时，右侧留下一大片空白**
- 类别：留白与间距　　先后：P2
- 位置：新建连接窗右侧的表单区；sessions-manager-ssh-dialog.png、sessions-manager-vnc.png、sessions-manager-telnet.png。
- 现象：窗口高 497px，高度由左边的协议栏决定。SSH 表单收起高级设置时，表单区下方大约有 165px 是空的；VNC 和 Telnet 只有「名称」「主机」两行，下方大约有 290px 是空的，占表单区的四分之三以上。
- 为什么是问题：表单挤在上面一大块空着，底部按钮离最后一个字段很远，视线要在空白上走一段。
- 证据（实测）：表单区从 y 298 到 677，高 379px；SSH 表单的最后一项「高级设置」在 y 498–512；Telnet 表单的最后一项在 y 383 左右结束。
- 建议：窗口高度随表单内容变化（设定一个最小高度）；或者在空白处放一段针对所选协议的简短说明。
- 代码位置：`app.css:197` 起（`.sm-dialog`、`.sm-body`、`.sm-left`、`.sm-form` 一组样式）。

**S-21 「跳板」下拉里列出了 FTP 档案**
- 类别：操作流程与反馈　　先后：P2
- 位置：新建连接窗 → 高级设置 → 跳板；sessions-manager-ssh-adv-dialog.png（下拉收起时的样子）。
- 现象：跳板机的候选是全部档案，只排除了串口和 Telnet，FTP 档案「文件服务器」也在列表里。
- 为什么是问题：跳板机只能是 SSH 连接；选了 FTP 档案做跳板机，连接必然失败，而且没有提示。
- 证据（实测）：替身数据下的候选是「（无）、跳板机、构建服务器、数据库主库、备份机、文件服务器」，最后一项是 FTP 档案。下拉展开后的样子截不到（原因见第五节）。
- 建议：只列出 SSH 和 SFTP 档案；当前正在编辑的档案自身也排除。
- 代码位置：`SessionManager.tsx:218`。

**S-22 「密钥名」的占位文字指向一个当前看不到的面板**
- 类别：文案　　先后：P2
- 位置：新建连接窗，认证选「密钥」时；sessions-manager-ssh-key-dialog.png。
- 现象：字段占位文字是「密钥管理中的名称」，但应用里现在没有可以打开的密钥管理面板。
- 为什么是问题：用户不知道去哪里添加密钥，也不知道这里该填什么。
- 证据：截图；密钥管理面板在隐藏列表里（`App.tsx:260`），界面上没有入口。
- 建议：占位文字改为「密钥名称」，旁边加一句说明（「填写已添加的密钥名称」），并给出添加密钥的入口；入口做好之前，说明密钥文件放在哪里。
- 代码位置：`SessionManager.tsx:198–201`；`App.tsx:260`。

**S-23 远程桌面暂不可用的提示是开发者口吻，三处说法还不一样**
- 类别：文案　　先后：P2
- 位置：新建连接窗的 RDP 表单、快速连接框输入 `rdp://` 地址、单击 RDP 档案；sessions-manager-rdp-dialog.png、sessions-quick-rdp-url-dialog.png、sessions-sidebar-more-rdp-profile-dialog.png。
- 现象：三处的文字分别是「RDP 直连暂禁用（native 崩溃待修），可先用 VNC」「RDP 直连暂禁用（native 崩溃待修）：目标 example.com。VNC 可用 vnc:// 替代」「RDP 直连暂禁用（native 崩溃待修）：可先用 VNC 替代」。
- 为什么是问题：「native 崩溃待修」是开发过程中的说法，用户看不懂也不知道与自己有什么关系；三处的标点和说法各不相同。
- 证据：截图。
- 建议：统一为「远程桌面（RDP）暂不可用，请改用 VNC 连接。」，详细原因放在「了解更多」里。
- 代码位置：`SessionManager.tsx:103`；`App.tsx:619`、`654`、`752`。

**S-24 「仅保存」成功后没有任何提示**
- 类别：操作流程与反馈　　先后：P3
- 位置：新建连接窗点「仅保存」之后；sessions-manager-after-save.png、sessions-manager-after-save-sidebar.png。
- 现象：窗口直接关闭，侧栏多出一条新档案，没有「已保存」的提示。
- 为什么是问题：新档案出现在侧栏中间位置（未分组的末尾），不显眼；配合 S-15（保存失败也没有提示），用户无法从界面上分辨成功和失败。
- 证据：截图。
- 建议：保存成功后在窗口附近显示一条短提示「已保存「新保存的档案」」，并在侧栏里短暂高亮新档案。
- 代码位置：`App.tsx:757–761`。

**S-25 端口输入框没有可见标签；高级设置里的字段比上面的字段缩进 12px**
- 类别：对齐　　先后：P3
- 位置：新建连接窗；sessions-manager-ssh-dialog.png、sessions-manager-ssh-adv-dialog.png。
- 现象：「主机」一行右边有一个窄框（预填 22），没有标签，只有鼠标停上去才出现「端口」的提示。展开高级设置后，「保活秒」「跳板」「编码」的标签和输入框都比上面的「名称」「主机」向右错了 12px。
- 为什么是问题：没有标签的输入框要靠猜；缩进让高级设置看起来像另一套表单，左右两列的边线对不上。
- 证据（实测）：上方字段的标签在 x 702，输入框在 x 762；高级设置里的标签在 x 714，输入框在 x 774。端口框宽 72px。
- 建议：端口框加上标签「端口」（或把「主机」一行拆成「主机」「端口」两个字段）；高级设置的标签与输入框和上方的字段对齐，只用一条分隔线或较淡的底色表示它是高级部分。
- 代码位置：`SessionManager.tsx:159–166`（端口框）、`211–229`（高级设置）；`app.css:197` 起（`.sm-field-label`、`.sm-port`、`.sm-adv-body`）。

**S-26 名称框的占位文字会变成主机名**
- 类别：操作流程与反馈　　先后：P3
- 位置：新建连接窗的「名称」框；sessions-manager-ssh-key-dialog.png、sessions-manager-ssh-filled.png。
- 现象：没填主机时占位文字是「连接名称（可选）」；填了主机之后，占位文字变成主机名「example.com」。
- 为什么是问题：占位文字和已经输入的内容只差一点灰度，容易让人以为名称已经填好了。
- 证据：截图。
- 建议：占位文字保持「连接名称（可选）」；需要时在字段下方用小字说明「留空则使用主机名作为名称」。
- 代码位置：`SessionManager.tsx:156–157`。

**S-27 「最近连接」里的绿点与侧栏里的绿点含义不同**
- 类别：各部分之间的一致性　　先后：P3
- 位置：新建连接窗左栏的「最近连接」；sessions-manager-ssh-dialog.png。
- 现象：「最近连接」的每一条前面都有绿点，表示这条档案用过；侧栏里的绿点表示档案在线。
- 为什么是问题：同一种标记在两处表达两件事。
- 证据：截图；代码里的判断条件是「有过使用时间就显示为已连接的绿点」。
- 建议：「最近连接」里去掉圆点，或改为显示最近使用的时间。
- 代码位置：`SessionManager.tsx:148`。

### SSH 密码框

**S-28 深色主题下密码框的标题「SSH 连接」几乎看不见**
- 类别：颜色与风格　　先后：P1
- 位置：SSH 密码框的左上角；sessions-ssh-dialog-dialog.png、sessions-ssh-dialog-idle.png。
- 现象：标题「SSH 连接」是深蓝色，压在深灰色的窗口底上，几乎看不清，只剩下旁边蓝色的小锁图标。
- 为什么是问题：对话框的标题是说明「这是什么窗口」的第一行字；对比度远低于可读的标准，属于看不清的问题。应用的缺省主题就是深色，所以多数用户会遇到。
- 证据（`index.json`）：标题 14px、半粗，颜色 rgb(15,23,42)，背景 rgb(32,32,36)，对比度 1.1:1。实测这个颜色是从页面最外层继承来的浅色主题文字色：标题所在的元素都没有设置颜色。同一个应用里的主机密钥框已经专门把每段文字的颜色写成变量，注释写着「用户实测曾有不可见」。
- 建议：标题的颜色设为 `var(--text-primary)`；并给所有对话框的容器设置默认的文字颜色，避免其他没写颜色的文字出现同样的问题。
- 代码位置：`SshConnect.tsx:52`；`app.css:971–980`（对话框容器没有设置文字颜色）；对照 `App.tsx:1489–1491`。

**S-29 选择密钥认证、不填密码时，「连接」按钮仍是灰的**
- 类别：操作流程与反馈　　先后：P1
- 位置：SSH 密码框里的「使用密钥认证」；sessions-ssh-dialog-dialog-key.png、sessions-ssh-dialog-key-auth.png。
- 现象：展开「使用密钥认证」并填上密钥名称后，密码框空着，右下角的「连接」仍然是灰的，不能点；在密码框里按回车也没有反应。
- 为什么是问题：使用密钥登录时通常不需要密码，这个窗口却要求必须输入密码才能连接，密钥认证实际上用不了。密钥名称框的占位文字「密钥名称（可选，留空用密码）」与按钮的表现互相矛盾。
- 证据：截图；按钮的条件是「密码为空或正在连接时不可用」，回车同样要求密码非空。
- 建议：密码和密钥名称至少填了一项就可以连接；只填密钥名称时按钮文字改为「用密钥连接」。
- 代码位置：`SshConnect.tsx:78`、`120`。

**S-30 连接过程中点「取消」不会撤回连接**
- 类别：操作流程与反馈　　先后：P1
- 位置：SSH 密码框的「连接中…」状态；sessions-ssh-dialog-cancelled.png、sessions-ssh-dialog-reopen-stuck.png、sessions-ssh-dialog-dialog-reopen-stuck.png、sessions-ssh-dialog-cancel-then-connected.png。
- 现象：点「连接」后按钮变成「连接中…」，这时点「取消」，密码框消失，但连接请求仍在进行。马上再连一次，新弹出的密码框一开始就是「连接中…」，按钮不能点。上一次的请求返回后，虽然点过「取消」，仍然新开了一个标签页。
- 为什么是问题：「取消」没有取消任何东西；之后弹出的是一个没法操作的窗口；用户不想要的连接在几秒后自己出现了。
- 证据：截图；代码里取消只是关掉密码框，「正在连接」是一个全局状态，新打开的密码框也受它影响。
- 建议：取消时通知主进程放弃这次连接，并忽略它的返回；「正在连接」按每一次连接请求分别记录，不影响新打开的密码框。
- 代码位置：`App.tsx:530–566`（连接与「正在连接」状态）、`1504–1507`（取消）；`SshConnect.tsx:120`。

**S-31 密码框没有「显示密码」的切换**
- 类别：操作流程与反馈　　先后：P3
- 位置：SSH 密码框的密码输入框；sessions-ssh-dialog-dialog-failed.png。
- 现象：密码始终显示为圆点，没有可以看一眼输入内容的按钮；密码错误后，原来输入的内容原样留着。
- 为什么是问题：密码输错是很常见的事，看不到输入内容就只能盲目重试。
- 证据：截图；输入框只有密码一种显示方式。
- 建议：输入框右侧加一个显示或隐藏密码的图标；出错后自动选中已有的内容，方便直接重新输入。
- 代码位置：`SshConnect.tsx:74–82`。

**S-32 单击档案弹出的密码框不显示档案名称**
- 类别：布局与信息层级　　先后：P3
- 位置：单击档案后弹出的 SSH 密码框；sessions-sidebar-click-profile.png。
- 现象：密码框只显示「dba @ db1.example.com :22」，与快速连接时弹出的密码框一模一样，看不出是哪一个档案，也看不出它会经过跳板机。
- 为什么是问题：同时有多个档案时，用户需要确认「我点的是哪一个」。
- 证据：截图。
- 建议：密码框的副标题显示档案名称；经过跳板机时加一行「经「跳板机」连接」。
- 代码位置：`App.tsx:680–682`；`SshConnect.tsx:57–67`。

### 主机密钥确认

**S-33 主机密钥确认框被 SSH 密码框的遮罩盖住，按钮点不到**
- 类别：操作流程与反馈　　先后：P1
- 位置：连接过程中出现的主机密钥确认框；sessions-hostkey-over-ssh-under-dialog.png、sessions-hostkey-over-ssh-click-through.png。
- 现象：点「连接」后密码框显示「连接中…」，此时主机要求确认密钥，确认框出现在密码框的后面，整体变暗，只露出左右两条边。点确认框上「信任并连接」的位置，实际点到的是上面的密码框遮罩，结果是取消了密码框；确认框这时才完整露出来。
- 为什么是问题：确认密钥是连接能否继续的前提，它却挡在后面点不到，连接会一直停在「连接中…」，用户不知道原因。
- 证据（实测）：主机密钥框所在的遮罩层层级是 900，密码框的遮罩层层级是 1000，两层遮罩都是半透明的黑色；在「拒绝」按钮中心位置取到的点击目标不在确认框内；自动点击「拒绝」时报告「被上层遮罩拦截」。
- 建议：后出现的对话框放在最上层（主机密钥框的层级高于密码框），或者由一个统一的对话框队列管理先后顺序；确认密钥期间密码框显示「等待确认主机密钥」。
- 代码位置：`App.tsx:1487`（层级 900）；`app.css:962–970`（遮罩层默认层级 1000）；`SshConnect.tsx:48`。

**S-34 主机密钥确认框没有告诉用户该怎么做**
- 类别：文案　　先后：P2
- 位置：主机密钥确认框；sessions-hostkey-dialog.png。
- 现象：框里只有「主机密钥确认」「首次连接 example.com:22」和一长串指纹，没有说明指纹要和什么核对，也没有说明点「信任并连接」之后会发生什么。
- 为什么是问题：确认主机密钥是为了防止连到冒充的机器；不告诉用户怎么核对，这个确认就只剩「点确定」一种做法。
- 证据：截图；标题 13px，说明文字 11px，指纹 10px 等宽字体（对比度 14.43:1）。
- 建议：加一句说明：「请与服务器管理员核对其中的指纹。一致再信任；不一致请拒绝并检查网络。信任后，以后连接这台主机不再询问。」指纹按每几个字符一组分段显示，方便逐段核对。
- 代码位置：`App.tsx:1490–1496`。

### 确认框与输入框

**S-35 纯提示也用带输入框的对话框来显示**
- 类别：操作流程与反馈　　先后：P2
- 位置：没有活动的 SSH 连接时点「存当前」、串口连接失败、远程桌面暂不可用；sessions-empty-save-current-nossh-dialog.png、sessions-manager-connect-serial-failed-dialog.png、sessions-quick-rdp-url-dialog.png、sessions-sidebar-more-rdp-profile-dialog.png。
- 现象：四种情况弹出的对话框都一样：一行加粗的说明文字（没有标题）、一个空的输入框（光标自动落在里面）、「取消」和「确定」两个按钮。两个按钮的作用完全相同，都是关掉对话框。
- 为什么是问题：输入框暗示用户要输入什么，其实什么都不用输入；「确定」看起来像是确认了某个操作。远程桌面暂不可用这种提示出现时，用户会先试着在输入框里打字。
- 证据：截图；对话框宽 320px，输入框高 32px。
- 建议：纯提示改用只有一个「知道了」按钮的提示框；出错时用带「重试」按钮的错误提示，标题写明「串口连接失败」。
- 代码位置：`App.tsx:691`、`596`、`619`、`654`（都调用了输入框）；`Ask.tsx`（输入框对话框没有标题）。

**S-36 删除档案的确认框不显示档案名称，删除后不能撤销，「删除」按钮上的字看不清**
- 类别：操作流程与反馈　　先后：P2
- 位置：删除档案的确认框；sessions-ask-delete-confirm-dialog.png、sessions-ask-deleted.png。
- 现象：确认框只有一句「删除该会话档案（含 vault 凭证）？」，不写要删除的是哪一个档案。「删除」按钮是浅红底白字，白字偏淡。确认之后档案直接消失，没有撤销的机会。
- 为什么是问题：删除图标紧挨着档案行，容易误点；看不到名称就无法确认删的是不是那一条。删除是不可恢复的操作，应该给出撤销的机会。白字在浅红底上的对比度只有 2.77:1。
- 证据：截图；`index.json`：「删除」按钮文字 rgb(255,255,255) 在 rgb(248,113,113) 上，对比度 2.77:1；对话框宽 320px，高 102px。
- 建议：确认框的标题写「删除「跳板机」？」，说明文字写「已保存的密码会一并删除。」；删除后在侧栏底部显示「已删除「跳板机」　撤销」；「删除」按钮改用深红底白字，或白底红字红框。
- 代码位置：`App.tsx:771–777`（确认文字）；`Ask.tsx:34–37`（删除按钮的底色）；`app.css:105`。

**S-37 「存当前」会把密码存进凭证保管库，对话框里没有说明**
- 类别：文案　　先后：P2
- 位置：有活动连接时点「存当前」弹出的输入框；sessions-ask-save-current-dialog.png。
- 现象：对话框只写「保存 example.com 为档案，名称：」，没有提到这次连接输入的密码会被保存。
- 为什么是问题：保存密码关系到安全，用户应当在保存之前知道并有权选择。新建连接窗的密码框旁边有「密码存入凭证保管库」的提示，这里没有，两处不一致。
- 证据：截图；代码里保存时把密码一并传给了保存接口。
- 建议：对话框里加一行说明「同时保存密码，下次连接不再询问」，并提供一个可以取消勾选的复选框。
- 代码位置：`App.tsx:694–701`。

**S-38 按 Esc 只关闭新建连接窗，其他对话框都不响应**
- 类别：各部分之间的一致性　　先后：P2
- 位置：SSH 密码框、主机密钥确认框、删除确认框；sessions-ssh-dialog-escape.png、sessions-hostkey-hostkey-escape.png。
- 现象：在新建连接窗里按 Esc，窗口关闭；在 SSH 密码框和主机密钥确认框上按 Esc，没有任何反应，只能点按钮。
- 为什么是问题：Esc 是关闭对话框最常用的按键；同一个应用里有的对话框响应、有的不响应，用户会以为程序没反应。
- 证据：截图；代码里 Esc 只处理了新建连接窗和设置页。
- 建议：所有对话框统一响应 Esc（等同「取消」）。主机密钥确认框可以把 Esc 等同「拒绝」，但要在界面上说明。
- 代码位置：`App.tsx:990`。

### 标签页栏右侧的快速连接框

**S-39 输入无法识别的内容后回车，输入框被清空，没有任何提示**
- 类别：操作流程与反馈　　先后：P1
- 位置：标签页栏右侧的快速连接框；sessions-quick-typed.png、sessions-quick-unparsed.png。
- 现象：输入「not a host !!」后回车，输入的文字消失，回到占位文字，界面上没有出现任何提示。
- 为什么是问题：用户不知道是自己写错了还是程序没有反应，刚才输入的内容也找不回来。占位文字只举了 `ssh://user@host:port` 一种写法，其他协议（`vnc://`、`telnet://`、`rdp://`、`serial://`）的写法无从知道。
- 证据：截图；代码里无法解析时只在控制台打印一行记录。
- 建议：无法识别时保留输入内容，在输入框下方显示「无法识别这个地址」和支持的写法；输入框获得焦点时展开一个列出各种写法的提示。
- 代码位置：`App.tsx:610–629`（其中 `628`）。

**S-40 输入的文字与占位文字颜色几乎一样**
- 类别：颜色与风格　　先后：P3
- 位置：标签页栏右侧的快速连接框；sessions-quick-box.png、sessions-quick-box-typed.png。
- 现象：输入之后，文字仍是灰色，与占位文字只差一点深浅；字号 10px。
- 为什么是问题：不容易看出输入框里已经有内容。
- 证据（实测）：输入的文字颜色 rgb(161,161,170)，占位文字 rgb(113,113,122)，都是 10px 等宽字体；输入框宽 200px、高 28px；没有供读屏软件使用的名称标签。
- 建议：输入的文字用主要文字色，字号提到 11px；占位文字保持次要颜色。
- 代码位置：`app.css:670–687`。

## 四、文案问题

| 原文 | 问题 | 建议改法 |
|---|---|---|
| RDP 直连暂禁用（native 崩溃待修），可先用 VNC / RDP 直连暂禁用（native 崩溃待修）：目标 …。VNC 可用 vnc:// 替代 / RDP 直连暂禁用（native 崩溃待修）：可先用 VNC 替代 | 说不清：开发者口吻，用户看不懂；中英混排；三处说法和标点不一样 | 远程桌面（RDP）暂不可用，请改用 VNC 连接。 |
| 连接后保存为档案 | 说不清：实际在连接之前就保存，连接失败也保存（S-14） | 同时保存为档案（并改成连接成功后再保存） |
| 存当前 | 口语：省略说法，第一次看到不明白「存」的是什么；术语不一致：菜单里叫「保存当前会话」 | 保存当前连接（与菜单统一） |
| 新建（侧栏底部按钮） | 术语不一致：菜单里叫「新建连接」 | 新建连接 |
| 连接 SSH 后点底部「存当前」保存为档案，下次单击即可免密直连。 | 说不清：只提到一个入口；固定位置折行，第一行以逗号结尾 | 还没有会话档案。点「新建连接」创建一个，或连接 SSH 后点「保存当前连接」。 |
| 过滤名称 / 主机 | 说不清：实际还能按用户名筛选；「过滤」在界面别处没有用过 | 筛选名称、地址或用户名 |
| 我的会话 · 5 | 啰嗦：与标题旁的「5」重复；过滤时这个数不变 | 只保留一处计数，过滤时显示「1 / 5」 |
| 存当前会话需要活动的 SSH 连接（在 SSH 标签页上操作） | 啰嗦：句子长，「活动的 SSH 连接」不好懂 | 请先切换到已连接的 SSH 标签页，再点「保存当前连接」。 |
| 串口连接失败：连不上串口桥：连接超时 | 啰嗦：连续两个冒号 | 标题「串口连接失败」，说明「连接串口服务器超时」 |
| 桥接地址（串口表单的标签） | 说不清：「桥接」这个词没有解释 | 串口服务器地址（并加一句说明） |
| 保活秒 | 口语：说法生硬 | 保活间隔（秒） |
| 推荐（SSH 旁的徽章） | 说不清：没有说明推荐的理由 | 去掉；或在鼠标停上时说明「最常用的协议」 |
| 密钥管理中的名称 | 说不清：指向一个现在打不开的面板（S-22） | 密钥名称 |
| 密钥名称（可选，留空用密码） | 说不清：与按钮的实际表现矛盾，只填密钥名称时不能连接（S-29） | 改用密钥时填写密钥名称 |
| 删除该会话档案（含 vault 凭证）？ | 中英混排：中文里夹着英文 vault；说不清：不说删除的是哪一条 | 删除「跳板机」？已保存的密码会一并删除。 |
| 重命名会话（当前 zsh 1）： | 啰嗦：括号里的补充没有必要 | 会话名称 |
| 保存 example.com 为档案，名称： | 说不清：没有提到会保存密码（S-37） | 保存当前连接　名称：　□ 同时保存密码 |
| ssh://user@host:port ⏎（快速连接框的占位文字） | 说不清：只举了一种写法，其他协议的写法无从知道 | 输入地址，如 user@host 或 vnc://host:5900 |
| SSH 连接（密码框的标题） | 说不清：只说了协议，没说这个窗口要用户做什么 | 输入 SSH 密码 |
| 首次连接 example.com:22 | 说不清：没有告诉用户怎么核对、信任之后会怎样（S-34） | 首次连接 example.com:22，请核对其中的指纹 |

## 五、没能截到的状态与原因

1. 菜单「会话 → 凭证保管库」。汇总时核对了源码：它没有单独的窗口，只是打开设置窗口并跳到「凭证与密钥」分区（`App.tsx:87`、`:1289`），那个分区在设置区域的报告里（T-05）。本区域不需要补截。
2. 浅色主题下的整窗截图（侧栏）：场景里整窗截图和侧栏局部截图用了同一个文件名，局部图覆盖了整窗图。浅色主题下的侧栏局部图和四个对话框的整窗图都有。
3. 「跳板」下拉展开后的样子：浏览器原生下拉的弹出层截不到，只核对了候选内容（S-21）。
4. 用密钥连接成功或失败的样子：只填密钥名称时按钮不能点（S-29），后面的状态走不到。
5. 已信任的主机指纹发生变化时的警告：代码里只有「首次连接」一种写法，替身无法区分，没有截。
6. 侧栏读取失败后的重试：界面没有重试入口（S-01），没有可截的状态。
7. 保存档案成功后的提示、删除后的撤销：界面没有这些功能（S-24、S-36）。
8. Telnet 连接成功或失败：替身里没有这个接口的应答，截出来不代表真实情况，所以没有截。
9. 触屏上长按档案弹出菜单：代码注释写的是「右键或长按」，截图环境只能模拟鼠标。
10. 档案有上百条、分组有多层、窗口很窄时的侧栏：替身数据只造了 32 条档案和一层分组，窗口只截了 1560×978 一种尺寸。
11. SSH 连接超时、断线、重连时的提示：这些显示在标签页和终端区，不在本区域范围内。
12. 鸿蒙真机上的实际显示：截图用的是电脑上的 Chromium 内核，真机上的字体、字号和缩放需要到真机上确认。

## 六、对审视范围的补充

1. 菜单「会话 → 凭证保管库」与连接凭证相关，汇总时已查明它跳到设置窗口的「凭证与密钥」分区，归在设置区域的报告里。
2. 单击档案之后的过程（密码框、主机密钥确认、跳板机）是侧栏最主要的操作，范围里没有单独列出，本报告一并看了（S-08、S-32、S-33）。
3. 「保存当前连接」会把密码存进凭证保管库，界面应当说明（S-37）。
4. 窗口左下角的状态栏会显示当前有几类连接（「本地 · 1 标签」「SSH example.com」），与侧栏的在线状态是一回事，这次只确认了它存在，没有逐项审视。

## 七、给汇总者的说明

1. 替身数据做了这些假设：
   - 档案的保存和删除要靠场景里的自定义应答，列表才会变化；加载环境自带的应答只返回一个编号，不改动列表。
   - 凭证保管库一律按「没有保存密码」应答，只有「跳板机」那组截图（S-08）例外，那里由应答决定哪一个档案有密码。
   - 主机密钥确认是手动发出的事件，不是连接流程里自然出现的。
   - 连接成功由替身在几百毫秒后发出「已连接」；真实的网络错误、超时、断线都没有模拟。
2. 截图目录：`sessions-04` 是最终一批，共 124 张截图和一份 `index.json`。`sessions-03` 是前一批，内容相同，可以删除。`sessions-preview` 是审视时为了省事拼出来的缩略对照图（35 张），可以删除。`harness/areas/sessions/preview.py` 是拼图用的辅助脚本，也可以删除。
3. 需要公共环境补充的两件事：
   - 整窗截图和局部截图重名时会互相覆盖（见第五节第 2 条），建议截图脚本自动加后缀，或在 `index.json` 里标出被覆盖的条目。
   - 加载环境没有 `telnetCreate` 的应答，补上以后可以截到 Telnet 连接后的状态。
4. 需要到真机上确认的结论：
   - 对比度取自浏览器计算出的颜色，真机的字体渲染会让观感略有差别，但 S-28（1.1:1）、S-18（约 1.3:1）、S-36（2.77:1）与标准差距很大，结论不会变。
   - S-08 的连接参数来自替身记录的调用，建议在真机上用「跳板机不存密码」的档案复现一次。
   - S-33 的层级问题由界面代码决定，与设备无关，建议真机复现一次并确认取消密码框后的表现。
   - 侧栏宽度 172px 和各项字号是按 1560×978 的窗口、2 倍像素截取的；真机的缩放比例确认后，字号偏小的结论（S-04）需要复核。
