# Architecture

[English](architecture.md) | [简体中文](architecture.zh-CN.md)

This document describes the parts of PolarisTerm and how they fit together:
the processes, the modules of the main process, the HarmonyOS package, the
embedded Runner, HUE environments, remote desktop, and where data is stored.
Paths are relative to the repository root. How the package is built is
described in [build.md](build.md); who may call what is described in
[security.md](security.md).

## 1. Processes

PolarisTerm is one Electron application with three parts:

| Part | Where it runs | Source | What it does |
|---|---|---|---|
| Main process | Node.js, inside the application process | `src/main/` | Owns the sessions, transfers, credentials, the Runner and the calls into the native libraries |
| Preload script | In the page, before the interface is loaded | `src/preload/index.ts` | Passes the channels of the main process to the page as one object named `terminal` on `window` |
| Renderer | In the page | `src/renderer/` | The React interface. Draws terminals with xterm.js and has no access to Node.js |

The main process starts these programs:

| Program | Started by | Purpose |
|---|---|---|
| The embedded Runner (`ohpcd-runner`) | `src/main/runner-host.ts`, as a child process | Takes jobs from an OHPCD control plane or from a GitHub repository (section 5) |
| `hue-init` | `src/main/hue.ts`, and the terminal session code in `src/main/index.ts` | Runs a command or a shell inside a HUE environment (section 6) |
| The local shell | `src/main/pty.ts`, through node-pty | Local terminal sessions |
| Agent processes | `src/main/acp.ts` | Agents that speak the Agent Client Protocol (section 9) |
| Commands of the development environment tools | `src/main/devenv.ts` | Tool detection and package management (section 7) |

The main process starts in this order, after the application is ready
(`app.whenReady()` in `src/main/index.ts`): the credential vault, the session
profiles, the agent profiles, the known host keys, the services that exist
only in a development build, the ECS worker and the CI worker, the remote
access service, the window, the development environment, HUE, the task
environment, the Runner host, and the plugins. The development environment,
HUE, the task environment and the Runner host are started in separate steps,
so that a failure in one of them does not keep the window from opening.

Closing the window with the close button of the title bar does not end the
application: every terminal session is closed and the window is minimized. The
Runner keeps running and keeps taking jobs. The application ends through its
Quit command, which stops the Runner first, or when the system closes it.

## 2. The HarmonyOS package

The application is a HarmonyOS application package (HAP) built from the
project under `hap/ohos_hap/`.

<!-- Modules: hap/ohos_hap/electron/src/main/module.json5 and hap/ohos_hap/web_engine/src/main/module.json5. Files and the step that puts each of them in place: scripts/get-inputs.ps1, tools/embed-runner.js, tools/build-asset-store.ps1. -->
| Module | Type | Content |
|---|---|---|
| `electron` | Entry module | The abilities of the application. `EntryAbility` extends `WebAbility` of the `web_engine` module. Its directory `libs/arm64-v8a/` holds the libraries of the Electron engine and the native libraries of the application, and under `ohpcd-runner/` the embedded Runner, which `module.json5` lists in `executableBinaryPaths`. |
| `web_engine` | Shared archive (`har`) | The application directory, `resources/resfile/resources/app/` inside the resources of the module, and the permissions of the application. |

What the package holds, and what puts it in place:

| Content of the package | Put in place by |
|---|---|
| Electron engine: `libelectron.so`, `libffmpeg.so`, `libadapter.so`, `libc++_shared.so` and the runtime files | `scripts/fetch-engine.ps1` |
| Local terminals: `libpty_pty.so`, `libnapi_bridge.so` | `packaging/pty/build_pty.ps1` |
| Remote desktop: `librdp_node.so` | `packaging/rdp/build.ps1` |
| Critical asset store: `libohasset.so` | `tools/build-asset-store.ps1`, from `native/asset-store/asset_store.c` |
| HUE runtime: `hue-init`, `libhueshim.so` | `tools/stage-hue.ps1` |
| Node modules and files of the application directory (`node_modules/`, `plugins/`, `agent/`, `docs/MANUAL.md`, `package.json`) | `tools/stage-runtime.ps1`, from `packaging/runtime/` and `packaging/app/` |
| The embedded Runner | `tools/embed-runner.js` |
| Main process, preload script and renderer page (`out/`) | The build scripts, from `src/` |

`scripts/get-inputs.ps1` runs the first five steps. The addresses, versions
and SHA-256 of what these steps download are recorded in the files under
`deps/`. The main process loads the native modules with `process.dlopen`
(`src/main/rdp-bridge.ts`, `src/main/runner-keystore.ts`).

## 3. Modules of the main process

| Area | Modules in `src/main/` |
|---|---|
| Start-up, window, session channels | `index.ts`, `ipc-guard.ts`, `build-flags.d.ts` |
| Terminal sessions | `pty.ts` (local shell), `ssh.ts` (SSH), `telnet.ts` (Telnet, and serial ports over Telnet), `sessions.ts` (profiles and groups), `ssh-agent.ts`, `session-log.ts` |
| Files and transfers | `xfer.ts` (SFTP and the transfer queue), `ftp-bridge.ts`, `fwd.ts` (port forwarding) |
| Network tools | `nettool.ts` |
| Credentials | `vault.ts`, `keys.ts` |
| Remote access service | `remote-access.ts` |
| Development environment | `devenv.ts`, `discovery-seed.ts` |
| HUE | `hue.ts`, `task-env.ts`, `task-runner.ts` |
| Remote desktop | `rdp-bridge.ts`, `vnc-bridge.ts` |
| Embedded Runner | `runner-host.ts`, `runner-channel.ts`, `runner-keystore.ts`, `runner-github.ts`, `runner-policy.ts`, `runner-jobfile.ts`, `runner-workdir.ts` |
| ECS worker and CI worker | `ecs-worker.ts`, `task-env.ts`, `task-runner.ts`, `ci-worker.ts`, `ci-worker-js.ts`, `pb/` |
| Extensions | `plugins.ts`, `agents.ts`, `acp.ts`, `db-bridge.ts`, `git-bridge.ts` |
| Diagnostics | `diag-export.ts`, `diag-scrub.ts` |

All sessions use the same channels: the page writes to, resizes and closes a
session by its session id, and output arrives on `pty:data` and `pty:exit`.
`index.ts` passes each call to the module of the session's kind.

## 4. The window and the interface

The main process opens one window with the preload script, context isolation
and without Node.js in the page. The page is `out/renderer/index.html`, a file
of the application directory. The preload script exposes the channels of the
main process as one object; the page calls the main process only through this
object. A second window is not opened by the application: a request of the
page to open a window is refused, and a web address in it is handed to the
system browser instead.

The page keeps part of its state in its local storage. Because the local
storage of the page is lost when the application is uninstalled, the page also
sends this state to the main process, which writes it to `.polaris-state.json`
in the user's home directory and passes it back to the page at the next start.

## 5. The embedded Runner

PolarisTerm contains [ohpcd-runner](https://github.com/OpenHarmonyPCDeveloper/ohpcd-runner),
a program that takes jobs from an OHPCD control plane, or from a GitHub
repository as a self-hosted runner.

- **Binary.** The Runner is a native executable in the package, at
  `libs/arm64-v8a/ohpcd-runner/ohpcd-runner` of the entry module.
  `tools/embed-runner.js` puts it there. The release it comes from is recorded
  in `deps/runner.json`.
- **Host.** `src/main/runner-host.ts` starts the Runner, watches it and
  restarts it. It passes the Runner an environment with only `PATH` and `HOME`;
  no variable of the application's environment reaches it. The configuration is
  the file `config.json` in the Runner's data directory, which is the directory
  `ohpcd-runner/` under the application's data directory.
- **Files of a job.** A job gets a work directory under the user's home
  directory. When no directory can be created or written there, the `work`
  directory under the Runner's data directory is used (`src/main/runner-workdir.ts`).
- **Identity.** The worker token and the registration ticket are kept in one
  of two places (`src/main/runner-keystore.ts`, `src/main/runner-channel.ts`):

| Identity store | When it is used | How the Runner gets its identity |
|---|---|---|
| `keystore` | The critical asset store of the system is available, and the embedded Runner supports the identity channel | The Runner starts with `--identity-fd`. It asks the main process for its identity over a socket that it receives as file descriptor 3, and hands a new identity back over the same socket. The main process stores it through `libohasset.so` |
| `file` | Otherwise | The Runner keeps its identity itself in `state/worker.json` and reads the registration ticket from a ticket file in its data directory |

- **Restarts.** What the host does when the Runner ends depends on its exit
  code:

| Exit code | What the host does |
|---|---|
| 4 | The configuration is wrong. The Runner is not restarted; its message is kept for the page |
| 5 | The Runner needs a registration ticket. It is restarted when the ticket file has changed |
| 6 | The identity channel closed while the Runner was running. The Runner is restarted, and a new channel is set up |
| Any other | The Runner is restarted after a pause that starts at 5 seconds and doubles up to 60 seconds. After 12 restarts in a row the pause is 10 minutes. A run of 60 seconds or longer starts the count again |
- **GitHub.** `src/main/runner-github.ts` registers the Runner with a GitHub
  repository. The registration token is passed to the Runner in a file that
  only the user may read; the file is removed when the registration command has
  ended.
- **What the page sees.** The page receives the fields that
  `publicConfig()` in `src/main/runner-policy.ts` names, and the status of the
  Runner. The job output shown in the page is read from the Runner's job
  records by `src/main/runner-jobfile.ts`.
- **The data directory of the Runner is closed to the file channels of the
  development environment** (`isRunnerDataPath()` in `src/main/runner-policy.ts`).

The Runner runs only in a package that can be debugged. In a package from the
release build mode the system does not let it run; see [build.md](build.md).

## 6. HUE environments

HUE (Harmony Usermode Engine) runs the software of an OCI image on the
computer without mount points, an overlay file system or a chroot. The
translation of paths is done by the runtime from the
[ohpcd-hue](https://github.com/OpenHarmonyPCDeveloper/ohpcd-hue) repository:
`hue-init` starts a program, traces it with ptrace and rewrites the path
arguments of its system calls. `src/main/hue.ts` has the engine that manages
images, builds and jobs:

- **Storage.** Images, their layers and the records of images and jobs are kept
  under `hue/` in the application's data directory. Its subdirectories include
  `blobs/`, `roots/`, `meta/`, `tmp/`, `cache/` and `transfer/`.
- **Import.** An image is pulled from a registry (manifest, manifest list and
  blobs, each checked by its SHA-256), or imported from a tar archive in the
  format of `docker save` or of an OCI layout. The root file system is unpacked
  layer by layer; white-out files are applied.
- **Build.** An image is built from a file with the instructions `FROM`,
  `RUN`, `COPY`, `ADD`, `ENV`, `WORKDIR`, `LABEL` and `ARG`. An instruction that
  is not supported is skipped and reported.
- **Job.** A job runs as a separate `hue-init` child process. It gets a private
  home directory and a private temporary directory, a working directory of its
  own, and the variables `HUE_IMAGE_ROOT`, `HUE_JOB_HOME`, `HUE_JOB_TMP` and
  `HUE_HOME_REAL`. By default its directories are removed when it has ended.
- **Terminal in an environment.** A terminal session with a HUE environment
  starts the shell of the image through `hue-init`.
- **Task environment.** `src/main/task-env.ts` and `src/main/task-runner.ts`
  run a task that the ECS control plane has dispatched: the clean-up command
  of the user, the environment of the chosen image, the steps of the task, the
  second clean-up command, and the removal of expired task directories.

<!-- Exit codes and pauses: constants and the exit handler in src/main/runner-host.ts. -->

## 7. Development environment

`src/main/devenv.ts` provides the tools of the development environment page:

- streaming execution of a command, line by line, with cancel, exit code and
  duration;
- file access that is limited to the user's home directory and the
  application's data directory, with a rolling backup before a file is written;
- detection of the installed tools (among them a shell, a package manager,
  Python and Conan);
- package operations and the list of the globally installed npm packages;
- the discovery document for the development environment, which comes from a
  server and has a copy in `discovery-seed.ts` for the first start.

The environment variable editor changes the shell configuration files in the
user's home directory.

## 8. Remote desktop

| Protocol | How it is shown |
|---|---|
| RDP | The main process loads `librdp_node.so`, a module built from FreeRDP 3 (`packaging/rdp/`). It sends each frame to the page as an image buffer over the channel `rdp:event`, and the page sends mouse and key events back over `rdp:mouse` and `rdp:key`. `rdp:selftest` checks whether the module works |
| VNC | The page uses noVNC, which speaks WebSocket. For each connection the main process opens a WebSocket server on the loopback interface and passes everything between it and the TCP port of the VNC server (`src/main/vnc-bridge.ts`) |

## 9. Plugins and agents

- **Plugins** (`src/main/plugins.ts`). A plugin has a manifest with an id, a
  version, the permissions it needs and what it contributes. It runs in a
  context created with `node:vm`, and receives only the interfaces that its
  permissions allow; a plugin without a permission gets an interface whose calls
  fail. The built-in plugins are under `plugins/` in the application directory
  (`db-plugin`, `git-plugin`, `hello`, `hello-plugin`); a user's plugins are
  under `plugins/` in the application's data directory.
- **Agents** (`src/main/agents.ts`, `src/main/acp.ts`). An agent profile names
  an agent program. The main process starts the agent and speaks the Agent
  Client Protocol with it: JSON-RPC messages, one JSON object per line. An
  agent that is part of the application runs in a utility process; an external
  agent program is started with its standard input and output connected to the
  main process.

## 10. Where data is stored

| Place | Content |
|---|---|
| The application's data directory | `sessions.json`, `known_hosts.json`, the keys of the user, `vault.json`, the session logs, `settings.json`, `layout-snapshot.json`, `agents.json`, `plugins/` and `plugins-state.json`, `hue/`, `remote-access/`, `ci-worker/`, and the Runner's data directory `ohpcd-runner/` |
| The user's home directory | `.polaris-state.json`, `.hue-bin/` with `hue-init`, the work directories of Runner jobs, and the shell configuration files changed by the environment variable editor |
| The temporary directory of the system | `pty-debug.log`, the debug log of the main process |

<!-- File names: src/main/sessions.ts, src/main/ssh.ts, src/main/vault.ts, src/main/index.ts, src/main/agents.ts, src/main/plugins.ts, src/main/hue.ts, src/main/remote-access.ts, src/main/ci-worker-js.ts, src/main/pty.ts. -->
