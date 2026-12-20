# packaging/pty/build_pty.ps1 - build the terminal native libraries with the HarmonyOS NDK and put them into
# hap\ohos_hap\electron\libs\arm64-v8a:
#   libpty_pty.so      node-pty's Unix backend (pty.cc) with the N-API forwarders of napi_bridge.c linked in.
#                      The undefined napi_* symbols of the module bind to these forwarders, and each forwarder
#                      passes the call on to the implementation in libelectron.so.
#   libnapi_bridge.so  the same forwarders as a shared library. The main process loads it with RTLD_GLOBAL
#                      before it loads the remote desktop library.
# node-pty and the two header packages are the inputs in deps\third-party.json whose "used_by" is this script.
# A package is taken from the cache directory when it is there with the recorded SHA-256; otherwise it is
# downloaded and has to have that SHA-256. The patches listed with a package are part of the repository
# and are applied to the unpacked package; the patched file has to have the recorded SHA-256.
# The cache directory is OHPCD_CACHE_DIR, or %LOCALAPPDATA%\ohpcd\cache\polaristerm.
# Exit code 0: both libraries are built, checked and in place. Exit code 1: stopped.
# The compiler is the clang of the NDK that comes with DevEco Studio; -SdkRoot selects its "native" directory.
# With -PrebuiltDir <directory>, the two libraries are taken from that directory (libpty_pty.so and
# libnapi_bridge.so) and nothing is compiled: no package is downloaded, and the NDK is used for its
# inspection tools only. The checks in step 4 are the same for both ways.
# Needs curl.exe and tar.exe, which are part of Windows 10 and later.
# ASCII-only comments: this file has no BOM, and Windows PowerShell 5.1 misparses UTF-8 comments.
param([string]$SdkRoot = '', [string]$CacheDir = '', [string]$PrebuiltDir = '')
$ErrorActionPreference = 'Continue'

$here = $PSScriptRoot
$root = (Resolve-Path (Join-Path $here '..\..')).Path
$manifestPath = Join-Path $root 'deps\third-party.json'
$outDir = Join-Path $root 'hap\ohos_hap\electron\libs\arm64-v8a'
$self = 'packaging/pty/build_pty.ps1'
$log = ''

function Fail([string]$message) {
    Write-Host "FATAL: $message" -ForegroundColor Red
    exit 1
}
function Get-Sha256([string]$path) {
    return (Get-FileHash $path -Algorithm SHA256).Hash.ToLower()
}
function To-LocalPath([string]$relative) {
    return $relative.Replace('/', '\')
}
# Applies a unified diff to one text file in place. Context lines and removed lines have to be equal to
# the lines of the file, so a patch that belongs to another version of the package is rejected here.
# The file is read and written as UTF-8 with LF line endings.
function Apply-Patch([string]$file, [string]$patchFile) {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $src = [System.IO.File]::ReadAllText($file, $utf8).Replace("`r`n", "`n").Split("`n")
    $diff = [System.IO.File]::ReadAllText($patchFile, $utf8).Replace("`r`n", "`n").Split("`n")
    $out = New-Object System.Collections.Generic.List[string]
    $pos = 0
    $i = 0
    $hunks = 0
    while ($i -lt $diff.Count) {
        if ($diff[$i] -match '^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@') {
            $hunks++
            $start = [int]$Matches[1] - 1
            if ($start -lt $pos) { Fail "the hunks of $([System.IO.Path]::GetFileName($patchFile)) are out of order" }
            while ($pos -lt $start) { $out.Add($src[$pos]); $pos++ }
            $i++
            while ($i -lt $diff.Count -and $diff[$i] -notmatch '^@@') {
                $l = $diff[$i]
                if ($l.StartsWith(' ') -or $l.StartsWith('-')) {
                    if ($pos -ge $src.Count -or $src[$pos] -ne $l.Substring(1)) {
                        Fail "$([System.IO.Path]::GetFileName($patchFile)) does not fit the file at line $($pos + 1): $file"
                    }
                    if ($l.StartsWith(' ')) { $out.Add($src[$pos]) }
                    $pos++
                } elseif ($l.StartsWith('+')) {
                    $out.Add($l.Substring(1))
                } elseif ($l -ne '') {
                    Fail "a line of $([System.IO.Path]::GetFileName($patchFile)) is not understood: $l"
                }
                $i++
            }
            continue
        }
        $i++
    }
    if ($hunks -eq 0) { Fail "$([System.IO.Path]::GetFileName($patchFile)) contains no hunk" }
    while ($pos -lt $src.Count) { $out.Add($src[$pos]); $pos++ }
    [System.IO.File]::WriteAllText($file, ($out -join "`n"), $utf8)
}
# Runs a compiler or binutils command. Its output goes to the log; it is shown only when the command fails.
function Invoke-Tool([string]$name, [string]$exe, [string[]]$arguments) {
    Add-Content $log "=== $name"
    $output = & $exe @arguments 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
    $output | Add-Content $log
    if ($code -ne 0) {
        $output | Select-Object -Last 12 | ForEach-Object { Write-Host "  $_" }
        Fail "$name failed (exit code $code), see $log"
    }
}
function Test-Elf([string]$file) {
    $header = (& $readelf -h $file 2>&1 | Out-String)
    if ($header -notmatch 'Class:\s+ELF64' -or $header -notmatch 'Machine:\s+AArch64') { Fail "$([System.IO.Path]::GetFileName($file)) is not a 64-bit AArch64 ELF file" }
}
function Get-Needed([string]$file) {
    return ((& $readelf -d $file 2>&1 | Out-String))
}
function Test-NoUndefinedNapi([string]$file) {
    $left = & $nm -u $file 2>&1 | Select-String 'napi_'
    if ($left) { Fail "$([System.IO.Path]::GetFileName($file)) still has undefined napi_* symbols: $($left -join ', ')" }
}
function Test-Exported([string]$file, [string[]]$names) {
    $exported = @(& $nm -D --defined-only $file 2>&1 | ForEach-Object { "$_" })
    $absent = @()
    foreach ($n in $names) {
        $pattern = ' T ' + [regex]::Escape($n) + '$'
        if (-not ($exported | Where-Object { $_ -match $pattern })) { $absent += $n }
    }
    if ($absent.Count) { Fail "$([System.IO.Path]::GetFileName($file)) does not export: $($absent -join ', ')" }
}
function Place-File([string]$built, [string]$target) {
    $name = [System.IO.Path]::GetFileName($target)
    $sha = Get-Sha256 $built
    if ((Test-Path $target) -and ((Get-FileHash $target -Algorithm SHA256).Hash.ToLower() -eq $sha)) {
        Write-Host "in place  $name sha256=$($sha.Substring(0,16))"
        return
    }
    New-Item -ItemType Directory -Force $outDir | Out-Null
    Copy-Item $built $target -Force
    if ((Get-Sha256 $target) -ne $sha) { Fail "the copy of $name in the project does not have the hash of the built file" }
    Write-Host "placed    $name sha256=$($sha.Substring(0,16))"
}

if (-not $CacheDir) { $CacheDir = $env:OHPCD_CACHE_DIR }
if (-not $CacheDir) { $CacheDir = Join-Path $env:LOCALAPPDATA 'ohpcd\cache\polaristerm' }

if ($PrebuiltDir) {
    if (-not (Test-Path $PrebuiltDir)) { Fail "prebuilt directory not found: $PrebuiltDir" }
    Write-Host "prebuilt  terminal native libraries are taken from $PrebuiltDir; nothing is compiled"
} else {
    # 1. The inputs: node-pty, node-api-headers and node-addon-api.
    if (-not (Test-Path $manifestPath)) { Fail 'deps\third-party.json not found' }
    try { $manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Fail "deps\third-party.json is not valid JSON: $($_.Exception.Message)" }
    $packages = @($manifest.inputs | Where-Object { $_.used_by -eq $self })
    if ($packages.Count -lt 3) { Fail "deps\third-party.json must list three inputs used by $self (node-pty, node-api-headers, node-addon-api)" }
    $buildDir = Join-Path $CacheDir 'pty\build'
    New-Item -ItemType Directory -Force $buildDir | Out-Null
    $log = Join-Path $buildDir 'build.log'
    Set-Content -Path $log -Value "start $(Get-Date -Format o)"
    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    if (-not (Test-Path $tar)) { $tar = 'tar.exe' }

    $dirs = @{}
    foreach ($pkg in $packages) {
        if (-not $pkg.sha256 -or -not $pkg.size) { Fail "deps\third-party.json records no SHA-256 or no size for $($pkg.id) $($pkg.version)" }
        $archive = Join-Path $CacheDir (To-LocalPath $pkg.cache)
        New-Item -ItemType Directory -Force (Split-Path -Parent $archive) | Out-Null
        if (Test-Path $archive) {
            if ((Get-Sha256 $archive) -ne $pkg.sha256) {
                Fail "the cached package does not have the SHA-256 recorded in deps\third-party.json: $archive. Remove it and run again."
            }
        } elseif (-not $pkg.url) {
            Fail "deps\third-party.json records no download address for $($pkg.id) $($pkg.version), and the package is not in the cache directory. Put a copy with SHA-256 $($pkg.sha256) here: $archive"
        } else {
            $part = "$archive.part"
            $attempt = 0
            $stalled = 0
            $finished = $false
            while ($attempt -lt 10) {
                $attempt++
                $have = 0
                if (Test-Path $part) { $have = (Get-Item $part).Length }
                if ($have -ge $pkg.size) { break }
                Write-Host "download  $($pkg.id), attempt $attempt from byte $have"
                & curl.exe -sS -f -L -C - --connect-timeout 15 --speed-limit 10240 --speed-time 20 -o $part $pkg.url 2>&1 |
                    ForEach-Object { Write-Host "  curl: $_" }
                $code = $LASTEXITCODE
                if ($code -eq 22) { Fail "the server answered with an error for $($pkg.url)" }
                if ($code -eq 33) { Remove-Item $part -Force -ErrorAction SilentlyContinue }  # byte ranges refused: start again
                if ($code -eq 0) { $finished = $true; break }   # curl is through: what is there is all the server sends
                # Three attempts in a row that did not add one byte point to the address or the network.
                $now = 0
                if (Test-Path $part) { $now = (Get-Item $part).Length }
                if ($code -ne 0 -and $now -le $have) { $stalled++ } else { $stalled = 0 }
                if ($stalled -ge 3) { Fail "the download made no progress three times in a row (last curl exit code $code): $($pkg.url). Run again to resume." }
                Start-Sleep -Seconds 2
            }
            if (-not (Test-Path $part)) { Fail "the download did not produce a file: $part" }
            if ((Get-Item $part).Length -lt $pkg.size) {
                if ($finished) { Fail "the server delivered a file of $((Get-Item $part).Length) bytes, but deps\third-party.json records $($pkg.size) bytes for $($pkg.archive)" }
                Fail "download of $($pkg.archive) is incomplete. Run again to resume."
            }
            $got = Get-Sha256 $part
            if ($got -ne $pkg.sha256) {
                Remove-Item $part -Force
                Fail "the downloaded $($pkg.archive) has SHA-256 $got, but deps\third-party.json records $($pkg.sha256). Nothing was built."
            }
            Move-Item $part $archive
        }
        # The unpacked copy is used only when it carries the hash of this very archive and its patched files
        # have the recorded hashes. Otherwise the archive is unpacked again and the patches are applied again.
        $dir = Join-Path $CacheDir (To-LocalPath $pkg.extract_to)
        $stamp = Join-Path $dir '.archive-sha256'
        $fresh = (Test-Path $stamp) -and ((Get-Content $stamp -Raw).Trim() -eq $pkg.sha256)
        if ($fresh) {
            foreach ($f in $pkg.files) {
                $p = Join-Path $CacheDir (To-LocalPath $f.to)
                if ($f.sha256 -and (-not (Test-Path $p) -or (Get-Sha256 $p) -ne $f.sha256)) { $fresh = $false }
            }
        }
        if (-not $fresh) {
            if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
            New-Item -ItemType Directory -Force $dir | Out-Null
            & $tar -xzf $archive -C $dir "--strip-components=$($pkg.strip_components)" 2>&1 | ForEach-Object { Write-Host "  tar: $_" }
            if ($LASTEXITCODE -ne 0) { Fail "tar could not unpack $($pkg.archive)" }
            foreach ($patch in @($pkg.patches)) {
                if (-not $patch) { continue }
                $patchFile = Join-Path $root (To-LocalPath $patch.file)
                if (-not (Test-Path $patchFile)) { Fail "the patch recorded in deps\third-party.json is not in the repository: $($patch.file)" }
                if ((Get-Sha256 $patchFile) -ne $patch.sha256) { Fail "$($patch.file) does not have the SHA-256 recorded in deps\third-party.json" }
                Apply-Patch (Join-Path $CacheDir (To-LocalPath $patch.to)) $patchFile
                Write-Host "patched   $($patch.to) with $($patch.file)"
            }
            Set-Content -Path $stamp -Value $pkg.sha256 -NoNewline
        }
        foreach ($f in $pkg.files) {
            $p = Join-Path $CacheDir (To-LocalPath $f.to)
            if (-not (Test-Path $p)) { Fail "$($f.to) is missing after unpacking $($pkg.archive)" }
            if ($f.sha256 -and (Get-Sha256 $p) -ne $f.sha256) { Fail "$($f.to) does not have the SHA-256 recorded in deps\third-party.json. Remove the directory $dir and run again." }
        }
        Write-Host "package   $($pkg.id) $($pkg.version) sha256=$($pkg.sha256.Substring(0,16))"
        $dirs[$pkg.id] = $dir.Replace('\', '/')
    }

# 2. The NDK.
}
if (-not $SdkRoot) {
    foreach ($c in @("$env:DEVECO_STUDIO_HOME\sdk\default\openharmony\native", "${env:ProgramFiles}\Huawei\DevEco Studio\sdk\default\openharmony\native", 'C:\DevEco Studio\sdk\default\openharmony\native')) {
        if ($c -and (Test-Path (Join-Path $c 'llvm\bin\clang.exe'))) { $SdkRoot = $c; break }
    }
}
if (-not $SdkRoot -or -not (Test-Path (Join-Path $SdkRoot 'llvm\bin\clang.exe'))) { Fail 'HarmonyOS NDK (clang) not found; pass -SdkRoot <native dir>' }
$cc = Join-Path $SdkRoot 'llvm\bin\clang.exe'
$cxx = Join-Path $SdkRoot 'llvm\bin\clang++.exe'
$nm = Join-Path $SdkRoot 'llvm\bin\llvm-nm.exe'
$readelf = Join-Path $SdkRoot 'llvm\bin\llvm-readelf.exe'
$target = '--target=aarch64-linux-ohos'
$sysroot = "--sysroot=$(Join-Path $SdkRoot 'sysroot')"
if ($log) { Add-Content $log "sdk=$SdkRoot" }

# 3. Build. Objects and the link-time stub stay in the cache directory; only the two libraries go into the project.
$bridgeSource = Join-Path $here 'napi_bridge.c'
if (-not $PrebuiltDir) {
    $stubSource = Join-Path $here 'electron_stub.c'
    $stubLib = Join-Path $buildDir 'libelectron.so'
    $bridgeObj = Join-Path $buildDir 'napi_bridge.o'
    $ptySo = Join-Path $buildDir 'libpty_pty.so'
    $bridgeSo = Join-Path $buildDir 'libnapi_bridge.so'

    # Link-time stub with the soname libelectron.so, so that libpty_pty.so records libelectron.so as a dependency.
    Invoke-Tool 'stub' $cc @($target, $sysroot, '-fPIC', '-shared', '-Wl,-soname,libelectron.so', $stubSource, '-o', $stubLib)

    # The forwarders as an object with hidden visibility: they are used inside libpty_pty.so and are not exported by it.
    Invoke-Tool 'bridge object' $cc @($target, $sysroot, '-fPIC', '-O2', '-Wall', '-c', '-fvisibility=hidden', $bridgeSource, '-o', $bridgeObj)

    # The source path recorded in the library names the package, not the place where the cache directory is.
    $ptyDir = $dirs['node-pty']
    $ptyPackage = $packages | Where-Object { $_.id -eq 'node-pty' } | Select-Object -First 1
    Invoke-Tool 'libpty_pty.so' $cxx @($target, $sysroot, '-fPIC', '-shared', '-O2', '-std=gnu++17',
        '-D__MUSL__=1', '-DNAPI_VERSION=8',
        "-ffile-prefix-map=$ptyDir=$($ptyPackage.id)-$($ptyPackage.version)",
        "-I$ptyDir/src", "-I$($dirs['node-addon-api'])", "-I$($dirs['node-api-headers'])/include",
        "$ptyDir/src/unix/pty.cc", $bridgeObj, '-o', $ptySo,
        '-Wl,--no-as-needed', '-Wl,-Bsymbolic', "-L$buildDir", '-lelectron')

    Invoke-Tool 'libnapi_bridge.so' $cc @($target, $sysroot, '-fPIC', '-shared', '-O2', '-Wall',
        '-Wl,-soname,libnapi_bridge.so', $bridgeSource, '-o', $bridgeSo)
} else {
    $ptySo = Join-Path $PrebuiltDir 'libpty_pty.so'
    $bridgeSo = Join-Path $PrebuiltDir 'libnapi_bridge.so'
    foreach ($p in $ptySo, $bridgeSo) { if (-not (Test-Path $p)) { Fail "prebuilt library not found: $p" } }
}

# 4. Checks: architecture, dependencies, exported and undefined symbols.
foreach ($so in @($ptySo, $bridgeSo)) { Test-Elf $so }
$ptyNeeded = Get-Needed $ptySo
if ($log) { $ptyNeeded | Add-Content $log }
if ($ptyNeeded -notmatch 'NEEDED.*\[libelectron\.so\]') { Fail 'libpty_pty.so does not depend on libelectron.so' }
Test-NoUndefinedNapi $ptySo
Test-Exported $ptySo @('napi_register_module_v1')
Test-NoUndefinedNapi $bridgeSo
$forwarders = @(Select-String -Path $bridgeSource -Pattern '^\s*F\((napi_[a-z0-9_]+)\)' | ForEach-Object { $_.Matches[0].Groups[1].Value } | Sort-Object -Unique)
if ($forwarders.Count -lt 10) { Fail 'the list of N-API forwarders could not be read from napi_bridge.c' }
Test-Exported $bridgeSo $forwarders
if ($log) { Add-Content $log "checks passed: forwarders exported by libnapi_bridge.so = $($forwarders.Count)" }
if ($log) { Add-Content $log "done $(Get-Date -Format o)" }

# 5. Into the project, only when the built file differs from the one that is there.
Place-File $ptySo (Join-Path $outDir 'libpty_pty.so')
Place-File $bridgeSo (Join-Path $outDir 'libnapi_bridge.so')
Write-Host "terminal native libraries are in place (libnapi_bridge.so exports $($forwarders.Count) N-API forwarders)"
exit 0
