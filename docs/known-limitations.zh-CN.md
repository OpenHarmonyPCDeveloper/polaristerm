# 已知限制

[English](known-limitations.md) | [简体中文](known-limitations.zh-CN.md)

本文列出 PolarisTerm 做不到的事，以及它与功能相同的桌面应用通常的做法不同的地方。每一条都注明能看到这项限制的源文件。路径都相对于仓库根目录。

## 1. 安装包与内嵌 Runner

| 限制 | 依据 |
|---|---|
| 用 `scripts\build-release.ps1` 构建的安装包不可调试。系统不允许 Runner 在不可调试的应用里运行，所以这种安装包里的内嵌 Runner 不能运行。用来领取任务的电脑，要用 `scripts\build.ps1 -NoDevChannel` 构建的安装包 | `scripts/build-release.ps1` 文件开头的注释 |
| 任务结束后留下的目录删不掉时，Runner 在这个目录被删除之前不再领取新任务。Runner 页面会写明是哪个目录 | `src/main/runner-host.ts` |
| Runner 超过 3 分钟（或超过它申报的心跳间隔的三倍）没有发来心跳时，主进程再等 30 秒，然后重新启动它。连续第三次出现时，不再重新启动 | `src/main/runner-host.ts` 里的 `runnerHangTimings` |
| 系统的关键资产存储不可用，或者内嵌的 Runner 不支持身份通道时，工位令牌和登记票据保存在 Runner 数据目录里的文件中，而不是关键资产存储里 | `src/main/runner-host.ts`、`src/main/runner-keystore.ts` |

## 2. 终端与网络

| 限制 | 依据 |
|---|---|
| Ping 使用 TCP 连接，不使用 ICMP，因为原始套接字需要 root 权限。被测试的端口不接受 TCP 连接的电脑不会有回应 | `src/main/nettool.ts` |
| Telnet 客户端只协商少数几个选项：接受服务器发来的 `ECHO`、`SGA` 和 `BINARY`，并上报窗口大小。其他选项不协商 | `src/main/telnet.ts` |
| 串口连接是通过 Telnet 的串口连接（RFC 2217） | `src/main/telnet.ts` |
| 远程访问服务只接受公钥，只允许交互式 shell。在远程访问连接上，执行命令、转发 TCP 连接和 SFTP 的请求都会被拒绝；同时打开的会话最多 3 个 | `src/main/remote-access.ts` |
| 点标题栏的关闭按钮会结束所有终端会话，并把窗口收起（最小化），不关闭窗口。鸿蒙电脑上，应用唯一的窗口关闭之后进程随之结束，所以窗口保留、应用继续运行；窗口占用的内存不会释放 | `src/main/index.ts`（`win:close`） |

## 3. 窗口与页面

| 限制 | 依据 |
|---|---|
| 渲染进程不在 Electron 的沙箱里运行（`sandbox: false`） | `src/main/index.ts`（`createWindow()`） |
| 卸载应用时，页面的本地存储会丢失。页面交给主进程的那部分状态，由主进程保存在 `.polaris-state.json` 里，下次启动时交还页面；本地存储里的其他内容不会保留 | `src/main/index.ts` |
| 应用请求使用没有系统标题栏的窗口。Electron 的移植版本不理会这个请求时，系统标题栏保留 | `src/main/index.ts`（`createWindow()`） |
| 应用在窗口显示时把它最大化。Electron 的移植版本不支持最大化时，窗口保持原来的大小 | `src/main/index.ts`（`createWindow()`） |
| 没有保存文件的原生对话框时，改为由页面让用户填写路径 | `src/main/index.ts`（`worker:save-dialog`） |
| 这个平台的加密库不提供 `chacha20-poly1305` 加密算法。应用使用 AES-256-GCM 加密 | `src/main/index.ts`（加密预热部分） |

## 4. 凭据

| 限制 | 依据 |
|---|---|
| 设备上操作系统的安全存储不可用时，凭据保险库用应用数据目录下的一个密钥文件加密。它的保护依靠应用沙箱和文件权限 | `src/main/vault.ts` |

## 5. 开发环境

| 限制 | 依据 |
|---|---|
| 应用沙箱不允许直接读取 shell 配置文件时，环境变量编辑器会报告这一点，页面会告诉用户接下来怎样操作 | `src/main/devenv.ts` 文件开头的注释 |

## 6. HUE 环境

| 限制 | 依据 |
|---|---|
| HUE 环境没有挂载点、叠加文件系统和 chroot。程序能看到镜像里的文件，是因为 `hue-init` 改写了它发出的系统调用的路径 | `src/main/hue.ts`；[ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) 仓库的镜像规范 |
| 在这个平台的 C 库上 `LD_PRELOAD` 不起作用。任务只经 `hue-init` 运行，`libhueshim.so` 不参与 | `src/main/hue.ts` |
| 构建镜像时只支持 `FROM`、`RUN`、`COPY`、`ADD`、`ENV`、`WORKDIR`、`LABEL` 和 `ARG` 指令，其他指令跳过并报告。`RUN` 需要基础镜像里有 `/bin/sh`，所以以 `FROM scratch` 开头的镜像不能使用 `RUN` | `src/main/hue.ts` |
| 镜像里的每个可执行文件都要用用户证书签名，镜像还要自带所需的工具。镜像受到的平台约束列在 ohpcd-hue 仓库的镜像规范里 | ohpcd-hue 仓库的镜像规范 |

## 7. CI Worker、插件与 Agent

| 限制 | 依据 |
|---|---|
| 用 TypeScript 写的 CI Worker 没有实现 buildbot 的 `uploadFile` 和 `downloadFile` 命令。收到这类命令时失败并给出说明 | `src/main/ci-worker-js.ts` |
| 插件在用 `node:vm` 创建的上下文里运行，不在单独的进程里运行 | `src/main/plugins.ts` |
| 在 HarmonyOS 上，应用不能把 Node.js 程序作为子进程启动。因此随应用打包的 Agent 运行在 utility process 里；外部的 Agent 程序由主进程启动，它的输入和输出接到主进程 | `src/main/acp.ts` 文件开头的注释 |

## 8. 诊断

| 限制 | 依据 |
|---|---|
| 电脑上的调试日志（`pty-debug.log`）不做脱敏，只有诊断导出的文件经过脱敏 | `src/main/pty.ts`、`src/main/diag-export.ts` |
