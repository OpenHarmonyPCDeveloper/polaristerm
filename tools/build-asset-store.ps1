# tools/build-asset-store.ps1 - build the Asset Store Kit native module (native/asset-store/asset_store.c).
# Output: hap/ohos_hap/electron/libs/arm64-v8a/libohasset.so (same directory as the RDP native module; packaged
# into the HAP and loaded by the main process through process.dlopen, see src/main/runner-keystore.ts).
# The libs directory is not tracked by git: rebuild before packaging. ASCII only on purpose (Windows PowerShell 5.1
# reads a BOM-less script in the ANSI code page).
param([string]$SdkRoot = '')
# 'Stop' would turn the compiler's stderr (warnings included) into a terminating error; failures are raised below explicitly.
$ErrorActionPreference = 'Continue'

$aiRoot = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $aiRoot 'hap\ohos_hap\electron\libs\arm64-v8a'
$out = Join-Path $outDir 'libohasset.so'
$log = Join-Path $aiRoot 'build-asset-store.log'

if (-not $SdkRoot) {
  $cands = @("${env:ProgramFiles}\Huawei\DevEco Studio\sdk\default\openharmony\native", 'C:\DevEco Studio\sdk\default\openharmony\native')
  foreach ($c in $cands) { if (Test-Path (Join-Path $c 'llvm\bin\clang.exe')) { $SdkRoot = $c; break } }
}
if (-not $SdkRoot -or -not (Test-Path (Join-Path $SdkRoot 'llvm\bin\clang.exe'))) { throw "HarmonyOS NDK (clang) not found; pass -SdkRoot <native dir>" }
$clang = Join-Path $SdkRoot 'llvm\bin\clang.exe'
$nm = Join-Path $SdkRoot 'llvm\bin\llvm-nm.exe'
$readelf = Join-Path $SdkRoot 'llvm\bin\llvm-readelf.exe'
$sysroot = Join-Path $SdkRoot 'sysroot'
if (-not (Test-Path (Join-Path $sysroot 'usr\lib\aarch64-linux-ohos\libasset_ndk.z.so'))) { throw "libasset_ndk.z.so (Asset Store Kit client library) is missing from this NDK" }

Set-Content -Path $log -Value "start $(Get-Date -Format o) sdk=$SdkRoot"
New-Item -ItemType Directory -Force $outDir | Out-Null
Remove-Item -Force $out -ErrorAction SilentlyContinue

# The source is named by its path from the repository root, and the compiler runs there: it records the name of
# the source file in the library, and an absolute path would put the directory of the checkout into the package
# and make the library differ between checkouts.
# Same flags as packaging\pty\build_pty.ps1, plus the Asset Store Kit client library.
$clangArgs = @(
  '--target=aarch64-linux-ohos',
  "--sysroot=$sysroot",
  '-fPIC', '-shared', '-O2', '-Wall', '-Wextra', '-std=c11',
  'native\asset-store\asset_store.c',
  '-o', $out,
  '-l:libasset_ndk.z.so'
)
Push-Location $aiRoot
& $clang @clangArgs 2>&1 | Add-Content $log
$compileExit = $LASTEXITCODE
Pop-Location
if ($compileExit -ne 0) { Add-Content $log "compile exit=$compileExit"; throw "compile failed, see $log" }
Add-Content $log "compile exit=0"

# Check 1: no undefined napi_* symbol may remain (see hap/napi_bridge.c: the ArkTS implementation would bind them).
$undefNapi = & $nm -u $out 2>&1 | Select-String 'napi_'
if ($undefNapi) { $undefNapi | Add-Content $log; throw "libohasset.so still has undefined napi_* symbols" }
Add-Content $log "undefined napi_*: none"

# Check 2: the client library must be a dependency and node's entry point must be exported.
$dynamic = & $readelf -d $out 2>&1
$dynamic | Select-String -Pattern 'NEEDED|SONAME' | Add-Content $log
if (-not ($dynamic | Select-String 'libasset_ndk\.z\.so')) { throw "libohasset.so is not linked against libasset_ndk.z.so" }
$exported = & $nm -D --defined-only $out 2>&1 | Select-String ' T napi_register_module_v1$'
if (-not $exported) { throw "libohasset.so does not export napi_register_module_v1" }
Add-Content $log ("size=" + (Get-Item $out).Length + " sha256=" + (Get-FileHash $out -Algorithm SHA256).Hash.ToLower())
Add-Content $log "done $(Get-Date -Format o)"
Write-Output ("libohasset.so built: {0} bytes" -f (Get-Item $out).Length)
