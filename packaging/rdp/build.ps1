# Builds the remote desktop library librdp_node.so for HarmonyOS (arm64-v8a) and installs it at
# hap\ohos_hap\electron\libs\arm64-v8a\librdp_node.so. With no arguments it performs the whole process:
#   1. download the FreeRDP sources and the OpenSSL package recorded in deps\rdp.json into the cache directory
#      (a file that is already there with the recorded SHA-256 is used again);
#   2. unpack the sources into the cache directory and apply packaging\rdp\freerdp-ohos.patch;
#   3. configure FreeRDP and compile libfreerdp3.a, libfreerdp-client3.a and libwinpr3.a (configure.ps1);
#   4. compile packaging\rdp\rdp-node and link everything into one library (rdp-node\build.ps1);
#   5. check the library and copy it to hap\ohos_hap\electron\libs\arm64-v8a\.
# The library in the working tree is left as it is when its SHA-256 equals artifact.sha256 in deps\rdp.json;
# -Force builds it again.
# With -PrebuiltDir <directory>, the library is taken from that directory (librdp_node.so) and nothing is
# downloaded or compiled. The checks in step 4 are the same, so the NDK is needed for its inspection tools.
# Environment variables:
#   DEVECO_STUDIO_HOME  installation directory of DevEco Studio (otherwise the usual locations are tried)
#   OHPCD_OPENSSL_DIR   unpacked OpenSSL (lib\libcrypto.a, lib\libssl.a, include) to use instead of the download
#   OHPCD_CACHE_DIR     cache directory (default %LOCALAPPDATA%\ohpcd\cache\polaristerm)
# Any failing step ends the script with exit code 1.
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
param(
    [switch]$Force,                                  # build even when the library in the working tree has the recorded SHA-256
    [switch]$Strict,                                 # exit with code 1 when the built library has another SHA-256 than the recorded one
    [string]$SdkRoot = "",                            # HarmonyOS NDK (its "native" directory); default: the NDK of DevEco Studio
    [string]$PrebuiltDir = ""                   # directory with a ready-made librdp_node.so; nothing is compiled
)
$ErrorActionPreference = "Continue"
$started = Get-Date

function Fail([string]$m) { Write-Host "build.ps1: $m" -ForegroundColor Red; exit 1 }
function Sha256([string]$p) { return (Get-FileHash -Algorithm SHA256 -Path $p).Hash.ToLower() }
function ToWindows([string]$p) { return $p.Replace("/", "\") }

# Runs a console program, writes its complete output to $log and returns its exit code.
function Run([string]$exe, [string[]]$cmdArgs, [string]$log) {
    $text = & $exe @cmdArgs 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }
    $code = $LASTEXITCODE
    if ($log) { $text | Set-Content -Path $log -Encoding UTF8 }
    return $code
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$depsPath = Join-Path $repo "deps\rdp.json"
if (-not (Test-Path $depsPath)) { Fail "not found: deps\rdp.json" }
$deps = Get-Content -Raw -Encoding UTF8 $depsPath | ConvertFrom-Json

$out = Join-Path $repo (ToWindows $deps.artifact.file)
$recorded = $deps.artifact.sha256
if ($recorded -and -not $Force -and -not $PrebuiltDir -and (Test-Path $out) -and ((Sha256 $out) -eq $recorded)) {
    Write-Host "librdp_node.so is present and has the SHA-256 recorded in deps\rdp.json ($( $recorded.Substring(0, 16) )...); nothing to build."
    exit 0
}

# HarmonyOS NDK
if (-not $SdkRoot) {
    $candidates = @()
    if ($env:DEVECO_STUDIO_HOME) { $candidates += $env:DEVECO_STUDIO_HOME }
    $candidates += @((Join-Path $env:ProgramFiles "Huawei\DevEco Studio"), "C:\DevEco Studio", (Join-Path $env:LOCALAPPDATA "Huawei\DevEco Studio"))
    foreach ($c in $candidates) {
        $n = Join-Path $c "sdk\default\openharmony\native"
        if (Test-Path (Join-Path $n "build\cmake\ohos.toolchain.cmake")) { $SdkRoot = $n; break }
    }
}
$cmake = Join-Path $SdkRoot "build-tools\cmake\bin\cmake.exe"
$ninja = Join-Path $SdkRoot "build-tools\cmake\bin\ninja.exe"
$readelf = Join-Path $SdkRoot "llvm\bin\llvm-readelf.exe"
$nm = Join-Path $SdkRoot "llvm\bin\llvm-nm.exe"
foreach ($f in @($cmake, $ninja, $readelf, $nm, (Join-Path $SdkRoot "build\cmake\ohos.toolchain.cmake"), (Join-Path $SdkRoot "llvm\bin\clang.exe"))) {
    if (-not (Test-Path $f)) { Fail "HarmonyOS NDK not found ($f); install DevEco Studio or pass -SdkRoot <...>\openharmony\native" }
}
$clangVersion = (& (Join-Path $SdkRoot "llvm\bin\clang.exe") --version 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } } | Select-Object -First 1)
$jobs = [int]$env:NUMBER_OF_PROCESSORS
if ($jobs -lt 1) { $jobs = 4 }

# Cache directory
if (-not $PrebuiltDir) {
    $cache = $env:OHPCD_CACHE_DIR
    if (-not $cache) { $cache = Join-Path $env:LOCALAPPDATA "ohpcd\cache\polaristerm" }
    $work = Join-Path $cache "rdp"
    $srcParent = Join-Path $work "src"
    $src = Join-Path $srcParent "FreeRDP"
    $ssl = Join-Path $work "openssl"
    $bld = Join-Path $work "b\freerdp"
    $bldNode = Join-Path $work "b\rdp-node"
    $logs = Join-Path $work "logs"
    foreach ($d in @((Join-Path $cache "rdp\downloads"), $work, $logs)) {
        New-Item -ItemType Directory -Force $d | Out-Null
    }
    foreach ($t in @("git.exe", "curl.exe")) {
        if (-not (Get-Command $t -ErrorAction SilentlyContinue)) { Fail "$t not found in PATH" }
    }
    # Archive extraction. The tar of Windows is used when present; GNU tar needs --force-local for paths with a drive letter.
    $tar = Join-Path $env:SystemRoot "System32\tar.exe"
    $tarArgs = @()
    if (-not (Test-Path $tar)) {
        if (-not (Get-Command "tar.exe" -ErrorAction SilentlyContinue)) { Fail "tar.exe not found" }
        $tar = (Get-Command "tar.exe").Source
        $v = (& $tar --version 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } } | Select-Object -First 1)
        if ("$v" -match "GNU") { $tarArgs = @("--force-local") }
    }
    function Unpack([string]$archive, [string]$dir) {
        return (Run $tar ($tarArgs + @("-xzf", $archive, "-C", $dir)) "")
    }

    # Downloads a recorded archive unless the cache already holds it with the recorded SHA-256.
    function Fetch($entry, [string]$name) {
        $target = Join-Path $cache (ToWindows $entry.cache)
        if ((Test-Path $target) -and ((Sha256 $target) -eq $entry.sha256)) {
            Write-Host "$($name): using $($entry.cache) from the cache directory (SHA-256 matches)"
            return $target
        }
        $part = "$target.part"
        Write-Host "$($name): downloading $($entry.url)"
        $code = Run "curl.exe" @("--fail", "--location", "--silent", "--show-error", "--retry", "3", "--output", $part, [string]$entry.url) ""
        if ($code -ne 0) { Fail "$($name): download failed (curl exit $code): $($entry.url)" }
        $h = Sha256 $part
        if ($h -ne $entry.sha256) { Fail "$($name): the download has SHA-256 $h, expected $($entry.sha256): $($entry.url)" }
        Move-Item -Force $part $target
        return $target
    }

    Write-Host "== 1. Sources and OpenSSL =="
    $freerdpArchive = Fetch $deps.freerdp.source "FreeRDP"
    if ($env:OHPCD_OPENSSL_DIR) {
        $ssl = $env:OHPCD_OPENSSL_DIR
        Write-Host "OpenSSL: using OHPCD_OPENSSL_DIR"
    } else {
        $opensslArchive = Fetch $deps.openssl.source "OpenSSL"
        if (Test-Path $ssl) { Remove-Item -Recurse -Force $ssl -ErrorAction SilentlyContinue }
        New-Item -ItemType Directory -Force $ssl | Out-Null
        $code = Unpack $opensslArchive $ssl
        if ($code -ne 0) { Fail "unpacking the OpenSSL package failed (tar exit $code)" }
    }
    $checked = 0
    foreach ($f in @($deps.openssl.static_libraries) + @($deps.openssl.headers)) {
        $p = Join-Path $ssl (ToWindows $f.path)
        if (-not (Test-Path $p)) { Fail "OpenSSL: $($f.path) is missing in $ssl" }
        if ((Sha256 $p) -ne $f.sha256) { Fail "OpenSSL: $($f.path) differs from deps\rdp.json; use the recorded package or set OHPCD_OPENSSL_DIR to an unpacked copy of it" }
        $checked++
    }
    Write-Host "OpenSSL $($deps.openssl.version): $($checked) files match deps\rdp.json ($ssl)"

    if (Test-Path $srcParent) { Remove-Item -Recurse -Force $srcParent -ErrorAction SilentlyContinue }
    New-Item -ItemType Directory -Force $srcParent | Out-Null
    $code = Unpack $freerdpArchive $srcParent
    if ($code -ne 0) { Fail "unpacking the FreeRDP sources failed (tar exit $code)" }
    $top = Join-Path $srcParent ("FreeRDP-" + $deps.freerdp.commit)
    if (-not (Test-Path (Join-Path $top "CMakeLists.txt"))) { Fail "the FreeRDP archive does not contain the directory FreeRDP-$($deps.freerdp.commit)" }
    Rename-Item $top "FreeRDP"
    $patch = Join-Path $repo (ToWindows $deps.freerdp.patch.file)
    if ((Sha256 $patch) -ne $deps.freerdp.patch.sha256) { Fail "$($deps.freerdp.patch.file) differs from deps\rdp.json" }
    $env:GIT_CEILING_DIRECTORIES = $srcParent
    Push-Location $src
    $code = Run "git.exe" @("-c", "core.autocrlf=false", "apply", "--whitespace=nowarn", $patch) ""
    Pop-Location
    if ($code -ne 0) { Fail "applying $($deps.freerdp.patch.file) failed (git apply exit $code)" }
    $patched = Join-Path $src (ToWindows $deps.freerdp.patch.result.file)
    if ((Sha256 $patched) -ne $deps.freerdp.patch.result.sha256) { Fail "$($deps.freerdp.patch.result.file) differs from deps\rdp.json after applying the patch" }
    Write-Host "FreeRDP $($deps.freerdp.version) at commit $($deps.freerdp.commit) with $($deps.freerdp.patch.file) ($src)"

    Write-Host "== 2. FreeRDP =="
    Write-Host "Toolchain: $clangVersion"
    $log = Join-Path $logs "configure-freerdp.log"
    & (Join-Path $PSScriptRoot "configure.ps1") -SourceDir $src -BuildDir $bld -OpenSslDir $ssl -SdkRoot $SdkRoot -Log $log
    if ($LASTEXITCODE -ne 0) { Fail "configuring FreeRDP failed, see $log" }
    Write-Host "Compiling FreeRDP with $jobs jobs ..."
    $log = Join-Path $logs "build-freerdp.log"
    $code = Run $ninja @("-C", $bld, "-j", "$jobs", "freerdp", "freerdp-client", "winpr") $log
    if ($code -ne 0) { Fail "compiling FreeRDP failed (ninja exit $code), see $log" }
    foreach ($l in @("libfreerdp\libfreerdp3.a", "client\common\libfreerdp-client3.a", "winpr\libwinpr\libwinpr3.a")) {
        if (-not (Test-Path (Join-Path $bld $l))) { Fail "FreeRDP did not produce $l" }
    }

    Write-Host "== 3. librdp_node.so =="
    $log = Join-Path $logs "build-rdp-node.log"
    & (Join-Path $PSScriptRoot "rdp-node\build.ps1") -BuildDir $bldNode -SdkRoot $SdkRoot -FreerdpSourceDir $src -FreerdpBuildDir $bld -OpenSslDir $ssl -Log $log
    if ($LASTEXITCODE -ne 0) { Fail "building librdp_node.so failed, see $log" }
    $node = Join-Path $bldNode "rdp-node.node"
} else {
    $node = Join-Path $PrebuiltDir "librdp_node.so"
    if (-not (Test-Path $node)) { Fail "prebuilt library not found: $node" }
    Write-Host "prebuilt  librdp_node.so is taken from $PrebuiltDir; nothing is compiled"
}

Write-Host "== 4. Checks =="
$header = (& $readelf -h $node 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }) -join "`n"
foreach ($pattern in @("Class:\s+ELF64", "Type:\s+DYN", "Machine:\s+AArch64")) {
    if ($header -notmatch $pattern) { Fail "rdp-node.node is not an ELF64 AArch64 shared object ($pattern)" }
}
$dynamic = (& $readelf -d $node 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }) -join "`n"
$needed = @([regex]::Matches($dynamic, 'NEEDED\)\s+Shared library:\s+\[([^\]]+)\]') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
if (($needed -join ",") -ne "libc.so,libz.so") { Fail "rdp-node.node needs [$($needed -join ', ')]; expected only libz.so and libc.so" }
$defined = (& $nm -D --defined-only $node 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }) -join "`n"
if ($defined -notmatch "\bnapi_register_module_v1\b") { Fail "rdp-node.node does not export napi_register_module_v1" }
$undefined = @(& $nm -D --undefined-only $node 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } } | Where-Object { $_ -match "\snapi_" })
if ($undefined.Count -gt 0) { Fail "rdp-node.node has undefined napi_* symbols, for example $($undefined[0].Trim())" }
Write-Host "ELF64 AArch64 shared object; needs libz.so and libc.so; exports napi_register_module_v1; no undefined napi_* symbols"

Write-Host "== 5. Install =="
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
Copy-Item -Force $node $out
$hash = Sha256 $out
$elapsed = [int]((Get-Date) - $started).TotalSeconds
if ($PrebuiltDir) {
    Write-Host "librdp_node.so: taken from $PrebuiltDir ($($hash.Substring(0, 16))..., $((Get-Item $out).Length) bytes)"
    exit 0
}
if ($recorded -eq $hash) {
    Write-Host "librdp_node.so: SHA-256 equals deps\rdp.json ($($hash.Substring(0, 16))...), $((Get-Item $out).Length) bytes, $elapsed s"
} elseif ($recorded) {
    Write-Host "librdp_node.so: SHA-256 $($hash.Substring(0, 16))... differs from deps\rdp.json ($($recorded.Substring(0, 16))...), $((Get-Item $out).Length) bytes, $elapsed s" -ForegroundColor Yellow
    Write-Host "The toolchain or an input differs from the build that was recorded. Logs: $logs" -ForegroundColor Yellow
    if ($Strict) { exit 1 }
} else {
    Write-Host "librdp_node.so: SHA-256 $($hash.Substring(0, 16))..., $((Get-Item $out).Length) bytes, $elapsed s; deps\rdp.json records no SHA-256 yet" -ForegroundColor Yellow
}
exit 0
