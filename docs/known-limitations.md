# Known limitations

[English](known-limitations.md) | [简体中文](known-limitations.zh-CN.md)

This document lists what PolarisTerm does not do, and where its behaviour
differs from what a desktop application with the same functions usually does.
Each entry names the source file that shows the limitation. Paths are relative
to the repository root.

## 1. Package and embedded Runner

| Limitation | Source |
|---|---|
| A package built with `scripts\build-release.ps1` cannot be debugged. In it the embedded Runner does not run, because the system does not let it run in an application that cannot be debugged. A computer that takes jobs needs a package built with `scripts\build.ps1 -NoDevChannel` | `scripts/build-release.ps1`, comment block at the top |
| When a directory left behind by a job cannot be removed, the Runner takes no new jobs until the directory is removed. The Runner page shows which directory it is | `src/main/runner-host.ts` |
| When the Runner sends no heartbeat for 3 minutes (or for three times the interval it reports), the main process waits 30 seconds more and then restarts it. The third time in a row, the Runner is not restarted | `runnerHangTimings` in `src/main/runner-host.ts` |
| When the critical asset store of the system is not available, or the embedded Runner does not support the identity channel, the worker token and the registration ticket are kept in files in the Runner's data directory instead of the asset store | `src/main/runner-host.ts`, `src/main/runner-keystore.ts` |

## 2. Terminal and network

| Limitation | Source |
|---|---|
| Ping uses TCP connections, not ICMP, because raw sockets need root privileges. A computer that does not accept a TCP connection on the tested port does not answer | `src/main/nettool.ts` |
| The Telnet client negotiates only a few options: it accepts `ECHO`, `SGA` and `BINARY` from the server and sends the window size. Other options are not negotiated | `src/main/telnet.ts` |
| A serial connection is a serial-over-Telnet connection (RFC 2217) | `src/main/telnet.ts` |
| The remote access service accepts public keys only and permits an interactive shell only. Running a command, forwarding a TCP connection and SFTP are refused on a remote access connection, and at most 3 sessions can be open at the same time | `src/main/remote-access.ts` |
| The close button of the title bar ends every terminal session and minimizes the window; it does not close it. On HarmonyOS PC, closing the only window of an application ends its process, so the window is kept and the application keeps running. The memory of the window stays in use | `src/main/index.ts` (`win:close`) |

## 3. Window and page

| Limitation | Source |
|---|---|
| The renderer process is not run in the Electron sandbox (`sandbox: false`) | `src/main/index.ts` (`createWindow()`) |
| The local storage of the page is lost when the application is uninstalled. The main process keeps a copy of the state that the page hands to it in `.polaris-state.json` and passes it back at the next start; other content of the local storage is not kept | `src/main/index.ts` |
| The application asks for a window without a system title bar. When the port of Electron ignores the request, the system title bar stays | `src/main/index.ts` (`createWindow()`) |
| The application maximizes its window when it is shown. When the port of Electron does not support maximizing, the window keeps its size | `src/main/index.ts` (`createWindow()`) |
| When the native dialog for saving a file is not available, the page asks for the path instead | `src/main/index.ts` (`worker:save-dialog`) |
| The crypto library of this platform does not offer the cipher `chacha20-poly1305`. The application encrypts with AES-256-GCM | `src/main/index.ts` (crypto warm-up) |

## 4. Credentials

| Limitation | Source |
|---|---|
| When the safe storage of the operating system does not work on the device, the credential vault is encrypted with a key file in the application's data directory. Its protection rests on the application sandbox and on the file permissions | `src/main/vault.ts` |

## 5. Development environment

| Limitation | Source |
|---|---|
| When the application sandbox does not allow reading the shell configuration files directly, the environment variable editor reports this, and the page shows the user how to proceed | `src/main/devenv.ts`, comment block at the top |

## 6. HUE environments

| Limitation | Source |
|---|---|
| A HUE environment has no mount points, no overlay file system and no chroot. A program sees the files of an image because `hue-init` rewrites the paths of its system calls | `src/main/hue.ts`; the image specification of the [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) repository |
| `LD_PRELOAD` has no effect with the C library of this platform. A job runs through `hue-init` only; `libhueshim.so` takes no part in it | `src/main/hue.ts` |
| An image is built from the instructions `FROM`, `RUN`, `COPY`, `ADD`, `ENV`, `WORKDIR`, `LABEL` and `ARG`. Other instructions are skipped and reported. `RUN` needs `/bin/sh` in the base image, so an image that starts with `FROM scratch` cannot use `RUN` | `src/main/hue.ts` |
| Every executable of an image has to be signed with a user certificate, and the image has to carry its own tools. The platform constraints on images are listed in the image specification of the ohpcd-hue repository | The image specification of the ohpcd-hue repository |

## 7. CI worker, plugins and agents

| Limitation | Source |
|---|---|
| The CI worker that is written in TypeScript does not implement the buildbot commands `uploadFile` and `downloadFile`. Such a command fails with a message | `src/main/ci-worker-js.ts` |
| A plugin runs in a context created with `node:vm`. Plugins do not run in a separate process | `src/main/plugins.ts` |
| On HarmonyOS, the application cannot start Node.js as a child process. An agent that is part of the application therefore runs in a utility process; an external agent program is started with its input and output connected to the main process | `src/main/acp.ts`, comment block at the top |

## 8. Diagnostics

| Limitation | Source |
|---|---|
| The debug log on the computer (`pty-debug.log`) is not masked. Only the diagnostic export is masked | `src/main/pty.ts`, `src/main/diag-export.ts` |
