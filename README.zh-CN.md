# PolarisTerm

[English](README.md) | [简体中文](README.zh-CN.md)

PolarisTerm 是运行在 HarmonyOS 个人电脑上的终端与工作站应用。它提供终端会话、文件传输、远程桌面、开发环境工具、通过 HUE 运行时使用的容器，以及内嵌的 OHPCD Runner——电脑通过它领取 CI 任务。

应用基于 Electron 开发，运行在 Electron for OpenHarmony（CPF-Electron）上，打包为 HarmonyOS 应用包（HAP）。主进程运行在 Node.js 上；界面是显示在应用窗口里的 React 应用，终端由 xterm.js 绘制。

## 功能

| 方面 | 内容 |
|---|---|
| 终端会话 | 经 node-pty 的本地 shell、经 ssh2 并带主机密钥核对的 SSH、Telnet 连接、经 Telnet 连接的串口（RFC 2217），以及 HUE 环境里的 shell。会话内支持 ZMODEM 传输。会话按配置和分组管理。 |
| 文件传输 | SFTP 和 FTP 浏览、本地文件操作，以及可暂停、可续传并带带宽上限的传输任务。 |
| 端口转发 | 本地、远程和 SOCKS 转发规则。 |
| 远程桌面 | 经 FreeRDP 的 RDP，以及经 noVNC 的 VNC。 |
| 开发环境 | 检测已安装的工具、流式执行命令、环境变量编辑器；文件访问限于用户主目录和应用的数据目录。 |
| HUE 环境 | 从镜像仓库或 tar 归档导入 OCI 镜像，用 Dockerfile 指令的一个子集构建镜像，在环境里运行任务。运行时来自 [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) 仓库。 |
| Git | 经 isomorphic-git 查看仓库的分支、切换分支和比较文件差异。 |
| 凭据 | 保存会话机密的凭据保险库、SSH 密钥生成、已知主机密钥管理。 |
| 网络工具 | Ping、DNS 查询、端口扫描、地址段扫描和网络唤醒。 |
| 远程访问 | 应用内置的 SSH 服务器，让另一台电脑在这台电脑上得到一个交互式 shell。默认关闭，只接受公钥认证。 |
| 内嵌 Runner | 安装包内嵌 [ohpcd-runner](https://github.com/OpenHarmonyPCDeveloper/ohpcd-runner) 程序，它作为主进程的子进程运行，从 OHPCD 控制端领取任务，或作为自托管 runner 从 GitHub 仓库领取任务。工位令牌和登记票据保存在系统的关键资产存储服务里。 |
| 其他 | 会话日志、经过脱敏的诊断导出、应用内手册、插件，以及 Agent Client Protocol 代理的主机。 |

## 运行环境

安装包面向搭载 arm64 处理器的 HarmonyOS 个人电脑构建，包名是 `com.developed.ohpcd.ai.terminal`。构建在 Windows 上进行。

## 构建

构建需要 Node.js、Python、DevEco Studio 和应用的签名材料。步骤、构建下载的输入以及对安装包做的检查见 [docs/build.md](docs/build.md)。

```powershell
npm ci
powershell -File scripts\build.ps1 -NoInstall -NoDevChannel
```

## 文档

| 文档 | 内容 | 语言 |
|---|---|---|
| [docs/build.md](docs/build.md) | 环境要求、构建步骤、构建输入、对安装包的检查 | [English](docs/build.md)、[简体中文](docs/build.zh-CN.md) |
| [docs/architecture.md](docs/architecture.md) | 进程、模块、内嵌 Runner、HUE、远程桌面、关键资产存储 | [English](docs/architecture.md)、[简体中文](docs/architecture.zh-CN.md) |
| [docs/security.md](docs/security.md) | 构建类型、签名材料、IPC 调用方校验、导航限制、凭据保存 | [English](docs/security.md)、[简体中文](docs/security.zh-CN.md) |
| [docs/troubleshooting.md](docs/troubleshooting.md) | 现象、查看位置、处理办法 | [English](docs/troubleshooting.md)、[简体中文](docs/troubleshooting.zh-CN.md) |
| [docs/known-limitations.md](docs/known-limitations.md) | 不能使用的功能，以及与桌面版 Electron 应用不同的行为 | [English](docs/known-limitations.md)、[简体中文](docs/known-limitations.zh-CN.md) |

## 目录结构

| 路径 | 内容 |
|---|---|
| [`src/main/`](src/main/) | 主进程：会话、传输、转发、开发环境、HUE、Runner 宿主、通往原生库的桥接 |
| [`src/preload/`](src/preload/) | 预加载脚本：窗口与主进程之间的接口 |
| [`src/renderer/`](src/renderer/) | 显示在窗口里的 React 应用 |
| [`native/`](native/) | 关键资产存储模块（`libohasset.so`）的源码 |
| [`hap/ohos_hap/`](hap/ohos_hap/) | HarmonyOS 工程：入口模块（`electron/`）和承载应用目录的模块（`web_engine/`） |
| [`packaging/`](packaging/) | 原生库（`pty/`、`rdp/`）的构建脚本，以及应用目录里的 Node 模块和文件（`app/`、`runtime/`） |
| [`tools/`](tools/) | 构建辅助工具：内嵌 Runner、准备构建输入、对安装包的检查 |
| [`scripts/`](scripts/) | 构建脚本和提交前的扫描脚本 |
| [`deps/`](deps/) | 构建下载的输入的记录：地址、版本、SHA-256 |
| [`tests/`](tests/) | 单元测试和端到端测试 |
| [`licenses/`](licenses/) | 第三方组件的许可证原文 |
| [`docs/`](docs/) | 文档 |

## 开发

```powershell
npm ci
npm run typecheck
npm test
python scripts\scan_before_commit.py
```

参见 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。

## 安全

漏洞请私下报告，见 [SECURITY.zh-CN.md](SECURITY.zh-CN.md)。

## 许可证

MIT，见 [LICENSE](LICENSE)。文档采用 CC-BY-4.0 许可证；第三方组件保留各自的许可证。两者都列在 [NOTICE](NOTICE) 里。商标见 [TRADEMARKS.md](TRADEMARKS.md)。
