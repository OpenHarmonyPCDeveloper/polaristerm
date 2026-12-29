# 「现在的界面」截图对照清单（第五块设计稿：其余面板）

- 用途：第五块设计稿「其余面板」的每个画面配一张「现在」的截图。只读整理，没有改动任何现有文件。
- 这些截图没有带进仓库；下面的路径是审视时的截图目录下的相对路径。「现在的截图」一栏是主截图；「这张图上是什么」一栏里的「局部图」是同一画面的 2 倍像素裁剪图（整块面板、对话框或某一行），需要看得更清楚时用。
- 「整窗」指 1560×978 视口、2 倍像素的整窗截图（3120×1956），都是深色主题。截图里的主机、路径都是审视时的示例数据。
- 截图来自 2026-12-20 的三份分区审视：文件传输与端口转发在 `transfer-173435/`（主批）和 `transfer-174230/`（补批）；开发环境与容器面板在 `devenv-01/` 到 `devenv-05/`；其余面板在 `misc-01/`（主批）、`misc-02/`（RDP 入口补截）、`misc-03/`（Agent 退出补截）。`devenv-sheets/` 里是审视时从整窗截图裁出来的局部图，没有列入。
- 「这张图上是什么」取自各目录 `index.json` 里每张图的说明和三份审视报告的覆盖清单（`findings/transfer.md`、`devenv.md`、`misc.md` 第二节）；其中 7 张打开看过。括号里的 F-xx、D-xx、M-xx 是报告里引用这张图的问题编号，与三份简报的编号相同。
- 整理日期：2026-12-21。

| 画面 | 现在的截图 | 这张图上是什么 |
|---|---|---|
| **文件传输** | | |
| ft-connected（SFTP 面板，已连接，显示文件列表） | `transfer-173435/transfer-sftp-02-connected.png` | 整窗。右侧是「SFTP 文件传输」面板，已连接：左栏「本地」、右栏「远程」各有一份文件列表（名称、大小），没有选中文件；面板的结构是左右两栏加底部的任务列表。局部图：`transfer-173435/transfer-sftp-02-connected-panel.png`（整块面板）、`transfer-173435/transfer-sftp-02-connected-head.png`（标题栏）。 |
| ft-not-connected（SFTP 面板未连接时的样子） | `transfer-173435/transfer-sftp-01-disconnected.png` | 整窗。SFTP 面板没有连接 SSH 时的空状态：整块只有一句说明和「仅文件传输」「SSH 终端」两个样式相同的按钮，看不到本地文件（F-33、F-54）。局部图：`transfer-173435/transfer-sftp-01-disconnected-panel.png`。 |
| ft-tasks（文件传输面板里的传输任务列表） | `transfer-173435/transfer-sftp-04-jobs-active.png` | 整窗。SFTP 面板底部的任务列表，停在「传输中 3」页签：app.conf（queued）、backup.tar.gz（paused，带进度条和 100.0 M / 700.0 M）、release.hap（running）；状态是英文，每行右侧是暂停和取消两个图标，标题行右边是「限速 关」（F-22、F-23、F-24）。局部图：`transfer-173435/transfer-sftp-04-jobs-active-crop.png`。其他页签：`transfer-173435/transfer-sftp-04-jobs-done.png`（已完成，局部图 `transfer-173435/transfer-sftp-04-jobs-done-crop.png`）、`transfer-173435/transfer-sftp-04-jobs-fail.png`（失败，含出错与已取消，局部图 `transfer-173435/transfer-sftp-04-jobs-fail-crop.png`）、`transfer-173435/transfer-sftp-04-jobs-empty.png`（空队列）。 |
| ft-task-running（传输进行中的任务行） | `transfer-174230/transfer-sftp-04-upload-running.png` | 整窗，补批。点「上传」以后任务出现在队列里：任务行是方向图标、文件名、running、进度条和已传大小 / 总大小。局部图：`transfer-174230/transfer-sftp-04-upload-running-crop.png`。暂停后的任务行：`transfer-174230/transfer-sftp-04-upload-paused.png`。 |
| ft-dialog（SFTP 里的对话框，如新建目录、重命名、权限） | `transfer-173435/transfer-sftp-05-dlg-mkdir-local.png` | 整窗。SFTP「新建目录」的输入对话框，画在窗口正中，离右侧的面板很远（F-31）。这是审视时的样子，现行源码已把这类提问框换成原生对话框。局部图：`transfer-173435/transfer-sftp-05-dlg-mkdir-crop.png`。其他对话框：`transfer-173435/transfer-sftp-05-dlg-rename.png`（重命名，局部图 `transfer-173435/transfer-sftp-05-dlg-rename-crop.png`）、`transfer-173435/transfer-sftp-05-dlg-chmod.png`（权限，标题写 chmod，局部图 `transfer-173435/transfer-sftp-05-dlg-chmod-crop.png`）、`transfer-173435/transfer-sftp-05-dlg-delete.png`（删除确认）。 |
| ftp-panel（FTP 面板） | `transfer-173435/transfer-ftp-02-connected.png` | 整窗。FTP 面板已连接后的单栏文件列表，没有选中文件；面板标题只有「FTP」（F-57）。局部图：`transfer-173435/transfer-ftp-02-connected-panel.png`。 |
| ftp-new-connection（FTP 的新连接表单） | `transfer-173435/transfer-ftp-01-form.png` | 整窗。FTP 的连接表单（空）：主机、端口、用户名、密码和「连接」按钮，名称是 8.5 号字（F-44）。局部图：`transfer-173435/transfer-ftp-01-form-panel.png`。已连接时点「新连接」以后，整个面板换成这张表单、没有「返回」（F-37）：`transfer-173435/transfer-ftp-04-new-conn-form.png`。 |
| **端口转发** | | |
| pf-rules（端口转发面板的规则列表） | `transfer-173435/transfer-fwd-02-rules.png` | 整窗。端口转发面板的规则列表：本地、SOCKS5、远程几条规则各是一张卡片，标题是命令行的写法（如「:9999 → 127.0.0.1:80」），其中一条所属的会话已经关闭；每条右侧只有一个移除图标，卡片上没有状态（F-49、F-50、F-51）。局部图：`transfer-173435/transfer-fwd-02-rules-panel.png`。只有一条本地转发规则时：`transfer-173435/transfer-fwd-02-one-rule.png`。 |
| pf-form（新建转发规则的表单） | `transfer-173435/transfer-fwd-02-empty.png` | 整窗。「本地转发」页签的表单：一句「经 SSH example.com 转发」，本地端口、目标主机、目标端口三个输入框（预填 9999、127.0.0.1、80）和「添加」按钮；下面是「活动规则 · 0」「自检」和「无转发规则」；再下面是网络唤醒的 MAC 地址输入框和「唤醒」按钮（F-58）。另外两个页签的表单：`transfer-173435/transfer-fwd-02-socks-started.png`（SOCKS5）、`transfer-173435/transfer-fwd-02-remote-added.png`（远程转发）。没有 SSH 连接时「添加」变灰（F-46）：`transfer-173435/transfer-fwd-01-nossh-local-panel.png`、`transfer-173435/transfer-fwd-01-nossh-socks-panel.png`、`transfer-173435/transfer-fwd-01-nossh-remote-panel.png`。 |
| pf-check（规则的自检或状态） | `transfer-173435/transfer-fwd-02-selftest-ok.png` | 整窗。点「自检」以后通过的结果行；通过时整句显示成红色（F-45）。局部图：`transfer-173435/transfer-fwd-02-selftest-ok-panel.png`。其他：`transfer-173435/transfer-fwd-02-selftest-fail.png`（不通过，局部图 `transfer-173435/transfer-fwd-02-selftest-fail-panel.png`）、`transfer-173435/transfer-fwd-02-selftest-running.png`（进行中）、`transfer-173435/transfer-fwd-02-selftest-long.png`（结果很长）。 |
| **开发环境面板** | | |
| de-tools（基础工具页） | `devenv-02/devenv-tools-list.png` | 整窗。开发环境面板的「基础工具」页：左侧导航，右侧标题下是「共 10 个工具」、右上角的「批量」「刷新」和搜索框；列表分「已安装 · 2」和「可安装 · 8」两段，每行有名称、版本、大小、命令标签和许可证，右侧是下载按钮，或者绿色的勾和删除图标。同一列表的上半和滚到底：`devenv-02/devenv-tools-list-top.png`、`devenv-02/devenv-tools-list-bottom.png`。 |
| de-tools-error（软件目录加载失败） | `devenv-02/devenv-tools-catalog-fail-first.png` | 整窗。第一次打开就取不到软件目录：列表的位置只有一行红字「软件列表加载失败，点右上「刷新」重试」，不写原因，副标题仍写「共 0 个工具」（D-01）。内容区局部图：`devenv-02/devenv-tools-catalog-fail-first-content.png`。其他几种原因：`devenv-02/devenv-tools-schema-unsupported.png`（目录版本比应用新，也写成「网络不可用」）、`devenv-02/devenv-tools-fetch-404.png`（刷新时返回 404，列表被清空，D-04）。 |
| de-tools-task（安装或卸载中的任务条、任务卡片） | `devenv-02/devenv-install-downloading.png` | 整窗。基础工具页里正在安装 jq：jq 这一行下面展开一条任务条，里面是蓝色进度条、「下载中… 45%」和「取消」，这一行右侧的下载按钮不见了。任务条的局部图：`devenv-02/devenv-install-downloading-row.png`。其他：`devenv-02/devenv-install-starting.png`（「启动中…」）、`devenv-02/devenv-install-step3.png`（第 3 步，没有百分比）、`devenv-02/devenv-install-failed.png`（失败，带「重试」「关闭」）、`devenv-02/devenv-tools-uninstall-confirm.png`（卸载前的行内确认）。吸在面板底部的任务卡片（拍在 Harmonybrew 页）：`devenv-01/devenv-pages-brew-task-card.png`。 |
| de-runtime（运行环境页的版本列表） | `devenv-04/devenv-runtime-python.png` | 整窗。运行环境页的 Python：版本管理列表、pip 源的单选按钮、「安装三方库」卡片（带「打开软件中心」）。内容区局部图：`devenv-04/devenv-runtime-python-versions.png`。其他：`devenv-04/devenv-runtime-java.png`（只有一个版本）、`devenv-04/devenv-runtime-node-gate.png`（未安装）、`devenv-04/devenv-runtime-switch-running.png`（切换版本进行中，任务条不在对应的版本行里，D-10）。 |
| de-brew（Harmonybrew 页） | `devenv-01/devenv-pages-brew-installed.png` | 整窗。生态页里的 Harmonybrew，已安装时的页面。内容区局部图：`devenv-01/devenv-pages-brew-content.png`。其他：`devenv-01/devenv-pages-brew-uptodate.png`（所有包都是最新）、`devenv-01/devenv-pages-brew-outdated.png`（检查更新的结果）、`devenv-01/devenv-pages-brew-missing.png`（未安装）、`devenv-01/devenv-pages-brew-missing-nozsh.png`（未安装且缺少 zsh，D-35）。 |
| de-brew-check（运行体检的结果） | `devenv-01/devenv-pages-brew-doctor.png` | 整窗。Harmonybrew 页「运行体检」的结果：逐行显示英文原文，行首是对号或叉号（D-12）。内容区局部图：`devenv-01/devenv-pages-brew-doctor-content.png`。 |
| de-eco（生态页） | `devenv-01/devenv-pages-node.png` | 整窗。生态页里的 Node.js：标题右侧是「当前 20.11.1」；「版本管理」列表（20.11.1、18.20.2）；「npm 镜像源」的单选按钮、地址输入框和「保存 .npmrc」；「安装三方包」卡片，带「打开软件中心」。另一个生态页：`devenv-01/devenv-pages-conan-installed.png`（Conan，已安装）。 |
| de-env（环境变量页） | `devenv-01/devenv-env-env.png` | 整窗。环境变量页的变量列表：变量名和值两栏，自动管理的行和普通的行高度不一样，没有对齐（D-39）。内容区局部图：`devenv-01/devenv-env-env-content.png`。有未保存的修改时：`devenv-01/devenv-env-dirty.png`（「已修改」圆点和底栏「保存（1 处）」）。 |
| de-env-edit（编辑环境变量对话框） | `devenv-01/devenv-env-edit-single.png` | 整窗。「编辑环境变量」对话框，编辑单值变量：窗口大小固定，下半部分是空白，按钮是「取消」「确定」（D-41）。对话框局部图：`devenv-01/devenv-env-edit-single-dialog.png`。编辑多值变量 PATH：`devenv-01/devenv-env-edit-multi.png`（局部图 `devenv-01/devenv-env-edit-multi-dialog.png`）；编辑自动管理的变量：`devenv-01/devenv-env-edit-managed-dialog.png`。 |
| de-env-migrate（从其他文件迁移的对话框） | `devenv-01/devenv-env-migrate-step1.png` | 整窗。「从其他文件迁移…」对话框的第一步：选择源文件；这一步没有「取消」（D-40）。对话框局部图：`devenv-01/devenv-env-migrate-step1-dialog.png`。第二步预览变量，不标出哪些会覆盖已有的值：`devenv-01/devenv-env-migrate-step2.png`（局部图 `devenv-01/devenv-env-migrate-step2-dialog.png`）。 |
| **软件中心** | | |
| sc-window（软件中心窗口） | `devenv-01/devenv-center-python.png` | 整窗。盖在开发环境面板上的软件中心窗口，停在 Python 的「已安装」页签：左边是 Python、Node.js、Conan、Harmonybrew 四个入口，右边是内容区。窗口局部图：`devenv-01/devenv-center-python-dialog.png`。 |
| sc-rows（软件中心某个页签的列表行） | `devenv-01/devenv-center-python-install.png` | 整窗。软件中心 Python 的「安装库」页签：列表行有名称、版本号和下载按钮；各行的名称和版本号没有对齐（D-45），中间空出一大片（D-46）。内容区局部图：`devenv-01/devenv-center-python-install-content.png`。其他页签：`devenv-01/devenv-center-conan-content.png`（Conan 列表）、`devenv-01/devenv-center-brew-installed.png`（Harmonybrew「已安装」，每行都带「已装」）。 |
| sc-query（「查询适配」的结果行） | `devenv-01/devenv-center-python-lookup.png` | 整窗。「查询适配」命中本地清单时的结果行：版本下拉框和「安装」按钮（D-44）。结果行的局部图：`devenv-01/devenv-center-python-lookup-row.png`。未收录时：`devenv-01/devenv-center-python-lookup-missing.png`。 |
| sc-installing（软件中心里安装中的标记） | `devenv-01/devenv-center-installing.png` | 整窗。在软件中心里点了某一行的「安装」以后，这一行带着「安装中」的标记（D-28）。这一行的局部图：`devenv-01/devenv-center-installing-row.png`。 |
| **HUE 容器引擎面板** | | |
| hue-images（镜像页） | `devenv-02/devenv-hue-images-images.png` | 整窗。HUE 面板的「镜像」页签，列表里有镜像卡片：带来源行，右侧是「运行」「导出」「删除」几个紧挨着的小按钮（D-25、D-26）。面板局部图：`devenv-02/devenv-hue-images-panel.png`。没有镜像时：`devenv-03/devenv-hue-images-empty-panel.png`。 |
| hue-envs（运行环境页） | `devenv-01/devenv-hue-envs-envs.png` | 整窗。HUE 面板的「运行环境」页签，有一个环境在运行：环境卡片，上方是统计行，文字里混着 running、PID 这样的英文（D-23）。页签局部图：`devenv-01/devenv-hue-envs-envs-panel.png`。资源占用已采样：`devenv-01/devenv-hue-envs-envs-stats.png`；没有环境：`devenv-01/devenv-hue-envs-envs-empty.png`。 |
| hue-tasks（后台任务页） | `devenv-01/devenv-hue-jobs-jobs.png` | 整窗。HUE 面板的「后台任务」页签，任务列表；状态直接写 running、exited (2)，失败的任务颜色最淡（D-23）。页签局部图：`devenv-01/devenv-hue-jobs-jobs-panel.png`。没有任务：`devenv-01/devenv-hue-jobs-jobs-empty.png`。 |
| hue-build（构建页） | `devenv-02/devenv-hue-build-form.png` | 整窗。HUE 面板的「构建」页签，空表单：三个宽度不一样的输入框和「构建镜像」按钮，按钮不能点时没有说明（D-24）。页签局部图：`devenv-02/devenv-hue-build-form-panel.png`、`devenv-02/devenv-hue-build-form-top.png`。滚到底是 Huefile 预览、构建按钮和日志：`devenv-02/devenv-hue-build-form-filled-bottom.png`。填好以后：`devenv-02/devenv-hue-build-form-filled.png`；构建进行中：`devenv-02/devenv-hue-build-building.png`。 |
| hue-quick（快速入门对话框） | `devenv-02/devenv-hue-first-help.png` | 整窗。第一次打开 HUE 面板时自动出现的「HUE 快速入门」对话框，里面有「拉取 Node.js」「拉取 Python」「从 tar 导入」等快速操作和「开始使用」（D-18）。对话框局部图：`devenv-02/devenv-hue-first-help-dialog.png`。 |
| hue-log（任务日志对话框） | `devenv-01/devenv-hue-jobs-job-log.png` | 整窗。后台任务页的「任务日志」对话框：标题是深色的字压在深色的底上，几乎看不见（D-20）。对话框局部图：`devenv-01/devenv-hue-jobs-job-log-dialog.png`。没有日志时：`devenv-01/devenv-hue-jobs-job-log-empty.png`。 |
| **网络工具箱** | | |
| net-toolbox（网络工具箱面板，任一页签） | `misc-01/misc-net-blank-tcp-ping.png` | 整窗。右侧的网络工具箱面板，停在「TCP Ping」页签，刚打开：页签行、输入框和「执行」按钮，结果区空白，只有一句「输入主机后执行…」（M-14）。面板局部图：`misc-01/misc-net-blank-tcp-ping-panel.png`。其他页签的空白状态：`misc-01/misc-net-blank-port-scan.png`、`misc-01/misc-net-blank-dns.png`、`misc-01/misc-net-blank-sweep.png`（带「服务指纹探测」开关）。 |
| net-running（工具运行中） | `misc-01/misc-net-scan-running.png` | 整窗。端口扫描进行中：结果区只有一行「正在 端口扫描 example.com…」，没有进度，按钮变成「停止」（M-02）。TCP Ping 进行中：`misc-01/misc-net-ping-running.png`（局部图 `misc-01/misc-net-ping-running-panel.png`）；网段扫描进行中：`misc-01/misc-net-sweep-running.png`（局部图 `misc-01/misc-net-sweep-running-panel.png`）。 |
| net-result（工具的结果） | `misc-01/misc-net-ping-done.png` | 整窗。TCP Ping 完成：四条结果行（「✓ seq1 example.com:80 → 12ms」这样的写法）和一行汇总（M-17）。面板局部图：`misc-01/misc-net-ping-done-panel.png`。端口扫描完成：`misc-01/misc-net-scan-done.png`（局部图 `misc-01/misc-net-scan-done-panel.png`）；网段扫描完成：`misc-01/misc-net-sweep-done-fp.png`。 |
| **ACP 接入** | | |
| acp-panel（ACP 接入面板） | `misc-01/misc-acp-chat-answer.png` | 整窗。右侧的「ACP 接入」面板：会话页签「新会话」、消息区（用户发的一句、左侧带竖线的灰色「思考」小字、一段回答）、底部的输入框；输入区左下角是写着「上下文窗口」的下拉框（实际选的是模式），右下角是「发送」（M-27）。面板局部图：`misc-01/misc-acp-chat-answer-panel.png`。已连上但没有消息时：`misc-01/misc-acp-starting-connected.png`（局部图 `misc-01/misc-acp-starting-connected-panel.png`）。 |
| acp-error（Agent 启动失败或出错提示） | `misc-01/misc-acp-failed-start-failed.png` | 整窗。Agent 启动失败：消息区顶部一条红底提示，里面是英文原文「agent request timeout: initialize」，标题旁写「未连接」，没有「重新连接」，输入框仍能打字（M-23、M-25）。面板局部图：`misc-01/misc-acp-failed-start-failed-panel.png`。Agent 退出后的同一种状态：`misc-03/misc-acp-exit-exited.png`（局部图 `misc-03/misc-acp-exit-exited-panel.png`）。 |
| acp-permission（权限询问框） | `misc-01/misc-acp-permission-dialog.png` | 整窗。ACP 权限询问框：标题「ACP 权限请求」，正文只有「Agent 请求权限」，下面是四个外观相同的英文按钮（M-20、M-21）。这是审视时的样子，现行源码已按对话框设计稿改成「拒绝」「允许」加「本次会话不再询问」。对话框局部图：`misc-01/misc-acp-permission-dialog-crop.png`。 |
| **会话录制** | | |
| rec-panel（会话录制面板） | `misc-01/misc-sesslog-files-files.png` | 整窗。会话录制面板，有 3 个录制文件：上方是状态卡片，下面是文件列表，每行有文件名、大小、时间和「回放」「重命名」，删除只有一个垃圾桶图标（M-36、M-38、M-39）。面板局部图：`misc-01/misc-sesslog-files-panel.png`。没有文件时：`misc-01/misc-sesslog-empty-no-files.png`（局部图 `misc-01/misc-sesslog-empty-panel.png`）；录制中：`misc-01/misc-sesslog-recording-recording.png`（局部图 `misc-01/misc-sesslog-recording-panel.png`）。 |
| rec-rename（重命名对话框） | `misc-01/misc-sesslog-rename-dialog.png` | 整窗。重命名对话框：输入框里预填了带 .log 的完整文件名（M-33）。对话框局部图：`misc-01/misc-sesslog-rename-dialog-crop.png`。 |
| rec-delete（删除确认框） | `misc-01/misc-sesslog-delete-confirm.png` | 整窗。删除录制文件的确认框，问句里带着文件名（M-40）。这是审视时的样子，现行源码已换上统一的外框和新的红底，文字没有改。对话框局部图：`misc-01/misc-sesslog-delete-dialog-crop.png`。 |
| rec-play（回放窗口） | `misc-01/misc-sesslog-replay-playing.png` | 整窗。回放窗口，正在播放：终端记录，底部的进度条、「重来」「暂停」和倍速按钮（M-37）。窗口局部图：`misc-01/misc-sesslog-replay-dialog.png`。其他：`misc-01/misc-sesslog-replay-paused.png`（已暂停）、`misc-01/misc-sesslog-replay-speed-8x.png`（8 倍速）、`misc-01/misc-sesslog-replay-ended.png`（播完）。 |
| **VNC 与 RDP** | | |
| vnc-view（VNC 视图） | `misc-01/misc-vnc-connect-connected.png` | 整窗。VNC 视图：顶栏左边是绿色圆点加「已连接 192.0.2.10:5900 · RFB」，右边是「双击滚动 · 长按右键」，底部是工具栏，画面是全黑的（截图环境里没有桥接服务，不是真实的远端画面）（M-43、M-45）。顶栏局部图：`misc-01/misc-vnc-connect-topbar.png`。连接中：`misc-01/misc-vnc-connect-connecting.png`（局部图 `misc-01/misc-vnc-connect-connecting-topbar.png`）。 |
| vnc-toolbar（VNC 工具栏与提示） | `misc-01/misc-vnc-connect-clipboard.png` | 整窗。VNC 视图底部的工具栏：「断开」「全屏」「发送剪贴板」「画质 6」「截图」；点「发送剪贴板」以后，旁边出现一行绿色的「读取剪贴板失败」，失败也用成功样式（M-46）。工具栏局部图：`misc-01/misc-vnc-connect-toolbar.png`。其他提示：`misc-01/misc-vnc-connect-snapshot.png`（没有画面时点「截图」）、`misc-01/misc-vnc-connect-quality.png`（点「画质」之后）。 |
| rdp-prompt（RDP 暂不可用的提示） | `misc-02/misc-rdp-entry-quick.png` | 整窗，补截。在快速连接框输入 rdp://192.0.2.10 回车以后弹出的提示框：一句「RDP 直连暂禁用（native 崩溃待修）：目标 192.0.2.10。VNC 可用 vnc:// 替代」、一个空输入框和「取消」「确定」（M-44）。这是审视时的样子，现行源码已去掉输入框，改成只有「知道了」的纯提示。提示框局部图：`misc-02/misc-rdp-entry-dialog-crop.png`。新建连接引导窗里选 RDP（一行说明，「连接」是灰的）：`misc-02/misc-rdp-entry-wizard.png`（局部图 `misc-02/misc-rdp-entry-rdp-wizard-crop.png`）。 |
| **诊断导出与 AppD** | | |
| diag-menu（「文件」或「帮助」菜单里的导出入口） | `misc-01/misc-diag-file-menu.png` | 整窗。打开的「文件」菜单，里面有「导出配置…」（它调用的其实也是诊断导出，M-49）。「帮助」菜单里的「诊断导出」：`misc-01/misc-diag-help-menu.png`。 |
| appd-panel（AppD 服务管理面板） | `misc-01/misc-appd-placeholder.png` | 整窗。AppD 服务管理面板：只有「即将上线」一句占位文字（M-18、M-19）。面板局部图：`misc-01/misc-appd-placeholder-panel.png`。从菜单打开：`misc-01/misc-appd-via-menu.png`。 |

## 没有截图的画面

没有。清单里的 45 个画面都找到了截图。

有三处的截图不能完全代表画面本身，做对照表时要知道：

1. vnc-view：截图环境里没有 VNC 桥接服务，`misc-01/misc-vnc-connect-connected.png` 的画面是全黑的，只有顶栏和工具栏是真实的界面。
2. rdp-prompt：`misc-02/misc-rdp-entry-dialog-crop.png` 是审视时的提示框（带一个输入框和「取消」「确定」）。按 `panels-misc-brief.md`，现行源码已把它改成只有「知道了」的纯提示，没有输入框。
3. acp-permission、rec-delete、ft-dialog：按简报，这三处对话框的外框在审视之后已经换过（ACP 权限询问框已按对话框设计稿实现；会话录制的删除确认和 SFTP 的提问框已换成统一外框），截图是审视时的样子。

## 报告里提到但审视时没有截图的状态

三份简报里有两份写明了这类说明，原话如下：

- 出自 `panels-transfer-brief.md` 第五节第 13 条：「没有截到的状态（报告第五节）：浅色主题、窗口很窄时、只用键盘操作、系统的保存和选择文件对话框、真机上开启 SSH 服务时系统的权限确认。」
- 出自 `panels-devenv-brief.md` 第五节第 14 条：「有些状态审视时没有截图：批量安装和批量卸载的过程、面板最窄（380）和最宽（780）时的布局、浅色配色下的出错状态和进行中状态。画这些画面时没有「现在」的对照图。」

`panels-misc-brief.md` 没有写这类说明。三份审视报告各自都有一节「五、没能截到的状态与原因」（`findings/transfer.md` 第 480 到 492 行、`findings/devenv.md` 第 597 到 607 行、`findings/misc.md` 第 466 到 481 行），比简报列得多。其中与上面清单里的画面有关、简报没有抄进去的有：

- 文件传输与端口转发：单条转发规则「失败」的样子（规则数据里没有状态字段，界面也没有对应的显示，pf-rules）；FTP 传输的百分比和速度（界面不显示）；SFTP 断线后自动重连（面板没有重连逻辑）；编辑器打开二进制文件或超大文件时的表现。
- 开发环境与容器面板：系统的文件选择与保存对话框（导入 tar、「选择文件…」、导出 OCI tar 的保存位置，hue-images）；Go 运行时页（默认被编译开关隐藏）；「安装推荐版本」成功以后的页面；环境变量页保存、迁移之后文件里的真实内容；队列暂停后的恢复；轮询造成的界面闪动。
- 其余面板：VNC 真实连接成功后的画面、要求输入密码、使用中远端断开（vnc-view）；RDP「不可用」的专门界面和 RDP 连接成功后的画面（rdp-prompt）；AppD 的服务列表、加载中、操作进行中与结果（功能没有实现，appd-panel）；ACP 处理过程中点「停止」（界面上没有停止入口）和处理中 Agent 退出的提示行；真实 Agent 发出的权限请求内容（acp-permission）；网络工具箱的真实耗时、TCP Ping 中途停止生效（net-running）；重命名成功后的文件列表和真实录制文件的内容（rec-rename、rec-play）。
