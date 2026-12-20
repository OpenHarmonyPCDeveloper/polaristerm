# 故障排查

[English](troubleshooting.md) | [简体中文](troubleshooting.zh-CN.md)

本文按「现象、原因、处理」列出常见问题。应用菜单项的名称按界面上的写法给出。路径都相对于仓库根目录。

## 1. 先看哪里

| 来源 | 内容 |
|---|---|
| 仓库根目录下的 `build.log` 或 `build-release.log` | 构建脚本做了什么，以及它停止的原因 |
| 电脑临时目录下的 `pty-debug.log` | 主进程的调试日志。每一行带有时间和标明方面的标签，例如 `[ipc]`、`[runner]`、`[hue]`、`[rdp]`。页面写到控制台的信息也在其中 |
| Runner 页面（菜单项 `OHPCD Runner`） | Runner 是否启用、身份怎样保管、为什么不领取任务 |
| 远程访问页面 | 服务的状态和审计记录 |
| 诊断导出（菜单 `帮助` → `诊断导出`） | 把会话日志、调试日志和会话列表收集到一个文件里。除非这次导出关掉了脱敏，地址和凭据都被遮掉。分享之前请先看一遍文件的内容 |

## 2. 构建

| 现象 | 原因 | 处理 |
|---|---|---|
| 构建停止，提示 `FATAL: no signing material` | 环境里没有签名材料 | 设置 `OHPCD_SIGNING_FILE`，或者 `OHPCD_SIGN_CERTFILE`、`OHPCD_SIGN_KEYSTORE`、`OHPCD_SIGN_KEYALIAS`、`OHPCD_SIGN_KEYPWD`、`OHPCD_SIGN_KEYSTOREPWD` 和 `OHPCD_SIGN_PROFILE` 这六个变量。见[构建](build.zh-CN.md) |
| 构建停止，提示 `the development dependencies are not installed` | 还没有运行 `npm ci` | 在仓库根目录运行 `npm ci` |
| 构建停止，提示 `build inputs are not in place` | 某个下载或构建得到的输入缺失，或者哈希不对 | 运行 `powershell -File scripts\get-inputs.ps1 -Check`。它列出缺少的输入，不改动任何东西 |
| 构建停止，提示 `electron-vite build FAILED`，`build.log` 末尾是 `Could not resolve "../build/Release/cpufeatures.node"` | `node_modules` 里有 `cpu-features` 这个包，却没有编译出来的原生库。它是 ssh2 的可选包，而主进程的包里带着一份 ssh2 的代码 | 运行 `node tools\patch-dependencies.mjs` 后重新构建。脚本会去掉 `cpu-features` 和 `buildcheck`，应用不用这两个包。每次构建之前和 `npm ci` 之后，这个脚本也会运行 |
| 构建停止，提示 `a build cache could not be removed` | `hap\ohos_hap` 下的某个构建目录里有文件被程序占用，一直没有释放。hvigor 退出后会这样占用一小会儿 | 稍等片刻后重新构建。提示一直不变时，关闭占用提示里写明的那个目录的程序。目录里只剩下已删除、却仍被别的进程列着的文件时，构建会把它挪到缓存目录下的 `stale` 目录，然后继续；`build.log` 里有一行说明 |
| 构建停止，提示 `development-only code is in the staged bundles` | 用 `-NoDevChannel` 构建的安装包里有属于开发版的代码 | 不含这段代码的构建类型没有生效。发现的标记写在提示信息和 `build.log` 里 |
| 构建停止，提示 `dev build flavor did not take effect` | 不带 `-NoDevChannel` 构建的安装包里没有开发专用代码 | 开发版构建类型没有生效。不带这个开关构建的安装包只用于开发用的电脑 |
| 构建停止，提示 `the main bundle in the HAP has no IPC caller guard` 或 `… no main-window navigation guard` | 主进程代码里没有主窗口的这两项核对 | 见[安全](security.zh-CN.md)第 3 节。每一份安装包都必须含有它们 |
| 构建停止，提示 `runner signature / permission check FAILED` | 对安装包里内嵌 Runner 的检查没有通过 | `tools\hap_check_runner.py` 的输出在构建日志里，其中写明是哪一项没有通过 |
| 安装包构建好了，但没有装到设备上 | 脚本只在指定了设备时才安装 | 运行 `scripts\build.ps1 -DeviceSerial <序列号>`。不带 `-NoInstall` 时必须给出设备的序列号 |
| 构建时提示构建配置文件曾被留有签名值 | 上一次构建没有正常结束 | 不需要处理。本次构建之前脚本已经把构建配置文件恢复 |
| 安装包里没有 `libohasset.so` | 这台电脑上还没有构建这个模块 | 运行 `tools\build-asset-store.ps1`。它的日志是 `build-asset-store.log` |

<!-- 提示信息：scripts/build.ps1、scripts/build-release.ps1、tools/build-asset-store.ps1。 -->

## 3. 终端与连接

| 现象 | 原因 | 处理 |
|---|---|---|
| 本地终端提示 PTY 后端不可用 | 加载不了 node-pty 模块 | 在 `pty-debug.log` 里找标签为 `[require-node-pty]` 的那一行 |
| SSH 连接停住，页面要求确认密钥指纹 | 这台主机还没有保存过 | 把指纹与服务器上的指纹核对，然后确认或拒绝 |
| SSH 连接被拒绝，原因是主机密钥对不上 | 保存的主机密钥与服务器现在出示的密钥不同 | 确认服务器是否重新安装过。确知原因后，在列出已知主机的页面上删除这台主机的记录 |
| HUE 环境里的终端显示一段错误，而不是 shell | 镜像不存在；`hue-init` 还没有提取；或者镜像里没有 shell | 使用已经导入的镜像的名称。提示里写明 `hue-init` 没有提取时，重启应用。镜像里必须有它所用的 shell，默认是 `/bin/sh` |
| 无法使用 RDP 远程桌面 | 加载不了 RDP 的原生模块 | `pty-debug.log` 里标签为 `[rdp]` 的行写有原因。安装包里必须有 `librdp_node.so` |
| 重新安装后，页面的设置丢了 | 卸载应用时，页面的本地存储不会保留 | 只有 `.polaris-state.json` 里的状态会被恢复，其他选项需要重新设置 |

## 4. 远程访问服务

| 现象 | 原因 | 处理 |
|---|---|---|
| 另一台电脑连不上 | 服务没有开启 | 服务在安装后是关闭的。在远程访问服务的设置里打开它 |
| 另一台电脑的密钥被拒绝 | 这把密钥还没有被信任 | 打开配对窗口，让另一台电脑在 60 秒内连接。窗口内出现的第一把没见过的密钥会被信任 |
| 密钥已被信任，地址仍被拒绝 | 这个地址被封禁 | 一个地址失败 5 次后会被封禁 30 分钟，之后逐次加长。服务的审计记录里有封禁的记录 |
| 服务被打开过，现在却是关闭的 | 服务自行关闭 | 一天内失败达到 20 次时，服务自行关闭。查看审计记录，然后重新打开服务 |

<!-- 服务的规则：src/main/remote-access.ts。 -->

## 5. 内嵌 Runner

| 现象 | 原因 | 处理 |
|---|---|---|
| Runner 页面提示内嵌的 Runner 不可用 | 安装包不可调试，系统因此不让 Runner 运行 | 用 `scripts\build.ps1 -NoDevChannel` 构建，得到可调试的安装包 |
| Runner 一直在等待，不去连接 | 它需要登记票据 | Runner 页面会显示它在等待票据。为控制端提供一份登记票据；票据文件变化后 Runner 会重新启动 |
| Runner 页面显示配置有误 | Runner 以退出码 4 结束 | 按提示修改配置。配置变化之前 Runner 不会被重新启动 |
| Runner 页面提示连不上控制端 | 控制端没有响应 | 检查控制端的地址和网络 |
| Runner 页面提示有目录删不掉 | 任务结束后留下的目录没能删除 | 页面上写有这个目录的路径。删除它之后，Runner 会继续领取任务 |
| Runner 被重新启动了几次，现在停了 | 它连续三次没有发来心跳 | 阅读 `pty-debug.log` 里标签为 `[runner]` 的行，然后在页面上重新启动 Runner |
| 向 GitHub 登记失败 | 登记令牌、仓库、名称或标签没有被接受 | 失败的提示信息里不包含令牌。检查设置，然后换一份有效的登记令牌重新登记 |

<!-- 退出码和 Runner 页面上的说明：src/main/runner-host.ts。 -->

## 6. HUE 环境

| 现象 | 原因 | 处理 |
|---|---|---|
| 构建镜像时提示某条指令不支持 | 这条指令不在支持的指令之列 | 只使用 `FROM`、`RUN`、`COPY`、`ADD`、`ENV`、`WORKDIR`、`LABEL` 和 `ARG`。见[已知限制](known-limitations.zh-CN.md) |
| 任务看不到镜像里的某个文件 | 这个文件不在镜像里，或者它的路径没有被转换 | 转换规则写在 [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) 仓库的文档里 |
| 从镜像仓库导入镜像时中途停止 | 连不上镜像仓库，或者某一层的 SHA-256 与清单里写的不一致 | 阅读页面上的导入提示，然后重新导入 |

## 7. 提交之前

| 现象 | 原因 | 处理 |
|---|---|---|
| 运行 `python scripts\scan_before_commit.py` 后输出了若干行，退出码为 1 | 将要提交的某个文件里有凭据、带具体取值的令牌或口令赋值、内部地址、个人路径，或者文件名属于不该入库的文件名 | 每一行写明一个文件、一行和类别。处理这个位置上的内容。注释里的示例可以加上 `scan-allow` 标记；凭据、文档里的口令和文件名三类不能用这个标记跳过 |
| 持续集成在扫描这一步失败 | 被跟踪的文件里有上面这些内容之一 | 运行 `python scripts\scan_before_commit.py --all`，按它报告的位置处理 |
