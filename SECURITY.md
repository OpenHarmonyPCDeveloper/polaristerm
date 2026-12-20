# Security policy

[English](SECURITY.md) | [简体中文](SECURITY.zh-CN.md)

## Supported versions

Only the most recent release of PolarisTerm receives security fixes.

## Reporting a vulnerability

Report a security problem by email to **goblinrs@foxmail.com**, or through the
private reporting form of this repository ("Security" tab, "Report a
vulnerability").

Please do not open a public issue for a security problem. Include a
description, the affected version or commit, steps to reproduce, and the
impact you believe it has. You can expect an initial reply within 3 working
days. If a fix is warranted, a patch release is issued and the reporter is
credited in the release notes unless they prefer otherwise.

## Scope

Of particular interest for this project:

- any way to make the main process run code, or accept an IPC call, for a page other than the application's own window;
- any way to read what the credential vault, the key store of the system or the application's data directory hold (saved passwords, private keys, the worker token and the registration ticket of the embedded Runner);
- any way to reach development-only code (the direct test channel, the Runner binary override) from a package that was built without it;
- any way to use the remote access service without a trusted key, or to get a channel from it other than an interactive terminal session;

Out of scope: Issues in third-party dependencies (report them to the projects upstream), issues in the embedded Runner
(report them to the `ohpcd-runner` repository), and findings that require physical access to an
unlocked machine.
