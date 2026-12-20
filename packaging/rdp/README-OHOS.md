# Remote desktop library (FreeRDP)

`build.ps1` builds the remote desktop library of the application for HarmonyOS (arm64-v8a):

    powershell -NoProfile -ExecutionPolicy Bypass -File packaging\rdp\build.ps1

Without arguments it performs the whole process and ends with exit code 1 when a step fails:

1. Downloads the inputs recorded in `deps\rdp.json` into the cache directory, unless they are already there
   with the recorded SHA-256: the FreeRDP sources at the recorded commit and the OpenSSL package.
2. Unpacks the sources into the cache directory and applies `freerdp-ohos.patch`. The patch contains one
   change: `pthread_cancel` is not available on HarmonyOS, as on Android, so `thread.c` does not call it.
3. Configures FreeRDP for aarch64-linux-ohos with the toolchain of DevEco Studio and compiles
   `libfreerdp3.a`, `libfreerdp-client3.a` and `libwinpr3.a` (`configure.ps1`).
4. Compiles `rdp-node\rdp_node.c` and links it with the three FreeRDP libraries and the OpenSSL libraries
   into one library (`rdp-node\build.ps1`).
5. Checks the library and copies it to `hap\ohos_hap\electron\libs\arm64-v8a\librdp_node.so`. The checks:
   ELF64 for AArch64, only `libz.so` and `libc.so` needed, `napi_register_module_v1` exported, no undefined
   `napi_*` symbol.

The application loads the library with `process.dlopen` (`src\main\rdp-bridge.ts`). The N-API entry points of
the module are self-forwarding functions (`rdp-node\napi_fwd.h`), so `libelectron.so` is not linked to it.

When `librdp_node.so` in the working tree has the SHA-256 recorded as `artifact.sha256` in `deps\rdp.json`,
the script does nothing. `-Force` builds again. After a build the script reports whether the result has the
recorded SHA-256; with `-Strict` a different result is an error. The output of CMake and Ninja of the last
build is in `logs\` of the work directory in the cache.

## Requirements

- DevEco Studio with its HarmonyOS NDK. CMake, Ninja and the clang 15 cross compiler are part of the NDK.
  `DEVECO_STUDIO_HOME` or `-SdkRoot` selects an installation.
- Git (`git apply`), `curl.exe` and `tar.exe` in `PATH`.

## Environment variables and parameters

| Name | Meaning |
|---|---|
| `OHPCD_CACHE_DIR` | Cache directory, default `%LOCALAPPDATA%\ohpcd\cache\polaristerm`. Work directory for this library: `rdp\` below it (`downloads`, `openssl`, `src\FreeRDP`, `b\`, `logs`). |
| `OHPCD_OPENSSL_DIR` | A directory with `lib\libcrypto.a`, `lib\libssl.a` and `include\` of the recorded OpenSSL package, used instead of the download. Every file must have the SHA-256 recorded in `deps\rdp.json`. |
| `DEVECO_STUDIO_HOME` | Installation directory of DevEco Studio. |
| `-SdkRoot <dir>` | The `native` directory of the HarmonyOS NDK. |
| `-Force` | Build again although the library in the working tree has the recorded SHA-256. |
| `-Strict` | Exit with code 1 when the built library has another SHA-256 than the recorded one. |

## Inputs (`deps\rdp.json`)

| Input | Source |
|---|---|
| FreeRDP 3.4.0 (Apache-2.0) | Source archive of the recorded commit in the public FreeRDP repository. |
| OpenSSL 3.5.8 (Apache-2.0) | Package `openssl/3.5.8.1` of the OpenHarmonyPCDeveloper Conan remote: upstream OpenSSL 3.5.8 with build fixes for OpenHarmony, compiled as static libraries for armv8. Only `lib\libcrypto.a`, `lib\libssl.a` and the headers are used. |
| `freerdp-ohos.patch` | In this directory; its SHA-256 and the SHA-256 of the patched `thread.c` are recorded. |

## File names inside the library

The compiler stores file names (the `__FILE__` macro) in the library, and FreeRDP uses them in messages of
its assertions. The scripts pass `-ffile-prefix-map` for that: the names start with `FreeRDP\`,
`FreeRDP-build\`, `OpenSSL\` or `rdp-node\` instead of the absolute path of the cache directory. The flag is
passed in `CMAKE_C_FLAGS_RELEASE`, because FreeRDP also stores the value of `CMAKE_C_FLAGS` as text in its
libraries.

## Same result in every build directory

The library does not contain the path of the cache directory or of the repository, and nothing in the build
depends on them: two builds in different cache directories have the same SHA-256. The recorded
`artifact.sha256` therefore matches after a build on any machine that uses the same NDK, and the build is
skipped from then on. A build with another NDK version is expected to give another library; the script
reports the difference.

For that, link-time optimization is switched off (`CMAKE_INTERPROCEDURAL_OPTIMIZATION=OFF` in
`configure.ps1`). FreeRDP switches it on by default; with it, the linker gives internal symbols names with a
suffix that is a hash of the path of their module, so the library would differ with every build directory.

## Other scripts

All of them are steps of `build.ps1` and take the directories as parameters.

| Script | Purpose |
|---|---|
| `configure.ps1` | Creates a FreeRDP build tree: by default for the static libraries, with `-Shared` for shared FreeRDP libraries. |
| `configure-so.ps1` | `configure.ps1 -Shared`. |
| `rdp-node\build.ps1` | Builds `rdp-node.node` from the sources in `rdp-node\` and a FreeRDP build tree. `-Variant` selects other sets of sources for experiments (`rdp-node\rdp_stub.c`); the application uses the default `full`. |
| `rdp-node\build-full.ps1` | `rdp-node\build.ps1` with the default variant. |
| `rdp-node\build-v.ps1 <variant>` | `rdp-node\build.ps1` with another variant. |
