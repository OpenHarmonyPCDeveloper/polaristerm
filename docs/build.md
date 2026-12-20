# Build

[English](build.md) | [简体中文](build.zh-CN.md)

The build runs on Windows and produces a HarmonyOS application package (HAP)
for arm64 computers. This document covers what the build needs, what it does,
where its inputs come from and what it checks on the package. Paths are
relative to the repository root. The three kinds of package and the
development-only code are described in [security.md](security.md), sections 1
and 4. What to do when the build stops is described in
[troubleshooting.md](troubleshooting.md), section 2.

## 1. Requirements

| Requirement | Used for |
|---|---|
| Windows 10 or later, with Windows PowerShell, `curl.exe` and `tar.exe` | The build scripts and the downloads |
| Node.js 23.6 or later, on the PATH | `npm ci`, and the build of the main process, the preload script and the page. `npm test` loads TypeScript files directly, which Node.js supports from this version |
| Python 3, on the PATH as `python` | The check of the Runner in the package (`tools\hap_check_runner.py`) and the scan that runs before a commit |
| DevEco Studio | `hvigorw.bat` builds the package; `ohpm` installs the packages of the HarmonyOS project; the NDK compiles the native libraries and contains the client library of the system asset store; `binary-sign-tool` is used by the check of the Runner |
| The signing material of the application | Signing the package (section 2) |
| Access to the npm registry, to the ohpm registry and to the addresses recorded in `deps\third-party.json` and `deps\rdp.json` | The downloads of a first build |

`DEVECO_STUDIO_HOME` names the installation directory of DevEco Studio.
Without it, the build scripts use the first installation they find in the
usual directories. The HarmonyOS project names SDK version `26.0.0` as its
compatible and target version (`hap\ohos_hap\build-profile.json5`), so the SDK
of this version has to be installed.

<!-- Sources: scripts/build.ps1 and scripts/common.ps1 (Get-DevEcoHome), scripts/fetch-engine.ps1 and packaging/pty/build_pty.ps1 (curl.exe and tar.exe), scripts/install-ohpm.ps1 (ohpm), tools/build-asset-store.ps1 (libasset_ndk.z.so), tools/hap_check_runner.py (binary-sign-tool), tests/unit/runner-policy.test.mjs (Node.js 23.6). -->

### Signing material

`scripts\build.ps1` builds in the debug build mode, and the package has to be
debuggable for the embedded Runner to run. The signing material used for the
packages of this project is a debug certificate with a debug profile. The
build reads it at build time from one of two sources
([security.md](security.md), section 2):

- the JSON file named by `OHPCD_SIGNING_FILE`. When the variable is not set,
  the build looks for `%USERPROFILE%\.ohpcd\signing\polaristerm.json`. The file
  has the keys of the build profile: `certpath`, `storeFile`, `keyAlias`,
  `storePassword`, `keyPassword`, `profile` and `signAlg`;
- the six variables `OHPCD_SIGN_CERTFILE`, `OHPCD_SIGN_KEYSTORE`,
  `OHPCD_SIGN_KEYALIAS`, `OHPCD_SIGN_KEYPWD`, `OHPCD_SIGN_KEYSTOREPWD` and
  `OHPCD_SIGN_PROFILE`. They take precedence over the file.

The two passwords have to be the encrypted strings that DevEco Studio writes.
The build tool decrypts them with the `material` folder next to the keystore
and rejects a password in plain text, so the keystore has to be kept together
with this folder. `signAlg` is `SHA256withECDSA`.

<!-- Source: scripts/common.ps1 (Get-SigningMaterial, Enter-SigningMaterial). -->

## 2. Build steps

```powershell
npm ci
powershell -File scripts\build.ps1 -NoInstall -NoDevChannel
```

`npm ci` installs the development dependencies and applies the changes to the
packages in `node_modules` (`tools\patch-dependencies.mjs`).
`scripts\build.ps1` then runs these steps in order:

1. It checks that the development dependencies are installed and that the
   signing material is available. It puts the build profile back when an
   earlier build did not end normally.
2. It puts the build inputs into the working tree (`scripts\get-inputs.ps1`,
   section 3).
3. It builds the main process, the preload script and the page
   (`electron-vite build`) and copies the result into the application
   directory of the package.
4. It embeds the Runner program into the HarmonyOS project
   (`tools\embed-runner.js`) and records the hash of the program.
5. It compiles the asset store module `libohasset.so`
   (`tools\build-asset-store.ps1`).
6. It builds the package with hvigor: a clean, then `assembleHap`. The signing
   values are written into the build profile for this step only. The file is
   put back afterwards, also when the build stops.
7. It opens the package and checks its content (section 4).
8. It removes the application from the device, installs the package and
   starts the application. This happens only when a device was named with
   `-DeviceSerial`.

| Parameter of `scripts\build.ps1` | Effect |
|---|---|
| `-NoInstall` | Build and check only; nothing is installed on a device |
| `-NoDevChannel` | Leave the development-only code out of the bundles. Packages for computers that take CI jobs are built with this switch |
| `-DeviceSerial <serial>` | The device on which the package is installed and on which the application is started. It is required for installing; without it the script only builds |

<!-- Source: the parameter block of scripts/build.ps1. -->

The package is written to
`hap\ohos_hap\electron\build\default\outputs\default\electron-default-signed.hap`.
The build writes `build.log` in the repository root. The log records the
SHA-256 of the Runner program, of `hue-init` and of `libhueshim.so` that went
into the package.

<!-- Source: scripts/build.ps1 (steps, parameters, output, log). -->

## 3. Build inputs

Besides the source code, the package needs inputs that are downloaded, built
or taken from another repository. `scripts\get-inputs.ps1` puts them into the
working tree. The build scripts call it, and it can also be run on its own.
Each step does nothing when its output is already in place and has the
recorded hash. `powershell -File scripts\get-inputs.ps1 -Check` lists the
inputs that are missing and changes nothing.

| Input | Step | Where it comes from | Ready-made files |
|---|---|---|---|
| Electron engine | `scripts\fetch-engine.ps1` | The runtime package recorded in `deps\third-party.json`. It is downloaded into the cache directory, accepted only with the recorded SHA-256, and unpacked | — |
| Terminal native libraries: `libpty_pty.so`, `libnapi_bridge.so` | `packaging\pty\build_pty.ps1` | Compiled with the NDK from node-pty and two header packages recorded in `deps\third-party.json`, with the patches recorded there applied | `OHPCD_PTY_DIR` |
| Remote desktop library: `librdp_node.so` | `packaging\rdp\build.ps1` | Compiled with the NDK from the FreeRDP sources and the OpenSSL package recorded in `deps\rdp.json`, with `packaging\rdp\freerdp-ohos.patch` applied. A library that is in place with the recorded SHA-256 is kept | `OHPCD_RDP_DIR` |
| HUE runtime: `hue-init`, `libhueshim.so` | `tools\stage-hue.ps1` | See below | `OHPCD_HUE_DIR` |
| Node modules and application files of the application directory | `tools\stage-runtime.ps1` | The Node modules are installed from `packaging\runtime\package-lock.json`. `packaging\runtime\local` is copied over them, and `packaging\app` is copied in | `OHPCD_RUNTIME_DIR` |
| Packages of the HarmonyOS project | `scripts\install-ohpm.ps1` | `ohpm install --all` in `hap\ohos_hap` | — |
| Changes to packages in `node_modules` | `tools\patch-dependencies.mjs` | One fixed replacement in `@novnc/novnc`. `cpu-features` and `buildcheck` are removed | — |

A variable in the last column names a directory with ready-made files. When it
is set, the step uses these files instead of the download, the install or the
build.

The cache directory holds the downloads, the unpacked sources and the working
directory of the install. It is `OHPCD_CACHE_DIR`, or
`%LOCALAPPDATA%\ohpcd\cache\polaristerm`. A build directory that cannot be
removed goes into its `stale` directory, where a later build removes it.
`OHPCD_OPENSSL_DIR` names an unpacked
OpenSSL that is used for the remote desktop library instead of the download.

Two settings of the build recipes:

- **The remote desktop library is built without link-time optimization**
  (`packaging\rdp\configure.ps1`). FreeRDP turns it on by default. The linker
  then names internal symbols with a hash of the module path, so that a build
  from another directory would give a different file. Without it, the build
  directory does not change the library.
- **The `node-pty` package brings its prebuilt binaries into the package.**
  They are for other platforms and take up about 58 MB. The build does not
  remove them.

<!-- Sources: scripts/get-inputs.ps1 (steps), scripts/fetch-engine.ps1, packaging/pty/build_pty.ps1, packaging/rdp/build.ps1, packaging/rdp/configure.ps1, tools/stage-hue.ps1, tools/stage-runtime.ps1, scripts/install-ohpm.ps1, tools/patch-dependencies.mjs. -->

### HUE runtime

The HUE runtime is built by the
[ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) repository.
`deps\hue.json` records its version, the SHA-256 of the two files and the
places they go to in this repository. `tools\stage-hue.ps1` takes the files
from the first of these places that has both of them:

1. the directory named by `OHPCD_HUE_DIR`;
2. `..\ohpcd-hue\dist` next to this repository, when it holds the signed
   `hue-init` as `hue-init.signed`. The two files are used as they are. A
   `SHA256SUMS` file in this directory has to match them;
3. the cache directory, where both files have to have the recorded SHA-256;
4. a download from the address recorded in `deps\hue.json`. No address is
   recorded, so the build does not download the runtime.

### Runner program

`tools\embed-runner.js` embeds the Runner program into the HarmonyOS project.
It takes the program from the first of these places:

1. the file named by `OHPCD_RUNNER_BIN`. It is used as it is;
2. the `ohpcd-runner` repository next to this repository, when it has the
   directory `native`: the program built and signed there. It is built again
   when it is missing or when the source has changed. This needs the Go
   toolchain;
3. the release package recorded in `deps\runner.json`: from the cache
   directory, or downloaded from the recorded address. Both are accepted only
   with the recorded SHA-256. No address is recorded, so the package has to be
   in the cache directory. The program in a release package has no code
   signature. It is embedded only when `OHPCD_RUNNER_ALLOW_UNSIGNED` is `1`,
   and it does not run on a device.

A package for a computer that takes CI jobs therefore needs a Runner program
with a code signature: a file named by `OHPCD_RUNNER_BIN`, or one built from
the neighbouring repository.

## 4. Checks on the package

After hvigor reports success, `scripts\build.ps1` opens
`electron-default-signed.hap` and stops the build when one of these checks
fails:

- The main bundle and the preload bundle are in the package. The main bundle
  contains the check of the caller of the main process and the navigation
  check of the main window ([security.md](security.md), section 3).
- The page is in the package, and its entry is the one built in this run.
- The application is debuggable: `app.debug` is `true` in `module.json`. The
  system does not let the embedded Runner run in a package that cannot be
  debugged.
- The Runner program and the asset store module `libohasset.so` are in the
  package. `module.json` declares the Runner. The main bundle contains the
  Runner host and the identity channel of the Runner.
- With `-NoDevChannel`, the main bundle and the preload bundle contain no
  development-only code.
- The Runner in the package is the signed file: its bytes are equal to those
  of the file that was embedded, its code signature is still present, and it
  is declared in `module.json` (`tools\hap_check_runner.py`).

The results are written to `build.log`.

<!-- Sources: scripts/build.ps1 (sections 5 and 6) and tools/hap_check_runner.py. -->

## 5. Release build

`scripts\build-release.ps1` builds the package in the release build mode,
without development-only code, and copies it to
`release\PolarisTerm-<version name>(<version code>).hap`. `-VersionCode`
(`2000001` by default) and `-VersionName` (`1.0.0` by default) set the version
of this package. The version is written into `hap\ohos_hap\AppScope\app.json5`
for the build only; the file is put back afterwards. The log is
`build-release.log`.

A package from the release build mode cannot be debugged, and the system does
not let the embedded Runner run in it. Packages for computers that take CI
jobs are built with `scripts\build.ps1 -NoDevChannel` (section 2).

<!-- Source: scripts/build-release.ps1. -->
