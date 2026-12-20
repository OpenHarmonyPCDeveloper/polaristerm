# Contributing

[English](CONTRIBUTING.md) | [简体中文](CONTRIBUTING.zh-CN.md)

Thanks for helping build PolarisTerm.

## Before you start

- Read `README.md`, [docs/architecture.md](docs/architecture.md) and
  [docs/security.md](docs/security.md).
- For a larger change, open an issue that describes the problem and the
  approach before writing code.

## Development

The build runs on Windows and needs Node.js, Python and DevEco Studio. The
requirements, including the signing material, are listed in
[docs/build.md](docs/build.md). `npm ci` installs the development dependencies.

```powershell
npm ci
npm run typecheck
npm test
powershell -File scripts\build.ps1 -NoInstall -NoDevChannel
python scripts\scan_before_commit.py
```

- `npm run typecheck` type-checks the main process code, the preload script and
  the renderer. It currently reports errors that were present before the code
  moved into this repository; they are being resolved. A change must not add
  to them.
- `npm test` runs the unit tests under `tests/unit/`.
- `scripts\build.ps1` builds the application package and runs the checks on it.
  `-NoInstall` builds and checks without installing the package on a device.
  `-NoDevChannel` leaves the development-only code out of the bundles; this is
  the build for a computer that takes CI jobs. Without it the package contains
  the direct test channel, which listens on every network interface without
  authentication and is meant for automation on a test device.
  [docs/build.md](docs/build.md) describes both builds.
- `scripts\scan_before_commit.py` scans the files that are about to be
  committed and exits with status 1 when it finds credentials, an assigned
  token or password, an internal address, a personal path, or a file name that
  must not be committed. It prints `path:line [category]` and nothing else; the
  categories are listed at the top of the script. CI runs it with `--all` over
  every tracked file.
- A line that contains the marker `scan-allow` is not reported for the
  assignment, internal address and personal path categories. Use the marker for
  an example in a comment or for a pattern in a tool. It does not skip the
  credential, password-in-document and file name categories.

## Documentation

Documentation lives under `docs/` and follows these rules:

- Each document under `docs/` exists in English, under the plain name, and in
  Chinese, under a name that ends in `.zh-CN.md`. The two versions have the
  same sections in the same order. A change to one is made to the other in the
  same pull request.
- A change in behaviour is a change in documentation. Update the document that
  describes the behaviour in the same pull request.
- State only what the code does. Cite the source file in an HTML comment next
  to a table that enumerates flags, variables or exit codes.
- Documents contain neither personal paths nor internal addresses. The scan
  reports both.

## Pull requests

1. Keep one logical change per pull request.
2. Add or update tests for the behaviour you change. CI runs the type check,
   the unit tests and the scan.
3. Do not commit credentials, private addresses or personal data, and do not
   commit packages, signing material or native libraries.
4. Follow the existing code style and keep comments in the same language and
   density as the surrounding code.

## Developer Certificate of Origin

This project uses the DCO instead of a CLA. Every commit must carry a
`Signed-off-by:` line:

```
git commit -s -m "your message"
```

By signing off you certify that you have the right to submit the patch under
the project's license (the full text is at https://developercertificate.org/).

## Code of conduct

Participation in this project is governed by the [Code of Conduct](CODE_OF_CONDUCT.md).
