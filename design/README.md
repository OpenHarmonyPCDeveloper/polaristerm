# 界面设计稿

本目录是界面这一条线的工作稿，都是中文，分三部分：

| 部分 | 位置 | 说明 |
|---|---|---|
| 设计规范草稿与设计稿 | 本目录，见下一张表 | 七块设计稿与交互稿、设计规范草稿、各块的说明 |
| 界面审视报告（2026-12-20） | [`review/`](review/) | 总报告、候选问题、行为修正计划；分区报告在 `review/findings/`。审视时的截图没有带进仓库 |
| 界面术语改写稿与术语表（2026-12-22） | [`terminology/`](terminology/) | 改写稿只改文字，不改行为 |

设计规范与设计稿是界面审视第 (2) 步的产物。它们都是草稿，经评审确认以后才生效，之后才改应用的代码。

| 内容 | 位置 | 说明 |
|---|---|---|
| 设计规范草稿 | [`spec.md`](spec.md) | 十九节：文字、颜色、间距、状态与说法、反馈组件、对话框与菜单、文案与术语、键盘与焦点、动效、实现约定、设置窗口、会话侧栏、Runner 工作台、其余面板、窗口宽度与键盘焦点、连接状态 |
| 对话框设计稿 | [`dialogs/compare.html`](dialogs/compare.html) | 「现在 / 按规范」对照表，用浏览器打开 |
| 对话框交互稿 | [`dialogs/dialog.html`](dialogs/dialog.html) | 可以逐个操作：九种对话框，点左上的入口打开，右上角切换七套配色，左下角显示每次关闭返回的结果 |
| 设置设计稿 | [`settings/compare.html`](settings/compare.html) | 设置窗口「通用」分区的「现在 / 按规范」对照表，末尾列了待定的事 |
| 设置交互稿 | [`settings/settings.html`](settings/settings.html) | 设置窗口：十个分区导航；「通用」分区的 SSH 服务、允许连入的设备、端口、关闭页签前确认、更新五种设置项，含读取中、读取失败、启动失败、端口出错等状态；页面上方的开关可以切换配色、字号、缩放，并把键盘焦点放到指定的控件上 |
| 会话侧栏设计稿 | [`sidebar/compare.html`](sidebar/compare.html) | 会话侧栏、新建连接与编辑档案、快速连接框、远程文件编辑器的「现在 / 按规范」对照表，末尾列了待定的事 |
| 会话侧栏交互稿 | [`sidebar/sidebar.html`](sidebar/sidebar.html) | 应用窗口里与会话有关的部分：侧栏的六种状态（有档案、读取中、读取失败、没有档案、筛选没有结果、保存为档案之后）、档案的菜单与「移动到分组」子菜单、管理分组的菜单、新建连接与编辑档案窗口、保存为档案与三个提示或确认框、远程文件编辑器、快速连接框；右上角切换七套配色，左下角显示每次关闭返回的结果 |
| Runner 工作台设计稿 | [`runner/compare.html`](runner/compare.html) | Runner 页签的「现在 / 按规范」对照表，末尾列了待定的事 |
| Runner 工作台交互稿 | [`runner/runner.html`](runner/runner.html) | 应用窗口里的 Runner 页签：顶栏与状态条、同时执行的任务、输出、事件、日志、设置四个视图与最近运行、右侧的任务信息、五个对话框、「更多」菜单与操作回执；左上的入口切换各种状态，右上角切换七套配色，左下角显示每次关闭返回的结果 |
| 其余面板设计稿 | [`panels/compare.html`](panels/compare.html) | 文件传输与端口转发、开发环境与 HUE 容器引擎、网络工具箱、ACP 接入、会话录制、远程桌面、诊断导出的「现在 / 按规范」对照表，共 23 节；后面有每个问题的去处（159 个）和请知会的事。这一块没有待定的事 |
| 其余面板交互稿 | [`panels/panels.html`](panels/panels.html)、[`panels/devenv.html`](panels/devenv.html) | 两个页面。`panels.html`：面板的骨架与控件、文件传输、FTP、端口转发、网络工具箱、ACP 接入、会话录制、远程桌面、诊断导出；`devenv.html`：开发环境、HUE 容器引擎、软件中心。左上选一个画面或打开一个窗口，右上角切换七套配色，左下角显示每次关闭返回的结果 |
| 连接状态设计稿 | [`connstate/compare.html`](connstate/compare.html) | 页签圆点的四种状态、重连中、连接已断开、重新连上、恢复出来的远程页签、「主机密钥已更改」对话框、已信任的主机的「现在 / 按规范」对照表，共 8 节，末尾列了 5 件知会。这一块没有待定的事；说明见 [`briefs/connstate-brief.md`](briefs/connstate-brief.md) |
| 补充设计稿 | [`states/compare.html`](states/compare.html) | 五块设计稿的补充：窗口很窄与很宽时的布局、浅色配色下的出错与进行中、只用键盘操作时的焦点位置的「现在 / 按规范」对照表，共 15 节，末尾列了 4 件知会。这一份没有待定的事 |
| 补充交互稿 | [`states/layout.html`](states/layout.html) | 整个应用窗口的示意图：最上面一行选画面（主窗口与面板、开发环境面板、Runner 工作台、设置窗口、新建连接、软件中心）、窗口宽度（最窄 720 × 480、常见 1560 × 978、很宽 2560 × 1440）、配色和状态；窄窗口里的「会话」「收起」、Runner 的右栏可以操作 |
| 连接状态交互稿 | [`connstate/connstate.html`](connstate/connstate.html) | 应用窗口里的一个远程页签：页签圆点的四种状态、重连中与连接已断开（四种原因）的状态条、重新连上的回执、恢复出来的远程页签、「主机密钥已更改」对话框、设置里已信任的主机与移除后的回执；左上的入口切换各种状态，右上角切换七套配色，左下角显示每次关闭返回的结果 |

## 每一块用哪个文件打开、待定几件事

| 设计稿 | 对照表 | 交互稿 | 待定 | 知会 |
|---|---|---|---|---|
| 对话框 | [`dialogs/compare.html`](dialogs/compare.html) | [`dialogs/dialog.html`](dialogs/dialog.html) | 5 件 | 0 |
| 设置「通用」分区 | [`settings/compare.html`](settings/compare.html) | [`settings/settings.html`](settings/settings.html) | 4 件（第 1 件与下一块相同） | 0 |
| 会话侧栏 | [`sidebar/compare.html`](sidebar/compare.html) | [`sidebar/sidebar.html`](sidebar/sidebar.html) | 8 件（第 1 件与上一块相同） | 2 件 |
| Runner 工作台 | [`runner/compare.html`](runner/compare.html) | [`runner/runner.html`](runner/runner.html) | 8 件 | 2 件 |
| 其余面板 | [`panels/compare.html`](panels/compare.html) | [`panels/panels.html`](panels/panels.html)、[`panels/devenv.html`](panels/devenv.html) | 0 件 | 12 件 |
| 补充：窄与宽的窗口、浅色配色、键盘焦点 | [`states/compare.html`](states/compare.html) | [`states/layout.html`](states/layout.html) | 0 件 | 4 件 |
| 连接状态 | [`connstate/compare.html`](connstate/compare.html) | [`connstate/connstate.html`](connstate/connstate.html) | 0 件 | 5 件 |

各块要定的事写在各自对照表的末尾，编号是对照表里的条目号；规范第十三节有同样的清单。去掉重复的「默认字号」，一共 24 件；连接状态这一块没有待定的事，下面的清单不变：

- **对话框（5 件）**：1 删除档案保留确认框；2 Agent 权限框的选项收成三个；3 对话框的宽度用三档；4 原始错误默认收起；5 跳板机没有保存密码时弹框让用户选。
- **设置「通用」分区（4 件）**：1 采用规范的四级字号；2 SSH 服务是一个开关还是两行；3「检查更新」放在「通用」还是「关于」；4 窗口高度固定还是随内容变化。
- **会话侧栏（8 件）**：1 默认字号（同设置第 1 件）；2 侧栏加宽到 240 并可以拖动；3 收藏与分组的关系；4 右键菜单的第一项；5「同时保存为档案」默认不勾选；6 编辑档案时的密码；7 保存失败时暂不提供「另存为本地文件」；8 密钥管理的入口（把「凭证与密钥」分区加回设置）。
- **Runner 工作台（8 件）**：1 并发时怎样列出任务；2 回执放在哪里；3「启动 Runner」留几处；4 工位与位置放在哪里；5 读取状态失败时保留哪些信息；6 等待重启时的「现在重启」；7「作业」与「任务」的用法；8 设置视图的内容区居中、宽度不超过 720。

最需要用户拿主意的是五件：默认字号（它决定整个界面的疏密，对照图在 `settings/compare.html` 第 5 节、`sidebar/compare.html` 第 1 节）；密钥管理的入口（它改变 2026-11-03 定的「入口先隐藏」）；SSH 服务是一个开关还是两行（分成两行要改主进程）；删除档案保留确认框，还是改成能撤销的回执；侧栏加宽到 240。其余各件我都按规范或审视报告给了建议，待评审确认。

## 设计稿怎么画的

- 七份交互稿都用网页原生的 `<dialog>` 元素，是真可以操作的页面，不是图片。应用的内核基线是 Chromium 132，这里用到的特性它都支持。
- 配色取值在 `dialogs/tokens.css`、`settings/tokens.css`、`sidebar/tokens.css`、`runner/tokens.css`、`panels/tokens.css` 和 `connstate/tokens.css`：七套配色与应用现在的取值相同，另加规范第三节写明的调整值；设置窗口另有一个焦点环的颜色 `--focus-ring`。
- 组件样式在 `dialogs/dialog.css`、`settings/settings.css`、`sidebar/sidebar.css`、`runner/runner.css`、`panels/panels.css` 和 `connstate/connstate.css`，是规范第七节（对话框）、第十四节（设置窗口）、第十五节（会话侧栏）、第十六节（Runner 工作台）、第十七节（其余面板）、第十九节（连接状态）和第四节的按钮、输入框的落地版本；实现时可以对照它们来写。
- `states/layout.html` 是按窗口宽度分档的整窗示意图，分档用容器查询实现（规范第十一节、第十八节），样式在 `states/states.css`，沿用 `panels/` 里的配色、对话框和面板的样式文件。
- `settings/settings.js`、`sidebar/sidebar.js`、`runner/runner.js`、`panels/panels.js` 和 `connstate/connstate.js` 是设置、会话侧栏、Runner 工作台、其余面板、连接状态几份交互稿里各状态的变化；其余的 `*.js` 和 `mockup.css` 只服务于设计稿页面（入口、配色切换、连接过程与各状态的演示），不属于应用的组件。

## 重新导出图片

对照表用的图片在各自的 `images/` 目录里，由 `node dialogs/export.mjs`、`node settings/export.mjs`、`node sidebar/export.mjs`、`node runner/export.mjs` 生成；其余面板有两个页面，在 `panels/` 目录里分别运行 `node export.mjs panels` 和 `node export.mjs devenv`；补充设计稿在 `states/` 目录里运行 `node export.mjs all`（也可以只导出一组：`layout`、`light`、`focus`）；连接状态设计稿在 `connstate/` 目录里运行 `node export.mjs`，对照表里「现在」的几段窄图（页签栏、底部状态栏、设置窗口的局部）由同一目录里的 `python -X utf8 make_now_crops.py` 从整窗截图裁出。运行前设置两个环境变量：`OHPCD_PLAYWRIGHT`（Playwright 的 `index.mjs`）和 `OHPCD_CHROME`（浏览器内核的可执行文件）。对话框交互稿的背景取自审视时的两张界面截图，位置写在 `dialog.html` 的 `data-backdrop-dark` 和 `data-backdrop-light` 上；截图不在时用纯色背景。设置、会话侧栏、Runner 工作台、其余面板、补充设计稿、连接状态几份对照表里「现在」的图片取自审视时的截图，在各自的 `images/now/`。导出时用的是比 132 新的浏览器内核，图片只反映设计稿的样子；交互稿用到的特性都限于 132 已支持的范围（见规范第十一节）。

## 还没有做的

六块设计稿（对话框、设置、会话侧栏、Runner 工作台、其余面板、连接状态）和补充设计稿都已画完，应用的代码还没有按设计稿改。每块设计稿都先经评审确认；评审确认哪一块，就先实现哪一块。Runner 工作台里没有画的状态（Runner 不可用、未启用、多次无响应后停止、内嵌的 Runner 版本太旧，以及触屏下的样子）在实现时再定。设置的九个分区里只画了「通用」，其余分区等「通用」的做法定下来以后照着画。
## 过渡期要知道的一处

软件中心 Python 页的三种状态改叫「已适配」「验证通过」「适配中」，与网站一致，照改写稿做，不用等本地适配清单换新。清单换新以前，「检查能否安装」（现在的「查询适配」）的结果里不会出现「适配中」：网站上列为「适配中」的包，在那里仍显示「已适配」并带安装按钮；列表里它们是「适配中」，没有安装按钮。界面上不另加说明文字，清单换新以后两处一致。点「安装」用的仍是「pip 镜像源」里保存的源，不会改走别的源；源里没有能直接安装的文件时装不上（只有源码包时 pip 要在本机编译，本机没有编译器时失败）。这是按代码和 pip 的行为推断的，没有在真机上试，清单换新时一并看。
