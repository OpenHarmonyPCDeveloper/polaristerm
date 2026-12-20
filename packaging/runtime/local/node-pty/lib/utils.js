"use strict";
/**
 * Copyright (c) 2017, Daniel Imms (MIT License).
 * Copyright (c) 2018, Microsoft Corporation (MIT License).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.assign = assign;
exports.loadNativeModule = loadNativeModule;
function assign(target) {
    var sources = [];
    for (var _i = 1; _i < arguments.length; _i++) {
        sources[_i - 1] = arguments[_i];
    }
    sources.forEach(function (source) { return Object.keys(source).forEach(function (key) { return target[key] = source[key]; }); });
    return target;
}
function loadNativeModule(name) {
    // Check build, debug, and then prebuilds.
    var dirs = ['build/Release', 'build/Debug', "prebuilds/".concat(process.platform, "-").concat(process.arch)];
    // Check relative to the parent dir for unbundled and then the current dir for bundled
    var relative = ['..', '.'];
    var lastError;
    for (var _i = 0, dirs_1 = dirs; _i < dirs_1.length; _i++) {
        var d = dirs_1[_i];
        for (var _a = 0, relative_1 = relative; _a < relative_1.length; _a++) {
            var r = relative_1[_a];
            var dir = "".concat(r, "/").concat(d, "/");
            try {
                // [OHOS fix] dir 已带尾斜杠; resfile 挂载不容忍 '//' 双斜杠
                return { dir: dir, module: require("".concat(dir).concat(name, ".node")) };
            }
            catch (e) {
                lastError = e;
            }
        }
    }
    // [OHOS fix] resfile 挂载对 '.node' 后缀不可见 (安装解包/映射过滤)。
    // 原生库正规通道 libs/arm64-v8a 只收 '.so' 后缀且保证有执行映射,
    // 因此 HAP 打包时将 pty.node 复制为 libpty_node.so, 在此用 process.dlopen 手动加载。
    if (process.platform === 'openharmony' || process.platform === 'ohos') {
    // [OHOS] 相对路径 require 在 resfile 挂载上失败; 用 __dirname 绝对路径重试一遍
    if (process.platform === 'openharmony' || process.platform === 'ohos') {
        for (var _i3 = 0, dirs_2 = dirs; _i3 < dirs_2.length; _i3++) {
            var d2 = dirs_2[_i3];
            for (var _a2 = 0, relative_2 = relative; _a2 < relative_2.length; _a2++) {
                var r2 = relative_2[_a2];
                var absDir = __dirname + '/' + r2 + '/' + d2 + '/';
                try {
                    return { dir: absDir, module: require(absDir + name + '.node') };
                }
                catch (e3x) {
                    lastError = e3x;
                }
            }
        }
    }
    // [OHOS] 实测布局: 安装解压到 bundle/libs/arm64/ (注意是 arm64, 非 arm64-v8a)
    var libCandidates = [
        '/data/storage/el1/bundle/libs/arm64/libpty_' + name + '.so',
        '/data/storage/el1/bundle/libs/arm64-v8a/libpty_' + name + '.so',
        '/data/storage/el1/bundle/libs/libpty_' + name + '.so',
        '/data/storage/el1/bundle/electron/libs/arm64-v8a/libpty_' + name + '.so'
    ];
    // [OHOS] libelectron 的 napi_* 符号 RTLD_LOCAL 不可见, musl 不支持提升已加载库
    // 作用域 (NOLOAD|GLOBAL 实测无效), 改用 libnapi_bridge.so 桥接方案, 见循环内。
        for (var _b = 0, libCandidates_1 = libCandidates; _b < libCandidates_1.length; _b++) {
            var libPath = libCandidates_1[_b];
            try {
                var fs2 = require('fs');
                if (!fs2.existsSync(libPath)) throw new Error('not-found: ' + libPath);
                // [OHOS] libelectron.so 被 loader 以 RTLD_LOCAL 加载, 其导出的 napi_*
                // NAPI 符号不在后续 dlopen 的解析作用域内, musl 也不支持把已加载库
                // 提升作用域。方案: 先以 RTLD_GLOBAL 预载 libnapi_bridge.so (napi_*
                // 转发器, 运行时 dlsym 已加载的 libelectron 补齐实现), 使
                // libpty_pty.so 的 napi_* 重定位可解析。
                try {
                    var dlGlobal = (require('os').constants.dlopen || {}).RTLD_GLOBAL || 0x100;
                    var bridgePath = libPath.substring(0, libPath.lastIndexOf('/')) + '/libnapi_bridge.so';
                    var electronPath = libPath.substring(0, libPath.lastIndexOf('/')) + '/libelectron.so';
                    if (fs2.existsSync(bridgePath)) {
                        // [OHOS] binary probe: prove WHICH build actually ships on device
                        try {
                            var crypto2 = require('crypto');
                            var bb = fs2.readFileSync(bridgePath);
                            var pb = fs2.readFileSync(libPath);
                            var md5b = crypto2.createHash('md5').update(bb).digest('hex');
                            var v2marker = bb.indexOf(Buffer.from('resolved %d/%d')) >= 0 ? 'V2' : 'V1';
                            var ptyHasBridgeDep = pb.indexOf(Buffer.from('libnapi_bridge.so')) >= 0 ? 'has-bridge-dep' : 'NO-BRIDGE-DEP';
                            var ptyNeededAce = pb.indexOf(Buffer.from('libace_napi.z.so')) >= 0 ? 'HAS-ACE-DEP' : 'no-ace-dep';
                            fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'),
                                '[probe] bridge size=' + bb.length + ' md5=' + md5b + ' build=' + v2marker +
                                ' | pty size=' + pb.length + ' ' + ptyHasBridgeDep + ' ' + ptyNeededAce + '\n');
                        }
                        catch (_probe) {
                            try { fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'), '[probe-fail] ' + _probe.message + '\n'); } catch (_ig2) { }
                        }
                        // host hands the bridge the REAL libelectron path; C side
                        // reads ELECTRON_LIB_PATH in its constructor (setenv
                        // happens before dlopen, same thread, same environ).
                        process.env.ELECTRON_LIB_PATH = electronPath;
                        process.env.BRIDGE_LOG_PATH = require('path').join(require('os').tmpdir(), 'bridge-init.log');
                        process.dlopen({ exports: {} }, bridgePath, dlGlobal);
                        fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'),
                            '[bridge-loaded] ' + bridgePath + '\n');
                    }
                    else {
                        fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'),
                            '[bridge-missing] ' + bridgePath + '\n');
                    }
                }
                catch (_bridge) {
                    try {
                        fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'),
                            '[bridge-load-fail] ' + _bridge.message + '\n');
                    }
                    catch (_ignored) { }
                }
                var mod = { exports: {} };
                fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'),
                    '[dlopen-enter] ' + libPath + '\n');
                process.dlopen(mod, libPath);
                fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'),
                    '[dlopen-ok] ' + libPath + '\n');
                var reg = mod.exports && mod.exports.napi_register_module_v1 ? 'has-reg' : 'no-reg';
                fs2.appendFileSync(require('path').join(require('os').tmpdir(), 'pty-debug.log'),
                    '[load-return] ' + reg + ' dir=' + libPath.substring(0, libPath.lastIndexOf('/')) + '\n');
                return { dir: libPath.substring(0, libPath.lastIndexOf('/')) + '/', module: mod.exports };
            }
            catch (e) {
                lastError = e;
                // [OHOS debug] 把真实目录布局写进日志, 定位 native libs 运行时解压路径
                try {
                    var fs2 = require('fs');
                    var os2 = require('os');
                    var path2 = require('path');
                    var parent_1 = libPath.substring(0, libPath.lastIndexOf('/'));
                    var listing = 'n/a';
                    try { listing = fs2.readdirSync(parent_1).join(','); }
                    catch (e2) { listing = 'readdir-failed: ' + e2.message; }
                    var bundleRoot = parent_1.substring(0, parent_1.indexOf('/libs'));
                    var rootListing = 'n/a';
                    try { rootListing = fs2.readdirSync(bundleRoot).join(','); }
                    catch (e3) { rootListing = 'readdir-failed: ' + e3.message; }
                    var libsDir = bundleRoot + '/libs';
                    var libsListing = 'n/a';
                    try { libsListing = fs2.readdirSync(libsDir).join(','); }
                    catch (e4) { libsListing = 'readdir-failed: ' + e4.message; }
                    var libsLibelec = 'n/a';
                    try { libsLibelec = fs2.statSync(libsDir + '/libelectron.so').size + ' bytes'; }
                    catch (e5) { libsLibelec = 'stat-failed: ' + e5.message; }
                    var libsLibpty = 'n/a';
                    try { libsLibpty = fs2.statSync(libsDir + '/libpty_pty.so').size + ' bytes'; }
                    catch (e6) { libsLibpty = 'stat-failed: ' + e6.message; }
                    fs2.appendFileSync(path2.join(os2.tmpdir(), 'pty-debug.log'),
                        "[dlopen-fail] ".concat(libPath, " -> ").concat(e.message, "\n[dir ").concat(parent_1, "] => ").concat(listing, "\n[bundle ").concat(bundleRoot, "] => ").concat(rootListing, "\n[libs ".concat(libsDir, "] => ").concat(libsListing, "\n[libelectron.so] => ").concat(libsLibelec, "\n[libpty_pty.so] => ").concat(libsLibpty, "\n")));
                }
                catch (_ignored) { }
            }
        }
    }
    throw new Error("Failed to load native module: ".concat(name, ".node, checked: ").concat(dirs.join(', '), ": ").concat(lastError));
}
//# sourceMappingURL=utils.js.map