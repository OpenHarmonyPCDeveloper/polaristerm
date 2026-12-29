# 文件传输、端口转发与远程访问：界面审视

- 审视时间：2026-12-20 16:14 起截图，19:14 报告落盘，19:19 最后修订（均为读时钟）
- 截图目录（没有带进仓库）：主批 `transfer-173435/`（201 张），补批 `transfer-174230/`（75 张）。下文文件名默认指主批，补批的标「补批」。
- 涉及的组件：`polaristerm/src/renderer/src/` 下的 `SftpPanel.tsx`、`FtpPanel.tsx`、`FwdPanel.tsx`、`RemoteAccessPanel.tsx`（应用里没有任何地方打开它）、`Settings.tsx`（设置 → 通用 → SSH 服务）、`app.css`、`styles/tokens.css`

说明：截图是 1560×978 视口、2 倍像素、深色主题。文中「截图像素」指图片里的像素，除以 2 才是界面上的 CSS 像素。文字的字号、颜色、对比度都取自 `index.json`。截图里的主机、路径都是示例数据。

## 一、结论

1. 四块界面的基本结构是清楚的：左右两栏、底部操作、底部任务列表，常用的状态（空、加载、出错、进行中、完成）都有位置可放。问题集中在「出了事以后界面不说话」：接口失败时，要么什么都不显示，要么停在「连接中…」，要么把按钮变灰再也不恢复。
2. 「远程访问」这一块实际上分成互不相通的两处：「远程被控」面板在应用里没有入口（没有任何代码打开它），用户能到的是设置里的「SSH 服务」；而设置里「SSH 服务」和「SSH 随应用启动」两个开关控制的是同一项。
3. 字号和对比度整体偏弱：面板里大量 8.5–10px 的字，次要文字对比度只有 3.36:1，删除确认按钮上的白字只有 2.77:1。
4. 用词不统一：同一个动作有「仅文件传输 / 仅 SFTP 直连 / ＋ 新连接」三种叫法，FTP 用「改名 / 上级」，SFTP 用「重命名 / 上级目录」，任务状态直接显示英文（running、queued）。
5. 共 59 条：P1 13 条，P2 39 条，P3 7 条。最值得先改的三条是 F-01（远程被控没有入口）、F-05（SFTP 未选中文件时按钮可点但没反应）、F-03/F-06（操作失败没有任何提示）。

## 二、覆盖清单

| 界面块 | 状态 | 截图文件名 | 说明 |
|---|---|---|---|
| SFTP 文件传输 | 未连接（空状态） | transfer-sftp-01-disconnected.png、-disconnected-panel.png | 两个入口按钮 |
| SFTP 文件传输 | 新建连接向导：空表单、填写后、连接中 | transfer-sftp-01-guide-dialog.png、transfer-sftp-01-guide-empty.png、transfer-sftp-01-guide-connecting.png、-guide-connecting-crop.png | 主机、端口、用户名、密码 |
| SFTP 文件传输 | 向导：认证失败、被拒绝、调用失败后卡住 | transfer-sftp-01-guide-error.png、-guide-error-dialog.png、transfer-sftp-01-guide-rejected.png、-guide-rejected-dialog.png、transfer-sftp-01-guide-connecting-stuck.png | |
| SFTP 文件传输 | 向导连接成功 | transfer-sftp-01-guide-connected.png | |
| SFTP 文件传输 | 已连接：未选中、选中文件、进入子目录、多选 | transfer-sftp-02-connected.png、-connected-head.png、-connected-panel.png、transfer-sftp-02-selected.png、-selected-panel.png、transfer-sftp-02-local-subdir.png、transfer-sftp-02-remote-subdir.png、transfer-sftp-02-multi-select.png | |
| SFTP 文件传输 | 列表加载中、读取失败、空目录、路径无效 | transfer-sftp-03-local-loading.png、transfer-sftp-03-remote-loading.png、-loading-panel.png、transfer-sftp-03-local-error.png、transfer-sftp-03-remote-error.png、-error-panel.png、transfer-sftp-03-empty-dirs.png、transfer-sftp-03-local-path-invalid.png、transfer-sftp-03-remote-path-invalid.png、-path-invalid-panel.png | |
| SFTP 文件传输 | 长文件名 | transfer-sftp-03-long-names.png、-long-names-local.png、-long-names-remote.png | |
| SFTP 文件传输 | 任务列表：空、进行中、进度、暂停、完成、失败、取消 | transfer-sftp-04-jobs-empty.png、-jobs-empty-crop.png、transfer-sftp-04-jobs-active.png、-jobs-active-crop.png、transfer-sftp-04-jobs-progress.png、transfer-sftp-04-jobs-paused.png、transfer-sftp-04-jobs-done.png、-jobs-done-crop.png、transfer-sftp-04-jobs-fail.png、-jobs-fail-crop.png | |
| SFTP 文件传输 | 上传：刚点击、进行中、暂停、完成 | 补批 transfer-sftp-04-upload-just-clicked.png、transfer-sftp-04-upload-running.png、-upload-running-crop.png、transfer-sftp-04-upload-paused.png、transfer-sftp-04-upload-done.png、transfer-sftp-04-done-after-upload.png、transfer-sftp-04-tab-after-upload.png | |
| SFTP 文件传输 | 限速 关 / 512 / 2048 | transfer-sftp-04-limit-512.png、transfer-sftp-04-limit-2048.png | |
| SFTP 文件传输 | 对话框：新建目录、重命名、删除、权限、按 Esc | transfer-sftp-05-dlg-mkdir-local.png、-dlg-mkdir-crop.png、transfer-sftp-05-dlg-rename.png、-dlg-rename-crop.png、transfer-sftp-05-dlg-delete.png、-dlg-delete-crop.png、transfer-sftp-05-dlg-delete-remote.png、transfer-sftp-05-dlg-chmod.png、-dlg-chmod-crop.png、补批 transfer-sftp-05-dlg-escape.png | |
| SFTP 文件传输 | 对话框操作失败 | 补批 transfer-sftp-05-mkdir-failed-silent.png、-mkdir-failed-silent-crop.png | 没有任何提示 |
| SFTP 文件传输 | 编辑器：打开、已修改、保存中、保存卡住、保存出错、已保存 | transfer-sftp-05-editor.png、-editor-crop.png、transfer-sftp-05-editor-dirty.png、-editor-dirty-crop.png、transfer-sftp-05-editor-saving.png、-editor-saving-crop.png、transfer-sftp-05-editor-saving-stuck.png、transfer-sftp-05-editor-save-error.png、-editor-save-error-crop.png、transfer-sftp-05-editor-saved.png、-editor-saved-crop.png | |
| SFTP 文件传输 | 编辑器：关闭时未保存、保存中关闭、打开失败 | transfer-sftp-05-editor-closed-dirty.png、transfer-sftp-05-editor-closed-while-saving.png、补批 transfer-sftp-05-editor-open-failed.png、-editor-open-failed-crop.png、transfer-sftp-05-FAILED.png | FAILED 是场景在这一步失败时自动留的整屏图，保留作证据 |
| SFTP 文件传输 | 两个实例、切换、关闭实例、实例栏 | transfer-sftp-06-two-instances.png、-two-instances-head.png、transfer-sftp-06-instance-ssh.png、transfer-sftp-06-instance-closed.png | |
| SFTP 文件传输 | 关闭 SSH 标签：确认框、关闭后、刷新后 | transfer-sftp-06-close-ssh-confirm.png、transfer-sftp-06-after-ssh-closed.png、-after-ssh-closed-panel.png、transfer-sftp-06-after-ssh-closed-refresh.png | |
| SFTP 文件传输 | 向导按 Esc | 补批 transfer-sftp-06-guide-escape.png | 对话框不关 |
| FTP | 连接表单、连接中 | transfer-ftp-01-form.png、-form-panel.png、transfer-ftp-01-connecting.png、-connecting-panel.png | |
| FTP | 连接失败：被拒绝（有说明）、只有一句、域名解析失败、被拒后卡住 | transfer-ftp-01-error-refused.png、-error-refused-panel.png、transfer-ftp-01-error-plain.png、transfer-ftp-01-error-dns.png、-error-dns-panel.png、transfer-ftp-01-error-rejected.png、-error-rejected-panel.png | |
| FTP | 已连接：未选中、选中文件、选中文件夹、输入路径 | transfer-ftp-02-connected.png、-connected-panel.png、transfer-ftp-02-selected-file.png、transfer-ftp-02-selected-dir.png、transfer-ftp-02-path-typed.png | |
| FTP | 列表加载中、空、出错、文件夹上点下载 | transfer-ftp-02-list-loading.png、transfer-ftp-02-list-empty.png、-list-empty-panel.png、transfer-ftp-02-list-error.png、-list-error-panel.png、transfer-ftp-02-download-dir.png | |
| FTP | 对话框与操作出错 | transfer-ftp-02-dlg-mkdir.png、transfer-ftp-02-dlg-rename.png、-dlg-rename-crop.png、transfer-ftp-02-dlg-delete.png、transfer-ftp-02-op-error.png、-op-error-panel.png | |
| FTP | 下载：等待选位置、取消、进行中、完成、失败 | transfer-ftp-03-download-wait-dialog.png、-download-wait-dialog-panel.png、transfer-ftp-03-download-canceled.png、transfer-ftp-03-download-progress.png、-download-progress-panel.png、transfer-ftp-03-download-done.png、-download-done-panel.png、transfer-ftp-03-download-failed.png、-download-failed-panel.png | |
| FTP | 上传：等待选文件、取消、进行中、完成、失败 | transfer-ftp-03-upload-wait-picker.png、transfer-ftp-03-upload-canceled.png、transfer-ftp-03-upload-progress.png、-upload-progress-panel.png、transfer-ftp-03-upload-done.png、transfer-ftp-03-upload-failed.png、-upload-failed-panel.png | |
| FTP | 第二个连接、切换、新连接表单、卡住、全部关闭 | transfer-ftp-04-two-instances.png、-two-instances-head.png、transfer-ftp-04-switch-instance.png、transfer-ftp-04-new-conn-form.png、-new-conn-form-panel.png、transfer-ftp-04-new-conn-stuck.png、transfer-ftp-04-instance-closed.png、transfer-ftp-04-all-closed.png | |
| 端口转发 | 没有 SSH 连接：三个标签页、自检 | transfer-fwd-01-nossh-local.png、-nossh-local-panel.png、transfer-fwd-01-nossh-socks.png、-nossh-socks-panel.png、transfer-fwd-01-nossh-remote.png、-nossh-remote-panel.png、transfer-fwd-01-nossh-selftest.png | |
| 端口转发 | 没有规则、添加中、添加出错、一条规则、SOCKS、远程转发、多条规则 | transfer-fwd-02-empty.png、transfer-fwd-02-adding.png、transfer-fwd-02-add-error.png、-add-error-panel.png、transfer-fwd-02-one-rule.png、transfer-fwd-02-socks-started.png、transfer-fwd-02-remote-added.png、transfer-fwd-02-rules.png、-rules-panel.png | |
| 端口转发 | 自检：进行中、通过、不通过、长结果 | transfer-fwd-02-selftest-running.png、-selftest-running-panel.png、transfer-fwd-02-selftest-ok.png、-selftest-ok-panel.png、transfer-fwd-02-selftest-fail.png、-selftest-fail-panel.png、transfer-fwd-02-selftest-long.png | |
| 端口转发 | 移除规则、清空、添加被拒后卡住 | transfer-fwd-02-rule-removed.png、transfer-fwd-02-rules-cleared.png、补批 transfer-fwd-02-add-rejected-stuck.png、-add-rejected-stuck-panel.png | |
| 网络唤醒 | 发送中、已发送、失败、地址格式不对 | transfer-fwd-03-wol-sending.png、-wol-sending-panel.png、transfer-fwd-03-wol-sent.png、-wol-sent-crop.png、transfer-fwd-03-wol-failed.png、-wol-failed-panel.png、transfer-fwd-03-wol-invalid.png、transfer-fwd-03-wol-invalid-sent.png | |
| 远程访问（设置 → 通用 → SSH 服务） | 读取中、未开启、开启、监听范围改全部 | transfer-remote-01-loading.png、-loading-crop.png、transfer-remote-01-off.png、-off-crop.png、transfer-remote-01-on.png、-on-crop.png、transfer-remote-01-bind-all.png | |
| 远程访问（设置） | 打开开关、再关、打开失败、读取失败 | transfer-remote-01-toggle-autostart.png、-toggle-autostart-crop.png、transfer-remote-01-toggle-off-again.png、transfer-remote-01-toggle-failed.png、-toggle-failed-crop.png、transfer-remote-01-status-error.png、-status-error-crop.png | |
| 远程被控面板 | 未开启、读取中、运行中、已启用 | transfer-remote-02-stopped.png、-stopped-crop.png、transfer-remote-02-loading.png、-loading-crop.png、transfer-remote-02-running.png、-running-crop.png、transfer-remote-02-enabled.png | 应用里没有入口，由场景临时挂载 |
| 远程被控面板 | 启用失败、停止、配对成功、失败、空结果 | transfer-remote-02-enable-failed.png、transfer-remote-02-stopped-by-button.png、-stopped-by-button-crop.png、transfer-remote-02-pair-url.png、-pair-url-crop.png、transfer-remote-02-pair-failed.png、-pair-failed-crop.png、transfer-remote-02-pair-empty.png | |

## 三、问题清单

类别只在八类里选：布局与信息层级、留白与间距、对齐、字体与排版、颜色与风格、各部分之间的一致性、操作流程与反馈、文案。

### 先改（P1，13 条）

**F-01　「远程被控」面板在应用里没有入口**　类别：操作流程与反馈　P1
- 位置：整个应用。对比 transfer-remote-01-off-crop.png（设置里的开关）和 transfer-remote-02-stopped-crop.png（面板）。
- 现象：`RemoteAccessPanel.tsx` 没有被任何文件引用，工具栏和菜单里都没有打开它的地方。能操作远程访问的只有「设置 → 通用 → SSH 服务」那几行。
- 为什么是问题：做好的面板用户到不了；「远程访问」这个功能要靠猜才知道藏在「通用」设置里。
- 证据：在应用源码里搜索 `RemoteAccessPanel`，只有它自己这一个文件。工具栏的定义里没有它，「远程」菜单里只有远程桌面、Telnet、串口、重连和编码几项。工具栏图标见 transfer-remote-01-bind-all.png 右侧。
- 建议：定一个入口（工具栏的「远程」图标或「远程」菜单），打开这个面板；面板里放开关、监听范围、端口和配对，设置里只留「随应用启动」。
- 代码位置：RemoteAccessPanel.tsx:7；App.tsx:94–101（「远程」菜单）、265–269（工具栏）；Settings.tsx:120、297。

**F-02　设置里「SSH 服务」和「SSH 随应用启动」两个开关控制的是同一项**　类别：操作流程与反馈　P1
- 位置：设置 → 通用，前两行。截图 transfer-remote-01-toggle-autostart-crop.png。
- 现象：只拨了「SSH 随应用启动」，结果两个开关一起变成开，第一行说明同时变成「内置 sshd 运行中（外部可 ssh 连入使用 shell）」。
- 为什么是问题：「现在开着」和「以后自动开」是两件事。用户只想设置开机自启，却把服务立刻打开了。
- 证据：两行开关都调用同一个修改（`enabled: v`），Settings.tsx:134 和 137。
- 建议：第一行控制「现在是否运行」，第二行单独保存「是否随应用启动」，各改各的值。
- 代码位置：Settings.tsx:134、137。

**F-03　读取状态失败和开启失败都没有提示，和「未运行」分不清**　类别：操作流程与反馈　P1
- 位置：设置 → 通用第一行；面板的「启用」按钮。
- 现象：读取状态出错时，设置行照常显示「内置 sshd 未运行」（transfer-remote-01-status-error-crop.png，与 transfer-remote-01-off-crop.png 内容相同）。打开开关失败时，开关弹回原位，没有任何文字（transfer-remote-01-toggle-failed-crop.png）。面板里点「启用」失败时界面毫无变化（transfer-remote-02-enable-failed.png）。
- 为什么是问题：用户分不清「服务没开」和「不知道服务状态」，也不知道刚才的操作有没有生效；以为开了，实际没有。
- 证据：读取失败时直接把状态设为空；开启和停止的调用后面没有处理失败的代码。
- 建议：读取失败显示「无法读取状态」并给出「重试」；开启失败在开关下方用红色说明原因；操作进行中开关先置灰。
- 代码位置：Settings.tsx:123、129；RemoteAccessPanel.tsx:12–28。

**F-04　面板把接口返回的原始数据直接显示给用户**　类别：布局与信息层级　P1
- 位置：「远程被控」面板第一张卡片第二行。截图 transfer-remote-02-stopped-crop.png、transfer-remote-02-running-crop.png。
- 现象：状态标签下面是一行程序数据：`{"enabled":false,"running":false,"config":{"enabled":false…`，超过 100 个字符直接切断。
- 为什么是问题：普通用户看不懂；真正有用的信息（端口 2222、局域网可访问）混在里面，末尾还被切掉。
- 证据：8.5px 等宽字体，颜色 rgb(113,113,122)，对比度 3.36。
- 建议：改成几个固定的字段：「端口 2222」「允许连接的范围：局域网」「当前连接数 0」。
- 代码位置：RemoteAccessPanel.tsx:59–63。

**F-05　SFTP 没有选中文件时，「上传 / 下载 / 编辑 / chmod」看起来能点，点了没有反应**　类别：操作流程与反馈　P1
- 位置：SFTP 面板右上角的上传、下载，左右两栏底部的编辑和 chmod。截图 transfer-sftp-02-connected.png（未选中）对比 transfer-sftp-02-selected.png（选中）。
- 现象：两种状态下这四个按钮的亮度完全一样。未选中时点击没有任何提示。
- 为什么是问题：按钮的禁用条件写的是「选中项这个集合存不存在」，而集合始终存在，所以永远不会变灰。用户会以为功能坏了。
- 证据：未选中时按钮文字颜色 rgb(212,212,216)、对比度 10.98，与可用状态相同（变灰时应为 0.4 倍不透明度）。
- 建议：改成按「是否选中了至少一项」判断；未选中时按钮变灰。
- 代码位置：SftpPanel.tsx:619、631、636、637。

**F-06　SFTP 新建目录、重命名、删除、改权限失败时没有任何提示**　类别：操作流程与反馈　P1
- 位置：左右两栏底部的四个操作。补批截图 transfer-sftp-05-mkdir-failed-silent-crop.png。
- 现象：新建目录被拒绝后，列表没有变化，界面上没有出现任何文字，只有「新建」按钮留着一圈焦点框。
- 为什么是问题：用户不知道是没有成功，还是还在处理；也没有原因可查。
- 证据：四处调用都没有检查返回结果。对照 FTP 面板同样的情况会显示「新建：550 Permission denied.」（transfer-ftp-02-op-error-panel.png）。
- 建议：失败时在对应一栏的列表上方显示原因；成功时给出一句轻提示并保持选中项。
- 代码位置：SftpPanel.tsx:446–505。

**F-07　SSH 标签关掉以后，SFTP 面板还显示原来的文件列表，看起来像还连着**　类别：操作流程与反馈　P1
- 位置：SFTP 面板的实例标签和远端一栏。截图 transfer-sftp-06-after-ssh-closed.png、transfer-sftp-06-after-ssh-closed-panel.png、transfer-sftp-06-after-ssh-closed-refresh.png。
- 现象：关闭对应的 SSH 标签（有确认框，transfer-sftp-06-close-ssh-confirm.png）后，实例标签和远端文件列表原样保留。点刷新才出现「sftp: 连接已关闭」。
- 为什么是问题：用户会对已经断开的连接继续操作，上传、改名都会失败，而且失败后同样没有提示（见 F-06）。
- 建议：连接断开时立即在实例标签和远端一栏标出「已断开」，清空列表并给出「重新连接」。
- 代码位置：SftpPanel.tsx:286–296。

**F-08　编辑器关闭时不检查有没有没保存的修改**　类别：操作流程与反馈　P1
- 位置：编辑器对话框。截图 transfer-sftp-05-editor-dirty.png（右上角显示「已修改」）、transfer-sftp-05-editor-closed-dirty.png、transfer-sftp-05-editor-closed-while-saving.png。
- 现象：修改内容后，点右上角 ×、点对话框外面的区域、点「关闭」，都直接关掉，修改丢弃。保存还在进行时也能关，关掉后不再有任何关于保存结果的信息。
- 为什么是问题：误点一下就丢掉刚写的内容；这是会丢数据的操作，却没有一步确认。
- 证据：「已修改」只是 9px 的黄色小字，对比度 9.73。对话框外的区域绑定了关闭动作。
- 建议：有未保存修改时，关闭前询问「保存 / 不保存 / 取消」；保存进行中禁止关闭，或关闭后用轻提示告知结果。
- 代码位置：SftpPanel.tsx:116、124、141–147。

**F-09　SFTP 向导的连接调用失败后，一直停在「连接中…」**　类别：操作流程与反馈　P1
- 位置：「仅 SFTP 直连」对话框。截图 transfer-sftp-01-guide-connecting-stuck.png。
- 现象：连接这一步没有正常返回时，按钮永远是「连接中…」，不能取消，没有错误说明。返回了错误说明的情况是正常的（transfer-sftp-01-guide-error-dialog.png 显示「认证失败：用户名或密码错误」）。
- 为什么是问题：用户只能关掉对话框重来，而且不知道原因。
- 建议：补上失败处理，恢复按钮并显示原因；连接中允许取消。
- 代码位置：SftpPanel.tsx:58。

**F-10　FTP 连接调用失败后，一直停在「连接中…」**　类别：操作流程与反馈　P1
- 位置：FTP 连接表单。截图 transfer-ftp-01-connecting.png（正常连接中）、transfer-ftp-04-new-conn-stuck.png（卡住）。
- 现象与原因：同 F-09。有错误说明时是正常的，例如 transfer-ftp-01-error-refused-panel.png 的「连接被拒绝——端口未开放或 FTP 服务未启动」。
- 建议：同 F-09。
- 代码位置：FtpPanel.tsx:72–89。

**F-11　FTP 开了两个连接后，第二个连接的标签看不见，也切不过去**　类别：布局与信息层级　P1
- 位置：FTP 面板标题行。截图 transfer-ftp-04-two-instances.png、transfer-ftp-04-two-instances-head.png。
- 现象：标题行只有一个标签「files.example.com:21」，而下面的状态条写着「已连接 mirror.example.com:21」。第二个连接的标签被挤出了面板。
- 为什么是问题：用户看不出现在有两个连接，也没有办法回到另一个。
- 建议：标签改为可横向滚动或用下拉选择；标题「FTP」缩短，给标签留位置。
- 代码位置：FtpPanel.tsx:198–212。

**F-12　转发规则添加失败后，「添加」按钮一直灰着，也没有说明**　类别：操作流程与反馈　P1
- 位置：三个标签页的添加按钮。补批截图 transfer-fwd-02-add-rejected-stuck-panel.png。
- 现象：添加这一步没有正常返回时，按钮变灰后不再恢复，表单里填的内容还在，界面上没有任何文字。
- 为什么是问题：用户既不能重试，也不知道为什么失败。返回了错误说明的情况是正常的（transfer-fwd-02-add-error-panel.png 显示「本地端口 9999 已被占用」）。
- 建议：补上失败处理；按钮文字在处理中改成「添加中…」，结束后恢复。
- 代码位置：FwdPanel.tsx:54–62、136。

**F-13　次要文字对比度不够，四个界面块都有**　类别：颜色与风格　P1
- 位置：各面板的说明文字、文件大小、小节标题、空状态，以及删除确认按钮。
- 现象：大量 8.5–10px 的文字颜色是 rgb(113,113,122)、背景 rgb(32,32,36)，对比度 3.36:1；删除确认按钮上的白字对比度只有 2.77:1。
- 为什么是问题：小字要达到 4.5:1 才容易看清。文件大小、提示语、出错后的说明都属于要读的内容。
- 证据：transfer-sftp-05-dlg-delete-crop.png（「删除」白字 on rgb(248,113,113)，11px，2.77）；transfer-fwd-01-nossh-local-panel.png（「活动规则 · 0」「网络唤醒」9px，3.36）；transfer-sftp-02-connected.png（文件大小 9px，3.36）；transfer-remote-02-stopped-crop.png（说明 10px，3.36）。统计见本报告末尾的附表说明。
- 建议：次要文字的颜色至少提高到 4.5:1（深色主题大约需要 rgb(138,138,147) 以上）；说明文字不小于 10px。删除按钮改用更深的红底，或把按钮文字改成深色。
- 代码位置：app.css:299、490（写死的 #71717A）；app.css:585（按钮背景）。

### 影响观感与效率（P2，39 条）

**F-14　「生成配对链接」在服务没开时也能点；返回空结果时没有任何反应**　类别：操作流程与反馈　P2
- 位置：「远程被控」面板的「设备配对」。截图 transfer-remote-02-pair-failed-crop.png、transfer-remote-02-pair-empty.png。
- 现象：服务停止时按钮照常可点，点了只得到一行「配对失败：服务未开启」。返回空内容时界面完全没有变化。
- 建议：服务没开时按钮变灰，旁边写「请先启用」；返回空内容时显示「没有生成链接，请重试」。
- 代码位置：RemoteAccessPanel.tsx:29–35、67–70。

**F-15　远程被控面板里成功和失败的颜色一样，「已停止」出现两次**　类别：颜色与风格　P2
- 位置：面板中部提示。截图 transfer-remote-02-pair-failed-crop.png、transfer-remote-02-pair-url-crop.png、transfer-remote-02-stopped-by-button-crop.png。
- 现象：「配对失败：服务未开启」和「已复制到剪贴板」都是 10px、rgb(113,113,122)、对比度 3.36 的灰字。点「停止」后，状态标签写着「已停止」，下面又出现一行「已停止」。
- 建议：失败用红色并写原因，成功用绿色；状态已经有标签表达时不再重复显示。
- 代码位置：RemoteAccessPanel.tsx:34、77、80。

**F-16　状态还没读到，面板就显示「已停止」；读到以后内容整体下移**　类别：布局与信息层级　P2
- 位置：「远程被控」面板。截图 transfer-remote-02-loading-crop.png 对比 transfer-remote-02-stopped-crop.png。
- 现象：读取过程中已经显示「已停止」和「启用」按钮。数据到达后多出一行，下面各小节整体下移约 18 CSS 像素（「设备配对」标题在截图里的纵坐标从 245 变成 281）。
- 建议：读取中显示「正在读取状态…」，数据行的高度预先留好。
- 代码位置：RemoteAccessPanel.tsx:8、15、59–63。

**F-17　服务停止时，状态旁边的圆点不见了**　类别：颜色与风格　P2
- 位置：「远程被控」面板第一张卡片。截图 transfer-remote-02-stopped-crop.png（没有圆点）对比 transfer-remote-02-running-crop.png（绿色圆点）。
- 现象：停止状态下只有「已停止」三个字，左侧的圆点没有画出来。
- 为什么是问题：圆点的样式类名写错了，样式被当成了类名的一部分。
- 建议：修正类名，停止时画灰色圆点。
- 代码位置：RemoteAccessPanel.tsx:52。

**F-18　远程被控面板里说明文字居中，其他内容靠左**　类别：对齐　P2
- 位置：「设备配对」下方说明、「安全说明」列表。截图 transfer-remote-02-stopped-crop.png。
- 现象：说明「生成配对链接发给控制端，对方打开链接即可连接本设备」居中排列，起点在标题起点右侧约 35 CSS 像素；小节标题、按钮文字、「安全说明」各条都靠左。
- 建议：面板里的说明统一靠左。
- 代码位置：RemoteAccessPanel.tsx:68（居中）与 84（这一处单独设了靠左）。

**F-19　监听范围选「全部」时没有风险提示**　类别：操作流程与反馈　P2
- 位置：设置 → 通用 → SSH 监听范围。截图 transfer-remote-01-bind-all.png。
- 现象：切到「全部」立即生效，没有任何说明。
- 为什么是问题：「全部」表示所有网络都能尝试连接本机，是三个选项里风险最高的。
- 建议：选中「全部」时在下方显示一句提醒，首次切换时确认一次。
- 代码位置：Settings.tsx:120–150（SshServiceRow）。

**F-20　同一个功能有三个名字：远程访问、远程被控、SSH 服务**　类别：各部分之间的一致性　P2
- 位置：面板标题「远程被控」（transfer-remote-02-stopped-crop.png）；设置行「SSH 服务」「SSH 随应用启动」（transfer-remote-01-off-crop.png）。
- 建议：统一成一个用户能理解的名字，例如「远程访问」，设置里写「远程访问（SSH 服务）」。
- 代码位置：RemoteAccessPanel.tsx:43；Settings.tsx:120–150。

**F-21　配对链接没有有效期，也没有复制和重新生成的按钮**　类别：操作流程与反馈　P2
- 位置：「设备配对」结果。截图 transfer-remote-02-pair-url-crop.png。
- 现象：链接显示在一个深色框里（9.5px 等宽字体），下面写「已复制到剪贴板」。链接是一次性的，界面上没有剩余时间，不能再复制或重新生成。
- 建议：显示「链接 5 分钟内有效」和倒计时，加「复制」「重新生成」按钮。
- 代码位置：RemoteAccessPanel.tsx:30、72–79。

**F-22　SFTP 任务的状态直接显示英文**　类别：操作流程与反馈　P2
- 位置：SFTP 面板底部任务列表。截图 transfer-sftp-04-jobs-active.png、transfer-sftp-04-jobs-fail.png。
- 现象：每个任务右侧写着 running、queued、paused、error、canceled、done，而上面的标签页是中文「传输中 / 已完成 / 失败」。
- 证据：8.5px；running 蓝 rgb(122,176,242)，done 绿，error 红，其余灰色。
- 建议：换成中文「传输中 / 排队中 / 已暂停 / 失败 / 已取消 / 已完成」，并用文字加颜色一起表达。
- 代码位置：SftpPanel.tsx:671。

**F-23　SFTP 任务列表不能清理**　类别：操作流程与反馈　P2
- 位置：任务列表每一行。截图 transfer-sftp-04-jobs-done.png、transfer-sftp-04-jobs-fail.png。
- 现象：已完成和已取消的任务只有「重试」一类按钮，没有「清除」；列表也没有「清空已完成」。
- 建议：已完成和已取消的任务提供「移除」，标签页右侧提供「清空已结束的任务」。
- 代码位置：SftpPanel.tsx:673–685。

**F-24　「限速 关」看起来是一行小字，不像能操作**　类别：字体与排版　P2
- 位置：任务列表右上角。截图 transfer-sftp-02-connected.png、transfer-sftp-04-limit-512.png、transfer-sftp-04-limit-2048.png。
- 现象：8.5px 的灰字「限速 关」，点击后在「关、512KB/s、2048KB/s」之间循环，没有下拉，也没有说明。
- 证据：颜色 rgb(161,161,170)，对比度 6.63。
- 建议：做成带下拉的控件「限速：不限」，选项列出「不限 / 512 KB/s / 2 MB/s」。
- 代码位置：SftpPanel.tsx:655–658。

**F-25　SFTP 列表加载中或出错时，提示压在旧列表上面**　类别：布局与信息层级　P2
- 位置：左右两栏的文件列表。截图 transfer-sftp-03-loading-panel.png、transfer-sftp-03-error-panel.png。
- 现象：「加载中…」或红色错误显示在列表最上方一行，原来的文件仍然显示、仍然能点，整个列表被往下推了一行。
- 为什么是问题：出错了还能继续点旧内容，操作会再次失败；加载时列表上下跳动。
- 建议：出错时把列表换成「读取失败 + 原因 + 重试」；加载时保留原有位置，只把列表变暗。
- 代码位置：SftpPanel.tsx:223–226。

**F-26　SFTP 面板的字号普遍偏小**　类别：字体与排版　P2
- 位置：任务列表、文件列表、操作按钮。截图 transfer-sftp-04-jobs-active-crop.png、transfer-sftp-02-connected-panel.png。
- 现象：任务的大小和速度 8.5px，任务状态 8.5px，任务名 9.5px，文件大小 9px，标签页 9px，新建、重命名、删除、编辑等按钮 9px（字体 Arial）。
- 建议：按钮和列表文字不小于 10.5px（与文件名一致），辅助信息不小于 9.5px。
- 代码位置：app.css 中 `.sfx-job-state`、`.sfx-job-r2`、`.sfx-op`、`.sfx-qtab`、`.sfx-size`。

**F-27　文件大小总是带一位小数**　类别：字体与排版　P2
- 位置：两栏文件列表右侧、任务列表第二行。截图 transfer-sftp-02-connected.png、transfer-sftp-04-jobs-active.png。
- 现象：「2.0 K」「470.8 K」「150.0 M」「0 B」。有效数字最多只有三位，末尾的 0 没有信息量，列的宽度随数字跳动。
- 建议：去掉末尾的 0（「2 K」「471 K」「150 M」），不足 1 K 显示字节数。
- 代码位置：SftpPanel.tsx:226–235（大小列）、692–694。

**F-28　长文件名在末尾截断，看不到扩展名**　类别：布局与信息层级　P2
- 位置：两栏文件列表。截图 transfer-sftp-03-long-names-remote.png、transfer-sftp-02-connected.png。
- 现象：「release-2026.12.20-build-1847-arm6…」「backup-2026-12-19-nightly-compres…」，文件类型被切掉。
- 建议：空间不够时保留扩展名，在中间省略（「release-2026…-signed.hap」）；大小一列用固定宽度。
- 代码位置：SftpPanel.tsx:226–235。

**F-29　保存后选中项丢失，再点「编辑」没有反应**　类别：操作流程与反馈　P2
- 位置：编辑器关闭后的远端列表。截图 transfer-sftp-05-FAILED.png。
- 现象：保存成功后远端列表刷新，原来选中的 app.conf 不再高亮。接着点「编辑」，按钮得到焦点，编辑器没有打开。
- 证据：这张图是场景在这一步等待超时时自动保存的整屏截图：远端列表没有任何选中行，「编辑」按钮带焦点框。
- 建议：刷新列表后按文件名恢复选中项。
- 代码位置：SftpPanel.tsx:339–343、426–440、514–516。

**F-30　打开编辑器失败时，弹出一个带输入框的对话框**　类别：操作流程与反馈　P2
- 位置：「编辑」按钮。补批截图 transfer-sftp-05-editor-open-failed-crop.png。
- 现象：文件超过 1 MB 时，出现标题为「文件超过 1 MB，无法在应用内编辑」的对话框，里面是一个空的输入框和「取消 / 确定」。
- 为什么是问题：这是一个通知，不是要用户输入内容；输入框和「确定」会让人以为还要填什么。
- 建议：改成只有「知道了」的提示，或直接在列表上方显示原因。
- 代码位置：SftpPanel.tsx:514–516。

**F-31　SFTP 的对话框不响应 Esc 键，而且离面板很远**　类别：操作流程与反馈　P2
- 位置：新建目录对话框、新建连接向导。补批截图 transfer-sftp-05-dlg-escape.png、transfer-sftp-06-guide-escape.png。
- 现象：按 Esc 后对话框仍然开着。对话框画在终端正中间，而 SFTP 面板在屏幕右侧，视线要在两边来回。
- 建议：Esc 关闭对话框；对话框在面板内显示，或靠近触发它的按钮。
- 代码位置：SftpPanel.tsx（AskDialog 组件和 SftpGuide 对话框没有处理 Esc 键）。

**F-32　SFTP 里「新建连接」有三种叫法**　类别：各部分之间的一致性　P2
- 位置：空状态按钮「仅文件传输」（transfer-sftp-01-disconnected-panel.png）、向导标题「仅 SFTP 直连」（补批 transfer-sftp-06-guide-escape.png）、实例栏「＋ 新连接」（transfer-sftp-02-connected-head.png，鼠标悬停提示「新建连接」，关闭按钮提示「关闭实例」）。
- 建议：统一用「新建连接」；「仅 SFTP 直连」改为「新建 SFTP 连接」。
- 代码位置：SftpPanel.tsx:576–608。

**F-33　没有连接时看不到本地文件**　类别：操作流程与反馈　P2
- 位置：SFTP 面板未连接状态。截图 transfer-sftp-01-disconnected.png。
- 现象：整块区域只有「未建立连接」、一行说明和两个按钮。本地文件要等 SSH 连上以后才能浏览。
- 为什么是问题：用户想先看看本地有什么文件再决定连不连，做不到。
- 建议：未连接时也显示本地一栏，远端一栏显示「连接后显示远程文件」。
- 代码位置：SftpPanel.tsx:590–608。

**F-34　两个实例时，SFTP 标题行放不下**　类别：布局与信息层级　P2
- 位置：面板标题行右侧。截图 transfer-sftp-06-two-instances-head.png。
- 现象：两个实例标签并排后，「＋ 新连接」被挤到面板最右边，几乎看不见。
- 建议：实例标签限制最大宽度，超出时用下拉；或者把「＋」放进标签行末尾的固定位置。
- 代码位置：SftpPanel.tsx:570–585。

**F-35　编辑器标题只有路径，没有主机名；没有行号**　类别：布局与信息层级　P2
- 位置：编辑器对话框标题。截图 transfer-sftp-05-editor-crop.png。
- 现象：标题是「/home/user/app.conf」（11px 等宽字体）。同时开着两个连接时，看不出在改哪一台机器上的文件。正文是普通的文本框，没有行号。 <!-- scan-allow -->
- 建议：标题写成「app.conf · example.com」；正文显示行号。
- 代码位置：SftpPanel.tsx:120、126–138。

**F-36　保存出错和保存进行中的提示太弱**　类别：操作流程与反馈　P2
- 位置：编辑器。截图 transfer-sftp-05-editor-save-error-crop.png、transfer-sftp-05-editor-saving-stuck.png。
- 现象：保存失败只有一行 10px 红字「权限不足：只读文件系统」，「保存」按钮仍可反复点。保存进行中只有标题旁 9px 的「保存中…」，按钮同样可以反复点。
- 建议：保存中按钮变灰并显示转圈；失败后给出明确的原因和「另存为本地」的去处。
- 代码位置：SftpPanel.tsx:139、141–147。

**F-37　FTP 点「新连接」后回不到文件列表**　类别：操作流程与反馈　P2
- 位置：FTP 面板底部「新连接」。截图 transfer-ftp-04-new-conn-form.png、transfer-ftp-04-new-conn-form-panel.png。
- 现象：已连接状态下点「新连接」，整个面板换成连接表单，没有「取消」。点上面当前连接的标签也不会回到列表。
- 建议：新连接用对话框或在面板内切换；表单上提供「返回」；点当前标签回到该连接。
- 代码位置：FtpPanel.tsx:115–123、279。

**F-38　FTP 传输时只有一行「读取中…」，没有进度，也不能取消**　类别：操作流程与反馈　P2
- 位置：FTP 列表上方和状态条。截图 transfer-ftp-03-download-progress-panel.png、transfer-ftp-03-upload-progress-panel.png。
- 现象：下载或上传期间，界面上只有两处「读取中…」。上传、下载、新建、改名、删除按钮仍然可以点。
- 为什么是问题：大文件要等很久，用户不知道进度，也不能中止；这期间做别的操作会互相干扰。
- 建议：状态条显示「下载中 45%」和取消按钮；传输期间其他操作按钮变灰。
- 代码位置：FtpPanel.tsx:235、253、269–273。

**F-39　FTP 的成功和失败用同一种颜色显示**　类别：颜色与风格　P2
- 位置：FTP 状态条。截图 transfer-ftp-03-download-failed-panel.png、transfer-ftp-03-upload-failed-panel.png、transfer-ftp-03-download-done-panel.png。
- 现象：「✗ 权限不足」「✓ 已下载 → /home/developer/Downloads/README」都是 9px、rgb(161,161,170) 的灰字，只靠第一个字符区分。 <!-- scan-allow -->
- 建议：失败用红色并写原因，成功用绿色。
- 代码位置：FtpPanel.tsx:132–159、235。

**F-40　FTP 选择保存位置时没有提示；选中文件夹也能点「下载」，但没反应**　类别：操作流程与反馈　P2
- 位置：下载按钮。截图 transfer-ftp-03-download-wait-dialog-panel.png、transfer-ftp-03-download-canceled.png、transfer-ftp-02-download-dir.png。
- 现象：系统的保存对话框打开期间，面板没有任何变化；取消后也没有任何提示。选中文件夹时「下载」可点，点击后什么都不发生。
- 建议：等待期间状态条显示「请选择保存位置」；选中文件夹时下载按钮变灰。
- 代码位置：FtpPanel.tsx:132–145。

**F-41　FTP 的文件大小一律换算成 K**　类别：字体与排版　P2
- 位置：FTP 文件列表右侧。截图 transfer-ftp-02-connected.png。
- 现象：3 GB 的文件显示为「3145728.0 K」，把大小一列占满，挤到文件名。
- 建议：与 SFTP 统一，按大小选择 K / M / G，并去掉末尾的 0。
- 代码位置：FtpPanel.tsx:264。

**F-42　FTP 直接显示服务器的原始回复**　类别：文案　P2
- 位置：FTP 状态条。截图 transfer-ftp-02-op-error-panel.png、transfer-ftp-02-list-error-panel.png。
- 现象：「新建：550 Permission denied.」「550 Failed to change directory.」。
- 为什么是问题：没有说明是什么原因、该怎么办。
- 建议：先写中文原因（「没有权限，无法新建目录」），原始回复放在后面或悬停显示。
- 代码位置：FtpPanel.tsx:161–165、46–57。

**F-43　FTP 和 SFTP 对同一个操作的叫法不一样**　类别：各部分之间的一致性　P2
- 位置：两栏底部按钮。截图 transfer-ftp-02-connected-panel.png、transfer-ftp-02-dlg-rename-crop.png。
- 现象：FTP 是「改名」「上级」，SFTP 是「重命名」「上级目录」。FTP 的对话框标题写「重命名 README」，出错时却写「改名：…」。
- 建议：统一用「重命名」「上级目录」。
- 代码位置：FtpPanel.tsx:175–183、249、269–273。

**F-44　FTP 连接表单的标签比 SFTP 向导小一号**　类别：字体与排版　P2
- 位置：FTP 连接表单。截图 transfer-ftp-01-form-panel.png。
- 现象：「主机 / 端口 / 用户名 / 密码」是 8.5px；SFTP 向导里同样的四个标签是 10px（transfer-sftp-01-guide-connecting-crop.png）。
- 建议：统一为 10px。
- 代码位置：app.css 中 FTP 表单的 `.dlg-field`（8.5px）。

**F-45　转发自检的结果靠文字内容猜颜色**　类别：颜色与风格　P2
- 位置：三个标签页共用的结果行。截图 transfer-fwd-02-selftest-ok-panel.png、transfer-fwd-01-nossh-selftest.png。
- 现象：自检通过时显示「本地转发 3 条正常；SOCKS5 :1080 正常；远程转发 :9998 正常」，整句是红色（rgb(248,113,113)，10px，对比度 5.87）。
- 为什么是问题：代码只认「以 ✓ 开头」或「含『通过』」两种写法，其余都按错误显示。通过的提示用红色，会让人以为出了问题。实际显示取决于主进程返回的措辞，需到真机确认（见第七节）。
- 建议：接口返回明确的成功标志，界面按标志选颜色。
- 代码位置：FwdPanel.tsx:80–86、174。

**F-46　没有 SSH 连接时，三个「添加」按钮直接变灰，没有说明**　类别：操作流程与反馈　P2
- 位置：端口转发面板。截图 transfer-fwd-01-nossh-local-panel.png、transfer-fwd-01-nossh-socks-panel.png、transfer-fwd-01-nossh-remote-panel.png。
- 现象：按钮变灰，原因只写在上方一行 9.5px 的灰字里：「经 SSH （无活动会话） 转发」。
- 建议：按钮下方直接写「请先连接一台 SSH 主机」，并提供跳到会话列表的入口。
- 代码位置：FwdPanel.tsx:123、136、151、168。

**F-47　转发添加和自检进行中，除了按钮变灰没有别的反馈**　类别：操作流程与反馈　P2
- 位置：添加按钮、「自检」按钮。截图 transfer-fwd-02-adding.png、transfer-fwd-02-selftest-running-panel.png。
- 现象：处理中按钮只是变灰，没有「添加中…」「自检中…」。自检按钮本身只有 9px。
- 建议：按钮文字随状态变化；自检超过 1 秒时显示转圈。
- 代码位置：FwdPanel.tsx:54–62、80–86、180。

**F-48　「自检」按钮紧贴着「活动规则 · N」，没有靠右**　类别：对齐　P2
- 位置：「活动规则」一行。截图 transfer-fwd-02-one-rule.png、transfer-fwd-02-rules-panel.png。
- 现象：「自检」按钮的左边缘紧挨着「活动规则 · 0」，上一行的「添加」按钮在同一标签页里另占一个位置，两者不在一条竖线上。
- 为什么是问题：本应把按钮推到右边的占位元素宽度是固定的 4px，没有撑开的作用。
- 建议：占位元素改为自动占满剩余宽度，让「自检」靠右，与右侧表单控件对齐。
- 代码位置：FwdPanel.tsx:177–181；app.css 中 `.hue-grow`。

**F-49　移除转发规则没有确认，按钮只有一个图标**　类别：操作流程与反馈　P2
- 位置：每条规则右侧。截图 transfer-fwd-02-rule-removed.png。
- 现象：点图标立即删除，鼠标悬停才显示「移除」。规则没有撤销。
- 建议：图标按钮加「移除」文字；删除前确认，或删除后提供几秒内的「撤销」。
- 代码位置：FwdPanel.tsx:197。

**F-50　转发规则没有状态，自检失败后列表里没有标记**　类别：操作流程与反馈　P2
- 位置：规则列表。截图 transfer-fwd-02-rules-panel.png、transfer-fwd-02-selftest-fail-panel.png。
- 现象：规则卡片只有转发关系和「N 连接」。自检失败后，原因只写在标签页下方，出问题的那条规则没有任何变化。
- 建议：每条规则显示状态（正常 / 失败 / 会话已断开），自检失败后标出对应的规则。
- 代码位置：FwdPanel.tsx:183–195。

**F-51　转发规则的标题是命令行的写法**　类别：布局与信息层级　P2
- 位置：规则卡片第一行。截图 transfer-fwd-02-rules-panel.png、transfer-fwd-02-add-rejected-stuck-panel.png。
- 现象：「:9999 → 127.0.0.1:80」「socks5 :1080」「-R :9998 → 127.0.0.1:3000」。对应的 SSH 连接失效后，第二行显示「#91999」。
- 为什么是问题：要懂 ssh 命令里的 -L、-D、-R 才看得懂；#91999 是程序内部的编号。
- 建议：写成「本机 9999 → 127.0.0.1:80」，规则类型用标签「本地 / SOCKS5 / 远程」；连接失效时显示主机名加「已断开」。
- 代码位置：FwdPanel.tsx:51–52、186–195。

**F-52　网络唤醒不检查地址格式，结果不分颜色，发送中可以反复点**　类别：操作流程与反馈　P2
- 位置：端口转发面板底部「网络唤醒」。截图 transfer-fwd-03-wol-invalid-sent.png、transfer-fwd-03-wol-failed-panel.png、transfer-fwd-03-wol-sending-panel.png。
- 现象：输入「not-a-mac-address」点「唤醒」，显示「✓ 魔术包已发往 not-a-mac-address」。失败「✗ 发送失败：无法访问网络」和成功是同一种灰色（9.5px，对比度 3.36）。发送中「唤醒」按钮仍可点击。
- 建议：输入时检查格式，不对就在输入框下方说明；失败用红色；发送中按钮变灰。
- 代码位置：FwdPanel.tsx:88–95、206–213。

### 细节打磨（P3，7 条）

**F-53　设置里的说明解释了用户看不到的取值**　类别：文案　P3
- 位置：设置 → 通用 → SSH 监听范围下方。截图 transfer-remote-01-off-crop.png。
- 现象：「local=仅本机 · lan=局域网 · all=全部」。界面上的选项是中文，local、lan、all 用户看不到。
- 建议：删掉，或改为「选『全部』时，所有网络里的设备都可以尝试连接」。
- 代码位置：Settings.tsx:120–150。

**F-54　SFTP 空状态的两个按钮一样醒目，说明偏长**　类别：布局与信息层级　P3
- 位置：SFTP 面板未连接状态。截图 transfer-sftp-01-disconnected-panel.png。
- 现象：「仅文件传输」和「SSH 终端」样式相同；下方一行 9.5px、对比度 3.36 的说明共 36 个字。
- 建议：「新建连接」用主按钮，「打开 SSH 终端」用次要按钮；说明缩短为两句短语。
- 代码位置：SftpPanel.tsx:590–608。

**F-55　SFTP 向导默认填好了用户名 root**　类别：操作流程与反馈　P3
- 位置：「仅 SFTP 直连」对话框。补批截图 transfer-sftp-06-guide-escape.png。
- 现象：用户名一栏默认是 root。
- 建议：留空，或记住上一次使用的用户名。
- 代码位置：SftpPanel.tsx:51。

**F-56　SFTP 新任务要等下一次刷新才出现在列表里**　类别：操作流程与反馈　P3
- 位置：任务列表。补批截图 transfer-sftp-04-upload-just-clicked.png。
- 现象：点「上传」后，任务列表最迟要等 1.5 秒才显示新任务。这张截图是点击后立即截的，任务行已经出现（正好赶上下一次刷新），所以问题依据是代码：进度更新只会修改列表里已有的任务，新任务靠每 1.5 秒一次的刷新加入。
- 建议：发起上传或下载后立即把任务加进列表。
- 代码位置：SftpPanel.tsx:350–362。

**F-57　FTP 标题只有一个词，状态条重复显示地址**　类别：各部分之间的一致性　P3
- 位置：FTP 面板标题行。截图 transfer-ftp-02-connected-panel.png。
- 现象：标题是「FTP」，工具栏入口叫「FTP 客户端」。标题行的标签已经写了「files.example.com:21」，下一行又写「已连接 files.example.com:21」。
- 建议：标题统一；状态条只显示当前路径。
- 代码位置：FtpPanel.tsx:198、235。

**F-58　转发表单预填了可以直接使用的值**　类别：操作流程与反馈　P3
- 位置：三个标签页的表单。截图 transfer-fwd-01-nossh-local-panel.png、transfer-fwd-01-nossh-remote-panel.png。
- 现象：本地转发预填 9999 / 127.0.0.1 / 80，SOCKS5 预填 1080，远程转发预填 0.0.0.0 / 9998 / 127.0.0.1 / 80。填好表单后直接点「添加」就会生成一条规则。
- 建议：端口留空并用占位文字举例；远程转发的「远端绑定」默认值不用 0.0.0.0。
- 代码位置：FwdPanel.tsx:27–31。

**F-59　转发面板的标题、按钮文字与入口不一致，图标和 SFTP 相同**　类别：各部分之间的一致性　P3
- 位置：面板标题与工具栏。截图 transfer-fwd-02-rules-panel.png、transfer-fwd-02-add-rejected-stuck-panel.png、transfer-sftp-02-connected.png。
- 现象：工具栏入口叫「端口转发 · WoL」，面板标题是「端口转发」。本地转发和 SOCKS5 的按钮写「添加」，远程转发写「添加远程转发」。工具栏上，SFTP 和端口转发用的是同一个图标（transfer-sftp-02-connected.png 与 transfer-fwd-01-nossh-local.png 右侧工具栏里高亮的是同一种左右箭头）。
- 建议：标题写「端口转发与网络唤醒」；三个标签页的按钮统一写「添加」；两个功能使用不同的图标。
- 代码位置：FwdPanel.tsx:107、136、151、168；App.tsx:266、269（两处用了同一个图标 ArrowLeftRight）。

## 四、文案问题

| 原文 | 问题 | 建议改法 |
|---|---|---|
| 仅文件传输 / 仅 SFTP 直连 / ＋ 新连接 / 新建连接 / 关闭实例 | 术语不一致，同一个动作五个说法 | 统一为「新建连接」，关闭按钮提示「断开连接」 |
| 仅文件传输：不打开终端，直接传输；SSH 终端：命令行与文件管理并用。 | 啰嗦 | 「只传文件，不打开终端」；「打开终端，也可传文件」 |
| chmod；chmod app.conf（八进制） | 直接用命令名，中英混排 | 按钮「权限」；对话框标题「修改 app.conf 的权限」；输入框提示「八进制，例如 644」 |
| 删除本地 notes.md？；关闭 SSH 会话 example.com？ | 用了半角问号，没有说明后果 | 用全角「？」；正文补「删除后无法恢复」 |
| 限速 关；限速 512KB/s；限速 2048KB/s | 看不出能点；数字和单位之间没有空格 | 「限速：不限」；「限速：512 KB/s」 |
| queued / running / paused / error / canceled / done | 中英混排，与中文标签页并列 | 排队中 / 传输中 / 已暂停 / 失败 / 已取消 / 已完成 |
| 连接后可添加更多实例 | 「实例」是内部说法 | 「可以同时连接多个 FTP 服务器」 |
| 新建：550 Permission denied.；550 Failed to change directory. | 直接显示服务器原始回复 | 「没有权限，无法新建目录」；「无法进入该目录」 |
| 改名；上级 | 与 SFTP 的「重命名」「上级目录」不一致 | 重命名；上级目录 |
| 内置 sshd 未运行；内置 sshd 运行中（外部可 ssh 连入使用 shell） | 「sshd」是程序名 | 「SSH 服务未开启」；「已开启，其他设备可以通过 SSH 连接到本机」 |
| local=仅本机 · lan=局域网 · all=全部 | 解释的是用户看不到的内部取值 | 删掉；需要时写「『全部』表示所有网络都可以尝试连接」 |
| 经 SSH （无活动会话） 转发 | 一句话被括号拆成三段 | 「没有可用的 SSH 连接，请先连接一台主机」 |
| 活动规则 · 0 | 「活动」含义不明 | 「转发规则（0）」 |
| :9999 → 127.0.0.1:80；socks5 :1080；-R :9998 → 127.0.0.1:3000 | 命令行写法 | 「本机 9999 → 127.0.0.1:80」，类型用标签表示 |
| ✓ 魔术包已发往 AA:BB:CC:DD:EE:FF；✗ 发送失败：无法访问网络 | 用字符代替颜色 | 「已向 AA:BB:CC:DD:EE:FF 发送唤醒信号」；「发送失败：无法访问网络」，并用颜色区分 |
| {"enabled":false,"running":false,"config":{… | 程序数据直接给用户看 | 「未开启」或「运行中 · 端口 2222 · 局域网可访问」 |
| 配对失败：服务未开启 | 可以直接告诉用户怎么做 | 「请先启用远程访问，再生成配对链接」 |
| 生成配对链接发给控制端，对方打开链接即可连接本设备 | 偏长 | 「把链接发给对方，对方打开后即可连接本机」 |
| 路径无效：目录不存在（未切换） | 「（未切换）」多余 | 「目录不存在，仍停留在当前位置」 |
| sftp: 连接已关闭；sftp: 连接已断开 | 带程序内部名称；同一情况两种说法 | 「SSH 连接已断开，请重新连接」 |
| 读取中…（下载、上传时） | 说的是读列表，实际在传输 | 「下载中… 45%」 |
| FTP（面板标题）；FTP 客户端（入口） | 不一致 | 统一为「FTP 客户端」 |
| 端口转发（面板标题）；端口转发 · WoL（入口） | 不一致，WoL 是英文缩写 | 统一为「端口转发与网络唤醒」 |
| 文件超过 1 MB，无法在应用内编辑 | 文字清楚，但放在了带输入框的对话框里 | 文字保留，改成提示框 |

## 五、没能截到的状态与原因

- 系统的「保存文件」「选择文件」对话框本身：由系统绘制，浏览器截图里只有等待期间的面板（transfer-ftp-03-download-wait-dialog-panel.png 等）。
- 真机上开启 SSH 服务时系统可能弹出的权限确认：需要在真机上操作，本次不操作真机。
- 单条转发规则「失败」的样子：规则数据里没有状态字段，界面也没有对应的显示，造不出来（见 F-50）。
- SFTP 断线后自动重连：面板没有重连逻辑，没有这个状态。
- FTP 传输的百分比和速度：界面不显示，没有可截的内容（见 F-38）。
- 「远程被控」面板在应用里的真实位置和打开方式：应用里没有入口，截图里的位置是场景临时挂载的。
- FTP 下载到很深的目录时状态条被截断的样子：场景把路径和失败原因一起重置了，transfer-ftp-03-download-long-path-panel.png 显示的是短路径，不能作为证据，未采用。
- 浅色主题：只截了深色主题。
- 窗口很窄或很矮、面板被挤压时的布局。
- 只用键盘操作时的焦点顺序：没有逐个截取。
- 编辑器打开二进制文件或超大文件时的表现：只截了「超过 1 MB」的提示。

## 六、对审视范围的补充

- 「远程访问」目前真正能用的界面是「设置 → 通用」里的 SSH 服务、SSH 随应用启动、SSH 监听范围、SSH 端口四行（Settings.tsx 的 SshServiceRow）。这四行不在原定的四个界面块里，本次一并审视。
- 「远程被控」面板（RemoteAccessPanel.tsx）属于这一块，但应用里没有地方打开它，建议和上一条合并成一处。
- 端口转发面板底部还有「网络唤醒」，入口名称里已经包含，本次一并审视。
- 关闭 SSH 标签时弹出的确认框（transfer-sftp-06-close-ssh-confirm.png）会影响到 SFTP 面板的状态，一并看了。

## 七、给汇总者的说明

替身数据做了这些假设：
- 接口有两种失败方式：返回 `{ ok: false, error }`，或者直接抛出异常。F-09、F-10、F-12 说的是后一种。真机上主进程遇到这些情况返回哪一种，需要再确认；如果是前一种，这三条的「卡住」不会出现，但「没有取消」仍然成立。
- 自检结果的文字是场景写的（「…正常」）。F-45 的红色取决于主进程实际返回的措辞，要到真机上看一眼。
- 「远程被控」面板由场景临时挂到页面上（挂在与其它面板相同的主题容器内），应用代码没有改动。它在真实界面里的位置未知，因此本报告不评论它的位置。
- `remotePairOpen` 的公共替身固定返回字符串 `pair-open`，面板把它当链接显示。这说明面板不检查返回值，但真实返回值应是链接，未列为问题。
- 传输进度、任务列表、规则列表的内容都是场景提供的示例数据，速度、进度条比例不代表真实性能。

需要公共环境补的：
- 截图工具的 `__mock.ok()` 只能清除「挂起」标记，已经被挂起的调用不会返回，界面会永远停在等待状态。本次改为自己区域里的应答函数支持按名称设置延迟，才截到「进行中」的状态。建议公共的挂起功能支持「延迟后返回」。
- 截图工具的 `h.mock(fn, arg)` 不能引用场景文件里的变量，数据只能作为参数传入。这是现有设计，写进 README 会省时间。

需要到真机上再确认的：
- F-09、F-10、F-12（接口抛异常时的表现），F-45（自检结果的措辞与颜色），F-07（关闭 SSH 标签后 SFTP 的实际状态）。
- 文字颜色：量到的次要文字是 rgb(113,113,122)，与 tokens.css 深色主题里的文字颜色变量都对不上，对应 app.css 里写死的值（第 299、490 行）。如果其它区域量到的也是这个值，说明是全局问题，建议统一处理。
- 文件夹和文件在真机文件系统上的权限表现、系统保存对话框的样子。
