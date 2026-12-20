# scripts/fetch-engine.ps1 - put the Electron engine into the HarmonyOS project.
# The engine is the third-party Electron for OpenHarmony runtime package recorded in deps\third-party.json
# under the id "electron-engine". The script
#   downloads the package into the cache directory (an interrupted download is resumed),
#   stops unless its SHA-256 is the recorded one,
#   unpacks it and copies the listed libraries to hap\ohos_hap\electron\libs\arm64-v8a and the listed
#   runtime files to hap\ohos_hap\web_engine\src\main\resources\resfile.
# The cache directory is OHPCD_CACHE_DIR, or %LOCALAPPDATA%\ohpcd\cache\polaristerm.
# A target file that already holds a copy with the recorded SHA-256 is left alone.
# Exit code 0: every file is in place. Exit code 1: stopped; nothing unverified is copied into the project.
# Needs curl.exe and tar.exe, which are part of Windows 10 and later.
# ASCII-only comments: this file has no BOM, and Windows PowerShell 5.1 misparses UTF-8 comments.
param([string]$CacheDir = '')
$ErrorActionPreference = 'Continue'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$manifestPath = Join-Path $root 'deps\third-party.json'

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

if (-not (Test-Path $manifestPath)) { Fail "deps\third-party.json not found" }
try { $manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Fail "deps\third-party.json is not valid JSON: $($_.Exception.Message)" }
$entry = $manifest.inputs | Where-Object { $_.id -eq 'electron-engine' } | Select-Object -First 1
if (-not $entry) { Fail 'deps\third-party.json has no input with the id "electron-engine"' }

# 1. Which files are missing from the project, or differ from the recorded hash.
$todo = @()
foreach ($f in $entry.files) {
    $target = Join-Path $root (To-LocalPath $f.to)
    $state = 'missing'
    if (Test-Path $target) {
        if ((Get-Sha256 $target) -eq $f.sha256) { $state = 'in place' } else { $state = 'different' }
    }
    if ($state -eq 'in place') { Write-Host "in place  $($f.to) sha256=$($f.sha256.Substring(0,16))" }
    else { Write-Host "$state    $($f.to)"; $todo += $f }
}
if ($todo.Count -eq 0) { Write-Host 'Electron engine: all files are in place'; exit 0 }

# 2. The package in the cache directory, with the recorded SHA-256.
if (-not $entry.size) { Fail "deps\third-party.json records no size for the package; the download cannot be checked for completeness" }
$archive = Join-Path $CacheDir (To-LocalPath $entry.cache)
New-Item -ItemType Directory -Force (Split-Path -Parent $archive) | Out-Null
if (Test-Path $archive) {
    if ((Get-Sha256 $archive) -ne $entry.sha256) {
        Fail "the cached package does not have the SHA-256 recorded in deps\third-party.json: $archive. Remove it and run again."
    }
    Write-Host "cached    $($entry.cache) sha256=$($entry.sha256.Substring(0,16))"
} else {
    $part = "$archive.part"
    $attempt = 0
    $stalled = 0
    $finished = $false
    while ($attempt -lt 40) {
        $attempt++
        $have = 0
        if (Test-Path $part) { $have = (Get-Item $part).Length }
        if ($have -ge $entry.size) { break }
        Write-Host "download  attempt $attempt from byte $have"
        & curl.exe -sS -f -L -C - --connect-timeout 15 --speed-limit 10240 --speed-time 20 -A 'curl/8' -o $part $entry.url 2>&1 |
            ForEach-Object { Write-Host "  curl: $_" }
        $code = $LASTEXITCODE
        if ($code -eq 22) { Fail "the server answered with an error for $($entry.url)" }
        if ($code -eq 33) { Remove-Item $part -Force -ErrorAction SilentlyContinue }  # byte ranges refused: start again
        if ($code -eq 0) { $finished = $true; break }   # curl is through: what is there is all the server sends
        # Three attempts in a row that did not add one byte point to the address or the network.
        $now = 0
        if (Test-Path $part) { $now = (Get-Item $part).Length }
        if ($code -ne 0 -and $now -le $have) { $stalled++ } else { $stalled = 0 }
        if ($stalled -ge 3) { Fail "the download made no progress three times in a row (last curl exit code $code): $($entry.url). Run again to resume." }
        Start-Sleep -Seconds 2
    }
    if (-not (Test-Path $part)) { Fail "the download did not produce a file: $part" }
    $have = (Get-Item $part).Length
    if ($have -lt $entry.size) {
        if ($finished) { Fail "the server delivered a file of $have bytes, but deps\third-party.json records $($entry.size) bytes for $($entry.archive)" }
        Fail "download incomplete: $have of $($entry.size) bytes. Run again to resume."
    }
    $got = Get-Sha256 $part
    if ($got -ne $entry.sha256) {
        Remove-Item $part -Force
        Fail "the downloaded package has SHA-256 $got, but deps\third-party.json records $($entry.sha256). Nothing was copied."
    }
    Move-Item $part $archive
    Write-Host "downloaded $($entry.cache) sha256=$($got.Substring(0,16))"
}

# 3. The tar.gz that the package consists of, taken out of the zip.
$innerPath = Join-Path $CacheDir (To-LocalPath $entry.inner.cache)
New-Item -ItemType Directory -Force (Split-Path -Parent $innerPath) | Out-Null
if (-not (Test-Path $innerPath) -or (Get-Sha256 $innerPath) -ne $entry.inner.sha256) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $tmp = "$innerPath.tmp"
    $zip = [System.IO.Compression.ZipFile]::OpenRead($archive)
    try {
        $member = $zip.Entries | Where-Object { $_.FullName -eq $entry.inner.member } | Select-Object -First 1
        if (-not $member) { Fail "the package does not contain $($entry.inner.member)" }
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($member, $tmp, $true)
    } finally { $zip.Dispose() }
    if ((Get-Sha256 $tmp) -ne $entry.inner.sha256) {
        Remove-Item $tmp -Force
        Fail "$($entry.inner.member) inside the package does not have the recorded SHA-256. Nothing was copied."
    }
    Move-Item $tmp $innerPath -Force
}

# 4. Unpack only the files that are needed, check each one, copy it into the project.
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
if (-not (Test-Path $tar)) { $tar = 'tar.exe' }
$unpackDir = Join-Path (Split-Path -Parent $innerPath) 'x'
New-Item -ItemType Directory -Force $unpackDir | Out-Null
$members = @($todo | ForEach-Object { $_.from })
& $tar -xzf $innerPath -C $unpackDir @members 2>&1 | ForEach-Object { Write-Host "  tar: $_" }
if ($LASTEXITCODE -ne 0) { Fail "tar could not unpack the engine files from $($entry.inner.member)" }
foreach ($f in $todo) {
    $unpacked = Join-Path $unpackDir (To-LocalPath $f.from)
    if (-not (Test-Path $unpacked)) { Fail "$($f.from) was not unpacked from the package" }
    $got = Get-Sha256 $unpacked
    if ($got -ne $f.sha256) { Fail "$($f.from) has SHA-256 $got inside the package, but deps\third-party.json records $($f.sha256). Nothing more was copied." }
    $target = Join-Path $root (To-LocalPath $f.to)
    New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
    Copy-Item $unpacked $target -Force
    Remove-Item $unpacked -Force
    if ((Get-Sha256 $target) -ne $f.sha256) { Fail "the copy of $($f.to) does not have the recorded SHA-256" }
    Write-Host "placed    $($f.to) sha256=$($f.sha256.Substring(0,16))"
}
Remove-Item $unpackDir -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "Electron engine: $($todo.Count) file(s) put in place, $($entry.files.Count) in total"
exit 0
