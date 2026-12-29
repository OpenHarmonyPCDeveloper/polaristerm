# UI 审视报告 · misc（网络工具箱、AppD、ACP 接入、会话录制、VNC/RDP 视图、诊断导出）

- 审视时间：2026-12-20 19:11 起（本机时钟读数）。主批次截图完成于 17:40，补截完成于 17:55 前后。
- 截图目录（没有带进仓库）：`misc-01`（主批次）、`shots/misc-02`（补截「RDP 入口」4 张）、`shots/misc-03`（补截「Agent 退出」4 张）。下文文件名省略目录时都指 `shots/misc-01/`。
- 涉及的组件（只读，未改动）：
  - `polaristerm/src/renderer/src/Panels.tsx`（网络工具箱、AppD 面板、ACP 接入面板）
  - `polaristerm/src/renderer/src/SessLogPanel.tsx`（会话录制与回放）
  - `polaristerm/src/renderer/src/VncView.tsx`、`RdpView.tsx`（VNC、RDP 视图）
  - `polaristerm/src/renderer/src/SessionManager.tsx`、`Ask.tsx`（新建连接引导窗、提示框）
  - `polaristerm/src/renderer/src/App.tsx`（菜单、快速连接框、提示条）、`app.css`
  - `polaristerm/src/preload/index.ts`（`window.terminal` 接口定义）
  - 主进程：`polaristerm/src/main/nettool.ts`、`session-log.ts`、`acp.ts`、`rdp-bridge.ts`、`diag-export.ts`
  - 下文「代码位置」都相对于 `polaristerm/src/`。

## 一、结论

本区域共截得 165 张截图（整窗截图与局部放大图）。每张整窗截图里的文字、字号、颜色、对比度、位置都记录在截图目录的 `index.json` 里，本报告量到的数值都取自这些记录；关键画面另外查看过图像。发现问题 49 条：**P1 13 条、P2 31 条、P3 5 条**。

最值得先改的三条：

1. **ACP 权限询问框不能用来看懂请求（M-20、M-21、M-22）**：框里只写「Agent 请求权限」，不说要做什么；标题颜色几乎看不见（对比度 1.1）；点框外面等于选了「允许一次」。
2. **连接失败没有反馈（M-42、M-43、M-48）**：VNC 连不上、VNC 中途断开、诊断导出成功或失败，界面都不提示；VNC 标题栏在没连上时就写「已连接」。
3. **网络工具箱的「停止」和停止后的结果不可靠（M-01、M-02、M-03）**：只有端口扫描能停；扫描进行中没有进度；刚开头就停止时结果写成「1-1024 无开放端口」。

整体观感：六个面板的结构清楚，深色风格统一；主要短板集中在三处——出错和进行中的状态缺少反馈，辅助文字偏小偏淡（8–9.5px、对比度 3.1–3.4 居多），文案里夹着内部术语和英文原文。

## 二、覆盖清单

| 界面块 | 状态 | 截图文件名 | 说明 |
|---|---|---|---|
| 网络工具箱 | 空白（四个标签页） | `misc-net-blank-tcp-ping.png`、`misc-net-blank-tcp-ping-panel.png`、`misc-net-blank-port-scan.png`、`misc-net-blank-dns.png`、`misc-net-blank-sweep.png`、`misc-net-blank-sweep-panel.png` | 结果区空白，提示「输入主机后执行…」 |
| 网络工具箱 | 输入框空着点「执行」 | `misc-net-blank-exec-empty.png` | 没有任何提示 |
| 网络工具箱 | TCP Ping 进行中、点「停止」 | `misc-net-ping-running.png`、`misc-net-ping-running-panel.png`、`misc-net-ping-stop-clicked.png`、`misc-net-ping-stop-panel.png` | 停止后只多一行「正在停止…」 |
| 网络工具箱 | TCP Ping 完成、部分超时、全部超时 | `misc-net-ping-done.png`、`misc-net-ping-done-panel.png`、`misc-net-ping-partial-timeout.png`、`misc-net-ping-all-timeout.png` | 4 条结果加汇总行 |
| 网络工具箱 | TCP Ping 出错、主机名带空格 | `misc-net-ping-error.png`、`misc-net-ping-error-panel.png`、`misc-net-ping-spaces.png` | 报错原文直出 |
| 网络工具箱 | 端口扫描进行中、点「停止」 | `misc-net-scan-running.png`、`misc-net-scan-stop-clicked.png` | 进行中只有一行字 |
| 网络工具箱 | 端口扫描已停止 | `misc-net-scan-stopped.png`、`misc-net-scan-stopped-panel.png`、`misc-net-scan-stopped-none.png` | 有结果、没结果两种 |
| 网络工具箱 | 端口扫描完成、无开放端口、出错 | `misc-net-scan-done.png`、`misc-net-scan-done-panel.png`、`misc-net-scan-none-open.png`、`misc-net-scan-error.png` | |
| 网络工具箱 | DNS 进行中、点「停止」 | `misc-net-dns-running.png`、`misc-net-dns-running-panel.png`、`misc-net-dns-stop-clicked.png` | 首行写「DNS 解析」 |
| 网络工具箱 | DNS 完成、无记录、出错、长地址 | `misc-net-dns-done.png`、`misc-net-dns-done-panel.png`、`misc-net-dns-no-record.png`、`misc-net-dns-error.png`、`misc-net-dns-error-panel.png`、`misc-net-dns-ipv6.png` | |
| 网络工具箱 | 网段扫描格式错误、掩码超范围 | `misc-net-sweep-bad-format.png`、`misc-net-sweep-bad-format-panel.png`、`misc-net-sweep-bad-mask.png` | |
| 网络工具箱 | 网段扫描进行中（含指纹、不含指纹）、点「停止」 | `misc-net-sweep-running.png`、`misc-net-sweep-running-panel.png`、`misc-net-sweep-running-nofp.png`、`misc-net-sweep-stop-clicked.png` | |
| 网络工具箱 | 网段扫描完成（含指纹、不含指纹）、出错 | `misc-net-sweep-done-fp.png`、`misc-net-sweep-done-panel.png`、`misc-net-sweep-done-nofp.png`、`misc-net-sweep-done-nofp-panel.png`、`misc-net-sweep-error.png` | |
| 网络工具箱 | 网段扫描输入带主机位的地址 | `misc-net-sweep-running-host-octet.png` | 192.0.2.77/24 |
| 网络工具箱 | 进行中切换标签页 | `misc-net-switch-during-run.png`、`misc-net-switch-during-run-sweep.png`、`misc-net-switch-during-run-panel.png` | |
| AppD 服务管理 | 占位、已连 SSH、从菜单打开 | `misc-appd-placeholder.png`、`misc-appd-placeholder-panel.png`、`misc-appd-with-ssh.png`、`misc-appd-via-menu.png` | 只有「即将上线」一句 |
| ACP 接入 | 启动中、已连上无消息 | `misc-acp-starting-connecting.png`、`misc-acp-starting-connecting-panel.png`、`misc-acp-starting-connected.png`、`misc-acp-starting-connected-panel.png`、`misc-acp-starting-connected-head.png` | |
| ACP 接入 | 点标题栏设置图标、切换模式 | `misc-acp-starting-settings-clicked.png`、`misc-acp-starting-mode-plan.png`、`misc-acp-starting-composer.png` | |
| ACP 接入 | 启动失败、失败后输入 | `misc-acp-failed-start-failed.png`、`misc-acp-failed-start-failed-panel.png`、`misc-acp-failed-typed-after-fail.png`、`misc-acp-failed-settings-clicked.png` | |
| ACP 接入 | 处理中、回答、处理结束 | `misc-acp-chat-busy.png`、`misc-acp-chat-answer.png`、`misc-acp-chat-answer-panel.png`、`misc-acp-chat-stopped.png` | |
| ACP 接入 | 两个会话、关闭当前会话 | `misc-acp-chat-two-sessions.png`、`misc-acp-chat-closed-active.png` | |
| ACP 接入 | 权限询问、点框外遮罩 | `misc-acp-permission-dialog.png`、`misc-acp-permission-dialog-crop.png`、`misc-acp-permission-after-outside-click.png` | |
| ACP 接入 | Agent 退出、退出后输入 | `shots/misc-03/misc-acp-exit-exited.png`、`shots/misc-03/misc-acp-exit-exited-panel.png`、`shots/misc-03/misc-acp-exit-typed-after-exit.png`、`shots/misc-03/misc-acp-exit-typed-after-exit-panel.png` | 补截批次 |
| ACP 接入 | 发送失败 | `misc-acp-prompt-fail-prompt-failed.png`、`misc-acp-prompt-fail-prompt-failed-panel.png` | |
| 会话录制 | 没有录制文件 | `misc-sesslog-empty-no-files.png`、`misc-sesslog-empty-panel.png` | |
| 会话录制 | 有文件、录制启动失败 | `misc-sesslog-files-files.png`、`misc-sesslog-files-panel.png`、`misc-sesslog-files-start-failed.png`、`misc-sesslog-files-start-failed-panel.png` | |
| 会话录制 | 录制中、停止 | `misc-sesslog-recording-recording.png`、`misc-sesslog-recording-panel.png`、`misc-sesslog-recording-stopped.png` | |
| 会话录制 | 回放：播放、暂停、2 倍速、8 倍速、播完、重来 | `misc-sesslog-replay-playing.png`、`misc-sesslog-replay-dialog.png`、`misc-sesslog-replay-paused.png`、`misc-sesslog-replay-speed-2x.png`、`misc-sesslog-replay-speed-8x.png`、`misc-sesslog-replay-ended.png`、`misc-sesslog-replay-restart.png` | |
| 会话录制 | 回放读取失败 | `misc-sesslog-replay-read-failed.png`、`misc-sesslog-replay-read-failed-panel.png` | |
| 会话录制 | 重命名、重命名失败 | `misc-sesslog-rename-dialog.png`、`misc-sesslog-rename-dialog-crop.png`、`misc-sesslog-rename-rename-failed.png`、`misc-sesslog-rename-rename-failed-panel.png` | |
| 会话录制 | 删除确认、删除后 | `misc-sesslog-delete-confirm.png`、`misc-sesslog-delete-dialog-crop.png`、`misc-sesslog-delete-deleted.png` | |
| VNC / RDP 入口 | 引导窗选 VNC、选 RDP、已填写 | `misc-vnc-wizard-vnc-form.png`、`misc-vnc-wizard-vnc-form-crop.png`、`misc-vnc-wizard-rdp-form.png`、`misc-vnc-wizard-rdp-form-crop.png`、`misc-vnc-wizard-vnc-form-filled.png` | |
| VNC 视图 | 连接中、已连接（黑屏）、断开后 | `misc-vnc-connect-connecting.png`、`misc-vnc-connect-connecting-topbar.png`、`misc-vnc-connect-connected.png`、`misc-vnc-connect-topbar.png`、`misc-vnc-connect-toolbar.png`、`misc-vnc-connect-ws-closed.png` | 截图环境里没有桥接服务 |
| VNC 视图 | 发送剪贴板、截图、画质、全屏、断开 | `misc-vnc-connect-clipboard.png`、`misc-vnc-connect-snapshot.png`、`misc-vnc-connect-quality.png`、`misc-vnc-connect-fullscreen.png`、`misc-vnc-connect-after-close.png` | |
| VNC 连不上 | 快速连接被拒、引导窗被拒、接口报错、提示条对照 | `misc-vnc-fail-refused-quick.png`、`misc-vnc-fail-wizard.png`、`misc-vnc-fail-refused-wizard.png`、`misc-vnc-fail-rejected.png`、`misc-vnc-fail-toast-reference.png`、`misc-vnc-fail-toast-crop.png` | 前三种都没有提示 |
| RDP 入口 | 快速连接 rdp://、引导窗选 RDP | `shots/misc-02/misc-rdp-entry-quick.png`、`shots/misc-02/misc-rdp-entry-dialog-crop.png`、`shots/misc-02/misc-rdp-entry-wizard.png`、`shots/misc-02/misc-rdp-entry-rdp-wizard-crop.png` | 补截批次 |
| RDP 视图 | 预检、端口不可达、重连中、连接中、失败 | `misc-rdp-view-precheck.png`、`misc-rdp-view-topbar.png`、`misc-rdp-view-unreachable.png`、`misc-rdp-view-reconnecting.png`、`misc-rdp-view-connecting.png`、`misc-rdp-view-connecting-crop.png`、`misc-rdp-view-failed.png`、`misc-rdp-view-failed-crop.png` | 界面里没有入口，见第五节 |
| RDP 视图 | 重连成功、已连接、收到帧、各类事件、分辨率、全屏 | `misc-rdp-view-reconnect-ok.png`、`misc-rdp-view-connected.png`、`misc-rdp-view-frame.png`、`misc-rdp-view-bitmap-ignored.png`、`misc-rdp-view-disconnected-event.png`、`misc-rdp-view-error-event.png`、`misc-rdp-view-message.png`、`misc-rdp-view-resolution-clicked.png`、`misc-rdp-view-fullscreen.png` | |
| 诊断导出 | 两个菜单入口 | `misc-diag-help-menu.png`、`misc-diag-file-menu.png` | |
| 诊断导出 | 成功、「导出配置」、失败、接口报错、提示条对照 | `misc-diag-export-ok.png`、`misc-diag-export-config.png`、`misc-diag-export-failed.png`、`misc-diag-export-rejected.png`、`misc-diag-toast-reference.png`、`misc-diag-toast-crop.png` | 前四种都没有提示 |

## 三、问题清单

优先级：P1 影响使用或理解，P2 影响观感或效率，P3 细节打磨。类别取自八个固定类别。量到的数值都来自各目录 `index.json` 的 `texts`（截图时页面实际渲染的字号、颜色、对比度、位置）。

### 网络工具箱

**M-01 「停止」只对端口扫描有效**｜操作流程与反馈｜P1
- 位置：网络工具箱面板，TCP Ping、DNS、网段扫描三个标签页的「停止」按钮。
- 现象：点「停止」后结果区只多一行「⏹ 正在停止…」，任务照常跑到结束。
- 为什么是问题：按钮承诺可以中止，实际做不到；网段扫描要等 30–60 秒，用户想停停不下来。
- 证据：`misc-net-ping-stop-clicked.png`（点后 1.5 秒仍是「正在 TCP Ping example.com…」加「⏹ 正在停止…」）、`misc-net-dns-stop-clicked.png`、`misc-net-sweep-stop-clicked.png`。三个标签页点「停止」后接口调用记录里都有 `netScanCancel`，但只有端口扫描的接口会处理它。
- 建议：给 TCP Ping、DNS、网段扫描补上取消（主进程加取消标志，每发下一次探测前检查）；做不到的标签页进行中不显示「停止」，改为说明「约需 30–60 秒，可先切换标签页」。
- 代码位置：`renderer/src/Panels.tsx:339-344`；`main/nettool.ts:48-83`（只有端口扫描处理取消）、`91-100`（Ping）、`102-110`（DNS）、`119-139`（网段扫描）。

**M-02 端口扫描、网段扫描进行中没有进度**｜操作流程与反馈｜P1
- 位置：网络工具箱结果区。
- 现象：进行中只有一行字（「正在 端口扫描 example.com…」或「▶ 扫描 192.0.2.0/26 端口 22…（/24 约 30-60s）」），其余空白，直到结束才一次性出现结果。
- 为什么是问题：一次要探测 1024 个端口或 254 个地址，几十秒里界面没有任何变化，分不清是在工作还是卡死。
- 证据：`misc-net-scan-running.png`、`misc-net-sweep-running.png`、`misc-net-sweep-running-nofp.png`（结果行 10px 等宽，结果框最小高度 120px，其余为空）。
- 建议：主进程分批回报（已探测 n/总数、已发现 k 个），界面显示「已扫描 120/254，发现 2 台」和一条进度条；至少显示已用时间。
- 代码位置：`renderer/src/Panels.tsx:336、453-455`（`progress` 状态从未被赋值）；`main/nettool.ts:48-83、119-139`。

**M-03 刚开头就停止时，结果写成「无开放端口」**｜文案｜P1
- 现象：端口扫描点「停止」且一个端口还没扫到时，结果显示「⏹ 已停止（部分结果）」和「(1-1024 无开放端口)」。
- 为什么是问题：「1-1024 无开放端口」读起来是整段范围都扫过且全部关闭，实际只探测了开头几个端口。按这个结果判断主机端口会出错。
- 证据：`misc-net-scan-stopped-none.png`（两行文字 10px、对比 13.14）。
- 建议：没有结果时写「已停止，扫到第 n 个端口，暂未发现开放端口」；主进程在取消时返回已扫到的位置。
- 代码位置：`renderer/src/Panels.tsx:366-369`；`main/nettool.ts:48-83`。

**M-04 输入框空着没有提示，主机名不去首尾空格**｜操作流程与反馈｜P2
- 位置：网络工具箱输入框与「执行」按钮。
- 现象：输入框为空时点「执行」没有任何反应；主机名前后带空格时原样使用。
- 为什么是问题：用户不知道为什么没动；带空格的主机名在结果行里也带着空格，看起来像显示错误。
- 证据：`misc-net-blank-exec-empty.png`（没有提示文字，接口也没有被调用）；`misc-net-ping-spaces.png`（接口收到的主机名前后各带两个空格）。
- 建议：空输入时在输入框下显示「请输入主机名或网段」并把焦点放回输入框；执行前去掉首尾空格。
- 代码位置：`renderer/src/Panels.tsx:347、351、354、359`。

**M-05 固定的探测参数在执行前看不到**｜操作流程与反馈｜P2
- 现象：TCP Ping 固定连 80 端口、固定 4 次；端口扫描固定 1–1024；网段扫描固定 22 端口。这些数字只在结果里出现。
- 为什么是问题：想确认 443 或 22 端口是否可达，用 TCP Ping 得不到答案；扫描范围也不能改。
- 证据：`misc-net-ping-done.png`（四行都是「example.com:80」，末行「--- 4/4 成功 ---」）；`misc-net-scan-stopped-none.png`（「1-1024」）；`misc-net-sweep-running-nofp.png`（「端口 22」）。
- 建议：在各标签页的提示行写明参数（「向 80 端口发起 4 次连接」）；进一步允许改端口、次数、范围。
- 代码位置：`renderer/src/Panels.tsx:354、363、377`。

**M-06 标签页名、首行名称、提示语不一致**｜文案｜P2
- 现象：DNS 标签页进行中首行写「DNS 解析」；网段扫描标签页的提示仍是「输入主机后执行…」，实际要填网段。
- 为什么是问题：同一功能两个名字；提示语和该页要填的内容对不上。
- 证据：`misc-net-dns-running.png`（标签页「DNS」10px，首行「正在 DNS 解析 …」）；`misc-net-blank-sweep.png`（提示 10px）。
- 建议：首行统一用「DNS」；网段扫描提示改为「输入网段，如 192.0.2.0/24」。
- 代码位置：`renderer/src/Panels.tsx:328、351、465`。

**M-07 进行中切换标签页，状态串到别的标签页**｜各部分之间的一致性｜P2
- 现象：端口扫描进行中切到 DNS，看到的是「停止」按钮和端口扫描那一行；切到网段扫描，输入框里还是主机名 example.com。
- 为什么是问题：当前标签页显示的不是自己的内容；在网段扫描页直接点「执行」会报格式错误。
- 证据：`misc-net-switch-during-run.png`、`misc-net-switch-during-run-sweep.png`、`misc-net-switch-during-run-panel.png`。
- 建议：运行状态和结果按标签页分开保存；或在别的标签页顶部显示一条「端口扫描正在进行，查看」的提示；每个标签页记住自己的输入。
- 代码位置：`renderer/src/Panels.tsx:334-337、346-404`。

**M-08 不带指纹的网段扫描只给一句「探测完成」**｜文案｜P2
- 现象：关闭「服务指纹探测」后，结果只有「✓ 探测完成：254 个地址（开指纹可见明细）」，不列出哪些地址在线。
- 为什么是问题：「254 个地址」是探测总数，不是结果；用户要的「哪些主机在线」看不到，只能再开着指纹跑一遍。
- 证据：`misc-net-sweep-done-nofp.png`、`misc-net-sweep-done-nofp-panel.png`。对照 `misc-net-sweep-done-fp.png`（含指纹时列出 4 台及服务名）。
- 建议：无论是否开指纹都列出开放的主机，汇总行写「254 个地址，4 台开放」；指纹信息作为附加列。
- 代码位置：`renderer/src/Panels.tsx:391-393`。

**M-09 出错时直接显示底层报错原文**｜文案｜P2
- 现象：DNS 失败显示「✗ 错误: getaddrinfo ENOTFOUND no-such-host.example」；Ping 失败显示「✗ 错误: Error invoking remote method 'net:ping': EACCES: permission denied」。
- 为什么是问题：报错是给开发看的，普通用户看不出该怎么办；接口名、方法名属于内部信息。
- 证据：`misc-net-dns-error.png`、`misc-net-dns-error-panel.png`、`misc-net-ping-error.png`、`misc-net-ping-error-panel.png`。
- 建议：第一行写人话（「找不到主机 no-such-host.example，请检查拼写或网络」「没有权限发起网络连接」），原文放第二行灰色小字或悬停详情。
- 代码位置：`renderer/src/Panels.tsx:355、364、383、397、401`。

**M-10 网段扫描的掩码说明与实际行为不符**｜操作流程与反馈｜P2
- 现象：格式提示写「掩码 /24-/30」，输入 192.0.2.0/26 后首行写「扫描 192.0.2.0/26 …」；按主进程代码，不论掩码是多少都只扫该 /24 的 .1–.254（此项需真机确认）。格式不对时提示以「✗ 错误:」开头。
- 为什么是问题：/26 应只扫 64 个地址，界面暗示按 /26 扫，耗时和范围都对不上；输入格式提示不是错误，不该用出错样式。
- 证据：`misc-net-sweep-running.png`（「▶ 扫描 192.0.2.0/26 端口 22…（/24 约 30-60s）」）、`misc-net-sweep-bad-format.png`（「✗ 错误: 格式：192.0.2.1/24:22（掩码 /24-/30）」）、`misc-net-sweep-bad-mask.png`（「✗ 错误: 掩码位支持 /24-/30」）。
- 建议：按掩码计算地址范围；或只接受 /24 并去掉「/24-/30」的说法。格式提示改为「请输入网段，格式 192.0.2.0/24，可加端口 :22」。
- 代码位置：`renderer/src/Panels.tsx:373-379`；`main/nettool.ts:119-139`。

**M-11 控件和结果字号偏小，提示对比度不足**｜字体与排版｜P2
- 现象：标签页名、「执行/停止」按钮、输入提示、结果行都是 10px；「服务指纹探测」9.5px；提示「输入主机后执行…」对比度 4.02。
- 为什么是问题：这是面板里最主要的阅读内容，却比菜单栏（11px）、标签页标题（10.5px）都小；提示对比度低于 4.5:1，在深色背景上发虚。
- 证据：`misc-net-blank-exec-empty.png`、`misc-net-blank-sweep.png`、`misc-net-ping-done.png`（`index.json`：标签页 10px，未选中对比 6.33；提示 10px、rgb(113,113,122)、对比 4.02；结果行 10px 等宽、行高 13.14）。
- 建议：按钮与标签页名不小于 11px，结果不小于 10.5px；提示色提到对比度 4.5 以上。
- 代码位置：`renderer/src/Panels.tsx:427、433-449、461、464-465`。

**M-12 输入框和「执行」按钮不等高**｜对齐｜P2
- 现象：输入框高 28，按钮高 30，顶边对齐后底边差 2px。
- 证据：`misc-net-blank-tcp-ping.png`（输入框 285×28，位置 (1169,130)；按钮 48×30，位置 (1460,130)）。
- 建议：两者统一高度（28 或 30）。
- 代码位置：`renderer/src/Panels.tsx:427、433-449`；`renderer/src/app.css:73`（`.dlg-input`）。

**M-13 「停止」按钮白字红底对比度 2.77**｜颜色与风格｜P2
- 现象：「停止」按钮上的白字在红底上对比度只有 2.77，字迹发糊。
- 为什么是问题：进行中最重要的操作按钮反而最难读；删除确认框的「删除」按钮有同样问题（见 M-40）。
- 证据：`misc-net-ping-stop-clicked.png`、`misc-net-scan-running.png`（「停止」10px，rgb(255,255,255)，对比 2.77）。
- 建议：把危险按钮的底色加深，或文字改用更亮的颜色，达到 4.5:1。
- 代码位置：`renderer/src/Panels.tsx:432-436`（「停止」按钮的内联样式，底色 `--status-danger`、白字）；删除确认框的「删除」按钮用的是同一个底色（`renderer/src/app.css:105`）。

**M-14 右侧面板占满整列，内容都挤在顶部**｜布局与信息层级、留白与间距｜P2
- 现象：网络工具箱、会话录制、AppD 面板都从标题栏一直拉到窗口底部，实际内容只占顶部四分之一左右，下面大片空白；结果区、文件列表并不利用这些空间。
- 为什么是问题：空白没有被利用，结果多时仍要在 120px 高的小框里滚动；空面板显得像没加载出来。
- 证据：`misc-sesslog-files-panel.png`（三个文件占顶部约 320px，面板高约 900px）；`misc-appd-placeholder.png`（正文位于纵向 178px 处，下面全空）；`misc-net-blank-sweep-panel.png`。
- 建议：让结果区、文件列表填满剩余高度（内部滚动）；内容少的面板按内容定高并垂直居中空状态。
- 代码位置：`renderer/src/Panels.tsx:173、407、464`；`renderer/src/app.css:945`（`.panel-head`）、`2550`（`.panel-overlay`）。

**M-15 状态符号「⏹」显示成方框**｜字体与排版｜P3
- 现象：「⏹ 正在停止…」「⏹ 已停止（部分结果）」里的符号在截图环境中显示为缺字形的方框。
- 为什么是问题：符号缺字形时这一行像乱码；进行中、已停止只靠符号区分。真机是否同样缺字形需要确认。
- 证据：`misc-net-ping-stop-clicked.png`、`misc-net-scan-stopped.png`。
- 建议：换成界面里已有的图标，或直接用文字（「已停止」）。
- 代码位置：`renderer/src/Panels.tsx:342、368`。

**M-16 输入带主机位的地址时，首行照抄输入**｜文案｜P3
- 现象：输入 192.0.2.77/24，首行显示「▶ 扫描 192.0.2.77/24 端口 22…」，实际扫描的是 192.0.2.0/24。
- 证据：`misc-net-sweep-running-host-octet.png`。
- 建议：显示规范化后的网段「192.0.2.0/24」。
- 代码位置：`renderer/src/Panels.tsx:375、379`。

**M-17 结果行是调试输出的写法**｜文案｜P3
- 现象：TCP Ping 结果为「✓ seq1 example.com:80 → 12ms」和「--- 4/4 成功 ---」。
- 为什么是问题：「seq1」、箭头、三横线都是程序输出习惯，不像给用户看的结果。
- 证据：`misc-net-ping-done.png`、`misc-net-ping-done-panel.png`。
- 建议：改成「第 1 次 12 ms」，汇总「4 次全部成功 · 最快 11 ms · 最慢 13 ms · 平均 12 ms」。
- 代码位置：`renderer/src/Panels.tsx:358-361`。

### AppD 服务管理

**M-18 功能没上线，入口已经放在工具栏和菜单里**｜操作流程与反馈｜P2
- 现象：点工具栏按钮或菜单「工具 → AppD 服务管理」，面板里只有一句「AppD 服务管理即将上线」。
- 为什么是问题：可点的入口通向一个不能用的功能，用户会以为没连上或坏了。
- 证据：`misc-appd-placeholder.png`、`misc-appd-via-menu.png`。
- 建议：上线前不在工具栏和菜单里显示这个入口；或在入口上标「即将上线」并置灰。
- 代码位置：`renderer/src/Panels.tsx:546-557、559-580`。

**M-19 面板标题与入口名不一致，提示语误导，文字偏淡**｜文案｜P2
- 现象：入口叫「AppD 服务管理」，面板标题是「服务管理 · AppD」；「即将上线」下面写着「连接 SSH 后管理远端 systemd 服务单元」，已连接 SSH 后画面不变。
- 为什么是问题：同一功能两个名字；提示暗示连上 SSH 就能用，实际与 SSH 无关。「systemd 服务单元」是内部术语。正文对比度 3.36、提示 9.5px。
- 证据：`misc-appd-placeholder.png`（标题 12px；正文 11px、对比 3.36；提示 9.5px、对比 3.36）；`misc-appd-with-ssh.png`。
- 建议：标题与入口同名；提示改为「此功能正在开发，暂不可用」。
- 代码位置：`renderer/src/Panels.tsx:546-557`；`renderer/src/app.css:1022-1023`。

### ACP 接入

**M-20 权限询问框没有说明请求内容，选项是四个同样样式的英文按钮**｜操作流程与反馈｜P1
- 位置：ACP 面板的权限询问对话框。
- 现象：正文只有「Agent 请求权限」；按钮是「Allow once / Allow always / Reject once / Reject always」，四个按钮外观完全相同。
- 为什么是问题：用户不知道 Agent 要写哪个文件、执行什么命令，无法判断该不该允许；允许和拒绝没有视觉区分，容易点错；中文界面里出现全英文选项。
- 证据：`misc-acp-permission-dialog.png`、`misc-acp-permission-dialog-crop.png`（对话框 420×126；正文 11px；四个按钮 11px、高 30、同样的描边样式）。
- 建议：正文写明请求内容（文件路径、命令）；选项改为「允许一次 / 总是允许 / 拒绝一次 / 总是拒绝」；「允许」用主要样式，「拒绝」用次要样式，最危险的选项放最右。
- 代码位置：`renderer/src/Panels.tsx:254-264`；`main/acp.ts:114-123`（广播给界面的说明固定写成「Agent 请求权限」，没有带 Agent 传来的内容）。

**M-21 权限询问框的标题几乎看不见**｜颜色与风格｜P1
- 现象：标题「ACP 权限请求」是深色 rgb(15,23,42)，在深色对话框上对比度 1.1。
- 为什么是问题：对话框最重要的标题读不出来。
- 证据：`misc-acp-permission-dialog-crop.png`（标题 12px，对比 1.1；正文对比 10.98）。
- 建议：标题使用界面的主文字色（对比 15.55）；排查 `.dialog` 的默认文字色。
- 代码位置：`renderer/src/Panels.tsx:255`（标题没有单独设颜色）；`renderer/src/app.css:971`（`.dialog`）。

**M-22 点询问框外面等于选了「允许一次」**｜操作流程与反馈｜P1
- 现象：点对话框外的遮罩，直接按第一个选项作答。
- 为什么是问题：想关掉框看清楚状况的一次误点，就授权了 Agent 的操作。这是授权决定，不能由点空白处代为选择。
- 证据：`misc-acp-permission-after-outside-click.png`（点遮罩后界面提交的选项是 `allow_once`）。
- 建议：点遮罩不作任何回答；必须点选按钮。
- 代码位置：`renderer/src/Panels.tsx:253`。

**M-23 Agent 启动失败或退出后无法重新连接，输入后回车没有反应**｜操作流程与反馈｜P1
- 现象：失败后显示红色提示条，标题旁写「未连接」，但没有「重试」按钮；在输入框打字回车，文字留在输入框里，没有任何提示。Agent 进程退出后同样。
- 为什么是问题：一次超时或退出之后，这个面板就废了，只能关掉重开；用户不知道文字为什么发不出去。
- 证据：`misc-acp-failed-start-failed.png`、`misc-acp-failed-typed-after-fail.png`；`shots/misc-03/misc-acp-exit-exited.png`、`shots/misc-03/misc-acp-exit-typed-after-exit.png`（回车后发送接口被调用 0 次，文字「还在吗」仍在输入框）。
- 建议：失败和断开的提示条里放「重新连接」按钮；未连接时禁用输入框并写「未连接，无法发送」。
- 代码位置：`renderer/src/Panels.tsx:114-117、145、220-224`。

**M-24 发送失败显示成一段「思考」**｜操作流程与反馈｜P2
- 现象：发送超时后，消息列表里多出一行左侧带竖线的灰色小字「✗ agent request timeout: session/prompt」，和 Agent 的思考内容同样式。
- 为什么是问题：出错信息混在正常内容里，不在输入框旁边，也没有重发入口。
- 证据：`misc-acp-prompt-fail-prompt-failed.png`、`misc-acp-prompt-fail-prompt-failed-panel.png`（该行 9.5px、对比 3.36）。
- 建议：失败的消息标成出错状态（红字说明加「重试」按钮），原文放在可展开的详情里。
- 代码位置：`renderer/src/Panels.tsx:150、233`。

**M-25 启动失败显示英文原文，失败后仍写「等待 Agent 启动」**｜文案｜P2
- 现象：红色提示条里是「agent request timeout: initialize」；输入区下方同时写着「（等待 Agent 启动）」。
- 为什么是问题：英文报错普通用户看不懂；已经失败了还显示「等待」，两句话互相矛盾。
- 证据：`misc-acp-failed-start-failed.png`（提示 10px、对比 5.77；「（等待 Agent 启动）」9px、对比 3.36）。
- 建议：写成「Agent 启动超时（10 秒内没有响应）」；失败后去掉「等待 Agent 启动」。
- 代码位置：`renderer/src/Panels.tsx:229`；`main/acp.ts:196`。

**M-26 标题栏的设置按钮点了没有反应**｜操作流程与反馈｜P2
- 现象：标题栏右侧的设置图标（悬停提示「ACP 连接管理」）点击后界面没有任何变化。
- 为什么是问题：一个看起来可点的按钮什么都不做。主进程提供了可用 Agent 列表接口，面板打开时会调用，但列表从不在界面上显示；Agent 固定为内置的 echo。
- 证据：`misc-acp-starting-settings-clicked.png`、`misc-acp-failed-settings-clicked.png`（点击后没有新的接口调用）。
- 建议：连接管理上线前先不放这个按钮；或点击后提示「暂不可用」。
- 代码位置：`renderer/src/Panels.tsx:182-184`（按钮没有点击处理）、`125-127`。

**M-27 「上下文窗口」标签名与实际功能不符，选项是英文**｜文案｜P2
- 现象：输入区左下角的标签写「上下文窗口」，旁边的下拉框选的是模式（default / plan / act）；再旁边又显示一次 Agent 名「echo」，而标题旁已有「echo · ACP」。
- 为什么是问题：标签说错了功能；中文界面里选项是英文；Agent 名重复出现。
- 证据：`misc-acp-starting-connecting.png`（「上下文窗口」8px、对比 3.12；「echo」9px、对比 3.12）；`misc-acp-starting-mode-plan.png`。
- 建议：标签改为「模式」，选项「默认 / 仅计划 / 执行」；去掉重复的 Agent 名。
- 代码位置：`renderer/src/Panels.tsx:293-303`。

**M-28 处理过程中没有「停止」，结束时没有说明**｜操作流程与反馈｜P2
- 现象：Agent 处理时页签和发送键转圈，没有停止按钮；处理结束后转圈消失，界面上没有任何结束说明。
- 为什么是问题：回答太长或跑偏时无法叫停；结束后用户分不清是「回答完了」还是「被中断了」。主进程有取消接口，界面上没有用到；结束时的停止原因也没有显示。
- 证据：`misc-acp-chat-busy.png`、`misc-acp-chat-stopped.png`（两张图除转圈外没有区别）。
- 建议：处理中把发送键换成「停止」；结束后按停止原因显示「已完成」或「已中断」。
- 代码位置：`renderer/src/Panels.tsx:121-124、305-318`。

**M-29 关掉当前会话后消息区变空白**｜操作流程与反馈｜P2
- 现象：有两个会话时关掉当前会话，消息区变为空白，没有自动切到剩下的会话，也没有提示。
- 为什么是问题：看起来像会话内容丢了。
- 证据：`misc-acp-chat-two-sessions.png`、`misc-acp-chat-closed-active.png`。
- 建议：关闭后自动选中相邻的会话；一个会话都没有时显示「新建会话」的空状态。
- 代码位置：`renderer/src/Panels.tsx:157-168、207`。

**M-30 辅助文字只有 8–9.5px，对比度 3.1–3.4**｜字体与排版｜P2
- 现象：标题旁的连接状态（「连接中…」「未连接」「echo · ACP」）是 9px 等宽字、对比 3.36；消息区空状态正文 10px、对比 3.36，提示 9px；「上下文窗口」8px、对比 3.12。
- 为什么是问题：连接状态是判断「能不能发消息」的依据，却是面板里最小最淡的字。
- 证据：`misc-acp-starting-connecting.png`、`misc-acp-starting-connected-panel.png`、`misc-acp-failed-start-failed.png`。
- 建议：辅助文字不小于 10px，颜色提到对比度 4.5 以上。
- 代码位置：`renderer/src/Panels.tsx:178-180、226-229`；`renderer/src/app.css:1022-1023`。

**M-31 消息区空状态写得像输入框占位文字**｜文案｜P3
- 现象：面板刚连上、还没有消息时，中间显示「向 ACP 会话发送…」和「Shift+Enter 换行 · Enter 发送（等待 Agent 启动）」。
- 为什么是问题：以省略号结尾，像一句没写完的占位文字；快捷键说明在输入框没有焦点时也一直显示。
- 证据：`misc-acp-starting-connected.png`、`misc-acp-starting-connected-panel.png`。
- 建议：改为一句完整的引导（「在下方输入框里输入任务，回车发送」），快捷键说明放到输入框的占位文字里。
- 代码位置：`renderer/src/Panels.tsx:225-231`。

### 会话录制与回放

**M-32 所有错误都挤在顶部卡片的一行小字里，还会被截断**｜操作流程与反馈｜P1
- 现象：录制启动失败、回放读取失败、重命名失败时，错误原文都显示在面板最上面的录制状态卡片里：一行 8.5px 的红字，放不下就截断。
- 为什么是问题：错误和出错的文件、操作对不上位置；被截断后看不到原因（例子里的路径只剩开头）；没有重试或关闭的入口。
- 证据：`misc-sesslog-files-start-failed-panel.png`（「EACCES: permission denied, open '/home/developer/.local/sh…」，整行宽 301px、高 12px）；`misc-sesslog-replay-read-failed-panel.png`；`misc-sesslog-rename-rename-failed-panel.png`。 <!-- scan-allow -->
- 建议：错误显示在操作发生的位置——点「录制」显示在状态卡片，点「回放」显示在那个文件所在的行，重命名失败显示在对话框里；先写原因（「没有权限写入录制目录」），原文放详情；提供「重试」。
- 代码位置：`renderer/src/SessLogPanel.tsx:84-100`（错误行在第 99 行）。

**M-33 重命名实际上用不了**｜操作流程与反馈｜P1（需真机确认）
- 现象：重命名对话框里预填的是带 .log 的完整文件名。按代码，确认后会把 .log 一起去掉再改名；主进程在只拿到文件名时取不到目录部分，拼出的路径不对，会报找不到文件。
- 为什么是问题：改完名字文件不是丢了后缀，就是操作直接失败。
- 证据：`misc-sesslog-rename-dialog-crop.png`（标题「重命名录像（当前 sess-1001-20261219-160842.log）：」，输入框预填「sess-1001-20261219-160842.log」）。
- 建议：预填去掉扩展名的部分，保存时补回 .log；主进程用录制目录拼出完整路径。
- 代码位置：`renderer/src/SessLogPanel.tsx:58`；`main/session-log.ts:138-149`。

**M-34 「会话录制」「录像」「会话日志」混用**｜文案｜P2
- 现象：面板叫「会话录制」，分区叫「录像文件」，操作叫「回放」「重命名录像」「删除录像」；文件本身是带时间戳的文本日志（.log），主进程代码里叫 session log。
- 为什么是问题：「录像」会让人以为是屏幕录像；同一个东西三种叫法。
- 证据：`misc-sesslog-files-panel.png`（「录像文件 · 3」）、`misc-sesslog-delete-dialog-crop.png`（「删除录像 sess-….log？」）、`misc-sesslog-rename-dialog-crop.png`。
- 建议：统一为「录制」：面板「会话录制」，分区「录制文件」，操作「回放 / 重命名 / 删除」，确认框「删除这个录制文件？」。
- 代码位置：`renderer/src/SessLogPanel.tsx:67、77、103`。

**M-35 空状态提示指向一个不存在的操作**｜文案｜P2
- 现象：没有文件时提示「无录像 — 在终端标签上点「录制」开始」，但终端标签上没有「录制」按钮；标签右键菜单里是「录制…」，点了只是打开这个面板。
- 为什么是问题：按提示找不到入口。
- 证据：`misc-sesslog-empty-panel.png`（提示 10px、对比 3.36）。
- 建议：提示改为「点右上角「录制」开始记录当前标签」；或让右键菜单的「录制…」直接开始或停止录制。
- 代码位置：`renderer/src/SessLogPanel.tsx:104`；`renderer/src/App.tsx:1453`。

**M-36 删除按钮只有图标**｜各部分之间的一致性｜P2
- 现象：每个文件行有「回放」「重命名」两个带文字的按钮，删除只有一个垃圾桶图标，宽 28、高 24。
- 为什么是问题：同一行的三个操作样式不一致；删除是破坏性操作，却最不显眼、也没有文字说明，只能靠猜图标。
- 证据：`misc-sesslog-files-panel.png`、`misc-sesslog-recording-panel.png`。
- 建议：三个操作统一为图标加文字；删除用红色悬停态，或收进「更多」菜单。
- 代码位置：`renderer/src/SessLogPanel.tsx:115-117`。

**M-37 回放窗口的关闭、重来、倍速不顺手**｜操作流程与反馈｜P2
- 现象：按 Esc 关不掉回放窗口，点窗口外的遮罩反而会关；播完后点「重来」画面是空的，要再点一次「播放」；倍速靠反复点按钮循环切换（1x、2x … 8x）。
- 为什么是问题：误点遮罩会丢失播放位置；「重来」的结果和名字不符；想要 8 倍速要连点多次。
- 证据：`misc-sesslog-replay-restart.png`、`misc-sesslog-replay-speed-2x.png`、`misc-sesslog-replay-speed-8x.png`、`misc-sesslog-replay-dialog.png`（按钮「重来 / 暂停 / 1x」11px、高 30）。
- 建议：Esc 关闭，点遮罩不关闭；「重来」直接从头播放；倍速改成下拉选择。
- 代码位置：`renderer/src/SessLogPanel.tsx:151、167、171`。

**M-38 界面上显示内部编号**｜文案｜P2
- 现象：状态卡片写「当前标签 #1001 未录制」，录制时写「● 1001」。
- 为什么是问题：标签编号是程序内部的标识，用户不知道 1001 是哪个标签。
- 证据：`misc-sesslog-empty-panel.png`、`misc-sesslog-recording-panel.png`（8.5px、对比 3.36）。
- 建议：显示标签标题（如「zsh 1」），「当前标签 zsh 1 未录制」。
- 代码位置：`renderer/src/SessLogPanel.tsx:89、92`。

**M-39 文件信息文字小且淡**｜字体与排版｜P2
- 现象：文件大小和时间是 8.5px（时间对比 3.36），分区标题「录像文件 · 3」9px、对比 3.36，操作按钮文字 9px。
- 为什么是问题：找某个时间的录制时要靠这些时间文字，8.5px 在深色背景上很难读。
- 证据：`misc-sesslog-files-panel.png`（「2.0 M」「12/18 09:30」8.5px；「回放」「重命名」9px、高 24）。
- 建议：文件信息不小于 10px，时间对比度提到 4.5 以上，按钮不小于 10.5px、高 28。
- 代码位置：`renderer/src/SessLogPanel.tsx:103、115-117`；`renderer/src/app.css:1336、1350`。

**M-40 删除确认按钮对比度低，确认文字太长**｜颜色与风格｜P2
- 现象：确认框「删除录像 sess-1001-20261219-160842.log？」里「删除」按钮白字红底对比度 2.77。
- 为什么是问题：破坏性操作的按钮字迹发糊；一长串文件名让问句难读。
- 证据：`misc-sesslog-delete-dialog-crop.png`（「删除」11px、对比 2.77；「取消」对比 10.98）。
- 建议：加深红色底色；文案改为「删除这个录制文件？」，文件名另起一行显示。
- 代码位置：`renderer/src/SessLogPanel.tsx:67`；`renderer/src/app.css:105`。

**M-41 文件列表顺序、日期、大小的写法**｜布局与信息层级｜P3
- 现象：列表旧的在上，新录的文件排在最下面；日期只写「12/18 09:30」，不带年份；大小写「2.0 M」「15.0 K」，不带 B。
- 为什么是问题：刚录完要找的文件在列表末尾；跨年的文件分不出是哪一年。
- 证据：`misc-sesslog-recording-panel.png`（正在录制的文件在第三行）、`misc-sesslog-files-panel.png`。
- 建议：新的在上；今年省略年份、往年显示年份；大小写「15.0 KB」。
- 代码位置：`renderer/src/SessLogPanel.tsx:13-14、105`。

### VNC 与 RDP

**M-42 VNC 连不上时界面没有任何提示**｜操作流程与反馈｜P1
- 位置：快速连接框、新建连接引导窗。
- 现象：输入 vnc:// 地址回车，连接被拒绝后仍停在终端，没有任何提示；在引导窗点「连接」，被拒绝后引导窗直接关闭，也没有提示。
- 为什么是问题：用户不知道是没有连上还是界面没反应，也不知道原因。
- 证据：`misc-vnc-fail-refused-quick.png`、`misc-vnc-fail-refused-wizard.png`、`misc-vnc-fail-rejected.png`（三种情况画面上都没有提示条）；对照 `misc-vnc-fail-toast-reference.png`（其他功能操作后有提示条）。
- 建议：失败时给出提示条「无法连接 192.0.2.10:5900：连接被拒绝」；从引导窗发起的连接失败时不关闭引导窗。
- 代码位置：`renderer/src/App.tsx:570-583`。

**M-43 VNC 的「已连接」不是真的连上，断开和要密码都不处理**｜操作流程与反馈｜P1
- 现象：连接对象一创建，标题栏就写「已连接 192.0.2.10:5900 · RFB」；之后连接被拒或中途断开，标题栏仍是「已连接」，画面全黑。连接过程中画面也是全黑，只有标题栏一行小字（画面中央本应出现的「正在建立 VNC 会话…」不会显示）。
- 为什么是问题：状态显示和事实相反，用户会以为远端黑屏；需要密码时没有输入密码的地方；断开后没有重连入口。
- 证据：`misc-vnc-connect-connecting.png`（「连接 ws://127.0.0.1:5901 …」）、`misc-vnc-connect-ws-closed.png`（连接被拒 3 秒后仍写「已连接」）、`misc-vnc-connect-connected.png`。最后一项（画面中央提示不出现）需真机确认。
- 建议：收到 noVNC 的连接成功事件后再显示「已连接」；处理断开事件，显示「已断开」和「重新连接」按钮；处理需要密码的事件，弹出密码输入；连接中在画面中央显示进度提示。
- 代码位置：`renderer/src/VncView.tsx:29、39、108`（第 108 行判断的是「连接中」开头的文字，而第 29 行写的是「连接 ws://…」，所以中央提示不会出现）。

**M-44 RDP 不可用，但界面上处处可以选**｜操作流程与反馈｜P1
- 现象：引导窗里 RDP 可以选中，可以填主机和用户名，只有一行黄色说明「RDP 直连暂禁用（native 崩溃待修），可先用 VNC」和灰掉的「连接」；快速连接输入 rdp:// 地址，弹出一个带空输入框和「确定」按钮的提示框，并不需要输入任何内容。
- 为什么是问题：没有统一的「不可用」状态，用户要填完表单才发现连不了；提示框多出一个输入框，让人以为要输入什么；「native 崩溃待修」是开发用语。主进程提供了查询 RDP 是否可用的接口，界面没有调用。
- 证据：`shots/misc-02/misc-rdp-entry-rdp-wizard-crop.png`、`misc-vnc-wizard-rdp-form.png`（说明 10px、黄色 rgb(251,191,36)、对比 9.14；「连接」按钮对比 6.91、不可点）；`shots/misc-02/misc-rdp-entry-dialog-crop.png`（说明 12px，下面是空输入框和「取消 / 确定」）。
- 建议：不可用时把 RDP 整项置灰并标「暂不可用」；快速连接输入 rdp:// 时只给说明和「改用 VNC 连接」「知道了」两个按钮，不要输入框；说明文字改为「远程桌面连接暂不可用，可先用 VNC」。
- 代码位置：`renderer/src/SessionManager.tsx:103、136、244-246`；`renderer/src/App.tsx:619`；`preload/index.ts:429-432`（查询 RDP 是否可用的接口，界面没有调用）。

**M-45 VNC、RDP 标题栏显示内部信息，字号 9px**｜文案｜P2
- 现象：标题栏显示「连接 ws://127.0.0.1:5901 …」「· RFB」「双指滚动=滚轮 · 长按=右键」「BGRA 软件帧 · 键码 US 映射」「RDP 预检拦截，未调用 native」。
- 为什么是问题：本机回环地址、协议名、像素格式、事件名都是实现细节，对用户没有意义；操作提示和状态挤在同一行，文字只有 9px。
- 证据：`misc-vnc-connect-connecting-topbar.png`、`misc-vnc-connect-topbar.png`、`misc-rdp-view-topbar.png`、`misc-rdp-view-unreachable.png`（状态文字 9px 等宽，对比 6.63）。
- 建议：状态只写「正在连接 192.0.2.10:5900…」「已连接 · 1920×1080」；操作提示移到画面中央的空状态里；去掉协议和实现细节；字号不小于 10.5px。
- 代码位置：`renderer/src/VncView.tsx:29、102、104`；`renderer/src/RdpView.tsx:30-41、88-90`；`renderer/src/app.css:1813`（`.vnc-stat`）。

**M-46 VNC 工具栏的提示一律是绿色，画质按钮没有变化**｜操作流程与反馈｜P2
- 现象：「发送剪贴板」「截图」「画质」点击后的提示都用绿色成功样式，包括「本地剪贴板为空」「读取剪贴板失败」「无画面可截」「保存失败」这些失败情况；「画质 6」在默认档位点一次数值不变。
- 为什么是问题：失败也显示成成功，会误导用户；点了画质按钮没有任何变化，像是坏了。
- 证据：`misc-vnc-connect-clipboard.png`、`misc-vnc-connect-snapshot.png`、`misc-vnc-connect-quality.png`（点击前后按钮文字都是「画质 6」）。
- 建议：提示按结果分成成功、失败两种样式；画质改成点开选择档位，或修正换档算法。
- 代码位置：`renderer/src/VncView.tsx:70-76`（算法在档位 6 时算出的还是 6）、`119`（提示固定用成功色）。

**M-47 RDP 视图的状态和按钮问题**｜操作流程与反馈｜P2（界面里目前没有入口，需真机确认）
- 现象：端口不通时只在标题栏有一行 9px 小字「端口 3389 不可达（RDP 预检拦截，未调用 native）」；点「重连」后一直停在「重连中…」，连接成功也不变；「分辨率 720p」按钮点了没有反应；全屏后按钮仍写「全屏」。主进程发出的画面、断开、出错事件，类型名和视图监听的不一致：断开和出错时标题栏不变。
- 为什么是问题：连接不上、连接断开这些关键状态只靠一行小字；几个按钮不起作用。RDP 重新启用之前这些必须修好。
- 证据：`misc-rdp-view-unreachable.png`、`misc-rdp-view-reconnecting.png`、`misc-rdp-view-reconnect-ok.png`、`misc-rdp-view-resolution-clicked.png`、`misc-rdp-view-fullscreen.png`、`misc-rdp-view-disconnected-event.png`、`misc-rdp-view-error-event.png`、`misc-rdp-view-bitmap-ignored.png`。
- 建议：预检失败在画面中央显示原因和「重试」；「重连」按连接结果更新状态；没有实现的按钮先去掉；统一事件类型名。
- 代码位置：`renderer/src/RdpView.tsx:42-61、88-90、106-111`；`main/rdp-bridge.ts:14-17`。

### 诊断导出

**M-48 诊断导出成功、失败都没有反馈**｜操作流程与反馈｜P1
- 现象：点「帮助 → 诊断导出」，成功时界面没有任何变化，不显示文件存在哪里；失败（目录没有写权限、接口报错）时同样没有任何提示。
- 为什么是问题：用户不知道有没有导出成功，也找不到导出的文件。
- 证据：`misc-diag-export-ok.png`、`misc-diag-export-failed.png`、`misc-diag-export-rejected.png`（三种情况画面都没有变化）；对照 `misc-diag-toast-reference.png`。
- 建议：成功时提示「诊断信息已导出」并给出文件路径，附带「打开所在文件夹」；失败时说明原因。
- 代码位置：`renderer/src/App.tsx:1286`（没有处理返回结果，失败被直接忽略）；`main/diag-export.ts:114-120`。

**M-49 「导出配置…」实际执行的是诊断导出**｜文案｜P2
- 现象：「文件」菜单里的「导出配置…」和「帮助」菜单里的「诊断导出」调用的是同一个接口，参数相同（带日志和调试信息，不带会话记录）。
- 为什么是问题：菜单名说导出的是配置，实际导出的是诊断信息，内容对不上。另外诊断导出放在「帮助」菜单，而导出类操作一般在「文件」菜单。
- 证据：`misc-diag-file-menu.png`、`misc-diag-export-config.png`、`misc-diag-help-menu.png`（两种调用的参数一致）。
- 建议：「导出配置…」改名为「导出诊断信息…」，或让它真正导出配置；两个入口保留一个。
- 代码位置：`renderer/src/App.tsx:60、112、1286`。

## 四、文案问题

| 原文 | 问题 | 建议改法 |
|---|---|---|
| DNS 标签页首行「正在 DNS 解析 …」 | 与标签页名「DNS」不一致（M-06） | 「正在解析 example.com…」 |
| 网段扫描提示「输入主机后执行…」 | 该页要填的是网段（M-06） | 「输入网段，如 192.0.2.0/24」 |
| 「⏹ 已停止（部分结果）」+「(1-1024 无开放端口)」 | 停止时未扫完却写成全部无开放（M-03） | 「已停止 · 已扫到第 n 个端口，暂未发现开放端口」 |
| 「✓ 探测完成：254 个地址（开指纹可见明细）」 | 没有给出结果，只给了总数（M-08） | 「254 个地址，4 台在线」，下面列出地址 |
| 「✗ 错误: getaddrinfo ENOTFOUND …」 | 底层报错原文（M-09） | 「找不到主机 no-such-host.example，请检查拼写或网络」 |
| 「✗ 错误: Error invoking remote method 'net:ping': EACCES …」 | 带接口名的报错原文（M-09） | 「没有权限发起网络连接」 |
| 「✗ 错误: 格式：192.0.2.1/24:22（掩码 /24-/30）」 | 格式说明用出错样式，术语难懂（M-10） | 「请输入网段，格式 192.0.2.0/24，可加端口 :22」 |
| 「▶ 扫描 192.0.2.0/26 …（/24 约 30-60s）」 | 掩码与实际范围不符（M-10） | 按掩码显示范围与预计耗时 |
| 「✓ seq1 example.com:80 → 12ms」「--- 4/4 成功 ---」 | 调试输出写法（M-17） | 「第 1 次 12 ms」「4 次全部成功 · 最快 11 ms · 最慢 13 ms」 |
| 「服务管理 · AppD」 | 与入口名「AppD 服务管理」不一致（M-19） | 「AppD 服务管理」 |
| 「连接 SSH 后管理远端 systemd 服务单元」 | 暗示连上 SSH 即可用，含内部术语（M-19） | 「此功能正在开发，暂不可用」 |
| 「AppD 服务管理即将上线」 | 可点入口通向未上线功能（M-18） | 上线前隐藏入口 |
| 「Agent 请求权限」 | 没有说明请求内容（M-20） | 写明「Agent 请求写入文件 /path/to/file」等具体内容 |
| 「Allow once / Allow always / Reject once / Reject always」 | 中文界面里的英文选项（M-20） | 「允许一次 / 总是允许 / 拒绝一次 / 总是拒绝」 |
| 「agent request timeout: initialize」 | 英文报错原文（M-25） | 「Agent 启动超时（10 秒内没有响应）」 |
| 「（等待 Agent 启动）」 | 失败后仍显示（M-25） | 仅在启动中显示 |
| 「上下文窗口」 | 标签名与功能不符（M-27） | 「模式」 |
| 「default / plan / act」 | 英文选项（M-27） | 「默认 / 仅计划 / 执行」 |
| 「向 ACP 会话发送…」 | 像没写完的占位文字（M-31） | 「在下方输入框里输入任务，回车发送」 |
| 「✗ agent request timeout: session/prompt」 | 失败信息混在思考内容里（M-24） | 「发送失败：Agent 没有在 30 秒内响应」加「重试」 |
| 「录像文件」「删除录像 …」「重命名录像 …」 | 文本是日志而非录像，叫法混用（M-34） | 「录制文件」「删除这个录制文件？」「重命名」 |
| 「无录像 — 在终端标签上点「录制」开始」 | 指向不存在的操作（M-35） | 「点右上角「录制」开始记录当前标签」 |
| 「当前标签 #1001 未录制」 | 显示内部编号（M-38） | 「当前标签 zsh 1 未录制」 |
| 「连接 ws://127.0.0.1:5901 …」「· RFB」「BGRA 软件帧 · 键码 US 映射」 | 内部实现细节（M-45） | 「正在连接 192.0.2.10:5900…」 |
| 「端口 3389 不可达（RDP 预检拦截，未调用 native）」 | 内部术语（M-45、M-47） | 「无法连接 192.0.2.10:3389，请检查地址和端口」 |
| 「RDP 直连暂禁用（native 崩溃待修）：目标 192.0.2.10。VNC 可用 vnc:// 替代」 | 开发用语，句子生硬（M-44） | 「远程桌面连接暂不可用，可先用 VNC 连接 192.0.2.10」 |
| 「导出配置…」 | 实际是诊断导出（M-49） | 「导出诊断信息…」 |

## 五、没能截到的状态与原因

| 没截到的状态 | 原因 |
|---|---|
| AppD 的服务列表、加载中、空、操作进行中与结果 | 功能没有实现，面板只有一句占位文字，没有这些状态可截。 |
| RDP「不可用」的专门界面 | 界面里没有这种状态：RDP 可以选中、可以填写，只有一行说明和灰掉的「连接」（见 M-44）。 |
| RDP 视图的真实入口 | 界面里没有任何地方能打开 RDP 视图。现有截图是在截图页面里按应用新建 VNC 页签的写法直接追加了一个 RDP 页签得到的，不代表用户能走到的路径。 |
| RDP 连接成功后的画面 | 没有可用的 RDP 主机和桥接服务，只能模拟状态文字。 |
| VNC 真实连接成功后的画面、要求输入密码、使用中远端断开 | 截图环境没有 VNC 桥接服务，连接请求立即被拒绝；只能截到「连接中」「黑屏的已连接」「断开后仍显示已连接」。 |
| ACP 处理过程中用户点「停止」 | 界面上没有停止入口（见 M-28）。 |
| ACP 处理过程中 Agent 退出时多出的「agent exited」提示行 | 截图环境只能让挂起的请求成功返回，不能让它失败；这一行没有截到，现有「退出」截图是 Agent 空闲时退出的画面。 |
| 真实 Agent 发出的权限请求内容 | 主进程发给界面的说明固定是「Agent 请求权限」，和 Agent 实际请求无关。 |
| 网络工具箱的真实耗时、TCP Ping 中途停止生效 | 截图环境里的接口是替身，立即返回；TCP Ping、DNS、网段扫描本身不支持停止。 |
| 重命名成功后的文件列表、真实录制文件的内容 | 重命名在主进程里有缺陷（见 M-33），需真机确认；回放内容用的是按日志格式构造的示例文本。 |
| 诊断导出后的系统通知或文件保存对话框 | 截图环境不是真机，没有系统对话框。 |
| 真机上的字形与字号观感 | 「⏹」在截图环境里缺字形；真机字体和缩放比例不同，8–10px 文字的实际观感需真机确认。 |

## 六、对审视范围的补充

以下几项不在本区域的六个界面块里，但直接关系到这些功能能不能被用到：

1. 快速连接框的占位文字只写了 `ssh://user@host:port ⏎`，没有提示这里也可以输入 `vnc://`、`rdp://`。建议补上（`renderer/src/App.tsx:245`；截图 `misc-vnc-connect-connecting.png`）。
2. 终端标签右键菜单的「录制…」只是打开会话录制面板，并不开始录制，和菜单文字的预期不符（`renderer/src/App.tsx:1453`；见 M-35）。
3. 诊断导出调用时没有带上会话记录（参数 `sess: false`）。如果本意是导出完整诊断信息，需要确认这是否符合预期（`renderer/src/App.tsx:1286`）。

## 七、给汇总者的说明

**截图环境里的假设（替身的应答）**
- 所有地址都是示例值：`example.com`、`192.0.2.0/24` 段、示例路径和用户名。
- 接口都由替身应答：网络探测立即返回固定结果；「进行中」是让替身先不回应，再手动放行。因此进行中画面的停留时间、真实耗时没有参考价值。
- 会话录制文件列表、文件大小、时间、回放内容都是示例数据；回放内容按主进程写盘的格式构造。
- VNC 连接接口返回成功，但截图环境里没有桥接服务，连接请求随后被拒绝。
- Agent 退出通过直接发送退出事件模拟。

**截图环境的不足（建议做公共改进）**
1. 挂起的接口调用只能被放行成功，不能被置为失败。建议增加「以错误结束」的能力，才能截到「处理中出错」的画面。
2. 提示框（带输入框或确认按钮的那种）按 Esc 关不掉。现成的关闭步骤先按 Esc、再找「开始使用 / 知道了 / 关闭」，遇到「取消 / 确定」的提示框关不掉，后续点击会被遮罩挡住。建议把「取消」和右上角关闭图标加进去。
3. 界面里没有入口的视图（如 RDP 视图）没有通用的打开办法。本次是临时在截图页面里追加页签，建议环境提供一个设置页签列表的辅助函数。

**需要真机确认的结论（来自代码阅读或受截图环境限制）**
1. 重命名一定失败或丢后缀（`main/session-log.ts:138-149`）。
2. 网段扫描不论掩码多少都按 /24 扫描（`main/nettool.ts:119-139`）。
3. RDP 主进程发出的事件类型名与视图监听的不一致（`main/rdp-bridge.ts:14-17`、`renderer/src/RdpView.tsx:42-61`）。
4. VNC 视图没有处理断开和需要密码的事件；连接过程中画面中央的提示不会出现。
5. 「⏹」符号在真机字体里是否缺字形。
6. 8–10px 的文字在真机的字体和缩放比例下的实际观感。

**关于截图目录与重跑方法**
- 本区域有效截图共 165 张，报告都引用到了（159 个文件名，全部核对过在磁盘上）：`shots/misc-01` 157 张（主批次）、`shots/misc-02` 4 张（「RDP 入口」场景的补截）、`shots/misc-03` 4 张（「Agent 退出」场景的补截）。每个目录里的 `index.json` 记录了每张图的说明和图中文字的字号、颜色、对比度、位置。
- `shots/misc-01` 里另有 6 张已被取代的旧图（`misc-rdp-entry-quick.png`、`misc-rdp-entry-dialog-crop.png` 和 4 张 `misc-acp-exit-*`），在它的 `index.json` 说明末尾已标注「不作为证据」；以 `misc-02`、`misc-03` 里的同名文件为准。场景中途出错的截图和两个试拍目录（`misc-t1`、`misc-t2`）已删除。
- 场景文件是 `harness/areas/misc/sets.mjs`。重跑整批：在 `harness` 目录下执行 `node shoot.mjs --areas misc --set <新的目录名>`；只重跑个别场景：加 `--only misc-<场景编号>,…`。
