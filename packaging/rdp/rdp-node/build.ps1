# Step of packaging\rdp\build.ps1: configure and build the N-API module rdp-node.node in this directory, linking
# the FreeRDP and OpenSSL static libraries into it. The result is <BuildDir>\rdp-node.node; packaging\rdp\build.ps1
# installs it as librdp_node.so. Toolchain: HarmonyOS NDK (aarch64-linux-ohos), generator: Ninja.
# The file names that the compiler embeds (the __FILE__ macro) start with the labels instead of the absolute
# paths of the directories, so the module does not depend on where the sources are stored.
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
param(
    [Parameter(Mandatory = $true)][string]$BuildDir,     # build tree to create; an existing tree is removed first
    [Parameter(Mandatory = $true)][string]$SdkRoot,      # HarmonyOS NDK (its "native" directory)
    [ValidateSet("full", "sslinit", "stub", "newprobe", "winpronly", "freerdpwhole", "fullwhole")]
    [string]$Variant = "full",                          # sources and libraries to link; the application uses "full"
    [ValidateSet("undef", "e1")]
    [string]$LinkMode = "undef",                        # e1 links libelectron.so at build time
    [string]$FreerdpSourceDir = "",                     # FreeRDP sources
    [string]$FreerdpBuildDir = "",                      # FreeRDP build tree (static libraries and generated headers)
    [string]$FreerdpHeaderDir = "",                     # build tree with the generated headers; default: $FreerdpBuildDir
    [string]$OpenSslDir = "",                           # directory with lib\libcrypto.a, lib\libssl.a and include\
    [string]$ElectronLibrary = "",                      # libelectron.so for -LinkMode e1; default: the copy in hap\ohos_hap
    [string]$SourceLabel = "rdp-node",                  # replacement for this directory in embedded file names
    [string]$FreerdpLabel = "FreeRDP",                  # replacement for $FreerdpSourceDir in embedded file names
    [string]$BuildLabel = "FreeRDP-build",              # replacement for $FreerdpBuildDir and $FreerdpHeaderDir in embedded file names
    [int]$Jobs = 0,                                     # parallel compile jobs; 0: the number of processors
    [string]$Log = ""                                   # file that receives the complete CMake and Ninja output
)
$ErrorActionPreference = "Continue"

function Fail([string]$m) { Write-Host "rdp-node\build.ps1: $m" -ForegroundColor Red; exit 1 }

$cmake = Join-Path $SdkRoot "build-tools\cmake\bin\cmake.exe"
$ninja = Join-Path $SdkRoot "build-tools\cmake\bin\ninja.exe"
$toolchain = Join-Path $SdkRoot "build\cmake\ohos.toolchain.cmake"
foreach ($f in @($cmake, $ninja, $toolchain, (Join-Path $PSScriptRoot "CMakeLists.txt"), (Join-Path $PSScriptRoot "rdp_node.c"))) {
    if (-not (Test-Path $f)) { Fail "not found: $f" }
}
if ($Jobs -le 0) { $Jobs = [int]$env:NUMBER_OF_PROCESSORS }
if ($Jobs -le 0) { $Jobs = 4 }

$bin = (Join-Path $SdkRoot "build-tools\cmake\bin").Replace("\", "/")
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..")).Path
if (-not $ElectronLibrary) { $ElectronLibrary = Join-Path $repo "hap\ohos_hap\electron\libs\arm64-v8a\libelectron.so" }

function Fwd([string]$p) { return $p.Replace("\", "/").TrimEnd("/") }

$cmakeArgs = @(
    "-G", "Ninja",
    "-DCMAKE_MAKE_PROGRAM=$bin/ninja.exe",
    "-DRDP_VARIANT=$Variant", "-DRDP_LINK_MODE=$LinkMode",
    "-DOHOS_STL=c++_shared", "-DOHOS_ARCH=arm64-v8a", "-DOHOS_PLATFORM=OHOS",
    "-DCMAKE_TOOLCHAIN_FILE=$(Fwd $toolchain)",
    "-DCMAKE_BUILD_TYPE=Release",
    "-DELECTRON_LIBRARY=$(Fwd $ElectronLibrary)"
)
if ($FreerdpSourceDir) { $cmakeArgs += "-DFREERDP_SOURCE_DIR=$(Fwd $FreerdpSourceDir)" }
if ($FreerdpBuildDir) { $cmakeArgs += "-DFREERDP_BUILD_DIR=$(Fwd $FreerdpBuildDir)" }
if ($FreerdpHeaderDir) { $cmakeArgs += "-DFREERDP_HEADER_DIR=$(Fwd $FreerdpHeaderDir)" }
if ($OpenSslDir) { $cmakeArgs += "-DOPENSSL_ROOT_DIR=$(Fwd $OpenSslDir)" }

# The toolchain puts its own release flags (-O2 -DNDEBUG) in front of this value.
$maps = @()
if ($SourceLabel) {
    $maps += "-ffile-prefix-map=$(Fwd $PSScriptRoot)=$SourceLabel"
}
if ($FreerdpLabel) {
    $seen = @{}
    foreach ($pair in @(@($FreerdpSourceDir, $FreerdpLabel), @($FreerdpBuildDir, $BuildLabel), @($FreerdpHeaderDir, $BuildLabel), @($OpenSslDir, "OpenSSL"))) {
        if ($pair[0] -and -not $seen.ContainsKey($pair[0])) {
            $seen[$pair[0]] = $true
            $maps += "-ffile-prefix-map=$(Fwd $pair[0])=$($pair[1])"
        }
    }
}
if ($maps.Count -gt 0) { $cmakeArgs += "-DCMAKE_C_FLAGS_RELEASE=$($maps -join ' ')" }
$cmakeArgs += (Fwd $PSScriptRoot)

if (Test-Path $BuildDir) { Remove-Item -Recurse -Force $BuildDir -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Force $BuildDir | Out-Null
$text = @()
Push-Location $BuildDir
$text += & $cmake @cmakeArgs 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }
$code = $LASTEXITCODE
if ($code -eq 0) {
    $text += & $ninja -j $Jobs 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }
    $code = $LASTEXITCODE
}
Pop-Location
if ($Log) { $text | Set-Content -Path $Log -Encoding UTF8 }
$text | Select-Object -Last 6 | ForEach-Object { Write-Host "    $_" }
if ($code -ne 0) {
    $where = ""
    if ($Log) { $where = ", see $Log" }
    Fail ("the build failed (exit $code)$where")
}
$node = Join-Path $BuildDir "rdp-node.node"
if (-not (Test-Path $node)) { Fail "rdp-node.node was not produced in $BuildDir" }
Write-Host ("rdp-node\build.ps1: built " + $node + " (" + (Get-Item $node).Length + " bytes)")
exit 0
