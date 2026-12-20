"""核对 HAP 内容（zip）：runner ELF 是否在包里、字节是否与预签名件一致、module.json 是否声明、
主进程包是否含 runnerHost，以及——最关键的——打包后 runner 的代码签名还在不在。

用法：python tools/hap_check_runner.py <hap> <预签名的 ohpcd-runner>
退出码 0 = 全部通过；1 = 有问题；2 = 用法不对（构建脚本据此中止，不装机）。
签名检查用 DevEco 自带的 binary-sign-tool display-sign（自动探测安装目录）。

没有哪一项是「跳过也算通过」：
  - 找不到签名工具 → 不通过（以前只打一行警告）；
  - 有没有签名看工具的正面结论（“code signature is <类别>”），不是「没出现失败字样」——
    工具对没有签名的 ELF 同样打印 display-sign success 并以 0 退出；
  - 工具自己出错（非 0 退出、display-sign failed、没有给出结论行）→ 不通过；
  - 预签名件路径必填、文件必须存在，否则字节比对没法做。

实验用的一个开关：环境变量 OHPCD_RUNNER_ALLOW_UNSIGNED=1 时，「必须有代码签名」这一条降为告警，
其余各项照常检查。2026-12-10 用它出「内嵌 Runner 不签名、只带权限节」的实验包，验证正式模式的包在
当前系统上能不能运行这样的 Runner（结果决定出包时还要不要给 Runner 签名）。正式出包不要设置它。
"""
import hashlib
import os
import re
import subprocess
import sys
import tempfile
import zipfile

REL = "libs/arm64-v8a/ohpcd-runner/ohpcd-runner"

# 工具对合法 ELF 给出的结论行；未签名时这一行写的是 “code signature is not found”
SIGNATURE_KIND = re.compile(r"code signature is (?!not found)\S+")


def deveco_sign_tool():
    """与两个构建脚本探测同一组安装位置（含按用户安装的那一处）。"""
    local = os.environ.get("LOCALAPPDATA")
    candidates = [os.environ.get("DEVECO_HOME"), "C:/Program Files/Huawei/DevEco Studio", "C:/DevEco Studio"]
    if local:
        candidates.append(os.path.join(local, "Huawei", "DevEco Studio"))
    for d in candidates:
        if not d:
            continue
        jar = os.path.join(d, "sdk", "default", "openharmony", "toolchains", "lib", "binary-sign-tool.jar")
        java = os.path.join(d, "jbr", "bin", "java.exe")
        if os.path.exists(jar) and os.path.exists(java):
            return java, jar
    return None


def check_signature(data: bytes) -> bool:
    """包里的 runner 字节有没有代码签名。返回是否通过；原因打印出来。"""
    tool = deveco_sign_tool()
    if not tool:
        print("FAIL binary-sign-tool not found (DevEco Studio); signature check cannot pass")
        return False
    with tempfile.TemporaryDirectory() as td:
        f = os.path.join(td, "ohpcd-runner")
        with open(f, "wb") as fh:
            fh.write(data)
        try:
            r = subprocess.run([tool[0], "-jar", tool[1], "display-sign", "-inFile", f],
                               capture_output=True, text=True, timeout=120, encoding="utf-8", errors="replace")
        except (OSError, subprocess.SubprocessError) as e:
            print(f"FAIL binary-sign-tool could not run: {e}")
            return False
    out = (r.stdout or "") + (r.stderr or "")
    if r.returncode != 0 or "display-sign failed" in out or "code signature is" not in out:
        print(f"FAIL binary-sign-tool gave no verdict (exit={r.returncode}); treat as not verified, not as signed")
        for line in out.splitlines()[-6:]:
            if line.strip():
                print("    tool>", line.strip()[:200])
        return False
    kind = SIGNATURE_KIND.search(out)
    has_perm = "permission is not found" not in out
    # .permission 节是可选的（参考实现 GitNext 的 git 也没有）；必须有的是代码签名
    print(f"sign: permission={'found' if has_perm else 'none(optional)'} "
          f"signature={kind.group(0) if kind else 'NOT FOUND'}")
    if not kind:
        if os.environ.get("OHPCD_RUNNER_ALLOW_UNSIGNED") == "1":
            print("WARN (experiment build) runner has no code signature; allowed because OHPCD_RUNNER_ALLOW_UNSIGNED=1")
            return True
        print("FAIL packaging stripped the runner's code signature "
              '(nativeLib.debugSymbol must be { "strip": false, "exclude": ["**/*.so*"] })')
        return False
    return True


def main() -> int:
    if len(sys.argv) < 3:
        print("usage: python tools/hap_check_runner.py <hap> <pre-signed ohpcd-runner>")
        return 2
    hap, presigned = sys.argv[1], sys.argv[2]
    if not os.path.isfile(presigned):
        print(f"FAIL pre-signed runner not found: {presigned} (byte comparison is mandatory)")
        return 1
    ok = True
    z = zipfile.ZipFile(hap)
    names = z.namelist()
    print("entries:", len(names))

    # 1) runner ELF 在包里
    hits = [n for n in names if n == REL]
    if not hits:
        print("FAIL runner ELF missing from HAP (collectAllLibs?)")
        print("RESULT FAIL")
        return 1
    data = z.read(REL)
    sha = hashlib.sha256(data).hexdigest()
    is_elf = data[:4] == b"\x7fELF"
    print(f"runner: {REL} {len(data)} bytes sha256={sha[:16]} elf={is_elf}")
    ok &= is_elf
    # 1b) 包里的字节必须与 libs 下预签名件完全一致（任何改动 = 签名失效）
    with open(presigned, "rb") as fh:
        want = hashlib.sha256(fh.read()).hexdigest()
    same = want == sha
    print(f"packaged == pre-signed: {same}")
    if not same:
        print("FAIL packaged runner differs from the pre-signed binary in electron/libs (stripped or re-signed by packaging)")
        ok = False

    # 2) 代码签名：打包 strip 会把它剥掉 → release 应用启动即被系统杀掉
    ok &= check_signature(data)

    # 3) module.json 声明
    declared = False
    for n in [n for n in names if n == "module.json"]:
        txt = z.read(n).decode("utf-8", "replace")
        m = re.search(r'"executableBinaryPaths"\s*:\s*\[[^\]]*\]', txt)
        print("module.json executableBinaryPaths:", m.group(0) if m else "(none)")
        declared = bool(m and REL in m.group(0))
    if not declared:
        print("FAIL module.json does not declare the runner in executableBinaryPaths")
        ok = False

    # 4) 主进程包里有宿主
    main = [n for n in names if n.endswith("resources/app/out/main/index.js")]
    has_host = any(b"runnerHost" in z.read(n) for n in main)
    print(f"main bundle has runnerHost: {has_host}")
    ok &= has_host

    print("RESULT", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
