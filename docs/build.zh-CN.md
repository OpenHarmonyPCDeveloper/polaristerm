# 构建

[English](build.md) | [简体中文](build.zh-CN.md)

构建在 Windows 上进行，产物是给 arm64 电脑用的鸿蒙安装包（HAP）。本文说明构建需要什么、做哪些事、输入从哪里来，以及对安装包做哪些检查。路径都相对于仓库根目录。三种构建和开发专用代码见[安全](security.zh-CN.md)第 1、4 节；构建停止时怎么处理见[故障排查](troubleshooting.zh-CN.md)第 2 节。

## 1. 环境要求

| 要求 | 用途 |
|---|---|
| Windows 10 或更高版本，带有 Windows PowerShell、`curl.exe` 和 `tar.exe` | 运行构建脚本，下载文件 |
| Node.js 23.6 或更高版本，在 PATH 里 | `npm ci`，以及构建主进程、预加载脚本和界面。`npm test` 直接加载 TypeScript 文件，Node.js 从这个版本起支持 |
| Python 3，在 PATH 里的命令名是 `python` | 检查安装包里的 Runner（`tools\hap_check_runner.py`），以及提交前的扫描 |
| DevEco Studio | `hvigorw.bat` 构建安装包；`ohpm` 安装鸿蒙工程的包；NDK 编译原生库，并带有系统关键资产存储的客户端库；检查 Runner 时用到 `binary-sign-tool` |
| 应用的签名材料 | 给安装包签名（第 2 节） |
| 能访问 npm 仓库、ohpm 仓库，以及 `deps\third-party.json` 和 `deps\rdp.json` 里记录的地址 | 第一次构建时的下载 |

`DEVECO_STUDIO_HOME` 指明 DevEco Studio 的安装目录。不设置时，构建脚本使用常见安装目录里找到的第一处。鸿蒙工程把 SDK 版本 `26.0.0` 记为兼容版本和目标版本（`hap\ohos_hap\build-profile.json5`），因此需要安装这个版本的 SDK。

<!-- 依据：scripts/build.ps1 与 scripts/common.ps1（Get-DevEcoHome），scripts/fetch-engine.ps1 与 packaging/pty/build_pty.ps1（curl.exe 和 tar.exe），scripts/install-ohpm.ps1（ohpm），tools/build-asset-store.ps1（libasset_ndk.z.so），tools/hap_check_runner.py（binary-sign-tool），tests/unit/runner-policy.test.mjs（Node.js 23.6）。 -->

### 签名材料

`scripts\build.ps1` 在调试（debug）构建模式下构建，内嵌的 Runner 只能在可调试的安装包里运行。本项目的安装包使用调试证书和调试 Profile 作为签名材料。构建时从两个来源之一读取签名材料（见[安全](security.zh-CN.md)第 2 节）：

- 由 `OHPCD_SIGNING_FILE` 指定的 JSON 文件。不设置这个变量时，构建在 `%USERPROFILE%\.ohpcd\signing\polaristerm.json` 查找。文件使用构建配置文件里的键：`certpath`、`storeFile`、`keyAlias`、`storePassword`、`keyPassword`、`profile` 和 `signAlg`；
- `OHPCD_SIGN_CERTFILE`、`OHPCD_SIGN_KEYSTORE`、`OHPCD_SIGN_KEYALIAS`、`OHPCD_SIGN_KEYPWD`、`OHPCD_SIGN_KEYSTOREPWD` 和 `OHPCD_SIGN_PROFILE` 这六个变量。变量优先于文件。

两个口令必须是 DevEco Studio 写出的加密字符串：构建工具用密钥库旁的 `material` 文件夹解密，不接受明文口令，因此密钥库要与这个文件夹放在一起。`signAlg` 是 `SHA256withECDSA`。

<!-- 依据：scripts/common.ps1（Get-SigningMaterial、Enter-SigningMaterial）。 -->

## 2. 构建步骤

```powershell
npm ci
powershell -File scripts\build.ps1 -NoInstall -NoDevChannel
```

`npm ci` 安装开发依赖，并对 `node_modules` 里的包应用需要的改动（`tools\patch-dependencies.mjs`）。随后 `scripts\build.ps1` 依次执行下面的步骤：

1. 检查开发依赖已安装、签名材料可用。上一次构建没有正常结束时，先把构建配置文件恢复原样。
2. 把构建输入放进工作目录（`scripts\get-inputs.ps1`，第 3 节）。
3. 构建主进程、预加载脚本和界面（`electron-vite build`），把结果复制到安装包的应用目录。
4. 把 Runner 程序嵌进鸿蒙工程（`tools\embed-runner.js`），记录程序的哈希。
5. 编译关键资产存储模块 `libohasset.so`（`tools\build-asset-store.ps1`）。
6. 用 hvigor 构建安装包：先清理，再执行 `assembleHap`。签名值只在这一步写进构建配置文件，之后恢复原样，构建中途停止时也会恢复。
7. 打开安装包，检查它的内容（第 4 节）。
8. 从设备上卸载应用，安装安装包，启动应用。只有用 `-DeviceSerial` 指定了设备时才执行这一步。

| `scripts\build.ps1` 的参数 | 作用 |
|---|---|
| `-NoInstall` | 只构建和检查，不往设备上安装 |
| `-NoDevChannel` | 不把开发专用代码编进包里。给领取 CI 任务的电脑构建安装包时使用这个开关 |
| `-DeviceSerial <序列号>` | 安装安装包并启动应用的设备。安装时必须给出；不给时脚本只构建 |

<!-- 依据：scripts/build.ps1 的参数部分。 -->

安装包写入 `hap\ohos_hap\electron\build\default\outputs\default\electron-default-signed.hap`。构建在仓库根目录写 `build.log`，其中记有进入安装包的 Runner 程序、`hue-init` 和 `libhueshim.so` 的 SHA-256。

<!-- 依据：scripts/build.ps1（步骤、参数、产物、日志）。 -->

## 3. 构建输入

除了源码，安装包还需要一些输入：它们有的下载得到，有的构建得到，有的取自另一个仓库。`scripts\get-inputs.ps1` 把它们放进工作目录。构建脚本会调用它，也可以单独运行。每一步在产物已经就位、并且与记录的哈希一致时不做任何事。`powershell -File scripts\get-inputs.ps1 -Check` 列出缺少的输入，不改动任何东西。

| 输入 | 步骤 | 来源 | 现成的文件 |
|---|---|---|---|
| Electron 引擎 | `scripts\fetch-engine.ps1` | `deps\third-party.json` 里记录的运行时包。下载到缓存目录，只有 SHA-256 与记录一致才采用，然后解包 | — |
| 终端原生库：`libpty_pty.so`、`libnapi_bridge.so` | `packaging\pty\build_pty.ps1` | 用 NDK 编译 node-pty 和 `deps\third-party.json` 里记录的两个头文件包，并应用其中记录的补丁 | `OHPCD_PTY_DIR` |
| 远程桌面库：`librdp_node.so` | `packaging\rdp\build.ps1` | 用 NDK 编译 `deps\rdp.json` 里记录的 FreeRDP 源码和 OpenSSL 包，并应用 `packaging\rdp\freerdp-ohos.patch`。已有的库与记录的 SHA-256 一致时保留 | `OHPCD_RDP_DIR` |
| HUE 运行时：`hue-init`、`libhueshim.so` | `tools\stage-hue.ps1` | 见下文 | `OHPCD_HUE_DIR` |
| 应用目录里的 Node 模块和应用文件 | `tools\stage-runtime.ps1` | 按 `packaging\runtime\package-lock.json` 安装 Node 模块，再把 `packaging\runtime\local` 覆盖上去，并复制 `packaging\app` | `OHPCD_RUNTIME_DIR` |
| 鸿蒙工程的包 | `scripts\install-ohpm.ps1` | 在 `hap\ohos_hap` 里执行 `ohpm install --all` | — |
| 对 `node_modules` 里的包的改动 | `tools\patch-dependencies.mjs` | 在 `@novnc/novnc` 里做一处固定的替换；去掉 `cpu-features` 和 `buildcheck` | — |

最后一列的变量指明一个放有现成文件的目录。设置了它，这一步就使用这些文件，不再下载、安装或编译。

缓存目录存放下载的文件、解开的源码和安装时的工作目录。它是 `OHPCD_CACHE_DIR`，不设置时是 `%LOCALAPPDATA%\ohpcd\cache\polaristerm`。删不掉的构建目录会挪到它下面的 `stale` 目录，之后的构建再删除。`OHPCD_OPENSSL_DIR` 指明一份已解包的 OpenSSL，编译远程桌面库时用它代替下载的包。

构建配方的两项设置：

- **远程桌面库在关闭链接期优化的情况下编译**（`packaging\rdp\configure.ps1`）。FreeRDP 默认开启链接期优化，链接器会给内部符号加上含模块路径哈希的名字，换一个目录构建得到的文件就不相同。关闭之后，构建目录不再影响这个库。
- **`node-pty` 包自带的预编译文件会进入安装包。** 它们用于其他平台，共约 58 MB。构建不去掉它们。

<!-- 依据：scripts/get-inputs.ps1（步骤），scripts/fetch-engine.ps1，packaging/pty/build_pty.ps1，packaging/rdp/build.ps1，packaging/rdp/configure.ps1，tools/stage-hue.ps1，tools/stage-runtime.ps1，scripts/install-ohpm.ps1，tools/patch-dependencies.mjs。 -->

### HUE 运行时

HUE 运行时由 [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) 仓库构建。`deps\hue.json` 记录它的版本、两个文件的 SHA-256，以及它们在本仓库里的去向。`tools\stage-hue.ps1` 按下面的顺序查找，使用第一个两个文件都有的位置：

1. `OHPCD_HUE_DIR` 指明的目录；
2. 本仓库旁边的 `..\ohpcd-hue\dist`，并且其中有签过名的 `hue-init`（文件名 `hue-init.signed`）。两个文件按原样使用；该目录里有 `SHA256SUMS` 文件时，它必须与这两个文件一致；
3. 缓存目录，其中两个文件的 SHA-256 都要与记录一致；
4. 从 `deps\hue.json` 记录的地址下载。没有记录地址，所以构建不下载运行时。

### Runner 程序

`tools\embed-runner.js` 把 Runner 程序嵌进鸿蒙工程。程序按下面的顺序查找，使用第一个可用的来源：

1. `OHPCD_RUNNER_BIN` 指明的文件，按原样使用；
2. 本仓库旁边的 `ohpcd-runner` 仓库，并且其中有 `native` 目录：使用其中构建并签名过的程序。程序不存在，或者源码有变化时，重新构建。这需要 Go 工具链；
3. `deps\runner.json` 记录的发布包：取自缓存目录，或从记录的地址下载，两种方式都只接受 SHA-256 与记录一致的包。没有记录地址，所以发布包要事先放在缓存目录里。发布包里的程序没有代码签名，只有在 `OHPCD_RUNNER_ALLOW_UNSIGNED` 为 `1` 时才会嵌入，并且它在设备上不能运行。

因此，给领取 CI 任务的电脑构建安装包，需要一份带代码签名的 Runner 程序：由 `OHPCD_RUNNER_BIN` 指明，或者从旁边的仓库构建得到。

## 4. 对安装包的检查

hvigor 报告构建成功之后，`scripts\build.ps1` 打开 `electron-default-signed.hap`，下列检查有一项不通过就停止构建：

- 主进程代码和预加载脚本的代码在安装包里。主进程代码里有对主进程调用方的核对，以及主窗口的导航核对（见[安全](security.zh-CN.md)第 3 节）。
- 界面在安装包里，入口文件是这次构建得到的那个。
- 应用可调试：`module.json` 里 `app.debug` 为 `true`。系统不允许内嵌的 Runner 在不可调试的安装包里运行。
- Runner 程序和关键资产存储模块 `libohasset.so` 在安装包里。`module.json` 登记了 Runner。主进程代码里有 Runner 宿主和 Runner 的身份通道。
- 带 `-NoDevChannel` 构建时，主进程代码和预加载脚本的代码里没有开发专用代码。
- 安装包里的 Runner 就是签名过的那个文件：它的字节与嵌入的文件相同，代码签名仍然存在，并且已在 `module.json` 里登记（`tools\hap_check_runner.py`）。

各项结果写进 `build.log`。

<!-- 依据：scripts/build.ps1（第 5、6 部分）与 tools/hap_check_runner.py。 -->

## 5. 发布构建

`scripts\build-release.ps1` 在发布构建模式下构建安装包，不含开发专用代码，并把它复制为 `release\PolarisTerm-<版本名>(<版本号>).hap`。`-VersionCode`（默认 `2000001`）和 `-VersionName`（默认 `1.0.0`）设置这个安装包的版本。版本只在构建期间写进 `hap\ohos_hap\AppScope\app.json5`，之后恢复原样。日志是 `build-release.log`。

发布构建模式下得到的安装包不可调试，系统不允许内嵌的 Runner 在其中运行。给领取 CI 任务的电脑构建安装包，使用 `scripts\build.ps1 -NoDevChannel`（第 2 节）。

<!-- 依据：scripts/build-release.ps1。 -->
