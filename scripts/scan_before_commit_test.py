# -*- coding: utf-8 -*-
"""扫描脚本的检查用例：在一个临时的 git 仓库里放进各种写法的文件，核对脚本报出什么。

运行：python scripts/scan_before_commit_test.py
"""
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "scan_before_commit.py")
sys.path.insert(0, HERE)
import scan_before_commit as scanner  # noqa: E402

RUN = [sys.executable, "-I", "-X", "utf8", SCRIPT]


def run_git(repo, *args):
    subprocess.run(["git", "-c", "core.quotepath=false"] + list(args), cwd=repo, check=True,
                   capture_output=True)


def run_scan(repo, *args):
    proc = subprocess.run(RUN + list(args), cwd=repo, capture_output=True)
    return proc.returncode, proc.stdout.decode("utf-8")


class ScanTest(unittest.TestCase):

    def setUp(self):
        self.repo = tempfile.mkdtemp(prefix="scan-test-")
        run_git(self.repo, "init", "-q")
        run_git(self.repo, "config", "user.email", "nobody@example.invalid")
        run_git(self.repo, "config", "user.name", "nobody")
        # 假的凭据形态拆成两段拼起来写：这个文件自己也是仓库里的文件，不能让扫描脚本把它报出来
        key_header = "-----BEGIN " + "PRIVATE KEY-----"
        url_with_secret = "mysql://user:" + "secretword@example.com/db"
        doc_password = "登录的密码" + " `wxyz1234`"
        unquoted_key = "API_" + "KEY=abcdefghijklmnopqrst\n"
        self.files = {
            # 凭据
            "key.txt": "not a key\n" + key_header + "\n",
            "url.txt": "mysql://user:pw@db.invalid/x\n" + url_with_secret + "\n",
            # 一行里相邻的两个取值不是带账号口令的地址
            "seed.json": '{"home":"https://example.org","contact":"u:p@example.org"}\n',
            # 令牌或密钥赋值
            "token.txt": 'token = "abcdefghijklmnopqrst"\n'
                         'token = "abcdefghijklmnopqrst"  # scan-allow\n'
                         'token = "abc"\n',
            "secret.cfg": unquoted_key,
            "notes.md": "token=abcdefghijklmnopqrst\n",
            # 口令或密码赋值
            "settings.env": "PASSWORD=abc12345\n",
            "code.py": "password = None\n",
            "tests/c_test.py": 'password = "hunter2hunter"\n',
            "tests/e2e/a.py": 'password = "hunter2hunter"  # scan-allow\n',
            # 文档里的口令
            "README.md": doc_password + "\n" + doc_password + "  # scan-allow\n密码：见系统设置\n",
            # 内部地址
            "addr.txt": "192.168.5.5\n10.1.2.3\n127.0.0.1\n203.0.113.9\n1.2.3.4\n"
                        "192.168.5.6  # scan-allow\nfe80::1\n::1\n2001:db8::1\n",
            "tests/e2e/addr.txt": "192.168.1.1\n127.0.0.1\n",
            # 个人路径
            "paths.txt": "C:\\Users\\zhangsan\\x\n/home/runner/work/x\n"
                         "C:/Users/lisi/y  # scan-allow\n/storage/Users/currentUser/a\n",
            # 不该入库的文件名
            "CICD.pem": "x\n",
            "cert.p12": "x\n",
            "driver.node": "x\n",
            "HarmonyOS_Sans_Bold.ttf": "x\n",
            "font.ttf": "x\n",
            ".env": "A=1\n",
            "secrets.env": "A=1\n",
            ".env.production": "A=1\n",
            ".env.example": "A=1\n",
            "backup.zip": "x\n",
            "build.log": "x\n",
            "id_rsa_github": "x\n",
            # 都不算
            "fdir.txt": "fdir: 6.5.0(picomatch@4.0.5)\n",
        }
        for name, text in self.files.items():
            write(self.repo, name, text)
        run_git(self.repo, "add", "--", *self.files)
        self.hits = [
            ("key.txt", 2, "凭据"),
            ("url.txt", 2, "凭据"),
            ("token.txt", 1, "令牌或密钥赋值"),
            ("secret.cfg", 1, "令牌或密钥赋值"),
            ("settings.env", 1, "口令或密码赋值"),
            ("README.md", 1, "文档里的口令"),
            ("README.md", 2, "文档里的口令"),
            ("addr.txt", 1, "内部地址"),
            ("addr.txt", 2, "内部地址"),
            ("addr.txt", 7, "内部地址"),
            ("paths.txt", 1, "个人路径"),
            ("CICD.pem", 0, "不该入库的文件名"),
            ("cert.p12", 0, "不该入库的文件名"),
            ("driver.node", 0, "不该入库的文件名"),
            ("HarmonyOS_Sans_Bold.ttf", 0, "不该入库的文件名"),
            (".env", 0, "不该入库的文件名"),
            ("secrets.env", 0, "不该入库的文件名"),
            (".env.production", 0, "不该入库的文件名"),
            ("backup.zip", 0, "不该入库的文件名"),
            ("build.log", 0, "不该入库的文件名"),
            ("id_rsa_github", 0, "不该入库的文件名"),
        ]
        self.listed = [
            ("tests/c_test.py", 1, "测试文件里的示例"),
            ("tests/e2e/addr.txt", 1, "测试文件里的示例"),
            ("tests/e2e/addr.txt", 2, "其他地址"),
            ("addr.txt", 3, "其他地址"),
            ("addr.txt", 5, "其他地址"),
            ("addr.txt", 8, "其他地址"),
            ("url.txt", 1, "邮箱"),
            ("url.txt", 2, "邮箱"),
            ("seed.json", 1, "邮箱"),
        ]

    def scan_all(self):
        found, info = scanner.scan(self.repo, None)
        return sorted((p, n, t) for p, n, t in found), sorted((p, n, t) for p, n, t in info)

    def test_without_a_commit(self):
        # 仓库还没有提交：只读暂存区，每一类都报得出命中
        found, info = self.scan_all()
        self.assertEqual(found, sorted(self.hits))
        self.assertEqual(info, sorted(self.listed))

    def test_credentials(self):
        found, _ = self.scan_all()
        self.assertIn(("key.txt", 2, "凭据"), found)
        self.assertIn(("url.txt", 2, "凭据"), found)
        self.assertNotIn(("key.txt", 1, "凭据"), found)      # 不是私钥的开头
        self.assertNotIn(("url.txt", 1, "凭据"), found)      # 主机是占位的示例地址
        self.assertNotIn(("seed.json", 1, "凭据"), found)    # 相邻的两个取值被引号分开，不是带账号口令的地址

    def test_secret_assignment(self):
        found, _ = self.scan_all()
        self.assertIn(("token.txt", 1, "令牌或密钥赋值"), found)
        self.assertIn(("secret.cfg", 1, "令牌或密钥赋值"), found)      # 配置类的文件里不带引号的写法
        self.assertNotIn(("token.txt", 2, "令牌或密钥赋值"), found)    # 同一行有 scan-allow
        self.assertNotIn(("token.txt", 3, "令牌或密钥赋值"), found)    # 取值太短
        self.assertNotIn(("notes.md", 1, "令牌或密钥赋值"), found)     # 不带引号的写法只在配置类的文件里算

    def test_password_assignment(self):
        found, info = self.scan_all()
        self.assertIn(("settings.env", 1, "口令或密码赋值"), found)
        self.assertNotIn(("code.py", 1, "口令或密码赋值"), found)
        self.assertNotIn(("tests/c_test.py", 1, "口令或密码赋值"), found)   # 测试文件里只列出
        self.assertIn(("tests/c_test.py", 1, "测试文件里的示例"), info)
        self.assertNotIn(("tests/e2e/a.py", 1, "测试文件里的示例"), info)   # 同一行有 scan-allow

    def test_password_in_document(self):
        found, _ = self.scan_all()
        self.assertIn(("README.md", 1, "文档里的口令"), found)
        self.assertIn(("README.md", 2, "文档里的口令"), found)      # scan-allow 不能跳过这一类
        self.assertNotIn(("README.md", 3, "文档里的口令"), found)   # 没有用反引号括起来的口令

    def test_internal_address(self):
        found, info = self.scan_all()
        for number in (1, 2, 7):                                # 私有网段、链路本地地址
            self.assertIn(("addr.txt", number, "内部地址"), found)
        for number in (3, 4, 6, 8, 9):                          # 回环地址、文档专用的示例网段、带 scan-allow 的一行
            self.assertNotIn(("addr.txt", number, "内部地址"), found)
        for number in (3, 8):                                   # 回环地址只列出
            self.assertIn(("addr.txt", number, "其他地址"), info)
        self.assertNotIn(("tests/e2e/addr.txt", 1, "内部地址"), found)   # 测试文件里只列出
        self.assertIn(("tests/e2e/addr.txt", 1, "测试文件里的示例"), info)
        self.assertIn(("tests/e2e/addr.txt", 2, "其他地址"), info)

    def test_personal_path(self):
        found, _ = self.scan_all()
        self.assertIn(("paths.txt", 1, "个人路径"), found)
        self.assertNotIn(("paths.txt", 2, "个人路径"), found)    # 系统账号的目录
        self.assertNotIn(("paths.txt", 3, "个人路径"), found)    # 同一行有 scan-allow
        self.assertNotIn(("paths.txt", 4, "个人路径"), found)    # 公共目录

    def test_bad_file_name(self):
        found, _ = self.scan_all()
        for name in ("CICD.pem", "cert.p12", "driver.node", "HarmonyOS_Sans_Bold.ttf", ".env", "secrets.env",
                     ".env.production", "backup.zip", "build.log", "id_rsa_github"):
            self.assertIn((name, 0, "不该入库的文件名"), found)
        self.assertNotIn(("font.ttf", 0, "不该入库的文件名"), found)   # 别的字体文件不算
        self.assertNotIn((".env.example", 0, "不该入库的文件名"), found)   # 只有占位写法的模板不算

    def test_staged_scan_and_output(self):
        # 命令行：只扫暂存区里的文件；退出码是 1；输出里只有位置，没有取值
        code, out = run_scan(self.repo)
        self.assertEqual(code, 1)
        self.assertIn("扫描范围：暂存区里的 %d 个文件" % len(self.files), out)
        self.assertIn("key.txt:2 [凭据]", out)
        self.assertIn("命中 %d 处" % len(self.hits), out)
        for value in ("abcdefghijklmnopqrst", "hunter2hunter", "abc12345", "secretword", "wxyz1234", "zhangsan",
                      "192.168.5.5", "127.0.0.1", "BEGIN PRIVATE"):
            self.assertNotIn(value, out)

    def test_only_given_paths(self):
        code, out = run_scan(self.repo, "--", "fdir.txt", "code.py", "notes.md")
        self.assertEqual(code, 0)
        self.assertIn("命中 0 处", out)
        code, out = run_scan(self.repo, "--", "tests")
        self.assertEqual(code, 0)
        self.assertIn("命中 0 处", out)
        self.assertIn("tests/c_test.py:1 [测试文件里的示例]", out)

    def test_nothing_tracked(self):
        # 暂存区里一个文件也没有：--all 不写「命中 0 处」，而是说明没有被跟踪的文件
        empty = tempfile.mkdtemp(prefix="scan-test-empty-")
        run_git(empty, "init", "-q")
        code, out = run_scan(empty, "--all")
        self.assertEqual(code, 0)
        self.assertIn("没有被跟踪的文件可扫", out)
        self.assertNotIn("命中 0 处", out)
        code, out = run_scan(empty, "--", "src")
        self.assertEqual((code, "给出的路径里没有被跟踪的文件" in out), (0, True))

    def test_with_a_commit(self):
        run_git(self.repo, "commit", "-q", "-m", "x")
        code, out = run_scan(self.repo)
        self.assertEqual((code, "暂存区里没有要提交的文件" in out), (0, True))
        code, out = run_scan(self.repo, "--all")
        self.assertEqual(code, 1)
        self.assertIn("扫描范围：全部被跟踪的文件", out)
        self.assertIn("命中 %d 处" % len(self.hits), out)
        write(self.repo, "notes.md", "token=abcdefghijklmnopqrst\n192.168.7.7\n")
        run_git(self.repo, "add", "--", "notes.md")
        code, out = run_scan(self.repo)
        self.assertEqual(code, 1)
        self.assertIn("notes.md:2 [内部地址]", out)
        self.assertNotIn("key.txt", out)

    def test_worktree_scan(self):
        # 文件还没有放进暂存区：只有 --worktree 能扫到
        run_git(self.repo, "commit", "-q", "-m", "x")
        write(self.repo, "wt/new.txt", "192.168.9.9\n")
        write(self.repo, "driver.node", "changed on disk\n")
        write(self.repo, "debug.log", "192.168.9.9\n")
        write(self.repo, ".gitignore", "*.log\n")
        code, out = run_scan(self.repo, "--all")
        self.assertEqual(code, 1)
        self.assertNotIn("wt/new.txt", out)
        code, out = run_scan(self.repo, "--worktree")
        self.assertEqual(code, 1)
        self.assertIn("扫描范围：工作区里的文件", out)
        self.assertIn("wt/new.txt:1 [内部地址]", out)
        self.assertIn("命中 %d 处" % (len(self.hits) + 1), out)   # 被忽略的 debug.log 不扫
        self.assertNotIn("debug.log", out)


def write(repo, name, text):
    path = os.path.join(repo, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


if __name__ == "__main__":
    unittest.main()
