# Puts every build input that is not source code into the working tree. Called by scripts\build.ps1 and
# scripts\build-release.ps1. Each step is idempotent: it skips the work when its output is already in place
# and matches the recorded hash, and it exits with a non-zero code when anything is missing or wrong.
#   Electron engine libraries and runtime files    scripts\fetch-engine.ps1
#   terminal native libraries (pty, N-API bridge)  packaging\pty\build_pty.ps1
#   remote desktop library (FreeRDP)                packaging\rdp\build.ps1
#   HUE runtime (hue-init, libhueshim.so)          tools\stage-hue.ps1
#   packaged application files and Node modules    tools\stage-runtime.ps1
#   packages of the HarmonyOS project (ohpm)       scripts\install-ohpm.ps1
#   changes to packages in node_modules            tools\patch-dependencies.mjs
# The runner program is embedded by tools\embed-runner.js, which the build scripts call themselves.
# Five environment variables select a source outside the repository when the default is not what is wanted.
# Each names a directory with ready-made files, which are used instead of the download, the install or the build:
#   OHPCD_PTY_DIR      libpty_pty.so and libnapi_bridge.so          (packaging\pty\build_pty.ps1)
#   OHPCD_RDP_DIR      librdp_node.so                               (packaging\rdp\build.ps1)
#   OHPCD_HUE_DIR      hue-init and libhueshim.so                   (tools\stage-hue.ps1)
#   OHPCD_RUNTIME_DIR  an application directory: node_modules and the application files (tools\stage-runtime.ps1)
#   OHPCD_RUNNER_BIN   the runner program to embed (a file; see tools\embed-runner.js)
# ASCII-only comments: this file has no BOM, and Windows PowerShell 5.1 misparses UTF-8 comments.
param([switch]$Check)
# -Check: report which inputs are in place, change nothing, exit non-zero when one is missing.
$ErrorActionPreference = "Continue"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$appDir = "hap\ohos_hap\web_engine\src\main\resources\resfile\resources\app"
$libs = "hap\ohos_hap\electron\libs\arm64-v8a"
$steps = @(
    @{ name = "engine";  file = "scripts\fetch-engine.ps1" },
    @{ name = "pty";     file = "packaging\pty\build_pty.ps1"; prebuilt = "OHPCD_PTY_DIR" },
    @{ name = "rdp";     file = "packaging\rdp\build.ps1"; prebuilt = "OHPCD_RDP_DIR" },
    @{ name = "hue";     file = "tools\stage-hue.ps1" },
    @{ name = "runtime"; file = "tools\stage-runtime.ps1"; prebuilt = "OHPCD_RUNTIME_DIR" },
    @{ name = "ohpm";    file = "scripts\install-ohpm.ps1" },
    @{ name = "dependency changes"; file = "tools\patch-dependencies.mjs" }
)
$expected = @(
    "$libs\libelectron.so", "$libs\libffmpeg.so", "$libs\libadapter.so", "$libs\libc++_shared.so",
    "$libs\libpty_pty.so", "$libs\libnapi_bridge.so", "$libs\librdp_node.so",
    "$appDir\out\hue-init", "$appDir\out\libhueshim.so", "$appDir\libs\arm64-v8a\libhueshim.so",
    "$appDir\package.json", "$appDir\docs\MANUAL.md",
    "hap\ohos_hap\electron\oh_modules\web_engine"
)
$missing = @()
foreach ($e in $expected) { if (-not (Test-Path (Join-Path $root $e))) { $missing += $e } }
if ($Check) {
    if ($missing.Count) {
        foreach ($e in $missing) { Write-Host "missing: $e" -ForegroundColor Red }
        exit 1
    }
    Write-Host "all build inputs are in place"
    exit 0
}
$failed = @()
foreach ($s in $steps) {
    $p = Join-Path $root $s.file
    if (-not (Test-Path $p)) { Write-Host "FATAL: input script not found: $($s.file)" -ForegroundColor Red; $failed += $s.name; continue }
    Write-Host "==> build inputs: $($s.name)"
    if ($s.file -match '\.(mjs|js)$') {
        # A script for Node runs with node; everything else is a PowerShell script.
        & node $p 2>&1 | ForEach-Object { Write-Host "    $_" }
    } else {
        $arguments = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $p)
        if ($s.prebuilt -and [Environment]::GetEnvironmentVariable($s.prebuilt)) {
            $arguments += @("-PrebuiltDir", [Environment]::GetEnvironmentVariable($s.prebuilt))
        }
        & powershell @arguments 2>&1 | ForEach-Object { Write-Host "    $_" }
    }
    if ($LASTEXITCODE -ne 0) { Write-Host "FATAL: build input '$($s.name)' failed ($($s.file))" -ForegroundColor Red; $failed += $s.name }
}
foreach ($e in $expected) { if (-not (Test-Path (Join-Path $root $e))) { Write-Host "FATAL: build input missing after the steps ran: $e" -ForegroundColor Red; $failed += $e } }
if ($failed.Count) { exit 1 }
Write-Host "build inputs are in place"
exit 0
