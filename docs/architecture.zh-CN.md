# 架构

[English](architecture.md) | [简体中文](architecture.zh-CN.md)

本文说明 PolarisTerm 由哪些部分组成、它们怎样协同：进程、主进程的模块、HarmonyOS 安装包、内嵌 Runner、HUE 环境、远程桌面，以及数据存放在哪里。路径都相对于仓库根目录。安装包怎样构建见[构建](build.zh-CN.md)，谁可以调用什么见[安全](security.zh-CN.md)。

## 1. 进程

PolarisTerm 是一个 Electron 应用，由三部分代码组成：

| 部分 | 运行位置 | 源码 | 作用 |
|---|---|---|---|
| 主进程 | 应用进程内的 Node.js | `src/main/` | 管理会话、传输、凭据、Runner，以及对原生库的调用 |
| 预加载脚本 | 页面里，界面加载之前 | `src/preload/index.ts` | 把主进程的通道作为 `window` 上一个名为 `terminal` 的对象交给页面 |
| 渲染层 | 页面里 | `src/renderer/` | React 界面。用 xterm.js 绘制终端，不能访问 Node.js |

主进程会启动下面这些程序：

| 程序 | 启动者 | 用途 |
|---|---|---|
| 内嵌的 Runner（`ohpcd-runner`） | `src/main/runner-host.ts`，作为子进程 | 从 OHPCD 控制端或 GitHub 仓库领取任务（第 5 节） |
| `hue-init` | `src/main/hue.ts`，以及 `src/main/index.ts` 里的终端会话代码 | 在 HUE 环境里运行命令或 shell（第 6 节） |
| 本地 shell | `src/main/pty.ts`，经 node-pty | 本地终端会话 |
| Agent 进程 | `src/main/acp.ts` | 使用 Agent Client Protocol 的 Agent（第 9 节） |
| 开发环境工具的命令 | `src/main/devenv.ts` | 工具检测和包管理（第 7 节） |

应用就绪后（`src/main/index.ts` 里的 `app.whenReady()`），主进程依次启动：凭据保险库、会话配置、Agent 配置、已知主机密钥、只在开发版构建里存在的服务、ECS Worker 和 CI Worker、远程访问服务、窗口、开发环境、HUE、任务环境、Runner 宿主、插件。开发环境、HUE、任务环境和 Runner 宿主各自单独启动，其中一个出错不影响窗口打开。

点标题栏的关闭按钮不会结束应用：所有终端会话被关闭，窗口收起（最小化）。Runner 继续运行并继续领取任务。应用通过「退出」命令结束，退出之前先让 Runner 停下来；系统关闭窗口时，应用同样结束。

## 2. HarmonyOS 安装包

应用是一个 HarmonyOS 应用包（HAP），由 `hap/ohos_hap/` 下的工程构建。

<!-- 模块：hap/ohos_hap/electron/src/main/module.json5 与 hap/ohos_hap/web_engine/src/main/module.json5。各个文件由哪一步放进包里：scripts/get-inputs.ps1、tools/embed-runner.js、tools/build-asset-store.ps1。 -->
| 模块 | 类型 | 内容 |
|---|---|---|
| `electron` | 入口模块 | 应用的 Ability。`EntryAbility` 继承自 `web_engine` 模块的 `WebAbility`。它的 `libs/arm64-v8a/` 目录存放 Electron 引擎的库和应用自己的原生库，`ohpcd-runner/` 下存放内嵌的 Runner；`module.json5` 在 `executableBinaryPaths` 里登记了它 |
| `web_engine` | 共享包（`har`） | 应用目录，即模块资源里的 `resources/resfile/resources/app/`，以及应用的权限声明 |

安装包里有什么，以及它是由哪一步放进去的：

| 安装包里的内容 | 放入的步骤 |
|---|---|
| Electron 引擎：`libelectron.so`、`libffmpeg.so`、`libadapter.so`、`libc++_shared.so` 和运行时文件 | `scripts/fetch-engine.ps1` |
| 本地终端：`libpty_pty.so`、`libnapi_bridge.so` | `packaging/pty/build_pty.ps1` |
| 远程桌面：`librdp_node.so` | `packaging/rdp/build.ps1` |
| 关键资产存储：`libohasset.so` | `tools/build-asset-store.ps1`，源码是 `native/asset-store/asset_store.c` |
| HUE 运行时：`hue-init`、`libhueshim.so` | `tools/stage-hue.ps1` |
| 应用目录里的 Node 模块和文件（`node_modules/`、`plugins/`、`agent/`、`docs/MANUAL.md`、`package.json`） | `tools/stage-runtime.ps1`，来源是 `packaging/runtime/` 和 `packaging/app/` |
| 内嵌的 Runner | `tools/embed-runner.js` |
| 主进程、预加载脚本和界面页面（`out/`） | 构建脚本，来源是 `src/` |

`scripts/get-inputs.ps1` 运行前五步。这些步骤下载的内容的地址、版本和 SHA-256 记录在 `deps/` 下的文件里。主进程用 `process.dlopen` 加载原生模块（`src/main/rdp-bridge.ts`、`src/main/runner-keystore.ts`）。

## 3. 主进程的模块

| 方面 | `src/main/` 下的模块 |
|---|---|
| 启动、窗口、会话通道 | `index.ts`、`ipc-guard.ts`、`build-flags.d.ts` |
| 终端会话 | `pty.ts`（本地 shell）、`ssh.ts`（SSH）、`telnet.ts`（Telnet，以及经 Telnet 连接的串口）、`sessions.ts`（配置和分组）、`ssh-agent.ts`、`session-log.ts` |
| 文件与传输 | `xfer.ts`（SFTP 和传输队列）、`ftp-bridge.ts`、`fwd.ts`（端口转发） |
| 网络工具 | `nettool.ts` |
| 凭据 | `vault.ts`、`keys.ts` |
| 远程访问服务 | `remote-access.ts` |
| 开发环境 | `devenv.ts`、`discovery-seed.ts` |
| HUE | `hue.ts`、`task-env.ts`、`task-runner.ts` |
| 远程桌面 | `rdp-bridge.ts`、`vnc-bridge.ts` |
| 内嵌 Runner | `runner-host.ts`、`runner-channel.ts`、`runner-keystore.ts`、`runner-github.ts`、`runner-policy.ts`、`runner-jobfile.ts`、`runner-workdir.ts` |
| ECS Worker 和 CI Worker | `ecs-worker.ts`、`task-env.ts`、`task-runner.ts`、`ci-worker.ts`、`ci-worker-js.ts`、`pb/` |
| 扩展 | `plugins.ts`、`agents.ts`、`acp.ts`、`db-bridge.ts`、`git-bridge.ts` |
| 诊断 | `diag-export.ts`、`diag-scrub.ts` |

所有会话使用同一组通道：页面按会话编号写入、调整大小、关闭会话，输出经 `pty:data` 和 `pty:exit` 送回。`index.ts` 按会话的类型把每次调用交给对应的模块。

## 4. 窗口与界面

主进程只打开一个窗口：带预加载脚本，开启上下文隔离，页面里没有 Node.js。页面是应用目录里的 `out/renderer/index.html`。预加载脚本把主进程的通道作为一个对象交给页面，页面只通过这个对象调用主进程。应用不会再打开别的窗口：页面请求打开新窗口会被拒绝，其中的网页地址交给系统浏览器打开。

页面把一部分状态保存在页面的本地存储里。卸载应用时页面的本地存储会丢失，所以页面还把这些状态交给主进程，由主进程写入用户主目录下的 `.polaris-state.json`，下次启动时再交还给页面。

## 5. 内嵌 Runner

PolarisTerm 内嵌 [ohpcd-runner](https://github.com/OpenHarmonyPCDeveloper/ohpcd-runner)。它从 OHPCD 控制端领取任务，或者作为自托管 runner 从 GitHub 仓库领取任务。

- **二进制文件。** Runner 是安装包里的一个原生可执行文件，位于入口模块的 `libs/arm64-v8a/ohpcd-runner/ohpcd-runner`，由 `tools/embed-runner.js` 放入。它来自哪个发布版本记录在 `deps/runner.json` 里。
- **宿主。** `src/main/runner-host.ts` 启动 Runner、监视它并重新拉起它。交给 Runner 的环境变量只有 `PATH` 和 `HOME`，应用自己的环境变量不会传给它。配置是 Runner 数据目录下的 `config.json`；Runner 的数据目录是应用数据目录下的 `ohpcd-runner/`。
- **任务的文件。** 每个任务在用户主目录下有一个工作目录。主目录下建不出目录或写不进文件时，改用 Runner 数据目录下的 `work` 目录（`src/main/runner-workdir.ts`）。
- **身份。** 工位令牌和登记票据保存在下面两种位置之一（`src/main/runner-keystore.ts`、`src/main/runner-channel.ts`）：

| 身份保管方式 | 何时使用 | Runner 怎样取得身份 |
|---|---|---|
| `keystore` | 系统的关键资产存储可用，并且内嵌的 Runner 支持身份通道 | Runner 以 `--identity-fd` 启动。它经一条套接字向主进程索取身份，这条套接字作为 3 号文件描述符交给它；登记或续期得到的新身份也经这条套接字交回。主进程通过 `libohasset.so` 保存 |
| `file` | 其余情况 | Runner 自己把身份保存在 `state/worker.json`，登记票据从数据目录里的票据文件读取 |

- **重新启动。** Runner 退出后宿主怎么做，取决于它的退出码：

| 退出码 | 宿主的做法 |
|---|---|
| 4 | 配置有误。不重新启动，Runner 给出的报错留给页面看 |
| 5 | Runner 需要登记票据。等票据文件变化之后再重新启动 |
| 6 | Runner 运行期间身份通道断开。重新启动 Runner，并重新建立通道 |
| 其他 | 隔一段时间后重新启动：间隔从 5 秒起逐次加倍，最长 60 秒；连续重新启动 12 次之后每次等 10 分钟。一次运行达到 60 秒以上，重新开始计数 |

- **GitHub。** `src/main/runner-github.ts` 让 Runner 向 GitHub 仓库登记。登记令牌写在一个只有本用户能读的文件里交给 Runner，登记命令结束后删除这个文件。
- **页面能看到的内容。** 页面得到的是 `src/main/runner-policy.ts` 里 `publicConfig()` 列出的字段，以及 Runner 的状态。页面里显示的任务输出由 `src/main/runner-jobfile.ts` 从 Runner 的任务记录里读取。
- **开发环境的文件通道不能访问 Runner 的数据目录**（`src/main/runner-policy.ts` 里的 `isRunnerDataPath()`）。

Runner 只能在可调试的安装包里运行。用发布构建模式生成的安装包里，系统不允许它运行，见[构建](build.zh-CN.md)。

<!-- 退出码和间隔：src/main/runner-host.ts 里的常量和退出处理代码。 -->

## 6. HUE 环境

HUE（Harmony Usermode Engine）不用挂载点、叠加文件系统或 chroot，就在电脑上运行 OCI 镜像里的软件。路径转换由 [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) 仓库的运行时完成：`hue-init` 启动一个程序，用 ptrace 跟踪它，改写它发出的系统调用的路径参数。`src/main/hue.ts` 是管理镜像、构建和任务的引擎：

- **存储。** 镜像、镜像的层以及镜像和任务的记录保存在应用数据目录下的 `hue/` 里，子目录有 `blobs/`、`roots/`、`meta/`、`tmp/`、`cache/` 和 `transfer/` 等。
- **导入。** 可以从镜像仓库拉取镜像（清单、清单列表和各个数据块，各自核对 SHA-256），也可以导入 `docker save` 格式或 OCI 布局的 tar 归档。根文件系统逐层解包，并处理 white-out 文件。
- **构建。** 用包含 `FROM`、`RUN`、`COPY`、`ADD`、`ENV`、`WORKDIR`、`LABEL`、`ARG` 指令的文件构建镜像。不支持的指令跳过并报告。
- **任务。** 任务作为一个独立的 `hue-init` 子进程运行。它有自己的私有主目录、私有临时目录和工作目录，并得到变量 `HUE_IMAGE_ROOT`、`HUE_JOB_HOME`、`HUE_JOB_TMP` 和 `HUE_HOME_REAL`。默认在任务结束后删除它的目录。
- **环境里的终端。** 在 HUE 环境里打开终端会话时，经 `hue-init` 启动镜像里的 shell。
- **任务环境。** `src/main/task-env.ts` 和 `src/main/task-runner.ts` 运行 ECS 控制端分派的任务：先执行用户的清理命令，再部署所选镜像的环境，然后执行任务的各个步骤，接着执行用户的后清理命令，最后删除过期的任务目录。

## 7. 开发环境

`src/main/devenv.ts` 为开发环境页面提供这些功能：

- 流式执行命令，逐行输出，可取消，结束时给出退出码和用时；
- 文件访问，限于用户主目录和应用数据目录，写文件之前做轮换备份；
- 检测已安装的工具，包括 shell、包管理器、Python 和 Conan；
- 包操作，以及全局安装的 npm 包列表；
- 开发环境的发现文档：从服务器取得，首次启动时使用 `discovery-seed.ts` 里的一份副本。

环境变量编辑器修改的是用户主目录下的 shell 配置文件。

## 8. 远程桌面

| 协议 | 显示方式 |
|---|---|
| RDP | 主进程加载 `librdp_node.so`，它是由 FreeRDP 3 构建的模块（`packaging/rdp/`）。每一帧作为图像数据经 `rdp:event` 通道送给页面，页面经 `rdp:mouse` 和 `rdp:key` 把鼠标和按键事件送回。`rdp:selftest` 检查这个模块能否工作 |
| VNC | 页面使用 noVNC，它通过 WebSocket 通信。每个连接由主进程在回环网络接口上开一个 WebSocket 服务，在它与 VNC 服务器的 TCP 端口之间转发数据（`src/main/vnc-bridge.ts`） |

## 9. 插件与 Agent

- **插件**（`src/main/plugins.ts`）。插件有一份清单，写明它的编号、版本、需要的权限和贡献的内容。插件在用 `node:vm` 创建的上下文里运行，只得到它的权限允许的接口；没有某项权限的插件拿到的接口，调用时一律报错。内置插件在应用目录的 `plugins/` 下（`db-plugin`、`git-plugin`、`hello`、`hello-plugin`）；用户自己的插件在应用数据目录的 `plugins/` 下。
- **Agent**（`src/main/agents.ts`、`src/main/acp.ts`）。一份 Agent 配置指明一个 Agent 程序。主进程启动它，并用 Agent Client Protocol 与它通信：JSON-RPC 消息，一行一个 JSON 对象。随应用打包的 Agent 运行在 utility process 里；外部的 Agent 程序由主进程启动，它的标准输入和输出接到主进程。

## 10. 数据存放位置

| 位置 | 内容 |
|---|---|
| 应用数据目录 | `sessions.json`、`known_hosts.json`、用户的密钥、`vault.json`、会话日志、`settings.json`、`layout-snapshot.json`、`agents.json`、`plugins/` 和 `plugins-state.json`、`hue/`、`remote-access/`、`ci-worker/`，以及 Runner 的数据目录 `ohpcd-runner/` |
| 用户主目录 | `.polaris-state.json`、存放 `hue-init` 的 `.hue-bin/`、Runner 任务的工作目录，以及被环境变量编辑器修改过的 shell 配置文件 |
| 系统的临时目录 | `pty-debug.log`，主进程的调试日志 |

<!-- 文件名：src/main/sessions.ts、src/main/ssh.ts、src/main/vault.ts、src/main/index.ts、src/main/agents.ts、src/main/plugins.ts、src/main/hue.ts、src/main/remote-access.ts、src/main/ci-worker-js.ts、src/main/pty.ts。 -->
