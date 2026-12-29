# Runner 工作台与 Runner 的设置：界面审视

- 审视时间：2026-12-20 19:22（取自本机时钟；主一批截图拍摄于同日 17:41–17:47，补拍于 19:20）
- 截图目录（没有带进仓库）：`runner-174131/`（189 张，主一批；文件名都是 `runner-<组>-<名字>.png`）；补拍在 `runner-1920-proof/`（7 张，读取失败的前后对照与加载完成那一帧）
- 涉及的组件：`RunnerWorkspace.tsx`（配 `runnerUi.ts`、`runnerJob.ts`、`runner.css`）、`RunnerSettingsPanel.tsx`、`RunnerModal.tsx`、`RunnerConfirm.tsx`、`RunnerLocations.tsx`、设置中心的 `RunnerSettings.tsx`、`App.tsx` 里的页签圆点、「！」标记与状态栏「Runner …」一段
- 截图里的地址、路径、工位名都是示例值（`ci.example.com`、`/home/developer/…`、`polaris-1897`），没有真实的地址、账号、口令、令牌 <!-- scan-allow -->

## 一、结论

Runner 工作台的结构是清楚的：顶栏写明状态，下面是作业条、提示条、四个视图页签、输出区和右侧栏。问题不在骨架，在于三处：

1. **状态与反馈没有讲清楚。** 读取失败时画面与加载中一模一样；上一次运行的记录读不到时输出区永远写「正在读取输出…」；「等待重启」只有一个红色标签；并发大于 1 时第二个任务看起来像坏了一次运行。这四种情况用户都会误判。
2. **文字太小、太淡。** 这一批截图里出现了 13 种字号，几乎全部不超过 12.5px；状态栏的 Runner 一段只有 8.5px；大量说明文字的对比度只有 3.3–4.0:1（要求 4.5:1）。
3. **设置视图没有用好宽度。** 表单固定 720px 靠左放，右边空出 280–620px；开关与它的名称相隔约 450px；只读的「位置」混在表单末尾，右栏又重复一遍。

共 20 条问题：P1 六条，P2 十条，P3 四条。

### 现在的信息层级（打开 Runner 页签先看到什么）

从上到下、从大到小：

| 顺序 | 位置 | 内容 | 实际分量 |
|---|---|---|---|
| 1 | 顶栏 | 大标题「Runner」+ 12px 的状态标签 + 11.5px 的等宽字副标题 | 标题最醒目，状态反而小 |
| 2 | 作业条 | 上一次或当前作业的名字、编号、结论、用时 | 一行，信息合适 |
| 3 | 提示条 | 同一时间只显示一条（按严重程度排） | 需要用户处理的状态（等票据、票据无效、清理未完成）在这里，做得好 |
| 4 | 视图页签 | 输出、事件、日志、设置 | 12.5px |
| 5 | 输出区 | 占面积最大；等待任务时只有一句「任务输出将显示在这里」 | 多数时间是空的 |
| 6 | 右侧栏 | 固定 304px：当前作业、步骤、工位、位置 | 工位与位置是不变的信息，却常驻 |
| 7 | 底部信息条 | 版本、上次事件、重启次数、最近退出、自检，以及「复制诊断」「打开日志目录」 | 全部 11px，挤在左下和右下 |

被挤到不显眼位置的东西：

- **状态的原因和下一步。**「等待重启」「启动中」「登记中」没有说明；读取失败时没有出错提示。
- **操作的回执。** 点「启动」「停止」「重启」后的结果写在左下角，离按钮约 1400px。
- **诊断入口。**「复制诊断」「打开日志目录」是底部信息条里 11px 的文字链接。
- **保存的结果。** 设置视图的保存栏在最下面一行，12px。
- **设置表单本身。** 被右栏挤到 720px，「运行」「位置」两节在首屏之外。

### 最需要重做的三处

1. **状态区。** 把「顶栏的状态标签 + 提示条 + 底部的回执」合成一个固定的状态区：一句现状、一句原因、下一步的操作（含倒计时，例如「12 秒后重试」）。读取失败、记录缺失、等待重启三种状态各自要有明确的文字和按钮；操作的回执出现在被点的按钮旁边。
2. **作业区。** 作业条、右栏、最近运行、输出区按「同时在跑几个任务」来设计：并发时列出每个任务；去掉「工作流 —」这类占位行；作业结束后不再叫「当前作业」；工位与位置移出常驻的右栏；打开设置视图时表单占满宽度。
3. **字号与颜色。** 定 4–5 级字号（建议正文 13px、次要 12px、最小 11px，状态栏不小于 11px）；次要文字的颜色调到对比度不低于 4.5:1；事件视图改成完整的中文句子。

## 二、覆盖清单

带 `*` 的是从整页截图上裁下来的局部（裁切图不带文字记录，状态是看图确认的）。除「五、没能截到的状态与原因」里列出的几帧外，每张都拍到了要说明的状态。

| 界面块 | 状态 | 截图文件名 | 说明 |
|---|---|---|---|
| 工作台 | 加载中 | `runner-load-loading.png`、`runner-load-loading-head.png`；补拍 `runner-1920-proof/runner-loaded-loading.png` | 现状还没有返回 |
| 工作台 | 现状返回之后 | 补拍 `runner-1920-proof/runner-loaded-done.png` | 等待任务（主一批的 `runner-load-loaded.png` 没拍到，见第五节） |
| 工作台 | 读取现状出错 | `runner-error-error.png`、`runner-error-stage.png`、`runner-error-head.png`；补拍 `runner-1920-proof/runner-proof-before.png`、`runner-proof-after.png`、`runner-proof-after-head.png`、`runner-proof-after-foot.png`、`runner-proof-recovered.png` | 补拍的三帧依次是：读取正常（等待任务）→ 读取失败 6.5 秒后 → 读取恢复，见 R-01 |
| 工作台 | 等待任务（没有作业） | `runner-idle-idle.png`、`runner-idle-idle-head.png`、`runner-idle-idle-foot.png` | 输出区只有一句占位 |
| 工作台 | 事件视图 | `runner-idle-idle-events.png`、`runner-idle-events-rich.png`、`runner-idle-idle-events-rows.png` | 事件多的时候 |
| 工作台 | 日志视图 | `runner-idle-idle-log.png`、`runner-idle-idle-log-lines.png` | |
| 工作台 | 最近运行 | `runner-idle-idle-recent.png`、`runner-idle-idle-recent-crop.png` | 收起与展开 |
| 工作台 | 「更多」菜单 | `runner-idle-more-menu.png`、`runner-idle-more-menu-crop.png` | 裁切图只截到了「⋯」按钮，内容看整页那张 |
| 工作台 | 这台设备上用不了 | `runner-states-unavail.png`、`runner-states-unavail-selfcheck.png`、`runner-states-unavail-stage.png` | 内嵌的 Runner 不在安装包里；自检未通过 |
| 工作台 | 还没有配置 | `runner-states-unconfigured.png`、`runner-states-unconfigured-toolbar.png` | 停在设置视图 |
| 工作台 | 没有启用 | `runner-states-off.png`、`runner-states-off-stage.png`、`runner-states-off-after-config.png` | 保存配置之后 |
| 工作台 | 已停止 | `runner-states-stopped.png`、`runner-states-stopped-stage.png`、`runner-states-stopped-remembered.png` | 含记得上次是停止的 |
| 工作台 | 启动中、登记中 | `runner-states-starting-head.png`、`runner-states-registering-head.png` | |
| 工作台 | 等待重启 | `runner-states-backoff.png`、`runner-states-backoff-head.png` | |
| 工作台 | 多次无响应，已停止 | `runner-states-hang-stopped.png`、`runner-states-hang-stopped-stage.png` | |
| 工作台 | 配置错误、启动出错 | `runner-states-cfgerr.png`、`runner-states-cfgerr-notice.png`、`runner-states-spawn-error-notice.png` | |
| 工作台 | 等待票据、票据无效 | `runner-states-wait-ticket.png`、`runner-states-wait-ticket-notice.png`、`runner-states-wait-ticket-reason.png`、`runner-states-wait-ticket-reason-notice.png`、`runner-states-rejected-ticket.png`、`runner-states-rejected-notice.png`、`runner-states-rejected-head.png` | |
| 工作台 | 操作后的回执 | `runner-states-flash-started.png`、`runner-job-flash-stopped.png`、`runner-job-flash-diag.png`、`runner-edge-op-busy.png` | 含操作进行中 |
| 工作台 | 上一次运行的记录没有了 | `runner-states-record-missing.png`、`runner-states-record-missing-stage.png` | |
| 执行任务 | 执行中 | `runner-job-busy.png`、`runner-job-busy-head.png`、`runner-job-busy-jobbar.png`、`runner-job-busy-side.png`、`runner-job-busy-toolbar.png`、`runner-job-busy-foot.png`、`runner-job-busy-out.png` | |
| 执行任务 | 输出搜索、回到最新、新内容、收起右栏 | `runner-job-busy-search.png`、`runner-job-busy-searchbox.png`、`runner-job-busy-tobottom.png`、`runner-job-busy-newcontent.png`、`runner-job-busy-noside.png` | |
| 执行任务 | 执行中的事件与最近运行 | `runner-job-busy-events.png`、`runner-job-busy-recent.png`、`runner-job-busy-recent-crop.png` | |
| 执行任务 | 在最近运行里选一次 | `runner-job-busy-picked.png`、`runner-job-busy-picked-jobbar.png` | |
| 上一次运行失败 | | `runner-job-fail.png`、`runner-job-fail-notice.png`、`runner-job-fail-jobbar.png`、`runner-job-fail-side.png`、`runner-job-fail-out.png`、`runner-job-fail-locate.png` | |
| 连不上控制面 | | `runner-job-unreachable.png`、`runner-job-unreachable-notice.png`、`runner-job-unreachable-head.png` | 提示条是一整行长文字 |
| 没有响应 | | `runner-job-unresponsive.png`、`runner-job-unresponsive-notice.png`、`runner-job-unresponsive-waiting.png` | |
| 清理未完成 | | `runner-job-cleanup.png`、`runner-job-cleanup-notice.png`、`runner-job-cleanup-side.png`、`runner-edge-setaside-side.png` | |
| 输出被截断 | | `runner-job-truncated.png` | |
| GitHub 来源 | 没有登记、等待作业、执行作业中 | `runner-github-gh-unregistered.png`、`runner-github-gh-unregistered-head.png`、`runner-github-gh-idle.png`、`runner-github-gh-idle-head.png`、`runner-github-gh-busy.png`、`runner-github-gh-busy-head.png`、`runner-github-gh-busy-jobbar.png`、`runner-github-gh-busy-side.png` | |
| GitHub 来源 | 菜单、事件 | `runner-github-gh-more-menu.png`、`runner-github-gh-events.png` | |
| GitHub 来源 | 连不上 GitHub、登记失效、作业失败 | `runner-github-gh-unreachable.png`、`runner-github-gh-unreachable-notice.png`、`runner-github-gh-reregister.png`、`runner-github-gh-reregister-notice.png`、`runner-github-gh-fail.png`、`runner-github-gh-fail-notice.png`、`runner-github-gh-fail-jobbar.png` | |
| 窄窗口 | 右栏变成浮层 | `runner-narrow-narrow.png`、`runner-narrow-narrow-drawer.png`、`runner-narrow-narrow-drawer-crop.png` | |
| 设置 | 控制面表单 | `runner-settings-form.png`、`runner-settings-form-top.png`、`runner-settings-form-foot.png` | |
| 设置 | 明文连接的提示 | `runner-settings-http-blocked.png`、`runner-settings-http-allowed.png` | |
| 设置 | 填写不合要求 | `runner-settings-invalid.png`、`runner-settings-invalid-top.png`、`runner-settings-invalid-foot.png` | |
| 设置 | 放弃更改、有未保存的更改 | `runner-settings-discarded.png`、`runner-settings-dirty.png`、`runner-settings-dirty-toolbar.png`、`runner-settings-dirty-foot.png` | |
| 设置 | 保存中、已保存、保存失败 | `runner-settings-saving.png`、`runner-settings-saving-full.png`、`runner-settings-saved.png`、`runner-settings-save-error.png`、`runner-settings-save-error-foot.png` | |
| 设置 | 更换控制面的确认 | `runner-settings-confirm.png`、`runner-settings-confirm-crop.png`、`runner-settings-confirm-cancelled.png`、`runner-settings-confirm-ok.png` | |
| 设置 | 录入票据的对话框 | `runner-settings-ticket-dialog.png`、`runner-settings-ticket-error.png`、`runner-settings-ticket-error-crop.png`、`runner-settings-ticket-done.png` | |
| 设置 | 关闭页签前的确认 | `runner-settings-close-confirm.png`、`runner-settings-close-confirm-crop.png` | |
| 设置 | 等待票据、票据无效时的「注册票据」一行 | `runner-ticket-rows-wait-settings.png`、`runner-ticket-rows-wait-row.png`、`runner-ticket-rows-rejected-settings.png`、`runner-ticket-rows-rejected-row.png` | |
| 设置 | 位置一节 | `runner-ticket-rows-locations.png`、`runner-ticket-rows-locations-crop.png` | |
| 设置 | GitHub 表单与登记对话框 | `runner-gh-settings-gh-form.png`、`runner-gh-settings-gh-form-crop.png`、`runner-gh-settings-gh-dialog.png`、`runner-gh-settings-gh-dialog-error.png`、`runner-gh-settings-gh-dialog-error-crop.png` | |
| 设置 | 已登记、移除登记 | `runner-gh-settings-gh-registered.png`、`runner-gh-settings-gh-registered-crop.png`、`runner-gh-settings-gh-forget-armed.png`、`runner-gh-settings-gh-forgotten.png` | |
| 设置中心 | 「OHPCD Runner」分区 | `runner-zone-zone-idle.png`、`runner-zone-zone-idle-crop.png`、`runner-zone-zone-busy.png`、`runner-zone-zone-gh.png`、`runner-zone-zone-unavail.png`、`runner-zone-zone-open-settings.png`、`runner-zone-zone-open-ws.png` | |
| 页签与状态栏 | 执行中、没有响应、失败、等票据、没有启用 | `runner-badges-tabbar-busy.png`、`runner-badges-statusbar-busy.png`、`runner-badges-tabbar-danger.png`、`runner-badges-statusbar-danger.png`、`runner-badges-tabbar-failed.png`、`runner-badges-tabbar-wait.png`、`runner-badges-statusbar-wait.png`、`runner-badges-tabbar-off.png`、`runner-badges-statusbar-off.png` | |
| 页签与状态栏 | 关掉 Runner 页签之后 | `runner-badges-closed-full.png`、`runner-badges-tabbar-closed.png`、`runner-badges-statusbar-closed.png` | Runner 仍在执行任务 |
| 边角情况 | 并发为 2 | `runner-edge-multi-busy.png`、`runner-edge-multi-jobbar.png`、`runner-edge-multi-recent.png`、`runner-edge-multi-picked-second.png`、`runner-edge-multi-picked-second-jobbar.png` | |
| 边角情况 | 很长的作业名、步骤名、出错原因 | `runner-edge-long-jobbar.png`、`runner-edge-long-side.png`、`runner-edge-long-notice.png` | 出错原因很长时提示条仍是一行 |
| 边角情况 | 旧版本的 Runner | `runner-edge-old-runner-out.png`、`runner-edge-old-runner-side.png` | |
| 边角情况 | 日志为空、被截断、读取失败 | `runner-edge-log-empty.png`、`runner-edge-log-truncated.png`、`runner-edge-log-failed.png` | 读取失败时只有「（读取失败）」五个字 |
| 边角情况 | 通道断开、安全封印不可用 | `runner-edge-channel-broken-notice.png`、`runner-edge-seal-notice.png` | |
| 边角情况 | 悬停与键盘焦点 | `runner-edge-hover-stop.png`、`runner-edge-focus-vtab.png`、`runner-edge-focus-field.png`、`runner-edge-focus-seg2.png`、`runner-edge-focus-foot.png`、`runner-edge-edge-end.png` | |

## 三、问题清单

先后：P1 影响使用或理解，P2 影响观感与效率，P3 细节打磨。

### P1

**R-01 读取现状失败时，画面与加载中完全一样**
- 类别：操作流程与反馈
- 位置：工作台整页（顶栏、输出区、底部信息条）
- 现象：读取失败后，输出区写「正在读取状态」，顶栏标签写「状态不可用」，副标题写「（未配置控制面地址）」，底部却写「自检 通过」「重启 0 次」。没有任何一句说读取出错，也没有重试的按钮。
- 为什么是问题：用户以为还在加载，会一直等；「自检 通过」和「未配置控制面地址」都与事实相反（出错前 Runner 正在等待任务，控制面地址是配好的）。
- 证据：补拍的前后对照。`runner-1920-proof/runner-proof-before.png` 是读取正常时的画面（「等待任务」，副标题 `ci.example.com`）；让读取失败并等了 6.5 秒（至少两次读取都失败）之后，`runner-proof-after.png` 变成「状态不可用｜正在读取状态｜自检 通过」，副标题变成「（未配置控制面地址）」；`runner-proof-after-head.png`、`runner-proof-after-foot.png` 是顶栏与底部的局部；读取恢复后 `runner-proof-recovered.png` 回到「等待任务」。主一批的 `runner-error-error.png` 与加载中的 `runner-load-loading.png` 文字逐项相同，单看那一帧分不出是出错还是加载，所以用补拍的这一组作证据。
- 建议：读取失败时输出区写「读取 Runner 的状态失败」加一句原因和一个「重试」按钮；读取失败时保留上一次读到的信息，不改成「未配置」；底部各项在不知道时写「—」，不写「通过」。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:559`、`:1016`、`:1108`；`src/renderer/src/runnerUi.ts:541`

**R-02 上一次运行的记录读不到时，输出区永远停在「正在读取输出…」**
- 类别：操作流程与反馈
- 位置：输出区
- 现象：记录文件已经没有了，读取早就结束，输出区仍写「正在读取输出…」，旁边的「跟随」按钮照常显示。
- 为什么是问题：这是一句进行时的话，用户会以为马上有内容。
- 证据：`runner-states-record-missing.png`、`runner-states-record-missing-stage.png`；作业条同时显示「lint #e5f6a7b8 上一次任务 · 成功 用时 1:40」。
- 建议：读完而没有内容时写「这次运行的输出没有留下来」；读取出错时写「输出读取失败」和原因。只有在真的还在读的时候才显示「正在读取输出…」。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:720`（`:722`），读取停止的条件在 `:688`

**R-03 并发大于 1 时，只显示最先开始的一个任务**
- 类别：布局与信息层级
- 位置：作业条、右侧栏、「最近运行」
- 现象：并发设为 2、两个任务同时在跑时，作业条和右栏只显示第一个；第二个在「最近运行」里显示「未记录到结束」，选中它以后作业条写「选中的运行 · 未记录到结束」，步骤清单却写「进行中」。
- 为什么是问题：第二个任务看起来像坏了一次运行，用户会去排查一个正常的任务。
- 证据：`runner-edge-multi-busy.png`、`runner-edge-multi-jobbar.png`（只有 `build #7f3a9c21` 一个）、`runner-edge-multi-recent.png`、`runner-edge-multi-picked-second.png`、`runner-edge-multi-picked-second-jobbar.png`。
- 建议：作业条列出所有在跑的任务（或做成可以切换的列表）；「最近运行」里正在执行的写「执行中」。
- 代码位置：`src/renderer/src/runnerUi.ts:635`（`:638` 只取第一个）；`src/renderer/src/runnerJob.ts:214`（`:227`）；`src/renderer/src/RunnerWorkspace.tsx:740`

**R-04 「等待重启」只有一个红色标签**
- 类别：布局与信息层级
- 位置：顶栏、提示条、输出区
- 现象：状态标签写「等待重启」，没有提示条，没有原因，没有倒计时，顶栏没有可点的按钮；输出区写「任务输出将显示在这里」。
- 为什么是问题：这是需要用户知道的状态（上一次为什么退出、还要等多久、能不能现在重启），现在只有四个字。
- 证据：`runner-states-backoff.png`、`runner-states-backoff-head.png`；底部信息条其实有「重启 2 次」「最近退出 退出码 1 · 17:42:30」，但没有放到显眼的位置。
- 建议：加一条提示「上一次启动后退出（退出码 1），8 秒后第 3 次重试 · 现在重启」。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:70`（提示条的取舍里没有这个状态）、`:1052`

**R-05 次要文字的对比度只有 3.3–4.0:1**
- 类别：颜色与风格
- 位置：底部信息条、右栏的名称、设置表单的说明、事件与日志视图、最近运行的表头
- 现象：灰色文字 `rgb(113,113,122)` 在各种底色上的对比度：

| 底色 | 对比度 | 涉及的文字 |
|---|---|---|
| `rgb(28,28,32)` | 3.51 | 底部信息条的值（11px）、右栏名称（12px）、未开始的步骤名（12px）、最近运行表头（11.5px）、步骤用时（11–11.5px） |
| `rgb(24,24,27)` | 3.67 | 设置表单的全部说明（11.5px，包括明文连接的安全提示）、不可选的视图页签、事件页签上的数量（11px） |
| `rgb(13,13,15)` | 4.02 | 输出区的占位句、日志的全部行、事件的时间与说明（12–12.5px） |
| `rgb(51,27,30)` | 3.3 | 失败步骤旁的用时 |

- 为什么是问题：小字加低对比度，在亮度高的屏幕上读不清；其中还有「控制面地址、注册票据与工位令牌将以明文传输」这样的安全提示。
- 证据：`runner-idle-idle-foot.png`、`runner-settings-form.png`、`runner-settings-http-blocked.png`、`runner-idle-idle-log.png`、`runner-idle-events-rich.png`、`runner-job-fail-side.png`。
- 建议：次要文字调到对比度不低于 4.5:1；安全提示用警告色，不用次要色。
- 代码位置：`src/renderer/src/runner.css:373`（底部）、`:404`–`:407`（表单）、`:255`–`:261`（事件）

**R-06 字号有 13 种，几乎全部不超过 12.5px**
- 类别：字体与排版
- 位置：整个工作台、设置中心分区、状态栏、页签
- 现象：这一批截图里的字号有 8、8.5、9、9.5、10、10.5、11、11.5、12、12.5、13、13.5、15px 共 13 种。其中 11px 及以下的文字有 200 多种，11.5px 及以下约 360 种。最小的几处：页签序号 8px，状态栏「Runner 等待任务」8.5px，设置中心分区的说明 9.5px、按钮 10px、值 10.5px，底部信息条 11px。
- 为什么是问题：状态栏和设置中心是用户不看 Runner 页签时了解 Runner 的地方，字太小等于没有。
- 证据：`runner-badges-statusbar-busy.png`（「Runner 执行任务中」高 14px）、`runner-badges-tabbar-busy.png`（序号 5×9px）、`runner-zone-zone-idle.png`、`runner-idle-idle-foot.png`。
- 建议：定 4–5 级字号，最小 11px；状态栏、设置中心、底部信息条按 11–12px 做。
- 代码位置：`src/renderer/src/App.tsx:239`（页签序号写死 8px）、`:313`（状态栏）；`src/renderer/src/RunnerSettings.tsx:42`–`:71`；`src/renderer/src/runner.css:378`

### P2

**R-07 操作的回执离按钮太远，还会顶掉底部信息**
- 类别：操作流程与反馈
- 位置：底部信息条
- 现象：点「启动」「停止」「重启」后，结果（「已启动」「已停止（不再自动重启）」「已重启」，失败时是错误原文或「操作失败」）写在左下角，出现 4 秒；这 4 秒里版本、上次事件、重启次数、最近退出、自检五项整行消失。操作进行中，按钮只是变暗，没有「停止中…」这样的文字。
- 为什么是问题：按钮在右上角，回执在左下角，相距约 1400px，用户常常看不到；被顶掉的是判断 Runner 是否正常最常用的信息。
- 证据：`runner-states-flash-started.png`、`runner-job-flash-stopped.png`、`runner-job-flash-diag.png`、`runner-edge-op-busy.png`。
- 建议：回执放在按钮旁边（顶栏右侧的一行文字，或按钮旁的短暂提示）；底部信息条固定不动；操作进行中按钮上写「停止中…」。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:1100`（回执替换整行）、`:621`（4 秒）、`:937`–`:939`（按钮）

**R-08 关掉 Runner 页签后，状态栏不再显示 Runner**
- 类别：布局与信息层级
- 位置：状态栏
- 现象：Runner 页签开着时，状态栏有「Runner 执行任务中 · 2:22」；关掉页签后这一段消失，而 Runner 还在执行任务。
- 为什么是问题：页签开着时用户本来就能看到整个工作台；页签关着的时候才需要在状态栏看到它。
- 证据：`runner-badges-closed-full.png`、`runner-badges-statusbar-closed.png`、`runner-zone-zone-idle.png`（页签没开，状态栏没有 Runner）。
- 建议：只要 Runner 在运行（或启用着），状态栏就一直显示它，点一下打开页签。
- 代码位置：`src/renderer/src/App.tsx:488`–`:489`

**R-09 事件视图里有英文原名、中英混排和重复的话**
- 类别：文案
- 位置：事件视图
- 现象：第三栏是英文的事件名（`task_finished`、`control_unreachable`、`token_renewed`）；说明里写「任务结束 a1b2c3d4 lint success」；有的标题和结果重复：「无法连接控制面无法连接控制面（已失败 6 次）」「清理完成，恢复领取任务恢复领取任务（持续 1 分 28 秒）」。
- 为什么是问题：事件视图是排查问题时看的，读起来要在脑子里翻译和去重。
- 证据：`runner-idle-events-rich.png`、`runner-idle-idle-events-rows.png`。
- 建议：事件名用中文，英文原名放进鼠标提示；说明写成一句完整的话；标题与结果相同时只显示一次。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:127`–`:128`；`src/renderer/src/runnerUi.ts:481`–`:492`

**R-10 右侧栏里有过时的标题、占位行和不该常驻的内容**
- 类别：布局与信息层级
- 位置：右侧栏
- 现象：作业结束后标题仍是「当前作业」；没有工作流时也占一行「工作流 —」；没有步骤时写「当前 Runner 版本未报告步骤」；「工位」「位置」两节常驻，打开设置视图时也在，而设置表单里同样的内容又有一遍。
- 为什么是问题：右栏固定 304px，一半给了不会变的信息，真正有用的步骤清单被挤在中间。
- 证据：`runner-idle-idle.png`、`runner-settings-form.png`、`runner-job-unresponsive.png`。
- 建议：标题随状态变（「当前作业」「上一次作业」「选中的运行」）；没有内容的行不显示；工位与位置移到设置视图，右栏只留作业和步骤。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:866`、`:872`、`:901`；工位与位置在 `:827`–`:859`

**R-11 右侧栏的名称栏太窄，四个字的名称折成两行**
- 类别：对齐
- 位置：右侧栏「工位」一节
- 现象：「Runner 名称」显示成「Runner 名 / 称」，「自定义标签」显示成「自定义标 / 签」。
- 为什么是问题：名称被拆开，看起来像排版坏了；「自定义标签」的值是一段四五行的说明，和名称栏挤在一起。
- 证据：`runner-github-gh-fail.png`。
- 建议：名称栏加宽到能放下六个汉字，或名称栏按内容自适应。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:833`、`:837`；`src/renderer/src/runner.css:293`

**R-12 设置视图的表单只占左边 720px**
- 类别：留白与间距
- 位置：设置视图
- 现象：表单宽 720px、靠左放（名称栏 132px，控件栏 572px）。右栏打开时，表单右边空出约 280px；右栏关闭时（第一次配置、选 GitHub 来源）空出约 620px。表单总高约 1220px，而能看到的只有约 650px，「运行」「位置」两节要滚动才看得到。
- 为什么是问题：宽度够却不用，表单显得又窄又长；只读的「位置」两行放在可编辑表单的最后，把它们撑得更长。
- 证据：`runner-settings-form.png`、`runner-gh-settings-gh-form.png`、`runner-gh-settings-gh-dialog.png`。
- 建议：表单居中或占满可用宽度（控件栏 640–720px）；「位置」移出表单。
- 代码位置：`src/renderer/src/runner.css:389`、`:403`；`src/renderer/src/RunnerSettingsPanel.tsx`（「位置」一节）

**R-13 开关和它的名称相隔约 450px**
- 类别：对齐
- 位置：设置表单的「明文连接」「启用」两行
- 现象：名称在控件栏的最左边（「允许明文连接」「在北辰终端中运行 Runner」），开关在同一行的最右边，中间约 450px 是空白。左边名称栏还各有一个名称（「明文连接」「启用」），同一行两个名称。
- 为什么是问题：视线要横跨半行才能把名称和开关对上；两个名称让人不确定哪个是这一行的标题。
- 证据：`runner-settings-form.png`、`runner-settings-http-allowed.png`、`runner-gh-settings-gh-form.png`。
- 建议：开关紧跟在名称右边；名称栏与开关的名称合成一个。
- 代码位置：`src/renderer/src/runner.css:412`（最宽 560px、两端对齐）；`src/renderer/src/RunnerSettingsPanel.tsx:204`、`:280`

**R-14 「最近运行」展开后挤占输出区；等待任务时输出区大面积空白**
- 类别：留白与间距
- 位置：输出区底部、输出区
- 现象：「最近运行」展开后的表格高约 290px，没有高度上限，也不在表内滚动，输出区被压掉将近一半。等待任务时输出区整块是空的，只有中间一句「任务输出将显示在这里」。
- 为什么是问题：展开最近运行往往是为了对照输出，结果输出被压没了。
- 证据：`runner-job-fail.png`、`runner-edge-multi-recent.png`、`runner-idle-idle.png`。
- 建议：最近运行的表格限高（约 160px）并在表内滚动；等待任务时在输出区放一句「Runner 已就绪，正在等待任务」加上最近一次运行的摘要。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:145`、`:1052`

**R-15 已停止时有两个主按钮**
- 类别：各部分之间的一致性
- 位置：顶栏、输出区的空状态
- 现象：顶栏有「启动」，输出区空状态里有一个主按钮「启动 Runner」，空状态的文字里说的也是「启动 Runner」。
- 为什么是问题：同一个动作两个入口、两个名字，其中一个是主按钮、另一个是普通按钮，用户不确定该点哪个。
- 证据：`runner-states-hang-stopped.png`、`runner-states-stopped-stage.png`、`runner-states-hang-stopped-stage.png`（输出区的空状态里是主按钮「启动 Runner」，同一时刻顶栏右侧是「启动」）。
- 建议：空状态里只留说明和「启动 Runner」这一个按钮（此时顶栏不放「启动」），或两处都叫「启动」。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:939`、`:1033`、`:1044`

**R-16 日志视图只有一种颜色，也没有工具**
- 类别：字体与排版
- 位置：日志视图
- 现象：所有行都是 12.5px、对比度 4.02:1 的一种灰色，`INF`、`WRN`、`ERR` 没有分别；没有搜索、复制、清屏；只显示最后 400 行。
- 为什么是问题：出了问题时要在日志里找 `WRN`、`ERR`，现在只能逐行看。
- 证据：`runner-idle-idle-log.png`、`runner-idle-idle-log-lines.png`、`runner-edge-log-truncated.png`。
- 建议：按级别给 `WRN`、`ERR` 上色；加搜索框和「复制」；超过 400 行时给出打开完整日志的入口。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:1059`–`:1065`

### P3

**R-17 重复的入口和一条多余的分隔线**
- 类别：各部分之间的一致性
- 位置：「更多」菜单、底部信息条、作业条
- 现象：「复制诊断」在「更多」菜单和底部各有一个；「查看 Runner 日志」与「日志」页签是同一件事；「刷新状态」——状态本来每 2 秒刷新一次；GitHub 作业失败时「在 GitHub 查看」在作业条和提示条各有一个。顶栏没有操作按钮时（不可用、读取中），「⋯」前面还留着一条竖线。
- 为什么是问题：入口多而分散，用户要记两处。
- 证据：`runner-idle-more-menu.png`、`runner-github-gh-more-menu.png`、`runner-github-gh-fail.png`、`runner-states-unavail.png`、`runner-gh-settings-gh-dialog.png`。
- 建议：诊断入口只留一处（放「更多」菜单，底部去掉）；没有操作按钮时不画分隔线。
- 代码位置：`src/renderer/src/RunnerWorkspace.tsx:940`–`:946`、`:1113`–`:1114`

**R-18 键盘的焦点在视图页签上看不出来**
- 类别：操作流程与反馈
- 位置：视图页签（输出、事件、日志、设置）
- 现象：输入框、来源单选、底部按钮都有清楚的焦点环；视图页签获得焦点时只有选中样式，没有焦点环。
- 为什么是问题：用键盘的人不知道焦点在哪里。
- 证据：`runner-edge-focus-vtab.png`，对照 `runner-edge-focus-field.png`、`runner-edge-focus-seg2.png`。
- 建议：给页签加与其他控件一致的焦点环。
- 代码位置：`src/renderer/src/runner.css:139`–`:147`

**R-19 页签上绿点和红色「！」同时出现**
- 类别：颜色与风格
- 位置：Runner 页签
- 现象：上一次运行没有通过时，页签上是「绿点 + Runner + 红色！」。绿点表示 Runner 在运行，「！」表示要人来看。
- 为什么是问题：绿色先被看到，像是没事。
- 证据：`runner-badges-tabbar-failed.png`。
- 建议：有「！」时圆点换成黄色或红色，或者只留「！」。
- 代码位置：`src/renderer/src/App.tsx:235`–`:238`

**R-20 「来源」的单选铺满整栏**
- 类别：留白与间距
- 位置：设置表单的「来源」
- 现象：两个选项「控制面」「GitHub 仓库」所在的框宽 572px，文字靠左，右边约 380px 是空的。
- 为什么是问题：框很大而内容很小，与下面宽度合适的输入框不协调。
- 证据：`runner-settings-form.png`。
- 建议：框宽随内容（约 260px）。
- 代码位置：`src/renderer/src/RunnerSettingsPanel.tsx:144`–`:147`

## 四、文案问题

| 原文 | 问题 | 建议改法 |
|---|---|---|
| 控制面（全篇） | 用词与 Runner 的文档一致，与应用仓库自己的中文文档不一致：`docs/architecture.zh-CN.md`、`docs/troubleshooting.zh-CN.md`、`README.zh-CN.md` 等写「控制端」。Runner 仓库的文档里「控制面」出现 251 次，「控制端」没有出现（汇总时核对） | 界面不改；应用仓库的中文文档改为「控制面」 |
| 注册票据 | 同上：应用仓库的文档（`docs/architecture.zh-CN.md`、`README.zh-CN.md`、`SECURITY.zh-CN.md` 等）写「登记票据」，界面与 Runner 的文档写「注册票据」。动作叫「登记」（「已登记」「重新登记」）与 Runner 的文档一致 | 界面不改；文档改为「注册票据」 |
| 正在读取状态（读取失败时） | 说不清：失败时也这样写 | 「读取 Runner 的状态失败」+「重试」 |
| 状态不可用（加载中） | 说不清 | 加载中写「读取中」，失败写「读取失败」 |
| 自检 通过（状态未知时） | 说不清：不知道时写「通过」 | 写「—」 |
| 正在读取输出…（记录已经没有了） | 说不清 | 「这次运行的输出没有留下来」 |
| 任务输出将显示在这里／等待作业输出…／暂无输出 | 术语不一致：四处占位句各说各的 | 统一成「还没有输出」 |
| 任务结束 a1b2c3d4 lint success | 中英混排 | 「任务结束：lint，成功」 |
| 无法连接控制面无法连接控制面（已失败 6 次） | 啰嗦：标题重复 | 「无法连接控制面（已失败 6 次）」 |
| 清理完成，恢复领取任务恢复领取任务（持续 1 分 28 秒） | 啰嗦：标题重复 | 「已恢复领取任务（此前暂停 1 分 28 秒）」 |
| 控制面已恢复 已恢复（中断 12 分 30 秒） | 啰嗦 | 「控制面已恢复（中断 12 分 30 秒）」 |
| 上次事件 17:37:35 task_finished（底部） | 中英混排 | 「上次事件 17:37:35 任务结束」 |
| 作业失败：Process completed with exit code 1 | 中英混排 | 「作业失败：步骤以退出码 1 结束」 |
| 失败 · Process completed with exit code 1（右栏） | 同上 | 「失败（退出码 1）」 |
| 任务失败：exit code 1 | 中英混排 | 「任务失败（退出码 1）」 |
| 配置错误：task_types[0]: 未知的任务类型 "ohos" | 中英混排、说不清 | 「配置错误：任务类型「ohos」无法识别（第 1 项）」 |
| 当前作业（作业已经结束） | 说不清 | 「上一次作业」 |
| 当前 Runner 版本未报告步骤 | 说不清 | 「这次运行没有步骤信息」 |
| 上次退出（空状态）／最近退出（底部） | 术语不一致 | 统一为「最近退出」 |
| 应用不替你生成 | 口语 | 「登记令牌需在 GitHub 仓库的设置中生成，本应用不提供」 |
| 未保存：票据写不进关键资产存储：write failed | 啰嗦、口语：两个冒号连用 | 「没有保存：无法写入关键资产存储（write failed）」 |
| 这台设备上已有 Runner 的登记。更换地址后，原登记和还没有用掉的票据都会被清除（清不掉时 Runner 不会启动）， 工位令牌不会被发往新地址；之后需要用新控制面签发的票据重新登记。 | 啰嗦；有一个半角逗号 | 分三行写：「将更换控制面地址」「原登记与未使用的注册票据会被清除」「工位令牌不会发往新地址，更换后需重新登记」 |
| 在北辰终端中运行 Runner | 术语不一致：窗口标题是 PolarisTerm，这里用中文名；与左边的「启用」重复 | 开关的名称改为「启用」，或窗口标题与文案统一叫法 |
| 内嵌的 OHPCD Runner，状态、输出、事件与日志见 Runner 页签 ／ 打开 Runner 页签，查看当前作业、输出、事件、日志与设置 | 啰嗦：设置中心分区里两句话意思相同 | 只留一句：「查看状态、作业输出与日志」 |
| ohpcd（默认） · 登记时另带 self-hosted、HarmonyOS、ARM64（GitHub 上的标签在重新登记后更新） | 啰嗦：在右栏里占了四五行 | 「ohpcd（另有系统标签，重新登记后更新）」 |
| 无法连接控制面（17:31 起，已持续 15 分钟）· 暂停领取任务，正在自动重连。最近错误：Post "https://ci.example.com/runner-api/lease": dial tcp … | 啰嗦：一整行约 100 个字符，地址和错误原文夹在一句汉语里 | 第一行只写「无法连接控制面，已持续 15 分钟，正在重连」，详细错误放在可展开的部分 |
| （读取失败）（日志视图） | 说不清：没有原因，也没有重试 | 「日志读取失败」+ 原因 +「重试」 |
| 停止（不再自动重启） | 说不清：像是停止之后不再重启 | 「停止 Runner（需要时可手动启动）」 |

## 五、没能截到的状态与原因

1. **读取现状出错（已补拍）。** 主一批的 `runner-error-error.png` 拍到的画面与加载中逐项相同：这一帧就是读取出错时界面的真实画面（R-01 说的正是这件事），但只看这一帧，分不出它是「出错了」还是「还在加载」——截图记录里只记下调用过一次 `runnerStatus`，没有记下这次调用是被拒绝的。报告第一版落盘之后补拍了前后对照（`runner-1920-proof/`）：读取正常 → 读取失败 6.5 秒 → 读取恢复，三帧的文字依次是「等待任务」「状态不可用 / 正在读取状态」「等待任务」。R-01 以补拍的这一组为证据。
2. **加载完成后的那一帧（已补拍）。** 主一批的 `runner-load-loaded.png` 拍到的还是加载中（放开调用之后只等了 0.9 秒，不够），这一帧不作证据。补拍的 `runner-1920-proof/runner-loaded-done.png` 拍到了「等待任务」。
3. **浅色主题。** 截图环境只有深色主题。
4. **真机上的表现。** 字体的实际渲染、系统原生对话框（`<dialog>`）的样子、「复制诊断」「复制路径」是否真的复制到了剪贴板、「打开日志目录」是否打开了目录。截图环境是浏览器，这些操作的结果看不到。
5. **悬停和按下。** 只截了「停止」按钮的悬停（`runner-edge-hover-stop.png`）；其他按钮、页签、菜单项、最近运行里的条目没有逐个截。
6. **提示条在更窄窗口里的样子。** 1560px 宽的时候，最长的两条提示（连不上控制面、很长的出错原因）都还能在一行里显示完，没有被截断；窗口更窄时是否截断、截断后有没有鼠标提示，没有截。
7. **窄窗口下的设置视图。** 窄窗口（宽度 1180px 以下）只截了右栏浮层，没有截设置视图和对话框同时出现的样子。
8. **少见的几种情况。** 自检结果为空时底部「自检」显示什么；`duplicate_task` 事件；GitHub 作业「有步骤失败但结论为成功」；作业列表读取失败；日志目录不存在。
9. **真实的日志长度。** 截图里的日志只有十几行示例，没有截真正的 400 行。
10. **系统的显示缩放。** 截图按 100% 缩放拍摄，125%、150% 下的字号和折行没有验证。
11. **裁切图的状态。** 裁切图不带文字记录，无法像整页截图那样用脚本逐项核对；其中的回执、长出错原因、日志读取失败、旧版本 Runner 几张是看图确认的，悬停与焦点几张只在上一轮看过。

## 六、对审视范围的补充

1. 状态栏的「Runner …」一段只在页签开着时出现（R-08），建议把它算作 Runner 的一部分一起改。
2. 页签上的序号（8px）和绿点、「！」的搭配（R-06、R-19）属于页签栏，但只在 Runner 页签上出现这些问题。
3. 事件视图的措辞（R-09）是结构问题，不只是换几个词。
4. 「最近运行」的表格（R-14）和日志视图的工具（R-16）在原范围里没有单列，但它们是工作台的主要视图。
5. 设置中心的「OHPCD Runner」分区文字只有 9.5–11px（R-06），三行信息（状态、版本与工位、最近一次运行）与下面的两个按钮挤在一起。

## 七、给汇总者的说明

1. **替身数据。** 公共的替身只对 `runnerStatus` 以外的 Runner 接口没有应答，所以我在自己的场景文件里另外装了一层应答（`harness/areas/runner/sets.mjs` 里的 `installRunnerApi`），数据都是示例值。记录文件按任务编号存放，读取按「已读条数」续读，所以场景里换记录时要换一个新的任务编号。
2. **截图记录。** 每次运行都会把该目录的 `index.json` 重写成只含这一次的照片，所以补拍一律用新的目录名，不往已经看过的目录里重拍。这次的补拍在 `runner-1920-proof/`（7 张），主一批 `runner-174131/` 没有动过。
3. **看图的方式。** 主一批 189 张里，与前一批同名的 53 张整页截图，我用脚本逐项比对过文字，内容相同；前一批（`runner-162310`，151 张）已经逐张看过。主一批里与前一批不同的两张（`runner-github-gh-fail.png` 换了替身数据后的样子、`runner-load-loaded.png` 没拍到）和新增的画面里，我看过的是：设置视图的表单、填写不合要求、保存失败、有未保存的更改、更换控制面的确认、设置中心分区、页签上的「！」、GitHub 登记对话框、GitHub 作业失败、并发为 2 的作业条、很长的作业名、启动后的回执、连不上控制面的提示条、很长的出错原因、日志读取失败，以及补拍的全部 7 张。其余的画面是按截图记录里的文字核对状态的（例如并发为 2 的右栏与最近运行、等待重启、等待票据、票据无效、记录缺失、没有响应、清理未完成）。
4. **「更多」菜单。** 裁切图只截到了「⋯」按钮（菜单超出了按钮的范围），菜单的内容要看整页截图。
5. **需要在真机上确认的结论。** R-05 的对比度和 R-06 的字号是按截图里的数值量的，实际观感受屏幕和字体影响；R-07 的距离、R-12 的留白是按 1560px 宽的窗口量的，别的窗口宽度下数值会变；R-08 在真机上的表现取决于关掉页签后是否还有别的入口显示 Runner 的状态。
6. **需要公共环境补的。** 浅色主题；一种能把「调用被拒绝」也记进截图记录的办法（这次的 R-01 靠补拍的前后两帧来证明）；裁切图最好也带上文字记录，这样可以像整页截图一样用脚本核对。
