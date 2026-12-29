# 界面术语核对：终端操作区以外的界面文字（改写稿）

2026-12-21 开始，2026-12-22 完成；同日按评审意见更新：原先待定的条目已经定下并归入建议改写，五块设计稿里的文字也按改写稿改好。2026-12-23 按评审意见补了 5 条（第五节第 5 组最后一张表）。只出改写稿，没有改应用代码，没有出包。

## 一、结论

1. **数量**。终端操作区以外的界面文字分布在 72 个源文件里，共抽出 1726 条：不用改的 1419 条（约八成），建议改写的 308 条，另有 4 条不涉及文字怎么写，写在第九节第 6 点。原先待定的 55 条已按 2026-12-22 的评审意见全部定下：51 条并入建议改写（第五节各组最后一张表），4 条移到说明。每条建议改写都写了位置、现在的文字、问题、依据、改写稿和理由。2026-12-23 按评审意见补了 5 条：网站 Python 包目录改了判定条件以后，软件中心 Python 页跟着改的文字（第五节第 5 组最后一张表）。
2. **与 Runner 文档叫法不一致的，集中在 Runner 工作台与 Runner 设置，已按文档定下改法**。控制面来源的任务，界面写「领取」，Runner 文档写「认领」（「领取」只用于 GitHub 来源的作业），共 10 条；「工位名」改为「登记用主机名」4 条；Runner 启动时的「自检」改为「自评」3 条（网络的自检仍叫「自检」）；另有「平台」改为「控制面」3 条，「工作目录隔离级别」改为「工作目录后端」，「工位编号」改为「工位 id」，「入网票据」改为「注册票据」，以及「租约失效」「运行环境问题」「作业工作目录」「系统关键资产存储」各按文档改成「租约丢失」「基础设施错误」「任务目录」「系统密钥库」。控制面来源下通用的「作业」改成「任务」，GitHub 来源的仍叫「作业」。
3. **应用内部叫法不统一的**。标签栏里的一项有 14 处写「标签」，改为「页签」（Runner 文档里的「标签」只指 GitHub 的 runner 标签）；「载入中」8 处改为「加载中」；没有保存的内容统一叫「更改」（原先「修改」「更改」混用）；文件传输队列里的一项叫「传输」，容器引擎里后台运行的每一项叫「后台操作」，「任务」只用于控制面来源的工作单元；传输队列与容器后台的状态不再显示英文；「凭证」与「凭据」混用 4 处，统一写「凭据」。
4. **标点与空格**。文件传输、网络工具、容器与远程桌面一组最多：破折号和句号当分隔符、半角冒号、数字与单位之间没有空格。按评审意见（2026-12-22），数字与英文单位之间留一个空格（界面代码里用不换行的空格），度数与百分号前面不留；按钮上只写动作，快捷键写在悬停提示里、括号用全角。
5. **口语与指代**。口语最多的是 Runner 页里由主进程交给界面显示的文字，36 条里有 18 条（「写不进去」「分不清」「留着没用的票据」「日志目录建不出来」）；主窗口有「存当前」「广播关」「关闭后会丢掉」「重来」等；指代设备的「这台设备」「这台电脑」「你的电脑」共 5 处，改为「此设备」。
6. **冗长**。按钮上带了说明的字（「在 GitHub 查看」「使用密钥认证」「添加远程转发」「一键安装」）；提示把原因和处理办法写成长句（「密码还没有提交，对话框保持打开。要放弃请点「取消」。」）。
7. **Runner 文档自身有几处不一致**，界面无法与之完全对齐：同一样东西「注册票据」与「登记票据」并用，「连不上控制面」与「控制面不可达」并用，叙述里写「这台机器」「这台工位」。界面上的文字按 2026-12-22 评审定下的写法改，不等文档；文档这一侧另行修订（第九节第 3 点）。
8. **五块设计稿**。设计页与配套脚本、样式里的文字已按改写稿改好，共 76 处；对照页里「按规范」一栏的说明与图注改了 43 处。设计说明（`briefs/`、`spec.md`、`README.md`）里引用旧写法的地方还没有改（第七节）。
9. **核对时顺带发现的行为问题**没有列入改写稿，记在第九节第 5 点，等改界面时一并处理。

## 二、范围、依据与做法

- **范围**。应用仓库 polaristerm 提交 accf0e1 里，终端操作区以外的全部界面文字，按界面分成五组（第三节）：Runner 工作台与 Runner 设置；设置窗口、新建连接、对话框与命令面板；主窗口、菜单栏与会话侧栏；文件传输、网络工具、容器与远程桌面；开发环境面板与软件中心。应用仓库里没有单独的向导界面（「向导」只出现在代码注释里），没有可核对的文字。终端里打印出来的提示与横幅、设计稿截图里的文字不在范围内（第九节第 2 点）。
- **依据**。
  - Runner 公开仓库 0.0.4（提交 f2f0e52）的中文文档，只取写现行做法的部分。
  - 用户 12 月 19 日对界面文字的要求：简洁、专业、不口语；术语与 Runner 的文档对齐。
  - 此前为 Runner 界面改写稿定下的术语表（`design/terminology/copy-sheet.md`）。
  - 由以上整理出的六条规则：能短则短；按钮只写动作；提示写原因和处理办法，不用口语；术语统一并与 Runner 文档一致；标点（并列用「·」，短语结尾不加句号，中文引号用「」，中文与英文、数字之间留空格）；指代用「此设备」「该步骤」。Harmonybrew 的 b 小写已经改完，没有再查。
- **2026-12-22 评审定下的写法**。原先待定的条目按上面两条要求定，不逐条提出。
  1. 「凭据」与「凭证」统一写「凭据」。
  2. 数字与英文单位之间留一个空格（`1200 ms`、`10 MB`）；度数与百分号前面不留（`45°`、`50%`）。界面代码里用不换行的空格，免得数字与单位被拆到两行。
  3. 按钮上只写动作，不写快捷键；快捷键写在悬停提示里，括号用全角。
  4. 「任务」只用于控制面来源的工作单元，与 Runner 文档一致。文件传输队列与容器后台的不叫「任务」，叫法定为：传输队列里的一项叫「传输」，容器引擎里后台运行的每一项叫「后台操作」。
  5. 没有保存的内容统一叫「更改」。
  6. 控制面来源下的「作业」改成「任务」；GitHub 来源的仍叫「作业」。
  7. 与 Runner 文档不同的叫法按文档改：认领、登记用主机名、租约丢失、基础设施错误、任务目录、系统密钥库。「自检」按文档分清：网络的自检叫「自检」，Runner 启动时的自评叫「自评」。系统名称写「HarmonyOS」；「鸿蒙生态」「鸿蒙电脑」这类说法里保留「鸿蒙」。
  8. 其余待定的条目（单个界面上的叫法选择）按同样两条要求定，写在第五节各组「原先待定」的表里；要核实的四件事实看过源码与设计稿以后定（第九节第 6 点）。
- **做法**。五个分组各自由一个后台任务完成：逐个文件抽出交给界面显示的文字（中文、界面上的英文用语、按钮与提示），逐条对照 Runner 文档与六条规则；拿不准的记为待定，并写出要问的问题。合并时逐项核对：各组的条数与明细一致；每条的位置在提交 accf0e1 里存在，文字能在该行附近找到。此后逐条定下原先待定的 55 条，按「数字与英文单位之间留空格」补查了不用改的清单（新发现 1 条），再把每条「现在的文字」整句放到五块设计稿的文本文件里查找，按改写稿逐处修改设计稿里的文字并复核（第七节）。
- **不计入的文字**。只出现在代码注释与变量名里的中文；源码里有、但目前不会显示的文字（各组的说明里单独列出）。

## 三、覆盖范围

| 组 | 文件 | 抽出的文字 | 不用改 | 建议改写 | 待定 | 移到说明 |
|---|---|---|---|---|---|---|
| 1 Runner 工作台与 Runner 设置 | 15 | 417 | 347 | 70 | 0 | 0 |
| 2 设置窗口、新建连接、对话框与命令面板 | 23 | 214 | 179 | 34 | 0 | 1 |
| 3 主窗口、菜单栏与会话侧栏 | 8 | 202 | 167 | 33 | 0 | 2 |
| 4 文件传输、网络工具、容器与远程桌面 | 21 | 494 | 409 | 84 | 0 | 1 |
| 5 开发环境面板与软件中心 | 5 | 399 | 317 | 82 | 0 | 0 |
| 合计 | 72 | 1726 | 1419 | 303 | 0 | 4 |

「移到说明」的 4 条不涉及文字怎么写（终端画面里的提示、依赖已经隐藏的面板的功能、没有做完的功能），写在第九节第 6 点。

每个文件的条数、不用改的文字，以及各组关于怎样计数、哪些文字目前不会显示的说明，见附录（`2026-12-22-ui-terminology-check-inventory.md`）。五个分组之外只剩几个只含代码注释的小文件（`dialogKeyGuard.ts`、`sshEnd.ts`、`ipc-guard.ts`、`diag-scrub.ts`、`tokens.css`），没有界面上的文字。

## 四、Runner 文档里与本界面有关的叫法

由五个分组各自从 Runner 公开仓库的中文文档里摘出（0.0.4，提交 f2f0e52）；同一个概念在几组里都出现时合并成一行，出处并列。

| 概念 | Runner 文档里的写法 | 出处 |
|---|---|---|
| 概念 | Runner 文档里的写法 | 出处 |
| 派发任务的一侧 | 控制面 | README.zh-CN.md:7、:13；docs/cli.zh-CN.md:25 |
| 工位从控制面拿到任务 | 认领（全文 90 多处）；「领取」只用于 GitHub 的作业（5 处） | README.zh-CN.md:7、:17；docs/cli.zh-CN.md:27、:76、:114 |
| 控制面来源的工作单元 | 任务 | README.zh-CN.md:17；docs/cli.zh-CN.md:130；README.zh-CN.md:17（「任务可以来自控制面」） |
| GitHub 来源的工作单元 | 作业；Runner 登记成「自托管 runner」（小写） | README.zh-CN.md:17；docs/architecture.zh-CN.md:11 |
| 执行任务步骤的进程 | 作业进程、作业步骤、作业日志（两种来源通用） | docs/architecture.zh-CN.md:15–17；docs/cli.zh-CN.md:141 |
| 把工位登记到控制面或 GitHub | 登记（少数地方写「注册」，如 docs/deployment.zh-CN.md:172、:310–311） | docs/cli.zh-CN.md:27–30；docs/deployment.zh-CN.md:170–186 |
| 控制面签发的一次性票据 | 「注册票据」10 处、「登记票据」5 处，文档自己混用；空间紧时都简写为「票据」 | docs/cli.zh-CN.md:188；docs/deployment.zh-CN.md:24；README.zh-CN.md:56；docs/troubleshooting.zh-CN.md:44–47；docs/security.zh-CN.md:15、:73 |
| GitHub 签发的登记凭据 | 登记令牌；在 Settings → Actions → Runners → New self-hosted runner 页面生成，一小时后失效 | docs/deployment.zh-CN.md:211 |
| Runner 运行时持有的凭据 | 工位令牌（到期自动续期） | docs/cli.zh-CN.md:113（`token_renewed` 工位令牌已续期）；docs/deployment.zh-CN.md:170–186 |
| 工位登记用的名字 | 登记用主机名（`--hostname`）；文档里没有「工位名」 | docs/cli.zh-CN.md:51；docs/deployment.zh-CN.md:57 |
| 工位的编号 | 工位 id | docs/cli.zh-CN.md:25；docs/deployment.zh-CN.md:106 |
| 工位的能力 | 能力、能力标签（`--capabilities`） | docs/cli.zh-CN.md:70；docs/configuration.zh-CN.md:34 |
| 能承接的任务类型 | 任务类型 | docs/configuration.zh-CN.md:35 |
| 同时执行的数量 | 并发槽位（`--max-concurrent`，1 到 64） | docs/cli.zh-CN.md:71 |
| 隔离级别 | 隔离级别；三级 `strong`、`workspace`、`degraded`；`degraded` 也叫「降级隔离」 | docs/cli.zh-CN.md:52；docs/adr/004-isolation-levels.md:21–23；README.zh-CN.md:15 |
| 没有内核边界的运行方式 | 工作目录后端 | docs/deployment.zh-CN.md:244；docs/security.zh-CN.md:59、:89、:118；docs/troubleshooting.zh-CN.md:138 |
| 启动时检查隔离条件 | 自评（`self-check`、`--json`） | docs/cli.zh-CN.md:24、:52；docs/deployment.zh-CN.md:107、:342 |
| 检查网络能不能连上 | 网络自检（`netcheck`）；「自检」只指这个 | docs/deployment.zh-CN.md:260 |
| 任务的隔离手段 | 系统调用过滤（`seal_unavailable`） | docs/configuration.zh-CN.md:114；docs/security.zh-CN.md:90；docs/cli.zh-CN.md:113–128 |
| 工位应用把令牌交给 Runner 的通道 | 身份通道（`identity_channel_closed`、退出码 6） | docs/cli.zh-CN.md:128、:189 |
| 保管令牌的地方 | 系统密钥库（文档里没有「关键资产存储」） | docs/security.zh-CN.md:10；docs/architecture.zh-CN.md:154 |
| 错误的种类 | 以「配置错误：」开头；退出码 3 基础设施错误、4 配置错误、5 需要注册票据 | docs/configuration.zh-CN.md:13；docs/cli.zh-CN.md:186–189 |
| 任务结束时没等到作业结束 | 排空超时（`stopped` 事件的原因） | docs/cli.zh-CN.md:123 |
| 任务的去向 | `reported`、`failed`、`lease_lost`、`unreported`、`handed_back`；「租约丢失」「结果没能上报」 | docs/cli.zh-CN.md:130、:186；docs/troubleshooting.zh-CN.md:72 |
| 任务因环境原因失败 | 基础设施错误（文档里没有「运行环境问题」） | docs/cli.zh-CN.md:186；docs/job-runtime.zh-CN.md:162 |
| 连不上 | 标题写「连不上控制面」「连不上 GitHub」，正文写「控制面不可达」 | docs/troubleshooting.zh-CN.md:59、:63、:129 |
| 输出的记录 | 实时记录；只留最近 20 个任务、至多 7 天；完整内容以控制面或 GitHub 上的作业日志为准 | docs/cli.zh-CN.md:162–175 |
| 任务占用的目录 | 任务目录（`--work-root` 是任务目录的根）；删不掉时挪到一边、等人工删除 | docs/cli.zh-CN.md:50、:149；docs/configuration.zh-CN.md:85 |
| GitHub 上的 runner 标签 | 自定义标签、系统标签、架构标签；HarmonyOS 按自定义标签登记 | docs/deployment.zh-CN.md:229 |
| 移除 GitHub 登记 | 先在仓库的 Runners 页面删除这个 runner，再执行 `github forget` | docs/deployment.zh-CN.md:246；docs/cli.zh-CN.md:28–30 |
| GitHub 仓库地址的写法 | 仓库地址要以 https:// 开头；仓库地址要指到某个仓库；暂只支持 github.com 上的仓库 | docs/troubleshooting.zh-CN.md:125 |
| 明文连接 | `--allow-insecure-http`；控制面地址不在本机时必须用 https | docs/configuration.zh-CN.md:26；docs/troubleshooting.zh-CN.md:26 |
| 系统名 | 「鸿蒙」和「HarmonyOS」两种写法都有 | README.zh-CN.md、docs/deployment.zh-CN.md 等多处 |
| 运行一次的记录 | 运行记录、最近运行 | docs/cli.zh-CN.md:200；docs/deployment.zh-CN.md:243 |
| Runner 本身 | OHPCD Runner | docs/architecture.zh-CN.md:1（「# OHPCD Runner 架构」） |
| 通用概念「凭据」 | 凭据 | README.zh-CN.md:16（「每个任务另有一枚只对该任务有效的凭据」）、README.zh-CN.md:93（「隔离、凭据、身份通道」） |
| Runner 运行时持有的凭据 | 工位令牌 | docs/configuration.zh-CN.md:89（「工位令牌由工位应用保管」） |
| GitHub 签发的登记凭据 | 登记令牌 | docs/cli.zh-CN.md:15（「GitHub 的登记令牌」） |
| 控制面签发的一次性票据 | 注册票据（README 里也写作「登记票据」） | docs/cli.zh-CN.md:188（「需要注册票据」）、docs/deployment.zh-CN.md:24；README.zh-CN.md:56（「登记票据」） |
| GitHub 来源的工作单元 | 作业 | README.zh-CN.md:17（「直接领取这个仓库的工作流的作业」） |
| 把工位登记到控制面或 GitHub | 登记 | README.zh-CN.md:7、README.zh-CN.md:17；README.zh-CN.md:7（「向一个 GitHub 仓库登记成自托管 runner」）；docs/architecture.zh-CN.md:16 |
| 「标签」的含义 | 只指 GitHub 的 runner label（`runs-on` 按它选 runner） | README.zh-CN.md:69、docs/cli.zh-CN.md:90 |
| 内嵌 Runner 的应用 | 工位应用 | docs/troubleshooting.zh-CN.md:47（「工位应用没有经身份通道给出一次性票据」） |
| 工位、设备 | 文档的行文里写「工位」「这台工位」「这台机器」 | docs/troubleshooting.zh-CN.md:140（「这台工位不支持容器」）、README.zh-CN.md:69（「在这台机器上运行」） |
| Runner 连接控制面 | 文档里写「连不上控制面」「连接控制面」 | docs/troubleshooting.zh-CN.md:59（「## 连不上控制面」）、README.zh-CN.md:7 |
| Runner 本身 | Runner；标题里写「OHPCD Runner」 | README.zh-CN.md:7；docs/architecture.zh-CN.md:1 |
| 控制面 | 控制面（control plane） | docs/architecture.zh-CN.md:9、docs/architecture.zh-CN.md:15；README.zh-CN.md:7 |
| 工位 | 工位（worker） | docs/architecture.zh-CN.md:9；README.zh-CN.md:7（「鸿蒙电脑是工位之一」） |
| 控制面来源的一个工作单元 | 任务 | README.zh-CN.md:17（「任务可以来自控制面」）；docs/architecture.zh-CN.md:16（「登记工位，认领任务」） |
| GitHub 来源的一个工作单元 | 作业 | README.zh-CN.md:17（「Runner 直接领取这个仓库的工作流的作业」）；docs/architecture.zh-CN.md:11 |
| 标签 | 只指 GitHub 的 runner label，工作流用 `runs-on` 按它选 runner | README.zh-CN.md:65（`--labels <标签>`）、README.zh-CN.md:69；docs/cli.zh-CN.md:90；docs/deployment.zh-CN.md:229 |
| 页签 | 文档里只在指 GitHub 仓库的页面标签时用过一次（「Security」页签）；没有「标签栏」「标签页」的用法 | SECURITY.zh-CN.md:11 |
| 一次运行 | 「上一次运行」 | docs/troubleshooting.zh-CN.md:143（「已清理上一次运行留下的作业」）、docs/troubleshooting.zh-CN.md:162 |
| 失败 | `failed` 写作「失败」；文档里也有「不通过」，用于验收结论和自检项 | docs/architecture.zh-CN.md:15；docs/architecture.zh-CN.md:98；docs/cli.zh-CN.md:32 |
| 内嵌 Runner 的应用 | 工位应用；宿主应用 | docs/security.zh-CN.md:10；docs/architecture.zh-CN.md:9 |
| 凭据 | 凭据 | README.zh-CN.md:16（「每个任务另有一枚只对该任务有效的凭据」）、README.zh-CN.md:93 |
| 开发环境 | 开发环境 | docs/known-limitations.zh-CN.md:55（「由工位应用的开发环境安装」） |
| 会话 | 指 GitHub 取消息服务上的会话，不是终端会话；终端会话只在文档里出现过一次 | docs/architecture.zh-CN.md:255；docs/security.zh-CN.md:116（「终端会话」） |
| 连接不上 | 文档的行文里写「连不上控制面」「控制面不可达」 | docs/troubleshooting.zh-CN.md:59、docs/troubleshooting.zh-CN.md:63 |
| 标签 | 在 Runner 文档里指 runner label、git 标签、凭证标签。作为 runner label 时：`--labels 标签,标签` 是另外登记的标签，工作流用 `runs-on` 按它们选 runner；另有系统标签、架构标签 | docs/cli.zh-CN.md:90；docs/deployment.zh-CN.md:229；README.zh-CN.md:69；docs/known-limitations.zh-CN.md:8；docs/troubleshooting.zh-CN.md:105 |
| 标签栏里的一项 | Runner 中文文档里没有出现「页签」一词。「页签」出自 Runner 界面改写稿的术语表；该稿也把应用菜单里的「关闭当前标签」改成了「关闭当前页签」，为的是全应用一致 | design/terminology/copy-sheet.md:25；同文件 :240 |
| 任务 | 控制面来源的一个工作单元：认领任务，每个任务另有一枚只对该任务有效的凭据 | README.zh-CN.md:7；README.zh-CN.md:16；README.zh-CN.md:17 |
| 作业 | GitHub 来源的一个工作单元：直接运行这个仓库的作业 | README.zh-CN.md:7；README.zh-CN.md:17 |
| 容器 | 在容器里运行作业；鸿蒙电脑上没有容器运行时。另有作业容器、服务容器 | docs/roadmap.zh-CN.md:39；docs/architecture.zh-CN.md:268 |
| 镜像 | 只用于「仓库镜像」（GitCode 上同步的镜像），不指容器镜像 | README.zh-CN.md:115 |
| 工作目录 | 作业在工位上得到的东西之一；其位置叫任务目录 | docs/job-runtime.zh-CN.md:5；docs/job-runtime.zh-CN.md:11 |
| 隔离级别 | `strong`、`workspace`、`degraded` 三级；只提供环境一致性、不提供遏制的容器方案不改变工位级别 | README.zh-CN.md:15；docs/adr/004-isolation-levels.md:37 |
| 没有保存的内容 | Runner 中文文档里没有「未保存」的用法。术语表定为「更改」，不再用「改动」 | copy-sheet.md:26；同文件 :108、:131 |
| 连接不上 | 术语表定为「无法连接」，不再用「连不上」 | copy-sheet.md:27；同文件 :34 |
| 提示里原因与处理办法的连接 | 用「·」分隔原因和处理办法，例如「无法连接控制面（…）· 暂停领取任务，正在自动重连。」 | copy-sheet.md:58 |
| 工具链 | 工具链（pip / npm / conan）；编译工具链 | docs/known-limitations.zh-CN.md:15、docs/roadmap.zh-CN.md:25 |
| 上游的同步副本 | 镜像（指代码仓库的镜像：「这是镜像，每个版本发布之后同步」） | README.zh-CN.md:115 |
| 沙箱 | 沙箱（「沙箱没有网络」「沙箱里的 /work」） | docs/architecture.zh-CN.md:146、docs/job-runtime.zh-CN.md:11 |
| 标签 | 只指 GitHub 的 runner label（「`--labels 标签,标签`」「`runs-on` 里写了这个标签」） | docs/cli.zh-CN.md:90、README.zh-CN.md:69 |
| 隔离级别、容器、工作目录 | 文档里有这些叫法（「隔离级别来自实测」「在容器里运行作业」「工作目录与文件布局」），本组显示的文字里没有用到 | README.zh-CN.md:15、docs/architecture.zh-CN.md:31、docs/job-runtime.zh-CN.md:7 |

第 1 组的说明：

出处都在 Runner 公开仓库 0.0.4 的本地副本里（`README.zh-CN.md`、`docs/`）。行数是那次检出里的行号。

第 2 组的说明：

本组绝大部分界面（SSH 连接、密钥、密码框、Agent 权限、命令面板）与 Runner 文档没有共用的概念。设置窗口里有 Runner 的分区名，「凭证与密钥」分区里提到令牌，快捷键说明与关闭确认里用到「标签」，连接失败提示与 Agent 权限框里用到指代；有关的叫法如下。
与须知 3.1 术语表不一致、合并时要留意的地方：
- 票据：术语表写「注册票据」，文档里两种写法都有（docs/cli.zh-CN.md:188「注册票据」，README.zh-CN.md:56「登记票据」）。本组界面里没有出现「票据」。
- 指代：Runner 文档的行文里用「这台机器」「这台工位」（出处见上表），与术语表和须知 3.2 规则 6（界面用「此工位」「此设备」，不用「这台」）不一致。本组按规则 6 判定，因为它是用户对界面文案的明确要求。
- 连接：「连不上」在 Runner 文档里仍然出现（docs/troubleshooting.zh-CN.md:59、docs/deployment.zh-CN.md:262），与术语表「不再使用连不上」不一致。本组界面里没有「连不上」，不受影响。
- 「页签」在 Runner 文档里没有出现，它来自术语表和以前的 Runner 界面改写稿（copy-sheet.md:25；copy-sheet.md:240「关闭当前标签」改为「关闭当前页签」）。

第 3 组的说明：

本组是主窗口的框架（菜单栏、页签栏、工具条、状态栏、会话侧栏、分屏窗格），与 Runner 有关的文字只有 Runner 页签的入口、状态栏里的 Runner 徽标和关闭 Runner 页签的确认框，以及「标签」「凭据」两个术语。
与须知 3.1 术语表的关系：
- 「页签」：Runner 文档里没有针对终端标签栏的叫法，本组按术语表执行（copy-sheet.md:25「标签栏里的一项：页签」、copy-sheet.md:240「关闭当前标签 → 关闭当前页签」）。「标签」在 Runner 文档里只指 runner label，界面上凡是把页签叫「标签」「标签页」的地方都算不一致。
- 「没有通过」：Runner 文档对运行结果的 `failed` 写「失败」，改写稿也把「没有通过」统一成「失败」（copy-sheet.md:107、copy-sheet.md:221）。文档里的「不通过」只用于验收结论和自检项。
- 「上一次运行」「开发环境」「工位应用」：界面上的写法与文档一致。
- 指代：Runner 文档的行文里也用「这台机器」（README.zh-CN.md:69），文档行文不受界面规则约束；界面按须知 3.2 规则 6 写「此设备」「该步骤」。本组界面上没有「这台」「这一步」，只有一处「这个档案」（见第 3.6 节第 22 条）。

第 4 组的说明：

本组界面大多与 Runner 无关：SFTP、FTP、端口转发、SOCKS、网络工具、会话录制、笔记、远程被控、VNC、RDP 这些词在 Runner 中文文档里都没有出现。文字里用到 Runner 文档也在用的概念的，只有下面几项。

第 5 组的说明：

本组是开发环境面板与软件中心，界面文字与 Runner 文档几乎没有共用的概念。两边都在用的只有下面几个词。术语表里的「任务」「作业」「页签」「登记」「注册票据」「工位令牌」，以及不再使用的「这台」「连不上」「改动」，在本组显示的文字里都没有出现（只出现在代码注释和变量名里）。
与须知 3.1 术语表有关的说明：「页签」在 Runner 文档里没有出现，它来自术语表和以前的 Runner 界面改写稿（copy-sheet.md:25、copy-sheet.md:240）；本组界面文字里没有用到这个词。

## 五、建议改写的文字（按屏幕）

按组分屏幕列出。「位置」是相对应用仓库根目录的路径加行号（提交 accf0e1），也是第七节引用条目的编号；组内「同第 2 条」一类的引用指同一个屏幕里的条目。改写稿只改文字，不改行为（不删确认、不改默认值、不合并按钮）。

### 5.1 第 1 组：Runner 工作台与 Runner 设置

#### Runner 工作台：顶部提示条与作业栏上的按钮

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/RunnerWorkspace.tsx:79 | 按钮：在 GitHub 查看 | 冗长 | 3.2 规则 2 | 按钮：查看 · 悬停提示：在 GitHub 上查看运行记录 | 按钮只留动词，去向写进悬停提示。 |
| 2 | src/renderer/src/RunnerWorkspace.tsx:967 | 按钮：在 GitHub 查看 / 在平台上查看（按来源） | 术语 / 冗长 | 控制面（README.zh-CN.md:7；docs/cli.zh-CN.md:27、:175）；3.2 规则 2 | 按钮：查看 · 悬停提示：在 GitHub 上查看运行 / 在控制面上查看运行 | 文档里派发任务、保存记录的一侧叫「控制面」，不叫「平台」（docs/cli.zh-CN.md:175「以控制面或 GitHub 上的作业日志为准」）。 |

#### Runner 工作台：事件视图与输出区

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 3 | src/renderer/src/RunnerWorkspace.tsx:116 | 还没有事件 | 冗长 | 3.2 规则 1；同文件 :721「暂无输出」 | 暂无事件 | 与「暂无输出」同一写法，更短。 |
| 4 | src/renderer/src/RunnerWorkspace.tsx:321 | 前面的 {from} 行没有显示，只显示最近的 {MAX} 行；「保存」可以存下全部输出 | 冗长 | 3.2 规则 1、规则 5 | 仅显示最近 {MAX} 行（前面 {from} 行未显示）·「保存」可保存全部输出 | 先说现在怎样，再说怎么做；并列的两段用「·」。 |

#### Runner 工作台：右侧栏与底部信息条

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 5 | src/renderer/src/RunnerWorkspace.tsx:828 | 工位名（控制面来源时的栏目名） | 术语 | 登记用主机名（docs/cli.zh-CN.md:51；docs/deployment.zh-CN.md:57） | 主机名 | 这一项就是 `--hostname`，文档叫「登记用主机名」；文档里没有「工位名」。 |
| 6 | src/renderer/src/RunnerWorkspace.tsx:833 | （自检后显示） | 术语 | 自评（docs/cli.zh-CN.md:24；docs/deployment.zh-CN.md:107） | （自评后显示） | 这一项来自 `ohpcd-runner self-check`，文档叫「自评」；「自检」在文档里专指 `netcheck`。 |
| 7 | src/renderer/src/RunnerWorkspace.tsx:844 | 清理未完成，暂停领取任务 | 术语 | 认领（README.zh-CN.md:7；docs/cli.zh-CN.md:27） | 清理未完成，暂停认领任务 | 控制面来源的任务由 Runner「认领」；文档里的「领取」只用于 GitHub 的作业（README.zh-CN.md:17）。以前的改写稿把「暂不接任务」改成了「领取任务」，这里按文档再改一次。 |
| 8 | src/renderer/src/RunnerWorkspace.tsx:1108 | 底部信息条的栏目名：自检 | 术语 | 自评（docs/cli.zh-CN.md:24） | 自评 | 同第 6 条。 |

#### Runner 工作台：空状态

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 9 | src/renderer/src/RunnerWorkspace.tsx:1032 | 启用后，此工位将在此领取并执行任务。 | 术语 | 认领（README.zh-CN.md:7；docs/cli.zh-CN.md:27） | 启用后，此工位将在此认领并执行任务。 | 同第 7 条。 |

#### 工作台里由函数拼出来的说明（runnerUi.ts）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 10 | src/renderer/src/runnerUi.ts:260 | 无法连接控制面（…）· 暂停领取任务，正在自动重连 | 术语 | 认领（docs/cli.zh-CN.md:27、:189） | 无法连接控制面（…）· 暂停认领任务，正在自动重连 | 同第 7 条；docs/cli.zh-CN.md:189「不再认领新任务」。 |
| 11 | src/renderer/src/runnerUi.ts:269 | 清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复 | 术语 | 认领（docs/cli.zh-CN.md:149–156） | 清理未完成，暂停认领任务 · 每 30 秒重试，完成后自动恢复 | 同第 7 条。 |
| 12 | src/renderer/src/runnerUi.ts:484 | 恢复领取任务（持续 …） | 术语 | 认领（docs/cli.zh-CN.md:156） | 恢复认领任务（持续 …） | 同第 7 条。 |
| 13 | src/renderer/src/runnerUi.ts:742 | 事件名：已领取任务（控制面来源） | 术语 | 认领（docs/cli.zh-CN.md:114、:27） | 已认领任务 | GitHub 来源的「已领取作业」与文档一致，不动。 |
| 14 | src/renderer/src/runnerUi.ts:749 | 事件名：清理未完成，暂停领取任务 / 清理完成，恢复领取任务 | 术语 | 认领（docs/cli.zh-CN.md:149–156） | 清理未完成，暂停认领任务 / 清理完成，恢复认领任务 | 同第 7 条。 |

#### 输出记录的提示（runnerJob.ts）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 15 | src/renderer/src/runnerJob.ts:131 | 输出已达记录上限（N MiB），之后的内容未记录。完整内容请查看平台上的作业日志 | 术语 | 控制面或 GitHub 上的作业日志（docs/cli.zh-CN.md:175） | 输出已达记录上限（N MiB），之后的内容未记录。完整内容请查看控制面或 GitHub 上的作业日志 | 与文档原话一致；「平台」改成文档用的「控制面」。 |

#### 「设置」视图：表单与保存栏（RunnerSettingsPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 16 | src/renderer/src/RunnerSettingsPanel.tsx:45 | 请填写工位名 | 术语 | 登记用主机名（docs/cli.zh-CN.md:51） | 请填写主机名 | 同第 5 条。 |
| 17 | src/renderer/src/RunnerSettingsPanel.tsx:137 | 仅在更换控制面或登记失效时需要重新录入。 | 标点空格 | 3.2 规则 5 | 仅在更换控制面或登记失效时需要重新录入 | 同一张表单里别的说明都不带句号（:156、:167、:208）。 |
| 18 | src/renderer/src/RunnerSettingsPanel.tsx:197 | 登记到 OHPCD 控制面，领取平台派发的任务。 | 术语 | 控制面（docs/cli.zh-CN.md:25）；认领（docs/cli.zh-CN.md:27） | 登记到 OHPCD 控制面，认领控制面派发的任务 | 「平台」改成「控制面」，「领取」改成「认领」；句末的句号同第 17 条去掉。 |
| 19 | src/renderer/src/RunnerSettingsPanel.tsx:207 | 字段名：工位名（下面的说明 :208 是「用于登记的主机名，如 polaris-1897」） | 术语 | 登记用主机名（docs/cli.zh-CN.md:51；docs/deployment.zh-CN.md:57） | 字段名：主机名 · 说明：登记用主机名，如 polaris-1897 | 字段名和说明现在用了两个叫法；统一成文档的「主机名」。 |
| 20 | src/renderer/src/RunnerSettingsPanel.tsx:278 | 关闭后 Runner 停止，不再领取任务；设置将保留。 | 术语 | 认领（docs/cli.zh-CN.md:189） | 关闭后 Runner 停止，不再认领任务；设置将保留。 | 同第 7 条。 |
| 21 | src/renderer/src/RunnerSettingsPanel.tsx:465 | 没有未保存的更改。 | 标点空格 | 3.2 规则 5 | 没有未保存的更改 | 短语结尾不加句号；保存栏里别的状态（:307–:309 的「已保存 · …」）都不带。 |
| 22 | src/renderer/src/RunnerSettingsPanel.tsx:473 | 尚未配置任务来源。选择来源并填写所需信息，保存后 Runner 将在此页签中领取并执行任务。 | 术语 | 认领（docs/cli.zh-CN.md:27） | 尚未配置任务来源。选择来源并填写所需信息，保存后 Runner 将在此页签中认领并执行任务。 | 同第 7 条。 |
| 23 | src/renderer/src/RunnerSettingsPanel.tsx:529 | 登记令牌在仓库的 Settings → Actions → Runners → New self-hosted runner 页面生成，一小时后失效；应用不替你生成。 | 口语 | 3.2 规则 3（不用「你」）；docs/deployment.zh-CN.md:211 | 登记令牌在仓库的 Settings → Actions → Runners → New self-hosted runner 页面生成，一小时后失效；应用不代为生成。 | 去掉「你」。 |
| 24 | src/renderer/src/RunnerSettingsPanel.tsx:532 | 工作目录隔离级别下，作业脚本可读取此登记信息，请仅登记到可信仓库。 | 术语 | 工作目录后端（docs/deployment.zh-CN.md:244；docs/security.zh-CN.md:59、:118） | 工作目录后端下，作业脚本可读取此登记信息，请仅登记到可信仓库。 | 文档把这种运行方式叫「工作目录后端」，没有「工作目录隔离级别」这个说法。 |

#### 设置窗口里的 Runner 分区（RunnerSettings.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 25 | src/renderer/src/RunnerSettings.tsx:32 | 已登记到控制面 · 工位编号 xxxxxxxx | 术语 | 工位 id（docs/cli.zh-CN.md:25；docs/deployment.zh-CN.md:106） | 已登记到控制面 · 工位 id xxxxxxxx | 与文档一致。 |

#### 「更换控制面」对话框（RunnerConfirm.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 26 | src/renderer/src/RunnerConfirm.tsx:19–20 | 这台设备上已有 Runner 的登记。更换地址后，原登记和还没有用掉的票据都会被清除（清不掉时 Runner 不会启动），工位令牌不会被发往新地址；之后需要用新控制面签发的票据重新登记。 | 指代 | 3.2 规则 6 | 此设备上已有 Runner 的登记。更换地址后，原登记和还没有用掉的票据都会被清除（清不掉时 Runner 不会启动），工位令牌不会被发往新地址；之后需要用新控制面签发的票据重新登记。 | 只把「这台设备」改成「此设备」，其余不动。 |

#### 主进程里交给界面显示的文字

这些文字在界面上的落点：「配置错误：…」（src/renderer/src/RunnerWorkspace.tsx:85）、「启动失败：…」（:98）、「等待注册票据：…」（:95）、设置视图保存栏的「未保存：…」或红色提示（src/renderer/src/RunnerSettingsPanel.tsx:405、:413）、对话框里的出错一行（:574、:611）。

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 27 | src/main/runner-host.ts:355 | 登记记录写不进去（state 目录不可写或空间已满）：分不清身份和票据属于哪个控制面时 Runner 不会启动。请检查存储空间后重启应用 | 口语 | 3.2 规则 3 | 登记记录无法写入（state 目录不可写或空间已满）：无法确认身份与票据所属的控制面时，Runner 不会启动。请检查存储空间后重启应用 | 「写不进去」「分不清」是口语；原因和处理办法都保留。 |
| 28 | src/main/runner-host.ts:682 | 票据写不进关键资产存储： | 口语 | 3.2 规则 3 | 票据无法写入关键资产存储： | 同上；只换说法。 |
| 29 | src/main/runner-host.ts:763 | 关键资产存储读不出来，Runner 没有启动： | 口语 | 3.2 规则 3 | 关键资产存储无法读取，Runner 未启动： | 同上。 |
| 30 | src/main/runner-host.ts:769 | 控制面地址已改为 …，但给原来的控制面（…）留着没用的票据没能清除；为了不让这张票据被提交到新地址，Runner 没有启动。请先清除票据再启动 | 口语 / 冗长 | 3.2 规则 3 | 控制面地址已改为 …，但原控制面（…）的注册票据未能清除；为避免该票据被提交到新地址，Runner 未启动。请先清除票据，再启动 Runner | 「留着没用的」「这张」是口语；「票据」写全为「注册票据」（这一句不缺空间）。 |
| 31 | src/main/runner-host.ts:862 | 自检未通过： | 术语 | 自评（docs/cli.zh-CN.md:24；docs/deployment.zh-CN.md:107） | 自评未通过： | 同第 6 条。这句经「Runner 不可用」画面的原因一行显示。 |
| 32 | src/main/runner-host.ts:864 | 内嵌的 ohpcd-runner 在这台设备上无法执行 | 指代 | 3.2 规则 6 | 内嵌的 ohpcd-runner 在此设备上无法执行 | 同第 26 条。 |
| 33 | src/main/runner-host.ts:1055 | 还没有填 GitHub 仓库地址和 Runner 名字：在设置页填好并保存 | 术语 | 3.2 规则 4（界面里叫「Runner 名称」「设置」：src/renderer/src/RunnerSettingsPanel.tsx:161） | 尚未填写 GitHub 仓库地址和 Runner 名称 · 请在「设置」中填写并保存 | 主进程写「Runner 名字」「设置页」，界面写「Runner 名称」「设置」；按界面已定的叫法统一。 |
| 34 | src/main/runner-host.ts:1061 | 还没有向 GitHub 登记：先在设置页登记 | 术语 | 3.2 规则 4 | 尚未向 GitHub 登记 · 请先在「设置」中登记 | 同第 33 条；界面里「尚未登记」是现成的写法。 |
| 35 | src/main/runner-host.ts:1069 | config.json 缺 url | 冗长 | docs/troubleshooting.zh-CN.md:25（控制面地址必填） | 未填写控制面地址（config.json 缺 url） | 先说用户能懂的原因，技术细节放在括号里。 |
| 36 | src/main/runner-host.ts:1071 | 控制面地址无效：…（改好配置并保存后重试） | 口语 | 3.2 规则 3 | 控制面地址无效：…（请修改控制面地址并保存后重试） | 「改好配置」说得更明确。 |
| 37 | src/main/runner-host.ts:1115（同 :1158） | 无法启动内嵌的 ohpcd-runner： | 冗长 | 3.2 规则 1 | 内嵌的 ohpcd-runner：+ 原因 | 界面已经在前面加了「启动失败：」，连起来是「启动失败：无法启动…」，重复。 |
| 38 | src/main/runner-host.ts:1426 | 先填好仓库地址和 Runner 名字并保存配置 | 术语 | 3.2 规则 4 | 请先填写仓库地址和 Runner 名称并保存 | 同第 33 条。 |
| 39 | src/main/runner-host.ts:1429 | 已经登记过。要换一份登记，先移除现在的登记 | 口语 / 术语 | 3.2 规则 3、规则 4 | 已登记 · 如需更换，请先移除登记 | 与界面里同一意思的一句（src/renderer/src/RunnerSettingsPanel.tsx:156「如需更改，请先移除登记」）用同一种说法。 |
| 40 | src/main/runner-host.ts:1451 | 登记没有成功（退出码 …），详见日志 | 术语 | 3.2 规则 4 | 登记失败（退出码 …），详见日志 | 界面里都写「登记失败」（src/renderer/src/RunnerSettingsPanel.tsx:452、:583）。 |
| 41 | src/main/runner-host.ts:1454 | 登记没有完成： | 术语 | 3.2 规则 4 | 登记失败： | 同第 40 条。 |
| 42 | src/main/runner-host.ts:1460 | 登记令牌的临时文件没能删除（令牌在一小时内还能用来登记）：请重启应用，到应用数据目录的 runner-github 下删掉 register-token | 口语 | 3.2 规则 3；docs/deployment.zh-CN.md:211 | 登记令牌的临时文件未能删除（一小时内仍可用于登记）：请重启应用，并手动删除应用数据目录下 runner-github 中的 register-token | 「没能」「删掉」是口语。 |
| 43 | src/main/runner-host.ts:1483 | 移除登记没有完成（退出码 …），详见日志 | 术语 | 3.2 规则 4 | 移除登记失败（退出码 …），详见日志 | 同第 40 条。 |
| 44 | src/main/runner-host.ts:1486 | 移除登记没有完成： | 术语 | 3.2 规则 4 | 移除登记失败： | 同第 40 条。 |
| 45 | src/main/runner-host.ts:1647 | 本机原来的登记无法确认是在哪个控制面做的（旧版本登记的，或者登记记录丢失），已经清除；需要用现在配置的控制面签发的票据重新登记 | 口语 / 冗长 | 3.2 规则 1、规则 3 | 原登记无法确认所属的控制面（旧版本登记，或登记记录丢失），已清除 · 请用当前控制面签发的注册票据重新登记 | 「做的」是口语；这句接在「等待注册票据：」后面，改短一些。 |
| 46 | src/main/runner-host.ts:1793 | 控制面地址已从 … 改为 …，但给原来的控制面留着没用的票据没能清除；为了不让这张票据被提交到新地址，Runner 没有启动。请先清除票据再启动 | 口语 / 冗长 | 3.2 规则 3 | 控制面地址已从 … 改为 …，但原控制面的注册票据未能清除；为避免该票据被提交到新地址，Runner 未启动。请先清除票据，再启动 Runner | 同第 30 条。 |
| 47 | src/main/runner-host.ts:1794 | 给原来的控制面留着没用的票据没能清除；为了不让这张票据被提交到新地址，Runner 没有启动。请先清除票据再启动 | 口语 / 冗长 | 3.2 规则 3 | 原控制面的注册票据未能清除；为避免该票据被提交到新地址，Runner 未启动。请先清除票据，再启动 Runner | 同第 30 条。 |
| 48 | src/main/runner-host.ts:1818 | 控制面地址已从 … 改为 …，但本机的原登记没能清除；为了让原登记的令牌不被发往新地址，Runner 没有启动。请重启应用后再试 | 术语 / 口语 | 工位令牌（docs/cli.zh-CN.md:113）；术语表「不再使用：令牌」 | 控制面地址已从 … 改为 …，但本机的原登记未能清除；为避免原登记的工位令牌被发往新地址，Runner 未启动。请重启应用后重试 | 单写的「令牌」按术语表写成「工位令牌」。 |
| 49 | src/main/runner-host.ts:1819 | 本机有一份无法确认登记在哪个控制面的身份，但没能清除；为了让它的令牌不被发往无法确认的地址，Runner 没有启动。请重启应用后再试 | 术语 / 口语 | 工位令牌（docs/cli.zh-CN.md:113） | 本机有一份无法确认所属控制面的登记，但未能清除；为避免其工位令牌被发往无法确认的地址，Runner 未启动。请重启应用后重试 | 同第 48 条；「身份」在界面上都叫「登记」。 |
| 50 | src/main/runner-host.ts:1845 | 工位名只能用字母数字开头，含点、下划线、连字符 | 术语 | 登记用主机名（docs/cli.zh-CN.md:51） | 主机名只能用字母数字开头，含点、下划线、连字符 | 同第 5 条。 |
| 51 | src/main/runner-host.ts:1885 | 已经按现在的仓库地址、名字与标签登记：要换，先移除登记 | 口语 / 术语 | 3.2 规则 3、规则 4 | 已按当前的仓库地址、Runner 名称与标签登记 · 如需更改，请先移除登记 | 同第 33、39 条。 |
| 52 | src/main/runner-host.ts:1892 | 启用前要先填 GitHub 仓库地址和 Runner 名字 | 术语 | 3.2 规则 4 | 启用前请先填写 GitHub 仓库地址和 Runner 名称 | 同第 33 条。 |
| 53 | src/main/runner-host.ts:1908 | 明文连接已放行：控制面地址、入网票据和工位令牌在网络上不加密 | 术语 | 注册票据（docs/deployment.zh-CN.md:24；术语表「不再使用：入网票据」） | 明文连接已放行 · 控制面地址、注册票据与工位令牌以明文传输 | 「入网票据」是术语表里停用的说法；后半句与界面里同一句话（src/renderer/src/runnerUi.ts:208）一致。 |
| 54 | src/main/runner-host.ts:1909 | 控制面地址是明文 http 且不在本机，Runner 将拒绝启动；如确有必要，请打开「允许明文连接」 | 术语 | 3.2 规则 4 | 控制面地址为 http 且不在本机，Runner 无法启动。确需使用时，请开启「允许明文连接」 | 界面里同一句话已经按以前的改写稿改过（src/renderer/src/runnerUi.ts:209），保存后的这句警告还是旧写法。 |
| 55 | src/main/runner-host.ts:1968 | 票据写不进关键资产存储： | 口语 | 3.2 规则 3 | 票据无法写入关键资产存储： | 同第 28 条。 |
| 56 | src/main/runner-host.ts:2019 | (还没有日志文件) | 标点空格 | 3.2 规则 5 | （暂无日志文件） | 换成全角括号；「还没有」改成「暂无」，与界面里的「暂无输出」一致。这句显示在「日志」视图里。 |
| 57 | src/main/runner-host.ts:2033 | 日志目录建不出来： | 口语 | 3.2 规则 3 | 无法创建日志目录： | 「建不出来」是口语。 |
| 58 | src/main/runner-host.ts:2046 | 任务编号不对 | 口语 | 3.2 规则 3 | 任务编号无效 | 同上。 |
| 59 | src/main/runner-github.ts:94 | Runner 名字最长 64 个字符 | 术语 | 3.2 规则 4 | Runner 名称最长 64 个字符 | 同第 33 条。 |
| 60 | src/main/runner-github.ts:95 | Runner 名字只能由字母、数字、下划线、连字符组成，并且用字母或数字开头 | 术语 | 3.2 规则 4 | Runner 名称只能由字母、数字、下划线、连字符组成，并且用字母或数字开头 | 同第 33 条。 |
| 61 | src/main/runner-github.ts:128 | 登记令牌过长，不像一个登记令牌 | 口语 | 3.2 规则 3 | 登记令牌过长，不是有效的登记令牌 | 「不像一个」是口语。 |
| 62 | src/main/runner-github.ts:221 | 系统没有按 0600 保存登记令牌文件（实际是 …），没有登记 | 口语 | 3.2 规则 3 | 系统没有按 0600 保存登记令牌文件（实际是 …），未登记 | 「没有登记」改成界面上通用的「未登记」。 |

#### 原先待定、按评审意见定下以后建议改写的文字

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| T1 | src/renderer/src/RunnerWorkspace.tsx:721 | 等待作业输出… | 术语 | 评审意见（2026-12-22）第 6 点；任务 / 作业（README.zh-CN.md:17） | 按来源切换：控制面来源时「等待任务输出…」，GitHub 来源时「等待作业输出…」 | 「任务」只用于控制面来源的工作单元，GitHub 来源的仍叫「作业」。同一文件第 873、959 行已经按来源切换，这里改成一样的做法。 |
| T2 | src/renderer/src/RunnerWorkspace.tsx:837 | 系统关键资产存储 | 术语 | 评审意见（2026-12-22）；系统密钥库（docs/security.zh-CN.md:10；docs/architecture.zh-CN.md:154） | 系统密钥库 | 按 Runner 文档的叫法改。 |
| T3 | src/renderer/src/RunnerWorkspace.tsx:866 | 当前作业（右侧栏标题；:963 的按钮「回到当前作业」同） | 术语 | 评审意见（2026-12-22）第 6 点；任务 / 作业（README.zh-CN.md:17） | 按来源切换：当前任务 / 当前作业（第 963 行的按钮同：回到当前任务 / 回到当前作业） | 同本组原先待定的第 T1 条。 |
| T4 | src/renderer/src/RunnerWorkspace.tsx:1083 | 作业详情（右侧栏标题与 aria-label；:1086、:1093 同） | 术语 | 评审意见（2026-12-22）第 6 点；任务 / 作业（README.zh-CN.md:17） | 按来源切换：任务详情 / 作业详情（第 1086、1093 行同） | 同本组原先待定的第 T1 条。 |
| T5 | src/renderer/src/runnerUi.ts:594 | 任务租约失效，已停止执行 | 术语 | 评审意见（2026-12-22）；租约丢失（docs/troubleshooting.zh-CN.md:72） | 任务租约丢失，已停止执行 | 按 Runner 文档的叫法改。 |
| T6 | src/renderer/src/runnerJob.ts:225 | 成功（运行环境问题） | 术语 | 评审意见（2026-12-22）；基础设施错误（docs/cli.zh-CN.md:186；docs/job-runtime.zh-CN.md:162） | 成功（基础设施错误） | 按 Runner 文档的叫法改；写法是「{结论}（基础设施错误）」，只在 GitHub 把这次失败标成基础设施错误时出现。 |
| T7 | src/renderer/src/RunnerLocations.tsx:59 | 作业工作目录（:85 同） | 术语 | 评审意见（2026-12-22）；任务目录（docs/cli.zh-CN.md:50；docs/configuration.zh-CN.md:85） | 任务目录（第 85 行同） | 按 Runner 文档的叫法改。 |
| T8 | src/main/runner-host.ts:1034 | 仅鸿蒙支持（:1655 同） | 术语 | 评审意见（2026-12-22）：系统名称写 HarmonyOS | 仅 HarmonyOS 支持（第 1655 行同） | 系统名称统一写「HarmonyOS」，与界面其余地方（RunnerWorkspace.tsx:821）相同。 |

### 5.2 第 2 组：设置窗口、新建连接、对话框与命令面板

#### 设置窗口（Settings.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/Settings.tsx:76 | 凭证与密钥 | 术语 | Runner 文档一律写「凭据」（README.zh-CN.md:16、README.zh-CN.md:93）；须知 3.2 规则 4 | 凭据与密钥 | 应用里两种写法并存：Runner 的界面文字写「凭据」（如 src/renderer/src/RunnerLocations.tsx:10），保管库的界面写「凭证」。要与 Runner 文档一致，应统一成「凭据」。这是全应用范围的改名，需要与其他组里的凭据面板一并改。 |
| 2 | src/renderer/src/Settings.tsx:114 | 新建终端标签 | 术语 | 须知 3.1 术语表「页签」；Runner 文档里「标签」只指 runner label（README.zh-CN.md:69）；copy-sheet.md:240 | 新建终端页签 | 同一张快捷键表里第 116 行已经写「关闭当前页签」，前后不一致。 |
| 3 | src/renderer/src/Settings.tsx:139 | local=仅本机 · lan=局域网 · all=全部 | 冗长 | 须知 3.2 规则 1 | （删去这条提示） | 分段选项「本机」「局域网」「全部」（第 140 行）就在旁边，提示把三个选项又说了一遍；local、lan、all 是配置里的取值，不该出现在界面上。如果要保留提示，可改为「可以连入此设备的网络范围」。 |
| 4 | src/renderer/src/Settings.tsx:292 | 关闭 (Esc) | 标点空格 | 须知 3.2 规则 5 | 关闭（Esc） | 用的是半角括号和空格，同一文件里其余括号都是全角（如第 115 行「多路输入（键入同步全部窗格）」）。 |
| 5 | src/renderer/src/Settings.tsx:298 | 关闭标签前确认 | 术语 | 同第 2 条 | 关闭页签前确认 | 「标签」只指 GitHub 的 runner label，标签栏里的一项统一叫「页签」。 |
| 6 | src/renderer/src/Settings.tsx:347 | 新终端标签使用的解释器，随时可切换 | 术语 | 同第 2 条 | 新终端页签使用的解释器，随时可切换 | 同第 2 条。 |
| 7 | src/renderer/src/Settings.tsx:367 | Keepalive 秒 | 术语 | 须知 3.2 规则 4 | 保活间隔（秒） | 新建连接的表单里同一个量写「保活秒」（src/renderer/src/SessionManager.tsx:213），同一行的提示里又写「保活间隔」，三处三个写法。统一为「保活间隔」，单位写在括号里。 |
| 8 | src/renderer/src/Settings.tsx:367 | 空闲保活间隔（新连接生效，0=关） | 标点空格 | 须知 3.2 规则 5、规则 1 | 新连接生效 · 0 表示关闭 | 名称改成「保活间隔（秒）」以后，提示不必再说一遍「保活间隔」；「0=关」是缩写的记法，两个短语之间按规则用「·」。 |
| 9 | src/renderer/src/Settings.tsx:375 | 内置 Echo | 术语 | 须知 3.2 规则 4 | 内置 Echo Agent | 默认 Agent 在主进程里的名称是「内置 Echo Agent」（src/main/agents.ts:43、src/main/agents.ts:94），设置里少写了「Agent」。 |
| 10 | src/renderer/src/Settings.tsx:389 | 环境 CPU/内存采样间隔 | 标点空格 | 须知 3.2 规则 5 | 环境 CPU 与内存的采样间隔 | 并列的两项用斜线连接，不合规则；这里用「与」比用「·」清楚。 |
| 11 | src/renderer/src/Settings.tsx:395 | 凭证保管库加密存储 SSH 密码 / 私钥 / Token。管理与轮换入口将在凭证页开放，此区展示只读状态。 | 术语、标点空格 | Runner 文档写「凭据」「令牌」（README.zh-CN.md:16、docs/cli.zh-CN.md:15）；须知 3.2 规则 4、规则 5 | 凭据保管库加密保存 SSH 密码 · 私钥 · 令牌。管理与轮换入口将在凭据页开放，此处只读。 | 「凭证」改为「凭据」（同第 1 条）；英文的 Token 改为文档用的「令牌」；并列的三项用「·」分隔；「此区展示只读状态」缩成「此处只读」。 |

#### 新建连接（SessionManager.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 12 | src/renderer/src/SessionManager.tsx:103 | RDP 直连暂禁用（native 崩溃待修），可先用 VNC | 口语 | 须知 3.2 规则 3 | RDP 连接暂不可用，可先用 VNC | 「native 崩溃待修」是开发时的说法，用户不用知道；这句话同时是「连接」按钮的悬停提示（第 246 行）。 |
| 13 | src/renderer/src/SessionManager.tsx:129 | 关闭 (Esc) | 标点空格 | 须知 3.2 规则 5 | 关闭（Esc） | 同第 4 条。 |
| 14 | src/renderer/src/SessionManager.tsx:194 | 密码存入凭证保管库 | 术语 | 同第 1 条 | 密码存入凭据保管库 | 「凭证」改为「凭据」。 |
| 15 | src/renderer/src/SessionManager.tsx:199 | 密钥名 | 术语 | 须知 3.2 规则 4 | 密钥名称 | SSH 密码框里同一个输入项写「密钥名称」（src/renderer/src/SshConnect.tsx:89）。 |
| 16 | src/renderer/src/SessionManager.tsx:213 | 保活秒 | 术语 | 同第 7 条 | 保活间隔（秒） | 与设置里的名称统一。 |
| 17 | src/renderer/src/SessionManager.tsx:215 | 跳板 | 术语 | 须知 3.2 规则 4 | 跳板机 | 密码框、连接失败提示、删除确认里都写「跳板机」（src/renderer/src/SshConnect.tsx:137、src/renderer/src/connectError.ts:7、src/renderer/src/profileDelete.ts:33）。 |

#### SSH 密码框与跳板机密码框（SshConnect.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 18 | src/renderer/src/SshConnect.tsx:65 | 密码还没有提交，对话框保持打开。要放弃请点「取消」。 | 冗长 | 须知 3.2 规则 1 | 密码尚未提交，要放弃请点「取消」 | 这句话在点了遮罩之后出现，对话框还开着是用户看得见的，不必再说；后半句是处理办法，保留。 |
| 19 | src/renderer/src/SshConnect.tsx:85 | 使用密钥认证 | 冗长 | 须知 3.2 规则 2 | 使用密钥 | 这是展开「密钥名称」输入项的按钮，六个字，超出按钮 2–4 个字的要求；旁边就是「密码」输入项，「认证」二字可以省去。如果觉得「使用密钥」不够明确，可以用「密钥认证」。 |
| 20 | src/renderer/src/SshConnect.tsx:132 | 密码还没有提交，对话框保持打开。要放弃请点「取消」。 | 冗长 | 须知 3.2 规则 1 | 密码尚未提交，要放弃请点「取消」 | 同第 18 条。 |

#### Agent 权限对话框（AcpPermissionDialog.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 21 | src/renderer/src/AcpPermissionDialog.tsx:35 | Agent 请求在你的电脑上执行： | 指代 | 须知 3.2 规则 6；须知 3.1 术语表「此设备」 | Agent 请求在此设备上执行： | 设备统称「此设备」，不用「你的电脑」这种第二人称的说法。 |
| 22 | src/renderer/src/AcpPermissionDialog.tsx:39 | Agent 没有说明要执行的内容。 | 冗长 | 须知 3.2 规则 1、规则 5 | Agent 未说明要执行的内容 | 这是一句状态说明，用短语，结尾不加句号；「没有」改「未」更短。 |

#### 共用的对话框（Ask.tsx）

Dialog.tsx、CommandPalette.tsx、acpPermission.ts、copyButton.ts、profileDelete.ts 没有需要改的文字。

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 23 | src/renderer/src/Ask.tsx:74 | {名称}还没有保存，对话框保持打开。要放弃请点「取消」。 | 冗长 | 须知 3.2 规则 1 | {名称}尚未保存，要放弃请点「取消」 | 与第 18 条是同一句话的另一种写法（带输入框的对话框用），两处一起改，说法保持一致。{名称} 是输入项的名称，没有名称时是「内容」（第 67 行）。 |

#### 连接失败提示（connectError.ts）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 24 | src/renderer/src/connectError.ts:11 | 找不到这台主机，请检查地址 | 指代 | 须知 3.2 规则 6 | 找不到该主机，请检查地址 | 不用「这台」。 |
| 25 | src/renderer/src/connectError.ts:13 | 网络不通，请检查这台电脑的网络 | 指代 | 须知 3.2 规则 6；须知 3.1 术语表「此设备」 | 网络不通，请检查此设备的网络 | 设备统称「此设备」。 |
| 26 | src/renderer/src/connectError.ts:14 | 主机密钥核对没有通过 | 冗长 | 须知 3.2 规则 1 | 主机密钥核对未通过 | 结果用短语，「没有通过」缩为「未通过」。 |

#### 主进程交给界面显示的文字（index.ts）

其余主进程文件里会显示的中文（ssh.ts 的 ZMODEM 提示与跳板机报错、keys.ts、acp.ts、agents.ts、sessions.ts）不用改。

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 27 | src/main/index.ts:1340 | 超过 10MB，请用 SSH 文件面板 | 术语 | 须知 3.2 规则 4 | 超过 10 MB，请用「SFTP 文件传输」面板上传 | 界面上这个面板叫「SFTP 文件传输」（src/renderer/src/App.tsx:96、src/renderer/src/App.tsx:303），没有叫「SSH 文件面板」的面板。「10 MB」中间的空格取决于第 3.8 节第 2 条的问题；如果决定不留空格，就写「10MB」。 |
| 28 | src/main/index.ts:1456 | # 手册不可用 · 打包内未找到 MANUAL.md。 | 口语 | 须知 3.2 规则 3 | # 手册不可用 · 安装包内未找到手册文件。 | 这是手册查看器打不开手册时显示的替代内容；「打包内」是开发时的说法，MANUAL.md 是文件名，都不该给用户看。如果这种情况下有明确的处理办法（例如更新应用），可以在句末补上。 |

#### 原先待定、按评审意见定下以后建议改写的文字

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 2 | src/renderer/src/Settings.tsx:382 | 1200ms | 空格 | 评审意见（2026-12-22）第 2 点 | 1200 ms | 数字与英文单位之间留一个空格，界面代码里用不换行的空格（U+00A0）。 |
| 3 | src/renderer/src/Settings.tsx:389 | 1s | 空格 | 评审意见（2026-12-22）第 2 点 | 1 s | 数字与英文单位之间留一个空格，界面代码里用不换行的空格（U+00A0）。 |
| 4 | src/renderer/src/Settings.tsx:336 | 字号 {数值}px | 空格 | 评审意见（2026-12-22）第 2 点 | 字号 {数值} px | 数字与英文单位之间留一个空格，界面代码里用不换行的空格（U+00A0）。 |
| 5 | src/main/ssh.ts:770 | ZMODEM 已接收 {文件名}（{字节数}B） | 空格 | 评审意见（2026-12-22）第 2 点 | ZMODEM 已接收 {文件名}（{字节数} B） | 数字与英文单位之间留一个空格，界面代码里用不换行的空格（U+00A0）。 |
| 6 | src/renderer/src/Settings.tsx:156 | v{版本} · React Shell v4 | 术语 | 评审意见（2026-12-22）第 2 点 | v{版本} | 「React Shell」是内部的名称，用户不需要知道；关于一栏只留版本号。 |
| 7 | src/renderer/src/Settings.tsx:400 | 插件的启用/禁用与命令面板入口在右侧「插件」面板中操作，此处提供全局开关。 | 术语 | 评审意见（2026-12-22，已核实） | 插件在右侧「插件」面板中启用或禁用。 | 「插件」一节只有这一句说明，没有全局开关；设置窗口的设计稿也把这一节留到功能做完再加回，里面没有开关。所以去掉「此处提供全局开关」；并列用「或」，不用斜线。 |

### 5.3 第 3 组：主窗口、菜单栏与会话侧栏

#### 菜单栏（App.tsx 第 60–121 行、第 217–220 行）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/App.tsx:62 | 新建终端标签 | 术语 | 须知 3.1 术语表「页签」（copy-sheet.md:25、copy-sheet.md:240）；Runner 文档里「标签」只指 runner label（README.zh-CN.md:69、docs/cli.zh-CN.md:90）；须知 3.2 规则 4 | 新建终端页签 | 同一组菜单的下一项已经写「关闭当前页签」（src/renderer/src/App.tsx:63），前后不一致；第 2 组对设置窗口里同一条快捷键说明也是这样改的。 |
| 2 | src/renderer/src/App.tsx:93 | 凭证保管库 | 术语 | Runner 文档一律写「凭据」（README.zh-CN.md:16、README.zh-CN.md:93）；须知 3.2 规则 4 | 凭据保管库 | 应用里「凭证」「凭据」两种写法并存，Runner 的界面文字写「凭据」。这是全应用范围的改名，要与第 2 组（设置窗口的「凭证与密钥」等）一并改。 |
| 3 | src/renderer/src/App.tsx:217 | 设置 (Ctrl+,) | 标点空格 | 须知 3.2 规则 5；copy-sheet.md:69（「查找（Ctrl+F）」的写法） | 设置（Ctrl+,） | 括号是半角的，前面还多一个空格；界面上的括号一律用全角（第 2 组对「关闭 (Esc)」也是这样改的）。 |

#### 页签栏（App.tsx 第 244–285 行）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 4 | src/renderer/src/App.tsx:244 | 新建标签 (Ctrl+Shift+T) | 术语、标点空格 | 同第 1 条；须知 3.2 规则 5 | 新建页签（Ctrl+Shift+T） | 「标签」改为「页签」，与菜单项「新建终端页签」一致；括号改为全角，同第 3 条。 |
| 5 | src/renderer/src/App.tsx:267 | 上一次运行没有通过：打开 Runner 页签查看 | 术语、标点空格 | copy-sheet.md:107、copy-sheet.md:221（「没有通过」改为「失败」）；Runner 文档对 `failed` 写「失败」（docs/architecture.zh-CN.md:15）；须知 3.2 规则 4、规则 5 | 上一次运行失败 · 打开 Runner 页签查看 | 「上一次运行」与 Runner 文档一致（docs/troubleshooting.zh-CN.md:143），保留；「没有通过」按改写稿统一为「失败」；说明与处理办法两个短语之间按规则用「·」。 |

#### 工具条与状态栏（App.tsx 第 302–316 行、第 360–405 行）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 6 | src/renderer/src/App.tsx:363 | · {n} 标签 | 术语 | 同第 1 条 | · {n} 页签 | 状态栏里数的是页签的个数，按术语表写「页签」。 |
| 7 | src/renderer/src/App.tsx:377 | 多路输入：键入同时发到全部窗格 (Ctrl+Shift+B) | 标点空格 | 须知 3.2 规则 5 | 多路输入：键入同时发到全部窗格（Ctrl+Shift+B） | 同第 3 条，括号改为全角。 |
| 8 | src/renderer/src/App.tsx:381 | 广播 {n} 终端 ／ 广播关 | 口语 | 须知 3.2 规则 1、规则 3（参照 copy-sheet.md:122 把「关着」改成「未启用」的做法） | 广播至 {n} 个终端 ／ 广播已关闭 | 「广播关」是省略的说法，改为「广播已关闭」；「广播 N 终端」缺少介词和量词，补全成完整的短语。这个功能在菜单里叫「多路输入」（src/renderer/src/App.tsx:84），状态栏里用「广播」表示它的开与关，是否也要统一成「多路输入」请一并决定。另外，第 377 行的提示说键入发到「全部窗格」，这里数的却是页签的个数（`tabs.length`），分屏时两个数不相等；改计数方式不属于文字改写，这里只提出。 |
| 9 | src/renderer/src/App.tsx:391 | 重连中…第{n}次 | 标点空格 | 须知 3.2 规则 5 | 重连中…（第 {n} 次） | 「第 N 次」直接接在省略号后面，中文与数字之间也没有空格；加上括号和空格。 |
| 10 | src/renderer/src/App.tsx:392 | failed ／ reconnected | 术语 | 须知 3.2 规则 4 | 重连失败 ／ 已重连 | 这一块显示重连状态：正在重连时显示第 391 行的「重连中…」，其余两种状态没有对应的中文，显示的是主进程发来的状态代码本身（src/main/ssh.ts:976 的 `failed`、src/main/ssh.ts:1012 的 `reconnected`），所以界面上会出现英文。改写稿只是给这两种状态补上中文，不改重连逻辑。顺带发现：src/renderer/src/App.tsx:909 只在收到 `connected` 时清掉这块状态，而主进程不发这个状态，所以重连成功后的状态会一直显示，这是行为问题，不在本次改写范围内。 |

#### 会话侧栏（SessionSidebar.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 11 | src/renderer/src/SessionSidebar.tsx:153 | 过滤名称 / 主机 | 标点空格 | 须知 3.2 规则 5 | 按名称或主机过滤 | 并列的两项用斜线连接，不合规则；改成一句短语。过滤实际上也匹配用户名（src/renderer/src/SessionSidebar.tsx:76），这里只改写法，不增加内容。 |
| 12 | src/renderer/src/SessionSidebar.tsx:188 | 存当前 | 口语 | 须知 3.2 规则 2、规则 3 | 保存会话 | 「存当前」是省略的说法，离开这个侧栏就看不出是什么意思。菜单里同一个动作叫「保存当前会话」（src/renderer/src/App.tsx:91），按钮上的字限定 2–4 个，改为「保存会话」。 |
| 13 | src/renderer/src/SessionSidebar.tsx:162 | 连接 SSH 后点底部「存当前」保存为档案，／下次单击即可免密直连。 | 口语 | 须知 3.2 规则 3；同第 12 条 | 连接 SSH 后点击底部「保存会话」保存为档案，／下次单击即可免密直连。 | 空状态里引用的按钮名随第 12 条一起改；「点」按 copy-sheet.md:47 的写法改为「点击」。两行文字之间原有一个换行，照原样保留。 |

#### 终端窗格与搜索条（TermView.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 14 | src/renderer/src/TermView.tsx:396 | 上一个 (Shift+Enter) | 标点空格 | 须知 3.2 规则 5 | 上一个（Shift+Enter） | 同第 3 条，括号改为全角。 |
| 15 | src/renderer/src/TermView.tsx:397 | 下一个 (Enter) | 标点空格 | 须知 3.2 规则 5 | 下一个（Enter） | 同第 3 条。 |
| 16 | src/renderer/src/TermView.tsx:398 | 关闭 (Esc) | 标点空格 | 须知 3.2 规则 5 | 关闭（Esc） | 同第 3 条；与第 2 组对设置窗口、新建连接窗口里「关闭 (Esc)」的改法一致。 |

#### 对话框与提示（App.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 17 | src/renderer/src/App.tsx:564 | 设置里有未保存的更改，关闭后会丢掉。 | 口语 | 须知 3.2 规则 3 | 设置中有未保存的更改，关闭后将丢失。 | 「丢掉」是口语；「未保存的更改」与术语表一致，保留。 |
| 18 | src/renderer/src/App.tsx:737 | 读不到档案列表，找不到要用的跳板机。 | 口语 | 须知 3.2 规则 3（参照 copy-sheet.md:195 把「建不出目录或写不进去」改为「不可写」） | 无法读取档案列表，找不到指定的跳板机。 | 「读不到」「要用的」是口语。 |
| 19 | src/renderer/src/App.tsx:737 | 要用的跳板机档案已经不存在，可能已被删除。 | 口语、冗长 | 须知 3.2 规则 3、规则 1 | 指定的跳板机档案不存在，可能已被删除。 | 同第 18 条；「已经不存在」缩为「不存在」。 |
| 20 | src/renderer/src/App.tsx:740 | {目标名称}{原因}目标主机只能经跳板机访问时，直接连接会失败。 | 标点空格 | 须知 3.2 规则 5 | {目标名称}：{原因}目标主机只能经跳板机访问时，直接连接会失败。 | 目标名称后面直接接一句话，中间没有标点（显示出来是「web1要用的跳板机档案……」），加一个冒号分开。{原因} 是第 737 行两句中的一句。 |
| 21 | src/renderer/src/App.tsx:805 | 当前标签页不是已连接的 SSH 会话。请切换到 SSH 标签页后再保存。 | 术语 | 同第 1 条 | 当前页签不是已连接的 SSH 会话。请切换到 SSH 页签后再保存。 | 「标签页」与菜单里的「关闭当前页签」（src/renderer/src/App.tsx:63）指同一样东西，统一为「页签」。 |
| 22 | src/renderer/src/App.tsx:881 | 这个档案 | 指代 | 须知 3.2 规则 6 | 该档案 | 取不到档案名称时用它拼出标题「删除这个档案？」（src/renderer/src/App.tsx:891），按规则用「该」，不用「这个」。 |
| 23 | src/renderer/src/App.tsx:1332 | 已恢复上次布局：本地 {n} 个 · 远程占位 {n} 个（远程请在会话列表重连） | 口语、术语 | 须知 3.2 规则 1、规则 4 | 已恢复上次布局：本地 {n} 个 · 远程 {n} 个（未连接，请在会话侧栏重连） | 「占位」是开发时的说法，用户只需要知道远程页签还没有连上；「会话列表」在菜单里叫「会话侧栏」（src/renderer/src/App.tsx:83），按菜单的说法写。 |
| 24 | src/renderer/src/App.tsx:1377 | 当前只有一个窗格（关闭会话请用 Ctrl+W） | 术语 | 同第 1 条；须知 3.2 规则 4 | 当前只有一个窗格（关闭页签请按 Ctrl+W） | Ctrl+W 在菜单里对应的是「关闭当前页签」（src/renderer/src/App.tsx:63），提示里按菜单的说法写；「请用」改为「请按」。 |
| 25 | src/renderer/src/App.tsx:1587 | ZMODEM 接收中（远端发送文件） ／ ZMODEM 发送请求（远端要拉文件） | 口语 | 须知 3.2 规则 3 | ZMODEM 接收中（远端发送文件） ／ ZMODEM 发送请求（远端请求接收文件） | 「要拉文件」是口语；第一种状态的说法不用改。 |

#### 命令面板的条目（App.tsx 第 1130–1151 行，当前停用）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 26 | src/renderer/src/App.tsx:1131 | 关闭标签 | 术语 | 同第 1 条 | 关闭页签 | 同第 1 条。命令面板当前停用（src/renderer/src/App.tsx:31），这条文字现在不显示；代码保留，恢复时按改写稿显示。 |
| 27 | src/renderer/src/App.tsx:1131 | 广播开关 | 术语 | 须知 3.2 规则 4 | 切换多路输入 | 菜单里这个功能叫「多路输入」（src/renderer/src/App.tsx:84）；同一段里其他条目都是「切换主题」「切换全屏」这样的动词短语，这一条也改成动词短语。同样当前停用。 |

#### 主进程交给界面显示的文字（pty.ts）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 28 | src/main/pty.ts:126 | pty 后端不可用 (platform={platform}): {message} | 标点空格 | 须知 3.2 规则 5 | pty 后端不可用（platform={platform}）：{message} | 这是 `createPty` 加载 node-pty 失败时抛出的报错。HUE 面板启动容器终端失败时，会把这句报错显示在面板里（src/renderer/src/HuePanel.tsx:157）；其他调用处只把它写进控制台（src/renderer/src/App.tsx:499）。括号和冒号改为全角，与界面上其他提示一致。 |

#### 原先待定、按评审意见定下以后建议改写的文字

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 29 | src/renderer/src/App.tsx:398 | SSH 字符编码（点击切换） | 术语 | 评审意见（2026-12-22）第 2 点 | 终端编码（点击切换） | 菜单（App.tsx:106）和两条反馈（App.tsx:1390、1391）都叫「终端编码」，悬停提示统一成菜单的叫法。 |
| 30 | src/renderer/src/App.tsx:680 | RDP 直连暂不可用 | 术语 | 评审意见（2026-12-22）第 2 点 | RDP 连接暂不可用 | 与新建连接窗口里的同一条提示（SessionManager.tsx:103）写成一样。 |
| 31 | src/renderer/src/App.tsx:774 | RDP 直连暂不可用 | 术语 | 评审意见（2026-12-22）第 2 点 | RDP 连接暂不可用 | 同本组原先待定的第 30 条。 |
| 32 | src/renderer/src/App.tsx:857 | RDP 直连暂不可用 | 术语 | 评审意见（2026-12-22）第 2 点 | RDP 连接暂不可用 | 同本组原先待定的第 30 条。 |
| 35 | src/renderer/src/App.tsx:1601 | 发送笔记文件 | 冗长 | 评审意见（2026-12-22，按钮只写动作，解释放进悬停提示） | 按钮：发送 · 悬停提示：发送笔记目录中的文件，最多 5 个 | 按钮上只写动作。这个按钮依赖已经隐藏的「笔记」面板，去留见第九节的行为问题。 |

### 5.4 第 4 组：文件传输、网络工具、容器与远程桌面

#### SFTP 文件传输（SftpPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/SftpPanel.tsx:62 | 连接失败。请检查主机、端口、用户名和密码。 | 标点空格 | 规则 5 | 连接失败 · 请检查主机、端口、用户名和密码 | 原因和处理办法改用「·」分隔，去掉句号；内容不变 |
| 2 | src/renderer/src/SftpPanel.tsx:76 | 建立文件传输通道，不打开终端。 | 标点空格 | 规则 5 | 建立文件传输通道 · 不打开终端 | 并列的两点用「·」分隔，去掉句号 |
| 3 | src/renderer/src/SftpPanel.tsx:123 | 保存失败。需要保留的内容请先复制出去。 | 口语 / 标点空格 | 规则 3、5 | 保存失败 · 需要保留的内容请先复制到编辑器以外 | 「复制出去」偏口语；去掉两处句号 |
| 4 | src/renderer/src/SftpPanel.tsx:176 | {文件名} 里的修改还没有保存，关闭后将丢掉。 | 口语 / 标点空格 | 规则 3、5 | {文件名} 的修改尚未保存 · 关闭后将丢失 | 「丢掉」偏口语；去掉句号。「修改」是否改用「更改」见本节待定第 1 项 |
| 5 | src/renderer/src/SftpPanel.tsx:564 | 读取 {文件名} 失败。 | 标点空格 | 规则 5 | 读取 {文件名} 失败 | 对话框正文是短语，去掉句号 |
| 6 | src/renderer/src/SftpPanel.tsx:625 | 跟随 SSH 标签 · {主机} | 术语 | 术语表「页签」（copy-sheet.md:25、:240） | 跟随 SSH 页签 · {主机} | 这里的「标签」指标签栏里的一项，按术语表应叫「页签」 |
| 7 | src/renderer/src/SftpPanel.tsx:629 | 关闭实例 | 术语 | 规则 4 | 关闭连接 | 面板里其余各处都把一条 SFTP 连接叫「连接」（新建连接、新连接、仅 SFTP 直连），只有这里叫「实例」 |
| 8 | src/renderer/src/SftpPanel.tsx:655 | 仅文件传输：不打开终端，直接传输；SSH 终端：命令行与文件管理并用。 | 标点空格 | 规则 5 | 仅文件传输：不打开终端，直接传输 · SSH 终端：命令行与文件管理并用 | 两句并列说明改用「·」分隔，去掉句号；每句内部的结构保留 |
| 9 | src/renderer/src/SftpPanel.tsx:720 | {j.state}（显示 queued、running、paused、done、error、canceled） | 术语 | 规则 4 | 按状态显示中文：排队中、传输中、已暂停、已完成、失败、已取消 | 中文界面里直接显示英文状态；队列页签已经叫「传输中、已完成、失败」，状态列应与之一致。只改显示的文字，状态值本身不变 |
| 10 | src/renderer/src/SftpPanel.tsx:770 | 连接已断开，无法保存。需要保留的内容请先复制出去。 | 口语 / 标点空格 | 规则 3、5 | 连接已断开 · 无法保存 · 需要保留的内容请先复制到编辑器以外 | 与第 3 行是同类提示，写法保持一致 |

#### FTP（FtpPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/FtpPanel.tsx:63 | 无法连接服务器（网络不可达）——请检查网络或服务器地址 | 标点空格 | 规则 5；写法参照 copy-sheet.md:58 | 无法连接服务器（网络不可达）· 请检查网络或服务器地址 | 原因与处理办法之间用「·」分隔，不用破折号；「无法连接」与术语表一致，保留 |
| 2 | src/renderer/src/FtpPanel.tsx:64 | 连接被拒绝——端口未开放或 FTP 服务未启动 | 标点空格 | 规则 5；写法参照 copy-sheet.md:58 | 连接被拒绝 · 端口未开放或 FTP 服务未启动 | 同上 |
| 3 | src/renderer/src/FtpPanel.tsx:65 | 连接超时——服务器无响应 | 标点空格 | 规则 5；写法参照 copy-sheet.md:58 | 连接超时 · 服务器无响应 | 同上 |
| 4 | src/renderer/src/FtpPanel.tsx:66 | 主机不可达——检查地址与路由 | 标点空格 | 规则 5；写法参照 copy-sheet.md:58 | 主机不可达 · 请检查地址与路由 | 同上；处理办法补「请」，与第 1 行一致 |
| 5 | src/renderer/src/FtpPanel.tsx:67 | 域名解析失败——检查地址拼写 | 标点空格 | 规则 5；写法参照 copy-sheet.md:58 | 域名解析失败 · 请检查地址拼写 | 同上 |
| 6 | src/renderer/src/FtpPanel.tsx:68 | 登录失败——账号或密码错误 | 标点空格 | 规则 5；写法参照 copy-sheet.md:58 | 登录失败 · 账号或密码错误 | 同上 |
| 7 | src/renderer/src/FtpPanel.tsx:69 | 服务不可用或过多连接——稍后重试 | 标点空格 | 规则 3、5 | 服务不可用或连接数过多 · 请稍后重试 | 「过多连接」语序别扭；去掉破折号；处理办法补「请」，与本组其余各条一致 |
| 8 | src/renderer/src/FtpPanel.tsx:180 | 改名（出错提示的前缀） | 术语 | 规则 4 | 重命名 | 同一操作的对话框标题叫「重命名」，出错提示却叫「改名」；SFTP 面板也用「重命名」 |
| 9 | src/renderer/src/FtpPanel.tsx:231 | 连接后可添加更多实例 | 术语 | 规则 4 | 连接后可再添加连接 | 「实例」是开发者用语；面板里其余各处都叫「连接」（新连接、断开） |
| 10 | src/renderer/src/FtpPanel.tsx:238 | 连接断开 | 术语 | 规则 4 | 连接已断开 | 与 SFTP 面板的状态文字（SftpPanel.tsx:142）一致 |
| 11 | src/renderer/src/FtpPanel.tsx:249 | 上级 | 术语 | 规则 4 | 上级目录 | 与 SFTP 面板同名按钮的悬停提示（SftpPanel.tsx:252）一致 |
| 12 | src/renderer/src/FtpPanel.tsx:253 | 读取中… | 术语 | 规则 4 | 加载中… | 与 SFTP 面板的加载提示（SftpPanel.tsx:256）一致 |
| 13 | src/renderer/src/FtpPanel.tsx:272 | 改名 | 术语 | 规则 4 | 重命名 | 与第 8 行是同一处不一致的另一半；统一成 SFTP 面板用的「重命名」 |

#### 端口转发（FwdPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/FwdPanel.tsx:55 | 需要活动的 SSH 会话 | 冗长 | 规则 3 | 无活动的 SSH 会话 · 请先打开 SSH 终端 | 原文只说了需要什么，没说该做什么；改成「原因 · 处理办法」 |
| 2 | src/renderer/src/FwdPanel.tsx:149 | SOCKS5 动态代理：浏览器/工具指向此端口，流量经 SSH 加密到远端。 | 标点空格 | 规则 5 | SOCKS5 动态代理 · 浏览器或工具指向此端口 · 流量经 SSH 加密到远端 | 三点用「·」分隔，去掉句末句号；「浏览器/工具」改成文字 |
| 3 | src/renderer/src/FwdPanel.tsx:169 | 添加远程转发 | 冗长 | 规则 2 | 添加 | 「本地转发」页签下的按钮就叫「添加」；按钮所在页签已经说明是远程转发，悬停提示可写「添加远程转发」 |
| 4 | src/renderer/src/FwdPanel.tsx:187 | socks5 :{端口} | 术语 | 规则 4 | SOCKS5 :{端口} | 规则列表里的名称与页签名「SOCKS5」大小写不一致 |

#### ACP 接入（Panels.tsx 的 AIPanel）

本小节没有建议改写的文字，只有一项待定。

#### 网络工具箱（Panels.tsx 的 NetworkPanel）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/Panels.tsx:405 | 探测完成：{数量} 个地址（开指纹可见明细） | 口语 / 标点空格 | 规则 3、5 | 探测完成 · {数量} 个地址 · 开启服务指纹探测后显示明细 | 「开指纹」是缩略的口语说法；并列内容用「·」分隔 |
| 2 | src/renderer/src/Panels.tsx:413 | 错误: {信息} | 标点空格 | 规则 5 | 错误：{信息} | 中文后面的冒号应为全角；本组其余提示都用全角冒号 |
| 3 | src/renderer/src/Panels.tsx:427 | DNS | 术语 | 规则 4 | DNS 解析 | 同一面板里，结果第一行叫「DNS 解析」（Panels.tsx:340），页签却叫「DNS」 |

#### 插件（Panels.tsx 的 PluginPanel）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/Panels.tsx:517 | 无插件 — 放置 .pt-plugin 目录到插件根后自动加载 | 标点空格 | 规则 5 | 无插件 · 将 .pt-plugin 目录放入插件根目录后自动加载 | 用「·」代替破折号；「插件根」补全为「插件根目录」 |

#### 会话录制（SessLogPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/SessLogPanel.tsx:39 | 需要活动的终端标签 | 术语 / 冗长 | 术语表「页签」（copy-sheet.md:25、:240）；规则 3 | 无活动的终端页签 · 请先打开终端页签 | 「标签」按术语表改为「页签」；提示补上处理办法，与端口转发面板的同类提示写法一致 |
| 2 | src/renderer/src/SessLogPanel.tsx:89 | REC 标签 #{编号} | 术语 | 术语表「页签」（copy-sheet.md:25、:240） | REC 页签 #{编号} | 同上，只改「标签」一词 |
| 3 | src/renderer/src/SessLogPanel.tsx:92 | 当前标签 #{编号} 未录制 | 术语 | 术语表「页签」（copy-sheet.md:25、:240） | 当前页签 #{编号} 未录制 | 同上 |
| 4 | src/renderer/src/SessLogPanel.tsx:104 | 无录像 — 在终端标签上点「录制」开始 | 术语 / 口语 / 标点空格 | 术语表「页签」（copy-sheet.md:25、:240）；规则 3、5 | 无录像 · 在终端页签上点击「录制」开始 | 「标签」改为「页签」；「点」改为「点击」；破折号改为「·」 |
| 5 | src/renderer/src/SessLogPanel.tsx:167 | 重来 | 口语 | 规则 3 | 重新播放 | 「重来」偏口语；改后仍是 2–4 个字的动作 |

#### 远程被控（RemoteAccessPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/RemoteAccessPanel.tsx:70 | 生成配对链接 | 冗长 | 规则 2 | 生成链接 | 按钮文字 6 个字；小节标题已经是「设备配对」，按钮写 4 个字即可，悬停提示可写「生成配对链接」 |
| 2 | src/renderer/src/RemoteAccessPanel.tsx:88 | · 随时可点「停止」立即断开 | 口语 | 规则 3 | · 随时点击「停止」立即断开 | 「点」改为「点击」 |

#### 密钥管理（KeysPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/KeysPanel.tsx:69 | 无密钥——点上方「生成密钥」创建 Ed25519 | 口语 / 标点空格 | 规则 3、5 | 无密钥 · 点击上方「生成密钥」创建 Ed25519 | 「点」改为「点击」；破折号改为「·」 |
| 2 | src/renderer/src/KeysPanel.tsx:82 | 公钥 | 术语 | 规则 2 | 复制公钥 | 按钮做的是复制公钥，文字却只有名词「公钥」，看不出动作 |

#### VNC 远程桌面（VncView.tsx）

本小节没有需要改写的文字，抽出的 23 条都在第 5 节。

#### RDP 远程桌面（RdpView.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/RdpView.tsx:34 | 端口 {端口} 不可达（RDP 预检拦截，未调用 native） | 口语 | 规则 3 | 端口 {端口} 不可达 · 未发起 RDP 连接 | 「预检拦截」「未调用 native」是开发过程中的说法，用户看不懂；保留「端口不可达」这一原因和「没有发起连接」这一结果 |
| 2 | src/renderer/src/RdpView.tsx:39 | 连接失败（检查端口/凭据） | 标点空格 | 规则 3、5 | 连接失败 · 请检查端口和登录凭据 | 原因和处理办法用「·」分隔；「端口/凭据」的斜杠改成文字；处理办法补「请」 |

#### HUE 容器引擎（HuePanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/HuePanel.tsx:127 | 停止容器环境 {名称}？（进程树将被清理） | 术语 | 规则 4 | 停止运行环境 {名称}？（进程树将被清理） | 面板里这种环境一律叫「运行环境」（页签、空状态、帮助），只有这里叫「容器环境」 |
| 2 | src/renderer/src/HuePanel.tsx:228 | 不通（连接镜像仓库失败时的说明） | 口语 | 规则 3 | 无法访问 | 「不通」偏口语 |
| 3 | src/renderer/src/HuePanel.tsx:302 | 无镜像 — 通过上方拉取或从 tar 导入 | 标点空格 | 规则 5 | 无镜像 · 在上方拉取，或从 tar 导入 | 破折号改为「·」 |
| 4 | src/renderer/src/HuePanel.tsx:332 | 测速并添加 | 冗长 | 规则 2 | 添加 | 按钮文字 5 个字、两个动作；输入框的占位提示已经写明「添加前先测速」，按钮只写结果动作即可 |
| 5 | src/renderer/src/HuePanel.tsx:340 | 无运行环境 — 从「镜像」页启动 | 术语 / 标点空格 | 术语表「页签」（copy-sheet.md:25）；规则 5 | 无运行环境 · 在「镜像」页签中启动 | 「页」指的是页签，按术语表写明；破折号改为「·」 |
| 6 | src/renderer/src/HuePanel.tsx:352 | 进程 | 术语 | 规则 2 | 查看进程 | 按钮做的是查看容器内的进程，文字只有名词，看不出动作 |
| 7 | src/renderer/src/HuePanel.tsx:382 | {j.status}（显示 running、done、failed、killed） | 术语 | 规则 4 | 按状态显示中文：运行中、已完成、失败、已终止 | 中文界面里直接显示英文状态。状态取值见 src/main/hue.ts:50；只改显示的文字，状态值本身不变 |
| 8 | src/renderer/src/HuePanel.tsx:405 | （未添加——「选择文件…」从设备挑选，或「添加文件」手填） | 口语 / 标点空格 | 规则 3、5 | （未添加 · 点击「选择文件…」从设备挑选，或点击「添加文件」手动填写） | 「手填」偏口语；破折号改为「·」；补上「点击」，说明这两个名字是按钮 |
| 9 | src/renderer/src/HuePanel.tsx:411 | 镜像内位置 如 /usr/local/bin/ | 标点空格 | 规则 5 | 镜像内位置，如 /usr/local/bin/ | 说明和示例之间缺一个逗号，读起来连成一句 |
| 10 | src/renderer/src/HuePanel.tsx:427 | 镜像内绝对路径，如 /usr/local/bash/current/bin/bash（空 = /bin/sh，构建时自动安置为 /bin/sh） | 冗长 / 标点空格 | 规则 1、5 | 镜像内的绝对路径，如 /usr/local/bash/current/bin/bash · 留空则构建时自动使用 /bin/sh | 原文用两种说法讲了同一件事（留空就是 /bin/sh）；合并成一句，去掉「空 = …」的写法 |
| 11 | src/renderer/src/HuePanel.tsx:437 | 生成 Huefile 预览 | 冗长 | 规则 1 | Huefile 预览 | 这是小节标题，不是按钮；「生成」两个字容易被当成动作 |
| 12 | src/renderer/src/HuePanel.tsx:445 | 构建 / 导入日志（流式） | 标点空格 | 规则 5 | 构建与导入日志（流式） | 并列的两项用文字连接，不用斜杠 |
| 13 | src/renderer/src/HuePanel.tsx:447 | Step 日志将在此流式显示 | 术语 / 冗长 | 规则 1、4 | 步骤日志将实时显示在此处 | 「Step」改成中文，与上面第 430 行的「RUN 命令」等中文说法一致；去掉「将在此」的松散写法 |
| 14 | src/renderer/src/HuePanel.tsx:479 | HUE 是用户态隔离引擎——在同一台设备上为每个任务创建独立的运行环境，互不干扰。 | 标点空格 / 指代 | 规则 5、6 | HUE 是用户态隔离引擎 · 在此设备上为每个任务或作业创建独立的运行环境，互不干扰 | 破折号改为「·」，去掉句号；「同一台设备」按规则 6 改为「此设备」。「任务」一词见本节待定第 1 项按评审意见第二节（一）第 4 点，「任务」只指控制面来源的工作单元，GitHub 来源的叫「作业」，所以写成「任务或作业」。 |
| 15 | src/renderer/src/HuePanel.tsx:493 | 镜像就绪后点「运行」——每个环境有独立的文件系统、环境变量和进程空间，与宿主机和其他环境完全隔离。环境出现在「运行环境」页签。 | 口语 / 标点空格 | 规则 3、5 | 镜像就绪后点击「运行」· 每个环境有独立的文件系统、环境变量和进程空间，与宿主机和其他环境完全隔离。环境出现在「运行环境」页签。 | 「点」改为「点击」；破折号改为「·」。另外，「完全隔离」这个说法需要确认：Runner 文档把隔离分成级别，只提供环境一致性的方案不改变工位级别（docs/adr/004-isolation-levels.md:37），而容器内的帮助文件写明这里是用户态隔离、没有内核 namespace（src/main/hue.ts:892）。是否改为「用户态隔离」请裁决 |
| 16 | src/renderer/src/HuePanel.tsx:501 | 环境在 PolarisTerm 终端标签页中运行（和 SSH 一样），可在隔离的文件系统里安装依赖、编译代码、运行测试——不影响设备本身的系统文件。 | 术语 / 标点空格 | 术语表「页签」（copy-sheet.md:25、:240）；规则 5 | 环境在 PolarisTerm 终端页签中运行（和 SSH 一样），可在隔离的文件系统里安装依赖、编译代码、运行测试 · 不影响设备本身的系统文件 | 「终端标签页」按术语表改为「终端页签」；破折号改为「·」，去掉句号 |

#### 主进程交给界面显示的文字（src/main/hue.ts）

这些文字出现在三个地方：构建与导入日志区的进度行、镜像操作失败时的出错提示、在电脑浏览器里打开的「HUE 传输」页。

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/main/hue.ts:193 | 把文件拖到下面虚线框（或点击选择），上传后设备端会自动收到。 | 标点空格 | 规则 5 | 把文件拖到下面虚线框（或点击选择）· 上传后设备端会自动收到 | 并列的两点用「·」分隔，去掉句号 |
| 2 | src/main/hue.ts:299 | 镜像使用中，先停止容器 | 术语 / 标点空格 | 规则 3、4 | 镜像正在使用 · 请先停止对应的运行环境 | 原因和处理办法用「·」分隔；「镜像使用中」语序别扭；HUE 面板里把运行中的容器叫「运行环境」，这里却叫「容器」 |
| 3 | src/main/hue.ts:395 | {名称} 不是 image 类型 | 术语 | 规则 4 | {名称} 不是镜像 | 中文提示里夹着英文「image」；同一文件里同类提示都写「镜像」 |
| 4 | src/main/hue.ts:419 | 下载失败: {错误} | 标点空格 | 规则 5 | 下载失败：{错误} | 中文后面的冒号应为全角 |
| 5 | src/main/hue.ts:430 | 导入失败: {错误} | 标点空格 | 规则 5 | 导入失败：{错误} | 同上 |
| 6 | src/main/hue.ts:456 | 下载失败: {错误} | 标点空格 | 规则 5 | 下载失败：{错误} | 同上 |
| 7 | src/main/hue.ts:459 | 导入失败: {错误} | 标点空格 | 规则 5 | 导入失败：{错误} | 同上 |
| 8 | src/main/hue.ts:840 | 镜像 {名称} 内没有 {路径}——容器需要镜像自带默认解释器 | 标点空格 | 规则 5 | 镜像 {名称} 内没有 {路径} · 容器需要镜像自带默认解释器 | 原因和处理办法之间用「·」分隔，不用破折号 |
| 9 | src/main/hue.ts:1159 | 基础镜像不存在: {名称}（先 pull/import） | 口语 / 标点空格 | 规则 3、5 | 基础镜像不存在：{名称} · 请先拉取或导入 | 冒号改为全角；处理办法里的「pull/import」改成中文，与面板按钮「拉取」「导入」一致 |
| 10 | src/main/hue.ts:1173 | RUN 需要基础镜像自带 /bin/sh（FROM scratch 不能 RUN，docker 同语义） | 冗长 | 规则 1 | RUN 需要基础镜像自带 /bin/sh · 以 scratch 为基础镜像时不能使用 RUN | 「docker 同语义」是给开发者看的说明；括号里的内容改成与前半句并列的一条说明 |
| 11 | src/main/hue.ts:1365 | runtime-not-installed（先在 Python 模块安装运行时） | 术语 | 规则 3、4 | 运行时未安装 · 请先在 Python 模块安装运行时 | 出错提示以英文代码开头；仓库里没有代码用这个开头做判断（只在本行出现），可以改成中文 |

#### 原先待定、按评审意见定下以后建议改写的文字

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/SftpPanel.tsx:140 | 已修改 | 术语 | 评审意见（2026-12-22）第 5 点 | 已更改 | 没有保存的内容统一叫「更改」。 |
| 2 | src/renderer/src/SftpPanel.tsx:166 | 保存 (Ctrl+S) | 标点空格 | 评审意见（2026-12-22）第 3 点 | 按钮：保存 · 悬停提示：保存（Ctrl+S） | 按钮上只写动作，不写快捷键；快捷键写在悬停提示里，括号用全角。 |
| 3 | src/renderer/src/SftpPanel.tsx:173 | 放弃未保存的修改？ | 术语 | 评审意见（2026-12-22）第 5 点 | 放弃未保存的更改？ | 没有保存的内容统一叫「更改」。 |
| 4 | src/renderer/src/SftpPanel.tsx:180 | 放弃修改 | 术语 | 评审意见（2026-12-22）第 5 点 | 放弃更改 | 没有保存的内容统一叫「更改」。 |
| 5 | src/renderer/src/SftpPanel.tsx:712 | 暂无任务 | 术语 | 评审意见（2026-12-22，传输队列里的一项叫「传输」） | 暂无传输 | 「任务」只用于控制面来源的工作单元；传输队列里的一项改叫「传输」。 |
| 6 | src/renderer/src/SftpPanel.tsx:712 | 无失败任务 | 术语 | 评审意见（2026-12-22，传输队列里的一项叫「传输」） | 无失败传输 | 「任务」只用于控制面来源的工作单元；传输队列里的一项改叫「传输」。 |
| 1 | src/renderer/src/Panels.tsx:305 | 上下文窗口 | 术语 | 评审意见（2026-12-22，已核实） | 模式 | 标签旁边的下拉框选的是会话模式（default、plan、act，Panels.tsx:306–314），标签写「上下文窗口」对不上。 |
| 1 | src/renderer/src/Panels.tsx:526 | {p.state}（显示插件状态的英文原值） | 术语 | 评审意见（2026-12-22）第 2 点 | 按状态显示中文：已启用、已禁用、加载失败 | 插件状态只有 active、disabled、error 三种（src/main/plugins.ts:101），不把英文原值显示给用户。 |
| 1 | src/renderer/src/RdpView.tsx:90 | BGRA 软件帧 · 键码 US 映射 | 术语 | 评审意见（2026-12-22）第 2 点 | （删去） | 「BGRA 软件帧 · 键码 US 映射」是给开发者看的技术说明，常驻在顶栏上对用户没有帮助。删去它属于界面改动，改界面时一并处理。 |
| 1 | src/renderer/src/HuePanel.tsx:270 | · 任务 {数量} | 术语 | 评审意见（2026-12-22，容器后台运行的每一项叫「后台操作」） | · 后台操作 {数量} | 「任务」只用于控制面来源的工作单元；容器引擎里后台运行的每一项改叫「后台操作」。 |
| 2 | src/renderer/src/HuePanel.tsx:279 | 后台任务 | 术语 | 评审意见（2026-12-22）第 4 点 | 后台操作 | 同本区域原先待定的第 1 项。 |
| 3 | src/renderer/src/HuePanel.tsx:375 | 无后台任务 | 术语 | 评审意见（2026-12-22）第 4 点 | 无后台操作 | 同本区域原先待定的第 1 项。 |
| 4 | src/renderer/src/HuePanel.tsx:460 | 任务日志 · {编号} | 术语 | 评审意见（2026-12-22）第 4 点 | 操作日志 · {编号} | 同本区域原先待定的第 1 项。 |
| 1 | src/main/hue.ts:1389 | BASE harmony-python {版本}（签名运行时打包，系统快照路线已证不可行） | 冗长 | 评审意见（2026-12-22）第 2 点 | BASE harmony-python {版本} | 括号里的「签名运行时打包，系统快照路线已证不可行」是开发过程中的备注，会写进镜像元数据；去掉它。 |
| 补查 | src/renderer/src/Panels.tsx:391 | ▶ 扫描 {网段} 端口 {端口}（含指纹）…（/24 约 30-60s） | 空格 | 评审意见（2026-12-22）第 2 点 | ▶ 扫描 {网段} 端口 {端口}（含指纹）…（/24 约 30-60 s） | 数字与英文单位之间留一个空格，界面代码里用不换行的空格（U+00A0）。 |

### 5.5 第 5 组：开发环境面板与软件中心

#### 软件中心窗口（SoftwareCenter.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/SoftwareCenter.tsx:52 | 安装 · 卸载 · 适配查询 | 术语 | 规则 4 | 安装 · 卸载 · 查询适配 | 同一个动作，窗口副标题写「适配查询」，Python 页的按钮写「查询适配」（DevEnvEco.tsx:262）。按钮必须是动词，保留按钮的写法，副标题跟着改 |
| 2 | src/renderer/src/SoftwareCenter.tsx:54 | 关闭 (Esc) | 标点空格 | 规则 5（与第 2 组对 Settings.tsx:292 的改法一致） | 关闭（Esc） | 用了半角括号，括号前面还多一个空格；应用里的快捷键提示用全角括号（copy-sheet.md:69「查找（Ctrl+F）」） |

#### 软件中心 · Python 页（DevEnvEco.tsx 的 PipEco）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 3 | src/renderer/src/DevEnvEco.tsx:261 | 本地适配清单优先（免联网秒回）；未收录再直连社区源 | 口语 / 标点空格 | 规则 3、5 | 优先查本地适配清单（无需联网）· 未收录时连接社区源查询 | 「免联网秒回」是口头说法；并列的两点用「；」连在一起，改成「·」分隔 |
| 4 | src/renderer/src/DevEnvEco.tsx:274 | 适配进行中（暂不可装，可关注） | 口语 | 规则 3 | 适配进行中 · 暂不可安装 | 「可装」「可关注」是缩略的口头说法。同一行另外三种状态（「全库搜索 · 共 {n} 个结果（鸿蒙适配优先）」「已适配：制品仓有鸿蒙 wheel，直接安装」「纯 Python 库，无需适配直接安装」）和结尾的「· 每日同步」不用改 |
| 5 | src/renderer/src/DevEnvEco.tsx:285 | 可选版本（平台版本清单，共 {n} 个）——默认最新 | 标点空格 | 规则 5（破折号的处理与第 4 组 FtpPanel.tsx:63 一致） | 可选版本（平台版本清单，共 {n} 个）· 默认最新 | 两段说明之间用破折号，改成「·」 |
| 6 | src/renderer/src/DevEnvEco.tsx:308 | 第 {n} 页 · 共 {total} | 冗长 / 术语 | 规则 1、4 | 第 {n} 页 | 「共」后面是库的总数，不是总页数，紧跟在「第 x 页」后面容易被读成总页数；库的总数在同一屏的第 303 行已经显示。Node.js 页的翻页（第 500 行）只写「第 x 页」，改成一样。如果希望翻页处保留总数，可以写成「第 {n} 页 · 共 {total} 个库」 |
| 7 | src/renderer/src/DevEnvEco.tsx:313 | 载入中… | 术语 | 规则 4 | 加载中… | 本组里「载入中…」和「加载中…」混用：DevEnvPanel.tsx:987、1239、1283 写「加载中…」，应用里其他面板也是「加载中…」（第 4 组 SftpPanel.tsx:256）。统一成「加载」，本组共 8 处（第 7、9、11、18、19、23、24、27 条） |
| 8 | src/renderer/src/DevEnvEco.tsx:314 | 没有找到相关库 | 口语 | 规则 3（写法参照 copy-sheet.md:219、220） | 未找到相关库 | 「没有找到」改成「未找到」，与 Runner 文案里「未记录到结束」「无结论」的写法一致 |
| 9 | src/renderer/src/DevEnvEco.tsx:357 | 载入中… | 术语 | 规则 4 | 加载中… | 同第 7 条 |
| 10 | src/renderer/src/DevEnvEco.tsx:358 | 还没有安装库 | 口语 | 规则 3（写法参照 copy-sheet.md:98、146） | 尚未安装库 | 「还没有」改成「尚未」 |
| 11 | src/renderer/src/DevEnvEco.tsx:375 | 载入中… | 术语 | 规则 4 | 加载中… | 同第 7 条 |

#### 软件中心 · Node.js 页（DevEnvEco.tsx 的 NpmEco）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 12 | src/renderer/src/DevEnvEco.tsx:423 | 服务不可用（发现链未取到平台端点） | 术语 / 冗长 | 规则 3 | 无法获取平台服务地址 · 请检查网络后刷新 | 「发现链」「平台端点」是程序内部的说法；只说了原因，没有说该怎么办 |
| 13 | src/renderer/src/DevEnvEco.tsx:427 | 软件列表暂时不可用 | 冗长 | 规则 3 | 软件列表暂时不可用 · 请刷新重试 | 没有处理办法。这一页有「刷新」按钮（第 505 行），补上 |
| 14 | src/renderer/src/DevEnvEco.tsx:432 | 软件列表解析失败 | 术语 / 冗长 | 规则 3 | 软件列表数据异常 · 请刷新重试 | 「解析失败」是程序内部的说法；没有处理办法 |
| 15 | src/renderer/src/DevEnvEco.tsx:433 | 软件列表加载失败 | 冗长 | 规则 3 | 软件列表加载失败 · 请检查网络后刷新 | 没有处理办法。这一条在请求没有完成时出现，多半是网络原因 |
| 16 | src/renderer/src/DevEnvEco.tsx:468 | 还没有安装全局包 | 口语 | 规则 3 | 尚未安装全局包 | 同第 10 条 |
| 17 | src/renderer/src/DevEnvEco.tsx:509 | 含原生代码的包需使用这些鸿蒙适配版 ／ 这些官方包不含原生代码，可直接安装使用 | 冗长 | 规则 1 | 含原生代码的包需使用鸿蒙适配版 ／ 官方包不含原生代码，可直接安装 | 两句里的「这些」指的就是下面列表里的内容，界面上看得到，不必再指一遍 |
| 18 | src/renderer/src/DevEnvEco.tsx:511 | 载入中… | 术语 | 规则 4 | 加载中… | 同第 7 条 |
| 19 | src/renderer/src/DevEnvEco.tsx:537 | 载入中… | 术语 | 规则 4 | 加载中… | 同第 7 条 |

#### 软件中心 · Conan 页（DevEnvEco.tsx 的 ConanRepo）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 20 | src/renderer/src/DevEnvEco.tsx:619 | 未安装 Conan | 术语 | 规则 4 | 尚未安装 Conan | 同一个面板里，Python 和 Node.js 的引导框写「尚未安装 Python」「尚未安装 Node.js」（第 48 行，名称由 DevEnvPanel.tsx:1111、1153 传入），这里写「未安装」，统一成「尚未安装」 |
| 21 | src/renderer/src/DevEnvEco.tsx:621 | 需要先安装 Python，之后即可安装 Conan | 冗长 / 术语 | 规则 1、4 | 需要先安装 Python，再安装 Conan | 「之后即可」多余；同一个提示在开发环境面板的 Conan 页写的是「需要先安装 Python 运行时」（DevEnvPanel.tsx:1219），两处一起改成相同的说法。同一行另一句「Python 已就绪，点击安装 Conan」不用改 |
| 22 | src/renderer/src/DevEnvEco.tsx:628 | 一键安装 | 术语 / 冗长 | 规则 2 | 安装 | 按钮只写动作；「一键」不是动作的一部分 |
| 23 | src/renderer/src/DevEnvEco.tsx:646 | 载入中… | 术语 | 规则 4 | 加载中… | 同第 7 条 |

#### 软件中心 · Harmonybrew 页（DevEnvEco.tsx 的 BrewRepo）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 24 | src/renderer/src/DevEnvEco.tsx:754 | 载入中… | 术语 | 规则 4 | 加载中… | 同第 7 条 |
| 25 | src/renderer/src/DevEnvEco.tsx:769 | 目录来自平台在线索引；安装需先装 Harmonybrew 本体（开发环境 → Harmonybrew） | 口语 / 标点空格 | 规则 3、5 | 目录来自平台在线索引 · 安装前需先安装 Harmonybrew 本体（开发环境 → Harmonybrew） | 「先装」是「先安装」的缩略说法；原因和处理办法用「；」连接，改成「·」。第 799 行是同一句，见第 28 条 |
| 26 | src/renderer/src/DevEnvEco.tsx:781 | 官方全库 · 含原生代码的包在鸿蒙上优先用鸿蒙 Tap 适配版 | 冗长 / 口语 | 规则 1、3 | 官方全库 · 含原生代码的包优先使用鸿蒙 Tap 适配版 | 这个应用只在鸿蒙电脑上运行，「在鸿蒙上」不必说；「优先用」改成「优先使用」 |
| 27 | src/renderer/src/DevEnvEco.tsx:787 | 载入官方全库索引（首次较慢）… | 术语 | 规则 4 | 加载官方全库索引（首次较慢）… | 同第 7 条，「载入」统一成「加载」 |
| 28 | src/renderer/src/DevEnvEco.tsx:799 | 目录来自平台在线索引；安装需先装 Harmonybrew 本体（开发环境 → Harmonybrew） | 口语 / 标点空格 | 规则 3、5 | 目录来自平台在线索引 · 安装前需先安装 Harmonybrew 本体（开发环境 → Harmonybrew） | 同第 25 条 |
| 29 | src/renderer/src/DevEnvEco.tsx:811 | 还没有安装任何软件包 | 口语 | 规则 1、3 | 尚未安装软件包 | 同第 10 条；「任何」可省 |

#### 开发环境面板 · 面板头与导航（DevEnvPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 30 | src/renderer/src/DevEnvPanel.tsx:932 | 留下 | 口语 | 规则 2、3 | 继续编辑 | 「留下」是口头说法。旁边的两个按钮是「保存并离开」「放弃」，这个按钮的作用是不保存也不放弃、留在本页继续改，写成动作 |
| 31 | src/renderer/src/DevEnvPanel.tsx:493 | 启动失败: {err} | 标点空格 | 规则 5 | 启动失败：{err} | 用了半角冒号，同一面板里其余提示都用全角冒号（如「✗ 保存失败：」第 622 行） |

#### 开发环境面板 · 语言环境页（版本管理、pip 源、npm 源、Conan 页）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 32 | src/renderer/src/DevEnvPanel.tsx:1172 | registry URL | 术语 | 规则 4 | 自定义源 URL | 中文界面里只有这一个输入框的占位是英文。同一页的标题是「npm 镜像源」，pip 页的输入框占位是「自定义源 URL（追加）」（第 1128 行） |
| 33 | src/renderer/src/DevEnvPanel.tsx:1218 | 未安装 Conan | 术语 | 规则 4 | 尚未安装 Conan | 同第 20 条。面板里的引导框与软件中心里的引导框应写成一样 |
| 34 | src/renderer/src/DevEnvPanel.tsx:1219 | Python 已就绪，一键安装 Conan ／ 需要先安装 Python 运行时 | 口语 / 术语 | 规则 3、4 | Python 已就绪 · 点击安装 Conan ／ 需要先安装 Python，再安装 Conan | 「一键安装」不是动作本身；软件中心里同一个引导框写的是「点击安装 Conan」（DevEnvEco.tsx:621），统一成这种写法 |
| 35 | src/renderer/src/DevEnvPanel.tsx:1225 | 一键安装 | 术语 / 冗长 | 规则 2 | 安装 | 同第 22 条 |

#### 开发环境面板 · 基础工具页（DevEnvPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 36 | src/renderer/src/DevEnvPanel.tsx:1244 | 刷新软件列表（数据来源：{来源}） | 标点空格 | 规则 5 | 刷新软件列表 · 数据来源：{来源} | 括号里又套括号：来源是「缓存（可能过期）」时，显示成「刷新软件列表（数据来源：缓存（可能过期））」，不容易读。四种来源（在线、缓存（可能过期）、内置快照（可能过期）、离线）本身不用改 |
| 37 | src/renderer/src/DevEnvPanel.tsx:1253 | 搜索工具名 / 描述 / 命令… | 标点空格 | 规则 5 | 搜索工具名 · 描述 · 命令… | 并列的三项用斜线分隔，改成「·」 |
| 38 | src/renderer/src/DevEnvPanel.tsx:1266 | 已选 {n} · 可装 {n} · 可卸 {n} | 口语 / 术语 | 规则 3、4 | 已选 {n} · 可安装 {n} · 可卸载 {n} | 「可装」「可卸」是缩略的口头说法；同一页的分组标题写的是「可安装」（第 1448 行） |
| 39 | src/renderer/src/DevEnvPanel.tsx:1285 | 软件列表加载失败，点右上「刷新」重试 | 口语 / 标点空格 | 规则 3、5 | 软件列表加载失败 · 请点右上角「刷新」重试 | 「点右上」是「点击右上角」的缩略说法；原因和处理办法用逗号连接，改成「·」并补「请」 |
| 40 | src/renderer/src/DevEnvPanel.tsx:1400 | 系统已带 {cmd} | 口语 | 规则 3 | 系统自带 {cmd} | 「已带」是口头说法，改成「自带」。同一行里的「brew 已装」不会显示（见第 1 节的说明） |
| 41 | src/renderer/src/DevEnvPanel.tsx:1439 | 网络不可用——显示已安装的软件，可正常卸载 | 冗长 / 标点空格 | 规则 1、5 | 网络不可用 · 显示已安装的软件，可卸载 | 原因和说明之间用破折号，改成「·」；「正常」可省 |

#### 开发环境面板 · Harmonybrew 页（DevEnvPanel.tsx）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 42 | src/renderer/src/DevEnvPanel.tsx:1481 | git 前置安装 | 术语 | 规则 3、4 | 安装 git | 这是任务名，任务完成后原样显示在提示里（「✓ git 前置安装」）；面板里其他任务名都是「安装 X」的写法 |
| 43 | src/renderer/src/DevEnvPanel.tsx:1491 | 未安装 Harmonybrew | 术语 | 规则 4 | 尚未安装 Harmonybrew | 同第 20 条，引导框的标题统一成「尚未安装」 |
| 44 | src/renderer/src/DevEnvPanel.tsx:1493 | 需先安装 git 前置 ／ 安装脚本地址未就绪（发现服务不可用） | 术语 / 冗长 | 规则 3、5 | 需先安装 git ／ 无法获取安装脚本地址 · 请刷新重试 | 「git 前置」是内部说法；「发现服务」用户不了解，第二条只说了原因、没有说怎么办 |
| 45 | src/renderer/src/DevEnvPanel.tsx:1494 | Harmonybrew 安装 | 术语 | 规则 4 | 安装 Harmonybrew | 任务名的语序与其他任务名（「安装 X」）相反 |
| 46 | src/renderer/src/DevEnvPanel.tsx:1495 | 一键安装（流式） | 术语 / 冗长 | 规则 2、3 | 安装 | 按钮只写动作；「流式」说的是安装时逐行显示输出，任务卡片上本来就能看到，不必写在按钮上 |
| 47 | src/renderer/src/DevEnvPanel.tsx:1505 | 常用精选 + Homebrew 全库搜索 · 已装管理 | 口语 / 标点空格 | 规则 3、5 | 常用精选 · Homebrew 全库搜索 · 管理已安装的软件包 | 并列的三项一半用「+」一半用「·」；「已装管理」是缩略说法。「Homebrew」指上游项目，照实保留 |
| 48 | src/renderer/src/DevEnvPanel.tsx:1523 | 点击「检查更新」查看过时包 | 术语 | 规则 4 | 点击「检查更新」查看可更新的软件包 | 同一页把有新版本的软件标为「可更新」（第 1347 行），这里叫「过时包」，统一成「可更新」 |
| 49 | src/renderer/src/DevEnvPanel.tsx:1555 | 更新索引 ／ 清缓存 | 术语 | 规则 4 | 更新索引 ／ 清理缓存 | 软件中心 Python 页的同类按钮写「清理缓存」（DevEnvEco.tsx:352），这里写「清缓存」。这一行是行内说明，同时用作任务名（第 1561 行） |

#### 开发环境面板 · 环境变量页（DevEnvPanel.tsx，含编辑小窗与迁移对话框）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 50 | src/renderer/src/DevEnvPanel.tsx:109 | {n} 项 · 保存时按 : 拼回 | 口语 | 规则 3 | {n} 项 · 保存时按 : 拼接 | 「拼回」是口头说法。同一位置的另一种情况「单值变量」不用改 |
| 51 | src/renderer/src/DevEnvPanel.tsx:111 | ⓘ 自动管理变量（{name}）：可直接修改，工具装卸时会在此基础上收编维护 | 术语 / 标点空格 | 规则 3、5 | ⓘ 自动管理变量（{name}）· 可直接修改，安装或卸载工具时在此基础上更新 | 「装卸」「收编维护」是内部的说法；说明与后半句用冒号连接，改成「·」 |
| 52 | src/renderer/src/DevEnvPanel.tsx:151 | 添加一项（路径可带 \|标签 注记） | 冗长 | 规则 2 | 按钮：添加；悬停提示：添加一项 · 路径后可加 \|标签 | 按钮上连括号里的说明一共十几个字，解释应放进悬停提示 |
| 53 | src/renderer/src/DevEnvPanel.tsx:1586 | 从其他文件迁移… | 冗长 | 规则 2 | 迁移… | 按钮只写动作；按钮已经有悬停提示「把其他启动文件的变量整体迁移到当前文件」（第 1585 行） |
| 54 | src/renderer/src/DevEnvPanel.tsx:1589 | 无法直读 {home}（沙箱限制） | 口语 | 规则 3 | 无法读取 {home}（沙箱限制） | 「直读」是内部的说法 |
| 55 | src/renderer/src/DevEnvPanel.tsx:1607 | Brew ／ Python ／ Java ／ Node ／ LUA ／ PERL ／ PHP ／ RUST ／ 通用 | 术语 | 规则 4 | Brew ／ Python ／ Java ／ Node ／ Lua ／ Perl ／ PHP ／ Rust ／ 通用 | 环境变量列表里，PATH 这一行右侧的小标签标出每一段属于哪个运行时或工具。其中四个写成全大写（第 1612 行用 toUpperCase() 转过），与同一行里的 Brew、Python、Java、Node 以及面板其他位置的写法（Lua、Perl、Rust，第 247–248、856–858 行）不一致；编辑小窗里的归属提示（第 143 行）用的是小写。改的时候去掉第 1612 行的 toUpperCase() 即可 |

#### 主进程交给界面显示的文字（src/main/devenv.ts）

这些文字是安装、卸载、切换软件时任务卡片里逐行显示的进度和结果（第 982–1170 行）。出错的那一行，界面会自动在行首加上「✗」（DevEnvPanel.tsx:452）。

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 56 | src/main/devenv.ts:982 | native 解压失败，转纯 JS：{msg} | 口语 | 规则 3 | native 解压失败，改用 JS 解压：{msg} | 「转纯 JS」是程序内部的说法 |
| 57 | src/main/devenv.ts:991 | 纯 JS 解压失败，转系统 tar：{msg} | 口语 | 规则 3 | JS 解压失败，改用系统 tar：{msg} | 同第 56 条 |
| 58 | src/main/devenv.ts:998 | tar 退出 {c}: {err} | 标点空格 | 规则 5（写法参照 copy-sheet.md:230「最近退出 · 退出码 0」） | 系统 tar 异常退出（退出码 {c}）· {err} | 用了半角冒号；「退出码」是 Runner 文案里的写法 |
| 59 | src/main/devenv.ts:1020 | ✗ 下载地址域不在白名单：{host} | 术语 / 标点空格 | 规则 3、5 | 下载地址的域名不在白名单内：{host} | 文字里自带一个「✗」，界面显示时又会加一个，用户看到的是「✗ ✗ 下载地址……」；去掉文字里的「✗」。「域」补成「域名」 |
| 60 | src/main/devenv.ts:1024 | ✗ 下载地址非法：{url} | 术语 / 标点空格 | 规则 4、5 | 下载地址无效：{url} | 同第 59 条，去掉重复的「✗」；「非法」改成「无效」，与 Runner 文案一致（如「注册票据无效」copy-sheet.md:54） |
| 61 | src/main/devenv.ts:1069 | 解压完成（{engine}，{t}s） | 术语 | 规则 3 | 解压完成 · 用时 {t}s | {engine} 是程序内部的名称（native、js-tar、system-tar），用户不需要知道用的是哪一种解压方式 |
| 62 | src/main/devenv.ts:1072 | [4/6] 创建 current 版本链接… | 术语 | 规则 4 | [4/6] 设置当前版本… | 界面上其他地方写「当前版本」「设为当前」（DevEnvPanel.tsx:1046、1064），这里写英文 current |
| 63 | src/main/devenv.ts:1134 | [2/3] current → 残留最新 {next}… | 术语 / 口语 | 规则 3、4 | [2/3] 当前版本 → {next}… | 同第 62 条；「残留最新」是内部的说法 |
| 64 | src/main/devenv.ts:1140 | [2/3] 清理 current/命令链接/PATH… | 术语 / 标点空格 | 规则 4、5 | [2/3] 清理当前版本链接、命令链接和 PATH… | 同第 62 条；并列的三项用斜线挤在一起，改用顿号 |

#### 原先待定、按评审意见定下以后建议改写的文字

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/DevEnvEco.tsx:458 | 已安装 {n} ／ 安装包 ／ 热门排行 | 术语 | 评审意见（2026-12-22）第 2 点 | 已安装 {n} ／ 安装 npm 包 ／ 热门排行 | 「安装包」容易读成名词。Python 页的同一位置写「安装库」（第 242 行），这里按动宾结构写成「安装 npm 包」。 |
| 2 | src/renderer/src/DevEnvEco.tsx:486 | 鸿蒙适配 ／ 官方免适配 | 术语 | 评审意见（2026-12-22）第 2 点 | 鸿蒙适配 ／ 无需适配 | npm 包清单把这一类包列为无需适配。Python 页的同类按钮改叫「验证通过」（本组最后一张表第 1 条），两页的名称不再相同。 |
| 3 | src/renderer/src/DevEnvEco.tsx:562 | {数值}w ／ {数值}k | 术语 / 标点空格 | 评审意见（2026-12-22）第 2 点 | 一万及以上写「{数值} 万」；一万以下直接显示数字（如 3400） | 「w」与「k」两种缩写混用，同一面板的另一处又写「4.5 万+」。统一成中文的「万」，一万以下不再缩写。 |
| 4 | src/renderer/src/DevEnvEco.tsx:784 | 第 {n}/{m} 页 | 术语 | 评审意见（2026-12-22）第 2 点 | 第 {n} 页 | 三个页面统一成「第 {n} 页」：Python 页现在的「共 {total}」是库的总数，容易读成总页数（已列在本组的建议改写里）；Node.js 页只写页码。 |
| 5 | src/renderer/src/DevEnvEco.tsx:829 | tap | 术语 / 标点空格 | 评审意见（2026-12-22）第 2 点 | 统一写成小写 tap（第 748、750、760、781、826 行的「Tap」一并改） | 同一个词大小写混用；上游 Homebrew 的写法是小写。 |
| 6 | src/renderer/src/DevEnvPanel.tsx:138 | 路径（可带 \|标签） | 术语 | 评审意见（2026-12-22）第 2 点 | 路径（可带 \|备注）（第 143、151 行同） | 这里的「标签」是给 PATH 的一段起的备注名；Runner 文档里「标签」专指 runner 标签，标签栏里的一项又叫「页签」，同一个词有三种意思。只改显示的文字，不改保存到文件里的内容。 |
| 7 | src/renderer/src/DevEnvPanel.tsx:541 | REPO_NAME[r.id] \|\| r.id | 术语 | 评审意见（2026-12-22，已核实） | 给六个源补上名称：pip-tsinghua 清华镜像、pip-aliyun 阿里镜像、npm-huawei 华为云、npm-tencent 腾讯云、npm-ohpcd OHPCD 社区源、npm-cnb CNB 源 | 这六个源不在名称对照表里，界面上会直接显示英文代码。前四个沿用预设名单里已有的名称（第 51、52、56、57 行）；npm-ohpcd 与 pip-ohpcd 同属 OHPCD 的社区源，名称写成一样。 |
| 8 | src/renderer/src/DevEnvPanel.tsx:1112 | 安装推荐版本 | 冗长 | 评审意见（2026-12-22，按钮只写动作，解释放进悬停提示） | 按钮：安装 · 悬停提示：安装推荐版本（目录里最新的版本） | 按钮上只写动作；说明放进悬停提示。 |
| 9 | src/renderer/src/DevEnvPanel.tsx:1154 | 安装推荐版本 | 冗长 | 评审意见（2026-12-22）第 3 点 | 按钮：安装 · 悬停提示：安装推荐版本（目录里最新的版本） | 同本组原先待定的第 8 条，这是 Node.js 页的同一个按钮。 |
| 10 | src/renderer/src/DevEnvPanel.tsx:1141 | 鸿蒙适配 6.7k · 无需适配 42k · 适配中 243 · 当前 {ver} | 术语 / 冗长 | 评审意见（2026-12-22）第 2 点；评审意见（2026-12-23） | 已适配 · 验证通过 · 适配中 · 当前 {ver} | 这一行里的数字（6.7k、42k、243）写死在代码里，平台数据变了以后不会跟着变，去掉。显示真实数量需要改代码，记到第九节的行为问题里。三个名称按评审意见改成与网站一致（本组最后一张表）。 |
| 11 | src/renderer/src/DevEnvPanel.tsx:1184 | 鸿蒙适配 2900+ · 官方免适配 4.5 万+ · 热门排行 · 当前 {ver} | 术语 / 冗长 | 评审意见（2026-12-22）第 2 点 | 鸿蒙适配 · 无需适配 · 热门排行 · 当前 {ver} | 同本组原先待定的第 10 条；「官方免适配」同时改成「无需适配」。 |
| 12 | src/renderer/src/DevEnvPanel.tsx:1242 | 退出批量 ／ 批量 | 术语 | 评审意见（2026-12-22）第 2 点 | 完成 ／ 批量操作 | 进入时写「批量操作」，说明点了会发生什么；退出时写「完成」。 |
| 13 | src/renderer/src/DevEnvPanel.tsx:929 | 环境变量有 {n} 处未保存修改 | 术语 | 评审意见（2026-12-22）第 5 点 | 环境变量有 {n} 处未保存更改 | 没有保存的内容统一叫「更改」。 |
| 14 | src/renderer/src/DevEnvPanel.tsx:1622 | 已修改 | 术语 | 评审意见（2026-12-22）第 5 点 | 已更改 | 没有保存的内容统一叫「更改」。 |
| 15 | src/renderer/src/DevEnvPanel.tsx:1623 | {name}（自动管理，只读） ／ 点击编辑 | 术语 | 评审意见（2026-12-22，已核实） | {name}（自动管理，可编辑，不可删除） ／ 点击编辑 | 已核实：自动管理的变量点了同样打开编辑小窗（DevEnvPanel.tsx:1621），小窗里写「可直接修改」（第 111 行），列表里只是不显示删除按钮（第 1635 行）。所以写成「可编辑，不可删除」。 |
| 16 | src/renderer/src/DevEnvPanel.tsx:1722 | 保存自动备份 ×3 · 自动管理块只读 · PATH 保存时自动去重 | 术语 | 评审意见（2026-12-22，已核实） | 保存时自动备份 ×3 · 自动管理的变量不可删除 · 保存 PATH 时自动去重 | 「自动管理块」是内部的说法；「只读」与事实不符（见本组原先待定的第 15 条）。 |
| 17 | src/renderer/src/DevEnvPanel.tsx:1208 | 9000+ 配方 · 搜索安装 | 冗长 | 评审意见（2026-12-22）第 2 点 | 搜索并安装软件包 | 「9000+」写死在代码里，平台上的数量变了以后不会跟着变，去掉。 |
| 18 | src/renderer/src/DevEnvEco.tsx:279 | 数据源：平台适配快照（本地清单，51,117 行全量） ／ 数据源：直连社区源（清单未收录，即时查询） | 冗长 | 评审意见（2026-12-22）第 2 点 | 数据源：平台适配快照（本地清单） ／ 数据源：直连社区源（清单未收录，即时查询） | 「51,117 行全量」写死在代码里，清单更新后不会跟着变；「行」是清单文件的行数，用户不需要知道。另一种情况不用改。 |

问题一栏里各类出现的次数：术语 160，口语 62，冗长 50，标点 76，空格 81，指代 7（一条可以属于几类）。

#### 网站 Python 包目录改了判定条件以后跟着改的文字（2026-12-23 已同意）

| # | 位置 | 现在的文字 | 问题 | 依据 | 改写稿 | 理由 |
|---|---|---|---|---|---|---|
| 1 | src/renderer/src/DevEnvEco.tsx:266 | 鸿蒙适配 ／ 无需适配 ／ 适配中（三个筛选按钮，后面各带数量） | 术语 | 评审意见（2026-12-23，网站 Python 包目录的三种状态改名） | 已适配 ／ 验证通过 ／ 适配中 | 与网站包目录的三个状态同名。顺序不变。 |
| 2 | src/renderer/src/DevEnvEco.tsx:274 | 纯 Python 库，无需适配直接安装 | 术语 | 同上 | 验证通过：纯 Python 库，无需适配，直接安装 | 先写状态的名称，再说明是哪一类包；与第一种状态的提示（「已适配：制品仓有鸿蒙 wheel，直接安装」）写法相同。那一句与新条件的含义相同，不用改。 |
| 3 | src/renderer/src/DevEnvEco.tsx:274 | 全库搜索 · 共 {n} 个结果（鸿蒙适配优先） | 术语 | 同上 | 全库搜索 · 共 {n} 个结果（已适配优先） | 跟着筛选按钮改。 |
| 4 | src/renderer/src/DevEnvEco.tsx:280 ／ 327 | 鸿蒙适配 {版本} ／ 鸿蒙适配（查询结果的标签 ／ 列表每行的标签） | 术语 | 同上 | 已适配 {版本} ／ 已适配 | 同上。 |
| 5 | src/renderer/src/DevEnvEco.tsx:280 ／ 328 | 纯 Python {版本} ／ 纯 Python（查询结果的标签 ／ 列表每行的标签） | 术语 | 同上 | 验证通过 {版本} ／ 验证通过 | 同上。只有一处例外：直连社区源查到的结果仍写「纯 Python {版本}」，因为那是直接看到的文件情况，不是平台判定的状态。 |


## 六、与 Runner 文档的叫法逐项对照

凡是文字里带有 Runner 文档也在用的概念的条目都列在这里，一致的也列。

### 6.1 第 1 组：Runner 工作台与 Runner 设置

| 位置 | 现在的文字 | Runner 文档里的叫法 | 是否一致 |
|---|---|---|---|
| src/renderer/src/RunnerWorkspace.tsx:870 | 来源：GitHub / 控制面；仓库 / 控制面 | 控制面（README.zh-CN.md:7） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:930 | 此工位 · GitHub / 控制面 · （未配置控制面地址） | 控制面、控制面地址（docs/cli.zh-CN.md:25） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:967 | 在平台上查看 | 控制面 | 不一致（见 3.1 第 2 条） |
| src/renderer/src/RunnerSettingsPanel.tsx:197 | 领取平台派发的任务 | 控制面；认领任务（docs/cli.zh-CN.md:27） | 不一致（见 3.7 第 18 条） |
| src/renderer/src/runnerJob.ts:131 | 平台上的作业日志 | 控制面或 GitHub 上的作业日志（docs/cli.zh-CN.md:175） | 不一致（见 3.6 第 15 条） |
| src/renderer/src/RunnerSettingsPanel.tsx:44、:198、:202；src/main/runner-policy.ts:52–63；src/renderer/src/RunnerConfirm.tsx:16、:23、:24 | 控制面地址（及各种「控制面地址不能…」的校验说明） | 控制面地址（`--url`，docs/cli.zh-CN.md:25） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:95、:96、:1052；src/renderer/src/RunnerSettingsPanel.tsx:136、:244、:247、:253、:547、:549、:607、:608 | 注册票据 | 注册票据（docs/cli.zh-CN.md:188；docs/deployment.zh-CN.md:24） | 一致（文档少数地方写「登记票据」） |
| src/renderer/src/runnerUi.ts:206、:208 | 明文连接 · 控制面地址、注册票据与工位令牌以明文传输 | 注册票据、工位令牌、明文 | 一致 |
| src/renderer/src/runnerUi.ts:562、:563 | 等待票据 / 票据无效 | 票据（注册票据的简写） | 一致（空间紧处的简写） |
| src/renderer/src/RunnerSettingsPanel.tsx:256、:459；src/main/runner-host.ts:1649、:1952、:1954、:1955、:1979、:1994 | 票据（删除被拒绝的票据文件 / 票据已清除 / 票据内容为空…） | 票据（简写） | 一致 |
| src/main/runner-host.ts:769、:1793、:1794 | …给原来的控制面留着没用的票据… | 注册票据（可简写） | 一致（说法问题见 3.10 第 30、46、47 条） |
| src/main/runner-host.ts:1908 | 入网票据 | 注册票据 | 不一致（见 3.10 第 53 条） |
| src/renderer/src/RunnerWorkspace.tsx:87；src/renderer/src/RunnerSettingsPanel.tsx:529、:570、:571、:583；src/main/runner-github.ts:125–130；src/main/runner-host.ts:1460 | 登记令牌 | 登记令牌（docs/deployment.zh-CN.md:211） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:837；src/renderer/src/RunnerSettingsPanel.tsx:204、:261；src/renderer/src/runnerUi.ts:743 | 工位令牌 / 工位令牌自动续期 / 工位令牌已续期 | 工位令牌；`token_renewed` 工位令牌已续期（docs/cli.zh-CN.md:113） | 一致 |
| src/renderer/src/RunnerConfirm.tsx:19–20 | 工位令牌不会被发往新地址 | 工位令牌 | 一致 |
| src/main/runner-host.ts:1818、:1819 | 原登记的令牌 / 它的令牌 | 工位令牌 | 不一致（见 3.10 第 48、49 条） |
| src/renderer/src/RunnerWorkspace.tsx:837 | 系统关键资产存储 | 系统密钥库（docs/security.zh-CN.md:10） | 待定（3.11 第 T2 条） |
| src/renderer/src/runnerUi.ts:564、:748；src/renderer/src/RunnerSettingsPanel.tsx:172、:177、:180、:185、:188、:260、:267、:436、:451、:525、:585、:587；src/main/runner-host.ts:1408、:1421 | 正在登记 / 已登记 / 登记 / 移除登记 / 登记中… 等 | 登记（docs/cli.zh-CN.md:27–30；文档少数地方写「注册」） | 一致 |
| src/renderer/src/runnerUi.ts:578、:748；src/renderer/src/RunnerSettingsPanel.tsx:137 | 登记失效 | `auth_lost`：工位令牌被控制面拒绝（docs/cli.zh-CN.md:113–128） | 一致（界面用「登记失效」概括同一件事） |
| src/renderer/src/RunnerWorkspace.tsx:825 | （GitHub 上的标签在重新登记后更新） | 重新登记 | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:78、:102、:873、:959；src/renderer/src/runnerUi.ts:631、:742 | 任务（控制面来源）/ 作业（GitHub 来源） | 任务 / 作业（README.zh-CN.md:17） | 一致 |
| src/renderer/src/RunnerSettingsPanel.tsx:154 | 此工位作为该仓库的自托管 Runner 领取作业 | 自托管 runner；直接领取这个仓库的作业（README.zh-CN.md:17） | 一致（只有「Runner」的大小写不同） |
| src/renderer/src/runnerUi.ts:294 | 暂停领取作业，作业结果暂无法上报 | 领取作业；结果没能上报（docs/cli.zh-CN.md:186） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:844、:1032；src/renderer/src/runnerUi.ts:260、:269、:484、:742、:749；src/renderer/src/RunnerSettingsPanel.tsx:197、:278、:473 | 领取任务 / 领取并执行任务 | 认领（README.zh-CN.md:7；docs/cli.zh-CN.md:27） | 不一致（见 3.3 第 7 条、3.4 第 9 条、3.5 第 10–14 条、3.7 第 18、20、22 条） |
| src/renderer/src/RunnerWorkspace.tsx:721、:866、:963、:1083 | 等待作业输出 / 当前作业 / 回到当前作业 / 作业详情 | 任务（控制面来源，README.zh-CN.md:17） | 待定（3.11 第 T1、T3、T4 条） |
| src/renderer/src/RunnerLocations.tsx:59 | 作业工作目录 | 任务目录（docs/cli.zh-CN.md:50） | 待定（3.11 第 T7 条） |
| src/renderer/src/RunnerWorkspace.tsx:1038；src/renderer/src/RunnerSettingsPanel.tsx:173 | 遗留的作业进程与目录 / 正在执行的作业 | 作业进程（docs/architecture.zh-CN.md:15–17）；上一次留下的任务目录与作业进程（docs/known-limitations.zh-CN.md:35–36） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:853、:855；src/renderer/src/runnerUi.ts:483、:485、:503、:750 | 目录删除失败，已移至别处，可手动删除 / 重试 3 次仍未删除… | 任务目录删不掉时挪到一边、等人工删除（docs/cli.zh-CN.md:149） | 一致（界面不用「挪到一边」） |
| src/renderer/src/RunnerWorkspace.tsx:833、:1108；src/main/runner-host.ts:862 | （自检后显示）/ 自检 / 自检未通过 | 自评（docs/cli.zh-CN.md:24；docs/deployment.zh-CN.md:107） | 不一致（见 3.3 第 6、8 条，3.10 第 31 条） |
| src/renderer/src/runnerUi.ts:188–190 | 基础隔离（degraded）/ 基础隔离（workspace）/ 内核级隔离（strong） | 隔离级别 `strong`、`workspace`、`degraded`（docs/cli.zh-CN.md:52；docs/adr/004-isolation-levels.md:21–23） | 一致（括号里是文档的级别名；「基础隔离」「内核级隔离」是界面自己的叫法） |
| src/renderer/src/RunnerSettingsPanel.tsx:532 | 工作目录隔离级别 | 工作目录后端（docs/deployment.zh-CN.md:244） | 不一致（见 3.7 第 24 条） |
| src/renderer/src/RunnerWorkspace.tsx:828；src/renderer/src/RunnerSettingsPanel.tsx:45、:207；src/main/runner-host.ts:1845 | 工位名 | 登记用主机名（docs/cli.zh-CN.md:51；docs/deployment.zh-CN.md:57） | 不一致（见 3.3 第 5 条，3.7 第 16、19 条，3.10 第 50 条） |
| src/renderer/src/RunnerSettingsPanel.tsx:208 | 用于登记的主机名，如 polaris-1897 | 登记用主机名（docs/cli.zh-CN.md:51） | 一致 |
| src/renderer/src/RunnerSettings.tsx:32 | 工位编号 | 工位 id（docs/cli.zh-CN.md:25；docs/deployment.zh-CN.md:106） | 不一致（见 3.8 第 25 条） |
| src/renderer/src/RunnerWorkspace.tsx:905、:930；src/renderer/src/RunnerSettings.tsx:49 | 工位 / 此工位 / 版本与工位 | 工位（README.zh-CN.md:7） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:829；src/renderer/src/RunnerSettingsPanel.tsx:213、:226、:230、:340、:341 | 能力 / 工位能力 / 自定义能力 | 能力、能力标签（docs/cli.zh-CN.md:70；docs/configuration.zh-CN.md:34） | 一致（界面简写「能力」） |
| src/renderer/src/RunnerWorkspace.tsx:825、:829、:830；src/renderer/src/RunnerSettingsPanel.tsx:156、:166、:167 | 标签 / 自定义标签 / 系统标签与架构标签 | 自定义标签、系统标签、架构标签（docs/deployment.zh-CN.md:229） | 一致 |
| src/renderer/src/RunnerSettingsPanel.tsx:234 | 任务类型 | 任务类型（docs/configuration.zh-CN.md:35） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:834；src/renderer/src/RunnerSettingsPanel.tsx:239、:240；src/main/runner-host.ts:1860 | 并发 / 并发数 | 并发槽位（docs/cli.zh-CN.md:71） | 一致（界面简写「并发」；上限 16 是应用自己定的，文档是 64） |
| src/renderer/src/RunnerWorkspace.tsx:85；src/renderer/src/runnerUi.ts:572；src/main/runner-host.ts:1260、:1401 | 配置错误：… / 配置错误 / Runner 以配置错误退出（退出码 4） | 「配置错误：」开头；退出码 4 配置错误（docs/configuration.zh-CN.md:13；docs/cli.zh-CN.md:189） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:102；src/renderer/src/runnerUi.ts:747 | 步骤「…」未在系统调用过滤下运行 | 系统调用过滤；`seal_unavailable`（docs/security.zh-CN.md:90；docs/cli.zh-CN.md:113–128） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:99；src/renderer/src/runnerUi.ts:748 | 身份通道已断开，正在重启 Runner / 身份通道断开 | 身份通道断开（docs/cli.zh-CN.md:128、:189） | 一致 |
| src/renderer/src/runnerUi.ts:450 | 作业未正常结束，结果可能未上报 | 排空超时（docs/cli.zh-CN.md:123） | 一致（界面把「排空超时」写成用户能懂的说明） |
| src/renderer/src/runnerUi.ts:294、:450、:491、:594、:613；src/renderer/src/runnerJob.ts:227 | 结果未上报 / 未记录到结束 | 结果没能上报（docs/cli.zh-CN.md:186） | 一致 |
| src/renderer/src/runnerUi.ts:594 | 任务租约失效，已停止执行 | 租约丢失（docs/troubleshooting.zh-CN.md:72） | 待定（3.11 第 T5 条） |
| src/renderer/src/runnerJob.ts:225 | （运行环境问题） | 基础设施错误（docs/cli.zh-CN.md:186） | 待定（3.11 第 T6 条） |
| src/renderer/src/runnerUi.ts:594 | 任务交还控制面 / 任务未完成 | `handed_back`、`failed`（docs/cli.zh-CN.md:130） | 一致 |
| src/renderer/src/runnerUi.ts:260、:294、:481、:487、:573、:575、:744、:745 | 无法连接控制面 / 无法连接 GitHub | 连不上控制面（docs/troubleshooting.zh-CN.md:59）；控制面不可达（:63） | 一致（按术语表用「无法连接」；文档的标题是口语的「连不上」） |
| src/renderer/src/runnerUi.ts:300、:301、:319、:478、:751；src/renderer/src/RunnerWorkspace.tsx:1036 | Runner 已 n 秒无响应… / 多次无响应 | 心跳；按卡死处理（docs/cli.zh-CN.md:143） | 一致（界面不露出「心跳」，写「无响应」） |
| src/renderer/src/runnerUi.ts:741 | 启动 / 登记成功 / Runner 就绪 | `registered` 工位已登记；`ready` 可以认领任务（docs/cli.zh-CN.md:113–114） | 一致（事件名是界面起的） |
| src/renderer/src/runnerUi.ts:746、:486 | 控制面重复下发任务 / 已忽略 | `duplicate_task`：不重复执行（docs/cli.zh-CN.md:147） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:1049 | 当前 Runner 版本 x 不提供实时输出 | 实时记录（docs/cli.zh-CN.md:162–175） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:723 | 该运行的输出未被记录（仅保留最近 20 个任务、7 天内的记录） | 记录只留最近 20 个任务、至多 7 天（docs/cli.zh-CN.md:175） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:152、:155、:945 | 最近运行 / 在 GitHub 查看运行记录 | 运行记录（docs/deployment.zh-CN.md:243） | 一致 |
| src/renderer/src/RunnerWorkspace.tsx:170；src/renderer/src/runnerUi.ts:332、:592 | 结论 / 成功 / 失败 / 超时 / 已取消 / 已跳过 | conclusions（docs/cli.zh-CN.md:158） | 一致 |
| src/renderer/src/RunnerSettingsPanel.tsx:173、:451 | 移除后，还需在 GitHub 仓库的 Settings → Actions → Runners 中删除该 Runner | 先在仓库的 Runners 页面删除这个 runner，再执行 `github forget`（docs/deployment.zh-CN.md:246） | 一致 |
| src/main/runner-github.ts:60–76；src/renderer/src/RunnerSettingsPanel.tsx:43、:155、:159 | 仓库地址… | 仓库地址要以 https:// 开头；仓库地址要指到某个仓库；暂只支持 github.com 上的仓库（docs/troubleshooting.zh-CN.md:125） | 一致 |
| src/renderer/src/RunnerSettingsPanel.tsx:204、:205；src/renderer/src/runnerUi.ts:206、:209；src/main/runner-host.ts:1908、:1909 | 明文连接 / 允许明文连接 / 控制面地址为 http 且不在本机… | `--allow-insecure-http`；控制面地址不在本机时必须用 https（docs/configuration.zh-CN.md:26；docs/troubleshooting.zh-CN.md:26） | 一致（用词问题见 3.10 第 53、54 条） |
| src/renderer/src/RunnerWorkspace.tsx:821 | （0.0.3 起为 HarmonyOS） | HarmonyOS（docs/deployment.zh-CN.md:229） | 一致 |
| src/main/runner-host.ts:1034、:1655 | 仅鸿蒙支持 | 鸿蒙 / HarmonyOS（文档两种写法都有） | 待定（3.11 第 T8 条） |

凡是文字里带着 Runner 文档也在用的概念的条目都列在这里；同一写法在几处重复出现的合并成一行。

### 6.2 第 2 组：设置窗口、新建连接、对话框与命令面板

| 位置 | 现在的文字 | Runner 文档里的叫法 | 是否一致 |
|---|---|---|---|
| src/renderer/src/Settings.tsx:75 | OHPCD Runner | OHPCD Runner（docs/architecture.zh-CN.md:1） | 一致 |
| src/renderer/src/Settings.tsx:76 | 凭证与密钥 | 凭据（README.zh-CN.md:16、README.zh-CN.md:93） | 不一致，见第 3.1 节第 1 条 |
| src/renderer/src/Settings.tsx:395 | 凭证保管库加密存储 SSH 密码 / 私钥 / Token。… | 凭据（README.zh-CN.md:16）；令牌（登记令牌、工位令牌，docs/cli.zh-CN.md:15、docs/configuration.zh-CN.md:89） | 不一致，见第 3.1 节第 11 条。这里的 Token 指保管库里存的各类令牌，不是单指 Runner 的工位令牌 |
| src/renderer/src/SessionManager.tsx:194 | 密码存入凭证保管库 | 凭据（README.zh-CN.md:16） | 不一致，见第 3.2 节第 14 条 |
| src/renderer/src/Settings.tsx:114 | 新建终端标签 | 「标签」只指 runner label（README.zh-CN.md:69）；标签栏里的一项叫「页签」（须知 3.1 术语表，出自 copy-sheet.md:25、copy-sheet.md:240） | 不一致，见第 3.1 节第 2 条 |
| src/renderer/src/Settings.tsx:298 | 关闭标签前确认 | 同上 | 不一致，见第 3.1 节第 5 条 |
| src/renderer/src/Settings.tsx:347 | 新终端标签使用的解释器，随时可切换 | 同上 | 不一致，见第 3.1 节第 6 条 |
| src/renderer/src/Settings.tsx:116 | 关闭当前页签 | 页签（须知 3.1 术语表） | 一致 |
| src/renderer/src/connectError.ts:11 | 找不到这台主机，请检查地址 | 文档的行文里写「这台机器」（README.zh-CN.md:69）；术语表与规则 6 要求界面写「此设备」，不用「这台」 | 不一致，见第 3.6 节第 24 条 |
| src/renderer/src/connectError.ts:13 | 网络不通，请检查这台电脑的网络 | 同上 | 不一致，见第 3.6 节第 25 条 |
| src/renderer/src/AcpPermissionDialog.tsx:35 | Agent 请求在你的电脑上执行： | 同上 | 不一致，见第 3.4 节第 21 条 |
| src/renderer/src/connectError.ts:15 | 连接失败 | 文档说的是 Runner「连不上控制面」（docs/troubleshooting.zh-CN.md:59），术语表里是「无法连接」；指的是 Runner 到控制面的连接 | 不涉及：这里说的是 SSH 连接的结果，与 Runner 到控制面的连接不是一回事 |
| src/main/ssh.ts:710 | 关闭标签断开连接 | 「标签」只指 runner label（README.zh-CN.md:69）；标签栏里的一项叫「页签」 | 不一致；这句话显示在终端画面里，见第 3.8 节第 1 条 |

「任务」「作业」「登记」「控制面」「票据」「注册票据」「工位令牌」「登记令牌」这些概念，本组的界面文字里没有出现；设置窗口里没有打开 Runner 分区的文字（Runner 分区的内容在 RunnerSettings.tsx，属于别的组）。

### 6.3 第 3 组：主窗口、菜单栏与会话侧栏

| 位置 | 现在的文字 | Runner 文档里的叫法 | 是否一致 |
|---|---|---|---|
| src/renderer/src/App.tsx:52 | Runner | Runner（README.zh-CN.md:7）；标题里写「OHPCD Runner」（docs/architecture.zh-CN.md:1） | 一致 |
| src/renderer/src/App.tsx:62 | 新建终端标签 | 「标签」只指 runner label（README.zh-CN.md:65、README.zh-CN.md:69）；标签栏里的一项叫「页签」（须知 3.1 术语表，copy-sheet.md:25、copy-sheet.md:240） | 不一致，见 3.1 节第 1 条 |
| src/renderer/src/App.tsx:63 | 关闭当前页签 | 页签（同上） | 一致 |
| src/renderer/src/App.tsx:93 | 凭证保管库 | 凭据（README.zh-CN.md:16、README.zh-CN.md:93） | 不一致，见 3.1 节第 2 条 |
| src/renderer/src/App.tsx:110 | OHPCD Runner | OHPCD Runner（docs/architecture.zh-CN.md:1） | 一致 |
| src/renderer/src/App.tsx:111 | 开发环境 | 开发环境（docs/known-limitations.zh-CN.md:55） | 一致 |
| src/renderer/src/App.tsx:244 | 新建标签 (Ctrl+Shift+T) | 同上（src/renderer/src/App.tsx:62） | 不一致，见 3.2 节第 4 条 |
| src/renderer/src/App.tsx:267 | 上一次运行没有通过：打开 Runner 页签查看 | 「上一次运行」（docs/troubleshooting.zh-CN.md:143）；`failed` 写作「失败」（docs/architecture.zh-CN.md:15） | 「上一次运行」「页签」一致；「没有通过」不一致，见 3.2 节第 5 条 |
| src/renderer/src/App.tsx:309 | OHPCD Runner | OHPCD Runner（docs/architecture.zh-CN.md:1） | 一致 |
| src/renderer/src/App.tsx:311 | 开发环境 | 开发环境（docs/known-limitations.zh-CN.md:55） | 一致 |
| src/renderer/src/App.tsx:363 | · {n} 标签 | 同上（src/renderer/src/App.tsx:62） | 不一致，见 3.3 节第 6 条 |
| src/renderer/src/App.tsx:368 | OHPCD Runner：点击打开 Runner 页签 | OHPCD Runner（docs/architecture.zh-CN.md:1）；页签（须知 3.1 术语表） | 一致 |
| src/renderer/src/App.tsx:371 | Runner {label} | Runner（README.zh-CN.md:7） | 一致。徽标后面的状态文字出自 src/renderer/src/RunnerWorkspace.tsx，不在本组 |
| src/renderer/src/App.tsx:564 | 关闭 Runner 页签？／设置里有未保存的更改，关闭后会丢掉。／关闭页签 | Runner；页签；没有保存的内容叫「更改」（须知 3.1 术语表，copy-sheet.md:27） | 术语一致；「丢掉」是口语问题，见 3.6 节第 17 条 |
| src/renderer/src/App.tsx:805 | 当前标签页不是已连接的 SSH 会话。请切换到 SSH 标签页后再保存。 | 同上（src/renderer/src/App.tsx:62） | 不一致，见 3.6 节第 21 条 |
| src/renderer/src/App.tsx:1131 | 关闭标签 | 同上（src/renderer/src/App.tsx:62） | 不一致，见 3.7 节第 26 条 |
| src/renderer/src/App.tsx:1139 | OHPCD Runner | OHPCD Runner（docs/architecture.zh-CN.md:1） | 一致 |
| src/renderer/src/App.tsx:88、src/renderer/src/App.tsx:285、src/renderer/src/SessionSidebar.tsx:148 | 会话 | Runner 文档里的「会话」指 GitHub 取消息服务上的会话（docs/architecture.zh-CN.md:255），不是终端会话；文档对终端会话只在 docs/security.zh-CN.md:116 写过「终端会话」 | 不冲突 |

其余文字（SSH、串口、Telnet、VNC、SFTP、FTP、分屏、多路输入、ZMODEM 等）与 Runner 文档没有共用的概念。

### 6.4 第 4 组：文件传输、网络工具、容器与远程桌面

| 位置 | 现在的文字 | Runner 文档里的叫法 | 是否一致 |
|---|---|---|---|
| src/renderer/src/SftpPanel.tsx:140 | 已修改 | 没有保存的内容，术语表用「更改」（copy-sheet.md:26） | 待定：这里用「修改」 |
| src/renderer/src/SftpPanel.tsx:173 | 放弃未保存的修改？ | 同上 | 待定：这里用「修改」 |
| src/renderer/src/SftpPanel.tsx:176 | {文件名} 里的修改还没有保存，关闭后将丢掉。 | 同上 | 待定：这里用「修改」 |
| src/renderer/src/SftpPanel.tsx:180 | 放弃修改 | 同上 | 待定：这里用「修改」 |
| src/renderer/src/SftpPanel.tsx:625 | 跟随 SSH 标签 · {主机} | 「标签」在 Runner 文档里指 runner label、git 标签、凭证标签；标签栏里的一项叫「页签」（copy-sheet.md:25、:240） | 不一致 |
| src/renderer/src/SftpPanel.tsx:712 | 暂无任务 | 「任务」是控制面来源的工作单元（README.zh-CN.md:7） | 待定：词相同，所指不同（这里指传输队列里的一项） |
| src/renderer/src/SftpPanel.tsx:712 | 无失败任务 | 同上 | 待定：词相同，所指不同 |
| src/renderer/src/FtpPanel.tsx:63 | 无法连接服务器（网络不可达） | 连接不上用「无法连接」（copy-sheet.md:27） | 一致 |
| src/renderer/src/SessLogPanel.tsx:39 | 需要活动的终端标签 | 标签栏里的一项叫「页签」（copy-sheet.md:25、:240） | 不一致 |
| src/renderer/src/SessLogPanel.tsx:89 | REC 标签 #{编号} | 同上 | 不一致 |
| src/renderer/src/SessLogPanel.tsx:92 | 当前标签 #{编号} 未录制 | 同上 | 不一致 |
| src/renderer/src/SessLogPanel.tsx:104 | 无录像 — 在终端标签上点「录制」开始 | 同上 | 不一致 |
| src/renderer/src/HuePanel.tsx:270 | · 任务 {数量} | 「任务」是控制面来源的工作单元（README.zh-CN.md:7） | 待定：词相同，所指不同（这里指容器引擎里后台运行的一项） |
| src/renderer/src/HuePanel.tsx:279 | 后台任务 | 同上 | 待定：词相同，所指不同 |
| src/renderer/src/HuePanel.tsx:375 | 无后台任务 | 同上 | 待定：词相同，所指不同 |
| src/renderer/src/HuePanel.tsx:460 | 任务日志 · {编号} | 同上 | 待定：词相同，所指不同 |
| src/renderer/src/HuePanel.tsx:479 | HUE 是用户态隔离引擎——在同一台设备上为每个任务创建独立的运行环境，互不干扰。 | 同上 | 待定：词相同，所指不同 |
| src/renderer/src/HuePanel.tsx:428 | 工作目录 | 作业在工位上得到的东西之一（docs/job-runtime.zh-CN.md:5） | 一致（都指进程所在的目录） |
| src/renderer/src/HuePanel.tsx:434 | 镜像标签 | 「标签」在 Runner 文档里也用于 git 标签、凭证标签（docs/known-limitations.zh-CN.md:8；docs/troubleshooting.zh-CN.md:105） | 不涉及页签：这里指镜像的 tag，与标签栏无关 |
| src/renderer/src/HuePanel.tsx:485 | 镜像是隔离环境的文件系统模板（OCI 格式，含鸿蒙适配的二进制和库）。 | Runner 文档里的「镜像」只指仓库镜像（README.zh-CN.md:115） | 不冲突：Runner 文档没有容器镜像这个概念 |
| src/renderer/src/HuePanel.tsx:494 | 与宿主机和其他环境完全隔离 | 隔离分级别；只提供环境一致性、不提供遏制的容器方案不改变工位级别（docs/adr/004-isolation-levels.md:37） | 待定：「完全隔离」的说法偏强，见 3.12 第 15 行的理由 |

### 6.5 第 5 组：开发环境面板与软件中心

| 位置 | 现在的文字 | Runner 文档里的叫法 | 是否一致 |
|---|---|---|---|
| src/renderer/src/DevEnvPanel.tsx:1159 | npm 镜像源（~/.npmrc） | 镜像（README.zh-CN.md:115，指代码仓库的镜像） | 一致。两边都指上游的同步副本；本组没有「系统镜像」的意思 |
| src/renderer/src/DevEnvPanel.tsx:1589 | 无法直读 {home}（沙箱限制） | 沙箱（docs/architecture.zh-CN.md:146、docs/job-runtime.zh-CN.md:11） | 用词一致。「直读」的说法见 3.10 第 54 条 |
| src/renderer/src/DevEnvPanel.tsx:258 | Go 编译器 + go 工具链 | 工具链（docs/known-limitations.zh-CN.md:15、docs/roadmap.zh-CN.md:25） | 一致。这一行属于 Go 页，Go 页目前被功能开关关闭（第 36 行），不显示 |
| src/renderer/src/DevEnvPanel.tsx:138 | 路径（可带 \|标签） | 标签：Runner 文档里只指 GitHub 的 runner label（docs/cli.zh-CN.md:90、README.zh-CN.md:69）；术语表把标签栏里的一项定为「页签」（copy-sheet.md:25） | 不冲突，但容易混淆：这里的「标签」是用户给 PATH 的一段起的备注名，与 runner label、页签都无关，见 3.12 第 6 条 |

其余文字里没有 Runner 文档也在用的概念。Runner 文档里的「任务」指控制面来源的工作单元，「作业」指 GitHub 来源的工作单元；本组把安装、卸载这类操作叫「任务」只出现在代码注释里，界面上显示的是「执行中」「安装中」「已加入队列」等说法，没有用「任务」「作业」这两个词，不存在混用。

## 七、五块设计稿里的文字

按评审意见，五块设计稿（`design/`）里与改写稿有关的文字已经改好，设计稿与改写稿一致。只改文字：网页的标签顺序没有变，脚本仍然能解析；样式表只改了显示出来的文字。截图（png）里的文字没有改，重新出截图时按新的文字。

### 7.1 设计页与配套的脚本、样式里改过的文字

共 68 项、76 处，涉及 10 个文件。改以前，这些设计页里有 62 处与第五节的「现在的文字」相同（整句相同才算，不把两个字的重名算作确定的影响）；除了同名的巧合以外都已改掉。除了与建议改写条目直接对应的地方，同一个说法在设计页里别处的用法也一并改了（例如「已修改」「未保存的修改」「读取中」「后台任务」），并在设计稿里把两句与事实不符的说明改成与事实相符（自动管理的变量可以修改、不能删除）。

| 设计稿文件:行 | 原来的文字 | 改成 | 对应的条目或规则 |
|---|---|---|---|
| dialogs/dialog.html:103 | >使用密钥认证</button> | >使用密钥</button> | 第 2 组 SshConnect.tsx:85 |
| dialogs/dialog.html:111 | 密码还没有提交，对话框保持打开。要放弃请点「取消」。 | 密码尚未提交，要放弃请点「取消」 | 第 2 组 SshConnect.tsx:65、:132 |
| dialogs/dialog.html:248 | 名称还没有保存，对话框保持打开。要放弃修改请点「取消」。 | 名称尚未保存，要放弃请点「取消」 | 第 2 组 Ask.tsx:74 |
| dialogs/dialog.html:282 | Agent 请求在你的电脑上执行： | Agent 请求在此设备上执行： | 第 2 组 AcpPermissionDialog.tsx:35 |
| panels/devenv.html:78 | data-state="dirty">有未保存的修改</button><span>已修改； | data-state="dirty">有未保存的更改</button><span>已更改； | 评审意见（2026-12-22） |
| panels/devenv.html:93 | >有未保存的修改</button> | >有未保存的更改</button> | 评审意见（2026-12-22） |
| panels/devenv.html:226 | data-keep="有未保存的修改。点「保存」保留修改，或点「取消」不保存并关闭。" | data-keep="有未保存的更改。点「保存」保留更改，或点「取消」不保存并关闭。" | 评审意见（2026-12-22） |
| panels/devenv.html:83 | data-state="tasks">后台任务</button> | data-state="tasks">后台操作</button> | 第 4 组 HuePanel.tsx:279 |
| panels/devenv.html:83 | 引擎不可用：后台任务</button> | 引擎不可用：后台操作</button> | 第 4 组 HuePanel.tsx:279 |
| panels/devenv.html:182 | data-goto="tasks" data-state="tasks off-tasks">后台任务</button> | data-goto="tasks" data-state="tasks off-tasks">后台操作</button> | 第 4 组 HuePanel.tsx:279 |
| panels/devenv.html:183 | >任务（3）</h4> | >后台操作（3）</h4> | 第 4 组 HuePanel.tsx:270 |
| panels/devenv.html:147 | 有任务没有结束，结束后才能卸载别的版本。 | 有后台操作没有结束，结束后才能卸载别的版本。 | 评审意见（2026-12-22） |
| panels/devenv.html:134 | 一键安装</button> | 安装</button> | 第 5 组 DevEnvPanel.tsx:1495、:1225；DevEnvEco.tsx:628 |
| panels/devenv.html:161 | >从其他文件迁移…</button> | >迁移…</button> | 第 5 组 DevEnvPanel.tsx:1586 |
| panels/devenv.html:250 | >从其他文件迁移 · 第 1 步（共 2 步）</h2> | >迁移 · 第 1 步（共 2 步）</h2> | 第 5 组 DevEnvPanel.tsx:1586 |
| panels/devenv.html:259 | >从其他文件迁移 · 第 2 步（共 2 步）</h2> | >迁移 · 第 2 步（共 2 步）</h2> | 第 5 组 DevEnvPanel.tsx:1586 |
| panels/devenv.html:182 | 连不上仓库 example.com。 | 无法连接仓库 example.com。 | 第 4 组 HuePanel.tsx:228；术语表「无法连接」 |
| panels/devenv.html:160 | 带锁形图标的是自动管理的变量，不能在这里修改。 | 带锁形图标的是自动管理的变量：可以修改，不能删除。 | 第 5 组 DevEnvPanel.tsx:1623（已核实） |
| panels/devenv.html:161 | >撤销修改</button> | >撤销更改</button> | 评审意见（2026-12-22） |
| panels/devenv.html:200 | data-name="保存修改" | data-name="保存更改" | 评审意见（2026-12-22） |
| panels/devenv.html:202 | 保存对「.zshrc」的修改？ | 保存对「.zshrc」的更改？ | 评审意见（2026-12-22） |
| panels/devenv.html:203 | 不保存会丢失 1 处修改。 | 不保存会丢失 1 处更改。 | 评审意见（2026-12-22） |
| panels/panels.css:525 | content: ' · 已修改' | content: ' · 已更改' | 第 4 组 SftpPanel.tsx:140 |
| panels/panels.html:86 | 任务列表：已完成</button><span>任务列表</span> | 传输列表：已完成</button><span>传输列表</span> | 评审意见（2026-12-22） |
| panels/panels.html:87 | 任务列表：失败</button><span>任务列表</span> | 传输列表：失败</button><span>传输列表</span> | 评审意见（2026-12-22） |
| panels/panels.html:273 | role="tablist" aria-label="任务"> | role="tablist" aria-label="传输"> | 评审意见（2026-12-22） |
| panels/panels.html:279 | 清空已结束的任务</button> | 清空已结束的传输</button> | 评审意见（2026-12-22） |
| panels/panels.html:140 | >连接断开</button> | >连接已断开</button> | 第 4 组 FtpPanel.tsx:238 |
| panels/panels.html:569 | >DNS</button> | >DNS 解析</button> | 第 4 组 Panels.tsx:427 |
| panels/panels.html:828 | 重来</button> | 重新播放</button> | 第 4 组 SessLogPanel.tsx:167 |
| panels/panels.html:521 | 127.0.0.1:80 连不上。 | 127.0.0.1:80 无法连接。 | 术语表「无法连接」 |
| panels/panels.html:524 | 自检没有通过：目标地址连不上 | 自检没有通过：目标地址无法连接 | 术语表「无法连接」 |
| panels/panels.html:782 | 修改还没有保存，对话框保持打开。要放弃请点「取消」。 | 更改尚未保存，要放弃请点「取消」 | 第 4 组 SftpPanel.tsx:176；评审意见（2026-12-22） |
| runner/runner.html:253 | 隔离后端：系统调用过滤的自检有 2 项没有通过，作业仍可在工作目录隔离级别下运行 | 隔离后端：系统调用过滤的自评有 2 项没有通过，作业仍可在该工作目录后端下运行 | 第 1 组 RunnerWorkspace.tsx:833、RunnerSettingsPanel.tsx:532 |
| runner/runner.html:293 | 登记到 OHPCD 控制面，领取平台派发的任务。 | 登记到 OHPCD 控制面，认领控制面派发的任务。 | 第 1 组 RunnerSettingsPanel.tsx:197 |
| runner/runner.html:317 | data-req="请填写工位名称" | data-req="请填写主机名" | 第 1 组 RunnerSettingsPanel.tsx:45 |
| runner/runner.html:320 | 只领取需要这些能力的任务 | 只认领需要这些能力的任务 | 第 1 组 RunnerWorkspace.tsx:1032 |
| runner/runner.html:352 | 直接在仓库登记这台设备，不经过控制面。 | 直接在仓库登记此设备，不经过控制面。 | 第 1 组 runner-host.ts:864 |
| runner/runner.html:421 | <span>自检 <span id="info-selfcheck" | <span>自评 <span id="info-selfcheck" | 第 1 组 RunnerWorkspace.tsx:1108 |
| runner/runner.html:482 | 工作目录隔离级别下，作业脚本能读到这条登记信息。 | 工作目录后端下，作业脚本能读到这条登记信息。 | 第 1 组 RunnerSettingsPanel.tsx:532 |
| runner/runner.html:485 | 登记没有完成，请用新的 GitHub 登记令牌重试。 | 登记失败，请用新的 GitHub 登记令牌重试。 | 第 1 组 runner-host.ts:1454 |
| runner/runner.html:512 | 这台设备上已经有 Runner 的登记。 | 此设备上已经有 Runner 的登记。 | 第 1 组 RunnerConfirm.tsx:19 |
| runner/runner.html:533 | 会删除这台设备上的登记， | 会删除此设备上的登记， | 第 1 组 RunnerConfirm.tsx:19 |
| runner/runner.html:373 | <div class="rs-name">作业工作目录<small> | <div class="rs-name">任务目录<small> | 第 1 组 RunnerLocations.tsx:59 |
| runner/runner.js:794 | l1: '连不上控制面 ci.example.com', | l1: '无法连接控制面 ci.example.com', | 第 1 组 runnerUi.ts:260 |
| runner/runner.js:800 | setWaiting('连不上控制面，暂时收不到任务', | setWaiting('无法连接控制面，暂时收不到任务', | 第 1 组 runnerUi.ts:260 |
| settings/settings.html:106 | title="关闭 (Esc)" | title="关闭（Esc）" | 第 2 组 Settings.tsx:292 |
| sidebar/sidebar.html:68 | >读取中</button> | >加载中</button> | 第 4 组 FtpPanel.tsx:253 |
| sidebar/sidebar.html:95 | 关闭时有未保存的修改</button> | 关闭时有未保存的更改</button> | 评审意见（2026-12-22） |
| sidebar/sidebar.html:98 | 打开远程文件：读取中</button> | 打开远程文件：加载中</button> | 第 4 组 FtpPanel.tsx:253 |
| sidebar/sidebar.html:103 | 设置：凭证与密钥</button> | 设置：凭据与密钥</button> | 第 2 组 Settings.tsx:76 |
| sidebar/sidebar.html:302 | 密码存入凭证保管库，下次连接不再询问 | 密码存入凭据保管库，下次连接不再询问 | 第 2 组 SessionManager.tsx:194 |
| sidebar/sidebar.html:421 | data-keep="修改还没有保存，窗口保持打开。要放弃修改请点「取消」。" | data-keep="更改尚未保存，要放弃请点「取消」" | 第 4 组 SftpPanel.tsx:176 |
| sidebar/sidebar.html:519 | data-state="dirty">已修改</span> | data-state="dirty">已更改</span> | 第 4 组 SftpPanel.tsx:140 |
| sidebar/sidebar.html:577 | <span>凭证与密钥</span> | <span>凭据与密钥</span> | 第 2 组 Settings.tsx:76 |
| sidebar/sidebar.html:582 | <h3 id="sw-pane-title">凭证与密钥</h3> | <h3 id="sw-pane-title">凭据与密钥</h3> | 第 2 组 Settings.tsx:76 |
| sidebar/sidebar.html:583 | title="关闭 (Esc)" | title="关闭（Esc）" | 第 2 组 SessionManager.tsx:129 |
| sidebar/sidebar.html:606 | 保存在这台设备上； | 保存在此设备上； | 评审意见（2026-12-22）第二节（一）：指代用「此设备」 |
| sidebar/sidebar.html:515 | 保存失败，修改还留在编辑器里。需要保留的内容请先复制出去。 | 保存失败，更改仍保留在编辑器里。需要保留的内容请先复制到编辑器以外。 | 第 4 组 SftpPanel.tsx:123、:770 |
| sidebar/sidebar.html:532 | 保存对「app.conf」的修改？ | 保存对「app.conf」的更改？ | 评审意见（2026-12-22） |
| sidebar/sidebar.html:536 | 不保存的话，这次的修改会丢失。 | 不保存的话，这次的更改会丢失。 | 第 4 组 SftpPanel.tsx:176 |
| sidebar/sidebar.js:318 | '已保存对「跳板机」的修改' | '已保存对「跳板机」的更改' | 评审意见（2026-12-22） |
| states/layout.html:202 | role="tablist" aria-label="任务"> | role="tablist" aria-label="传输"> | 评审意见（2026-12-22） |
| states/layout.html:342 | 凭证与密钥</li> | 凭据与密钥</li> | 第 2 组 Settings.tsx:76 |
| states/layout.html:355 | 关闭后其他电脑连不上这台机器。 | 关闭后其他电脑无法连接此设备。 | 术语表「无法连接」「此设备」 |
| states/layout.html:356 | （需要管理员凭证） | （需要管理员凭据） | 评审意见（2026-12-22） |
| states/layout.html:410 | <span>安装包</span> | <span>安装 npm 包</span> | 第 5 组 DevEnvEco.tsx:458 |
| sidebar/sidebar.js:346 | '已修改' | '已更改' | 第 4 组 SftpPanel.tsx:140；第 5 组 DevEnvPanel.tsx:1622 |

### 7.2 对照页里改过的说明与图注

对照页（`compare.html`）里「按规范」一栏的说明、图注与分节标题按新的写法改了 43 处；「现在」一栏与问题清单描述的是应用现在的样子，保持原样。

| 对照页文件:行 | 原来的文字 | 改成 |
|---|---|---|
| panels/compare.html:103 | 任务名 | 操作名 |
| panels/compare.html:103 | 有任务在执行 | 有操作在执行 |
| panels/compare.html:126 | 读取中 | 加载中 |
| panels/compare.html:129 | 任务列表 | 传输列表 |
| panels/compare.html:203 | 「一键安装」 | 「安装」 |
| panels/compare.html:203 | 一键安装 | 安装 |
| panels/compare.html:213 | 有未保存的修改 | 有未保存的更改 |
| panels/compare.html:213 | 未保存的修改 | 未保存的更改 |
| panels/compare.html:213 | 撤销修改 | 撤销更改 |
| panels/compare.html:213 | 的修改？ | 的更改？ |
| panels/compare.html:213 | 的修改 | 的更改 |
| panels/compare.html:213 | 已修改 | 已更改 |
| panels/compare.html:215 | 有未保存的修改 | 有未保存的更改 |
| panels/compare.html:215 | 未保存的修改 | 未保存的更改 |
| panels/compare.html:215 | 的修改 | 的更改 |
| panels/compare.html:239 | 后台任务 | 后台操作 |
| panels/compare.html:243 | 后台任务 | 后台操作 |
| panels/compare.html:243 | 任务名 | 操作名 |
| panels/compare.html:246 | ：后台任务 | ：后台操作 |
| panels/compare.html:507 | 放弃修改 | 放弃更改 |
| panels/compare.html:508 | 任务名 | 操作名 |
| panels/compare.html:508 | 有任务在执行 | 有操作在执行 |
| runner/compare.html:112 | 连不上控制面 | 无法连接控制面 |
| runner/compare.html:139 | 连不上控制面 | 无法连接控制面 |
| sidebar/compare.html:86 | 读取中 | 加载中 |
| sidebar/compare.html:100 | 读取中 | 加载中 |
| sidebar/compare.html:109 | 读取中 | 加载中 |
| sidebar/compare.html:235 | 连不上哪里 | 无法连接到哪里 |
| sidebar/compare.html:286 | 已修改 | 已更改 |
| sidebar/compare.html:288 | 有未保存的修改 | 有未保存的更改 |
| sidebar/compare.html:288 | 未保存的修改 | 未保存的更改 |
| sidebar/compare.html:288 | 的修改？ | 的更改？ |
| sidebar/compare.html:288 | 的修改 | 的更改 |
| sidebar/compare.html:295 | 已修改 | 已更改 |
| sidebar/compare.html:299 | 有未保存的修改 | 有未保存的更改 |
| sidebar/compare.html:299 | 未保存的修改 | 未保存的更改 |
| sidebar/compare.html:299 | 的修改 | 的更改 |
| sidebar/compare.html:329 | 读取中 | 加载中 |
| sidebar/compare.html:334 | 这台设备 | 此设备 |
| sidebar/compare.html:347 | 凭证与密钥 | 凭据与密钥 |
| sidebar/compare.html:357 | 凭证与密钥 | 凭据与密钥 |
| sidebar/compare.html:395 | 凭证与密钥 | 凭据与密钥 |
| states/compare.html:283 | 连不上控制面 | 无法连接控制面 |

### 7.3 复核：设计页里仍然与「现在的文字」相同的地方

改完以后再查，还有 18 处。逐处看过，都是下面的情况：设计稿里的写法本来就合规（如「下载失败」「启动失败」后面已经是全角冒号，或只是含有相同的两个字）；或者是 Runner 页里指控制面来源任务的「任务」，本来就该这样写。

| 设计稿文件:行 | 相同的文字 | 对应的条目（组 · 位置） |
|---|---|---|
| panels/devenv.html:121 | 启动失败: {err} | 第 5 组 · src/renderer/src/DevEnvPanel.tsx:493 |
| panels/devenv.html:134 | Harmonybrew 安装 | 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1494 |
| panels/devenv.html:182 | 进程 | 第 4 组 · src/renderer/src/HuePanel.tsx:352 |
| panels/devenv.html:190 | tap | 第 5 组 · src/renderer/src/DevEnvEco.tsx:829 |
| panels/panels.html:97 | 下载失败: {错误} | 第 4 组 · src/main/hue.ts:419 |
| panels/panels.html:97 | 下载失败: {错误} | 第 4 组 · src/main/hue.ts:456 |
| panels/panels.html:140 | 重连中…第{n}次 | 第 3 组 · src/renderer/src/App.tsx:391 |
| panels/panels.html:569 | DNS | 第 4 组 · src/renderer/src/Panels.tsx:427 |
| panels/panels.html:575 | DNS | 第 4 组 · src/renderer/src/Panels.tsx:427 |
| panels/panels.html:581 | DNS | 第 4 组 · src/renderer/src/Panels.tsx:427 |
| panels/panels.html:587 | DNS | 第 4 组 · src/renderer/src/Panels.tsx:427 |
| runner/runner.html:179 | 错误: {信息} | 第 4 组 · src/renderer/src/Panels.tsx:413 |
| runner/runner.html:257 | · 任务 {数量} | 第 4 组 · src/renderer/src/HuePanel.tsx:270 |
| runner/runner.js:66 | · 任务 {数量} | 第 4 组 · src/renderer/src/HuePanel.tsx:270 |
| settings/settings.html:56 | 启动失败: {err} | 第 5 组 · src/renderer/src/DevEnvPanel.tsx:493 |
| settings/settings.js:111 | 启动失败: {err} | 第 5 组 · src/renderer/src/DevEnvPanel.tsx:493 |
| settings/settings.js:203 | 启动失败: {err} | 第 5 组 · src/renderer/src/DevEnvPanel.tsx:493 |
| states/layout.html:236 | 启动失败: {err} | 第 5 组 · src/renderer/src/DevEnvPanel.tsx:493 |

### 7.4 设计说明里还没有改的提及

设计说明（`briefs/`、`spec.md`、`README.md`）与对照页里「现在」一栏，仍然提到了 92 条建议改写涉及的文字，共 286 处。对照页的「现在」一栏描述的是现状，不改；设计说明在合并最终的改写稿时一并改，让它与最终的文字一致。

| 条目（组 · 位置） | 现在的文字 | 改写稿 | 出现的文件（次数） |
|---|---|---|---|
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:493 | 启动失败: {err} | 启动失败：{err} | briefs/panels-devenv-brief.md（5），settings/compare.html（3），briefs/panels-transfer-brief.md（2），panels/compare.html（2），README.md（1），briefs/panels-now-shots.md（1），briefs/runner-brief.md（1），spec.md（1） |
| 第 4 组 · src/renderer/src/FtpPanel.tsx:253 | 读取中… | 加载中… | briefs/panels-transfer-brief.md（5），spec.md（3），panels/compare.html（2），settings/compare.html（2），README.md（1），briefs/runner-brief.md（1），briefs/sidebar-brief.md（1），sidebar/compare.html（1） |
| 第 2 组 · src/renderer/src/Settings.tsx:76 | 凭证与密钥 | 凭据与密钥 | spec.md（4），sidebar/compare.html（2），README.md（1），briefs/runner-brief.md（1），settings/compare.html（1） |
| 第 4 组 · src/renderer/src/HuePanel.tsx:270 | · 任务 {数量} | · 后台操作 {数量} | briefs/runner-brief.md（2），spec.md（2），README.md（1），runner/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:628 | 一键安装 | 安装 | briefs/panels-devenv-brief.md（6），panels/compare.html（3），spec.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1225 | 一键安装 | 安装 | briefs/panels-devenv-brief.md（6），panels/compare.html（3），spec.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1112 | 安装推荐版本 | 按钮：安装 · 悬停提示：安装推荐版本（目录里最新的版本） | briefs/panels-devenv-brief.md（1），briefs/panels-now-shots.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1154 | 安装推荐版本 | 按钮：安装 · 悬停提示：安装推荐版本（目录里最新的版本） | briefs/panels-devenv-brief.md（1），briefs/panels-now-shots.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1494 | Harmonybrew 安装 | 安装 Harmonybrew | briefs/panels-devenv-brief.md（1），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1586 | 从其他文件迁移… | 迁移… | briefs/panels-devenv-brief.md（2），briefs/panels-now-shots.md（1） |
| 第 4 组 · src/renderer/src/SftpPanel.tsx:180 | 放弃修改 | 放弃更改 | briefs/panels-devenv-brief.md（2），briefs/panels-transfer-brief.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:932 | 留下 | 继续编辑 | briefs/panels-devenv-brief.md（3） |
| 第 4 组 · src/renderer/src/SftpPanel.tsx:140 | 已修改 | 已更改 | briefs/panels-devenv-brief.md（2），spec.md（2），briefs/panels-now-shots.md（1），briefs/sidebar-brief.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1622 | 已修改 | 已更改 | briefs/panels-devenv-brief.md（2），spec.md（2），briefs/panels-now-shots.md（1），briefs/sidebar-brief.md（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:314 | 没有找到相关库 | 未找到相关库 | briefs/panels-devenv-brief.md（2），panels/compare.html（2） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:313 | 载入中… | 加载中… | briefs/panels-devenv-brief.md（2），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:357 | 载入中… | 加载中… | briefs/panels-devenv-brief.md（2），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:375 | 载入中… | 加载中… | briefs/panels-devenv-brief.md（2），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:511 | 载入中… | 加载中… | briefs/panels-devenv-brief.md（2），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:537 | 载入中… | 加载中… | briefs/panels-devenv-brief.md（2），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:646 | 载入中… | 加载中… | briefs/panels-devenv-brief.md（2），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:754 | 载入中… | 加载中… | briefs/panels-devenv-brief.md（2），panels/compare.html（1） |
| 第 4 组 · src/renderer/src/HuePanel.tsx:332 | 测速并添加 | 添加 | briefs/panels-devenv-brief.md（2） |
| 第 4 组 · src/renderer/src/HuePanel.tsx:352 | 进程 | 查看进程 | briefs/panels-devenv-brief.md（5），panels/compare.html（2），spec.md（2） |
| 第 4 组 · src/renderer/src/HuePanel.tsx:460 | 任务日志 · {编号} | 操作日志 · {编号} | briefs/panels-devenv-brief.md（1），briefs/panels-now-shots.md（1） |
| 第 2 组 · src/renderer/src/SessionManager.tsx:129 | 关闭 (Esc) | 关闭（Esc） | briefs/panels-devenv-brief.md（1），briefs/sidebar-brief.md（1），spec.md（1） |
| 第 2 组 · src/renderer/src/Settings.tsx:292 | 关闭 (Esc) | 关闭（Esc） | briefs/panels-devenv-brief.md（1），briefs/sidebar-brief.md（1），spec.md（1） |
| 第 3 组 · src/renderer/src/TermView.tsx:398 | 关闭 (Esc) | 关闭（Esc） | briefs/panels-devenv-brief.md（1），briefs/sidebar-brief.md（1），spec.md（1） |
| 第 5 组 · src/renderer/src/SoftwareCenter.tsx:54 | 关闭 (Esc) | 关闭（Esc） | briefs/panels-devenv-brief.md（1），briefs/sidebar-brief.md（1），spec.md（1） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:433 | 软件列表加载失败 | 软件列表加载失败 · 请检查网络后刷新 | briefs/panels-devenv-brief.md（2），briefs/panels-now-shots.md（1），panels/compare.html（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1285 | 软件列表加载失败，点右上「刷新」重试 | 软件列表加载失败 · 请点右上角「刷新」重试 | briefs/panels-devenv-brief.md（2），briefs/panels-now-shots.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1495 | 一键安装（流式） | 安装 | briefs/panels-devenv-brief.md（2） |
| 第 5 组 · src/renderer/src/DevEnvEco.tsx:829 | tap | 统一写成小写 tap（第 748、750、760、781、826 行的「Tap」一并改） | briefs/panels-devenv-brief.md（1） |
| 第 4 组 · src/renderer/src/HuePanel.tsx:445 | 构建 / 导入日志（流式） | 构建与导入日志（流式） | briefs/panels-devenv-brief.md（1） |
| 第 4 组 · src/renderer/src/HuePanel.tsx:302 | 无镜像 — 通过上方拉取或从 tar 导入 | 无镜像 · 在上方拉取，或从 tar 导入 | briefs/panels-devenv-brief.md（1） |
| 第 4 组 · src/renderer/src/Panels.tsx:427 | DNS | DNS 解析 | briefs/panels-misc-brief.md（9），panels/compare.html（1），spec.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:391 | 重连中…第{n}次 | 重连中…（第 {n} 次） | briefs/panels-misc-brief.md（4），panels/compare.html（1），spec.md（1） |
| 第 4 组 · src/renderer/src/Panels.tsx:305 | 上下文窗口 | 模式 | briefs/panels-misc-brief.md（3），panels/compare.html（2），briefs/panels-now-shots.md（1） |
| 第 4 组 · src/renderer/src/SessLogPanel.tsx:167 | 重来 | 重新播放 | briefs/panels-misc-brief.md（5），briefs/panels-now-shots.md（1），panels/compare.html（1），spec.md（1） |
| 第 4 组 · src/renderer/src/SessLogPanel.tsx:92 | 当前标签 #{编号} 未录制 | 当前页签 #{编号} 未录制 | briefs/panels-misc-brief.md（1），panels/compare.html（1） |
| 第 4 组 · src/renderer/src/RdpView.tsx:90 | BGRA 软件帧 · 键码 US 映射 | （删去） | briefs/panels-misc-brief.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:363 | · {n} 标签 | · {n} 页签 | briefs/panels-misc-brief.md（1），briefs/panels-transfer-brief.md（1），spec.md（1） |
| 第 4 组 · src/renderer/src/RdpView.tsx:34 | 端口 {端口} 不可达（RDP 预检拦截，未调用 native） | 端口 {端口} 不可达 · 未发起 RDP 连接 | briefs/panels-misc-brief.md（1） |
| 第 5 组 · src/renderer/src/DevEnvPanel.tsx:1491 | 未安装 Harmonybrew | 尚未安装 Harmonybrew | briefs/panels-now-shots.md（1） |
| 第 4 组 · src/renderer/src/HuePanel.tsx:279 | 后台任务 | 后台操作 | briefs/panels-now-shots.md（1），panels/compare.html（1），spec.md（1） |
| 第 4 组 · src/renderer/src/RemoteAccessPanel.tsx:70 | 生成配对链接 | 生成链接 | briefs/panels-transfer-brief.md（1） |
| 第 2 组 · src/renderer/src/Settings.tsx:139 | local=仅本机 · lan=局域网 · all=全部 | （删去这条提示） | briefs/panels-transfer-brief.md（1），panels/compare.html（1） |
| 第 4 组 · src/renderer/src/SftpPanel.tsx:173 | 放弃未保存的修改？ | 放弃未保存的更改？ | briefs/panels-transfer-brief.md（2），briefs/sidebar-brief.md（1），panels/compare.html（1） |
| 第 4 组 · src/renderer/src/FtpPanel.tsx:249 | 上级 | 上级目录 | briefs/panels-transfer-brief.md（2），panels/compare.html（1） |
| 第 4 组 · src/renderer/src/FtpPanel.tsx:272 | 改名 | 重命名 | briefs/panels-transfer-brief.md（3），panels/compare.html（1），sidebar/compare.html（1），spec.md（1） |
| 第 4 组 · src/renderer/src/FwdPanel.tsx:169 | 添加远程转发 | 添加 | briefs/panels-transfer-brief.md（2），panels/compare.html（1） |
| 第 4 组 · src/renderer/src/SftpPanel.tsx:712 | 无失败任务 ／ 暂无任务 | 无失败传输 ／ 暂无传输 | briefs/panels-transfer-brief.md（2） |
| 第 4 组 · src/renderer/src/SftpPanel.tsx:629 | 关闭实例 | 关闭连接 | briefs/panels-transfer-brief.md（1） |
| 第 4 组 · src/renderer/src/FtpPanel.tsx:231 | 连接后可添加更多实例 | 连接后可再添加连接 | briefs/panels-transfer-brief.md（1） |
| 第 4 组 · src/renderer/src/FwdPanel.tsx:187 | socks5 :{端口} | SOCKS5 :{端口} | briefs/panels-transfer-brief.md（1） |
| 第 1 组 · src/main/runner-host.ts:1968 | 票据写不进关键资产存储： | 票据无法写入关键资产存储： | briefs/runner-brief.md（2），runner/compare.html（1） |
| 第 1 组 · src/main/runner-host.ts:682 | 票据写不进关键资产存储： | 票据无法写入关键资产存储： | briefs/runner-brief.md（2），runner/compare.html（1） |
| 第 1 组 · src/renderer/src/RunnerConfirm.tsx:19–20 | 这台设备上已有 Runner 的登记。更换地址后，原登记和还没有用掉的票据都会被清除（清不掉时 Runner 不会启动），工位令牌不会被发往新地址；之后需要用新控制面签发的票据重新登记。 | 此设备上已有 Runner 的登记。更换地址后，原登记和还没有用掉的票据都会被清除（清不掉时 Runner 不会启动），工位令牌不会被发往新地址；之后需要用新控制面签发的票据重新登记。 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerSettingsPanel.tsx:532 | 工作目录隔离级别下，作业脚本可读取此登记信息，请仅登记到可信仓库。 | 工作目录后端下，作业脚本可读取此登记信息，请仅登记到可信仓库。 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerWorkspace.tsx:844 | 清理未完成，暂停领取任务 | 清理未完成，暂停认领任务 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/runnerUi.ts:269 | 清理未完成，暂停领取任务 · 每 30 秒重试，完成后自动恢复 | 清理未完成，暂停认领任务 · 每 30 秒重试，完成后自动恢复 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerWorkspace.tsx:1032 | 启用后，此工位将在此领取并执行任务。 | 启用后，此工位将在此认领并执行任务。 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerWorkspace.tsx:721 | 等待作业输出… | 按来源切换：控制面来源时「等待任务输出…」，GitHub 来源时「等待作业输出…」 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerWorkspace.tsx:321 | 前面的 {from} 行没有显示，只显示最近的 {MAX} 行；「保存」可以存下全部输出 | 仅显示最近 {MAX} 行（前面 {from} 行未显示）·「保存」可保存全部输出 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerWorkspace.tsx:116 | 还没有事件 | 暂无事件 | briefs/runner-brief.md（2） |
| 第 1 组 · src/renderer/src/RunnerSettingsPanel.tsx:473 | 尚未配置任务来源。选择来源并填写所需信息，保存后 Runner 将在此页签中领取并执行任务。 | 尚未配置任务来源。选择来源并填写所需信息，保存后 Runner 将在此页签中认领并执行任务。 | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerWorkspace.tsx:833 | （自检后显示） | （自评后显示） | briefs/runner-brief.md（1） |
| 第 1 组 · src/renderer/src/RunnerSettingsPanel.tsx:465 | 没有未保存的更改。 | 没有未保存的更改 | briefs/runner-brief.md（1） |
| 第 3 组 · src/renderer/src/SessionSidebar.tsx:188 | 存当前 | 保存会话 | briefs/sidebar-brief.md（8），sidebar/compare.html（3），spec.md（1） |
| 第 3 组 · src/renderer/src/SessionSidebar.tsx:153 | 过滤名称 / 主机 | 按名称或主机过滤 | briefs/sidebar-brief.md（3） |
| 第 2 组 · src/renderer/src/SessionManager.tsx:215 | 跳板 | 跳板机 | briefs/sidebar-brief.md（2），sidebar/compare.html（1） |
| 第 2 组 · src/renderer/src/SessionManager.tsx:199 | 密钥名 | 密钥名称 | briefs/sidebar-brief.md（2），sidebar/compare.html（1） |
| 第 2 组 · src/renderer/src/SshConnect.tsx:85 | 使用密钥认证 | 使用密钥 | briefs/sidebar-brief.md（2） |
| 第 2 组 · src/renderer/src/SessionManager.tsx:213 | 保活秒 | 保活间隔（秒） | briefs/sidebar-brief.md（1） |
| 第 2 组 · src/renderer/src/SessionManager.tsx:194 | 密码存入凭证保管库 | 密码存入凭据保管库 | briefs/sidebar-brief.md（2） |
| 第 2 组 · src/renderer/src/SessionManager.tsx:103 | RDP 直连暂禁用（native 崩溃待修），可先用 VNC | RDP 连接暂不可用，可先用 VNC | briefs/sidebar-brief.md（1） |
| 第 2 组 · src/renderer/src/SshConnect.tsx:132 | 密码还没有提交，对话框保持打开。要放弃请点「取消」。 | 密码尚未提交，要放弃请点「取消」 | briefs/sidebar-brief.md（1） |
| 第 2 组 · src/renderer/src/SshConnect.tsx:65 | 密码还没有提交，对话框保持打开。要放弃请点「取消」。 | 密码尚未提交，要放弃请点「取消」 | briefs/sidebar-brief.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:740 | {目标名称}{原因}目标主机只能经跳板机访问时，直接连接会失败。 | {目标名称}：{原因}目标主机只能经跳板机访问时，直接连接会失败。 | briefs/sidebar-brief.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:737 | 要用的跳板机档案已经不存在，可能已被删除。 ／ 读不到档案列表，找不到要用的跳板机。 | 指定的跳板机档案不存在，可能已被删除。 ／ 无法读取档案列表，找不到指定的跳板机。 | briefs/sidebar-brief.md（2） |
| 第 3 组 · src/renderer/src/App.tsx:805 | 当前标签页不是已连接的 SSH 会话。请切换到 SSH 标签页后再保存。 | 当前页签不是已连接的 SSH 会话。请切换到 SSH 页签后再保存。 | briefs/sidebar-brief.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:680 | RDP 直连暂不可用 | RDP 连接暂不可用 | briefs/sidebar-brief.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:774 | RDP 直连暂不可用 | RDP 连接暂不可用 | briefs/sidebar-brief.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:857 | RDP 直连暂不可用 | RDP 连接暂不可用 | briefs/sidebar-brief.md（1） |
| 第 3 组 · src/renderer/src/SessionSidebar.tsx:162 | 连接 SSH 后点底部「存当前」保存为档案，／下次单击即可免密直连。 | 连接 SSH 后点击底部「保存会话」保存为档案，／下次单击即可免密直连。 | briefs/sidebar-brief.md（1） |
| 第 3 组 · src/renderer/src/App.tsx:93 | 凭证保管库 | 凭据保管库 | briefs/sidebar-brief.md（1） |
| 第 4 组 · src/main/hue.ts:419 | 下载失败: {错误} | 下载失败：{错误} | panels/compare.html（1） |
| 第 4 组 · src/main/hue.ts:456 | 下载失败: {错误} | 下载失败：{错误} | panels/compare.html（1） |
| 第 4 组 · src/renderer/src/FtpPanel.tsx:238 | 连接断开 | 连接已断开 | panels/compare.html（2），spec.md（1） |
| 第 2 组 · src/renderer/src/Settings.tsx:156 | v{版本} · React Shell v4 | v{版本} | spec.md（1） |
| 第 4 组 · src/renderer/src/Panels.tsx:413 | 错误: {信息} | 错误：{信息} | spec.md（1） |
| 第 1 组 · src/main/runner-host.ts:1454 | 登记没有完成： | 登记失败： | spec.md（1） |

## 八、待定的文字与要问的问题

现在没有待定的条目。原先待定的 55 条已按 2026-12-22 的评审意见定下：51 条并入第五节各组最后一张表（「原先待定、按评审意见定下以后建议改写的文字」），4 条不涉及文字怎么写、移到第九节第 6 点。五个分组交来时每条待定条目的原文，保留在各自的结果文件里，没有并入本文档。

## 九、说明

1. **这份文档只是改写稿**。应用的代码没有改，包没有出。位置是相对应用仓库根目录的路径加行号，对应提交 accf0e1。改写稿只改文字，不改行为：不删确认、不改默认值、不合并按钮；改写后需要跟着核对的地方（例如依赖某几个字符的判断、按文字查找的测试）在改代码时再查。改写稿经评审确认以前不按改写稿改代码。应用仓库在这之后有一笔提交 `44b3a6d`（2026-12-22，只改行为，见第 5 点的最后一条与第 8 点）：`src/renderer/src/App.tsx` 第 912 行起的位置比这里写的靠后 4 行，其余文件的位置没有变。
2. **没有查的文字**。
   - 终端里打印出来的提示与横幅（它们在终端操作区里显示）：`src/main/ssh.ts:710`（「关闭标签断开连接」）、`src/main/hue.ts:872–903`（其中第 888 行写「终端标签页」）、`src/main/remote-access.ts:396` 与 `:409`（提到「设置」里的「远程访问」）。实现改写稿时，这几处里的「标签」也应一并改成「页签」。
   - 设计稿的截图（png）。
   - 只含代码注释的小文件（`dialogKeyGuard.ts`、`sshEnd.ts`、`ipc-guard.ts`、`diag-scrub.ts`、`tokens.css`）。
   - 源码里有、但目前不会显示的文字，各组的说明里列了出来（见附录；例如 Go 页被功能开关关掉，软件目录加载失败的四句说明没有显示的位置）。
3. **合并时更正与发现的事**。
   - 第 2 组的依据里写「Runner 文档一律写「凭据」」，不准确：Runner 中文文档里「凭据」84 处、「凭证」19 处（多在决策记录里，指长期有效的平台或租户凭证）。评审意见（2026-12-22）定下统一写「凭据」，建议改写里原先写「凭据」的条目不变。
   - Runner 文档自身的不一致（按本地副本统计）：「注册票据」16 处、「登记票据」7 处；「连不上控制面」4 处（排错文档的标题）、「控制面不可达」8 处；叙述里「这台机器」10 处、「这台工位」9 处；「鸿蒙」与「HarmonyOS」并用。界面上的文字按 2026-12-22 评审定下的写法改，不等文档。文档这一侧另行修订。
   - 第 5 组的界面文字与 Runner 文档几乎没有共用的概念；两边都用到的「镜像」「沙箱」「工具链」叫法一致。
   - 按「数字与英文单位之间留一个空格」补查不用改的清单，新发现 1 条（`src/renderer/src/Panels.tsx:391` 的「30-60s」），列在第 4 组「原先待定」表的最后一行（编号「补查」）。
4. **经过**。核对期间运行进程在 2026-12-21 21:13 与 23:02 前后各重启过一次，第一轮的后台任务没有留下结果；按评审意见重新派出后，五个分组都写出了结果。第 4 组的任务在核对行号时写过并随即删除了一个临时文件，没有改动应用仓库。
5. **核对时顺带发现的行为问题**（不是文字问题，没有列入改写稿；标「已核实」的已看过源码，其余来自分组的核对，改界面时再复核）。
   - 软件目录加载失败的原因没有显示出来（已核实）：`src/renderer/src/DevEnvPanel.tsx:551–571` 把四种原因写进了 `catErr`，但整个文件没有显示它的地方；用户只会看到第 1285 行的通用提示。其中「软件目录版本较新，请升级应用」是协议要求明确报错的情况。
   - `src/renderer/src/RdpView.tsx:109` 的「分辨率 720p」按钮没有绑定动作（已核实）。
   - `src/renderer/src/Settings.tsx:400` 写「此处提供全局开关」，但「插件」一节只有这一句说明，没有开关（已核实；文字已按事实改写）；`Settings.tsx:156` 在关于一栏显示内部名称「React Shell v4」（已核实；文字已改写）。
   - Conan 页列表取不到时，把主进程的英文代码直接显示给用户（`src/renderer/src/DevEnvEco.tsx:645`，如 `host-denied`）；主进程返回的三种代码见 `src/main/devenv.ts:1220–1222`。
   - 开发环境面板里有几处统计数字写死在源码里（`src/renderer/src/DevEnvPanel.tsx:1141`、`:1184`、`:1208`），平台数据变化后不会跟着变；改写稿把这些数字去掉了，要显示真实数量需要改代码。
   - 环境变量页对「自动管理」的变量，列表的提示写「只读」，编辑小窗却写「可直接修改」（已核实：点了会打开编辑小窗，只是不显示删除按钮）；设计稿里「不能在这里修改」的一句也已按事实改成「可以修改，不能删除」。
   - 远程桌面顶栏常驻一句给开发者看的技术说明「BGRA 软件帧 · 键码 US 映射」（`src/renderer/src/RdpView.tsx:90`，已核实）；改写稿建议删去，删去属于界面改动。
   - 状态栏的重连状态直接显示英文值（`src/renderer/src/App.tsx:392`，已列入第 3 组的改写稿）；多路输入的提示写「全部窗格」，而分组核对时注意到它统计的是页签数（`App.tsx:377`），没有进一步验证。第 33 个包真机核对时还看到两处缺陷，已在应用提交 `44b3a6d` 里修好：重连的尝试没有带上状态回调，第一次重连成功以后再断线，状态栏一直留着上一次的 `reconnected`，不显示「重连中」（现在每次重连都显示）；重连成功以后的状态原来一直留到页签关闭（现在显示 3 秒就收起）。主机密钥与以前记录的不同时，原来只提示「连接失败」（现在归到「主机密钥核对没有通过」，这句文字已列入第 3 组的改写稿）。
6. **不涉及文字怎么写、移到这里的 4 条**（原先记为待定）。
   - `src/main/ssh.ts:710`「命令已结束，exit={代码}。关闭标签断开连接」：应用自己打印在终端画面里的提示，不在这次核对的范围里；实现改写稿时一并改成「关闭页签断开连接」。
   - `src/renderer/src/App.tsx:1595`「笔记目录为空」与「请先在「笔记」面板创建要发送的文件。」：这两句提示让用户到「笔记」面板创建文件，而「笔记」面板已经隐藏（`App.tsx:297` 的 `HIDDEN_PANELS`），这个功能现在走不通。它与同一处的「发送笔记文件」按钮一起去留，属于界面改动；按钮上的字已按规则改成「发送」（第 3 组「原先待定」的表）。
   - `src/renderer/src/RdpView.tsx:109`「分辨率 720p」：功能没有做完（见第 5 点），文字等这个功能定了再改。
   - 评审要求核实的四件事实，结果：设置窗口「插件」一节没有全局开关，设置窗口的设计稿也把这一节留到功能做完再加回，所以不添加开关，只改文字；「上下文窗口」这个标签旁边是会话模式的下拉框，标签改成「模式」；自动管理的变量可以修改、不能删除，两处「只读」已改写；六个没有名称的源补上了名称（`npm-ohpcd` 写「OHPCD 社区源」，`npm-cnb` 写「CNB 源」，其余四个沿用预设名单里的名称）。
7. **设计稿里还没有改的地方**。设计说明（`design/briefs/`、`spec.md`、`README.md`）与对照页里「现在」一栏，仍然引用应用现在的写法：前一部分在合并最终的改写稿时一并改，后一部分描述的就是现状，不改。
8. **第 33 个包真机核对里发现的、要先设计再改的三件**（都是界面改动，等设计稿；已看过源码）。
   - 远程的终端自己退出（`exit`、Ctrl+D）以后，页签直接关闭，最后的输出看不到：会话结束时页面照常关闭页签，没有「连接已结束」这样的状态。要不要像多数终端那样留着页签并写明连接已结束，在「状态」那一块里设计。设计稿已出（2026-12-27，`design/connstate/compare.html` 第 3 节，规范第十九节）：正常退出时页签照旧自动关闭；只有意外断开、重连没有成功时页签留着，状态条写明原因。
   - 主机密钥与以前记录的不同时，应用拒绝连接，但界面上没有说明是密钥变了，也没有重新信任的办法：主进程有列出、删除已记录密钥的接口（`kh:list` 等），页面没有用到。要在对话框那一块里补「主机密钥已更改」的设计，写明风险与重新信任的做法。设计稿已出（2026-12-27，`design/connstate/compare.html` 第 6、7 节，规范第十九节）：对话框并列「之前信任的」与「现在的」两段指纹；设置「SSH 默认」分区加已信任的主机的入口。这一块实现以后，第 3 组第 9、10 条所指的底部两处文字不再显示，第 23 条括号里的那一句不再需要；实现以前这三条照改写稿改。
   - 用已有的名称保存档案会多出一份同名档案：「仅保存」「保存为档案」「连接后保存」每次都新建一条，不判重。会话侧栏设计稿第 14 项已经提出按协议、主机、端口、用户名判重，实现时三个保存的地方一并改。
9. **网站 Python 包目录的三种状态改了判定条件以后，面板上跟着改的文字**（2026-12-23 评审同意改法；同日同意网站上「已适配」只指有为本平台编译的 wheel 文件的包）。软件中心 Python 页（`src/renderer/src/DevEnvEco.tsx`）读的是同一个包目录接口，三种状态的数会跟着变；代码按接口里的状态标识取数，不用改。三种状态的名称改成与网站的「已适配」「适配中」「验证通过」一致，共 5 条，列在第五节第 5 组最后一张表：
   - 第 266 行的三个筛选按钮：「鸿蒙适配」「无需适配」「适配中」改成「已适配」「验证通过」「适配中」。
   - 第 274 行第二种状态的提示改成「验证通过：纯 Python 库，无需适配，直接安装」；同一行搜索时的「鸿蒙适配优先」改成「已适配优先」。第 4 条里说这一句不用改，以本条为准；「已适配：制品仓有鸿蒙 wheel，直接安装」与新条件的含义相同，不改。
   - 第 280 行查询结果的标签与第 327 到 329 行每行的标签：「鸿蒙适配」改成「已适配」；「纯 Python」改成「验证通过」。只有一处例外：直连社区源查到的结果仍写「纯 Python」，因为那是直接看到的文件情况，不是平台判定的状态。
   - 改写稿附录里原先待定的第 10 条（`src/renderer/src/DevEnvPanel.tsx` 第 1141 行，开发环境面板 Python 页「安装三方库」引导框里的一行）的三个名称跟着改成「已适配 · 验证通过 · 适配中 · 当前 {版本}」；数字按评审意见（2026-12-22）的决定去掉，不另外提议从接口读取。
   这 5 条并进术语改写那一次一起改，不单独出一版；实现时代码注释一并改成现行的判定条件（`DevEnvEco.tsx` 第 17 到 19、139、140、213 行，`src/main/devenv.ts` 第 1342 行）。Node.js 页的筛选按钮不属于这次改动（npm 包清单的状态没有变），对照表里第 486 行那一条的理由已改。设计稿的开发环境面板页（`dev/ui-design/panels/devenv.html`）里「检查能否安装」结果行的两个标签（「鸿蒙适配」「纯 Python」）已改成「已适配」「验证通过」；简报（`briefs/panels-devenv-brief.md`）第 67、154 行跟着改，第 187 行后面加了一行。
   过渡期的说明（2026-12-23）：面板「查询适配」先查的本地适配清单不随门户的下一批改，等流水线发布新清单时才换成新的判定条件，时间另行通知；术语改写不用等清单。在那以前「查询适配」的结果里不会出现「适配中」：网站上列为「适配中」的包（生产库上 332 个包名）在「查询适配」里仍显示「已适配」并带安装按钮。列表里的筛选与计数读的是网站接口（`DevEnvEco.tsx` 第 163、166、171 行），不读本地清单，不受影响。界面上不为这件事另加说明文字；清单换新以后两处一致。清单换新时按新清单核对一遍读取清单的代码（`src/main/devenv.ts` 里读取清单的部分，`DevEnvEco.tsx` 第 214 到 229 行）。
   点「安装」以后的情况（按代码核实）：应用只运行 `python3 -m pip install <包名>`（「查询适配」的结果里选了版本时是 `<包名>==<版本>`；`DevEnvEco.tsx` 第 295 行，列表行是第 334 行），不会自己改走别的源；用哪些源由「pip 镜像源」保存的 pip.conf 决定：OHPCD 社区源必选、排在第一，勾选的其他源是附加源（`DevEnvPanel.tsx` 第 782 到 784 行）。能不能装上取决于这些源里有没有能直接安装的文件：没有可用的文件时 pip 报找不到可用的版本；只有源码包时 pip 下载源码在本机编译，需要编译器而本机没有时安装失败。任务输出里显示的是 pip 自己的报错。这一段按代码和 pip 的行为推断，没有在真机上试；清单换新时一并看。
