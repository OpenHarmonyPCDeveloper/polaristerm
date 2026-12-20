param([int]$VersionCode = 2000001, [string]$VersionName = "1.0.0")
# Release build: debug certificate and profile, hvigor's release build mode, a version without a
# development suffix. The package is copied to release\PolarisTerm-<version name>(<version code>).hap.
# Development-only code (the e2e-direct channel on port 18222, the shot dev poller, the runner binary
# override) is left out of the bundles (electron.vite.config.ts).
# A package from the release build mode is not debuggable, and in it the embedded runner cannot run:
# the system denies it in a non-debuggable application (HarmonyOS 7.0.0.130). Packages for machines that
# act as workers are built with scripts\build.ps1 -NoDevChannel.
# Every check below aborts the build when it fails. The app version file (AppScope\app.json5) and the build
# profile are put back as they were on every exit path.
# Prerequisites: the same as scripts\build.ps1.
# ASCII-only comments: this file has no BOM, and Windows PowerShell 5.1 misparses UTF-8 comments.
. (Join-Path $PSScriptRoot "common.ps1")
$ErrorActionPreference = "Continue"
$repo = $Script:RepoRoot
$appDir = "hap\ohos_hap\web_engine\src\main\resources\resfile\resources\app"
$resApp = "$appDir\out"
$log = Join-Path $repo "build-release.log"
"=== RELEASE build start $(Get-Date) ===" | Out-File $log -Encoding utf8
# A run that was killed while the signing values were in the build profile could not put it back.
if (Restore-SigningMaterial) {
    Write-Host "The build profile had been left with signing values by an earlier run that did not end normally; it has been put back." -ForegroundColor Yellow
    "build profile put back after an interrupted run" | Out-File $log -Append -Encoding utf8
}
$versionFile = Join-Path $repo "hap\ohos_hap\AppScope\app.json5"

# The version file is edited in place for the build. Keep its original bytes and write them back on
# every exit path: a failed run used to leave the release name behind.
$versionFileOriginal = [System.IO.File]::ReadAllBytes($versionFile)
function Restore-VersionFile {
    try {
        [System.IO.File]::WriteAllBytes($versionFile, $versionFileOriginal)
    } catch {
        Write-Host "WARN: could not restore the version file (hap\ohos_hap\AppScope\app.json5): the release versionName is left behind. Restore it with: git checkout -- hap/ohos_hap/AppScope/app.json5" -ForegroundColor Yellow
    }
}
function Fail($msg) {
    Write-Host "FATAL: $msg" -ForegroundColor Red
    "FATAL abort: $msg" | Out-File $log -Append -Encoding utf8
    Exit-SigningMaterial
    Restore-VersionFile
    exit 1
}
if (-not (Test-Path (Join-Path $repo "node_modules\.bin\electron-vite.cmd"))) {
    Fail "the development dependencies are not installed (node_modules is missing at the repository root): run npm ci"
}
$signing = Get-SigningMaterial
if (-not $signing) {
    Fail "no signing material. Point OHPCD_SIGNING_FILE at a JSON file with the seven signing values, or set OHPCD_SIGN_CERTFILE, OHPCD_SIGN_KEYSTORE, OHPCD_SIGN_KEYALIAS, OHPCD_SIGN_KEYPWD, OHPCD_SIGN_KEYSTOREPWD and OHPCD_SIGN_PROFILE"
}

# Build inputs that are not source code (see scripts\get-inputs.ps1).
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "get-inputs.ps1") 2>&1 |
    ForEach-Object { "inputs> $_" | Out-File $log -Append -Encoding utf8 }
$inputsExit = $LASTEXITCODE
"inputs exit=$inputsExit" | Out-File $log -Append -Encoding utf8
if ($inputsExit -ne 0) { Fail "build inputs are not in place (see build-release.log)" }

# 1. Set the release version (no development suffix).
$versionText = [System.Text.Encoding]::UTF8.GetString($versionFileOriginal)
$content = $versionText -replace '"versionCode":\s*\d+', "`"versionCode`": $VersionCode"
$content = $content -replace '"versionName":\s*"[^"]*"', "`"versionName`": `"$VersionName`""
[System.IO.File]::WriteAllText($versionFile, $content, (New-Object System.Text.UTF8Encoding($false)))
"version set: code=$VersionCode name=$VersionName" | Out-File $log -Append -Encoding utf8

# 2. Build main, preload and renderer from src and stage them into the packaged application directory.
Set-Location $repo
$env:OHPCD_BUILD_FLAVOR = "release"
# When the bundler fails, its last lines go into the build log, where they name the cause.
$viteOutput = & npx electron-vite build 2>&1
$viteExit = $LASTEXITCODE
"vite exit=$viteExit" | Out-File $log -Append -Encoding utf8
if ($viteExit -ne 0) {
    ($viteOutput | Select-Object -Last 40) | ForEach-Object { "vite> $_" } | Out-File $log -Append -Encoding utf8
    Fail "electron-vite build FAILED ($viteExit); the last lines of its output are in build-release.log"
}
# The repository holds no bundles: the three directories are made here when a build runs for the first time.
foreach ($d in "main", "preload", "renderer") { New-Item -ItemType Directory -Force (Join-Path $resApp $d) | Out-Null }
Copy-Item out\main\index.js "$resApp\main\index.js" -Force
Copy-Item out\preload\index.js "$resApp\preload\index.js" -Force
if (-not (Test-Path "$resApp\main\index.js") -or -not (Test-Path "$resApp\preload\index.js")) { Fail "staging the main or preload bundle failed" }
"staged main=$((Get-Item "$resApp\main\index.js").Length) preload=$((Get-Item "$resApp\preload\index.js").Length)" | Out-File $log -Append -Encoding utf8
$devMarkers = @('e2e-direct:enable', 'e2e-direct.on', 'aiterm-cmd.json')
# Message names of the built-in worker that was removed from the repository. Their presence in a bundle means
# that a stale bundle was packaged.
$legacyWorkerMarkers = @('ci:start', 'worker:enroll')
# The renderer is staged as a full mirror of out\renderer\assets, so old hashed chunks are purged.
if (-not (Test-Path "out\renderer\index.html")) { Fail "renderer build output is missing (out\renderer\index.html)" }
$rr = "$resApp\renderer"
cmd /c copy /y "out\renderer\index.html" "$rr\index.html" | Out-Null
robocopy "out\renderer\assets" "$rr\assets" /MIR /NJH /NJS /NDL /NFL /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Fail "robocopy of the renderer assets FAILED ($LASTEXITCODE)" }
if (-not (Test-Path "$rr\index.html")) { Fail "staging the renderer page failed" }
$entry = ([regex]::Match((Get-Content "$rr\index.html" -Raw), 'assets/(index-[\w-]+\.js)')).Groups[1].Value
if (-not $entry) { Fail "cannot find the renderer entry in index.html" }
if (-not (Test-Path "$rr\assets\$entry")) { Fail "renderer entry is missing after staging ($entry)" }
"staged renderer entry=$entry files=$((Get-ChildItem "$rr\assets").Count)" | Out-File $log -Append -Encoding utf8

# 3. Embed the runner program into the electron module (hap bin scheme).
# electron\src\main\module.json5 declares executableBinaryPaths, so a build without the file fails at
# PreBuild. tools\embed-runner.js finds the program and records its hash in electron\.runner.sha.
$embed = & node tools\embed-runner.js 2>&1
$embedExit = $LASTEXITCODE
"embed exit=$embedExit" | Out-File $log -Append -Encoding utf8
($embed | Select-Object -Last 8) | ForEach-Object { "embed> $_" | Out-File $log -Append -Encoding utf8 }
if ($embedExit -ne 0) { Fail "embed-runner FAILED ($embedExit)" }

# 4. Clean the hvigor caches. hvigor's resource cache does not reset on clean: without this, the HAP can
#    keep files that were replaced in this run.
foreach ($d in @("hap\ohos_hap\web_engine\build", "hap\ohos_hap\electron\build", "hap\ohos_hap\.hvigor",
                 "hap\ohos_hap\web_engine\.hvigor", "hap\ohos_hap\electron\.hvigor")) {
    if (-not (Remove-BuildDirectory $d)) { Fail "a build cache could not be removed ($d); the HAP would keep the old file. Close what uses it and build again" }
}

# 4a. Asset Store Kit native module (libohasset.so). The runner reads its worker token and registration
#     ticket from the system keystore through this module (src\main\runner-keystore.ts). The libs directory
#     is not tracked: the module is rebuilt on every build. It runs as a child process so that a throw
#     inside the script cannot skip the checks below.
$deveco = Get-DevEcoHome
if (-not $deveco) { Fail "hvigorw.bat not found under any DevEco Studio install (set DEVECO_STUDIO_HOME)" }
$hvigor = "$deveco\tools\hvigor\bin\hvigorw.bat"
$env:DEVECO_SDK_HOME = "$deveco\sdk"
"deveco=$deveco" | Out-File $log -Append -Encoding utf8
$assetSo = "hap\ohos_hap\electron\libs\arm64-v8a\libohasset.so"
$ndk = "$deveco\sdk\default\openharmony\native"
$assetArgs = @()
if (Test-Path "$ndk\llvm\bin\clang.exe") { $assetArgs = @("-SdkRoot", $ndk) }
$asset = & powershell -NoProfile -ExecutionPolicy Bypass -File "tools\build-asset-store.ps1" @assetArgs 2>&1
$assetExit = $LASTEXITCODE
"asset-store exit=$assetExit" | Out-File $log -Append -Encoding utf8
($asset | Select-Object -Last 4) | ForEach-Object { "asset-store> $_" | Out-File $log -Append -Encoding utf8 }
if ($assetExit -ne 0) { Fail "build-asset-store FAILED ($assetExit)" }
if (-not [System.IO.File]::Exists((Join-Path $repo $assetSo))) { Fail "libohasset.so is missing after the build" }
"deps: runner sha256=$(Get-Sha256 'hap\ohos_hap\electron\libs\arm64-v8a\ohpcd-runner\ohpcd-runner') hue-init sha256=$(Get-Sha256 "$resApp\hue-init") libhueshim.so sha256=$(Get-Sha256 "$resApp\libhueshim.so")" | Out-File $log -Append -Encoding utf8

# 4b. Build the HAP in the release build mode. The signing material is written into the build profile for
#     this step only; the file is put back in the finally block, and by the next run when this one is killed.
Set-Location (Join-Path $repo "hap\ohos_hap")
try {
    Enter-SigningMaterial $signing
    & $hvigor --mode module -p product=default -p buildMode=release assembleHap --no-daemon 2>&1 | Out-Null
    $assembleExit = $LASTEXITCODE
    "assemble exit=$assembleExit" | Out-File $log -Append -Encoding utf8
    if ($assembleExit -ne 0) { Fail "hvigor assembleHap FAILED ($assembleExit)" }
} finally {
    Exit-SigningMaterial
}
Set-Location $repo

$hap = Join-Path $repo "hap\ohos_hap\electron\build\default\outputs\default\electron-default-signed.hap"
if (-not [System.IO.File]::Exists($hap)) { Fail "the HAP is missing after the build" }
"hap time=$([System.IO.File]::GetLastWriteTime($hap)) size=$([System.IO.File]::ReadAllBytes($hap).Length)" | Out-File $log -Append -Encoding utf8

# 5. Content checks on the packaged HAP. "BUILD SUCCESSFUL" is not proof of what is inside.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($hap)
function ReadEntry($zip, $name) {
    $e = $zip.Entries | Where-Object { $_.FullName -eq $name } | Select-Object -First 1
    if (-not $e) { return "" }
    $r = New-Object System.IO.StreamReader($e.Open())
    $c = $r.ReadToEnd(); $r.Close(); return $c
}
$pkgMain = "resources/resfile/resources/app/out/main/index.js"
$pkgPreload = "resources/resfile/resources/app/out/preload/index.js"
$pkgRenderer = "resources/resfile/resources/app/out/renderer/index.html"
$m = ReadEntry $zip $pkgMain
$p = ReadEntry $zip $pkgPreload
$pkgRendererHtml = ReadEntry $zip $pkgRenderer
$rb = $zip.Entries | Where-Object { $_.FullName -like "*libs/arm64-v8a/ohpcd-runner/ohpcd-runner" } | Select-Object -First 1
$runnerInHap = [bool]$rb
$ab = $zip.Entries | Where-Object { $_.FullName -like "*libs/arm64*/libohasset.so" } | Select-Object -First 1
$assetInHap = [bool]$ab
$hapModule = ReadEntry $zip "module.json"
$pkgEntry = ([regex]::Match($pkgRendererHtml, 'assets/(index-[\w-]+\.js)')).Groups[1].Value
$pkgEntryJs = ReadEntry $zip "resources/resfile/resources/app/out/renderer/assets/$pkgEntry"
$zip.Dispose()

if (-not $m) { Fail "main bundle is missing from the release HAP ($pkgMain)" }
if (-not $m.Contains('runnerHost')) { Fail "the main bundle in the release HAP has no runnerHost" }
# The keystore module and the identity channel are both part of the runner credential path.
if (-not $m.Contains('identity-fd')) { Fail "the main bundle in the release HAP has no runner identity channel (--identity-fd)" }
"runner-in-hap=$runnerInHap size=$(if($rb){$rb.Length}else{0}) declared=$($hapModule.Contains("ohpcd-runner/ohpcd-runner"))" | Out-File $log -Append -Encoding utf8
if (-not $runnerInHap) { Fail "the runner program is missing from the release HAP (check collectAllLibs)" }
if (-not $hapModule.Contains("ohpcd-runner/ohpcd-runner")) { Fail "the release HAP lacks the runner declaration (module.json)" }
"asset-store-in-hap=$assetInHap size=$(if($ab){$ab.Length}else{0})" | Out-File $log -Append -Encoding utf8
if (-not $assetInHap) { Fail "libohasset.so (Asset Store Kit module) is missing from the release HAP (check collectAllLibs)" }

# 5b. Development-only code must be absent from the packaged main and preload bundles: the channel cannot
#     be opened in a release HAP. The strings below only occur in the e2e-direct channel and the shot
#     dev poller.
if (-not $p) { Fail "preload bundle is missing from the release HAP ($pkgPreload)" }
foreach ($mk in $devMarkers) {
    $inMain = $m.Contains($mk)
    $inPreload = $p.Contains($mk)
    "dev-marker[$mk] main=$inMain preload=$inPreload" | Out-File $log -Append -Encoding utf8
    if ($inMain -or $inPreload) { Fail "development-only code is in the release HAP ($mk): the build flavor did not take effect" }
}
foreach ($mk in $legacyWorkerMarkers) {
    $inMain = $m.Contains($mk)
    $inPreload = $p.Contains($mk)
    "legacy-worker-marker[$mk] main=$inMain preload=$inPreload" | Out-File $log -Append -Encoding utf8
    if ($inMain -or $inPreload) { Fail "the removed built-in worker is in the release HAP ($mk)" }
}

# 5c. The IPC caller guard and the main-window navigation guard are part of every build.
if (-not $m.Contains('untrusted sender')) { Fail "the main bundle in the release HAP has no IPC caller guard" }
if (-not $m.Contains('will-navigate')) { Fail "the main bundle in the release HAP has no main-window navigation guard" }

# 5d. The packaged renderer must be the one just built.
if (-not $pkgRendererHtml) { Fail "renderer index.html is missing from the release HAP" }
"renderer: entry staged=$entry packaged=$pkgEntry sm-dialog=$($pkgEntryJs.Contains('sm-dialog'))" | Out-File $log -Append -Encoding utf8
if (-not $pkgEntry) { Fail "cannot find the renderer entry in the packaged index.html" }
if ($pkgEntry -ne $entry) { Fail "the packaged renderer entry ($pkgEntry) differs from the staged one ($entry)" }
if (-not $pkgEntryJs.Contains('sm-dialog')) { Fail "the packaged renderer entry has no sm-dialog marker" }

# 6. Packaging can strip the embedded runner's .permission section and code signature (a release HAP is
#    then killed at launch by code_protect). hap_check_runner verifies both with binary-sign-tool, plus
#    the module.json declaration and the main-process host.
$runnerBin = "hap\ohos_hap\electron\libs\arm64-v8a\ohpcd-runner\ohpcd-runner"
$sig = & python tools\hap_check_runner.py $hap (Join-Path $repo $runnerBin) 2>&1
$sigExit = $LASTEXITCODE
($sig | Select-Object -Last 5) | ForEach-Object { "sig> $_" | Out-File $log -Append -Encoding utf8 }
if ($sigExit -ne 0) { Fail "runner signature / permission check FAILED - see build-release.log" }

# 7. Copy to the release directory.
$relDir = Join-Path $repo "release"
New-Item -ItemType Directory -Force -Path $relDir | Out-Null
$dest = Join-Path $relDir "PolarisTerm-$VersionName($VersionCode).hap"
Copy-Item $hap $dest -Force
Write-Host "RELEASE HAP: $dest" -ForegroundColor Green
"release=$dest size=$([System.IO.File]::ReadAllBytes($hap).Length)" | Out-File $log -Append -Encoding utf8

# 8. Put the version file back (development keeps its own versionName).
Restore-VersionFile
"restored version file" | Out-File $log -Append -Encoding utf8
"=== done $(Get-Date) ===" | Out-File $log -Append -Encoding utf8
