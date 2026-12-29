# 设置中心：界面审视

- 审视时间：2026-12-20 16:33–19:20（截图 16:33–16:37；其余时间逐张看图、量尺寸、对照源码。其间运行进程两次重启，中断后接着做）
- 截图目录（没有带进仓库）：`settings-03/`（正式批，148 张，`index.json` 里有每张图量到的文字样式和位置）。`shots/settings-01`（25 张）、`shots/settings-02`（113 张）是试拍，不作为证据。
- 涉及的组件：`src/renderer/src/Settings.tsx`（设置窗口与十二个分区）、`RunnerSettings.tsx`（OHPCD Runner 分区）、`runnerUi.ts`（Runner 状态文字与颜色）、`KeysPanel.tsx`（密钥管理面板）、`App.tsx`（打开、关闭、快捷键）、`app.css`（.settings-*、.set-* 样式）、`src/preload/index.ts`（设置用到的接口）。
- 量尺寸用的脚本：`harness/areas/settings/probe.mjs`（只量不截图）；`texts.mjs`、`list.mjs` 用来读 `index.json`。
- 看图的方式：Playwright Chromium，视口 1560×978、2 倍像素比。界面坐标都是 CSS 像素。

## 一、结论

- 整体印象：窗口结构清楚（左边 12 个分区、右边标题加内容），左标签右控件的行排得整齐，右边一列控件都齐到同一条线（x=1120）。石墨灰配色克制、耐看，经典浅色也完整。主要问题不在「好不好看」，而在「状态说不清」和「字号、对比度偏小」。
- 最突出的三类问题：
  1. 状态与反馈不可信。通用的 SSH 四行在「加载中、出错、已关闭」三种情况下画面完全一样；Runner 的状态圆点不论什么状态都是绿色；检查更新的成功、发现新版本、失败是同一行灰字；关于页读不到版本号时没有任何提示。
  2. 设置窗口不能用键盘操作。导航、开关、分段选项、配色卡片、关闭按钮都是不可聚焦的 `div`，按 Tab 焦点会跑到被遮罩挡住的主界面上。
  3. 小字偏小偏淡。说明文字 9.5px、配色副标题 8.5px；多处灰色文字对比度只有 2.0–4.2，低于 4.5:1。深色配色下「选中」与「未选中」的底色只差 1.08:1。
- 问题条数：P1 6 条（T-01 到 T-06），P2 13 条（T-07 到 T-19），P3 6 条（T-20 到 T-25），共 25 条。文案问题 27 处，单列在第四节。
- 哪个分区最适合做设计稿：**通用**。它有设置里用到的全部控件（开关、分段控件、数字输入框、按钮、说明文字），也有真实的读取中、出错、成功状态，能检验整套模板。第二个样本用**外观**（五个选项的分段控件加卡片网格）。不建议用 Agent、网络、HUE 容器做样本，它们只有写死的只读内容。
- 通用现在的主要问题：SSH 四行把「是否在运行」和「是否随应用启动」混在一起（两个开关显示同一个值，T-01）；加载和出错没有说明（T-02）；更新结果和失败原因是一行 10px 灰字（T-08）；说明文字 9.5px（T-07）；分段控件和开关的选中态太弱（T-18）。

## 二、覆盖清单

文件名都在 `shots/settings-03/` 下。带 `-win` 的是设置窗口的局部图，不带的是整屏图。

| 界面块 | 状态 | 截图文件名 | 说明 |
|---|---|---|---|
| 打开设置（默认停在外观） | 有内容 | `settings-zones-open-default.png` | 窗口 720×480，位于屏幕中央 |
| 通用 | 有内容；加载中、出错、开启、关闭都已截 | `settings-zones-zone-general.png`、`settings-zones-zone-general-win.png`、`settings-general-remote-loading.png`、`settings-general-remote-on.png`、`settings-general-toggle-off.png`、`settings-general-remote-error.png`、`settings-general-port-changed.png`（前四张另有 `-win` 图） | 加载中与出错的画面和「已关闭」相同，见 T-02 |
| 通用 › 检查更新 | 有内容；检查中、已最新、有新版、失败都已截 | `settings-general-update-checking.png`、`settings-general-update-latest.png`、`settings-general-update-new.png`、`settings-general-update-fail.png`、`settings-general-update-reject.png`（部分带 `-win`） | 四种结果外观相同，见 T-08 |
| 外观 | 有内容 | `settings-zones-zone-appearance.png`、`settings-zones-zone-appearance-win.png`、`settings-zones-schemes-grid.png` | 配色网格见 T-17 |
| 终端 | 有内容；无自定义 Shell、1 个、7 个、非法路径、删除后都已截 | `settings-zones-zone-terminal.png`、`settings-zones-zone-terminal-win.png`、`settings-terminal-shell-empty.png`、`settings-terminal-shell-picker-empty.png`、`settings-terminal-sliders-max.png`、`settings-terminal-sliders-min.png`、`settings-terminal-shell-typed.png`、`settings-terminal-shell-added.png`、`settings-terminal-shell-many.png`、`settings-terminal-shell-picker-many.png`、`settings-terminal-shell-invalid.png`、`settings-terminal-shell-deleted.png` | 非法路径能添加，见 T-14 |
| 快捷键 | 有内容（写死的 9 条） | `settings-zones-zone-keys.png`、`settings-zones-zone-keys-win.png` | 不全、不能改，见 T-13 |
| SSH 默认 | 有内容 | `settings-zones-zone-ssh.png`、`settings-zones-zone-ssh-win.png` | 主机密钥策略是写死的「询问」 |
| Agent | 有内容（只有 1 行只读文字） | `settings-zones-zone-agent.png`、`settings-zones-zone-agent-win.png` | 内容区约 78% 空白 |
| 网络 | 有内容（3 行只读数值） | `settings-zones-zone-network.png`、`settings-zones-zone-network-win.png` | 内容区约 62% 空白 |
| HUE 容器 | 有内容（3 行只读数值） | `settings-zones-zone-hue.png`、`settings-zones-zone-hue-win.png` | 内容区约 57% 空白 |
| OHPCD Runner | 有内容；读取中、正常、不可用、停止、未启用、未配置、崩溃、忙、GitHub 两种、出错都已截 | `settings-zones-zone-worker.png`、`settings-zones-zone-worker-win.png`、`settings-runner-loading.png`、`settings-runner-ok.png`、`settings-runner-unavailable.png`、`settings-runner-stopped.png`、`settings-runner-off.png`、`settings-runner-unconfigured.png`、`settings-runner-crashed.png`、`settings-runner-busy.png`、`settings-runner-github.png`、`settings-runner-github-unregistered.png`、`settings-runner-error.png`（读取中、正常、不可用、忙、出错五张另有 `-win` 图） | 状态圆点全部是绿色，见 T-04 |
| 凭证与密钥 | 只有一句话 | `settings-zones-zone-vault.png`、`settings-zones-zone-vault-win.png` | 见 T-05 |
| 插件 | 只有一句话 | `settings-zones-zone-plugin.png`、`settings-zones-zone-plugin-win.png` | 见 T-05 |
| 关于 | 有内容；版本读取中、正常、出错都已截 | `settings-zones-zone-about.png`、`settings-zones-zone-about-win.png`、`settings-zones-about-body.png`、`settings-about-version-loading.png`、`settings-about-version-ok.png`、`settings-about-version-error.png`（后三张带 `-win` 图） | 读取中与出错画面相同，见 T-16 |
| 从别的入口跳进设置 | 有内容 | `settings-about-via-help-keys.png`、`settings-about-via-session-vault.png` | 帮助 › 快捷键、会话 › 凭证保管库 |
| 密钥管理面板（入口目前被隐藏） | 有内容；空、出错、生成中、成功、失败、取消、复制公钥都已截 | `settings-keys-loading.png`、`settings-keys-list.png`、`settings-keys-copy-pub.png`、`settings-keys-empty.png`、`settings-keys-error.png`、`settings-keys-gen-dialog.png`、`settings-keys-gen-running.png`、`settings-keys-gen-ok.png`、`settings-keys-gen-fail.png`、`settings-keys-gen-cancel.png`（多张带 `-panel` 图） | 见 T-15 |
| 已知主机列表 | 没有这个界面 | 无 | 应用里没有展示已知主机的界面，见第五节 |
| 配色：石墨灰（默认） | 有内容 | 上面所有未注明配色的截图 | |
| 配色：经典浅色 | 有内容 | `settings-schemes-scheme-light.png`、`settings-light-main-closed.png`、`settings-light-settings-appearance.png`、`settings-light-settings-general.png`、`settings-light-settings-terminal.png`、`settings-schemes-light-general.png`、`settings-schemes-light-terminal.png`、`settings-schemes-light-keys.png`、`settings-schemes-light-worker.png`、`settings-schemes-light-vault.png`、`settings-schemes-light-about.png`（后六张带 `-win` 图） | 整窗截图齐，见 T-06 的浅色数值 |
| 配色：午夜蓝、Dracula、Solarized、One Dark、Nord | 有内容 | `settings-schemes-scheme-midnight.png`、`settings-schemes-scheme-dracula.png`、`settings-schemes-scheme-solarized.png`、`settings-schemes-scheme-onedark.png`、`settings-schemes-scheme-nord.png`、`settings-midnight-main-closed.png`、`settings-midnight-settings-appearance.png`、`settings-midnight-settings-general.png` | 每种一张整窗图 |
| 缩放 85% | 有内容 | `settings-zoom85-main-closed.png`、`settings-zoom85-settings-appearance.png`、`settings-zoom85-settings-general.png`、`settings-zoom85-settings-terminal.png`、`settings-zoom85-settings-worker.png`、`settings-zoom85-settings-about.png` | 见「缩放两端」 |
| 缩放 150% | 有内容 | `settings-zoom150-main-closed.png`、`settings-zoom150-settings-appearance.png`、`settings-zoom150-settings-general.png`、`settings-zoom150-settings-terminal.png`、`settings-zoom150-settings-keys.png`、`settings-zoom150-settings-worker.png`、`settings-zoom150-settings-about.png`、`settings-zoom150-main-after.png`、`settings-zoom150-menu-view.png`、`settings-zoom150-newtab-menu.png` | 见「缩放两端」 |
| 设置窗口本身 | 有内容 | `settings-window-nav-hover.png`、`settings-window-nav.png`、`settings-window-head.png`、`settings-window-long-content.png`、`settings-window-long-content-body.png`、`settings-window-long-content-bottom.png`、`settings-window-click-outside.png`、`settings-window-keyboard.png`、`settings-window-focusable.png`、`settings-window-motion.png`、`settings-window-after-esc.png`、`settings-window-reopen.png` | 见 T-03、T-11、T-20、T-24 |

### 设置窗口本身的量测结果

| 项目 | 100% | 85% | 150% |
|---|---|---|---|
| 窗口尺寸与位置 | 720×480，左上角 (420,249) | 612×408，(474,285) | 1080×720，(240,129) |
| 窗口占屏幕（1560×978） | 46% × 49% | 39% × 42% | 69% × 74% |
| 左侧导航宽度 | 168px（占窗口宽 23%） | 143px | 252px |
| 内容区（宽×高） | 552×440 | 469×374 | 828×660 |
| 标题栏高度 | 40px | 34px | 60px |
| 关闭按钮 | 26×26 | 22×22 | 39×39 |

- 导航与内容的比例合适：12 个分区在 150% 下仍然放得下（导航的内容高度和可视高度都是 480px，刚好放满，没有余量），没有出现导航自己滚动的情况。
- 缩放两端：150% 下主界面完整，菜单和「新建页签」菜单都正常，设置各分区都能用，没有控件被挤出窗口。85% 下窗口仍然完整，但说明文字约 8.1px、配色副标题约 7.2px，偏小（T-07）；终端分区内容比可视区高出约 12px，要滚一下才看到最后一行。
- 窗口没有多余的空白边：标题栏、内容区的内边距分别是 16px 和 20px。空的地方来自内容少的分区（T-11）。

## 三、问题清单

每条的写法：位置、现象、为什么是问题、证据、建议、代码位置。优先级：P1 影响使用或理解，应当先改；P2 影响观感与效率；P3 细节打磨。

### P1

**T-01　P1｜操作流程与反馈｜通用 › SSH 服务、SSH 随应用启动**
- 现象：第一，两个开关永远显示同一个状态，关掉「SSH 服务」，「SSH 随应用启动」也变成关闭。第二，服务开着时，说明仍然写「内置 sshd 未运行」：界面读取的是一个叫 `running` 的字段，而主进程的状态接口只返回 `enabled`，没有 `running`。所以这句说明永远是「未运行」，端口一行也永远不会显示「监听中」。
- 为什么是问题：「现在是否在运行」和「是否随应用启动」是两件事，用户没法只关掉其中一个。开关显示「开」，文字却说「未运行」，用户判断不出别人能不能连进这台电脑。
- 证据：`settings-general-toggle-off-win.png`（关掉第一个开关后两个都是关）；`settings-general-remote-on-win.png`（接口返回服务已启用，两个开关为开，说明是「内置 sshd 未运行」）；`settings-zones-zone-general.png`。
- 建议：第一行只显示真实状态（「运行中 · 局域网 · 端口 2222」或「未运行」加原因），不放开关；第二行保留一个「随应用启动」开关。状态文字改读接口实际返回的 `enabled` 字段。
- 代码位置：`src/renderer/src/Settings.tsx:134` 和 `:137`（两个开关都绑定 `cfg.enabled`）；`:127`（读取 `st.running`）；`:133`（提示文字）；`src/main/remote-access.ts:96-108`（状态接口的返回内容，只有 `enabled`，没有 `running`）。

**T-02　P1｜操作流程与反馈｜通用 › SSH 四行**
- 现象：读取状态期间、读取失败、服务已关闭，三种情况的画面完全一样：两个开关都是关，「监听范围」选中「本机」，端口 2222，提示「内置 sshd 未运行」。没有「加载中」，也没有出错说明和重试入口。
- 为什么是问题：出错时界面显示的是一组合乎默认值的状态，看起来像「服务已关闭、仅本机可连」。如果实际设置是「全部」，用户会被误导；用户也不知道该重新打开设置再试。
- 证据：`settings-general-remote-loading-win.png`、`settings-general-remote-error-win.png`、`settings-zones-zone-general.png`。`index.json` 里这三张图的文字逐项相同。
- 建议：读取中把开关置灰并写「正在读取…」；读取失败写「读取 SSH 设置失败」，给「重试」按钮，这时不显示任何开关状态。
- 代码位置：`src/renderer/src/Settings.tsx:121-126`（初始值和出错都是 `null`，界面按空对象显示默认值）。

**T-03　P1｜操作流程与反馈｜整个设置窗口**
- 现象：打开设置后焦点还留在窗口外面（量测时 `document.activeElement` 是 `body`）。导航的 12 项、所有开关、分段选项、7 张配色卡片、关闭按钮都是不可聚焦的 `div`（没有 `tabindex`、没有 `role`）。按 Tab 只能在少数输入框和按钮之间跳，然后焦点跑到窗口后面的主界面上（标签栏「新建」、快速连接输入框、会话搜索），这些元素被遮罩挡住，看不到焦点在哪。窗口容器没有 `role="dialog"`。
- 为什么是问题：只用键盘的人进不了任何分区，也改不了任何开关；焦点跑到被遮住的地方，看起来像焦点丢了。
- 证据：`settings-window-keyboard.png`（逐次按 Tab 的记录）、`settings-window-focusable.png`；`probe.mjs` 量到的结果是「`div[tabindex=null] role=null`」。
- 建议：窗口加 `role="dialog"`、`aria-modal="true"` 和标题；打开时把焦点移到当前分区；导航项、开关、分段选项、配色卡片改用 `button`（或加 `tabIndex=0`、`role`，并响应空格和回车）；Tab 在窗口内循环；关闭后焦点回到打开前的位置。
- 代码位置：`src/renderer/src/Settings.tsx:95`（开关）、`:107`（分段选项）、`:278`（窗口容器）、`:282`（导航项）、`:292`（关闭按钮）；`src/renderer/src/app.css:1396`、`:1458`、`:1490`。

**T-04　P1｜操作流程与反馈｜OHPCD Runner › 状态**
- 现象：「状态」右边的圆点和文字固定是绿色。「不可用」「已停止」「未启用」「状态不可用」都是绿色；读取失败时左边仍写「正在读取状态…」。
- 为什么是问题：绿色表示正常。用户看到「不可用」配绿色圆点，会以为没问题；读取失败时写着「正在读取」，用户会一直等。
- 证据：`settings-runner-unavailable-win.png`（「已配置控制面地址，尚未登记 ● 不可用」，绿色 `rgb(74,222,128)`）；`settings-runner-error-win.png`（「正在读取状态… ● 状态不可用」，绿色）；`settings-runner-loading-win.png`（与出错那张相同）；`settings-runner-stopped.png`、`settings-runner-off.png`。
- 建议：按已有的 `pillOf()` 给出的 `tone` 上色（正常绿、执行中蓝、停止灰、故障红）；读取失败写「读取失败」并给「重试」；不可用时写出原因。
- 代码位置：`src/renderer/src/RunnerSettings.tsx:45`（颜色写死为 `var(--status-success)`）、`:27`（没有数据时显示「正在读取状态…」）；`src/renderer/src/runnerUi.ts:537-545`（读取失败后把状态设成 `null`）、`:554-580`（`pillOf` 已经给出 `tone`，但没有被用上）。

**T-05　P1｜布局与信息层级｜凭证与密钥、插件**
- 现象：两个分区各只有一句 10px 灰字，其余是空白。「凭证与密钥」的内容区 440px 里，句子以下空了 387px（88%）。那句话写「此区展示只读状态」，但没有任何状态；「插件」那句话写「此处提供全局开关」，但没有任何开关，它指向的「插件」面板入口也是隐藏的。
- 为什么是问题：点进来找不到文字里说的东西，像是页面没加载出来。
- 证据：`settings-zones-zone-vault-win.png`、`settings-zones-zone-plugin-win.png`。
- 建议：二选一。补上内容（凭证条数和最近更新时间；插件列表和开关），或者先把这两个分区从导航里去掉，等功能做好再加。文字里不要写还不存在的功能。
- 代码位置：`src/renderer/src/Settings.tsx:393-402`；`src/renderer/src/App.tsx:260`（`HIDDEN_PANELS` 里有 `plugin`）。

**T-06　P1｜颜色与风格｜各分区的小字和未选中项**
- 现象：多处文字与背景的对比度低于 4.5:1（小字的通行要求）。数值取自 `index.json`：
  - 石墨灰：配色卡片副标题 3.36；关于的版本行、架构行 3.36；凭证与密钥、插件那句话 3.36；终端字体行的「推荐」3.36。
  - 经典浅色：关于的版本行、架构行 2.56；凭证那句话 2.56；「推荐」2.02；未选中的分段选项 3.81；Runner 状态的绿字 3.3。
  - 其他深色：One Dark 的说明文字 3.38、未选中的分段选项 2.81；Solarized 4.11 和 3.74；Dracula 未选中的分段选项 4.13；Nord 4.23；午夜蓝的配色副标题 3.29。
- 为什么是问题：这些文字本身就是辅助信息，又小又淡，实际很难看清。
- 证据：`settings-zones-zone-appearance.png`、`settings-zones-zone-about.png`、`settings-zones-zone-vault.png`、`settings-zones-zone-terminal.png`、`settings-schemes-light-about.png`、`settings-schemes-light-vault.png`、`settings-schemes-light-terminal.png`、`settings-schemes-light-general.png`、`settings-schemes-light-worker.png`、`settings-schemes-scheme-onedark.png`、`settings-schemes-scheme-solarized.png`、`settings-schemes-scheme-dracula.png`、`settings-schemes-scheme-nord.png`、`settings-schemes-scheme-midnight.png`。
- 建议：把每种配色里「最淡的一级文字」调到 4.5:1 以上。按公式算，石墨灰的底色 `rgb(32,32,36)` 上，灰色至少要亮到 135 左右（现在是 113）。同时把这些字加大一号（见 T-07）。
- 代码位置：`src/renderer/src/app.css:2489`（配色副标题）、`:1567-1569`（关于的版本行和架构行）、`:1181`（`.sfx-hint`）、`:1450` 和 `:1950`（行说明）、`:1490`（未选中的分段选项）。

### P2

**T-07　P2｜字体与排版｜整个设置窗口**
- 现象：界面的基准字号是 12px，设置窗口里出现了 16、13、11.5、11、10.5、10、9.5、8.5 八种字号。行说明 9.5px，配色副标题 8.5px，快捷键键帽 9.5px，分段选项 10px，导航 10.5px。缩放到 85% 后，行说明约 8.1px，配色副标题约 7.2px。
- 为什么是问题：字小，档位又多，层次反而看不出来。85% 下说明文字难读。
- 证据：`settings-zones-zone-general.png`（`texts` 里是 11.5、9.5、10、11px）、`settings-zones-zone-appearance.png`（8.5px）、`settings-zones-zone-keys-win.png`、`settings-zoom85-settings-terminal.png`。
- 建议：收成四档：分区标题 13px，行标题 12px，说明 11px（最小 10.5px），辅助标签 10.5px。最小不小于 10px。
- 代码位置：`src/renderer/src/app.css:1450`（行说明 9.5px）、`:2489`（配色副标题 8.5px）、`:1533`（键帽 9.5px）、`:1396-1403`（导航 10.5px）、`:1490`（分段选项 10px）；`src/renderer/src/Settings.tsx:176`（更新结果 10px）；`src/renderer/src/RunnerSettings.tsx:44-45`（11px）。

**T-08　P2｜操作流程与反馈｜通用 › 检查更新**
- 现象：结果是按钮右边的一行 10px 灰字。「已是最新 1.0.0」「发现新版本 1.1.0（当前 1.0.0）」「网络不可达」的外观完全相同。结果变长时按钮向左跳了 145px（左缘从 x=1054 移到 909）。发现新版本后没有可点的动作，接口返回的下载地址也没有显示。主进程返回的英文错误（例如 `timeout`）原样显示。
- 为什么是问题：「有新版本」和「检查失败」都是需要用户注意的信息，现在和「已是最新」分不开；按钮跳动后，眼睛要重新找。
- 证据：`settings-general-update-new-win.png`、`settings-general-update-latest.png`、`settings-general-update-fail.png`、`settings-general-update-reject-win.png`（显示 `timeout`）。
- 建议：结果固定放在按钮左边或下一行，不要挤动按钮；发现新版本时用强调色文字，加「查看」或「下载」按钮；失败时用警告色，写中文原因，加「重试」。
- 代码位置：`src/renderer/src/Settings.tsx:161-179`（结果文字在 `:176`）。

**T-09　P2｜各部分之间的一致性｜SSH 默认、Agent、网络、HUE 容器**
- 现象：「主机密钥策略 询问」「新会话使用的 ACP Agent 内置 Echo」、网络的三行数值（100、4、1200ms）、HUE 容器的三行数值，都是写死的内容。它们用的是和可调设置一样的「左标题、右数值」行，没有「只读」的标识，也不说在哪里改。
- 为什么是问题：用户会以为这是设置项，点了没有反应。
- 证据：`settings-zones-zone-ssh-win.png`、`settings-zones-zone-agent-win.png`、`settings-zones-zone-network-win.png`、`settings-zones-zone-hue-win.png`。
- 建议：只读信息改用状态样式（和 Runner 的状态行一致），或者在说明里写明「固定值」或「由某处决定」。不能改的内容不要用设置行的样子。
- 代码位置：`src/renderer/src/Settings.tsx:370`、`:375`、`:380-382`、`:387-389`。

**T-10　P2｜对齐｜OHPCD Runner › 状态**
- 现象：「状态」行左边是标题加两行说明，右边的状态文字按整块垂直居中。结果标题在 y=316，状态文字在 y=329，上下错开约 12px。说明文字随状态的长短变成一行或两行，每张图的换行位置都不一样。
- 为什么是问题：同一行的内容左右对不齐，每换一种状态，版面就变一次。
- 证据：`settings-zones-zone-worker-win.png`（说明两行）、`settings-runner-loading-win.png`、`settings-runner-busy-win.png`。
- 建议：右边的控件和标题的顶边对齐（`Row` 已经有 `top` 参数）。说明文字固定一行，或者固定宽度。
- 代码位置：`src/renderer/src/RunnerSettings.tsx:15`、`:42-47`；`src/renderer/src/app.css:1441`。

**T-11　P2｜布局与信息层级｜设置窗口的尺寸与留白**
- 现象：窗口固定为 720×480。内容少的分区，下方有大片空白：凭证与密钥 88%，Agent 约 78%，网络约 62%，SSH 默认 61%，HUE 容器约 57%，Runner 53%，关于 48%。内容多的终端分区，加了 7 个自定义 Shell 后要滚动（内容高 614px，可视 440px），最下面一行被切掉一半，看不出还能往下滚。
- 为什么是问题：一边空、一边挤。被切掉一半的行容易被认为是到底了。
- 证据：`settings-zones-zone-vault-win.png`、`settings-zones-zone-agent-win.png`、`settings-zones-zone-network-win.png`、`settings-zones-zone-ssh-win.png`、`settings-zones-zone-hue-win.png`、`settings-zones-zone-worker-win.png`、`settings-zones-zone-about-win.png`、`settings-window-long-content.png`、`settings-terminal-shell-many.png`。
- 建议：窗口高度随内容变化（设上下限），或者把内容少的分区合并（例如 Agent、网络、HUE 容器合成一个分区）。内容区加明显的滚动条，或者在底部加渐隐。
- 代码位置：`src/renderer/src/app.css:1370-1372`（窗口尺寸）、`:1436`（内容区滚动）。

**T-12　P2｜各部分之间的一致性｜分区之间**
- 现象：同一个窗口里有五种排法：左标题右控件的行（通用、外观、终端、SSH 默认、Runner）；右边是键帽的列表（快捷键，行距 39px，标题 11px）；单行只读文字（Agent）；居中的一句话（凭证与密钥、插件）；居中的关于块。按钮有两种尺寸：「立即检查」66×26、11px 字，Runner 的两个按钮高 24px、10px 字。说明文字有两种灰色：行说明是 `rgb(161,161,170)`，凭证、插件、关于的说明是 `rgb(113,113,122)`。
- 为什么是问题：每换一个分区，像换了一个应用。
- 证据：`settings-zones-zone-general-win.png`、`settings-zones-zone-keys-win.png`、`settings-zones-zone-agent-win.png`、`settings-zones-zone-worker-win.png`、`settings-zones-zone-vault-win.png`。
- 建议：定一套行模板（标题、说明、控件）和一种按钮尺寸，所有分区都用它。说明文字统一成一种颜色。
- 代码位置：`src/renderer/src/app.css:81`（`.dlg-btn`）、`:2261`（`.dbx-btn`）、`:1450` 和 `:1950`（行说明）、`:1181`（`.sfx-hint`）、`:1524`（快捷键行）。

**T-13　P2｜操作流程与反馈｜快捷键**
- 现象：列表是写死的 9 条，不能修改。应用实际响应的组合键里，还有 Ctrl+Shift+C、Ctrl+Shift+V（复制、粘贴）、Ctrl+Shift+P（命令面板）、Ctrl+Alt+1、Ctrl+Alt+4（窗格布局）没有列出。键帽画成带底色的小方块，看起来像可以点的按钮。
- 为什么是问题：用户会以为快捷键只有这 9 条，其余的找不到；想改也改不了。
- 证据：`settings-zones-zone-keys-win.png`；`src/renderer/src/App.tsx:969-988` 里处理的组合键多于列表。
- 建议：列表从处理快捷键的同一份数据生成。暂时不支持自定义，就在列表上方写一句「快捷键暂不支持自定义」。键帽改成纯文字样式。
- 代码位置：`src/renderer/src/Settings.tsx:113-117`（写死的列表）、`:352-361`；`src/renderer/src/App.tsx:969-988`。

**T-14　P2｜操作流程与反馈｜终端 › 默认 Shell**
- 现象：输入一个不存在的路径（截图里用的是 `/not/a/real/shell`）也能添加，还能选中，没有校验。输入框的占位文字被截断成「输入 Shell 路径（如 /usr/bi」。「删除」点一下就删，没有确认。「添加」按钮高 28px，「删除」按钮高 26px，在同一列里不齐。
- 为什么是问题：选了一个不存在的 Shell，新建的页签会启动失败，而这是用户在设置里选的。
- 证据：`settings-terminal-shell-invalid.png`、`settings-terminal-shell-picker-empty.png`、`settings-terminal-shell-deleted.png`、`settings-zones-zone-terminal-win.png`。
- 建议：添加时检查文件是否存在，不存在就提示；加宽输入框，或者缩短占位文字；删除前确认，或者支持撤销；两个按钮一样高。
- 代码位置：`src/renderer/src/Settings.tsx:187-254`（`:242` 删除按钮、`:246` 占位文字、`:248` 添加按钮）。

**T-15　P2｜操作流程与反馈｜密钥管理面板**
- 现象：第一，点「公钥」后显示「✓ 公钥已复制」，但写进剪贴板的是 `[object Object]`。读取失败时（接口返回 `ok: false`）也照样显示已复制。第二，读取列表失败时，显示的是「无密钥——点上方「生成密钥」创建 Ed25519」，和真的没有密钥时一样。第三，「生成中…」用的是红色，和出错的颜色相同。
- 为什么是问题：复制出来的内容不能用，界面却提示成功；出错被说成「没有」，用户会去重复生成。
- 证据：`settings-keys-copy-pub.png`（`index.json` 的备注里记着剪贴板内容是 `[object Object]`）、`settings-keys-error.png`、`settings-keys-empty.png`、`settings-keys-gen-running-panel.png`。
- 建议：复制接口返回结果里的 `line` 字段；`ok` 为假时显示原因；读取列表失败时写「读取密钥失败」并给「重试」；「生成中」用中性色。
- 代码位置：`src/renderer/src/KeysPanel.tsx:31-37`（`:33` 把整个返回值转成字符串，没有判断 `ok`）、`:16`（读取失败时把列表设成空）、`:52`（按是否以 ✓ 开头决定颜色）；`src/main/keys.ts:176-185`（接口返回 `{ ok, line, error }`）；`src/preload/index.ts:247`。
- 说明：这个面板的入口目前被隐藏，用户进不来，所以记为 P2。如果恢复入口，第一条应当按 P1 处理。

**T-16　P2｜操作流程与反馈｜关于**
- 现象：版本号读取中和读取失败时，画面相同，都只剩「React Shell v4」，没有版本号，也没有失败说明。
- 为什么是问题：用户不知道自己用的是哪个版本，也分不清是读取失败，还是本来就不显示。
- 证据：`settings-about-version-loading-win.png`、`settings-about-version-error-win.png`（两张图的文字完全相同）、`settings-about-version-ok-win.png`。
- 建议：读取中显示「正在读取版本…」；失败时显示「无法读取版本号」。文字改成「版本 1.0.0」。
- 代码位置：`src/renderer/src/Settings.tsx:151-157`。

**T-17　P2｜布局与信息层级｜外观 › 配色**
- 现象：配色网格没有标题，上下都没有间距，直接贴在「界面缩放」行和「界面字体」行之间。7 张卡片排成两列，第 7 张「经典浅色」单独留在左下角。石墨灰卡片上的前两个色点几乎看不见：色点是 `rgb(24,24,27)` 和 `rgb(32,32,36)`，卡片底色也是 `rgb(32,32,36)`，第二个色点和底色完全一样。「界面字体」只有一个选项「系统字体」，画成选中的胶囊，像按钮，点了没有反应。
- 为什么是问题：网格看起来像缩放选项的一部分；单独一张卡片像没排完；单选项的控件让人想点。
- 证据：`settings-zones-zone-appearance-win.png`、`settings-zones-schemes-grid.png`；`probe.mjs` 量到网格的上、下外边距都是 0。
- 建议：给网格加小标题「配色」，和上下行留出间距；卡片排成一行 4 张、一行 3 张，或者改成横向滑动；色点加 1px 描边；「界面字体」只有一种选择时，改成普通文字。
- 代码位置：`src/renderer/src/Settings.tsx:311-324`；`src/renderer/src/app.css:2489` 附近的配色网格样式。

**T-18　P2｜颜色与风格｜分段控件与开关的选中状态**
- 现象：石墨灰下，分段控件选中项的底色是 `rgb(32,32,36)`，轨道是 `rgb(38,38,43)`，两者只差约 1.08:1。选没选中，主要靠文字是不是加粗变白。开关打开时，轨道是 `rgb(161,161,170)`，圆钮是白色，圆钮和轨道只差约 2.57:1，看起来像没开；关闭时是白色圆钮压在深色轨道上，反而更醒目。经典浅色下是白色胶囊压在浅灰轨道上，相对清楚。
- 为什么是问题：一眼看不出哪个选项是当前值，也看不出开关是开还是关。
- 证据：`settings-zones-zone-general-win.png`、`settings-schemes-light-general-win.png`；`probe.mjs` 量到的颜色。
- 建议：深色配色下，选中项用更亮的底色，或者把轨道压暗；开关打开时轨道用强调色，圆钮保持白色，圆钮和轨道的对比度不低于 3:1。
- 代码位置：`src/renderer/src/app.css:1469-1470`（开关打开）、`:1497`（分段选项选中）。

**T-19　P2｜操作流程与反馈｜OHPCD Runner 的状态文字**
- 现象：第一，这台设备上用不了，或者还没有登记时，只写「已配置控制面地址，尚未登记」。接口返回的原因（例如系统不允许运行）没有显示出来，用户不知道该去改地址，还是该等。第二，没有配置控制面地址时，右边显示「启动中」，实际是还没有配置。第三，「最近一次运行」只显示时分秒，没有日期，前一天发生的运行看起来像是今天的。
- 为什么是问题：用户不知道该去改地址，还是该等；隔了一天以上的运行记录，看起来像是今天的。
- 证据：`settings-runner-unavailable-win.png`（接口带着原因返回，界面只有「尚未登记」）、`settings-runner-unconfigured.png`、`settings-runner-ok-win.png`、`settings-runner-busy-win.png`（最近一次运行是前一天的时间）。
- 建议：把原因写出来（「连不上控制面地址」「尚未登记」「系统不允许运行」）；没有配置时显示「未配置」；不是当天的记录加上日期。
- 代码位置：`src/renderer/src/RunnerSettings.tsx:26-34`（状态文字）、`:59-64`（最近一次运行）；`src/renderer/src/runnerUi.ts:220-222`（时间格式）、`:554-580`（`pillOf`）。

### P3

**T-20　P3｜颜色与风格｜左侧导航**
- 现象：鼠标悬停的分区和当前分区的底色完全相同，都是 `rgb(38,38,43)`，只有字重不同（400 和 500）。导航项和分段选项没有过渡时间（0 秒），开关有 0.15 秒。
- 为什么是问题：鼠标扫过时，容易把悬停的分区当成当前分区。过渡时间不统一，动起来的感觉不一致。
- 证据：`settings-window-nav-hover.png`、`settings-window-nav.png`、`settings-window-motion.png`。
- 建议：当前分区加左侧指示条，或者用更亮的底色；悬停用更淡的底色；过渡时间统一为 0.1 到 0.15 秒。
- 代码位置：`src/renderer/src/app.css:1396-1410`、`:1490-1500`。

**T-21　P3｜留白与间距｜行与行之间**
- 现象：带说明的行高 50px，不带说明的行高 37px；快捷键列表的行距是 39px；终端分区里各行的高度在 41 到 52px 之间。
- 为什么是问题：行距忽大忽小，页面显得不整齐。
- 证据：`settings-zones-zone-general.png`（行标题在 y=316、366、416）、`settings-zones-zone-network.png`（y=316、366、403）、`settings-zones-zone-keys.png`（y=318、357、396）。
- 建议：行高由固定的模板决定（标题加可选的说明），行与行之间留固定的 4 到 8px。
- 代码位置：`src/renderer/src/app.css:1441`（`.set-row`）、`:1524`（快捷键行）。

**T-22　P3｜对齐｜标题与内容、终端分区的按钮**
- 现象：分区标题的左缘在 x=604，行标题的左缘在 x=608，差 4px。终端分区里「添加」按钮高 28px，「删除」按钮高 26px。
- 为什么是问题：差别很小，但标题和内容的左边线对不齐，细看能发现。
- 证据：`settings-window-head.png`、`settings-zones-zone-terminal-win.png`；`probe.mjs` 量到的坐标。
- 建议：标题栏和内容区用相同的左右内边距；两个按钮一样高。
- 代码位置：`src/renderer/src/app.css:1423`（标题栏内边距）和 `:1436`（内容区内边距）；`src/renderer/src/Settings.tsx:242`、`:248`。

**T-23　P3｜布局与信息层级｜关于**
- 现象：内容块偏上：应用名称距离内容区顶部 88px，内容块下方空着 211px。没有「检查更新」的入口，没有链接，也没有版权信息。
- 为什么是问题：下半截空白比上半截多一倍多，版面不平衡。想看有没有新版本，要回到通用去找。
- 证据：`settings-zones-zone-about-win.png`；`probe.mjs` 量到的位置。
- 建议：关于块垂直居中；加一个「检查更新」按钮，和通用里的同一个动作。
- 代码位置：`src/renderer/src/Settings.tsx:403-411`；`src/renderer/src/app.css:1547`。

**T-24　P3｜操作流程与反馈｜打开与关闭**
- 现象：每次打开都停在「外观」，不是上次看的分区，也不是第一项。点窗口外面的遮罩不会关闭窗口。窗口里没有「恢复默认」。
- 为什么是问题：想连续调整两个分区时，每次都要重新找。改乱了以后只能一项一项改回去。
- 证据：`settings-window-reopen.png`、`settings-window-click-outside.png`、`settings-window-after-esc.png`。
- 建议：记住上次的分区，或者停在第一项；加一个「恢复默认」按钮。点遮罩是否关闭，可以保持现状，但在关闭按钮的提示里写明「Esc」。
- 代码位置：`src/renderer/src/Settings.tsx:261`（默认分区）、`:277`（遮罩）。

**T-25　P3｜操作流程与反馈｜端口设置**
- 现象：「SSH 端口」改成 2200 以后，只有行说明里的小字变成「当前 2200」，没有别的反馈。「SSH 默认 › 默认端口」只能选 22、2222、36000 三个值，不能填写别的端口。
- 为什么是问题：改了端口不知道有没有保存；需要用其他端口的用户选不了。
- 证据：`settings-general-port-changed.png`、`settings-zones-zone-ssh-win.png`。
- 建议：端口保存后给一句短暂的提示（「已保存」）；默认端口允许输入数字。
- 代码位置：`src/renderer/src/Settings.tsx:142-144`、`:362-372`。

## 四、文案问题

| 原文 | 位置 | 问题 | 建议改法 |
|---|---|---|---|
| 内置 sshd 未运行 | 通用 › SSH 服务 | 术语不一致（sshd 与 SSH 混用）；可以和开关状态矛盾 | SSH 服务未运行 |
| 内置 sshd 运行中（外部可 ssh 连入使用 shell） | 通用 › SSH 服务 | 啰嗦；术语混用 | SSH 服务运行中，局域网内的设备可以连入 |
| 应用启动时自动开启 SSH 服务（公钥认证，无密码通道） | 通用 › SSH 随应用启动 | 「无密码通道」说不清 | 打开北辰终端时自动启动 SSH 服务（只允许密钥登录） |
| local=仅本机 · lan=局域网 · all=全部 | 通用 › SSH 监听范围 | 把内部取值写给了用户 | 删掉（三个选项已经写明），或改成「选择哪些设备可以连入」 |
| 当前 2222 | 通用 › SSH 端口 | 和右边的输入框重复 | 外部连入时使用的端口 |
| 关闭标签前确认 | 通用 | 术语不一致，界面其他地方叫「页签」 | 关闭页签前确认 |
| 向发布渠道查询新版本 | 通用 › 检查更新 | 「发布渠道」说不清 | 查看是否有新版本 |
| timeout | 通用 › 检查更新失败 | 中英混排，没有说明 | 连接超时，请稍后重试 |
| UI 控件整体缩放（与终端字号互不影响） | 外观 › 界面缩放 | 「UI」口语化 | 调整界面文字和控件的大小（不影响终端字号） |
| 界面字体 / 全局 UI 文字 / 系统字体 | 外观 | 只有一个选项；口语化 | 没有别的选择时，写成一行说明 |
| Shell 等宽字体（JetBrains Mono 内置） | 外观 › 终端字体 | 术语堆在一起 | 终端字体 |
| 回滚行数 / 终端缓冲区大小 | 终端 | 同一行里两个叫法 | 可回看的行数 |
| 响铃 / BEL 字符触发提示音 | 终端 | BEL 是内部术语 | 终端收到响铃信号时播放提示音 |
| 新终端标签使用的解释器，随时可切换 | 终端 › 默认 Shell | 「标签」应为「页签」；「解释器」和标题里的 Shell 不一致 | 新建页签时使用的 Shell |
| 输入 Shell 路径（如 /usr/bin/xxx） | 终端 › 自定义 Shell | 占位文字显示不全 | Shell 路径，如 /bin/zsh |
| 内嵌的 OHPCD Runner，状态、输出、事件与日志见 Runner 页签 | OHPCD Runner › 状态 | 啰嗦；仓库文档里叫「Runner 页面」，这里叫「页签」 | 内嵌的 Runner，详情见 Runner 页面 |
| 已登记到控制面 · 工位编号 w_01exam | OHPCD Runner › 状态 | 「工位编号」偏长。用词与 Runner 的文档一致（应用仓库自己的中文文档写「控制端」，汇总时已核对，要改的是文档） | 已登记到控制面 · 工位 w_01exam |
| 正在读取状态… | OHPCD Runner › 状态 | 读取失败时也显示这句 | 只在读取中显示；失败时写「读取失败」 |
| 打开 Runner 页签，查看当前作业、输出、事件、日志与设置 | OHPCD Runner › 工作台 | 啰嗦 | 在 Runner 页面查看任务、输出与日志 |
| 内置 Echo | Agent | 说不清是什么 | 内置演示 Agent（Echo） |
| 凭证保管库加密存储 SSH 密码 / 私钥 / Token。管理与轮换入口将在凭证页开放，此区展示只读状态。 | 凭证与密钥 | 写了还不存在的功能；「轮换」是术语；菜单里叫「凭证保管库」，这里叫「凭证与密钥」 | 凭证在「凭证保管库」中加密保存 |
| 插件的启用/禁用与命令面板入口在右侧「插件」面板中操作，此处提供全局开关。 | 插件 | 写了不存在的开关 | 功能做好前先删掉 |
| v1.0.0 · React Shell v4 | 关于 | 开发用语 | 版本 1.0.0 |
| HarmonyOS PC · ArkWeb + Electron 侧载架构 | 关于 | 开发用语 | 适用于 HarmonyOS PC |
| 无密钥——点上方「生成密钥」创建 Ed25519 | 密钥管理面板 | 口语化 | 还没有密钥。点「生成密钥」创建 |
| Ed25519 生成（推荐） | 密钥管理面板（禁用输入框里的占位文字） | 看起来像可以输入的内容 | 改成按钮旁边的文字说明 |
| 快速连接未带端口时使用 | SSH 默认 › 默认端口 | 「未带」口语化 | 快速连接没有填端口时使用 |

中英文之间的空格通篇一致，没有发现问题。「PolarisTerm — AI 时代的全协议终端」「Atom/VS Code 暖灰」等简洁清楚，建议保留。

## 五、没能截到的状态与原因

1. Agent、网络、HUE 容器、SSH 默认、快捷键五个分区的「加载中、没有内容、出错」：这五个分区的内容是写在源码里的，不调用接口，所以没有这三种状态（以源码为准）。
2. 已知主机列表：应用里没有这个界面。`preload` 里有 `khList`、`khDelete` 两个接口（`src/preload/index.ts:486-487`），但界面代码里没有任何地方调用它们。设置中心里和它有关的只有「SSH 默认 › 主机密钥策略」这一行写死的文字。
3. 「远程被控」面板（`RemoteAccessPanel.tsx`，和通用里的 SSH 服务共用同一个状态接口）：源码里没有任何地方打开它，用户进不去，所以没有截图。这个面板把状态对象原样显示成一行 JSON 文字（`RemoteAccessPanel.tsx:61`），以后如果启用，需要重做。
4. 密钥管理面板和插件面板的进入过程：两个面板的入口都被隐藏了（`App.tsx:260`）。截图是通过页面内部状态直接打开面板得到的，没有「从菜单点进来」的过程截图。
5. 凭证保管库列表、Agent 状态与自检、插件列表：设置中心没有调用这些接口的界面，没有可截的内容。
6. 系统级的提示：剪贴板权限提示、文件选择框、系统通知，不在网页截图范围内。
7. 滚动条：截图用的浏览器不显示滚动条。「长内容能否看出可以滚动」没法用截图判断，只给出了内容高度和可视高度（614px 对 440px）。
8. 缩放 85% 和 150% 各截了 5 到 7 个分区，其余分区没有截。窗口尺寸随缩放等比变化，结论相同。
9. Runner 工作台里的「Runner 设置」视图：属于 Runner 工作台区域，不在这次范围内。
10. 真机上的字体渲染：截图用的是桌面版 Chromium，鸿蒙上的字体和渲染方式不同。字号和对比度的结论需要在真机上复核。

## 六、对审视范围的补充

- 进入设置的入口有四个：「视图 › 设置」、快捷键 Ctrl+,、「帮助 › 快捷键」、「帮助 › 关于」，另外「会话 › 凭证保管库」会跳到「凭证与密钥」分区。菜单项的名称和分区名称不一致的地方已经列在第四节。
- 密钥管理面板和「凭证与密钥」分区是两处东西：面板里有真实的密钥列表和「生成密钥」，分区里只有一句话。建议把两者合成一处，面板里的内容放进分区。
- 「凭证与密钥」分区的名字和菜单里的「凭证保管库」指的是同一件事，建议统一成一个名称。
- Agent、网络、HUE 容器三个分区现在只有只读内容，和「快捷键」一样更像说明页。做设计稿时，建议先定下「可调设置」「只读信息」「说明文字」三种行的样子。

## 七、给汇总者的说明

**替身数据的假设**
- 设置项用的是源码里的默认值；界面缩放 100%，配色石墨灰。
- SSH 状态的替身数据与主进程的状态接口同形（`enabled: true`、局域网、端口 2222，以及一份示例的已授权密钥），没有 `running` 字段。这是按源码 `src/main/remote-access.ts:96-108` 的返回内容做的，所以 T-01 的画面和真机一致。
- Runner 状态、检查更新结果、密钥列表都是示例值（工位编号 `w_01exam`、版本 1.0.0 和 1.1.0、示例指纹），不包含真实地址、账号或密钥。
- 「检查更新」的出错截图，一张用的是替身直接拒绝（显示「网络不可达」），一张模拟主进程返回英文错误（显示 `timeout`）。真机上主进程返回的错误文字可能不同。

**需要真机确认的结论**
- 窗口在小屏幕上的样子：截图环境的界面尺寸固定为 1560×978，设置窗口只按这个尺寸量过。屏幕更矮时，左侧导航（内容高 480px）可能需要滚动，内容区也会变矮。
- T-15 的「`[object Object]`」：已经对照源码，接口返回的是对象（`src/main/keys.ts:176-185`），界面把整个对象转成字符串，真机上也会这样。
- T-01 的画面在真机上的表现：源码已经核对（界面读 `running`，主进程不返回这个字段），真机上只需要看一眼提示文字是否确实是「未运行」。
- T-06 的对比度、T-07 的字号：和鸿蒙上的字体渲染有关。
- T-03 的 Tab 顺序：鸿蒙上的 Tab 键行为需要实测。

**需要公共截图环境补充的**
- 打开被隐藏面板的常规办法（例如提供一个和 `pt-goto-zone` 类似的事件）。现在只能通过页面内部状态打开，场景脚本写起来很绕。
- 显示滚动条的选项，用来判断长内容能不能看出可以滚动。
- 自动记录 Tab 顺序和焦点位置的辅助函数。现在是手动逐次按 Tab 再截图。

**文件说明**
- 场景文件：`harness/areas/settings/sets.mjs`（12 个场景）。
- 辅助脚本：`harness/areas/settings/list.mjs`（列截图清单）、`texts.mjs`（读某张图里量到的文字样式）、`probe.mjs`（量设置窗口里的对齐和颜色，只量不截图）。
- `shots/settings-01`、`shots/settings-02` 是试拍目录，可以删除。
