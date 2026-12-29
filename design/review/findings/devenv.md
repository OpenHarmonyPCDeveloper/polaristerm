# 开发环境与容器面板（devenv）：界面审视

- 审视时间：2026-12-20 16:14–21:08（读时钟；期间运行进程重启过三次，分两轮完成：第一轮拍下 00–04 批次并写出初版报告，第二轮把没来得及细看的截图逐张看完，另补拍 05 批次）
- 截图目录（没有带进仓库）：`devenv-01/`（175 张）、`devenv-02/`（111 张）、`devenv-03/`（37 张）、`devenv-04/`（15 张）、`devenv-05/`（25 张，第二轮补拍）；`devenv-00/` 是最早的 4 张试拍，不引用。01–05 批次共 363 张 PNG（含 5 张场景中途出错的 `*-FAILED.png` 和跨批次重复的同一状态）。下文文件名都省略 `devenv-` 前缀，并标明所在目录。
- 涉及的组件：`polaristerm/src/renderer/src/DevEnvPanel.tsx`（开发环境面板）、`DevEnvEco.tsx`（生态页面内容）、`SoftwareCenter.tsx`（软件中心弹窗）、`HuePanel.tsx`（HUE 容器引擎面板与「HUE 快速入门」）、`App.tsx`（入口、Esc 与事件分发）、`Settings.tsx` 与 `app.css`（配色方案与字号）
- 说明：本次只出报告，不改应用代码。每条问题后面的「代码位置」指 `polaristerm/src/renderer/src/` 下的文件与行号。

## 一、结论

1. 整体印象：两个面板的信息组织是清楚的（左侧导航 + 右侧内容，HUE 用四个页签），常规路径（看列表、装一个工具、切换版本、启动一个环境）都能走通；浅色配色下布局与深色配色一致，没有错位，但说明文字更淡（D-48）。
2. 最突出的一类问题是**出错和进行中没有说清楚**：目录加载失败、环境检测失败、引擎不可用、拉取失败、安装请求被拒、平台接口不可用（软件中心），这些情况界面上要么没有任何提示，要么给出一个与真实原因不符的说法（「网络不可用」「系统缺少 zsh」「无镜像」「共 0 个库」）。HUE 面板还有三处用固定计时和固定文案代替真实结果。
3. 第二类是**小字看不清（深色、浅色两种配色都有，浅色更严重）**：两个面板和软件中心里版本号、大小、命令名、许可证、分区标题、页脚说明、环境变量的值大量使用 8–9.5px 的灰色文字，深色配色下对比度 3.1–3.6:1，浅色配色下只有 2.0–2.6:1；HUE 镜像卡片的来源行在深色配色下对比度只有 1.1:1。
4. 第三类是**同一件事有两套做法或叫法**：卸载确认有图标两步确认和行内确认两套控件；任务失败卡片有两个「关闭」；后台任务状态直接显示英文原值；「构建 / 导入日志」里混进了测速、导出、进程信息；软件中心四个页签的刷新、翻页、安装按钮各有一套做法，出错时有的页签有说明、有的没有；环境变量列表里两类行的高度和两列的位置不同；环境变量页保护未保存修改的做法在切换页面、切换文件、做迁移三处各不相同。
5. 问题合计 51 条：P1 11 条、P2 31 条、P3 9 条。文案问题另列 65 行（第四节），其中 3 行同时算作问题（D-14、D-27 及 D-01 里的错误说法）。

最值得先改的三条：D-16（HUE 引擎不可用时显示成「无镜像」）、D-17（拉取镜像没有进度也没有结果）、D-01（软件目录加载失败的原因不显示、版本过新被说成网络不可用）。第二轮看完其余截图之后，这三条的顺序没有变：新增的 P1 里，D-42（软件中心在接口不可用时显示「共 0 个库」或一直「载入中…」）和 D-01 是同一类问题，建议一起改；D-48（浅色配色下说明文字的对比度只有 2.56:1）只需要改两个颜色值，可以顺手先改。

## 二、覆盖清单

「已看」表示逐张看过并量了数据；「已截未细看」表示截图已拿到、状态与场景一致，但没有逐张审。第二轮之后，本区域的每一行都是「已看」；只有最后一行（属于别的区域的截图）仍标「已截未细看」。

| 界面块 | 状态 | 截图文件名 | 说明 |
|---|---|---|---|
| 开发环境面板·打开 | 检测、发现、目录都未返回 | 02：open-detect-pending.png、open-detect-pending-content.png | 已看。只有一行「加载中…」 |
| 开发环境面板·打开 | 检测与发现已返回、目录未返回 | 02：open-manifest-pending.png | 已看 |
| 开发环境面板·打开 | 全部返回 | 02：open-loaded.png | 已看 |
| 开发环境面板·打开 | 环境检测出错（环境变量页、Harmonybrew 页） | 02：open-detect-failed.png、open-detect-failed-env.png、open-detect-failed-brew.png | 已看。Harmonybrew 页给出错误的「缺少 zsh」说法 |
| 基础工具页 | 列表（已安装、可安装、系统已带） | 02：tools-list.png、tools-list-top.png、tools-list-bottom.png | 已看，量了字号与对比度 |
| 基础工具页 | 首次加载目录失败 | 02：tools-catalog-fail-first.png、tools-catalog-fail-first-content.png | 已看 |
| 基础工具页 | 目录为空、离线但已有安装记录、目录版本过新 | 02：tools-catalog-empty.png、tools-offline-installed.png、tools-schema-unsupported.png、tools-schema-unsupported-content.png | 已看（版本过新的那张在 01 批次细看，02 批次同步骤重拍） |
| 基础工具页 | 手动刷新时取目录失败（404、被拒绝） | 02：tools-fetch-404.png、tools-fetch-rejected.png | 已看。404 时列表被清空、提示「网络不可用」；被拒绝时没有任何提示（D-04） |
| 基础工具页 | 搜索有结果 / 无结果 | 02：tools-search-git.png、tools-search-empty.png、tools-search-empty-content.png | 已看 |
| 基础工具页 | 批量模式、批量选中 | 02：tools-batch-mode.png、tools-batch-bar.png、tools-batch-selected.png | 已看 |
| 基础工具页 | 重新检测中 | 02：tools-probing.png | 已看 |
| 基础工具页 | 卸载确认 | 02：tools-uninstall-confirm.png、tools-uninstall-confirm-row.png | 已看 |
| 安装一个工具 | 启动中、下载中、步骤进度 | 02：install-starting.png、install-starting-row.png、install-downloading.png、install-downloading-row.png、install-step3-row.png、install-step6-row.png | 已看（01 批次同状态细看，02 批次重拍） |
| 安装一个工具 | 任务运行中再点一次、取消 | 02：install-second-click.png、install-starting-cancelled.png、install-cancelled.png、install-cancelled-row.png | 已看 |
| 安装一个工具 | 失败、启动失败、请求被拒绝 | 02：install-failed.png、install-failed-row.png、install-start-fail.png、install-start-fail-row.png、install-rejected.png、install-rejected-row.png | 已看。被拒绝后一直停在「启动中…」 |
| 安装一个工具 | 成功 | 02：install-success.png、install-success-running.png、install-success-content.png | 已看 |
| 运行环境页（Python/Java/Node.js/Lua/Rust） | 版本列表、只有一个版本、未安装、目录里没有 | 04：runtime-python.png、runtime-python-versions.png、runtime-java.png、runtime-node-gate.png、runtime-lua-unavailable.png、runtime-rust.png | 已看 |
| 运行环境页 | 切换版本进行中、切换失败 | 04：runtime-switch-running.png、runtime-switch-running-content.png、runtime-switch-failed.png、runtime-switch-failed-content.png | 已看，量了按钮位置 |
| 运行环境页 | 卸载确认、卸载进行中、安装推荐版本 | 04：runtime-uninstall-confirm.png、runtime-uninstall-confirm-row.png、runtime-uninstall-running.png、runtime-uninstall-running-content.png、runtime-node-install-running.png；05：extra-rt-node-install-running.png、extra-rt-node-install-running-content.png、extra-rt-node-install-step3.png、extra-rt-node-install-failed.png | 卸载确认与卸载进行中已看：确认状态只有变红的垃圾桶和「×」（并入 D-08）；进行中在版本行下方显示进度条、状态文字和「取消」，进度条布局正常，状态文字「启动中…」9px、对比度 3.36:1（并入 D-09）。这张图里状态文字没有显示「卸载中」，是因为替身数据发出的任务编号和任务对不上，不代表真实表现。04：runtime-node-install-running.png 没有拍到「安装推荐版本」进行中：点按钮时上一个任务还在执行，界面没有任何反应（D-33）。05 批次已补拍（extra-rt-node-install-running.png、extra-rt-node-install-step3.png、extra-rt-node-install-failed.png）：点按钮后进度条出现在 20.11.1 这一行的下方，状态文字「下载中… 38%」9px、对比度 3.36:1（偏小偏淡，并入 D-09），右边是「取消」（10px、对比度 15.55:1）；失败后同一位置变成红色的「失败」（9px、对比度 5.87:1）和「重试」「关闭」，按钮都带文字，未发现新的问题 |
| 生态页面 Node.js / Harmonybrew | 已装、门槛说明、体检、任务卡片 | 01：pages-node.png、pages-brew-installed.png、pages-brew-doctor.png、pages-brew-task-failed.png | 已看 |
| 生态页面 Node.js / Conan / Harmonybrew | 源已保存、三方库已装、可升级、已是最新、任务进行中与完成、缺少 git 或 zsh、缺少 Python | 01：pages-npm-saved.png、pages-pip-saved.png、pages-pip-saved-content.png、pages-conan-installed.png、pages-conan-goto-python.png、pages-python-gate.png、pages-brew-outdated.png、pages-brew-uptodate.png、pages-brew-task-running.png、pages-brew-task-done.png、pages-brew-task-card.png、pages-brew-task-card-log.png、pages-brew-missing.png、pages-brew-missing-nogit.png、pages-brew-missing-nozsh.png、pages-conan-missing.png、pages-conan-missing-nopython.png | 已看。源保存后的页面正常：选中的源带「生效中」标记（9px、对比度 9.32:1），保存结果用一条灰色小字提示（D-34）；Harmonybrew 页「✓ 所有包均为最新」「检查更新」「全部升级（2）」、可升级列表（版本 9px、对比度 3.36:1，见 D-09）、任务进行中与完成都正常；发现 D-35（缺少 zsh 时没有下一步）、D-12 的补充（体检结果长行被截断）。未安装 Conan 且缺少 Python 时的引导卡片（「未安装 Conan / 需要先安装 Python 运行时 / 前往 Python」）文字清楚，未发现问题。pages-brew-task-card.png 与 pages-brew-task-card-log.png 两张内容相同（任务还没有输出）；conan-missing 与 conan-missing-nopython 两个场景的界面内容与文件名相反，以界面为准 |
| 环境变量页 | 列表、编辑、未保存提示、保存与失败、迁移向导、文件不可读 | 01：env-env.png、env-env-content.png、env-env-empty.png、env-env-unreadable.png、env-edit-single.png、env-edit-multi.png、env-edit-text.png、env-edit-managed.png、env-edit-managed-dialog.png、env-edit-single-dialog.png、env-edit-multi-dialog.png、env-dirty.png、env-dirty-footer.png、env-nav-guard.png、env-nav-guard-banner.png、env-after-discard.png、env-env-saved.png、env-env-save-fail.png、env-env-save-fail-flash.png、env-migrate-step1.png、env-migrate-step1-dialog.png、env-migrate-step2.png、env-migrate-step2-dialog.png、env-migrate-done.png；05：extra-env-seg-guard-save.png、extra-env-migrate-dirty-before.png、extra-env-migrate-dirty-step1.png、extra-env-migrate-dirty-step2.png、extra-env-migrate-dirty-done.png、extra-env-nav-guard-save-fail-left.png、extra-env-nav-guard-save-fail-back.png | 已看。列表、三种编辑状态（单值、多值、自动管理变量）、未保存时的底栏和离开提示条、放弃修改后、保存成功都正常：对话框标题 12px、对比度 15.55:1，「取消」11px、对比度 10.98:1，「确定」11px、对比度 6.91:1；离开提示条「环境变量有 2 处未保存修改」与底栏「保存（2 处）」的数字一致，三个按钮「保存并离开 / 放弃 / 留下」都带文字。发现 D-38（文件读不出来时按空文件处理）、D-39（两类行高度不同、两列没有对齐）、D-40（迁移预览不标出覆盖）、D-41（编辑对话框下半部分空白）；保存失败的提示并入 D-34，对话框不响应 Esc 并入 D-22。注意两张图的替身数据问题：env-migrate-done.png 里迁移后的列表仍是迁移前的内容（EDITOR 还是 vim，也没有新增的变量），原因是替身的读取接口总是返回原来的文件内容，真实应用会在写入后重新读取文件；env-env-empty.png 是切到空的 .profile 后拍到的，顶部还留着上一步迁移成功的提示（见 D-34）。05 批次补拍了几种「有未保存修改时」的情况，新发现 D-49（做迁移时没保存的修改不提示就丢了）、D-50（切换启动文件时提示条上的按钮不完成切换；「保存并离开」不等保存结果）、D-51（「已修改」圆点和「N 处」与实际改动对不上） |
| 软件中心（从 Python 页「打开软件中心」进入） | 加载、搜索、无结果、安装中、失败、Node.js 与 Conan 入口、离线 | 01：center-python.png、center-python-dialog.png、center-python-loading.png、center-python-search.png、center-python-lookup.png、center-python-lookup-row.png、center-python-lookup-missing.png、center-python-none.png、center-python-hot.png、center-python-install.png、center-python-install-content.png、center-installing.png、center-installing-row.png、center-failed-in-center.png、center-failed-behind.png、center-failed-behind-card.png、center-node.png、center-node-install.png、center-conan.png、center-conan-content.png、center-brew.png、center-brew-installed.png、center-brew-official.png、center-brew-official-loading.png、center-offline-python-noapi.png、center-offline-python-noapi-hot.png、center-offline-node-noapi.png、center-offline-node-noplatform.png、center-offline-conan-err.png；05：extra-center-conan-http404.png、extra-center-conan-rejected.png、extra-center-conan-recovered.png、extra-center-brew-official-loading.png、extra-center-brew-official-loaded.png、extra-center-brew-official-failed.png | 已看。入口：开发环境面板 → Python 页或 Node.js 页的「安装三方库 / 安装三方包」卡片 →「打开软件中心」。窗口结构（左侧 Python / Node.js / Conan / Harmonybrew，右侧内容）、已安装列表、全库搜索、查询适配命中（可选版本）、Node.js 的两个分类、Conan 列表、Harmonybrew 的三个页签和 Tap 源管理都正常：标题 13px、对比度 15.55:1；库名 10.5px、对比度 15.55:1；左侧页签名 11px（选中 14.43:1，未选中 11.49:1）；按钮 10px（可点时 15.55:1，变灰时 6.33:1）。发现 D-42（平台接口不可用时没有出错说明）、D-43（切换分类时没有加载提示）、D-44（查询适配的结果行）、D-45（名称和版本号没有对齐）、D-46（列表中间大片空白）、D-47（四个页签的做法不一致）；说明文字偏小偏淡并入 D-09，原生下拉框并入 D-36，安装失败没有提示见 D-28。几张图的说明：center-brew-official-loading.png 与 center-brew-official.png 内容相同（官方列表 0.4 秒后就返回了，没有拍到加载中的样子）；center-offline-conan-err.png 没有拍到「Conan 列表取不到」（替身数据对这次请求返回了正常结果，画面与 center-conan.png 相同），05 批次已补拍：列表取不到时有一行红色说明「暂时无法获取列表：HTTP 404」（9.5px、对比度 5.87:1），接口调用出错时原因被写成「网络不可达」（并入 D-42），点「刷新」后列表恢复（库名 10.5px、对比度 15.55:1）；Harmonybrew「Homebrew 官方」载入中显示「载入官方全库索引（首次较慢）…」（9.5px、对比度 3.36:1，并入 D-09），载入完成后的列表正常（名称 10.5px、对比度 15.55:1，「官方」标记 9px、对比度 9.14:1），取不到时页签显示「Homebrew 官方 0」、没有出错说明（并入 D-42）；center-offline-node-noplatform.png 拍的是打开软件中心之前的 Node.js 页；center-failed-behind.png 是关掉软件中心之后的面板 |
| HUE 快速入门（首次打开自动出现） | 对话框、按 Esc、点「开始使用」后再打开 | 02：hue-first-help.png、hue-first-help-dialog.png、hue-first-help-after-esc.png、hue-first-help-reopen.png、hue-first-after-help.png | 已看。按 Esc 对话框不关 |
| HUE 快速入门 | 点「拉取 Node.js」「拉取 Python」「从 tar 导入」 | 02：hue-first-help-quickpull.png、hue-first-help-quickpull-log.png、hue-first-help-quickpull-progress.png、hue-first-help-quickimport.png | 已看。点完对话框关闭，停在空的「构建」页签 |
| HUE 镜像页 | 数据未返回、有镜像、没有镜像 | 02：hue-images-loading.png、hue-images-images.png、hue-images-panel.png；03：hue-images-empty.png、hue-images-empty-panel.png | 已看。空列表有一行引导文字（10px、对比度 3.36:1，偏小偏淡，见 D-09） |
| HUE 镜像页 | 填好引用、拉取中（接口未返回）、进度事件到达、切到构建页签看日志、拉取失败 | 02：hue-images-pull-ready.png、hue-images-pull-pending.png、hue-images-pull-pending-row.png、hue-images-pull-progress.png、hue-images-pull-progress-build.png、hue-images-pull-failed.png | 已看 |
| HUE 镜像页 | 导入：等待选文件、进行中、结束 | 02：hue-images-import-picking.png、hue-images-import-running.png、hue-images-import-done.png | 已看 |
| HUE 镜像页 | Registry 白名单：列表、测速中、测速失败、测速通过 | 02：hue-images-registry.png、hue-images-registry-block.png、hue-images-registry-testing.png、hue-images-registry-fail.png、hue-images-registry-added.png | 已看。结果写到「构建」页签的日志里 |
| HUE 镜像页 | 删除镜像确认、GC 确认、启动环境失败、导出 | 03：hue-images-confirm-delete.png、hue-images-confirm-delete-dialog.png、hue-images-confirm-gc.png、hue-images-confirm-gc-dialog.png、hue-images-run-failed.png、hue-images-run-failed-hint.png、hue-images-export-log.png | 已看。两个确认框文字清楚（12px、对比度 15.55:1），发现 D-32（红色按钮上的白字对比度 2.77:1）、D-31（启动失败的提示不会消失）、D-26（来源行被裁掉开头）；导出的结果写在「构建」页签的日志里（D-21） |
| HUE 引擎不可用 | 镜像、运行环境、后台任务三个页签 | 01：hue-down-down.png、hue-down-down-panel.png、hue-down-down-envs.png、hue-down-down-jobs.png | 已看。显示成「无镜像」，没有「引擎不可用」的说明 |
| HUE 运行环境页 | 环境列表、统计、启动中、采样中、空列表、停止确认、进程列表、容器终端页签 | 01：hue-envs-envs.png、hue-envs-envs-panel.png、hue-envs-envs-stats.png、hue-envs-envs-stats-card.png、hue-envs-env-starting.png、hue-envs-envs-sampling.png、hue-envs-envs-empty.png、hue-envs-confirm-stop.png、hue-envs-confirm-stop-dialog.png、hue-envs-env-ps.png、hue-envs-env-tab.png、hue-envs-env-tabbar.png | 已看。停止确认框文字清楚、按钮带文字，未发现问题；发现 D-29（启动中没有提示）、D-30（标签页名称）；采样中的「采样中…」状态正常 |
| HUE 后台任务页 | 列表、空列表、任务日志（有 / 无） | 01：hue-jobs-jobs.png、hue-jobs-jobs-panel.png、hue-jobs-jobs-empty.png、hue-jobs-job-log.png、hue-jobs-job-log-dialog.png、hue-jobs-job-log-empty.png | 已看。空列表有引导文字；发现 D-20（日志对话框标题看不清）、D-23（失败状态最不显眼、排序）；没有日志时对话框是一大块空白，只有左上角一行「(无日志)」 |
| HUE 构建页 | 表单、填好、构建中、构建失败、导出失败、构建启动失败 | 02：hue-build-form.png、hue-build-form-panel.png、hue-build-form-top.png、hue-build-form-filled.png、hue-build-form-filled-bottom.png、hue-build-building.png、hue-build-building-log.png、hue-build-build-failed.png、hue-build-build-failed-log.png、hue-build-export-fail.png、hue-build-export-fail-log.png、hue-build-build-start-fail.png | 表单、填好、构建中已看，未发现新的问题：填好镜像标签后「构建镜像」按钮变为可点（11px、对比度 6.91:1），构建中按钮变成「构建中…」并变灰，日志逐行显示「[1/4] FROM scratch」这样的进度（9.5px、对比度 13.14:1）；导出失败见第四节（英文原因为「No space left on device」）；三个输入框宽度不一致，并入 D-24。注意：hue-build-building-log.png 与 hue-build-export-fail-log.png 两张裁剪图裁到了上面的「生成 Huefile 预览」，日志内容以 hue-build-building.png、hue-build-export-fail.png 两张整屏图为准 |
| 浅色配色方案 | 基础工具、Python、环境变量、软件中心、HUE 两个页签 | 02：light-tools.png、light-tools-content.png、light-python.png、light-env.png、light-center.png、light-hue.png、light-hue-panel.png、light-hue-jobs.png | 已看。布局、字号和深色配色下一致，没有错位或截断；页面标题 13px、对比度 17.72:1，工具名 10px、对比度 17.72:1，按钮文字 10px（主按钮 5.17:1，普通按钮 4.83:1），选中页签名 10px、对比度 13.96:1。发现 D-48：灰色说明文字在白底上的对比度只有 2.56:1，命令标签 2.33:1，导航分组名 2.02:1，比深色配色下的 3.1–3.5:1 更淡 |
| 其他引导与空状态（不属于本区域，见第六节） | 拆分引导、零标签空状态、主机密钥确认、新建连接窗口 | 02：onboard-split-guide.png、onboard-split-guide-pane.png、onboard-no-tabs.png、onboard-hostkey.png、onboard-hostkey-dialog.png、onboard-new-connection.png | 已截未细看 |

## 三、问题清单

### 开发环境面板

**D-01 软件目录加载失败时看不到真实原因；目录版本过新被说成「网络不可用」**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：基础工具页，数据刚返回或点「刷新」之后。02：tools-catalog-fail-first.png、tools-schema-unsupported.png、tools-fetch-rejected.png
- 现象：首次加载失败时整页只有一行红字「软件列表加载失败，点右上「刷新」重试」，副标题是「共 0 个工具」。软件目录的版本比应用新时，显示的是「网络不可用——显示已安装的软件，可正常卸载」。
- 为什么是问题：三种不同原因（服务不可用、目录版本过新、解析失败）在界面上要么没有区分，要么给了错误的结论。「版本过新，请升级应用」这条文案在代码里有，但从来没有显示出来；用户看到「网络不可用」会去查网络，解决不了问题。
- 证据：错误行 9.5px、对比度 5.87:1，是页面上唯一的说明（02：tools-catalog-fail-first.png 的 `texts`）；「共 0 个工具」用的是 9px、对比度 3.36:1 的副标题样式。
- 建议：把失败原因（服务不可用 / 需要升级应用 / 数据解析失败 / 网络不可用）直接写在列表位置，配一个「重试」按钮；原因未知时再退到通用说法；加载失败时副标题不要显示「共 0 个工具」。
- 代码位置：`DevEnvPanel.tsx:384`（`catErr` 只写入、从不渲染）、`524–573`（`loadCatalog` 里四条错误文案）、`1284–1286`、`1439`

**D-02 环境检测失败被显示成「系统缺少 zsh 组件」「需要先安装 git」**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：Harmonybrew 页与环境变量页，环境检测接口出错之后。02：open-detect-failed-brew.png、open-detect-failed-env.png
- 现象：检测接口报错后，Harmonybrew 页标题旁是「未安装」，下面红字「系统缺少 zsh 组件，暂无法安装」「需要先安装 git」，再下面却又给出「一键安装（流式）」按钮。环境变量页只剩一行「无法直读（沙箱限制）」，变量列表为空，没有任何「检测失败，请重试」的说明。
- 为什么是问题：把「没拿到检测结果」当成「系统里没有」来下结论，会引导用户去装本来已经有的组件；同一页里「暂无法安装」和「一键安装」互相矛盾。
- 证据：截图里 zsh 与 git 在其他页面都显示为已具备（02：open-loaded.png 中「系统已带 git」）；检测出错后的两页都没有「检测失败」字样。
- 建议：检测失败时单独显示「环境检测失败」状态和「重新检测」按钮；拿不到检测结果时不要渲染依赖检测结论的门槛说明；环境变量页给出失败说明。
- 代码位置：`DevEnvPanel.tsx:419–422`（出错时只把检测结果置空）、`1472`、`1475`（门槛文案）

**D-03 安装请求被拒绝后，行里一直显示「启动中…」，只能取消**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：基础工具页，点「安装」之后接口直接报错。02：install-rejected.png、install-rejected-row.png
- 现象：进度条停在「启动中…」，右侧只有「取消」；没有失败提示，也没有「关闭」。运行日志里对应一条未处理的页面异常（`EACCES: permission denied`、`net::ERR_CONNECTION_RESET`）。
- 为什么是问题：任务其实没有启动，界面却一直说在启动；用户等不到结果，也不知道为什么。
- 证据：「启动中…」9px、对比度 3.36:1（02：install-rejected.png 的 `texts`）。
- 建议：启动请求失败时立即把这一行置为失败态，显示「启动失败」和原因，给「重试」「关闭」。
- 代码位置：`DevEnvPanel.tsx:490–500`（启动请求的返回没有失败处理）

**D-04 点「刷新」会触发第二次目录加载；刷新失败时要么清空列表并怪到网络上，要么没有任何提示**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：基础工具页右上「刷新」。02：tools-fetch-404.png、tools-fetch-rejected.png
- 现象：手动刷新时，页面会先清空再装回内容；从运行日志看，刷新一次会再发一次不带「强制刷新」的目录请求。刷新请求返回 HTTP 404 时，原来加载好的 10 个工具全部消失，页面变成「网络不可用——显示已安装的软件，可正常卸载」加 1 个已安装的 cmake，副标题是「共 0 个工具」。刷新请求直接出错（被拒绝）时，界面上没有任何变化和提示，仍是「共 10 个工具」，只在控制台留下未处理异常。
- 为什么是问题：同样是刷新失败，一种把已经拿到的数据丢掉并给出错误的原因，另一种悄悄保留旧数据；用户无法判断看到的是不是最新结果。
- 证据：404 那张：提示 9.5px、对比度 3.36:1，分区标题「已安装 · 1」，副标题「共 0 个工具」9px（02：tools-fetch-404.png 的 `texts`）；被拒绝那张：副标题仍是「共 10 个工具」，分区标题「已安装 · 2」「可安装 · 8」，页面上没有任何错误文字（02：tools-fetch-rejected.png 的 `texts`）；运行日志 `harness/areas/devenv/run-02.log` 中 `[devenv-tools] pageerror: net::ERR_CONNECTION_RESET`。
- 建议：刷新只发一次请求（带强制刷新标记）；刷新失败时保留上一次的列表并提示「刷新失败：<原因>」，不要改用「网络不可用」的说法。
- 代码位置：`DevEnvPanel.tsx:524–525`（加载开始先把目录置空）、`562`（请求没有失败处理）、`831–844`（目录为空时再加载一次）

**D-05 面板刚打开时只有一行「加载中…」，副标题是「共 加载中…」**
- 类别 / 先后：布局与信息层级 / P2
- 位置：开发环境面板打开后的头几秒。02：open-detect-pending.png、open-manifest-pending.png、open-detect-pending-content.png
- 现象：内容区只有一行文字「加载中…」，没有占位骨架或转圈；标题下是「共 加载中…」；「批量」按钮在没有任何数据时就可以点。
- 为什么是问题：一行孤零零的文字看起来像内容为空而不是正在加载；「共 加载中…」不是一句通顺的话。
- 证据：副标题样式 9px、对比度 3.36:1（与 02：tools-list.png 中的「共 10 个工具」相同样式）。
- 建议：用几行与列表行等高的占位块表示加载中；副标题在加载时留空或写「正在加载」；没有数据时禁用「批量」。
- 代码位置：`DevEnvPanel.tsx:1239`、`1283`

**D-06 搜索没有匹配项时，列表区一片空白**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：基础工具页搜索框。02：tools-search-empty.png、tools-search-empty-content.png
- 现象：输入没有结果的关键词后，列表区什么都没有，计数仍是「共 10 个工具」。
- 为什么是问题：分不清是「没有匹配」还是列表坏了；空状态需要一句说明。
- 证据：两张截图已看，列表区没有任何文字。
- 建议：显示「没有找到与「xxx」匹配的工具」；计数同步为当前结果数。
- 代码位置：`DevEnvPanel.tsx:1253`（搜索框）及其后的列表过滤处

**D-07 重新检测时显示「✓ 检测中」**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：基础工具页每一行的状态位置。02：tools-probing.png
- 现象：重新检测过程中，行尾是带对号前缀的「检测中」标签。
- 为什么是问题：对号表示「已完成且正常」，和「进行中」放在一起互相矛盾。
- 证据：标签 9px、字重 600、对比度 3.51:1，尺寸 43×14（02：tools-probing.png 的 `texts`）。
- 建议：进行中用转圈图标加「检测中」，不要加对号。
- 代码位置：`DevEnvPanel.tsx:1370`

**D-08 卸载确认有两套控件；运行环境页的图标确认没有文字，卸载当前版本也没有额外提醒**
- 类别 / 先后：各部分之间的一致性 / P2
- 位置：基础工具页与运行环境页的卸载。02：tools-uninstall-confirm.png、tools-uninstall-confirm-row.png；04：runtime-uninstall-confirm.png、runtime-uninstall-confirm-row.png
- 现象：点垃圾桶后，操作列里出现变红的垃圾桶和一个「×」（要求再点一次确认），同时行下方又展开一条「卸载 xxx（含命令链接与 PATH）？」，带「取消」「确认卸载」两个按钮。运行环境页只用前一种（图标点两次）：版本行里只把垃圾桶变红、旁边多一个「×」，没有任何文字说明；「再次点击确认卸载」这句话只存在于鼠标悬停提示里。要卸载的即使是当前正在使用的版本（行首有绿点，标题旁写着「当前 3.12.15」），也没有额外的提醒。
- 为什么是问题：同一个确认动作同时出现两套入口，四个按钮里有两个「取消」；两页做法还不一样。只靠变红的图标表达「再点一次确认」，第一次用的人看不懂；触摸屏上没有悬停提示。卸载当前版本之后终端里的 Python 会消失，这一步应当比卸载其它版本多一句提醒。
- 证据：基础工具页两张截图已看；04：runtime-uninstall-confirm-row.png 中确认状态是红色垃圾桶（约 24×24）加「×」，行内没有其它文字。
- 建议：统一成一种行内确认（文字说明 + 「取消」「确认卸载」），去掉变红的图标；卸载当前版本时说明文字写明「这是当前使用的版本，卸载后需切换到其它版本」。
- 代码位置：`DevEnvPanel.tsx:1065–1078`（图标两步确认，没有判断是否为当前版本）、`1406–1433`（行内确认）

**D-09 面板里的说明文字字号小、对比度不足**
- 类别 / 先后：颜色与风格 / P1
- 位置：开发环境面板各页。02：tools-list.png、open-detect-failed-env.png；01：hue-envs-envs.png（HUE 同类问题一并在此说明）
- 现象：版本号、大小、命令标签、许可证、分区标题、页脚说明都是 8–9px 的灰字，在深色配色下很淡。
- 为什么是问题：这些不是装饰，而是判断「装哪个版本、是哪个命令、什么许可证」要读的信息；对比度低于 4.5:1 且字号这么小，看不清。
- 证据（02：tools-list.png 的 `texts`）：版本与大小 8.5px、对比度 3.36:1；命令标签 8px、对比度 3.51:1；许可证 8px、对比度 3.36:1；分区标题「已安装 · 2」9px、对比度 3.36:1；「系统已带 git」8.5px、对比度 3.36:1；导航分组名 8.5px、对比度 3.12:1；环境变量页脚「保存自动备份 ×3 · 自动管理块只读 · PATH 保存时自动去重」8.5px、对比度 3.36:1。HUE 面板同类（01：hue-jobs-jobs.png、hue-envs-envs.png、hue-envs-envs-empty.png 的 `texts`）：两个空状态提示「无后台任务」「无运行环境 — 从「镜像」页启动」10px、对比度 3.36:1，是那一页唯一的文字；任务卡片里的镜像名和时长 8.5px、对比度 3.36:1；运行环境统计行 8.5px、对比度 3.36:1；Registry 地址 8.5px、对比度 3.36:1。软件中心里同类（01：center-python-lookup.png、center-offline-python-noapi.png 的 `texts`）：分类下面的说明「已适配：制品仓有鸿蒙 wheel，直接安装 · 每日同步」和空列表提示「没有找到相关库」9.5px、对比度 3.36:1；「共 6700 个库 · 来自 OHPCD 社区源」「第 1 页 · 共 6700」9px、对比度 3.36:1；库名后面的分类「· 数组计算」10.5px、对比度 3.36:1；标题旁的「安装 · 卸载 · 适配查询」10px、对比度 3.36:1。
- 建议：说明文字不小于 10.5px（正文 12px），颜色提到对比度 4.5:1 以上；许可证这类次要信息可以默认收起。
- 代码位置：`DevEnvPanel.tsx:1400`（行内说明 8.5px）、`app.css` 中 `.dbx-trow-meta`、`.dbx-badge.muted`、`.dbx-sec-title`、`.dbx-page-sub`、`.dbx-footer-note`、`.sfx-hint`、`.hue-size`、`.hue-stat` 的字号与颜色

**D-10 运行环境页的任务条看不出对应哪个版本**
- 类别 / 先后：布局与信息层级 / P2
- 位置：Python 页版本列表。04：runtime-switch-failed.png、runtime-switch-failed-content.png、runtime-switch-running.png
- 现象：切换版本失败后，红色进度条和「失败」「重试」「关闭」展开在其中一个版本行下方，但这一行没有任何高亮，三行等距排列；「失败」两个字又小又淡。另外每个版本行里都渲染了一条折叠的任务条，任务失败时这些折叠条里也各有一份「重试」「关闭」按钮（被裁掉看不见）。
- 为什么是问题：用户要自己猜是哪一版切换失败；隐藏的重复按钮会干扰键盘焦点顺序（需真机确认）。
- 证据：「失败」标签 9px、对比度 3.36:1，位置 (1384,192)；可见的「重试」「关闭」各 42×24。另外量到第一个版本行（3.12.15，行框 y=163–202）里的折叠任务条高度只有 1px（y=196），里面却各有一个 42×24 的「重试」「关闭」（y=185–209）；对这两个按钮的中心点做命中测试，返回的是该行的行框本身，说明它们被裁掉、点不到（运行日志 `harness/areas/devenv/run-04.log` 的 `HIT-RT`）。
- 建议：把任务条放进对应版本行并高亮该行；折叠的任务条里不要渲染按钮；「失败」改成醒目的红色标签。
- 代码位置：`DevEnvPanel.tsx:1084–1099`（失败分支没有判断是否为当前任务的行）

**D-11 生态页任务卡片失败时有两个「关闭」，而且不说明原因**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：Harmonybrew 等生态页底部的任务卡片。01：pages-brew-task-failed.png
- 现象：卡片标题行是「失败 清缓存」加一个「关闭」；卡片内容行是「✗ 执行失败」加「重试」和另一个「关闭」。「执行失败」四个字就是全部说明。
- 为什么是问题：两个「关闭」让人犹豫它们是否一样；失败原因没有显示，只能重试。
- 证据：截图已看；代码里失败摘要取最后一条带「✗」的输出行，没有时只显示「执行失败」。
- 建议：只保留标题行的「关闭」；内容行显示最后一条错误输出，没有时写「任务以退出码 n 结束」。
- 代码位置：`DevEnvPanel.tsx:1743–1779`

**D-12 「运行体检」的结果是原始英文输出，对错标记不可靠**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：Harmonybrew 页「运行体检」之后。01：pages-brew-doctor.png
- 现象：结果是一行行英文原文，每行前面加 ✓ 或 ✗。标记规则是「这一行里有没有 error / warning / problem 字样」，所以「You have unlinked kegs in your Cellar.」这条警告被标成 ✓，开头说明「这些警告只是提示」的句子被标成 ✗。没有汇总结论。较长的行被直接切断，没有省略号，例如第一条警告只显示到「…or Homebrew direct」。
- 为什么是问题：用户看不懂英文原文，也信不过对错标记；体检应给出「几项需要注意、分别是什么」的结论。
- 证据：输出行 9px，宽 346px（01：pages-brew-doctor.png 的 `texts`）；被截断的那一行文字框 346×24（01：pages-brew-task-running.png 的 `texts`）。
- 建议：按条目归类为「需要处理 / 可以忽略」，用中文短句说明，最后给一行汇总；英文原文折叠在「查看详情」里，长行换行显示或悬停看全文。
- 代码位置：`DevEnvPanel.tsx:822–828`

**D-13 生态页的门槛说明被挤在窄列里按字断行**
- 类别 / 先后：对齐 / P2
- 位置：Node.js 页、Harmonybrew 页标题下方的「安装三方包 / 安装三方库」卡片。01：pages-node.png、pages-brew-installed.png、center-offline-node-noplatform.png
- 现象：说明文字「鸿蒙适配 2900+ · 官方免适配 4.5 万+ · 热门排行 · 当前 20.11.1」只占 193px 宽，在「热|门排行」「已装管|理」这样的词中间折行，第二行以分隔点开头。Harmonybrew 页卡片的「常用精选 + Homebrew 全库搜索 · 已装管理」折成两行后，第二行只有一个「理」字。
- 为什么是问题：面板内容宽 367px，说明却只用了大约一半，折行位置落在词中间，读起来吃力。
- 证据：两行文字的方框都是 193×30，10px（01：pages-node.png 的 `texts`）；Harmonybrew 页的说明同样是 193×30（01：pages-brew-uptodate.png 的 `texts`）。
- 建议：说明文字占满内容宽度；空间不够时按「·」分段换行，不要在词中间断。
- 代码位置：`DevEnvPanel.tsx:1184`

**D-14 中文界面里用英文冒号拼接原始错误**
- 类别 / 先后：文案 / P2
- 位置：基础工具页、生态页任务失败处。02：install-start-fail.png、install-start-fail-row.png
- 现象：启动失败时显示「启动失败: 」加原始错误文本。
- 为什么是问题：中英标点混排，原始错误没有翻译，不是面向用户的说法。
- 证据：两张截图已看。
- 建议：改成「启动失败：<中文原因>」，原始错误放进展开详情。
- 代码位置：`DevEnvPanel.tsx:493`

**D-15 面板的关闭按钮没有提示文字**
- 类别 / 先后：各部分之间的一致性 / P3
- 位置：开发环境面板与 HUE 面板标题栏右侧。02：open-loaded.png、hue-images-panel.png
- 现象：「刷新」「帮助」按钮都有悬停提示，「×」关闭按钮没有。
- 为什么是问题：同一排按钮有的有提示、有的没有。
- 证据：源码中刷新、帮助按钮有 `title`，关闭按钮没有。
- 建议：补上「关闭面板」。
- 代码位置：`DevEnvPanel.tsx:914–924`；`HuePanel.tsx:253–263`

### HUE 容器引擎面板

**D-16 引擎不可用时，面板显示成「无镜像」**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：HUE 面板三个页签，引擎接口全部报错时。01：hue-down-down.png、hue-down-down-envs.png、hue-down-down-jobs.png
- 现象：镜像页显示「无镜像 — 通过上方拉取或从 tar 导入」「Registry 白名单 · 0」，「导入」「GC」按钮照常可点；没有任何「引擎不可用」的字样。
- 为什么是问题：用户会以为这只是还没拉过镜像，接着去点「导入」，然后再次失败；「功能在这台设备上用不了」这一状态在界面上不存在。
- 证据：截图已看；加载函数把所有错误都忽略，列表保持为空。
- 建议：加载失败时显示「HUE 引擎不可用」的原因和处理办法（如「请确认 HUE 已安装或服务已启动」），禁用依赖引擎的按钮，并提供「重试」。
- 代码位置：`HuePanel.tsx:81–87`（`reload` 忽略全部错误）

**D-17 拉取镜像没有进度，也没有完成或失败的提示**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：镜像页「拉取」。02：hue-images-pull-pending.png、hue-images-pull-pending-row.png、hue-images-pull-progress.png、hue-images-pull-progress-build.png、hue-images-pull-failed.png
- 现象：点「拉取」后按钮转圈；之后进度事件陆续到达，镜像页没有任何变化；切到「构建」页签，日志区也只有「Step 日志将在此流式显示」；任务以失败退出后，界面同样没有任何提示。
- 为什么是问题：拉取可能要几分钟，用户不知道进行到哪一步，也不知道什么时候结束、有没有成功。
- 证据：「Step 日志将在此流式显示」9.5px、对比度 7.58:1，是构建页日志里唯一的一行（02：hue-first-help-quickpull.png 的 `texts`，同一路径）；面板没有订阅任务退出事件，拉取事件的编号也从未登记，所以进度日志被过滤掉。
- 建议：拉取开始后登记事件编号、把进度写进日志并显示百分比；结束时按退出码提示「拉取完成」或「拉取失败：原因」，并刷新镜像列表。
- 代码位置：`HuePanel.tsx:115–123`（`doPull` 不处理返回值）、`92–98`（日志按事件编号过滤）

**D-18 快速入门里的「快速操作」把用户带到空的「构建」页签**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：「HUE 快速入门」对话框下方的「拉取 Python / 拉取 Node.js / 拉取 GCC / 从 tar 导入」。02：hue-first-help-quickpull.png、hue-first-help-quickpull-log.png、hue-first-help-quickpull-progress.png、hue-first-help-quickimport.png
- 现象：点任一「快速操作」后对话框立即关闭，面板切到「构建」页签，表单是空的，日志区只有「Step 日志将在此流式显示」。
- 为什么是问题：这是新用户的第一个动作，结果像是什么都没发生；说明被关掉，落点又是一个无关的页面。
- 证据：四张截图已看；落点日志只有一行占位文字（9.5px）。
- 建议：点「拉取 …」后留在「镜像」页签，把引用填进输入框并开始拉取，同时显示进度；对话框可以保留，等操作开始后再淡出。
- 代码位置：`HuePanel.tsx:520–534`（快速操作按钮）、`447`

**D-19 导入、清理、构建用固定计时和固定文案代替真实结果**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：镜像页「导入」「GC」，构建页「构建镜像」。02：hue-images-import-done.png、hue-build-build-failed.png、hue-build-build-failed-log.png、hue-build-build-start-fail.png
- 现象：导入在固定 1.5 秒后显示结束，清理在固定 1.2 秒后显示完成，都不看任务是否真的退出。构建任务以退出码 1 结束时，日志最后一行仍然是绿色的「✓ 构建流程结束」。构建启动失败时只有「✗ 构建启动失败」，没有原因。
- 为什么是问题：界面报告的「结束」「完成」与实际结果无关；失败的构建被写成成功，用户会拿一个坏镜像去运行。
- 证据：「✓ 构建流程结束」9.5px、绿色、对比度 11.14:1（02：hue-build-build-failed.png 的 `texts`，该场景中构建任务退出码为 1）；「✗ 构建启动失败」9.5px、红色（02：hue-build-build-start-fail.png 的 `texts`）。
- 建议：订阅任务退出事件，按退出码写「✓ 构建完成」或「✗ 构建失败（退出码 n）」；导入和清理同样等真实退出；启动失败带上原因。
- 代码位置：`HuePanel.tsx:163–189`（构建，第 184 行固定写成功）、`192–202`（导入）、`212–220`（清理）

**D-20 HUE 里有两处深色字压在深色底上，几乎看不见**
- 类别 / 先后：颜色与风格 / P1
- 位置：镜像页每张镜像卡片的第二行；后台任务页「查看日志」打开的对话框标题。02：hue-images-images.png、light-hue-panel.png（对照）；01：hue-jobs-job-log-dialog.png、hue-jobs-job-log-empty.png
- 现象：卡片里「pull: registry.example.com/library/python:3.12」这一行是深蓝黑色字压在深灰底上，要凑近才看得到；切到浅色配色后同一行清晰可读。任务日志对话框的标题「任务日志 · job-5b02」也是同样的深色字，在深色配色下几乎看不见，只剩旁边的图标。
- 为什么是问题：来源是区分「拉取的、导入的、自己构建的」唯一的信息，对话框标题说明这是什么窗口；这两处文字的颜色是按浅色背景定的，没有随配色变化。
- 证据：来源行 12px、标题 11px，颜色都是 rgb(15,23,42)，背景 rgb(32,32,36)，对比度都是 1.1:1（02：hue-images-images.png、01：hue-jobs-job-log.png 的 `texts`）。
- 建议：改用随配色变化的次要文字颜色（深色下对比度不低于 4.5:1）；对话框标题用正常的标题颜色。
- 代码位置：`HuePanel.tsx:311`（来源行）、`460`（日志对话框标题）

**D-21 测速、导出、进程信息都写进「构建 / 导入日志」，还会把人带到「构建」页签**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：镜像页「测速并添加」「导出 OCI tar」，运行环境页「进程」。02：hue-images-registry-testing.png、hue-images-registry-fail.png、hue-images-FAILED.png；03：hue-images-registry-added.png、hue-images-export-log.png；02：hue-build-export-fail.png
- 现象：在镜像页测速，面板自动跳到「构建」页签，结果「✓ https://mirror.example.com → HTTP 200」写在构建日志里；导出镜像的结果也写在那里。在运行环境页点「进程」，面板同样跳到「构建」页签，日志里是进程列表的原始输出（「PID 1201 PPID 1 S sh /bin/sh」这样的行）。
- 为什么是问题：用户在镜像页操作，却被带到另一页找结果；日志的名字叫「构建 / 导入日志」，内容和名字对不上。
- 证据：结果行 9.5px、绿色（03：hue-images-registry-added.png 的 `texts`）；02：hue-images-FAILED.png 是测速通过后的界面，停在「构建」页签。
- 建议：测速、导出、进程这类操作的结果就地显示（镜像页对应位置或简短提示）；日志改名「操作日志」或按页签分开。
- 代码位置：`HuePanel.tsx:223–241`（测速）、`205–210`（导出）、`355`（进程列表）

**D-22 HUE 的对话框和环境变量页的对话框不响应 Esc 键**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：「HUE 快速入门」与「任务日志」对话框。02：hue-first-help-after-esc.png；01：hue-jobs-job-log-dialog.png。环境变量页的「编辑环境变量」与「迁移」对话框（这一部分只对照了源码，没有截图）
- 现象：快速入门打开时按 Esc，对话框不关闭（点遮罩或「开始使用」才关）。任务日志对话框同样没有 Esc 处理，关闭按钮没有提示文字。环境变量页的三个对话框（编辑变量、迁移第一步、迁移第二步）在源码里也没有 Esc 处理，只有「新变量名」输入框处理了回车。
- 为什么是问题：应用里其他对话框和菜单都可用 Esc 关闭（软件中心弹窗就响应 Esc），这里不一致；键盘用户多一步找关闭按钮。
- 证据：02：hue-first-help-after-esc.png 中按 Esc 后对话框仍在，画面与 02：hue-first-help.png 相同。源码里 `DevEnvPanel.tsx` 全文只有第 1714 行一处按键处理（回车），没有 `Escape`；`SoftwareCenter.tsx:31` 有 `Escape` 处理。
- 建议：这几个对话框都监听 Esc 关闭。
- 代码位置：`HuePanel.tsx:455–468`（任务日志）、`469–540`（快速入门）；`DevEnvPanel.tsx:62–189`（编辑变量对话框）、`1646–1657`（迁移第一步）、`1660–1684`（迁移第二步）

**D-23 后台任务状态直接显示英文原值；「PID」一栏实际是进程数**
- 类别 / 先后：各部分之间的一致性 / P2
- 位置：后台任务页、运行环境页。01：hue-jobs-jobs.png、hue-envs-envs.png
- 现象：任务状态一栏是 `running`、`exited (0)`、`exited (2)`；运行环境统计行是「PID 3 · CPU 2.6% · MEM 67.1 M · R/W 1.0 MB/2 K」，其中「PID」后面的数字是进程数量，同一行里内存写「M」、读写写「MB」和「K」。失败的任务（退出码 2）在列表里排第一行，状态是淡淡的灰色，成功的任务反而是绿色；运行中的任务排在最后一行。
- 为什么是问题：中文界面里混着英文状态词，`exited (2)` 还要用户自己理解括号里是退出码；标签写「PID」会让人以为是一个进程号；最需要被注意的失败状态是整页最不显眼的文字。
- 证据：失败状态「exited (2)」8.5px、对比度 3.36:1（灰色），成功状态「(0)」8.5px、对比度 9.32:1（绿色）（01：hue-jobs-jobs.png 的 `texts`）；统计行 8.5px、对比度 3.36:1（01：hue-envs-envs.png 的 `texts`）；状态文字直接取自接口字段。
- 建议：状态改为「运行中」「已退出（退出码 2）」，非零退出码用红色；运行中的任务排在最前；统计行改成「进程 3」，单位统一成一种写法。
- 代码位置：`HuePanel.tsx:361`、`382`；`app.css:1343`（失败状态用的是次要文字色）

**D-24 构建页的按钮禁用时没有说明；三个输入框只有默认宽度，提示文字被截断**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：构建页表单。02：hue-build-form.png、hue-images-FAILED.png、hue-build-form-filled.png
- 现象：「构建镜像」在没填镜像标签时是灰色不可点，旁边没有说明原因。「默认解释器」输入框的提示文字很长，只显示到「镜像内绝对路径，如 /usr/lo…」。「默认解释器」「工作目录」「镜像标签」三个输入框只有浏览器默认的宽度（约 140px），同一张表单里「基础镜像」和两个多行输入框却是整行宽（363px），右边空出一大截；镜像标签写长一点（比如带仓库名的标签）就要在框里左右滚动才能看全。
- 为什么是问题：用户不知道按钮为什么点不了；被截断的提示正好丢掉了最关键的示例路径；同一张表单里输入框宽度不一，看起来像没做完。
- 证据：02：hue-images-FAILED.png 中输入框宽约 338px，提示文字被截断；02：hue-build-form-filled.png 中三个窄输入框右边缘在横坐标约 1291，整行宽的输入框到 1510（按截图量）。
- 建议：在按钮旁或标签输入框下写「填写镜像标签后可构建」；提示文字缩短为「镜像内的绝对路径」，完整说明放到输入框下方；三个输入框改成整行宽。
- 代码位置：`HuePanel.tsx:426–427`、`429`、`435`（三个没有指定宽度的 `<input>`）、`441`

**D-25 HUE 面板的按钮和图标按钮偏小**
- 类别 / 先后：字体与排版 / P2
- 位置：HUE 面板全部页签。02：hue-images-panel.png、light-hue-panel.png
- 现象：按钮文字 9–10px，按钮高 24px；卡片上的「运行」「导出」「删除」都是 24px 高的小按钮。
- 为什么是问题：在 2 倍缩放的屏幕上这是最小的可点区域，容易点错相邻的「运行」和「删除」；文字也偏小。
- 证据：「运行」文字 9px、按钮 49×24；「拉取」「导入」55×24；「GC」50×24；「测速并添加」85×24（02：hue-images-images.png 的 `texts`）。
- 建议：按钮高度不低于 28px，图标按钮点击区不小于 28×28，文字 11px。
- 代码位置：`HuePanel.tsx:287–299`、`303–317`；`app.css` 中 `.sfx-op`

**D-26 来源行折成两行，面板稍窄时还会被裁掉每行开头**
- 类别 / 先后：字体与排版 / P2
- 位置：镜像卡片第二行。02：light-hue-panel.png、hue-images-images.png；03：hue-images-run-failed.png、hue-images-confirm-gc.png
- 现象：较长的来源被折成两行，「pull:」单独占一行。在 03 批次的截图里，这一行整体向左偏出卡片内容区约 15px，被卡片的裁切边界切掉每行开头的两个字，读出来是「ll:」和「gistry.example.com/library/python:3.12」。
- 为什么是问题：来源的开头被截掉，读不通；这一行是区分「拉取的、导入的、自己构建的」的唯一信息。这一行的卡片也比其它卡片高出一行。
- 证据：文字框宽 224px、高 28px（两行）；02 批次横坐标 1158，03 批次横坐标 1143，而卡片内容区从 1158 开始（两张截图的 `texts`）；03：hue-images-run-failed.png 放大核对。
- 建议：来源行单行显示，过长时中间省略，悬停显示全文。
- 代码位置：`HuePanel.tsx:311`；`app.css:1344–1349`（`.hue-card-r2`）、`1930`（这一行设了 `overflow: hidden`）

**D-27 错字：「制品仓暂暂未提供 Go」**
- 类别 / 先后：文案 / P3
- 位置：Go 运行时页（默认隐藏，未截到，见第五节）。
- 现象：「暂暂」重复。
- 证据：源码原文。
- 建议：改为「暂未提供」。
- 代码位置：`DevEnvPanel.tsx:976`

**D-28 在软件中心里发起的安装失败后，软件中心里没有任何提示**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：软件中心窗口（从 Python 页「打开软件中心」进入）。01：center-failed-in-center.png、center-failed-behind.png、center-failed-behind-card.png
- 现象：在软件中心点一个库的安装，任务失败后，软件中心里这一行恢复成安装前的样子（「鸿蒙适配」标记和下载按钮），没有失败标记；失败卡片画在窗口后面的开发环境面板底部，被软件中心窗口挡住，只露出右侧一小条（「关闭」「重试」「关闭」）。
- 为什么是问题：用户的注意力在软件中心窗口里，看不到失败，也不知道要点哪里重试。
- 证据：截图已看；窗口右侧边缘露出失败卡片的两个「关闭」和一个「重试」按钮。
- 建议：软件中心里由它发起的任务，状态就地显示在对应行（进行中、失败原因、重试）；或者失败时把软件中心窗口收起、露出失败卡片。
- 代码位置：`DevEnvPanel.tsx:1735–1791`（任务卡片只画在面板层）、`1804–1807`（软件中心窗口盖在面板上）

**D-29 点「运行」启动环境的过程中没有任何提示**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：镜像页镜像卡片的「运行」。01：hue-envs-env-starting.png（对照 02：hue-images-images.png）
- 现象：点「运行」之后，要先做环境校验、生成名字、创建终端三次调用，这期间界面上没有任何变化：「运行」按钮照常可点、没有转圈，也没有「启动中」的文字；概览里仍是「环境 0」。启动完成后面板不会自动切到「运行环境」页签，而是直接弹出一个新的终端标签页。
- 为什么是问题：启动可能要等一会儿，用户不知道有没有点上，容易再点一次，开出重复的环境。
- 证据：两张截图里面板内容相同，「运行」按钮 9px 文字、49×24，状态没有差别；源码里这段流程没有设置任何「进行中」状态。
- 建议：点「运行」后把该卡片的按钮换成「启动中…」并禁用；成功后在面板里给一句「环境 xxx 已启动」，失败时就地显示原因（现在是 80 字以内的红字）。
- 代码位置：`HuePanel.tsx:141–160`（启动流程）、`313`（运行按钮）

**D-30 容器终端的标签页名称和普通本地终端一样**
- 类别 / 先后：各部分之间的一致性 / P2
- 位置：启动环境后新开的终端标签页。01：hue-envs-env-tab.png、hue-envs-env-tabbar.png
- 现象：新标签页的标题是「zsh 2」，和原来的本地终端「zsh 1」是同一种命名；只有在窗格标题「终端 · eager_turing」和终端里的第一行「HUE python:3.12 · eager_turing」才能看出这是一个容器环境。
- 为什么是问题：开几个环境之后，标签栏上一排「zsh 2」「zsh 3」，分不清哪个是哪个环境，也分不清哪个是宿主机的终端。
- 证据：截图已看（标签栏区域单独放大核对）。
- 建议：容器终端的标签标题用环境名（如「eager_turing」），并加一个与普通终端不同的图标或颜色。
- 代码位置：`App.tsx`（新标签页标题的生成处；环境名由 `HuePanel.tsx:154` 传入）

**D-31 启动失败的提示不会消失，也不能关闭**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：镜像页列表上方的红色提示。03：hue-images-run-failed.png、hue-images-run-failed-hint.png、hue-images-confirm-gc.png、hue-images-empty-panel.png
- 现象：点「运行」失败后，列表上方出现红色的「启动失败： 镜像 busybox:1.36 内没有 /bin/sh——容器需要镜像自带默认解释器」。这条提示没有关闭按钮；之后打开清理确认框、镜像列表变成空的，它都还在——列表已经显示「无镜像」，提示仍在说 busybox:1.36 的问题。只有再点一次任意镜像的「运行」它才会被清掉。原因超过 80 个字时被直接截断，完整文字只在鼠标悬停的提示里。
- 为什么是问题：过时的错误提示和当前内容对不上，用户会以为新的状态也出了错；触摸屏上没有悬停，看不到被截掉的部分。
- 证据：提示文字 10px、红色、对比度 5.87:1，宽 363px，折成两行后第二行只剩「器」一个字（03：hue-images-run-failed.png 的 `texts`；03：hue-images-run-failed-hint.png 是放大图）；03：hue-images-empty-panel.png 中概览行是「镜像 0」。
- 建议：提示右侧加关闭按钮；刷新列表、删除对应镜像或切换页签时清除；原因完整显示，不按字数截断。
- 代码位置：`HuePanel.tsx:140`（提示的状态）、`143`（只在再次点「运行」时清空）、`301`（显示处，`runErr.slice(0, 80)`）

**D-32 确认对话框里红色按钮上的白字对比度不够**
- 类别 / 先后：颜色与风格 / P2
- 位置：删除镜像确认对话框右下角的「删除」按钮。03：hue-images-confirm-delete.png、hue-images-confirm-delete-dialog.png
- 现象：「删除」是浅红色底、白色粗体字；同一对话框里的「取消」是深色底、浅色字。
- 为什么是问题：这是对话框里最需要看清的按钮，白字压在浅红底上的对比度不到 4.5:1；「取消」反而是 10.98:1，次要按钮比主要按钮清楚。
- 证据：「删除」11px、白色 rgb(255,255,255) 压在 rgb(248,113,113) 上，对比度 2.77:1；「取消」11px、对比度 10.98:1（03：hue-images-confirm-delete.png 的 `texts`）。在四个批次的全部截图里，这种白字红底的文字只出现在这一处。按钮样式是几个面板共用的，其它区域的删除确认框很可能相同。
- 建议：浅红底上改用深色字（按同样的公式推算，深灰字在这个红底上约 5.9:1），或者把底色换成更深的红；以量到的对比度不低于 4.5:1 为准。
- 代码位置：`Ask.tsx:35–36`（按钮的内联底色）、`app.css:105`（`.dlg-btn.primary.danger` 的白字）、`309`（`--status-danger` 的取值）

**D-33 有任务在执行时，到别的页面点「安装推荐版本」没有任何反应**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：Node.js 页「尚未安装 Node.js」卡片上的「安装推荐版本」按钮（Python 页未安装时的同款卡片相同）。04：runtime-node-install-running.png；对照 04：runtime-uninstall-running.png；05：extra-rt-node-install-running.png（本页正在安装时）
- 现象：Python 页的卸载任务还在进行时，切到 Node.js 页点「安装推荐版本」：按钮不会变灰，点完以后页面上没有任何变化——没有进度条、没有「启动中…」、没有提示。执行中的任务卡片只画在发起任务的那一页（Python 页），Node.js 页上看不到「正在执行任务」的任何迹象。
- 为什么是问题：用户点了按钮却像没点一样，不知道是被忽略了还是正在后台进行；容易反复点击，或者以为功能坏了。
- 证据：04：runtime-node-install-running.png 是点按钮 0.9 秒后的整屏图，面板内容区只有版本列表和引导卡片，页面上没有任何任务或提示文字；「安装推荐版本」按钮仍是可点的样式（10px、对比度 6.91:1、96×24），与未点击时（04：runtime-node-gate.png）完全相同。源码里任务开始函数遇到「已有任务在执行」时直接返回，任务卡片只在发起页渲染。本页有任务在执行时也一样：05：extra-rt-node-install-running.png 里 20.11.1 的安装正在进行（进度条和「下载中… 38%」在这一行下面），下方卡片上的「安装推荐版本」（10px、对比度 6.91:1、96×24）和 18.20.2 行的下载按钮看起来仍然可以点，点了没有反应。
- 建议：有任务在执行时，把其它页的安装、卸载按钮置灰，并在按钮旁写「正在执行：卸载 Python 3.12.15」；或者点击时提示「当前有任务在执行，请等它结束或先取消」。执行中的任务卡片应当在所有页面都能看到（例如固定在面板底部）。
- 代码位置：`DevEnvPanel.tsx:439`（已有任务在执行时直接返回）、`440`（任务记录了发起页）、`1735`（任务卡片只在发起页显示）

**D-34 操作结果（成功与失败）的提示又小又淡，还会把整页内容顶下去**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：开发环境面板内容区最上方的一条反馈（保存 npm 源、pip 源，任务完成之后）。01：pages-npm-saved.png、pages-pip-saved.png、pages-conan-installed.png、pages-brew-task-done.png；环境变量页保存失败：01：env-env-save-fail.png、env-env-save-fail-flash.png
- 现象：点「保存 .npmrc」后，页面标题上方出现一行「✓ .npmrc 已保存（自动备份）」：9.5px 的灰色小字，和旁边的灰色说明文字一样淡，没有成功后的绿色。它出现时把下面的标题和整个列表往下顶 30px，4 秒后消失时再弹回去。任务完成后留下的也是同一条样式，只写「✓ 清缓存」，没有「完成」两个字。切到别的页面时，这条提示还留在新页面的顶部。环境变量保存失败时也是同一条灰色小字：「✗ 保存失败：EACCES: permission denied」，失败和成功的样式只差一个符号，原因还是英文原文。
- 为什么是问题：保存有没有成功是用户最关心的结果，却用了整页最淡的样式；内容上下跳动，像是列表发生了变化。保存失败的提示更需要用户看清并处理。
- 证据：提示 9.5px、对比度 3.51:1，宽 367px、高 18px（01：pages-npm-saved.png 的 `texts`）；保存失败的提示 9.5px、对比度 3.51:1、宽 367px（01：env-env-save-fail.png 的 `texts`）；有提示时页面标题的纵坐标是 136，没有提示时是 106（04：runtime-node-install-running.png 的 `texts`）；01：pages-conan-installed.png 的顶部仍是 Python 页的「✓ pip.conf 已保存（自动备份）」。
- 建议：成功提示用成功色（绿色对号加 10.5–11px 的正常字号），放在面板底部或按钮旁边，不占内容区的位置；失败提示用红色并把常见原因（权限不足、磁盘已满）翻译成中文；任务完成的提示写「清缓存完成」；切换页面时清除。
- 代码位置：`DevEnvPanel.tsx:430–435`（4 秒后清除）、`619–622`（保存成功与失败的提示文字）、`958`（渲染在内容区最上方）、`app.css:2292–2298`

**D-35 Harmonybrew 页缺少 zsh 时只说「暂无法安装」，没有下一步，「一键安装」也没有禁用**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：Harmonybrew 页未安装时的说明区。01：pages-brew-missing-nozsh.png；对照 01：pages-brew-missing-nogit.png
- 现象：设备上没有 zsh 时，标题下是红字「系统缺少 zsh 组件，暂无法安装」，但页面上没有任何安装 zsh 的入口（缺少 git 时同一位置有「安装 git 2.43.0」按钮）。下方「一键安装（流式）」按钮仍是可点的样式，没有变灰；这个按钮执行的命令要用 zsh 来运行。
- 为什么是问题：用户被告知缺少一个组件，却不知道怎么补上；「暂无法安装」和可点的「一键安装」互相矛盾。
- 证据：红字 9.5px、对比度 5.87:1（01：pages-brew-missing-nozsh.png 的 `texts`）；同一张图里有「需要先安装 git：」「安装 git 2.43.0」，「一键安装（流式）」按钮 116×24，与可安装时（01：pages-brew-missing.png）的外观相同。源码里这个按钮的禁用条件只有「任务执行中、缺少 git、安装脚本地址未就绪」，不包括缺少 zsh。
- 建议：缺少 zsh 时和缺少 git 一样给出「安装 zsh」按钮；补齐之前把「一键安装」置灰并写明原因；红字改成「需要先安装 zsh」。
- 代码位置：`DevEnvPanel.tsx:1472`（只显示文字）、`1473–1488`（只为缺少 git 提供了安装按钮）、`1492`（按钮的禁用条件）

**D-36 选源用的单选按钮和复选框是浏览器默认样式，比选项文字还显眼**
- 类别 / 先后：颜色与风格 / P3
- 位置：Node.js 页「npm 镜像源」、Python 页「pip 源」的选项行。01：pages-npm-saved.png、pages-pip-saved-content.png；软件中心「查询适配」结果行的版本下拉框。01：center-python-lookup.png、center-python-lookup-row.png
- 现象：选项前面是浏览器默认的蓝色控件（npm 页是单选按钮，pip 页是复选框），约 13×13，选中时是实心蓝底白色对号；周围是深灰配色的面板，选项文字只有 9.5px。
- 为什么是问题：这一页唯一的亮蓝色块是系统默认控件，和面板自己的配色、按钮风格不一致，控件比它标注的文字还抢眼。软件中心「查询适配」结果行的版本选择「最新（1.26.4）」也是浏览器原生的下拉框，字号只有 8.5px。真机上系统控件的样子可能不同，需要到真机上确认。
- 证据：控件约 13×13（01：pages-pip-saved-content.png 放大图）；选项文字 9.5px（01：pages-npm-saved.png 的 `texts`）。
- 建议：给单选按钮和复选框设置主题的强调色，或换成面板自己的样式，大小与 9.5px 的文字协调。
- 代码位置：`DevEnvPanel.tsx:1122`（pip，复选框）、`1166`（npm，单选按钮）；`app.css:54–57`（这两种控件按原生样式处理）；`DevEnvEco.tsx:284–288`（版本下拉框，浏览器原生控件，字号 8.5px）

**D-37 Conan 页的已安装状态不显示版本号**
- 类别 / 先后：各部分之间的一致性 / P3
- 位置：Conan 页标题右侧的状态标记。01：pages-conan-installed.png；对照 01：pages-brew-uptodate.png、pages-npm-saved.png
- 现象：Conan 已安装时，标题右侧只有一个绿色的「已安装」；Harmonybrew 页同一位置显示版本号「3.2.1」，Node.js 页显示「当前 20.11.1」。
- 为什么是问题：三个生态页的状态标记写法不同，Conan 页看不出装的是哪个版本。
- 证据：「已安装」9px、对比度 9.04:1、43×14；「3.2.1」9px、36×14；「当前 20.11.1」66×14（三张截图的 `texts`）。
- 建议：检测结果里有版本号时显示「已安装 2.x.x」，没有时再退到「已安装」。
- 代码位置：`DevEnvPanel.tsx:1200`（Conan）、`1467`（Harmonybrew）

**D-38 环境变量文件读不出来时，页面按「空文件」处理，「添加」和「保存」照常可用**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：环境变量页。01：env-env-unreadable.png；对照 01：env-env.png
- 现象：启动文件读取失败时，界面没有针对这次读取的任何提示：列表位置显示的是空文件才有的「此文件暂无 export 变量」，文件页签、「从其他文件迁移…」、「添加」「保存」都和正常状态一样可以操作。截图里上方那行红字「无法直读 /home/developer（沙箱限制）」来自环境检测（目录不可读），不是来自这次读取；如果检测通过、只是某个文件读失败，连这行红字也没有。
- 为什么是问题：「读不出来」和「文件是空的」是两回事。用户看到「暂无 export 变量」会以为文件真的是空的；这时添加一个变量再点「保存」，程序会把只含这一个变量的内容整份写回文件，原有内容有被覆盖的风险（写之前会留 3 份备份）。出错后没有「重试」，也看不到读取失败的原因。
- 证据：「此文件暂无 export 变量」9.5px、对比度 3.36:1（y=228）；「添加」「保存」按钮的样式与 01：env-env.png 相同（文字对比度 6.33:1、6.91:1）。源码里读取失败时直接把数据设成空，保存时把数据整份写回文件。
- 建议：读取失败时显示单独的出错状态：写明「没能读取 .zshrc」和原因，给「重试」按钮；出错期间不显示「暂无 export 变量」，并禁用「添加」「保存」「从其他文件迁移…」；确认文件确实为空时才显示空提示。
- 代码位置：`DevEnvPanel.tsx:594–599`（读取失败时设为空）、`604–624`（保存时整份写回）、`1589`（红字来自环境检测）、`1640–1642`（空提示）
- 需到真机确认：读失败后保存，原文件内容是否真的被覆盖。截图环境只能模拟读取失败，不能验证写入结果。

**D-39 环境变量列表里，自动管理的行和普通行高度不同，变量名和值也不在同一条竖线上**
- 类别 / 先后：对齐 / P2
- 位置：环境变量页的变量列表。01：env-env.png、env-env-content.png
- 现象：列表前 3 行（PATH、JAVA_HOME、LD_LIBRARY_PATH）是自动管理的变量，行高较矮，名字前有一个锁图标；后面的行（EDITOR、LANG 等）带删除按钮，行高较高。两类行的变量名左边缘相差 14px，值的左边缘也相差 14px，行与行之间的距离一下 20px 一下 33px。
- 为什么是问题：同一个列表里行高不一致，分隔线疏密不均；变量名和值两列没有对齐，逐行扫读时要左右找。
- 证据：自动管理的行变量名在 x=1153、值在 x=1244，行距 20px（y=210、230、250）；普通行变量名在 x=1139、值在 x=1230，行距 33px（y=276、309、342、375、408）（01：env-env.png 的 `texts`）。原因是自动管理的行在变量名前多放了一个锁图标，把名字向右推了 14px；普通行有 26px 高的删除按钮，把行撑高。
- 建议：每行在变量名前固定留出图标的位置，没有图标时留空，让变量名都从 x=1139 开始；给行设置统一的最小高度（例如 26px），删除按钮不改变行高。
- 代码位置：`DevEnvPanel.tsx:1620–1636`（行的结构）、`app.css:2216–2232`（`.dbx-env-row` 没有固定高度，`.dbx-env-name` 前面没有预留图标位置）

**D-40 迁移预览不标出哪些变量会改掉已有的值；第一步对话框没有「取消」**
- 类别 / 先后：操作流程与反馈 / P3
- 位置：环境变量页「从其他文件迁移…」的两步对话框。01：env-migrate-step1-dialog.png、env-migrate-step2-dialog.png、env-migrate-done.png
- 现象：第二步列出要迁移的 3 个变量（EDITOR、GOPATH、LEGACY_VAR），每行只有名字和值；底下用一行小字说明「目标已有同名变量时覆盖其值，其余追加到文件末尾」。哪些变量在目标文件里已经存在、会被改写成什么值，列表里没有标记，要点完「迁移」才在提示里看到「覆盖 2 · 新增 1」。第一步的对话框只有两个源文件按钮，没有「取消」，只能点对话框外面的地方关闭。
- 为什么是问题：迁移会改掉用户现有的取值（例子里 EDITOR 会从 vim 变成 nano），预览的作用就是让用户看清后果，逐项标出来才看得到。缺少「取消」时，想退出的用户只能去点遮罩。
- 证据：变量名 10px、对比度 15.55:1，值 9px、对比度 3.36:1，说明行 9px、对比度 3.36:1（01：env-migrate-step2.png 的 `texts`）；迁移完成的提示「✓ 已从 .bashrc 迁移 3 个变量（覆盖 2 · 新增 1）」9.5px、对比度 3.51:1（01：env-env-empty.png 的 `texts`）；第一步对话框 300×88（裁剪图 env-migrate-step1-dialog.png）。
- 建议：目标里已存在的变量行加「将覆盖」标记，并排显示现值与新值（例如「vim → nano」）；说明文字加大到 9.5–10px；第一步对话框加「取消」按钮。
- 代码位置：`DevEnvPanel.tsx:1646–1657`（第一步）、`1668–1675`（第二步的列表与说明）

**D-41 编辑单个变量的对话框默认高度固定，下半部分是空白**
- 类别 / 先后：留白与间距 / P3
- 位置：环境变量页点一个变量后弹出的「编辑环境变量」对话框。01：env-edit-single-dialog.png；对照 01：env-edit-multi-dialog.png
- 现象：对话框默认是 520×460（右下角可以拖动调整大小）。编辑单值变量时，变量值输入框到对话框内约 y=183 就结束了，「取消 / 确定」贴在对话框最底部，中间约 230px 是空白。编辑多值变量（PATH，4 项）时中间也空出约 125px。
- 为什么是问题：对话框比内容高出很多，操作按钮离输入框很远，鼠标要从输入框一直移到对话框底部。
- 证据：对话框 520×460（裁剪图 env-edit-single-dialog.png、env-edit-multi-dialog.png 的尺寸）；单值对话框里输入框底边约 y=183、按钮顶边约 y=413，多值对话框里最后一行底边约 y=252、按钮行顶边约 y=376（看裁剪图量得）。
- 建议：默认高度随内容变化，设上限后内部滚动；按钮紧跟内容，间距 16–24px；仍然保留拖动调整大小。
- 代码位置：`DevEnvPanel.tsx:72`（对话框的高度取固定值）、`73–80`（右下角的调整大小手柄）
**D-42 平台接口不可用时，软件中心里没有出错说明：Python 显示「共 0 个库」，热门排行一片空白，Node.js 一直「载入中…」**
- 类别 / 先后：操作流程与反馈 / P1
- 位置：软件中心窗口的 Python、Node.js 两个页签。01：center-offline-python-noapi.png、center-offline-python-noapi-hot.png、center-offline-node-noapi.png；对照 01：center-offline-node-noplatform.png（打开软件中心之前的 Node.js 页）。Harmonybrew 的「Homebrew 官方」页签：05：extra-center-brew-official-failed.png；Conan 页签（有出错说明，作对照）：05：extra-center-conan-http404.png、extra-center-conan-rejected.png
- 现象：发现文档里没有平台接口地址时，打开软件中心后：Python「安装库」页签里三个分类只剩名称、没有数字，下面写「共 0 个库 · 来自 OHPCD 社区源」「没有找到相关库」，再上面的说明仍然是「已适配：制品仓有鸿蒙 wheel，直接安装 · 每日同步」。「热门排行」页签只剩一行「下载量排行（每日更新）」，下面什么都没有。Node.js「安装包」页签一直显示「载入中…」。出错说明「服务不可用（发现链未取到平台端点）」其实写了出来，但写在窗口后面的开发环境面板顶部，被软件中心窗口挡住，只在窗口右侧露出后面一小段。Harmonybrew 的「Homebrew 官方」页签取不到官方全库时也一样：页签上写「Homebrew 官方 0」「已安装 0」，列表的位置什么都没有，也没有重试的入口（这一页唯一的「刷新」按钮只刷新 Tap 源列表）。Conan 页签取不到列表时有一行红色说明「暂时无法获取列表：…」，是四个页签里唯一有出错说明的；但接口调用出错时，原因一律被写成「网络不可达」；接口返回错误状态时只显示「HTTP 404」这样的原始文字。
- 为什么是问题：「没有找到相关库」「载入中…」和「0」说的都不是真实情况，用户会以为平台上没有库，或者一直等下去；看不到原因就无从处理（例如检查发现文档或网络）。
- 证据：「共 0 个库 · 来自 OHPCD 社区源」9px、对比度 3.36:1；「没有找到相关库」9.5px、对比度 3.36:1（01：center-offline-python-noapi.png 的 `texts`）。「热门排行」页签里除页签名以外只有「下载量排行（每日更新）」一段文字（01：center-offline-python-noapi-hot.png 的 `texts`）。「载入中…」9.5px、对比度 3.36:1（01：center-offline-node-noapi.png）。「服务不可用（发现链未取到平台端点）」的位置是 (1139,106)、宽 367px，软件中心窗口的右边缘在 x=1308（同一张图的 `texts`）。源码里 Python 的列表和热门排行在接口地址缺失或请求失败时把数据设成空列表，没有任何提示；Node.js 的列表在同样情况下只调用面板的提示，列表数据一直是「未加载」。05：extra-center-brew-official-failed.png 的 `texts`：页签「Homebrew 官方 0」「已安装 0」，内容区里没有出错说明。05：extra-center-conan-http404.png：「暂时无法获取列表：HTTP 404」9.5px、对比度 5.87:1，位置 (408,221)、宽 874px；05：extra-center-conan-rejected.png：这一次失败的原因是接口调用被拒绝，显示的却是「网络不可达」。
- 建议：四个页签统一显示出错状态：在列表的位置写「没能获取软件列表」和原因（发现文档里没有平台接口地址、请求失败或超时），并给「重试」按钮；分类的数字取不到时显示「—」。软件中心里的操作结果要显示在软件中心窗口里，不写在它后面的面板上。
- 代码位置：`DevEnvEco.tsx:161–176`（Python 列表）、`178–193`（搜索）、`195–205`（热门排行）、`420–435`（Node.js 列表，失败时调用面板的提示）、`511`（「载入中…」的显示条件）、`597–611`（Conan 列表：调用出错时一律写成「网络不可达」）、`645`（Conan 的出错说明）、`726–734`（官方全库：出错时设成空列表）、`727`（列表已有值就不再重新取）、`841`（「刷新」只刷新 Tap 源列表）、`DevEnvPanel.tsx:958`（提示画在面板内容区的顶部）

**D-43 切换分类或搜索时没有加载提示，列表里还是上一次的内容**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：软件中心 Python 页签「安装库」。01：center-python-loading.png
- 现象：点了「无需适配」分类、新的列表还没有返回时，分类标签和下面一行说明已经换成「无需适配」的，列表却还是上一次搜索的结果（其中的 numpy 属于「鸿蒙适配」），页数也还是「共 2 个库」。这一屏没有任何「正在加载」的表示，只有「上一页」「下一页」「搜索」几个按钮变灰。
- 为什么是问题：用户会以为「无需适配」分类里只有这两个库。如果这次请求失败，旧列表会一直留着（源码里失败时保留原来的数据），说明和内容一直对不上。
- 证据：选中的分类「无需适配 4.2w」9.5px、对比度 15.55:1；说明「纯 Python 库，无需适配直接安装 · 每日同步」；列表第一行是「已装 numpy · 数值计算」；翻页处「共 2 个库」（01：center-python-loading.png 的 `texts`）。「载入中…」只在从来没有加载过数据时才显示。
- 建议：请求进行中在列表的位置显示加载提示（或把列表变淡并写一行「正在加载…」），不继续显示旧内容；请求失败时清空列表并写明原因（见 D-42）。
- 代码位置：`DevEnvEco.tsx:313`（加载提示的显示条件）、`168`、`174`（请求失败时保留原来的列表）

**D-44 「查询适配」的结果行会留下没有名字的「未收录」，名字还跟着搜索框变**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：软件中心 Python 页签「安装库」，分类说明下面的一行。01：center-python-search.png、center-python-loading.png、center-python-lookup-missing.png
- 现象：点「查询适配」后，结果单独显示为一行。之后修改搜索框里的文字，这一行的名字会跟着变：01：center-python-search.png 里查询的是另一个包名，搜索框改成「num」后，这一行却写着「未收录 num」，而它下面的列表里正好有以 num 开头的库。清空搜索框后（例如点分类标签），这一行只剩一个「未收录」和一个下载按钮，没有名字（01：center-python-loading.png）。查不到的包，这一行是「未收录 not-a-package」加一个下载按钮，上面一行说明却写着「已适配：制品仓有鸿蒙 wheel，直接安装」。点这个下载按钮会直接用 pip 安装，界面上没有说明会发生什么。
- 为什么是问题：结果行说的是哪个包，看不出来，还和下面的内容矛盾。「未收录」却给了安装按钮，用户不知道点了以后能不能装上。
- 证据：「未收录」标记 9px、对比度 9.14:1、41×14，后面没有名字（01：center-python-loading.png 的 `texts`，位置 (302,418)）；「未收录」「num」两段相邻（01：center-python-search.png 的 `texts`）；上面的说明行 9.5px、对比度 3.36:1。源码里结果行的名字取的是搜索框的当前文字；搜索框变化、切换分类时结果都不清除。
- 建议：查询时把包名和结果一起保存，结果行始终显示当时查询的包名；搜索框变化或切换分类时清掉结果行。结果是「未收录」时不显示安装按钮，或把按钮改成「仍然尝试安装」并说明可能失败；说明行改成针对这个结果的说明。
- 代码位置：`DevEnvEco.tsx:238`（名字取自搜索框）、`276–301`（结果行）、`268`（点分类时清空搜索框但不清结果）、`290–298`（未收录时仍显示安装按钮）

**D-45 软件中心列表里，名称和版本号没有排成列**
- 类别 / 先后：对齐 / P2
- 位置：软件中心各页签的列表。01：center-python-install.png、center-installing.png、center-node-install.png
- 现象：每行开头是状态标记，标记的宽度不一样（「已装」「鸿蒙适配」「纯 Python」「适配中」「安装中」），后面的名称就跟着左右错开；Node.js 列表里有的行有两个标记，有的行只有一个灰色小图标，错开得更多。右侧的版本号也对不齐：行尾有下载按钮的，版本号的右边缘靠左一些；没有按钮的（已安装的行）靠右一些。
- 为什么是问题：同一列的文字上下对不齐，逐行看版本号时要左右找。
- 证据：Python 列表里名称的左边缘分别在 x=458（已装）、467（适配中）、476（鸿蒙适配）、481（纯 Python），相差 23px；Node.js 列表里在 x=436（只有图标）、458（一个标记）、498（两个标记），相差 62px。版本号的右边缘：有下载按钮的行在 x=1238，没有按钮的行在 x=1272，相差 34px（01：center-python-install.png、center-node-install.png 的 `texts`）。
- 建议：状态标记一栏固定宽度（按最宽的「鸿蒙适配」留位），名称从同一个位置开始；下载按钮的位置始终保留，没有按钮时留空，让版本号的右边缘对齐。
- 代码位置：`DevEnvEco.tsx:324–338`（Python 列表的行）、`515–527`（Node.js 列表的行）、`app.css:117–126`（`.dbx-lib-row`、`.dbx-lib-name`）、`140–145`（`.dbx-eco-badge`）

**D-46 没有描述的列表每行中间空出 700 多像素；「已安装」页签每一行都重复「已装」**
- 类别 / 先后：布局与信息层级 / P3
- 位置：软件中心的「已安装」页签、Conan 页签、Harmonybrew「Homebrew 官方」页签。01：center-python-dialog.png、center-conan.png、center-brew-official.png
- 现象：这些列表每行只有名称、版本号和一个图标按钮。名称在左边（x≈436–458），版本号和按钮在最右边（x≈1200–1290），中间约 740px 是空白；名称很短时（例如 six、fmt、bc），名称和它的按钮之间隔着大半个窗口。另外「已安装」页签的每一行都带一个「已装」标记，而这个页签里本来全是已安装的。
- 为什么是问题：视线要在很宽的范围里来回，才能把名称、版本、操作对上；重复的标记占了位置，却不提供新的信息。
- 证据：名称左边缘 x=458，版本号左边缘 x=1202–1236，内容区宽 874px（01：center-python-dialog.png 的 `texts`）；Conan 列表名称 x=436、版本号 x=1202（01：center-conan.png）；「已装」标记 9px、32×14，三行都有。
- 建议：没有描述的列表给名称设最大宽度（例如 420px），版本号紧跟在后面，操作按钮紧跟版本号或靠右；「已安装」页签去掉「已装」标记（有新版本时再显示「可升级」）。
- 代码位置：`app.css:122–126`（`.dbx-lib-name` 占满剩余宽度）、`186`（宽度上限只作用于名称里的说明文字）、`DevEnvEco.tsx:359–369`（已安装列表的行）

**D-47 四个页签的刷新、翻页和安装按钮的做法不一样**
- 类别 / 先后：各部分之间的一致性 / P3
- 位置：软件中心 Python、Node.js、Conan、Harmonybrew 四个页签。01：center-python.png、center-python-lookup.png、center-node.png、center-node-install.png、center-conan.png、center-brew.png
- 现象：「刷新」按钮：Python「已安装」里挨着「升级 pip」「清理缓存」排在左边，Python「安装库」里没有这个按钮（要再点一次分类标签才重新加载）；Node.js「已安装」里单独排在最左边，「安装包」里和翻页按钮一起排在右边；Conan 和 Harmonybrew 里在搜索框（或添加框）的右边。翻页：Python 写「上一页 / 第 1 页 · 共 6700 / 下一页」，前面另有「共 N 个库」；Node.js 写「上一页 / 第 1 页 / 下一页」，不显示总页数或总数；Harmonybrew 写「第 1 / 2 页」；Conan 没有翻页。安装按钮：Python 里已安装的行不再显示下载按钮，Node.js 里已安装的行仍然显示。
- 为什么是问题：同一个窗口里的四个页签各用一套做法，换一个页签就要重新找按钮。
- 证据：Node.js「已安装」的「刷新」在 (417,250)、56×24，「安装包」的在 (1226,247)（01：center-node.png、center-node-install.png 的 `texts`）；Python「已安装」的三个按钮在左边相邻排列（01：center-python-dialog.png）；三处翻页文字都是 9px、对比度 3.36:1。源码里用来把按钮推到右边的占位元素 `.hue-grow` 实际只有 4px 宽，不起作用。
- 建议：统一成一种做法：工具行放在列表上方，左边是本页签特有的操作，右边是「刷新」；翻页统一写「第 1 / 2 页」；已安装的行统一不显示下载按钮。
- 代码位置：`DevEnvEco.tsx:345–356`（Python 已安装的工具行）、`302–312`（Python 翻页）、`464–467`（Node.js 已安装）、`493–507`（Node.js 翻页与刷新）、`639–644`（Conan）、`app.css:1360`（`.hue-grow`）

**D-48 浅色配色下说明文字更淡：灰色小字在白底上的对比度只有 2.56:1**
- 类别 / 先后：颜色与风格 / P1
- 位置：浅色配色方案下的各个页面。02：light-tools.png、light-tools-content.png（基础工具）、light-python.png（Python）、light-env.png（环境变量）、light-center.png（软件中心）、light-hue.png（HUE 镜像页）、light-hue-jobs.png（HUE 后台任务页）
- 现象：布局、字号和深色配色下一样，没有错位或截断；但所有灰色的说明文字都变淡了，比深色配色下更难看清。基础工具页的版本号、大小、许可证、命令标签和「系统已带 git」；环境变量页的变量值；HUE 后台任务页的镜像名、时长和状态「exited (2)」；软件中心的分类、提示和翻页文字，都是浅灰色的小字。
- 为什么是问题：环境变量的值、工具的版本和大小、许可证都是要读的内容，不是装饰。对比度低于 4.5:1，再加上 8–9.5px 的字号，在浅色配色下比深色配色下更看不清。原因在配色定义：浅色配色把「最淡的一级文字」设得比「次淡的一级」还浅，方向和深色配色相反（见代码位置）。
- 证据（`texts`）：同一类文字在两种配色下的对比度（深色 → 浅色）：工具的版本与大小 8.5px，3.36:1 → 2.56:1；命令标签 8px，3.51:1 → 2.33:1（底色 rgb(244,244,245)）；导航分组名「语言环境 / 包与工具 / 环境」8.5px，3.12:1 → 2.02:1（底色 rgb(228,228,231)）；环境变量的值 9.5px，3.36:1 → 2.56:1；HUE 后台任务的状态「exited (2)」8.5px，3.36:1 → 2.56:1，「(0)」8.5px，9.32:1 → 3.3:1。浅色配色下的其他同类文字（02：light-tools.png、light-python.png、light-env.png、light-hue.png、light-center.png 的 `texts`）：许可证 8px、「系统已带 git / make / tree」8.5px、分区标题「已安装 · 2」「可安装 · 8」9px、「共 10 个工具」9px、Python 页「当前 index-url」一行 9.5px、环境变量页脚说明 8.5px、软件中心的「已适配：制品仓有鸿蒙 wheel，直接安装」9.5px 与「共 6700 个库 · 来自 OHPCD 社区源」9px 与库名后的分类 10.5px 与标题旁的「安装 · 卸载 · 适配查询」10px，对比度都是 2.56:1。标题、名称和按钮在浅色配色下正常：页面标题 13px、对比度 17.72:1，工具名 10px、对比度 17.72:1，按钮文字 10px（主按钮 5.17:1，普通按钮 4.83:1）。
- 建议：浅色配色把最淡的一级文字改深，在白底上不低于 4.5:1（可以直接用现在「次淡」一级的值，4.83:1），次淡的一级再深一些；绿色状态文字改用配色里专门给文字用的绿色（`--status-success-text`）。字号按 D-09 的建议一起调整，改完两种配色都会清楚。
- 代码位置：`app.css:490–491`（浅色配色的 `--text-tertiary: #71717A`、`--text-muted: #A1A1AA`；深色配色在 `app.css:298–299`，两个值的大小关系相反）；使用这些变量的规则见 `app.css:2388`（`.dbx-trow-meta`）、`2145`（`.dbx-badge.muted`）、`2104`（`.dbx-nav-group`）、`2228`（`.dbx-env-val`）、`1343`（`.hue-size.bad`）；`app.css:1342`（`.hue-size.ok` 用的是给图形用的绿色 `--status-success`，定义在 `app.css:495`；给文字用的绿色在 `app.css:496`）

**D-49 有未保存修改时做「迁移」，没保存的修改不提示就丢了**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：环境变量页。05：extra-env-migrate-dirty-before.png、extra-env-migrate-dirty-step1.png、extra-env-migrate-dirty-step1-dialog.png、extra-env-migrate-dirty-step2.png、extra-env-migrate-dirty-done.png、extra-env-migrate-dirty-done-content.png
- 现象：把 EDITOR 改成 nano、还没有保存（行前有橙色圆点，底栏是「保存（1 处）」）时点「从其他文件迁移…」：对话框照常打开，里面没有一句提到还有没保存的修改。点「迁移 3 个变量」之后，顶部出现「✓ 已从 .bashrc 迁移 3 个变量（覆盖 2 · 新增 1）」，列表按文件里的内容重新载入：EDITOR 前面的圆点没有了，底栏变回「保存」，刚才改成 nano 的修改不见了。
- 为什么是问题：切换页面时有「保存并离开 / 放弃 / 留下」的保护，迁移却没有；迁移会把文件重新写一遍，用户没保存的修改既没有写进文件，也从界面上消失了，事后找不回来。
- 证据：迁移前 EDITOR 行前有「已修改」圆点，底栏「保存（1 处）」(1412,512)、94×24（05：extra-env-migrate-dirty-before.png 的 `texts`）；迁移对话框只有「选择要迁移到 .zshrc 的源文件：」和两个文件按钮（05：extra-env-migrate-dirty-step1-dialog.png）；迁移后 EDITOR 行从 x=1149 回到 x=1139（圆点不再占位），底栏是「保存」、没有数字（05：extra-env-migrate-dirty-done.png、extra-env-migrate-dirty-done-content.png 的 `texts`）。源码里迁移先重新读取文件、合并后写回，再清空列表并重新载入，没有检查有没有未保存的修改。
- 建议：有未保存修改时，点「从其他文件迁移…」先出现与切换页面时相同的提示（保存并继续 / 放弃修改 / 留下）；或者在迁移对话框里写明「当前有 1 处未保存的修改，迁移后会被丢弃」。
- 代码位置：`DevEnvPanel.tsx:629–667`（迁移：读取、合并、写回、重新载入）、`1585–1586`（打开迁移对话框，不检查未保存的修改）、`930–932`（切换页面时已有的保护）

**D-50 有未保存修改时切换启动文件：提示条上的按钮不会切到选的文件，「保存并离开」也不等保存结果**
- 类别 / 先后：操作流程与反馈 / P2
- 位置：环境变量页顶部的启动文件切换（.zshrc / .bashrc / .profile）和未保存提示条。01：env-seg-guard.png、env-after-discard.png；05：extra-env-seg-guard-save.png、extra-env-seg-guard-save-content.png、extra-env-nav-guard-save-fail-left.png、extra-env-nav-guard-save-fail-back.png
- 现象：有未保存修改时点「.bashrc」，出现提示条「环境变量有 N 处未保存修改」，按钮是「保存并离开 / 放弃 / 留下」。点「放弃」或「保存并离开」后提示条消失，但页面还停在 .zshrc，没有切到 .bashrc，要再点一次才行。另外，「保存并离开」不等保存完成就切换页面：保存失败时人已经到了别的页面，只在顶部看到一行「✗ 保存失败：EACCES: permission denied」。
- 为什么是问题：提示条打断了用户要做的操作，选完之后却没有把这件事做完，多出一步；按钮写的是「离开」，而这时的操作只是换一个文件，并没有离开页面。保存失败时用户以为自己已经保存并离开了，实际修改还留在环境变量页里没有保存。
- 证据：点 .bashrc 之后提示条出现，选中的仍是 .zshrc（01：env-seg-guard.png 的 `texts`：.zshrc 在 (1141,177)、对比度 15.55:1）；点「放弃」之后选中的仍是 .zshrc（01：env-after-discard.png：.zshrc 在 (1141,141)、对比度 15.55:1）。点「保存并离开」之后顶部是「✓ 已保存 .zshrc（自动备份 ×3）」，选中的仍是 .zshrc（05：extra-env-seg-guard-save.png）。保存失败时点「保存并离开」：页面已经切到 Python 页，顶部只有一行「✗ 保存失败：EACCES: permission denied」9.5px、对比度 3.51:1（05：extra-env-nav-guard-save-fail-left.png）；回到环境变量页，删掉的 LANG 仍在、底栏仍是「保存（1 处）」（05：extra-env-nav-guard-save-fail-back.png）。源码里切换文件时只记下「有未保存修改」，没有记下要切到哪个文件；两个按钮只是回到当前页。
- 建议：提示条记住用户要去的地方（另一个启动文件或另一个页面），选「保存并离开」「放弃」之后完成这次切换；「保存并离开」等保存成功后再离开，失败时留在原页并说明原因；切换文件时按钮写成「保存并切换 / 放弃修改 / 留下」。
- 代码位置：`DevEnvPanel.tsx:1582`（切换启动文件：有未保存修改时只显示提示条）、`930–931`（「保存并离开」「放弃」：只回到当前页，保存不等待结果）、`604–624`（保存是异步的）

**D-51 「已修改」圆点和底栏的「N 处」与实际改动对不上**
- 类别 / 先后：操作流程与反馈 / P3
- 位置：环境变量页的变量列表和底栏。05：extra-env-seg-guard-save-content.png、extra-env-migrate-dirty-before.png
- 现象：保存成功之后，改过的变量前面仍留着橙色的「已修改」圆点，而底栏的「保存」已经不带数字、「放弃」也变灰了。底栏的「N 处」数的是编辑动作的次数：同一个变量改两次算 2 处；把值改回原来的样子也算 1 处。
- 为什么是问题：圆点和底栏说的是两回事，用户看不出修改到底保存了没有；「N 处」也让人以为有 N 个变量和文件不一样。
- 证据：保存后（顶部「✓ 已保存 .zshrc（自动备份 ×3）」）EDITOR 前面仍有橙色圆点，底栏是「保存」、没有数字（05：extra-env-seg-guard-save-content.png）。EDITOR 保存后已经是 nano，再把它编辑成 nano，底栏显示「保存（1 处）」（05：extra-env-migrate-dirty-before.png 的 `texts`：「保存（1 处）」(1412,512)、94×24）。源码里每次编辑都把变量标成「已修改」并给计数加 1，保存时只把计数清零，不清除标记。
- 建议：保存成功后清除「已修改」标记；「N 处」改成按与文件内容不同的变量个数来数，值与文件相同的不算。
- 代码位置：`DevEnvPanel.tsx:667–671`（每次编辑：标记「已修改」、计数加 1）、`604–624`（保存：只把计数清零）、`1622`（圆点）、`1724–1729`（底栏的「放弃」「保存（N 处）」）

## 四、文案问题

按「简洁、专业」衡量。表中「截图」一列为空的是默认隐藏页面或只在失败分支出现的文字。

| 原文 | 问题 | 建议改法 | 截图 |
|---|---|---|---|
| 共 加载中… | 读不成句 | 正在加载…（或加载时留空） | 02：open-detect-pending.png |
| 共 0 个工具（加载失败时） | 说不清：像真的一个工具都没有 | 加载失败时不显示计数 | 02：tools-catalog-fail-first.png |
| 软件列表加载失败，点右上「刷新」重试 | 说不清：没有原因 | 软件列表加载失败（原因）。点「刷新」重试 | 02：tools-catalog-fail-first.png |
| 服务不可用（发现链 live/缓存/内置快照均未取到） | 开发者口吻 | 暂时取不到软件目录，请稍后重试 | 无（未渲染） |
| 软件目录版本较新，请升级应用 | 说不清：「较新」没说比谁新 | 软件目录版本高于当前应用支持的版本，请升级应用 | 无（未渲染） |
| 网络不可用——显示已安装的软件，可正常卸载 | 说不清：版本过新时也这样显示 | 仅在确认断网时使用；其他原因分别说明 | 02：tools-schema-unsupported.png |
| 系统缺少 zsh 组件，暂无法安装 / 需要先安装 git | 说不清：检测失败时的错误结论 | 环境检测失败，请点「刷新」重试 | 02：open-detect-failed-brew.png |
| 启动失败: （英文冒号加原始错误） | 中英混排、非用户语言 | 启动失败：<中文原因> | 02：install-start-fail-row.png |
| 启动中…（请求被拒后一直显示） | 说不清：任务并未启动 | 请求失败即显示「启动失败」 | 02：install-rejected-row.png |
| ✓ 检测中 | 自相矛盾 | 检测中… | 02：tools-probing.png |
| 卸载 {名称}（含命令链接与 PATH）？ | 啰嗦，且与图标确认重复 | 卸载 {名称}？ | 02：tools-uninstall-confirm.png |
| 已选 10 · 可装 8 · 可卸 2 | 术语简略 | 已选 10 项（可安装 8、可卸载 2） | 02：tools-batch-selected.png |
| 保存自动备份 ×3 · 自动管理块只读 · PATH 保存时自动去重 | 术语不易懂：「自动管理块」「×3」 | 保存时自动备份；系统变量只读；PATH 自动去重 | 01：env-env.png |
| 制品仓暂暂未提供 Go | 错字 | 制品仓暂未提供 Go | 无 |
| 一键安装（流式） | 「流式」是实现细节 | 一键安装 | 02：open-detect-failed-brew.png |
| 执行失败（任务卡片） | 说不清：没有原因 | 执行失败：<原因或退出码> | 01：pages-brew-task-failed.png |
| 无镜像 — 通过上方拉取或从 tar 导入 | 口语化破折号 | 还没有镜像。在上方拉取，或从 tar 文件导入 | 02：hue-images-images.png、01：hue-down-down.png |
| 镜像引用（如 python:3.12）拉取… | 说不清：名词和动作挤在一起 | 输入镜像引用，如 python:3.12 | 02：hue-images-images.png |
| 镜像内绝对路径，如 /usr/local/bash/current/bin/bash（空 = /bin/sh，构建时自动安置为 /bin/sh） | 太长，被截断 | 提示写「镜像内的绝对路径」，说明另起一行放输入框下方 | 02：hue-images-FAILED.png |
| scratch（空基础：仅 COPY） | 术语 | scratch（空白基础镜像，只能用 COPY 添加文件） | 02：hue-images-FAILED.png |
| （未添加——「选择文件…」从设备挑选，或「添加文件」手填） | 啰嗦 | 还没有文件。点「选择文件」从设备选取，或点「添加文件」手动填写 | 02：hue-images-FAILED.png |
| Step 日志将在此流式显示 | 术语：「Step 日志」不常见 | 操作日志会显示在这里 | 02：hue-first-help-quickpull-log.png |
| 构建 / 导入日志（流式） | 与内容不符：测速、进程信息也写在这里 | 操作日志 | 02：hue-images-FAILED.png |
| ✓ 构建流程结束 | 说不清：失败时也这样写 | ✓ 构建完成 / ✗ 构建失败（退出码 n） | 02：hue-build-build-failed-log.png |
| ✗ 构建启动失败 | 说不清：没有原因 | ✗ 构建启动失败：<原因> | 02：hue-build-build-start-fail.png |
| running / exited (0) / exited (2) | 中英混排 | 运行中 / 已退出（退出码 0） | 01：hue-jobs-jobs.png |
| PID 3 · CPU … | 术语错：数字是进程数 | 进程 3 · CPU … | 01：hue-envs-envs.png |
| 无运行环境 — 从「镜像」页启动 | 用词不准：「镜像」是页签不是页 | 还没有运行环境。在「镜像」页签点「运行」启动 | 01：hue-down-down-envs.png |
| 镜像就绪后点「运行」—— 每个环境有…（破折号后多一个空格） | 排版不一致 | 破折号前后都不加空格 | 02：hue-first-help.png |
| 可在隔离的文件系统里 安装依赖、编译代码 | 排版：多余的空格 | 删掉空格 | 02：hue-first-help.png |
| 镜像是隔离环境的文件系统模板（OCI 格式，含鸿蒙适配的二进制和库）。从 Registry 拉取或从 tar 文件导入。拉取的内容是分层的压缩包（tar.gz），解压后形成容器的根文件系统。 | 啰嗦、偏技术 | 镜像是运行环境所需的文件和库。可以从镜像仓库拉取，也可以从 tar 文件导入。 | 02：hue-first-help.png |
| 鸿蒙适配 6.7k / 无需适配 4.2w / 适配中 243 | 写法不一致：一个用英文 k，一个用拼音 w；同样是「鸿蒙适配」「无需适配」的数量，Node.js 页写「2900+」「4.5 万+」，Python 页写「6.7k」「42k」 | 统一成一种写法，例如「6,700」「42,000」或「6.7 千」「4.5 万」 | 01：center-failed-in-center.png、pages-npm-saved.png、pages-pip-saved.png |
| 第 1 页 · 共 6700（软件中心分页） | 说不清：没有单位，分不清是页数还是条数 | 第 1 / 670 页（共 6700 个库） | 01：center-failed-in-center.png |
| 安装 · 卸载 · 适配查询（软件中心标题旁） | 术语：「适配查询」是内部说法，用户不知道它是指「查一个库能不能装」 | 安装 · 卸载 · 检查能否安装 | 01：center-python-dialog.png |
| 搜索 / 查询适配（两个按钮） | 说不清：两个都像「搜索」。区别是「搜索」在全库里找名称，「查询适配」是查一个包名能不能装，但按钮上没有说明（说明只在鼠标悬停提示里） | 「搜索」保留；「查询适配」改成「检查能否安装」 | 01：center-python-lookup.png |
| 搜索库（回车全库搜索；也可筛选本页）… | 啰嗦：把两种操作方式都写进了输入框的提示里 | 搜索库… | 01：center-python-loading.png |
| 已适配：制品仓有鸿蒙 wheel，直接安装 · 每日同步 / 纯 Python 库，无需适配直接安装 · 每日同步 / 适配进行中（暂不可装，可关注） | 术语：「制品仓」「wheel」是内部说法和英文术语；三句的句式各不相同 | 鸿蒙适配：可以直接安装 / 纯 Python：不需要适配，直接安装 / 适配中：暂时不能安装 | 01：center-python-lookup.png、center-python-loading.png |
| 无需适配（Python 页签的分类）/ 官方免适配（Node.js 页签的分类） | 术语不一致：同一类分类，两个页签的叫法不同 | 统一叫「无需适配」 | 01：center-python-lookup.png、center-node-install.png |
| 官方全库 · 含原生代码的包在鸿蒙上优先用鸿蒙 Tap 适配版 | 啰嗦、术语：「官方全库」「Tap 适配版」不好懂 | Homebrew 官方软件。含原生代码的软件，请优先安装鸿蒙适配版。 | 01：center-brew-official.png |
| 4213.0w（热门排行里的下载次数） | 写法不一致：同一个窗口里数量有「6.7k」「4.2w」「6700」「4213.0w」几种写法，「4213.0w」要读两遍才明白 | 统一写成「4,213 万」或「4213 万」 | 01：center-python-hot.png |
| 没有找到相关库（平台接口不可用时也显示这一句） | 说不清：接口不可用时也说「没有找到」，像是平台上没有这个库 | 没能获取软件列表：<原因>，旁边给「重试」 | 01：center-offline-python-noapi.png |
| 服务不可用（发现链未取到平台端点） | 术语：「发现链」「平台端点」是内部说法 | 软件列表暂时不可用：没有取到软件中心的服务地址 | 01：center-offline-node-noapi.png |
| Tap（列表里的标记）/ tap（下面「Tap 源」一行的标记） | 写法不一致：同一个标记一处大写、一处小写 | 统一写「Tap」 | 01：center-brew.png |
| 第 1 页 · 共 6700（Python）/ 第 1 页（Node.js）/ 第 1 / 2 页（Harmonybrew） | 写法不一致：三个页签的翻页文字各不相同，Node.js 页签不显示总数 | 统一写「第 1 / 268 页」 | 01：center-python-lookup.png、center-node-install.png、center-brew-official.png |
| PID 3 · CPU 2.6% · MEM 67.1 M · R/W 1.0 MB/2 K | 写法不一致：内存用「M」，读写用「MB」「K」；「R/W」含义不明 | 进程 3 · CPU 2.6% · 内存 67.1 MB · 读 1.0 MB / 写 2 KB | 01：hue-envs-envs.png |
| PID 1201 PPID 1 S sh /bin/sh（进程列表） | 中英混排：系统命令的原始输出，S / R 没有解释 | 列出「进程号、父进程、状态（运行 / 睡眠）、命令」四列，用中文表头 | 01：hue-envs-env-ps.png |
| ✗ 导出失败：No space left on device | 中英混排：原因是系统命令的原始输出 | ✗ 导出失败：设备存储空间不足 | 02：hue-build-export-fail.png |
| GC（按钮）/ 执行 GC？将清理悬空层与可回收空间 | 术语：「GC」「悬空层」没有解释；问句和说明挤在一行 | 按钮写「清理」；对话框写「清理无用数据？将删除没有被任何镜像使用的中间层，释放磁盘空间。」 | 03：hue-images-confirm-gc.png、hue-images-confirm-gc-dialog.png |
| 删除镜像 python:3.12？ | 说不清：没有说明删除的后果（同面板的「停止」确认框带了一句说明） | 删除镜像 python:3.12？删除后需要重新拉取或导入才能再次使用。 | 03：hue-images-confirm-delete-dialog.png |
| npm 镜像源（~/.npmrc）/ pip 源（~/.pip/pip.conf） | 术语不一致：同一类设置，一个叫「镜像源」，一个叫「源」 | 统一叫「pip 镜像源」「npm 镜像源」 | 01：pages-npm-saved.png、pages-pip-saved.png |
| 常用精选 + Homebrew 全库搜索 / 检查 Homebrew 环境健康状态 | 名称不一致：页面叫 Harmonybrew，说明里写 Homebrew | 统一用 Harmonybrew；如果要说明兼容关系，写「兼容 Homebrew」 | 01：pages-brew-uptodate.png |
| ✓ 清缓存（任务完成后留下的提示） | 说不清：看不出是「正在清」还是「清完了」 | ✓ 清缓存完成 | 01：pages-brew-task-done.png |
| 系统缺少 zsh 组件，暂无法安装 | 说不清：没有下一步 | 需要先安装 zsh | 01：pages-brew-missing-nozsh.png |
| 保存自动备份 ×3 · 自动管理块只读 · PATH 保存时自动去重 | 前后矛盾：页头写「全部可编辑」，这里写「自动管理块只读」，编辑对话框里又写「可直接修改」；「备份 ×3」「去重」是实现细节 | 页脚只写「保存时自动备份」；页头的「全部可编辑」删掉 | 01：env-env.png、env-edit-managed-dialog.png |
| （页脚说明在有未保存修改时被截断） | 布局随按钮宽度变化：底栏的「保存」变成「保存（1 处）」后变宽，左边的说明被挤到只剩「…PATH 保存…」 | 说明不随按钮伸缩；放不下时换行或缩短 | 01：env-dirty.png、env-dirty-footer.png |
| 无法直读 /home/developer（沙箱限制） | 说不清：「直读」「沙箱限制」是内部说法，用户不知道该做什么 | 无法直接读取 /home/developer：没有访问权限 | 01：env-env-unreadable.png |
| 单值变量 / 4 项 · 保存时按 : 拼回 | 说不清：「拼回」是口语，「单值变量」是术语 | 多值时写「共 4 项，保存时用 : 连接」；单值时不显示提示 | 01：env-edit-single-dialog.png、env-edit-multi-dialog.png |
| ⓘ 自动管理变量（PATH）：可直接修改，工具装卸时会在此基础上收编维护 | 啰嗦、术语：「收编维护」是内部说法 | 这个变量由工具自动维护，你的修改会保留。 | 01：env-edit-multi-dialog.png、env-edit-managed-dialog.png |
| 添加一项（路径可带 \|标签 注记） | 说不清：「\|标签 注记」的写法没有例子，输入框里又重复了一遍 | 按钮写「添加一项」；输入框的提示写「路径\|标签，例如 /opt/tools/bin\|工具」 | 01：env-edit-multi-dialog.png |
| 放弃（环境变量页底栏的按钮） | 说不清：挨着「保存」，看不出放弃的是「修改」还是「保存」；离开提示条里的「放弃」又是「放弃修改并离开」 | 底栏写「撤销修改」；离开提示条写「不保存并离开」 | 01：env-dirty-footer.png、env-nav-guard-banner.png |
| ✗ 保存失败：EACCES: permission denied | 中英混排：原因是系统返回的英文原文 | 保存失败：没有写入权限（文件或目录不可写） | 01：env-env-save-fail.png |
| 保存并离开 / 放弃 / 留下（切换启动文件时出现） | 说不清：这时并没有离开页面；点了「保存并离开」或「放弃」也不会切到选的文件 | 切换文件时写「保存并切换 / 放弃修改 / 留下」 | 01：env-seg-guard.png、05：extra-env-seg-guard-save.png |
| 暂时无法获取列表：网络不可达（Conan 页签） | 说不清：接口调用因为别的原因失败时也写「网络不可达」 | 暂时无法获取列表：<真实原因> | 05：extra-center-conan-rejected.png |
| 暂时无法获取列表：HTTP 404（Conan 页签） | 中英混排：原因是原始的状态码 | 暂时无法获取列表：列表服务返回了错误（HTTP 404），请稍后点「刷新」重试 | 05：extra-center-conan-http404.png |
| 搜索软件包（共 … 个）…（Conan 列表取不到时） | 说不清：已经出错了，数量还显示成「…」，像还在加载 | 取不到列表时提示里不写数量 | 05：extra-center-conan-http404.png |

## 五、没能截到的状态与原因

1. 断开与重连：这两个面板的接口都是一次性的调用，没有长连接，界面上不存在「断开 / 重连」状态；HUE 引擎在面板打开期间退出或重启的情况没有模拟。
2. 系统的文件选择与保存对话框（导入 tar、「选择文件…」、导出 OCI tar 的保存位置）是系统界面，截图环境里显示不出来，只截到了等待选择和选择之后的界面。
3. Go 运行时页：默认被编译开关隐藏，当前界面进不去，错字 D-27 没有截图。
4. 真实的下载字节进度、安装各步骤的真实耗时依赖设备上的后端，截图里的进度是用示例事件模拟的，只能代表一种进度格式。
5. 应用里搜「快速入门」「开始使用」「引导」，属于本区域的只有「HUE 快速入门」一个对话框，已全部截到。
6. 「安装推荐版本」成功之后的页面没有拍：替身数据不会随安装结果变化，任务结束后页面仍是「尚未安装」。环境变量页保存、迁移之后文件里的真实内容也没有拍（替身的读取接口总是返回原来的内容，见第七节），D-49 里「修改会丢」的结论来自源码和截图环境里的表现，真机上需要再确认。
7. 浅色配色方案下的 8 张（02：light-*.png）都已细看，拍的都是正常状态；浅色配色下的出错、进行中等状态没有截（文字颜色的问题见 D-48，与状态无关）。
8. 批量安装 / 批量卸载的执行过程、队列暂停后的恢复、面板宽度拖到最窄（380px）和最宽（780px）时的布局没有截。
9. 30 秒一次的环境检测轮询、2 秒一次的运行环境统计轮询造成的界面闪动，截图无法表现。

## 六、对审视范围的补充

审视范围之外、但这次顺手截到的相关界面（属于别的区域，这里只列出，不下结论）：

- 左右拆分引导：02：onboard-split-guide.png、onboard-split-guide-pane.png
- 没有标签页时的空状态：02：onboard-no-tabs.png
- 首次连接的主机密钥确认框：02：onboard-hostkey.png、onboard-hostkey-dialog.png
- 「新建连接」窗口：02：onboard-new-connection.png
- 用词不一致：菜单「视图」里是「左右拆分当前会话 / 上下拆分当前会话」，命令面板里是「左右分屏 / 上下分屏」（`App.tsx` 菜单定义与命令列表）。建议负责菜单与命令面板的区域核对。
- 软件中心的入口：工具栏「开发环境」→ 左侧「Python」→「软件中心」卡片 →「打开软件中心」，以弹窗形式盖在面板上，入口可达。

## 七、给汇总者的说明

1. 替身数据的假设：检测结果是「git / make / tree 系统自带，cmake / ripgrep 已装」；软件目录是 10 个工具、4 个运行时的示例数据；HUE 有 3 个镜像、1 个运行环境、3 个后台任务；所有地址都是 `example.com` 一类的示例；环境变量文件的内容不随保存、迁移变化（读取接口总是返回原来的内容），所以保存或迁移之后的列表显示的仍是原来的值。接口的应答函数写在 `harness/areas/devenv/sets.mjs` 里，没有改动公共的截图脚本。
2. 截图环境的一处情况：场景文件没有使用公共的 `handlers` 写法，而是在场景里用一个替身对象接管接口调用（原因是最早的一版截图脚本会把应答函数丢掉）。现在的公共写法已经可用，后续可以改回去。`h.domClick` 用的是浏览器自己的选择器，不支持 `:has-text` 这类截图工具专用的写法，写步骤时要分开用。
3. 需要公共环境补的：没有。
4. 要到真机上再确认的：
   - 字号与对比度是在「窗口 1560×978、2 倍缩放」的假定下量的；真机缩放比例不同时，8–9px 的文字实际大小会变，但对比度数值不变。
   - 运行环境页每个版本行里都有一条折叠的任务条，里面带有看不见的「重试」「关闭」按钮（D-10）。鼠标点不到它们；键盘 Tab 是否会停在它们上面，需要在真机上试。
   - HUE 引擎不可用、接口被拒绝等状态是用替身模拟的；真机上引擎未安装时的实际表现需要对一下。
   - 环境变量页有几条结论来自源码和替身环境（D-38、D-49、D-50、D-51）。真机上保存和迁移会真的写文件，需要再确认一遍：有未保存修改时做迁移，修改是不是确实会丢；文件读不出来时点「保存」，会不会用空内容覆盖原来的文件。
   - 环境变量页的两个对话框不响应 Esc（D-22）、软件中心里原生下拉框的样式（D-36），都只在截图环境里看过，真机上的表现需要对一下。
   - 软件中心的替身数据每个分类只有 10 条，不满一页（每页 25 条），所以截图里「下一页」看起来是灰的；翻页按钮可点时的样子没有截到。
   - 浅色配色下的对比度是在白色底（rgb(255,255,255)）上量的；真机的底色如果有差别，数值会略有变化。
5. 一处提醒：有些截图里出现了应用内置的默认地址，它们是应用里写死的值，不是本次填的示例数据，报告里没有引用它们：Python 页的 pip 源输入框（预设地址定义在 `DevEnvPanel.tsx:48`）；Conan 页签在发现文档里没有给搜索地址时会用到的内置地址（`DevEnvEco.tsx:599`，截图里没有显示出来）。
6. 量数据的脚本：`harness/areas/devenv/measure.mjs`（只读 `index.json`，列出字号、对比度、位置），用法见文件开头的说明；`harness/areas/devenv/sheets.mjs`（把几张已有截图各裁一块拼成一张，用来放大核对，不重新截图），用法见文件开头，拼好的图在 `shots/devenv-sheets/`。
