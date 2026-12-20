# Runtime Node modules

`tools\stage-runtime.ps1` produces `node_modules` of the application directory
(`hap\ohos_hap\web_engine\src\main\resources\resfile\resources\app`) from this directory:

1. `npm ci --ignore-scripts` installs the registry packages recorded in `package-lock.json` into a work
   directory of the cache directory.
2. The result replaces `node_modules` in the application directory.
3. Every directory under `local\` is copied over the package of the same name in `node_modules`.
4. The application files in `..\app` (`package.json`, `plugins\`, `agent\`, `docs\MANUAL.md`) are copied into
   the application directory.

Files that other steps put into the application directory are left alone. The script records which inputs it
used; a second run does nothing until `package-lock.json`, `local\` or `..\app` changes.

## package.json and package-lock.json

The direct dependencies are `mysql2`, `pg`, `ssh2` and `node-pty`; `node-pty` is an alias of
`@ohos-ports/node-pty`, the HarmonyOS port of node-pty. The other packages follow from these four.

Install scripts are not run: nothing is compiled inside the application directory.

The lock file leaves out the packages that only serve to build native add-ons and that the application does
not load: `node-addon-api` (a dependency of node-pty) and `cpu-features` with `nan` and `buildcheck` (optional
dependencies of ssh2).

`@ohos-ports/node-pty` contains its prebuilt binaries for every supported platform, about 58 MB in total,
including the ones for Windows. They are part of the package as it is published and stay in place.

## local\

| Directory | Files | What it is |
|---|---|---|
| `freerdp3` | `package.json` | N-API module of FreeRDP 3.4.0 for HarmonyOS (arm64-v8a). It needs `libfreerdp3.so.3` and `libwinpr3.so.3`, which the application does not ship, so it only works where these libraries exist. `src\main\rdp-bridge.ts` loads it when the application does not run on HarmonyOS; there the remote desktop library is `librdp_node.so` from `packaging\rdp`. The module is not built from this repository, and its binary (`rdp-node.node`) is not part of the repository: a developer who needs the remote desktop connection on another system puts that file next to `package.json`. |
| `node-pty` | `lib\unixTerminal.js`, `lib\utils.js` | The HarmonyOS modifications of `@ohos-ports/node-pty`; they replace these two files of the installed package. |

### The two modified files of node-pty

`lib\utils.js` loads the native module on HarmonyOS from `libpty_pty.so` in the library directories of the
installed application, after loading `libnapi_bridge.so` from the same directory; module paths are built
without a double slash and are also tried with their absolute path. Attempts and failures are written to
`pty-debug.log` in the temporary directory.

`lib\unixTerminal.js` connects the master side of the pseudo-terminal to a stream that is based on
`fs.read` and `fs.write` instead of `tty.ReadStream`. It reads until nothing more is available and emits one
combined chunk per cycle.

The stage script stops when the installed node-pty does not have the version recorded in the lock file,
because these two files belong to that version.
