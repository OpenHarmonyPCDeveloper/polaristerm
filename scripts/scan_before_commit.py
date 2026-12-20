# -*- coding: utf-8 -*-
"""提交之前的扫描：查凭据、内部地址、个人路径和不该入库的文件名。只报位置（路径:行号 [类别]），不报内容。

用法（在仓库的任意子目录里运行都可以）：
    python scripts/scan_before_commit.py                只扫暂存区里要提交的文件
    python scripts/scan_before_commit.py --all          扫全部被跟踪的文件
    python scripts/scan_before_commit.py -- <路径>…     只扫这些被跟踪的路径（文件，或目录下的全部文件）
    python scripts/scan_before_commit.py --worktree     扫工作区里的文件：被跟踪的文件按磁盘上的内容，
                                                        加上没有入库也没有被忽略的文件

仓库还没有提交时同样可以运行：扫描只读暂存区（索引），不依赖任何一次提交。
暂存区里一个文件也没有时，脚本说明没有被跟踪的文件可扫，不写命中数。
有命中时退出码是 1：这时不要提交，先看命中的位置，确认是误报还是真的写进了不该入库的内容。
退出码 0 表示没有命中（「只列出、不算命中」的几类可以有）。

查什么（按暂存区里的版本查，也就是将要提交的内容；--worktree 时按磁盘上的内容）：
  凭据              私钥的开头、常见令牌的形态、JSON 网络令牌的形态、地址里带着账号口令
  令牌或密钥赋值    给令牌或密钥赋了一个具体的取值：带引号的取值要在 16 个字符以上；
                    不带引号的写法（TOKEN=…）只在配置类的文件里算
  口令或密码赋值    写着口令或密码的赋值：带引号的取值要在 6 个字符以上；不带引号的写法只在配置类的文件里算
  文档里的口令      文档里用反引号括起来的口令
  内部地址          私有网段（10/8、172.16/12、192.168/16）、链路本地地址（169.254/16、fe80::/10）、
                    运营商级内网段（100.64/10）、IPv6 的唯一本地地址（fc00::/7）  scan-allow
  个人路径          带着具体用户名的主目录（C:\\Users\\<用户名>、/c/Users/<用户名>、/home/<用户名>）
  不该入库的文件名  安装包、签名材料、私钥、原生库（.hap .app .p12 .p7b .cer .crt .csr .node .so .key .pem .pfx），
                    密钥库（.jks .keystore）、带取值的环境文件（.env、secrets.env、.env.<名字>）、压缩包
                    （.zip .tar.gz .tgz .7z）、数据库文件（.db .sqlite .sqlite3）、日志（.log），以 id_rsa、id_ed25519、
                    id_ecdsa 开头的文件，以及 HarmonyOS_Sans 开头的字体文件；别的 .ttf 不算。
                    只有占位写法的模板（.env.example 等）不算

只列出、不算命中（给人看一眼）：
  测试文件里的示例  测试文件里的两类赋值和内部地址。测试里常用假的令牌、口令和示例地址；
                    「凭据」「文档里的口令」和「个人路径」在测试文件里照样算命中
  其他地址          回环地址，和内部地址、文档专用的示例网段（RFC 5737）之外的 IPv4 地址
  邮箱

同一行里写着 scan-allow 的，两类「赋值」、内部地址和个人路径的命中跳过——代码注释或工具里
作为例子出现的地址可以这样标明。「凭据」「文档里的口令」和「不该入库的文件名」不能用它跳过。

输出里只有路径和行号：任何一行的内容都不会打印出来。
"""
import argparse
import fnmatch
import os
import re
import subprocess
import sys
import tempfile

MARKER = "scan-allow"

# 扩展正则，给 git grep -E 用。令牌的形态前面加一个「不是字母数字」的字符，免得长单词的结尾碰巧对上
SECRET_SHAPES = [
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
    r"(^|[^A-Za-z0-9])gh[pousr]_[A-Za-z0-9]{20,}",
    r"(^|[^A-Za-z0-9])github_pat_[A-Za-z0-9_]{20,}",
    r"(^|[^A-Za-z0-9])AKIA[0-9A-Z]{16}",
    r"(^|[^A-Za-z0-9])xox[baprs]-[A-Za-z0-9-]{10,}",
    r"(^|[^A-Za-z0-9])sk-[A-Za-z0-9]{20,}",
    r"eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{5,}",
]
# 地址里带着账号口令（连主机一起取出来，好判断取值是不是变量或占位）。账号和口令里不能有引号：
# 同一行里相邻的两个取值（"a":"https://x.y","b":"u:p@h"）不能被连成一个地址
URL_WITH_CREDENTIAL = [r"[A-Za-z][A-Za-z0-9+.-]*://[^/[:space:]:@\"'`]+:[^/[:space:]@\"'`]+@[A-Za-z0-9.-]+"]

SECRET_NAMES = r"(token|secret|api[_-]?key|apikey|app[_-]?key|client[_-]?secret)"
PASSWORD_NAMES = r"(密码|口令|password|passwd)"
VALUE = r"[A-Za-z0-9!@#$%^&*._-]"


def quoted(names, minimum):
    """给名字赋一个带引号的取值：token: "…"、PASSWORD='…'。"""
    return [r"%s[\"'`]?[[:space:]]*[:=：][[:space:]]*[\"'`]%s{%d,}[\"'`]" % (names, VALUE, minimum)]


def unquoted(names, minimum):
    """给名字赋一个不带引号的取值：PASSWORD=…、password: …。"""
    return [r"%s[[:space:]]*[:=：][[:space:]]*%s{%d,}" % (names, VALUE, minimum)]


PASSWORD_IN_DOC = [r"(密码|口令) `[^`]{1,80}`"]
IPV4 = [r"([0-9]{1,3}\.){3}[0-9]{1,3}"]
IPV6_LOCAL = [r"(^|[^0-9A-Za-z:])[fF][cCdD][0-9A-Fa-f]{2}:[0-9A-Fa-f:]*[0-9A-Fa-f]",
              r"(^|[^0-9A-Za-z:])[fF][eE][89AaBb][0-9A-Fa-f]:[0-9A-Fa-f:]*[0-9A-Fa-f]"]
IPV6_LOOPBACK = [r"(^|[^0-9A-Za-z:])::1([^0-9A-Fa-f:]|$)"]
PERSONAL_PATH = [r"Users[\\/]+[A-Za-z0-9_.-]+[\\/]", r"(^|[^A-Za-z0-9_.-])/home/[A-Za-z0-9_.-]+/"]
EMAIL = [r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+"]

# 两类赋值：名称、带引号的取值至少几个字符、不带引号的取值至少几个字符
ASSIGNMENTS = [
    ("令牌或密钥赋值", SECRET_NAMES, 16, 16),
    ("口令或密码赋值", PASSWORD_NAMES, 6, 6),
]
# 其余几类：名称、正则、能不能用 scan-allow 跳过、在测试文件里算不算命中
OTHERS = [
    ("文档里的口令", PASSWORD_IN_DOC, False, False),
    ("个人路径", PERSONAL_PATH, True, True),
]
ORDER = ["凭据", "令牌或密钥赋值", "口令或密码赋值", "文档里的口令", "内部地址", "个人路径", "不该入库的文件名"]
INFO_ORDER = ["测试文件里的示例", "其他地址", "邮箱"]

# 不带引号的赋值只在配置类的文件里算
CONFIG_FILES = (".env", ".ini", ".cfg", ".conf", ".yaml", ".yml", ".toml", ".properties")
# 测试文件：按文件名或所在的目录判断
TEST_FILE = re.compile(
    r"(^|/)(tests?|__tests__|testdata|fixtures|e2e)/"
    r"|(^|/)(test_[^/]*\.py|[^/]*_test\.py|conftest\.py|[^/]*_test\.go|[^/]*\.test\.[cm]?[jt]sx?|"
    r"[^/]*\.spec\.[jt]sx?|[^/]*\.e2e\.[cm]?[jt]sx?)$", re.I)

# 不该入库的文件名：按后缀，按文件名的写法（通配符，只对文件名本身），按确切的名字和开头的几个字母。
# 只有占位写法的环境文件模板（.env.example 等）不算
BAD_FILE_SUFFIX = (".hap", ".app", ".p12", ".p7b", ".cer", ".crt", ".csr", ".node", ".so", ".key", ".pem", ".pfx",
                   ".jks", ".keystore", ".tar.gz", ".tgz", ".zip", ".7z", ".db", ".sqlite", ".sqlite3", ".log")
BAD_FILE_PATTERN = ("HarmonyOS_Sans_*.ttf",)
BAD_FILE_EXACT = (".env", "secrets.env")
BAD_FILE_PREFIX = ("id_rsa", "id_ed25519", "id_ecdsa")
ENV_TEMPLATES = (".example", ".sample", ".template")

# 主目录里不算个人路径的写法
COMMON_DIR = re.compile(r"^(public|default|default user|all users|example|sample|placeholder|currentuser|runner)$", re.I)
# 地址里带着账号口令时，这些写法表示取值是变量或占位，不算
NOT_A_VALUE = ("$", "%s", "...", "…", "***", "<", ">")
PLACEHOLDER_HOSTS = (".invalid", ".example", ".test")


def git(repo, args, stdin=None):
    """在仓库里运行 git，返回标准输出；退出码不是 0 时返回 None（git grep 没有命中时退出码是 1）。"""
    proc = subprocess.run(["git", "-c", "core.quotepath=false"] + args, cwd=repo, capture_output=True, input=stdin)
    if proc.returncode == 0:
        return proc.stdout.decode("utf-8", "replace")
    if proc.returncode == 1:
        return None
    sys.stderr.write(proc.stderr.decode("utf-8", "replace"))
    raise SystemExit(2)


def grep(repo, patterns, worktree, fixed=False, keep=None, with_text=False, insensitive=False):
    """对要扫描的全部文件查一组写法，返回 [(路径, 行号)] 或 [(路径, 行号, 匹配到的文字)]。

    keep 为一个函数时，只有它返回真的路径才留下。匹配到的文字只在脚本内部用来归类，不打印。
    """
    fd, name = tempfile.mkstemp(prefix="scan-patterns-", suffix=".txt")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(patterns) + "\n")
        args = ["grep", "--untracked" if worktree else "--cached", "-n", "-I", "-o", "-E", "-f", name]
        if fixed:
            args.append("-F")
        if insensitive:
            args.append("-i")
        out = git(repo, args)
    finally:
        os.unlink(name)
    rows = []
    for line in (out or "").split("\n"):
        m = re.match(r"^(.*?):(\d+):(.*)$", line)
        if not m or (keep and not keep(m.group(1))):
            continue
        rows.append((m.group(1), int(m.group(2)), m.group(3)) if with_text else (m.group(1), int(m.group(2))))
    return rows


class Lines(object):
    """各个文件的内容，按文件记住，避免同一个文件取多次。worktree 为真时读磁盘上的文件，否则读暂存区里的版本。"""

    def __init__(self, repo, worktree):
        self.repo = repo
        self.worktree = worktree
        self.cache = {}

    def of(self, path, number):
        if path not in self.cache:
            if self.worktree:
                with open(os.path.join(self.repo, path), "rb") as f:
                    out = f.read().decode("utf-8", "replace")
            else:
                out = git(self.repo, ["show", ":%s" % path])
            self.cache[path] = out.split("\n") if out is not None else []
        lines = self.cache[path]
        return lines[number - 1] if 0 < number <= len(lines) else ""


def classify_ipv4(text):
    """把一处 IPv4 写法归类：None 表示不用报（任意地址、文档专用的示例网段），loopback 表示回环地址（只列出）。"""
    parts = text.strip().split(".")
    if len(parts) != 4:
        return None
    try:
        o = [int(p) for p in parts]
    except ValueError:
        return None
    if any(x > 255 for x in o):
        return None
    if o[0] == 127:
        return "loopback"
    if o in ([0, 0, 0, 0], [255, 255, 255, 255]):
        return None
    # 文档专用的示例网段（RFC 5737）
    if o[:3] in ([192, 0, 2], [198, 51, 100], [203, 0, 113]):
        return None
    if o[0] == 10 or (o[0] == 172 and 16 <= o[1] <= 31) or (o[0] == 192 and o[1] == 168):
        return "internal"
    if (o[0], o[1]) == (169, 254) or (o[0] == 100 and 64 <= o[1] <= 127):
        return "internal"
    return "other"


def bad_file(name):
    low = os.path.basename(name.replace("\\", "/")).lower()
    if low in BAD_FILE_EXACT or low.endswith(BAD_FILE_SUFFIX) or low.startswith(BAD_FILE_PREFIX):
        return True
    if low.startswith(".env.") and not low.endswith(ENV_TEMPLATES):
        return True
    return any(fnmatch.fnmatchcase(low, p.lower()) for p in BAD_FILE_PATTERN)


def config_file(path):
    base = path.lower().rsplit("/", 1)[-1]
    return base == ".env" or base.endswith(".env") or base.endswith(CONFIG_FILES)


def url_credential_is_placeholder(text):
    host = text.rsplit("@", 1)[-1].lower()
    return any(mark in text for mark in NOT_A_VALUE) or host.endswith(PLACEHOLDER_HOSTS) or host == "localhost"


def email_is_noise(line, text):
    """邮箱的形态碰巧对上的写法：代码仓库的克隆地址（后面跟着冒号）、版本号的写法（最后一段不是字母）。"""
    at = line.find(text)
    if at >= 0 and line[at + len(text):at + len(text) + 1] == ":":
        return True
    return not text.rsplit(".", 1)[-1].isalpha()


def values_are_names(line):
    """带引号的取值是全大写、用下划线分开的名字（CODE = "AUTH_INVALID_TOKEN"）：这是名字，不是取值。"""
    values = re.findall(r"[\"'`]([A-Za-z0-9._-]+)[\"'`]", line)
    return bool(values) and all(re.fullmatch(r"[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+", v) for v in values)


def common_dir(line):
    """个人路径的命中是不是公共目录或系统账号的目录。"""
    m = re.search(r"Users[\\/]+([A-Za-z0-9_.-]+)[\\/]", line) or re.search(r"/home/([A-Za-z0-9_.-]+)/", line)
    return bool(m and COMMON_DIR.match(m.group(1)))


def file_names(repo, worktree):
    """被跟踪的文件（--worktree 时加上没有入库也没有被忽略的文件）。"""
    args = ["ls-files", "-z"]
    if worktree:
        args += ["--cached", "--others", "--exclude-standard"]   # 被跟踪的，和没有入库也没有被忽略的
    return [n for n in (git(repo, args) or "").split("\0") if n]


def has_commit(repo):
    proc = subprocess.run(["git", "rev-parse", "--verify", "--quiet", "HEAD"], cwd=repo, capture_output=True)
    return proc.returncode == 0


def staged_names(repo):
    """暂存区里要提交的文件。仓库还没有提交时，暂存区里的全部文件都是要提交的。"""
    if has_commit(repo):
        out = git(repo, ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]) or ""
    else:
        out = git(repo, ["ls-files", "-z"]) or ""
    return [n for n in out.split("\0") if n]


def scan(repo, keep, worktree=False):
    """keep 为 None 时看全部被跟踪的文件；否则是一个函数，只有它返回真的路径才留下。返回 (命中, 只列出的)。"""
    lines = Lines(repo, worktree)
    hits, info = [], []
    config_only = (lambda p: config_file(p)) if keep is None else (lambda p: keep(p) and config_file(p))

    def add(path, number, title, in_tests):
        """in_tests：在测试文件里只列出、不算命中。"""
        if in_tests and TEST_FILE.search(path):
            info.append((path, number, "测试文件里的示例"))
        else:
            hits.append((path, number, title))

    for path, number, text in grep(repo, SECRET_SHAPES + URL_WITH_CREDENTIAL, worktree, keep=keep, with_text=True):
        if "://" in text and url_credential_is_placeholder(text):
            continue
        add(path, number, "凭据", False)

    for title, names, q_min, u_min in ASSIGNMENTS:
        rows = grep(repo, quoted(names, q_min), worktree, keep=keep, insensitive=True)
        rows += grep(repo, unquoted(names, u_min), worktree, keep=config_only, insensitive=True)
        for path, number in sorted(set(rows)):
            line = lines.of(path, number)
            if MARKER not in line and not values_are_names(line):
                add(path, number, title, True)

    for title, patterns, can_skip, in_tests in OTHERS:
        for path, number in grep(repo, patterns, worktree, keep=keep):
            line = lines.of(path, number)
            if can_skip and MARKER in line:
                continue
            if title == "个人路径" and common_dir(line):
                continue
            add(path, number, title, in_tests)

    for path, number, text in grep(repo, IPV4, worktree, keep=keep, with_text=True):
        kind = classify_ipv4(text)
        if kind == "internal" and MARKER not in lines.of(path, number):
            add(path, number, "内部地址", True)
        elif kind in ("loopback", "other"):
            info.append((path, number, "其他地址"))
    for path, number in grep(repo, IPV6_LOCAL, worktree, keep=keep):
        if MARKER not in lines.of(path, number):
            add(path, number, "内部地址", True)
    info += [(p, n, "其他地址") for p, n in grep(repo, IPV6_LOOPBACK, worktree, keep=keep)]

    info += [(p, n, "邮箱") for p, n, t in grep(repo, EMAIL, worktree, keep=keep, with_text=True)
             if not email_is_noise(lines.of(p, n), t)]

    hits += [(n, 0, "不该入库的文件名") for n in file_names(repo, worktree) if (keep is None or keep(n)) and bad_file(n)]
    return hits, info


def report(title, rows, limit):
    print("【%s】%d 处，分布在 %d 个文件" % (title, len(rows), len({p for p, _, _ in rows})))
    for p, n, t in sorted(rows)[:limit]:
        print("  %s:%d [%s]" % (p, n, t))
    if len(rows) > limit:
        print("  ……其余 %d 处没有列出（加 --limit 可以多列）" % (len(rows) - limit))


def main(argv):
    parser = argparse.ArgumentParser(description="提交之前的扫描：只报位置，不报内容。")
    parser.add_argument("--all", action="store_true", help="扫全部被跟踪的文件，而不是只扫暂存区里的")
    parser.add_argument("--worktree", action="store_true",
                        help="扫工作区：被跟踪的文件按磁盘上的内容，加上没有入库也没有被忽略的文件")
    parser.add_argument("--limit", type=int, default=50, help="每一类最多列出多少处（缺省 50）")
    parser.add_argument("paths", nargs="*", help="只扫这些被跟踪的路径：文件，或目录（要写在 -- 之后）")
    args = parser.parse_args(argv[1:])

    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    repo = git(".", ["rev-parse", "--show-toplevel"])
    if repo is None:
        sys.stderr.write("这里不是 git 仓库\n")
        return 2
    repo = repo.strip()

    worktree = args.worktree
    if worktree:
        keep, scope = None, "工作区里的文件（含没有入库也没有被忽略的文件）"
    elif args.all or args.paths:
        if args.paths:
            wanted = {p.replace("\\", "/").rstrip("/") for p in args.paths}
            keep = lambda p: p in wanted or any(p.startswith(w + "/") for w in wanted)  # noqa: E731
            scope = "%d 个路径" % len(wanted)
        else:
            keep, scope = None, "全部被跟踪的文件"
        # 一个文件也没有扫到时不写「命中 0 处」：那会被读成仓库没有问题
        count = sum(1 for n in file_names(repo, False) if keep is None or keep(n))
        if not count:
            print("没有被跟踪的文件可扫：%s" % ("给出的路径里没有被跟踪的文件" if args.paths
                                              else "仓库里还没有被跟踪的文件（--all 只扫用 git add 放进暂存区的文件）"))
            return 0
        if not args.paths:
            scope = "全部被跟踪的文件，共 %d 个" % count
    else:
        staged = set(staged_names(repo))
        if not staged:
            print("暂存区里没有要提交的文件")
            return 0
        keep = lambda p: p in staged  # noqa: E731
        scope = "暂存区里的 %d 个文件" % len(staged)

    hits, info = scan(repo, keep, worktree)
    print("扫描范围：%s" % scope)
    for title in ORDER:
        rows = [r for r in hits if r[2] == title]
        if rows:
            report(title, rows, args.limit)
    for title in INFO_ORDER:
        rows = [r for r in info if r[2] == title]
        if rows:
            report(title + "（只列出，不算命中）", rows, args.limit)
    print("命中 %d 处" % len(hits))
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
