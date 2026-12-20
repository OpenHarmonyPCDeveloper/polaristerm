param([switch]$NoInstall, [switch]$NoDevChannel, [string]$DeviceSerial)
# Builds a debuggable HAP (debug build mode, so the embedded runner can run).
#   -NoDevChannel   leave the development-only code out of the bundles (the e2e-direct channel on port 18222,
#                   the shot dev poller, the runner binary override). This is the package for machines that act
#                   as real workers: the dev channel listens on every network interface without authentication.
#   -NoInstall      build and check only; do not install anything on a device.
#   -DeviceSerial   the device the HAP is installed on and started from. Required to install: without it the
#                   script only builds.
# Prerequisites: `npm ci` at the repository root, DevEco Studio, the signing material (scripts\common.ps1),
# and Node and Python on the PATH. Every check aborts the build when it fails.
# ASCII-only comments: this file has no BOM, and Windows PowerShell 5.1 misparses UTF-8 comments.
. (Join-Path $PSScriptRoot "common.ps1")
$ErrorActionPreference = "Continue"
$repo = $Script:RepoRoot
$appDir = "hap\ohos_hap\web_engine\src\main\resources\resfile\resources\app"
$log = Join-Path $repo "build.log"
"=== build start $(Get-Date) ===" | Out-File $log -Encoding utf8
# A run that was killed while the signing values were in the build profile could not put it back.
if (Restore-SigningMaterial) {
    Write-Host "The build profile had been left with signing values by an earlier run that did not end normally; it has been put back." -ForegroundColor Yellow
    "build profile put back after an interrupted run" | Out-File $log -Append -Encoding utf8
}
function Fail($msg) {
    Write-Host "FATAL: $msg" -ForegroundColor Red
    "FATAL abort: $msg" | Out-File $log -Append -Encoding utf8
    Exit-SigningMaterial
    exit 1
}
if (-not $NoInstall -and -not $DeviceSerial) {
    Fail "installing needs -DeviceSerial <serial>; pass -NoInstall to build without installing"
}
if (-not (Test-Path (Join-Path $repo "node_modules\.bin\electron-vite.cmd"))) {
    Fail "the development dependencies are not installed (node_modules is missing at the repository root): run npm ci"
}
$signing = Get-SigningMaterial
if (-not $signing) {
    Fail "no signing material. Point OHPCD_SIGNING_FILE at a JSON file with the seven signing values, or set OHPCD_SIGN_CERTFILE, OHPCD_SIGN_KEYSTORE, OHPCD_SIGN_KEYALIAS, OHPCD_SIGN_KEYPWD, OHPCD_SIGN_KEYSTOREPWD and OHPCD_SIGN_PROFILE"
}

# Build inputs that are not source code: engine, native libraries, HUE runtime, packaged application files.
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "get-inputs.ps1") 2>&1 |
    ForEach-Object { "inputs> $_" | Out-File $log -Append -Encoding utf8 }
$inputsExit = $LASTEXITCODE
"inputs exit=$inputsExit" | Out-File $log -Append -Encoding utf8
if ($inputsExit -ne 0) { Fail "build inputs are not in place (see build.log)" }

# 1. Build main, preload and renderer from src (electron-vite) and stage them into the packaged application
#    directory. Skipping this ships stale main-process code.
Set-Location $repo
# The build flavor decides whether development-only code is compiled in (see electron.vite.config.ts).
if ($NoDevChannel) { $env:OHPCD_BUILD_FLAVOR = "release" } else { $env:OHPCD_BUILD_FLAVOR = "dev" }
$devMarkers = @('e2e-direct:enable', 'e2e-direct.on', 'aiterm-cmd.json')
# Message names of the built-in worker that was removed from the repository. Their presence in a bundle means
# that a stale bundle was staged.
$legacyWorkerMarkers = @('ci:start', 'worker:enroll')
"build-type=$(if($NoDevChannel){'debuggable, no dev channel'}else{'dev'})" | Out-File $log -Append -Encoding utf8
# The output of the bundler is long: when the build fails, its last lines go into the build log, where they
# name the cause.
$viteOutput = & npx electron-vite build 2>&1
$viteExit = $LASTEXITCODE
"vite exit=$viteExit" | Out-File $log -Append -Encoding utf8
if ($viteExit -ne 0) {
    ($viteOutput | Select-Object -Last 40) | ForEach-Object { "vite> $_" } | Out-File $log -Append -Encoding utf8
    Fail "electron-vite build FAILED ($viteExit) - no HAP built; the last lines of its output are in build.log"
}
# The repository holds no bundles: the three directories are made here when a build runs for the first time.
foreach ($d in "main", "preload", "renderer") { New-Item -ItemType Directory -Force (Join-Path $appDir "out\$d") | Out-Null }
Copy-Item out\main\index.js "$appDir\out\main\index.js" -Force
Copy-Item out\preload\index.js "$appDir\out\preload\index.js" -Force
if (-not (Test-Path "$appDir\out\main\index.js") -or -not (Test-Path "$appDir\out\preload\index.js")) { Fail "staging the main or preload bundle failed" }
"staged main=$((Get-Item "$appDir\out\main\index.js").Length) preload=$((Get-Item "$appDir\out\preload\index.js").Length)" | Out-File $log -Append -Encoding utf8
$stagedBoth = (Get-Content "$appDir\out\main\index.js" -Raw) + (Get-Content "$appDir\out\preload\index.js" -Raw)
if ($NoDevChannel) {
    # The development-only code must not be in the staged bundles: the release build flavor did not take
    # effect otherwise, and the channel must not reach a worker machine.
    foreach ($mk in $devMarkers) {
        "dev-marker-staged[$mk]=$($stagedBoth.Contains($mk))" | Out-File $log -Append -Encoding utf8
        if ($stagedBoth.Contains($mk)) { Fail "development-only code is in the staged bundles ($mk) - no HAP built" }
    }
} else {
    # Without -NoDevChannel the e2e-direct channel must be in the staged main bundle: device-side automation
    # depends on it, and its absence means the dev build flavor did not take effect.
    $devChannel = (Get-Content "$appDir\out\main\index.js" -Raw).Contains('e2e-direct:enable')
    "dev-channel-in-main=$devChannel" | Out-File $log -Append -Encoding utf8
    if (-not $devChannel) { Fail "dev build flavor did not take effect (e2e-direct channel missing from main bundle)" }
}
foreach ($mk in $legacyWorkerMarkers) {
    "legacy-worker-marker-staged[$mk]=$($stagedBoth.Contains($mk))" | Out-File $log -Append -Encoding utf8
    if ($stagedBoth.Contains($mk)) { Fail "the removed built-in worker is in the staged bundles ($mk) - no HAP built" }
}

# Renderer staging: a full mirror of out\renderer\assets (old hashed chunks are purged), and the page points at
# the entry just built. The sm-dialog marker in the entry gates the rest.
$rr = "$appDir\out\renderer"
if (-not (Test-Path "out\renderer\index.html")) { Fail "renderer build output is missing (out\renderer\index.html)" }
cmd /c copy /y "out\renderer\index.html" "$rr\index.html" | Out-Null
robocopy "out\renderer\assets" "$rr\assets" /MIR /NJH /NJS /NDL /NFL /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Fail "robocopy of the renderer assets FAILED ($LASTEXITCODE)" }
if (-not (Test-Path "$rr\index.html")) { Fail "staging the renderer page failed" }
$entry = ([regex]::Match((Get-Content "$rr\index.html" -Raw), 'assets/(index-[\w-]+\.js)')).Groups[1].Value
if (-not $entry -or -not (Test-Path "$rr\assets\$entry")) { Fail "renderer entry is missing after staging ($entry)" }
$smgr = (Get-Content "$rr\assets\$entry" -Raw).Contains('sm-dialog')
"staged renderer entry=$entry files=$((Get-ChildItem "$rr\assets").Count) sm-dialog=$smgr" | Out-File $log -Append -Encoding utf8
if (-not $smgr) { Fail "renderer is staged but the sm-dialog marker is missing from the entry" }

# 2. Embed the runner program into the electron module (hap bin scheme, API 24+).
# electron\src\main\module.json5 declares executableBinaryPaths, so a build without the file fails at
# PreBuild. tools\embed-runner.js finds the program and records its hash in electron\.runner.sha.
$prevRunnerSha = ""
$runnerMarker = "hap\ohos_hap\electron\.runner.sha"
if (Test-Path $runnerMarker) { $prevRunnerSha = (Get-Content $runnerMarker -Raw).Trim() }
$embed = & node tools\embed-runner.js 2>&1
$embedExit = $LASTEXITCODE
"embed exit=$embedExit" | Out-File $log -Append -Encoding utf8
($embed | Select-Object -Last 8) | ForEach-Object { "embed> $_" | Out-File $log -Append -Encoding utf8 }
if ($embedExit -ne 0) { Fail "embed-runner FAILED ($embedExit) - no HAP built" }
$runnerSha = (Get-Content $runnerMarker -Raw).Trim()
if ($runnerSha -ne $prevRunnerSha) {
    # hvigor's resource cache does not reset on clean: when a packaged binary changes, the module's cache
    # has to go, or the HAP keeps the old file.
    "runner changed: purge electron hvigor cache" | Out-File $log -Append -Encoding utf8
    foreach ($d in @("hap\ohos_hap\electron\.hvigor", "hap\ohos_hap\electron\build")) {
        if (-not (Remove-BuildDirectory $d)) { Fail "a build cache could not be removed ($d); the HAP would keep the old file. Close what uses it and build again" }
    }
}

# 3. Asset Store Kit native module (libohasset.so). The runner reads its worker token and registration ticket
#    from the system keystore through this module (src\main\runner-keystore.ts). The libs directory is not
#    tracked: the module is rebuilt on every build. It runs as a child process so that a throw inside the
#    script cannot skip the checks that follow.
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
$asMarker = "hap\ohos_hap\electron\.ohasset.sha"
$asHash = (Get-FileHash $assetSo -Algorithm SHA256).Hash
$asPrev = if ((Test-Path $asMarker) -and (Get-Content $asMarker -Raw)) { (Get-Content $asMarker -Raw).Trim() } else { "" }
if ($asHash -ne $asPrev) {
    "libohasset changed: purge electron hvigor cache" | Out-File $log -Append -Encoding utf8
    foreach ($d in @("hap\ohos_hap\electron\.hvigor", "hap\ohos_hap\electron\build")) {
        if (-not (Remove-BuildDirectory $d)) { Fail "a build cache could not be removed ($d); the HAP would keep the old file. Close what uses it and build again" }
    }
    Set-Content -Path $asMarker -Value $asHash -NoNewline
}
# Same for the HUE runtime: when out\hue-init changes, both modules are rebuilt from scratch.
$hi = "$appDir\out\hue-init"
if (-not (Test-Path $hi)) { Fail "hue-init is missing from the packaged application directory" }
$hiHash = (Get-FileHash $hi -Algorithm MD5).Hash
$hiMarker = "hap\ohos_hap\electron\.hueinit.md5"
$hiPrev = if ((Test-Path $hiMarker) -and (Get-Content $hiMarker -Raw)) { (Get-Content $hiMarker -Raw).Trim() } else { "" }
if ($hiHash -ne $hiPrev) {
    "hue-init changed: purge hvigor caches" | Out-File $log -Append -Encoding utf8
    foreach ($d in @("hap\ohos_hap\electron\.hvigor", "hap\ohos_hap\electron\build", "hap\ohos_hap\web_engine\.hvigor", "hap\ohos_hap\web_engine\build")) {
        if (-not (Remove-BuildDirectory $d)) { Fail "a build cache could not be removed ($d); the HAP would keep the old file. Close what uses it and build again" }
    }
    Set-Content -Path $hiMarker -Value $hiHash -NoNewline
}
"deps: runner sha256=$(Get-Sha256 'hap\ohos_hap\electron\libs\arm64-v8a\ohpcd-runner\ohpcd-runner') hue-init sha256=$(Get-Sha256 $hi) libhueshim.so sha256=$(Get-Sha256 "$appDir\out\libhueshim.so")" | Out-File $log -Append -Encoding utf8

# 4. Build the HAP with hvigor. The signing material is written into the build profile for this step only;
#    the file is put back in the finally block, and by the next run when this one is killed before it.
Set-Location (Join-Path $repo "hap\ohos_hap")
try {
    Enter-SigningMaterial $signing
    & $hvigor --mode module -p product=default clean --no-daemon 2>&1 | Out-Null
    $cleanExit = $LASTEXITCODE
    "clean exit=$cleanExit" | Out-File $log -Append -Encoding utf8
    if ($cleanExit -ne 0) { Fail "hvigor clean FAILED ($cleanExit)" }
    & $hvigor --mode module -p product=default assembleHap --no-daemon 2>&1 | Out-Null
    $assembleExit = $LASTEXITCODE
    "assemble exit=$assembleExit" | Out-File $log -Append -Encoding utf8
    if ($assembleExit -ne 0) { Fail "hvigor assembleHap FAILED ($assembleExit)" }
} finally {
    Exit-SigningMaterial
}
Set-Location $repo

# 5. Content checks on the packaged HAP. "BUILD SUCCESSFUL" is not proof of what is inside.
$hap = Join-Path $repo "hap\ohos_hap\electron\build\default\outputs\default\electron-default-signed.hap"
if (-not [System.IO.File]::Exists($hap)) { Fail "the HAP is missing after the build" }
"hap time=$([System.IO.File]::GetLastWriteTime($hap)) size=$([System.IO.File]::ReadAllBytes($hap).Length)" | Out-File $log -Append -Encoding utf8
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($hap)
function ReadEntry($zip, $pattern) {
    $e = $zip.Entries | Where-Object { $_.FullName -like $pattern } | Select-Object -First 1
    if (-not $e) { return "" }
    $r = New-Object System.IO.StreamReader($e.Open())
    $c = $r.ReadToEnd(); $r.Close(); return $c
}
# Keep the archive open until every entry has been read.
$pkgMain = "resources/resfile/resources/app/out/main/index.js"
$pkgPreload = "resources/resfile/resources/app/out/preload/index.js"
$mainJs = ReadEntry $zip $pkgMain
$preloadJs = ReadEntry $zip $pkgPreload
$rendererHtml = ReadEntry $zip "resources/resfile/resources/app/out/renderer/index.html"
$rb = $zip.Entries | Where-Object { $_.FullName -like "*libs/arm64-v8a/ohpcd-runner/ohpcd-runner" } | Select-Object -First 1
$runnerInHap = [bool]$rb
$ab = $zip.Entries | Where-Object { $_.FullName -like "*libs/arm64*/libohasset.so" } | Select-Object -First 1
$assetInHap = [bool]$ab
$hapModule = ReadEntry $zip "module.json"
$packagedEntry = ([regex]::Match($rendererHtml, 'assets/(index-[\w-]+\.js)')).Groups[1].Value
$packagedEntryJs = ReadEntry $zip "*renderer/assets/$packagedEntry"
$zip.Dispose()
"main: runnerHost=$($mainJs.Contains('runnerHost')) identity-fd=$($mainJs.Contains('identity-fd')) khInit=$($mainJs.Contains('khInit')) agentsInit=$($mainJs.Contains('agentsInit')) sfx:transfer=$($mainJs.Contains('sfx:transfer'))" | Out-File $log -Append -Encoding utf8
"preload: sfxTransfer=$($preloadJs.Contains('sfxTransfer')) khList=$($preloadJs.Contains('khList'))" | Out-File $log -Append -Encoding utf8
"renderer: entry staged=$entry packaged=$packagedEntry sm-dialog=$($packagedEntryJs.Contains('sm-dialog'))" | Out-File $log -Append -Encoding utf8
if (-not $mainJs) { Fail "the main bundle is missing from the HAP ($pkgMain)" }
if (-not $preloadJs) { Fail "the preload bundle is missing from the HAP ($pkgPreload)" }
# The IPC caller guard and the main-window navigation guard are part of every build.
if (-not $mainJs.Contains('untrusted sender')) { Fail "the main bundle in the HAP has no IPC caller guard" }
if (-not $mainJs.Contains('will-navigate')) { Fail "the main bundle in the HAP has no main-window navigation guard" }
if (-not $rendererHtml) { Fail "renderer index.html is missing from the HAP" }
if ($packagedEntry -ne $entry) { Fail "the packaged renderer entry ($packagedEntry) differs from the staged one ($entry)" }
if (-not $packagedEntryJs.Contains('sm-dialog')) { Fail "the packaged renderer entry has no sm-dialog marker" }
# The app must be debuggable: a non-debuggable package cannot run the embedded runner (the system denies
# access, HarmonyOS issue H-54). app.debug is written by the build mode.
$appDebug = $false
try { $appDebug = [bool]((($hapModule | ConvertFrom-Json).app).debug) } catch { $appDebug = [regex]::IsMatch($hapModule, '"debug"\s*:\s*true') }
"app-debug=$appDebug" | Out-File $log -Append -Encoding utf8
if (-not $appDebug) { Fail "the HAP is not debuggable (app.debug is not true): the embedded runner cannot run" }
"runner-in-hap=$runnerInHap size=$(if($rb){$rb.Length}else{0}) declared=$($hapModule.Contains("ohpcd-runner/ohpcd-runner"))" | Out-File $log -Append -Encoding utf8
if (-not $runnerInHap) { Fail "the runner program is missing from the HAP (check collectAllLibs)" }
if (-not $hapModule.Contains("ohpcd-runner/ohpcd-runner") -or -not $mainJs.Contains('runnerHost')) { Fail "the HAP lacks the runner declaration or the main-process host" }
if (-not $mainJs.Contains('identity-fd')) { Fail "the main bundle has no runner identity channel (--identity-fd)" }
# The keystore module and the identity channel are both part of the runner credential path.
"asset-store-in-hap=$assetInHap size=$(if($ab){$ab.Length}else{0})" | Out-File $log -Append -Encoding utf8
if (-not $assetInHap) { Fail "libohasset.so (Asset Store Kit module) is missing from the HAP" }
if ($NoDevChannel) {
    foreach ($mk in $devMarkers) {
        $inMain = $mainJs.Contains($mk)
        $inPreload = $preloadJs.Contains($mk)
        "dev-marker-hap[$mk] main=$inMain preload=$inPreload" | Out-File $log -Append -Encoding utf8
        if ($inMain -or $inPreload) { Fail "development-only code is in the HAP ($mk)" }
    }
}
foreach ($mk in $legacyWorkerMarkers) {
    $inMain = $mainJs.Contains($mk)
    $inPreload = $preloadJs.Contains($mk)
    "legacy-worker-marker-hap[$mk] main=$inMain preload=$inPreload" | Out-File $log -Append -Encoding utf8
    if ($inMain -or $inPreload) { Fail "the removed built-in worker is in the HAP ($mk)" }
}

# 6. Packaging can strip the embedded runner's .permission section and code signature (a release HAP is then
#    killed at launch by code_protect). hap_check_runner verifies both with binary-sign-tool, plus the
#    module.json declaration and the main-process host.
$runnerBin = "hap\ohos_hap\electron\libs\arm64-v8a\ohpcd-runner\ohpcd-runner"
$sig = & python tools\hap_check_runner.py $hap (Join-Path $repo $runnerBin) 2>&1
$sigExit = $LASTEXITCODE
($sig | Select-Object -Last 5) | ForEach-Object { "sig> $_" | Out-File $log -Append -Encoding utf8 }
if ($sigExit -ne 0) { Fail "runner signature / permission check FAILED - see build.log" }

# 7. Install and start, only when a device was named.
if ($NoInstall -or -not $DeviceSerial) {
    "not installed (NoInstall); hap=$hap" | Out-File $log -Append -Encoding utf8
    Write-Host "built (not installed): $hap" -ForegroundColor Green
} else {
    $hdc = "$deveco\sdk\default\openharmony\toolchains\hdc.exe"
    $bundle = "com.developed.ohpcd.ai.terminal"
    $u = & $hdc -t $DeviceSerial shell bm uninstall -n $bundle 2>&1
    "uninstall=$($u -join ' ')" | Out-File $log -Append -Encoding utf8
    $i = & $hdc -t $DeviceSerial install -r $hap 2>&1
    "install=$($i -join ' ')" | Out-File $log -Append -Encoding utf8
    Start-Sleep 1
    $s = & $hdc -t $DeviceSerial shell aa start -a EntryAbility -b $bundle 2>&1
    "start=$($s -join ' ')" | Out-File $log -Append -Encoding utf8
    Write-Host "installed and started on $DeviceSerial" -ForegroundColor Green
}
"=== done $(Get-Date) ===" | Out-File $log -Append -Encoding utf8
