# Puts the Node modules and the packaged application files into the application directory of the HAP
# (hap\ohos_hap\web_engine\src\main\resources\resfile\resources\app):
#   1. npm ci --ignore-scripts installs packaging\runtime\package-lock.json into a work directory of the cache
#      directory;
#   2. the result becomes node_modules in the application directory;
#   3. every directory packaging\runtime\local\<name> is copied over node_modules\<name> (packages that are not on
#      a registry, and the HarmonyOS modifications of node-pty);
#   4. packaging\app (package.json, plugins, agent, docs\MANUAL.md) is copied into the application directory.
# Files that other steps put into the application directory are left alone. Nothing is done when a stamp in the
# cache directory shows that the inputs (lock file, local, packaging\app) have not changed since the last run;
# -Force runs the steps again.
# With -PrebuiltDir <directory>, node_modules and the application files are copied from a ready-made application
# directory (the files of packaging\app by relative path, and its node_modules); nothing is installed. The stamp
# is removed, so that the next run without -PrebuiltDir installs from the lock file again.
# Environment variables:
#   OHPCD_CACHE_DIR   cache directory (default %LOCALAPPDATA%\ohpcd\cache\polaristerm)
#   npm_config_cache  set by this script to <cache>\runtime\npm-cache for the install
# Any failing step ends the script with exit code 1.
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
param(
    [switch]$Force,
    [string]$PrebuiltDir = ""
)
$ErrorActionPreference = "Continue"
$started = Get-Date

function Fail([string]$m) { Write-Host "stage-runtime.ps1: $m" -ForegroundColor Red; exit 1 }
function Sha256([string]$p) { return (Get-FileHash -Algorithm SHA256 -Path $p).Hash.ToLower() }
function Files([string]$dir) {
    return @(Get-ChildItem -Path $dir -Recurse -File | ForEach-Object { $_.FullName.Substring($dir.Length).TrimStart("\") } | Sort-Object)
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$runtime = Join-Path $repo "packaging\runtime"
$appFiles = Join-Path $repo "packaging\app"
$appDir = Join-Path $repo "hap\ohos_hap\web_engine\src\main\resources\resfile\resources\app"
$nodeModules = Join-Path $appDir "node_modules"
$lockFile = Join-Path $runtime "package-lock.json"
$local = Join-Path $runtime "local"
foreach ($f in @((Join-Path $runtime "package.json"), $lockFile, $local, (Join-Path $appFiles "package.json"))) {
    if (-not (Test-Path $f)) { Fail "not found: $f" }
}

$cache = $env:OHPCD_CACHE_DIR
if (-not $cache) { $cache = Join-Path $env:LOCALAPPDATA "ohpcd\cache\polaristerm" }
$work = Join-Path $cache "runtime"
$stage = Join-Path $work "stage"
$stamp = Join-Path $work "staged.stamp"
New-Item -ItemType Directory -Force $work | Out-Null

if ($PrebuiltDir) {
    if (-not (Test-Path $PrebuiltDir)) { Fail "prebuilt directory not found: $PrebuiltDir" }
    if (-not (Test-Path (Join-Path $PrebuiltDir "node_modules\mysql2\package.json"))) { Fail "prebuilt directory has no node_modules: $PrebuiltDir" }
    foreach ($f in (Files $appFiles)) {
        if (-not (Test-Path (Join-Path $PrebuiltDir $f))) { Fail "prebuilt directory has no ${f}: $PrebuiltDir" }
    }
    Write-Host "prebuilt  node_modules and the application files are taken from $PrebuiltDir; nothing is installed"
    if (Test-Path $nodeModules) { Remove-Item -Recurse -Force $nodeModules -ErrorAction SilentlyContinue }
    if (Test-Path $nodeModules) { Fail "the existing node_modules directory in $appDir could not be removed (files in use?)" }
    New-Item -ItemType Directory -Force $appDir | Out-Null
    robocopy (Join-Path $PrebuiltDir "node_modules") $nodeModules /MIR /NJH /NJS /NDL /NFL /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { Fail "copying node_modules from $PrebuiltDir failed (robocopy exit $LASTEXITCODE)" }
    foreach ($f in (Files $appFiles)) {
        $target = Join-Path $appDir $f
        New-Item -ItemType Directory -Force (Split-Path $target) | Out-Null
        Copy-Item -Force (Join-Path $PrebuiltDir $f) $target
    }
    if (Test-Path $stamp) { Remove-Item $stamp -Force }
    $count = (Files $nodeModules).Count
    Write-Host "node_modules: $count files; application files taken from $PrebuiltDir"
    exit 0
}

# One value for all inputs: the relative path and the SHA-256 of every file.
$lines = @()
foreach ($pair in @(@("runtime", $runtime), @("app", $appFiles))) {
    foreach ($f in (Files $pair[1])) { $lines += ($pair[0] + "|" + $f + "|" + (Sha256 (Join-Path $pair[1] $f))) }
}
$hasher = New-Object System.Security.Cryptography.SHA256Managed
$fingerprint = [System.BitConverter]::ToString($hasher.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($lines -join "`n"))).Replace("-", "").ToLower()
if (-not $Force -and (Test-Path $stamp) -and (Test-Path (Join-Path $nodeModules "node-pty\lib\utils.js")) -and (Test-Path (Join-Path $appDir "package.json"))) {
    if ((Get-Content -Raw $stamp).Trim() -eq $fingerprint) {
        Write-Host "node_modules and the application files are already in place and match packaging\runtime and packaging\app; nothing to do."
        exit 0
    }
}

# 1. Node modules from the lock file
$npm = Get-Command "npm.cmd" -ErrorAction SilentlyContinue
if (-not $npm) { $npm = Get-Command "npm" -ErrorAction SilentlyContinue }
if (-not $npm) { Fail "npm not found in PATH" }
New-Item -ItemType Directory -Force $stage | Out-Null
Copy-Item -Force (Join-Path $runtime "package.json") $stage
Copy-Item -Force $lockFile $stage
$env:npm_config_cache = Join-Path $work "npm-cache"
Write-Host "npm ci --ignore-scripts (packaging\runtime\package-lock.json)"
Push-Location $stage
$text = & $npm.Source ci --ignore-scripts --no-audit --no-fund 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }
$code = $LASTEXITCODE
Pop-Location
$text | Select-Object -Last 4 | ForEach-Object { Write-Host "    $_" }
if ($code -ne 0) { Fail "npm ci failed (exit $code)" }
$staged = Join-Path $stage "node_modules"
if (-not (Test-Path (Join-Path $staged "mysql2\package.json"))) { Fail "npm ci did not produce node_modules in $stage" }

# 2. Move the result into the application directory
if (Test-Path $nodeModules) { Remove-Item -Recurse -Force $nodeModules -ErrorAction SilentlyContinue }
if (Test-Path $nodeModules) { Fail "the existing node_modules directory in $appDir could not be removed (files in use?)" }
New-Item -ItemType Directory -Force $appDir | Out-Null
try {
    Move-Item $staged $nodeModules -ErrorAction Stop
} catch {
    Copy-Item -Recurse -Force $staged $nodeModules
    Remove-Item -Recurse -Force $staged -ErrorAction SilentlyContinue
}
if (-not (Test-Path (Join-Path $nodeModules "mysql2\package.json"))) { Fail "node_modules could not be moved into $appDir" }

# 3. Local packages and modifications
# The lock file has an entry with an empty name, which ConvertFrom-Json of Windows PowerShell 5.1 rejects,
# so the recorded node-pty version is read with a regular expression.
$m = [regex]::Match((Get-Content -Raw -Encoding UTF8 $lockFile), '"node_modules/node-pty"\s*:\s*\{\s*"version"\s*:\s*"([^"]+)"')
if (-not $m.Success) { Fail "node_modules/node-pty is not recorded in $lockFile" }
$locked = $m.Groups[1].Value
foreach ($pkg in @(Get-ChildItem -Path $local -Directory)) {
    $target = Join-Path $nodeModules $pkg.Name
    if ($pkg.Name -eq "node-pty") {
        $installed = (Get-Content -Raw -Encoding UTF8 (Join-Path $target "package.json") | ConvertFrom-Json).version
        if ($installed -ne $locked) { Fail "node-pty $installed is installed but local\node-pty holds the modifications for version $locked" }
    }
    New-Item -ItemType Directory -Force $target | Out-Null
    Copy-Item -Path (Join-Path $pkg.FullName "*") -Destination $target -Recurse -Force
}

# 4. Application files
Copy-Item -Path (Join-Path $appFiles "*") -Destination $appDir -Recurse -Force
foreach ($f in @("package.json", "docs\MANUAL.md")) {
    if (-not (Test-Path (Join-Path $appDir $f))) { Fail "$f is missing in $appDir after copying packaging\app" }
}

Set-Content -Path $stamp -Value $fingerprint -Encoding ASCII
$count = (Files $nodeModules).Count
$packages = @(Get-ChildItem -Path $nodeModules -Directory | ForEach-Object {
    if ($_.Name.StartsWith("@")) { Get-ChildItem -Path $_.FullName -Directory } else { $_ }
}).Count
$elapsed = [int]((Get-Date) - $started).TotalSeconds
Write-Host "node_modules: $packages packages, $count files; application files copied from packaging\app; $elapsed s"
exit 0
