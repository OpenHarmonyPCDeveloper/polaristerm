# Security

[English](security.md) | [简体中文](security.zh-CN.md)

This document describes what PolarisTerm does to keep a computer and its data
safe: how the build decides what goes into a package, where the signing
material comes from, who may call the main process, how credentials are kept,
and what the remote access service permits. Paths are relative to the
repository root. To report a problem, see [SECURITY.md](../SECURITY.md).

## 1. Build flavors

The build decides at build time whether development-only code is part of the
package. The environment variable `OHPCD_BUILD_FLAVOR` with the value `dev`
selects the development flavor; any other value, or no value, builds a package
without development-only code (`electron.vite.config.ts`). The code in
question is behind the constant `__OHPCD_DEV_BUILD__`, so it is not part of a
bundle that was built without it.

<!-- Build scripts: scripts/build.ps1 and scripts/build-release.ps1, comment blocks at the top of the files. -->
| Build command | Flavor | Build mode of the package | Embedded Runner |
|---|---|---|---|
| `scripts\build.ps1 -NoDevChannel` | Without development-only code | Debuggable | Can run |
| `scripts\build.ps1` | With development-only code | Debuggable | Can run |
| `scripts\build-release.ps1` | Without development-only code | Release | Cannot run |

The build scripts stop when a check fails. Among the checks:

- A package built with `-NoDevChannel` must not contain the markers of the
  development-only code; a package built without the switch must contain them.
- Every package must contain the IPC caller check and the navigation check of
  the main window (section 3).
- `tools/hap_check_runner.py` opens the package and checks that the embedded
  Runner is in it, that its bytes are the ones that were signed, that it is
  declared in `module.json5`, and that its code signature is still present.

Development-only code must not reach a computer that is used for work. It is
described in section 4.

## 2. Signing material

The signing material is read from environment variables at build time: either
the JSON file named by `OHPCD_SIGNING_FILE`, or the six variables
`OHPCD_SIGN_CERTFILE`, `OHPCD_SIGN_KEYSTORE`, `OHPCD_SIGN_KEYALIAS`,
`OHPCD_SIGN_KEYPWD`, `OHPCD_SIGN_KEYSTOREPWD` and `OHPCD_SIGN_PROFILE`. It is
written into the build profile of the HarmonyOS project only for the run of the
build tool and put back on every exit path. The build stops when the build
profile is not in its committed state. Signing material is not part of the
repository.

<!-- Source: scripts/common.ps1 and scripts/build.ps1. -->

## 3. The window and the page

<!-- Window options: createWindow() in src/main/index.ts. Page policy: src/renderer/index.html. -->
| Setting | Value | Effect |
|---|---|---|
| Context isolation | on | The page and the preload script run in separate contexts |
| Node.js in the page | off | The page cannot use Node.js |
| Sandbox of the renderer | off (`sandbox: false`) | The renderer process is not run in the Electron sandbox |
| Preload script | `out/preload/index.js` | The only interface between the page and the main process |
| Content Security Policy of the page | `default-src 'self'`, with two additions and one exception, described below | Restricts where the page loads resources from and where it connects |

The Content Security Policy allows the page to load scripts, styles and other
resources only from its own origin. Inline styles are allowed, and fonts that
are embedded in the page. Connections from the page go to its own origin and,
over HTTP and WebSocket, to the loopback interface on any port.

**Calls to the main process are checked.** `src/main/ipc-guard.ts` wraps
`ipcMain.handle` and `ipcMain.on` before any other module registers a channel.
A call is rejected when its sender is not the main window, or comes from a
frame inside the main window. A call without sender information is passed on.
A rejected call is recorded in the debug log, and the caller receives the
error `ipc: untrusted sender`.

**The main window shows only its own page.** A navigation to another address
is blocked (`will-navigate` in `src/main/index.ts`). In a development build the
application's page is every page of the development server's origin; in a
package it is every file under the directory of the renderer.

**No second window.** A request of the page to open a window is refused. A web
address in such a request, and a web address passed to `misc:open-external`,
is opened by the system browser. Addresses with other schemes are not passed
on.

## 4. Development-only code

This code is compiled into a development build only. It has no authentication
and is meant for a development computer:

| Code | What it does | How it is switched on |
|---|---|---|
| Direct test channel (`initE2eDirectChannel()` in `src/main/index.ts`) | An HTTP server on port 18222 that listens on every network interface. It runs a test step in the page, runs a command, or runs code in the page | By the page at start-up, by a file in the application's data directory, or by an environment variable |
| Poller of the screenshot service (`initShotService()`) | Reads a file from a shared temporary directory and runs its content in the page | By the presence of the file |
| Another Runner binary (`src/main/runner-host.ts`) | Uses the Runner binary named in the configuration instead of the embedded one | By a field of the configuration |

<!-- Source: src/main/index.ts and src/main/runner-host.ts, behind __OHPCD_DEV_BUILD__ (src/main/build-flags.d.ts). -->

A package with this code is not distributed. The build script `build.ps1`
stops when a package built with `-NoDevChannel` contains it.

## 5. Credentials

<!-- Sources: src/main/vault.ts, src/main/keys.ts, src/main/sessions.ts, src/main/ssh.ts, src/main/runner-keystore.ts, src/main/runner-host.ts, src/main/runner-github.ts. -->
| What | How it is kept |
|---|---|
| Saved passwords, key passphrases, the bootstrap token and secrets of the CI worker, and the private keys generated by the application | In the credential vault, `vault.json` in the application's data directory. Every entry is encrypted with AES-256-GCM. The key comes from one of two places: the safe storage of the operating system, when an encryption and a decryption with it succeed at start-up; otherwise a device key file named `master.key` in the application's data directory, whose protection rests on the application sandbox and the file permissions |
| Private keys generated by the application | The private key is in the vault. The file `keys/<name>.key` holds a marker only; `keys/<name>.pub` holds the public key |
| Host keys of SSH servers | In `known_hosts.json` in the application's data directory. A host whose saved key no longer matches is rejected. A host that is not saved yet is accepted only after the user has confirmed its key fingerprint in the page. A connection to the loopback interface reaches the test server built into the application, whose key is trusted without asking |
| Worker token and registration ticket of the embedded Runner | In the critical asset store of the system, through `libohasset.so`; the Runner receives them over the identity channel and does not write them to a file. When the asset store or the identity channel is not available, the Runner keeps them in files in its own data directory. While the main process handles the token, it marks itself as not dumpable |
| Registration token for GitHub | In a file that only the user may read, for the duration of the registration command. The file is removed afterwards |
| Configuration of the Runner | In a file that only the user may read |

The file channels of the development environment cannot read or write the data
directory of the Runner (section 7).

## 6. The remote access service

The remote access service is an SSH server inside the application. It lets
another computer open an interactive shell on this one, with the same terminal
code as a local tab.

<!-- Source: src/main/remote-access.ts, comment block at the top of the file. -->
| Rule | Value |
|---|---|
| State at installation | Off |
| Network interfaces | `local`: the loopback interface. `lan`: every interface, and a source with an address that is not private is rejected. `all`: every interface. Switching to `all` is recorded in the audit log |
| Port | 2222, unless changed in the settings |
| Authentication | Public keys only. Passwords are not accepted |
| Trusting a key | Only during a pairing window of 60 seconds, opened by the user. The next key that has not been seen before is trusted |
| Failed attempts | After 5 failed attempts, an address is banned for 30 minutes; each further ban is twice as long, up to 24 hours. After 20 failures in one day, the service turns itself off |
| Sessions | At most 3 at the same time. A session with no traffic for 30 minutes is closed |
| Permitted channel | An interactive shell only. Requests to run a command, to forward a TCP connection, and to use SFTP are rejected |
| Stopping | A stop by the user also turns off the automatic start of the service |

## 7. File access of the development environment

The file channels of the development environment (`devenv:fs-read`,
`devenv:fs-write`, `devenv:fs-stat`, `devenv:fs-delete`) accept a path only
when it is inside the user's home directory or inside the application's data
directory. The check is made both on the path after `path.resolve()` and on
the path with symbolic links followed. Paths inside the Runner's data
directory are refused in both forms.

<!-- Source: dvAllowed() in src/main/devenv.ts and isRunnerDataPath() in src/main/runner-policy.ts. -->

## 8. Diagnostics

The diagnostic export collects the session logs, the debug log and the list of
sessions into one file. Before the content is written, it is masked
(`src/main/diag-scrub.ts`): an IPv4 address keeps only its last number, a long
hexadecimal string keeps its first 8 characters, the value of a field whose
name matches
`token|password|passwd|secret|ticket|authorization|api[_-]?key|private[_-]?key`
is replaced by `***`, and the credentials after `Bearer` and `Basic` are
replaced by `***`. Masking is on
unless the user turns it off for one export. The debug log on the computer
(`pty-debug.log`) is not masked; only the export is.

## 9. HUE environments

A HUE environment runs with the privileges of the application. There is no
mount point, no overlay file system and no chroot; a program sees the files of
an image because `hue-init` traces the program and rewrites the path arguments
of its system calls (`src/main/hue.ts`, and the
[ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) repository).
Each job has a private home directory and a private temporary directory. The
images are kept under `hue/` in the application's data directory.

## 10. Plugins and agents

A plugin runs in a context created with `node:vm` and receives only the
interfaces that the permissions in its manifest allow. A plugin is loaded from
`plugins/` in the application directory or from `plugins/` in the
application's data directory. An agent is a program that the user has
configured; the main process starts it and exchanges JSON-RPC messages with it
(`src/main/plugins.ts`, `src/main/acp.ts`).

## 11. What is checked before a commit

`scripts\scan_before_commit.py` reports credentials, an assigned token or
password, internal addresses, personal paths, and file names that must not be
committed, in the files that are about to be committed. CI runs it over every
tracked file. A pull request that changes code is also type-checked and runs
the unit tests (`.github/workflows/ci.yml`).
