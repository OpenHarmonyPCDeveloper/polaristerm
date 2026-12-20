# Troubleshooting

[English](troubleshooting.md) | [简体中文](troubleshooting.zh-CN.md)

This document lists symptoms, where to look, and what to do. The names of the
application's menu entries are given as they appear in the interface. Paths
are relative to the repository root.

## 1. Where to look first

| Source | Content |
|---|---|
| `build.log` or `build-release.log`, in the repository root | What the build script did, and the reason it stopped |
| `pty-debug.log`, in the temporary directory of the computer | The debug log of the main process. Each line has a time and a tag that names the area, for example `[ipc]`, `[runner]`, `[hue]` or `[rdp]`. The messages that the page writes to its console are in it too |
| The Runner page (menu entry `OHPCD Runner`) | Whether the Runner is enabled, how its identity is kept, and why it is not taking jobs |
| The remote access page | The state of the service and its audit log |
| The diagnostic export (menu `帮助` → `诊断导出`) | The session logs, the debug log and the list of sessions in one file. Addresses and credentials are masked unless masking was turned off for this export. Read the file before you share it |

## 2. Build

| Symptom | Cause | What to do |
|---|---|---|
| The build stops with `FATAL: no signing material` | The signing material is not in the environment | Set `OHPCD_SIGNING_FILE`, or the six variables `OHPCD_SIGN_CERTFILE`, `OHPCD_SIGN_KEYSTORE`, `OHPCD_SIGN_KEYALIAS`, `OHPCD_SIGN_KEYPWD`, `OHPCD_SIGN_KEYSTOREPWD` and `OHPCD_SIGN_PROFILE`. See [build.md](build.md) |
| The build stops with `the development dependencies are not installed` | `npm ci` has not been run | Run `npm ci` in the repository root |
| The build stops with `build inputs are not in place` | One of the downloaded or built inputs is missing or has the wrong hash | Run `powershell -File scripts\get-inputs.ps1 -Check`. It lists the inputs that are missing and changes nothing |
| The build stops with `electron-vite build FAILED`, and the end of `build.log` says `Could not resolve "../build/Release/cpufeatures.node"` | The package `cpu-features` is in `node_modules` without its native library. It is an optional package of ssh2, and the main bundle contains a copy of ssh2's code | Run `node tools\patch-dependencies.mjs` and build again. The script removes `cpu-features` and `buildcheck`, which the application does not use. It also runs before every build and after `npm ci` |
| The build stops with `a build cache could not be removed` | A program has a file open in a build directory under `hap\ohos_hap` and does not close it. hvigor does so for a moment after it has exited | Build again a moment later. When the message stays, close the program that uses the directory named in the message. When a directory holds nothing but deleted files that another process keeps listed, the build moves it into the `stale` directory of the cache directory and continues; `build.log` has a line about it |
| The build stops with `development-only code is in the staged bundles` | A package built with `-NoDevChannel` contains code that belongs to a development build | The build flavor that leaves out this code did not take effect. The marker that was found is named in the message and in `build.log` |
| The build stops with `dev build flavor did not take effect` | A package built without `-NoDevChannel` does not contain the development-only code | The development build flavor did not take effect. A package built without the switch is meant for a development computer |
| The build stops with `the main bundle in the HAP has no IPC caller guard` or `… no main-window navigation guard` | The bundle does not contain the two checks of the main window | See [security.md](security.md), section 3. Both are part of every build |
| The build stops with `runner signature / permission check FAILED` | The check of the embedded Runner in the package did not pass | The output of `tools\hap_check_runner.py` is in the build log. It names the check that failed |
| The package is built, but not installed on the device | The script installs only when a device is named | Run `scripts\build.ps1 -DeviceSerial <serial>`. Without `-NoInstall`, the serial number is required |
| The build prints that the build profile had been left with signing values | An earlier build did not end normally | Nothing to do. The script has put the build profile back before this build |
| `libohasset.so` is missing from the package | The module has not been built on this computer | Run `tools\build-asset-store.ps1`. Its log is `build-asset-store.log` |

<!-- Messages: scripts/build.ps1, scripts/build-release.ps1 and tools/build-asset-store.ps1. -->

## 3. Terminal and connections

| Symptom | Cause | What to do |
|---|---|---|
| A local terminal reports that the PTY backend is not available | The node-pty module could not be loaded | Find the line with the tag `[require-node-pty]` in `pty-debug.log` |
| An SSH connection waits, and the page asks to confirm a key fingerprint | The host is not saved yet | Compare the fingerprint with the one of the server, then confirm or refuse |
| An SSH connection is refused because the host key does not match | The saved key of the host differs from the key the server presents now | Check whether the server was installed again. When you are sure of the reason, delete the saved key of the host on the page that lists the known hosts |
| A terminal in a HUE environment shows an error instead of a shell | The image does not exist; `hue-init` has not been extracted; or the image has no shell | Use the name of an image that is imported. Restart the application if the message says that `hue-init` was not extracted. An image has to contain the shell it names, `/bin/sh` by default |
| A remote desktop over RDP is not available | The native module for RDP could not be loaded | The lines with the tag `[rdp]` in `pty-debug.log` contain the reason. The package has to contain `librdp_node.so` |
| After a new installation, the page has lost its settings | The local storage of the page is not kept when the application is uninstalled | Only the state in `.polaris-state.json` is restored. Set the other options again |

## 4. Remote access service

| Symptom | Cause | What to do |
|---|---|---|
| Another computer cannot connect | The service is off | The service is off after installation. Turn it on in the settings of the remote access service |
| The key of the other computer is refused | The key has not been trusted | Open the pairing window and let the other computer connect within 60 seconds. The next key that has not been seen before is trusted |
| An address is refused, although its key is trusted | The address is banned | An address is banned after 5 failed attempts, for 30 minutes and longer each time. The audit log of the service shows the ban |
| The service is off, although it was turned on | The service turned itself off | After 20 failed attempts in one day, the service turns itself off. Check the audit log, then turn the service on again |

<!-- Rules of the service: src/main/remote-access.ts. -->

## 5. Embedded Runner

| Symptom | Cause | What to do |
|---|---|---|
| The Runner page reports that the embedded Runner is not available | The package cannot be debugged, so the system does not let the Runner run | Build the package with `scripts\build.ps1 -NoDevChannel`, which produces a package that can be debugged |
| The Runner waits and does not connect | It needs a registration ticket | The Runner page shows that it waits for a ticket. Provide a registration ticket for the control plane. The Runner starts again when the ticket file has changed |
| The Runner page shows a configuration error | The Runner ended with exit code 4 | Correct the configuration that the message names. The Runner is not restarted until the configuration changes |
| The Runner page reports that the control plane cannot be reached | The control plane does not answer | Check the address of the control plane and the network |
| The Runner page reports that a directory could not be removed | A directory left behind by a job could not be deleted | The page shows the path of the directory. Remove it; the Runner takes jobs again afterwards |
| The Runner was restarted several times and is now stopped | It has not sent a heartbeat three times in a row | Read the lines with the tag `[runner]` in `pty-debug.log`. Start the Runner again from the page |
| Registration with GitHub fails | The registration token, the repository, the name or the labels are not accepted | The message of the failure does not contain the token. Check the settings, then register again with a valid registration token |

<!-- Exit codes and notes of the Runner page: src/main/runner-host.ts. -->

## 6. HUE environments

| Symptom | Cause | What to do |
|---|---|---|
| A build of an image reports an instruction as not supported | The instruction is not one of the supported ones | Use only `FROM`, `RUN`, `COPY`, `ADD`, `ENV`, `WORKDIR`, `LABEL` and `ARG`. See [known-limitations.md](known-limitations.md) |
| A job does not see a file of the image | The file is not part of the image, or its path is not translated | The translation rules are described in the [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) repository |
| The import of an image from a registry stops | The registry cannot be reached, or a layer does not have the SHA-256 that its manifest names | Read the message of the import in the page, then run the import again |

## 7. Before a commit

| Symptom | Cause | What to do |
|---|---|---|
| `python scripts\scan_before_commit.py` prints lines and exits with status 1 | A file that is about to be committed contains a credential, an assigned token or password, an internal address, a personal path, or has a file name that must not be committed | Each line names a file, a line and a category. Remove the content at that position. An example in a comment can be marked with `scan-allow`; this does not work for credentials, for passwords in documents or for file names |
| CI fails at the scan step | A tracked file contains one of the same things | Run `python scripts\scan_before_commit.py --all` and correct the positions it reports |
