# 贡献指南

[English](CONTRIBUTING.md) | [简体中文](CONTRIBUTING.zh-CN.md)

感谢你参与 PolarisTerm 的开发。

## 开始之前

- 先读 `README.zh-CN.md`、[架构](docs/architecture.zh-CN.md)和[安全](docs/security.zh-CN.md)。
- 较大的改动，先开一个议题写清楚问题和做法，再写代码。

## 开发

构建在 Windows 上进行，需要 Node.js、Python 和 DevEco Studio。环境要求（包括签名材料）列在[构建文档](docs/build.zh-CN.md)里。`npm ci` 安装开发依赖。

```powershell
npm ci
npm run typecheck
npm test
powershell -File scripts\build.ps1 -NoInstall -NoDevChannel
python scripts\scan_before_commit.py
```

- `npm run typecheck` 对主进程代码、预加载脚本和界面代码做类型检查。它现在报出的错误在这份代码搬进本仓库之前就有，正在清零；改动不要增加新的错误。
- `npm test` 运行 `tests/unit/` 下的单元测试。
- `scripts\build.ps1` 构建应用安装包，并对它做检查。`-NoInstall` 只构建和检查，不往设备上安装。`-NoDevChannel` 不把开发专用代码编进包里，这是给领取 CI 任务的电脑用的构建；不加这个开关时，安装包里带有直接测试通道，它在所有网络接口上监听且不做认证，只用于测试设备上的自动化。两种构建都写在[构建文档](docs/build.zh-CN.md)里。
- `scripts\scan_before_commit.py` 扫描将要提交的文件，发现凭据、带具体取值的令牌或口令赋值、内部地址、个人路径或不该入库的文件名时，以退出码 1 结束。它只输出 `路径:行号 [类别]`，类别清单写在脚本开头。持续集成用 `--all` 扫描全部被跟踪的文件。
- 一行里带有标记 `scan-allow` 时，「赋值」「内部地址」「个人路径」三类不再报告。这个标记用在注释里的示例或工具里的模式上；它不能跳过「凭据」「文档里的口令」「不该入库的文件名」三类。

## 文档

文档放在 `docs/` 下，遵守下面几条：

- `docs/` 下的每份文档都有中英文两份：英文版用不带后缀的文件名，中文版的文件名以 `.zh-CN.md` 结尾。两份的小节与顺序相同，改了其中一份，同一个合并请求里改另一份。
- 行为变了，文档就要跟着变。改行为的同一个合并请求里更新对应的文档。
- 只写代码确实做了的事。枚举参数、环境变量、退出码的表格旁边用 HTML 注释标出依据的源文件。
- 文档里不出现个人路径和内部地址，扫描脚本会报告这两类。

## 合并请求

1. 一个合并请求只做一件事。
2. 改了行为，就补上或改掉对应的测试。持续集成会运行类型检查、单元测试和扫描。
3. 不要提交凭据、内网地址或个人数据，也不要提交安装包、签名材料和原生库。
4. 沿用现有的代码风格，注释的语言与详略和周围保持一致。

## 开发者原创声明

本项目用开发者原创声明（DCO）代替贡献者许可协议。每个提交都要带一行 `Signed-off-by:`：

```
git commit -s -m "your message"
```

签署即表示你有权按本项目的许可证提交这份补丁（全文见 https://developercertificate.org/ ）。

## 行为准则

参与本项目须遵守[行为准则](CODE_OF_CONDUCT.zh-CN.md)。
