# 安全

[English](security.md) | [简体中文](security.zh-CN.md)

本文说明 PolarisTerm 怎样保护电脑和电脑上的数据：构建时怎样决定哪些内容进安装包，签名材料从哪里来，谁可以调用主进程，凭据怎样保存，远程访问服务允许什么。路径都相对于仓库根目录。报告问题请见 [SECURITY.zh-CN.md](../SECURITY.zh-CN.md)。

## 1. 构建类型

构建时决定安装包里有没有开发专用代码。环境变量 `OHPCD_BUILD_FLAVOR` 的值为 `dev` 时是开发版；取其他值或不设置时，构建出的安装包不含开发专用代码（`electron.vite.config.ts`）。这部分代码都在常量 `__OHPCD_DEV_BUILD__` 之后，没有选中开发版时不会编进包里。

<!-- 构建脚本：scripts/build.ps1 与 scripts/build-release.ps1，见两个文件开头的注释。 -->
| 构建命令 | 构建类型 | 安装包的构建模式 | 内嵌 Runner |
|---|---|---|---|
| `scripts\build.ps1 -NoDevChannel` | 不含开发专用代码 | 可调试 | 能运行 |
| `scripts\build.ps1` | 含开发专用代码 | 可调试 | 能运行 |
| `scripts\build-release.ps1` | 不含开发专用代码 | 发布 | 不能运行 |

构建脚本在某项检查不通过时停止。检查项包括：

- 用 `-NoDevChannel` 构建出的安装包里不能有开发专用代码的标记；不带这个开关构建出的安装包里必须有这些标记。
- 每个安装包都必须含有主进程的 IPC 调用方核对和主窗口的导航核对（第 3 节）。
- `tools/hap_check_runner.py` 打开安装包，核对内嵌的 Runner 在包里、它的字节与签名过的文件一致、它在 `module.json5` 里有登记，以及它的代码签名仍然存在。

开发专用代码不应到达一台用于工作的电脑，它们的作用见第 4 节。

## 2. 签名材料

签名材料在构建时从环境变量读取：可以是由 `OHPCD_SIGNING_FILE` 指定的 JSON 文件，也可以是 `OHPCD_SIGN_CERTFILE`、`OHPCD_SIGN_KEYSTORE`、`OHPCD_SIGN_KEYALIAS`、`OHPCD_SIGN_KEYPWD`、`OHPCD_SIGN_KEYSTOREPWD` 和 `OHPCD_SIGN_PROFILE` 这六个变量。构建脚本只在运行构建工具期间把它们写进 HarmonyOS 工程的构建配置文件，并在每一条退出路径上把文件恢复原样。构建配置文件不处于提交时的状态，构建停止。签名材料不在仓库里。

<!-- 依据：scripts/common.ps1 与 scripts/build.ps1。 -->

## 3. 窗口与页面

<!-- 窗口选项：src/main/index.ts 里的 createWindow()。页面策略：src/renderer/index.html。 -->
| 设置 | 取值 | 作用 |
|---|---|---|
| 上下文隔离 | 开启 | 页面和预加载脚本运行在彼此隔离的上下文里 |
| 页面里的 Node.js | 关闭 | 页面不能使用 Node.js |
| 渲染进程的沙箱 | 关闭（`sandbox: false`） | 渲染进程不在 Electron 的沙箱里运行 |
| 预加载脚本 | `out/preload/index.js` | 页面与主进程之间唯一的接口 |
| 页面的内容安全策略 | `default-src 'self'`，另有下面说明的放行项 | 限制页面从哪里加载资源、向哪里发起连接 |

内容安全策略规定：页面的脚本、样式和其他资源只能来自页面自己的源。放行两项：内联样式，以及嵌在页面里的字体。页面的连接只能发往页面自己的源，以及回环网络接口上的 HTTP 和 WebSocket 地址，端口不限。

**调用主进程时核对调用方。** 在其他模块注册通道之前，`src/main/ipc-guard.ts` 先包装 `ipcMain.handle` 和 `ipcMain.on`。调用方不是主窗口，或者来自主窗口里的子框架时，调用被拒绝；取不到调用方信息的调用照常处理。被拒绝的调用会写进调试日志，调用方得到错误 `ipc: untrusted sender`。

**主窗口只显示应用自己的页面。** 导航到别的地址会被拦下（`src/main/index.ts` 里的 `will-navigate`）。开发版里，应用自己的页面是开发服务器这个源下的所有页面；安装包里，是渲染层目录下的所有文件。

**不打开第二个窗口。** 页面请求打开新窗口会被拒绝。请求里的网页地址，以及经 `misc:open-external` 传入的网页地址，交给系统浏览器打开；其他协议的地址不转交。

## 4. 开发专用代码

下面的代码只编进开发版。它们不做身份校验，只用于开发用的电脑：

| 代码 | 作用 | 怎样开启 |
|---|---|---|
| 直接测试通道（`src/main/index.ts` 里的 `initE2eDirectChannel()`） | 在 18222 端口上的一个 HTTP 服务，在所有网络接口上监听。它能在页面里执行一个测试步骤、运行一条命令，或在页面里执行代码 | 页面启动时请求、应用数据目录里的一个文件，或一个环境变量 |
| 截图服务的轮询（`initShotService()`） | 读取共享临时目录里的一个文件，在页面里执行它的内容 | 文件存在时 |
| 指定另一份 Runner 二进制（`src/main/runner-host.ts`） | 用配置里写明的 Runner 二进制，而不是内嵌的那一份 | 配置里的一个字段 |

<!-- 依据：src/main/index.ts 与 src/main/runner-host.ts，位于常量 `__OHPCD_DEV_BUILD__`（src/main/build-flags.d.ts）之后的代码。 -->

含这些代码的安装包不对外分发。用 `-NoDevChannel` 构建的安装包里若含有这些代码，构建脚本 `build.ps1` 会停止。

## 5. 凭据

<!-- 依据：src/main/vault.ts、src/main/keys.ts、src/main/sessions.ts、src/main/ssh.ts、src/main/runner-keystore.ts、src/main/runner-host.ts、src/main/runner-github.ts。 -->
| 内容 | 保存方式 |
|---|---|
| 保存的密码、密钥口令、ECS Worker 的引导令牌和机密、应用生成的私钥 | 保存在凭据保险库里，即应用数据目录下的 `vault.json`。每一条都用 AES-256-GCM 加密。密钥来自两处之一：启动时用操作系统的安全存储做一次加密和解密，都成功时使用它；否则使用应用数据目录下的设备密钥文件 `master.key`，它的保护依靠应用沙箱和文件权限 |
| 应用生成的私钥 | 私钥在保险库里。文件 `keys/<名称>.key` 只有一个标记，`keys/<名称>.pub` 是公钥 |
| SSH 服务器的主机密钥 | 保存在应用数据目录下的 `known_hosts.json` 里。主机保存过的密钥对不上时，拒绝连接；主机还没有保存过时，要等用户在页面里确认它的密钥指纹之后才连接。连接回环网络接口时连到的是应用内置的测试服务器，它的密钥不经询问直接信任 |
| 内嵌 Runner 的工位令牌和登记票据 | 经 `libohasset.so` 保存在系统的关键资产存储里；Runner 通过身份通道取得它们，不把它们写进文件。关键资产存储或身份通道不可用时，Runner 把它们保存在自己数据目录里的文件中。主进程经手令牌期间，把自己标记为不可转储 |
| GitHub 的登记令牌 | 登记命令运行期间，保存在一个只有本用户能读的文件里；命令结束后删除这个文件 |
| Runner 的配置 | 保存在一个只有本用户能读的文件里 |

开发环境的文件通道不能读写 Runner 的数据目录（第 7 节）。

## 6. 远程访问服务

远程访问服务是应用内置的一个 SSH 服务器。它让另一台电脑在这台电脑上打开一个交互式 shell，使用的终端代码与本地标签页相同。

<!-- 依据：src/main/remote-access.ts，见文件开头的注释。 -->
| 规则 | 取值 |
|---|---|
| 安装后的状态 | 关闭 |
| 监听的网络接口 | `local`：只监听回环网络接口。`lan`：监听所有网络接口，但来源地址不是私有地址的连接被拒绝。`all`：监听所有网络接口。切换到 `all` 的操作会写进审计记录 |
| 端口 | 2222，在设置里改过时以设置为准 |
| 认证 | 只接受公钥，不接受密码 |
| 信任一把密钥 | 只在用户打开的 60 秒配对窗口内进行。窗口内出现的第一把没见过的密钥被信任 |
| 认证失败 | 同一个地址失败 5 次后把它封禁 30 分钟；之后再被封禁，时长每次加倍，最长 24 小时。一天内失败达到 20 次时，服务自动关闭 |
| 会话 | 同时最多 3 个。30 分钟没有流量的会话被关闭 |
| 允许的通道 | 只有交互式 shell。执行命令、转发 TCP 连接和使用 SFTP 的请求都被拒绝 |
| 停止 | 用户停止服务时，服务的自动启动同时关闭 |

## 7. 开发环境的文件访问

开发环境的文件通道（`devenv:fs-read`、`devenv:fs-write`、`devenv:fs-stat`、`devenv:fs-delete`）只接受位于用户主目录或应用数据目录之内的路径。检查同时针对经 `path.resolve()` 处理后的路径和跟随符号链接之后的路径。落在 Runner 数据目录里的路径，两种形式都被拒绝。

<!-- 依据：src/main/devenv.ts 里的 dvAllowed()，以及 src/main/runner-policy.ts 里的 isRunnerDataPath()。 -->

## 8. 诊断导出

诊断导出把会话日志、调试日志和会话列表收集到一个文件里。写入之前先做脱敏（`src/main/diag-scrub.ts`）：IPv4 地址只保留最后一段；长的十六进制串只保留前 8 位；名称匹配 `token|password|passwd|secret|ticket|authorization|api[_-]?key|private[_-]?key` 的字段，取值换成 `***`；`Bearer` 和 `Basic` 后面的凭据换成 `***`。除非用户在某次导出时关掉，脱敏默认开启。电脑上的调试日志（`pty-debug.log`）本身不做脱敏，只有导出的文件经过脱敏。

## 9. HUE 环境

HUE 环境以应用自己的权限运行。它不使用挂载点、叠加文件系统或 chroot；程序之所以能看到镜像里的文件，是因为 `hue-init` 跟踪这个程序并改写它发出的系统调用的路径参数（`src/main/hue.ts`，以及 [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) 仓库）。每个任务有自己的私有主目录和私有临时目录。镜像保存在应用数据目录下的 `hue/` 里。

## 10. 插件与 Agent

插件在用 `node:vm` 创建的上下文里运行，只得到清单里的权限允许它使用的接口。插件从应用目录的 `plugins/` 或应用数据目录的 `plugins/` 加载。Agent 是用户配置的一个程序，主进程启动它并与它交换 JSON-RPC 消息（`src/main/plugins.ts`、`src/main/acp.ts`）。

## 11. 提交之前的检查

`scripts\scan_before_commit.py` 在将要提交的文件里查找凭据、带具体取值的令牌或口令赋值、内部地址、个人路径，以及不该入库的文件名，并报告位置。持续集成用它扫描全部被跟踪的文件。改动代码的合并请求还要通过类型检查和单元测试（`.github/workflows/ci.yml`）。
