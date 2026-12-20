# tools/stage-hue.ps1 - put the HUE runtime (hue-init and libhueshim.so) into the packaged application directory.
# The two files are built by the ohpcd-hue repository. deps\hue.json records their version, their SHA-256 and
# the places they go to in this repository. The script takes the files from the first of these places that has
# both of them:
#   1. the directory named by the environment variable OHPCD_HUE_DIR,
#   2. ..\ohpcd-hue\dist next to this repository,
#   3. the cache directory deps\hue\<version>\, where both files have to have the recorded SHA-256,
#   4. a download from the address recorded in deps\hue.json, when there is one; the downloaded files have to
#      have the recorded SHA-256.
# The first two places hold a local build: its files are used as they are, and the script prints a note when
# one of them does not have the recorded SHA-256. A SHA256SUMS file in such a directory has to match the files.
# hue-init goes into the application package with its code signature. The build of ohpcd-hue writes the signed
# file as hue-init.signed; a directory that holds a local build provides that file as hue-init. The directory
# ..\ohpcd-hue\dist is used only when it holds hue-init.signed: when it holds hue-init without the signature,
# the script says so and goes on with the cache directory and the download.
# A target file that already holds a copy with the same hash is left alone.
# The script prints one line "hue-init sha256=<first 16 digits>" and one line for libhueshim.so.
# Exit code 0: both files are in place. Exit code 1: stopped; no file was copied.
# The cache directory is OHPCD_CACHE_DIR, or %LOCALAPPDATA%\ohpcd\cache\polaristerm.
# A download needs curl.exe, which is part of Windows 10 and later.
# ASCII-only comments: this file has no BOM, and Windows PowerShell 5.1 misparses UTF-8 comments.
param([string]$CacheDir = '')
$ErrorActionPreference = 'Continue'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$manifestPath = Join-Path $root 'deps\hue.json'
$appDir = 'hap/ohos_hap/web_engine/src/main/resources/resfile/resources/app/'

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

if (-not $CacheDir) { $CacheDir = $env:OHPCD_CACHE_DIR }
if (-not $CacheDir) { $CacheDir = Join-Path $env:LOCALAPPDATA 'ohpcd\cache\polaristerm' }

if (-not (Test-Path $manifestPath)) { Fail 'deps\hue.json not found' }
try { $manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Fail "deps\hue.json is not valid JSON: $($_.Exception.Message)" }
$files = @($manifest.files)
if ($files.Count -lt 2) { Fail 'deps\hue.json must list hue-init and libhueshim.so' }
foreach ($f in $files) {
    if (-not $f.sha256 -or -not $f.size) { Fail "deps\hue.json records no SHA-256 or no size for $($f.name)" }
}

function Get-LocalName([string]$dir, [string]$name) {
    # A local build provides hue-init as hue-init.signed when that file is there.
    if (($name -eq 'hue-init') -and (Test-Path (Join-Path $dir 'hue-init.signed') -PathType Leaf)) { return 'hue-init.signed' }
    return $name
}
function Test-HasBoth([string]$dir) {
    foreach ($f in $files) {
        if (-not (Test-Path (Join-Path $dir (Get-LocalName $dir $f.name)) -PathType Leaf)) { return $false }
    }
    return $true
}
function Test-SumsFile([string]$dir) {
    $sums = Join-Path $dir 'SHA256SUMS'
    if (-not (Test-Path $sums)) { return }
    $lines = @(Get-Content $sums)
    foreach ($f in $files) {
        $name = $localNames[$f.name]
        $hit = @($lines | Where-Object { $_ -match ('^[0-9a-fA-F]{64}\s+\*?' + [regex]::Escape($name) + '$') })
        if ($hit.Count -eq 0) { continue }
        $recorded = ($hit[0] -split '\s+')[0].ToLower()
        $got = Get-Sha256 (Join-Path $dir $name)
        if ($got -ne $recorded) { Fail "$name in $dir has SHA-256 $got, but SHA256SUMS there records $recorded" }
    }
}
function Get-FromRecordedHashes([string]$dir) {
    foreach ($f in $files) {
        $p = Join-Path $dir $f.name
        $got = Get-Sha256 $p
        if ($got -ne $f.sha256) {
            Fail "$($f.name) in $dir has SHA-256 $got, but deps\hue.json records $($f.sha256). Remove the directory and run again."
        }
    }
}
function Get-Downloaded([string]$dir) {
    if (-not $manifest.url) { Fail $noSource }
    New-Item -ItemType Directory -Force $dir | Out-Null
    $base = ([string]$manifest.url).TrimEnd('/')
    foreach ($f in $files) {
        $url = "$base/$($f.name)"
        $part = Join-Path $dir "$($f.name).part"
        $attempt = 0
        $stalled = 0
        while ($attempt -lt 20) {
            $attempt++
            $have = 0
            if (Test-Path $part) { $have = (Get-Item $part).Length }
            if ($have -ge $f.size) { break }
            Write-Host "download  $($f.name), attempt $attempt from byte $have"
            & curl.exe -sS -f -L -C - --connect-timeout 15 --speed-limit 10240 --speed-time 20 -o $part $url 2>&1 |
                ForEach-Object { Write-Host "  curl: $_" }
            $code = $LASTEXITCODE
            if ($code -eq 22) { Fail "the server answered with an error for $url" }
            if ($code -eq 33) { Remove-Item $part -Force -ErrorAction SilentlyContinue }  # byte ranges refused: start again
            if ($code -eq 0) { break }   # curl is through: the size and the hash of the file decide
            # Three attempts in a row that did not add one byte point to the address or the network.
            $now = 0
            if (Test-Path $part) { $now = (Get-Item $part).Length }
            if ($code -ne 0 -and $now -le $have) { $stalled++ } else { $stalled = 0 }
            if ($stalled -ge 3) { Fail "the download made no progress three times in a row (last curl exit code $code): $url. Run again to resume." }
            Start-Sleep -Seconds 2
        }
        if (-not (Test-Path $part)) { Fail "the download did not produce a file for $($f.name)" }
        $got = Get-Sha256 $part
        if ($got -ne $f.sha256) {
            Remove-Item $part -Force
            Fail "the downloaded $($f.name) has SHA-256 $got, but deps\hue.json records $($f.sha256). Nothing was copied."
        }
        Move-Item $part (Join-Path $dir $f.name) -Force
    }
}

# 1 to 4: where the two files come from.
$cacheDirForHue = Join-Path $CacheDir (To-LocalPath $manifest.cache)
$noSource = "$($files[0].name) and $($files[1].name) were not found. Provide them in one of these places: the directory named by the environment variable OHPCD_HUE_DIR; ..\ohpcd-hue\dist next to the repository; $cacheDirForHue (both files with the SHA-256 recorded in deps\hue.json); or an address to download them from, recorded as ""url"" in deps\hue.json."
$source = ''
$kind = ''
$strict = $false
if ($env:OHPCD_HUE_DIR) {
    if (-not (Test-Path $env:OHPCD_HUE_DIR -PathType Container)) { Fail "OHPCD_HUE_DIR names a directory that does not exist: $env:OHPCD_HUE_DIR" }
    if (-not (Test-HasBoth $env:OHPCD_HUE_DIR)) { Fail "OHPCD_HUE_DIR does not hold $($files[0].name) and $($files[1].name): $env:OHPCD_HUE_DIR" }
    $source = (Resolve-Path $env:OHPCD_HUE_DIR).Path
    $kind = 'OHPCD_HUE_DIR'
} else {
    $sibling = Join-Path $root '..\ohpcd-hue\dist'
    if ((Test-Path (Join-Path $sibling 'hue-init.signed') -PathType Leaf) -and (Test-HasBoth $sibling)) {
        $source = (Resolve-Path $sibling).Path
        $kind = '..\ohpcd-hue\dist'
        $versionFile = Join-Path $root '..\ohpcd-hue\VERSION'
        if ((Test-Path $versionFile) -and ((Get-Content $versionFile -Raw).Trim() -ne $manifest.version)) {
            Write-Host "note      ..\ohpcd-hue\VERSION says $((Get-Content $versionFile -Raw).Trim()); deps\hue.json records $($manifest.version)"
        }
    } else {
        if (Test-HasBoth $sibling) {
            Write-Host 'note      ..\ohpcd-hue\dist holds hue-init without its code signature. Run scripts\build.sh --sign in ..\ohpcd-hue. The cache directory and the download are tried next.'
        }
        if (Test-HasBoth $cacheDirForHue) {
            Get-FromRecordedHashes $cacheDirForHue
            $source = $cacheDirForHue
            $kind = 'cache'
            $strict = $true
        } else {
            Get-Downloaded $cacheDirForHue
            Get-FromRecordedHashes $cacheDirForHue
            $source = $cacheDirForHue
            $kind = 'download'
            $strict = $true
        }
    }
}
# The file names in the chosen directory: a local build provides hue-init as hue-init.signed.
$localNames = @{}
foreach ($f in $files) {
    $localNames[$f.name] = $f.name
    if ($kind -eq 'OHPCD_HUE_DIR' -or $kind -eq '..\ohpcd-hue\dist') { $localNames[$f.name] = Get-LocalName $source $f.name }
}
Test-SumsFile $source
Write-Host "source    $kind"

foreach ($f in $files) {
    $name = $localNames[$f.name]
    $from = Join-Path $source $name
    $sha = Get-Sha256 $from
    if (-not $strict -and $sha -ne $f.sha256) {
        Write-Host "note      $name from $kind has SHA-256 $($sha.Substring(0,16)); deps\hue.json records $($f.sha256.Substring(0,16))"
    }
    foreach ($rel in $f.to) {
        $target = Join-Path $root (To-LocalPath $rel)
        $label = $rel.Substring($appDir.Length)
        if ((Test-Path $target) -and ((Get-Sha256 $target) -eq $sha)) {
            Write-Host "in place  $label"
            continue
        }
        New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
        Copy-Item $from $target -Force
        if ((Get-Sha256 $target) -ne $sha) { Fail "the copy of $label does not have the hash of the file it was copied from" }
        Write-Host "placed    $label"
    }
    Write-Host "$($f.name) sha256=$($sha.Substring(0,16))"
}
exit 0
