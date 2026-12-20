# PolarisTerm

[English](README.md) | [简体中文](README.zh-CN.md)

PolarisTerm is a terminal and workstation application for HarmonyOS PCs. It
provides terminal sessions, file transfer, remote desktop, development
environment tools, containers through the HUE runtime, and an embedded OHPCD
Runner through which the computer takes CI jobs.

The application is built with Electron. It runs on Electron for OpenHarmony
(CPF-Electron) and is packaged as a HarmonyOS application package (HAP). The
main process runs on Node.js; the interface is a React application shown in
the application window, and terminals are drawn with xterm.js.

## What it does

| Area | Content |
|---|---|
| Terminal sessions | A local shell through node-pty, SSH through ssh2 with host key checking, Telnet connections, serial ports reached over Telnet (RFC 2217), and a shell inside a HUE environment. ZMODEM transfers inside a session. Sessions are organised in profiles and groups. |
| File transfer | SFTP and FTP browsing, local file operations, and transfer jobs with pause, resume and a bandwidth limit. |
| Port forwarding | Local, remote and SOCKS forwarding rules. |
| Remote desktop | RDP through FreeRDP, and VNC through noVNC. |
| Development environment | Detection of installed tools, streamed command execution, an environment variable editor, and file access limited to the home directory and the application's data directory. |
| HUE environments | Import of OCI images from a registry or from a tar archive, image builds from a subset of Dockerfile instructions, and jobs run in an environment. The runtime comes from the [ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) repository. |
| Git | Branches, checkout and file differences of a repository, through isomorphic-git. |
| Credentials | A credential vault for session secrets, SSH key generation, and known host key management. |
| Network tools | Ping, DNS lookup, port scan, address sweep and Wake-on-LAN. |
| Remote access | An SSH server inside the application that gives another computer an interactive shell on this one. It is off by default and accepts public keys only. |
| Embedded Runner | The [ohpcd-runner](https://github.com/OpenHarmonyPCDeveloper/ohpcd-runner) program is embedded in the package and runs as a child process of the main process. It takes jobs from an OHPCD control plane, or from a GitHub repository as a self-hosted runner. The worker token and the registration ticket are kept in the critical asset store of the system. |
| Other | Session logging, a masked diagnostic export, an in-app manual, plugins, and a host for Agent Client Protocol agents. |

## Where it runs

The package is built for HarmonyOS PCs with an arm64 processor. It has the
bundle name `com.developed.ohpcd.ai.terminal`. The build runs on Windows.

## Build

The build needs Node.js, Python, DevEco Studio and the signing material of the
application. The steps, the inputs the build downloads and the checks it runs
are described in [docs/build.md](docs/build.md).

```powershell
npm ci
powershell -File scripts\build.ps1 -NoInstall -NoDevChannel
```

## Documentation

| Document | Content | Language |
|---|---|---|
| [docs/build.md](docs/build.md) | Requirements, build steps, build inputs, checks on the package | English, [简体中文](docs/build.zh-CN.md) |
| [docs/architecture.md](docs/architecture.md) | Processes, modules, the embedded Runner, HUE, remote desktop, the asset store | English, [简体中文](docs/architecture.zh-CN.md) |
| [docs/security.md](docs/security.md) | Build flavors, signing material, IPC caller validation, navigation limits, credential storage | English, [简体中文](docs/security.zh-CN.md) |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Symptoms, where to look, what to do | English, [简体中文](docs/troubleshooting.zh-CN.md) |
| [docs/known-limitations.md](docs/known-limitations.md) | What does not work, and where behaviour differs from a desktop Electron application | English, [简体中文](docs/known-limitations.zh-CN.md) |

## Layout

| Path | Content |
|---|---|
| [`src/main/`](src/main/) | Main process: sessions, transfers, forwarding, development environment, HUE, the Runner host, bridges to the native libraries |
| [`src/preload/`](src/preload/) | Preload script: the interface between the window and the main process |
| [`src/renderer/`](src/renderer/) | React application shown in the window |
| [`native/`](native/) | Source of the asset store module (`libohasset.so`) |
| [`hap/ohos_hap/`](hap/ohos_hap/) | HarmonyOS project: the entry module (`electron/`) and the module that carries the application directory (`web_engine/`) |
| [`packaging/`](packaging/) | Build recipes of the native libraries (`pty/`, `rdp/`), the Node modules and files of the application directory (`app/`, `runtime/`) |
| [`tools/`](tools/) | Build helpers: embedding the Runner, staging the build inputs, checks on the package |
| [`scripts/`](scripts/) | Build scripts and the scan that runs before a commit |
| [`deps/`](deps/) | Records of the inputs the build downloads: addresses, versions, SHA-256 |
| [`tests/`](tests/) | Unit tests and the end-to-end suite |
| [`licenses/`](licenses/) | License texts of the third-party components |
| [`docs/`](docs/) | Documentation |

## Develop

```powershell
npm ci
npm run typecheck
npm test
python scripts\scan_before_commit.py
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

Report a vulnerability privately. See [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE). Documentation is licensed under CC-BY-4.0, and
the third-party components keep their own licenses; both are listed in
[NOTICE](NOTICE). Trademarks are covered by [TRADEMARKS.md](TRADEMARKS.md).
