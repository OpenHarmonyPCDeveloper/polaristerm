#!/usr/bin/env node
/*
 * tools/embed-runner.js — 把 OHPCD Runner 原生二进制嵌进 HAP（hap bin 方案，API 24+）
 *
 * 干三件事（幂等）：
 *   1. 取已自签的 ohpcd-runner：缺省 ohpcd-runner/native/dist-native/ohos/ohpcd-runner.signed；
 *      没有这份文件、或 ohpcd-runner/native 源码指纹变了（记录在 dist-native/ohos/FINGERPRINT）、或带 --build 时，
 *      调 ohpcd-runner/native/scripts/build.sh ohos --sign 重新编译 + 自签。
 *      不每次重编的原因：自签每次产出的字节都不同，重编 = runner sha 变 = 构建脚本清 hvigor 缓存全量重打包
 *      （Go 工具链：环境变量 GOROOT/GOPATH/GOCACHE，或本目录下不入库的 embed-runner.local.json
 *        { "goroot": "...", "gopath": "...", "gocache": "..." }）；
 *      环境变量 OHPCD_RUNNER_BIN 可直接指定一份现成的。
 *      旁边没有 ohpcd-runner/native 源码目录时，程序取自 deps\runner.json 记录的发布包：压缩包放在缓存目录
 *      （OHPCD_CACHE_DIR，或 %LOCALAPPDATA%\ohpcd\cache\polaristerm）里记录的位置，不在时按记录的地址下载，
 *      两处都只认记录的 SHA-256。发布包里的程序没有代码签名，只在 OHPCD_RUNNER_ALLOW_UNSIGNED=1 时嵌入。
 *   2. 拷进 hap/ohos_hap/electron/libs/arm64-v8a/ohpcd-runner/ohpcd-runner（内容变了才拷），
 *      并把 sha256 写到 hap/ohos_hap/electron/.runner.sha（构建脚本据此决定要不要清 hvigor 缓存）。
 *   3. 校验声明：electron/src/main/module.json5 的 executableBinaryPaths、
 *      electron/build-profile.json5 **顶层** buildOption 里的 nativeLib.collectAllLibs。
 *
 * 运行：node tools/embed-runner.js [--build] [--check]
 *   --check  不编译、不拷，核对三件事（任何一件不对就失败，退出码 1）：
 *            libs 下的内嵌文件是不是当前的构建产物、.runner.sha 记的散列对不对、构建产物对不对得上当前源码
 *            （dist-native/ohos/FINGERPRINT）。结论 fresh = 全部对得上；stale-source = 前两件对得上、
 *            但源码变了（退出码 2），再跑一次不带参数的 embed-runner.js 重新编译。
 * 构建脚本里这一步失败必须硬停：module.json5 声明了 executableBinaryPaths 而实体不在 libs/ 下，
 * hvigor 在 PreBuild 就报 `Invalid executableBinaryPaths-path ... Not Found`。
 */
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const aiRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(aiRoot, '..');
const nativeDir = path.join(repoRoot, 'ohpcd-runner', 'native');
const REL = 'libs/arm64-v8a/ohpcd-runner/ohpcd-runner';
const moduleDir = path.join(aiRoot, 'hap', 'ohos_hap', 'electron');
const dest = path.join(moduleDir, 'libs', 'arm64-v8a', 'ohpcd-runner', 'ohpcd-runner');
const shaMarker = path.join(moduleDir, '.runner.sha');
const runnerManifest = path.join(aiRoot, 'deps', 'runner.json');
const cacheRoot = () => process.env.OHPCD_CACHE_DIR || path.join(process.env.LOCALAPPDATA || '', 'ohpcd', 'cache', 'polaristerm');
const log = (...a) => console.log('[embed]', ...a);
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const isElf = (f) => {
  const fd = fs.openSync(f, 'r');
  const b = Buffer.alloc(20);
  try { fs.readSync(fd, b, 0, 20, 0); } finally { fs.closeSync(fd); }
  return b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46 && b[4] === 2 && b[5] === 1 /* little endian */ && b[18] === 0xb7 && b[19] === 0x00 /* e_machine = EM_AARCH64(183) */;
};

/* 自签产物比原文件多一个 .permission / 签名节：拿同目录的未签名件对比长度，确认拿到的是签过名的 */
const looksSigned = (signed) => {
  const plain = path.join(path.dirname(signed), 'ohpcd-runner');
  if (path.basename(signed) !== 'ohpcd-runner.signed' || !fs.existsSync(plain)) return true;
  return fs.statSync(signed).size !== fs.statSync(plain).size;
};

function goEnv() {
  const env = {};
  for (const k of ['goroot', 'gopath', 'gocache']) {
    const up = k.toUpperCase();
    if (process.env[up]) env[up] = process.env[up];
  }
  const local = path.join(__dirname, 'embed-runner.local.json');
  if (fs.existsSync(local)) {
    try {
      const j = JSON.parse(fs.readFileSync(local, 'utf8'));
      for (const k of ['goroot', 'gopath', 'gocache']) if (j[k] && !env[k.toUpperCase()]) env[k.toUpperCase()] = j[k];
    } catch (e) { throw new Error(`embed-runner.local.json 不是合法 JSON：${e.message}`); }
  }
  if (!env.GOROOT && !spawnSync('go', ['version'], { encoding: 'utf8' }).status) return process.env;
  if (!env.GOROOT) throw new Error('找不到 Go 工具链：设 GOROOT（或写 tools/embed-runner.local.json），或用 OHPCD_RUNNER_BIN 指定现成的二进制');
  const goBin = path.join(env.GOROOT, 'bin', process.platform === 'win32' ? 'go.exe' : 'go');
  if (!fs.existsSync(goBin)) throw new Error(`GOROOT 下没有 go：${goBin}`);
  return { ...process.env, ...env, PATH: `${path.dirname(goBin)}${path.delimiter}${process.env.PATH || ''}` };
}

function buildSigned() {
  const candidates = [
    process.env.SHELL && process.env.SHELL.toLowerCase().includes('git') ? process.env.SHELL : null,
    'C:/Program Files/Git/bin/bash.exe', 'C:/Program Files/Git/usr/bin/bash.exe',
  ].filter(Boolean);
  let bash = candidates.find((c) => fs.existsSync(c));
  if (!bash) bash = 'bash';
  log('编译 + 自签 ohpcd-runner（scripts/build.sh ohos --sign）…');
  const r = spawnSync(bash, [path.join(nativeDir, 'scripts', 'build.sh'), 'ohos', '--sign'],
    { cwd: nativeDir, env: goEnv(), encoding: 'utf8', timeout: 15 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  if (r.status !== 0) throw new Error(`build.sh 失败（${r.status}）：${out.slice(-1500)}`);
  log(out.trim().split('\n').filter((l) => /version=|大小|success/.test(l)).join(' | '));
}

const git = (args) => {
  const r = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : '';
};

/* ohpcd-runner/native 的源码指纹：按内容算——被跟踪的文件取工作区当前内容（含未提交改动），加上没被忽略的新文件；
 * 构建产物目录 dist-native 不算。以前按「最后一次改动它的提交 + git status 的输出行」算：同一个文件改两次而状态行不变时
 * 指纹不变，会漏掉重编（2026-12-09 实际发生过，--check 还报了 unchanged）。 */
function sourceFingerprint() {
  let files = git(['ls-files', '-z', '--', 'ohpcd-runner/native']).split('\0')
    .concat(git(['ls-files', '-z', '--others', '--exclude-standard', '--', 'ohpcd-runner/native']).split('\0'))
    .filter(Boolean);
  if (files.length === 0) {
    /* 不在 git 仓库里（例如导出的副本）：退回按目录遍历 */
    files = [];
    const walk = (d) => {
      for (const n of fs.readdirSync(d)) {
        const p = path.join(d, n);
        if (n === 'dist-native' || n === '.git') continue;
        if (fs.statSync(p).isDirectory()) walk(p);
        else files.push(path.relative(repoRoot, p).split(path.sep).join('/'));
      }
    };
    walk(nativeDir);
  }
  const h = crypto.createHash('sha256');
  for (const rel of [...new Set(files)].sort()) {
    const f = path.join(repoRoot, rel);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) continue; /* 删掉了还没提交的文件不算 */
    h.update(rel).update('\0').update(fs.readFileSync(f)).update('\0');
  }
  return h.digest('hex').slice(0, 16);
}

/* 构建记录（dist-native/ohos/FINGERPRINT）：源码指纹、构建时的仓库提交、构建时间。
 * 旧版脚本在这里写的是一行文本，读不出 fingerprint 字段就按过期处理（会重编一次）。 */
const readBuildRecord = (fpFile) => {
  if (!fs.existsSync(fpFile)) return null;
  try {
    const j = JSON.parse(fs.readFileSync(fpFile, 'utf8'));
    return typeof j.fingerprint === 'string' ? j : null;
  } catch (e) { return null; }
};

/* 发布包（deps\runner.json）：旁边没有 ohpcd-runner/native 源码目录时，程序从这里来。 */
const tarMember = (buf, name) => {
  for (let off = 0; off + 512 <= buf.length && buf[off] !== 0;) {
    const str = (i, n) => buf.toString('utf8', off + i, off + i + n).replace(/\0[\s\S]*$/, '');
    const file = str(345, 155) ? `${str(345, 155)}/${str(0, 100)}` : str(0, 100);
    const size = parseInt(str(124, 12).trim() || '0', 8);
    if (file === name && (buf[off + 156] === 0x30 || buf[off + 156] === 0)) return buf.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`发布包里没有 ${name}`);
};

function downloadRelease(url, part) {
  const curl = process.platform === 'win32' ? 'curl.exe' : 'curl';
  let last = 1;
  for (let attempt = 1; attempt <= 10; attempt++) {
    const have = fs.existsSync(part) ? fs.statSync(part).size : 0;
    log(`下载 ${path.basename(part)}，第 ${attempt} 次，从第 ${have} 字节起`);
    const r = spawnSync(curl, ['-sS', '-f', '-L', '-C', '-', '--connect-timeout', '15', '-o', part, url], { encoding: 'utf8' });
    last = r.status;
    if (r.status === 0) return 0;
    if (r.status === 22) throw new Error(`服务器对 ${url} 返回错误`);
    if (r.status === 33) fs.rmSync(part, { force: true }); /* 服务器不接受断点续传：从头再下 */
  }
  return last;
}

function obtainFromRelease(checkOnly) {
  const m = JSON.parse(fs.readFileSync(runnerManifest, 'utf8'));
  for (const k of ['version', 'archive', 'sha256', 'cache', 'member', 'member_sha256']) {
    if (typeof m[k] !== 'string') throw new Error(`deps/runner.json 缺少 ${k}`);
  }
  if (typeof m.size !== 'number') throw new Error('deps/runner.json 缺少 size');
  if (!checkOnly && process.argv.includes('--build')) throw new Error('--build 编译的是源码，需要旁边的 ohpcd-runner/native 源码目录');
  const archive = path.join(cacheRoot(), ...m.cache.split('/'));
  const dir = path.dirname(archive);
  const program = path.join(dir, 'ohpcd-runner');
  if (!fs.existsSync(archive)) {
    if (!m.url) {
      throw new Error(`没有可用的 ohpcd-runner：OHPCD_RUNNER_BIN 没有指定文件，旁边没有 ohpcd-runner/native 源码目录，deps/runner.json 也没有记录下载地址。`
        + `把发布包 ${m.archive}（SHA-256 ${m.sha256.slice(0, 16)}）放到这里：${archive}`);
    }
    if (checkOnly) throw new Error(`缓存目录里没有 ohpcd-runner 的发布包：${archive}（不带 --check 运行一次会下载它）`);
    fs.mkdirSync(dir, { recursive: true });
    const last = downloadRelease(m.url, `${archive}.part`);
    const got = fs.existsSync(`${archive}.part`) ? fs.statSync(`${archive}.part`).size : -1;
    if (got !== m.size) {
      if (got < 0 || last !== 0) throw new Error(`下载没有完成：${archive}.part。再运行一次会接着下`);
      throw new Error(`下载地址上的文件有 ${got} 字节，deps/runner.json 记录的是 ${m.size} 字节：${m.url}`);
    }
    fs.renameSync(`${archive}.part`, archive);
  }
  if (sha256(archive) !== m.sha256) throw new Error(`缓存目录里的发布包与 deps/runner.json 记录的 SHA-256 不符：${archive}。删掉它再运行`);
  if (!(fs.existsSync(program) && sha256(program) === m.member_sha256)) {
    if (checkOnly) throw new Error(`发布包在缓存目录里，程序还没有取出来：不带 --check 运行一次`);
    const plain = zlib.gunzipSync(fs.readFileSync(archive));
    const member = tarMember(plain, m.member);
    if (crypto.createHash('sha256').update(member).digest('hex') !== m.member_sha256) throw new Error(`发布包里的 ${m.member} 与 deps/runner.json 记录的 SHA-256 不符`);
    fs.writeFileSync(program, member);
    fs.writeFileSync(path.join(dir, 'VERSION'), tarMember(plain, `${path.posix.dirname(m.member)}/VERSION`));
  }
  if (m.signed === false && process.env.OHPCD_RUNNER_ALLOW_UNSIGNED !== '1') {
    throw new Error(`发布包 ${m.version} 里的 ohpcd-runner 没有代码签名，装进应用包后设备上不会运行。`
      + '只做打包检查时，设 OHPCD_RUNNER_ALLOW_UNSIGNED=1 嵌入它；要在设备上运行，用 OHPCD_RUNNER_BIN 指定签过名的程序，'
      + '或在旁边的 ohpcd-runner 里用 scripts/build.sh ohos --sign 编译。');
  }
  return { src: program, upToDate: true, rec: null };
}

/* 返回 { src, upToDate, rec }：upToDate = 构建产物对得上当前源码 */
function obtain(checkOnly) {
  if (process.env.OHPCD_RUNNER_BIN) {
    if (!fs.existsSync(process.env.OHPCD_RUNNER_BIN)) throw new Error(`OHPCD_RUNNER_BIN 不存在：${process.env.OHPCD_RUNNER_BIN}`);
    return { src: process.env.OHPCD_RUNNER_BIN, upToDate: true, rec: null }; /* 指定了现成的二进制：不比对源码 */
  }
  if (!fs.existsSync(nativeDir)) return obtainFromRelease(checkOnly);
  const signed = path.join(nativeDir, 'dist-native', 'ohos', 'ohpcd-runner.signed');
  const fpFile = path.join(path.dirname(signed), 'FINGERPRINT');
  const fp = sourceFingerprint();
  const rec = readBuildRecord(fpFile);
  const upToDate = rec !== null && rec.fingerprint === fp && fs.existsSync(signed);
  if (!checkOnly && (process.argv.includes('--build') || !upToDate)) {
    if (!process.argv.includes('--build') && rec !== null) log('ohpcd-runner/native 源码有变化，重新编译');
    buildSigned();
    const record = { fingerprint: fp, head: git(['rev-parse', 'HEAD']).trim(), built_at: new Date().toISOString() };
    fs.writeFileSync(fpFile, JSON.stringify(record) + '\n');
    return { src: signed, upToDate: true, rec: record };
  }
  if (!fs.existsSync(signed)) throw new Error(`没有已自签的 ohpcd-runner：${path.relative(repoRoot, signed)}（加 --build 现编）`);
  if (!looksSigned(signed)) throw new Error(`${signed} 看起来没签过名（与未签名件等长）——hap bin 没有代码签名装机后不会执行`);
  return { src: signed, upToDate, rec };
}

function validateDeclarations() {
  const mjPath = path.join(moduleDir, 'src', 'main', 'module.json5');
  const mj = fs.readFileSync(mjPath, 'utf8');
  if (!mj.includes(REL)) throw new Error(`module.json5 的 executableBinaryPaths 缺条目：${REL}`);
  const i = mj.indexOf('"executableBinaryPaths"');
  if (i < 0 || mj.indexOf(REL) < i || mj.indexOf(REL) > mj.indexOf(']', i)) {
    throw new Error('module.json5：ohpcd-runner 的路径必须在 executableBinaryPaths 数组里');
  }
  const bp = fs.readFileSync(path.join(moduleDir, 'build-profile.json5'), 'utf8');
  const top = bp.indexOf('"buildOptionSet"');
  const m = /"collectAllLibs"\s*:\s*true/.exec(bp);
  if (!m || (top >= 0 && m.index > top)) {
    throw new Error('build-profile.json5 缺**顶层** buildOption.nativeLib.collectAllLibs（写在 buildOptionSet 里会被默认构建静默跳过，bin 不进包）');
  }
  /* 打包时的 strip 会把 bin 的 .permission 节和代码签名一起剥掉。文档的 strip:true + exclude:["ohpcd-runner"]
   * 在这版 hvigor 上实测不生效（exclude 是 glob；写 "ohpcd-runner/**" 也照样被 strip）。能用的写法是反过来：
   * strip:false + exclude 列出**要** strip 的文件（只有 .so）。2026-12-02 真机验证：这样打包后 runner 字节与
   * 预签名件完全一致、.so 照常被 strip。顶层 + release 构建集都要有（strip 任务读当前构建集里的 debugSymbol）。 */
  const keep = (bp.match(/"strip"\s*:\s*false,\s*"exclude"\s*:\s*\["\*\*\/\*\.so\*"\]/g) || []).length;
  const releaseAt = bp.indexOf('"name": "release"');
  if (keep < 2 || (releaseAt >= 0 && !/"strip"\s*:\s*false,\s*"exclude"\s*:\s*\["\*\*\/\*\.so\*"\]/.test(bp.slice(releaseAt)))) {
    throw new Error('build-profile.json5：nativeLib.debugSymbol 必须是 { "strip": false, "exclude": ["**/*.so*"] }，顶层 buildOption 与 release 构建集里都要有——否则打包 strip 会剥掉内嵌 bin 的签名');
  }
  /* release 构建集必须关闭 ets 混淆：开着时 Electron 引擎在 web_engine 里的 ets 胶水被改名，发布包启动即崩
   *（2026-12-02 真机：TypeError "k40 is not callable"）。 */
  if (releaseAt >= 0) {
    const rel = bp.slice(releaseAt);
    const obf = rel.indexOf('"obfuscation"');
    const en = rel.indexOf('"enable"');
    if (obf < 0 || en < 0 || !/"enable"\s*:\s*false/.test(rel.slice(en, en + 40))) {
      throw new Error('build-profile.json5：release 构建集的 arkOptions.obfuscation.ruleOptions.enable 必须为 false（混淆会改坏 Electron 引擎的 ets 胶水，发布包启动即崩）');
    }
  }
  log('声明校验 ✓（executableBinaryPaths + collectAllLibs + strip 只对 .so + release 关混淆）');
}

try {
  const checkOnly = process.argv.includes('--check');
  const { src, upToDate, rec } = obtain(checkOnly);
  const sha = sha256(src);
  if (!isElf(src)) throw new Error('不是 aarch64 ELF：' + src);
  let state;
  if (checkOnly) {
    const embedSha = fs.existsSync(dest) ? sha256(dest) : '';
    if (!embedSha) throw new Error(`libs 下没有 ohpcd-runner（先跑 node tools/embed-runner.js --build）：${path.relative(aiRoot, dest)}`);
    if (embedSha !== sha) throw new Error(`libs 下的 ohpcd-runner 不是当前的构建产物（内嵌 ${embedSha.slice(0, 12)}，构建产物 ${sha.slice(0, 12)}）：再跑一次 node tools/embed-runner.js`);
    const marker = fs.existsSync(shaMarker) ? fs.readFileSync(shaMarker, 'utf8').trim() : '';
    if (marker !== sha) throw new Error(`.runner.sha（${marker ? marker.slice(0, 12) : '空'}）与内嵌文件（${sha.slice(0, 12)}）不一致：再跑一次 node tools/embed-runner.js`);
    state = upToDate ? 'fresh' : 'stale-source';
  } else {
    state = 'unchanged';
    const prev = fs.existsSync(shaMarker) ? fs.readFileSync(shaMarker, 'utf8').trim() : '';
    if (prev !== sha || !fs.existsSync(dest) || sha256(dest) !== sha) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.rmSync(dest, { force: true, maxRetries: 20, retryDelay: 150 });
      fs.copyFileSync(src, dest);
      fs.writeFileSync(shaMarker, sha + '\n');
      state = 'updated';
    }
  }
  validateDeclarations();
  const version = path.join(path.dirname(src), 'VERSION');
  const built = rec && rec.built_at ? `，构建于 ${rec.built_at}${rec.head ? '，提交 ' + rec.head.slice(0, 8) : ''}` : '';
  log(`${state} ${sha.slice(0, 12)}${fs.existsSync(version) ? ' ' + fs.readFileSync(version, 'utf8').trim() : ''} → ${path.relative(aiRoot, dest)} (${(fs.statSync(dest).size / 1048576).toFixed(1)} MB)${built}`);
  if (checkOnly && !upToDate) {
    console.error('EMBED_RUNNER_STALE 源码有变化，构建产物是旧的：跑 node tools/embed-runner.js 重新编译');
    process.exit(2);
  }
} catch (e) {
  console.error('EMBED_RUNNER_FAIL', e.message);
  process.exit(1);
}
