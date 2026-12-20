# Shared by scripts\build.ps1 and scripts\build-release.ps1.
# ASCII-only comments: these files have no BOM, and Windows PowerShell 5.1 misparses UTF-8 comments.

$Script:RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Script:ProfileFile = Join-Path $Script:RepoRoot "hap\ohos_hap\build-profile.json5"
$Script:SignKeys = @("certpath", "storePassword", "keyAlias", "keyPassword", "profile", "signAlg", "storeFile")
# The signing values are written into the build profile only for the duration of the hvigor run.
# Build scripts call Restore-SigningMaterial first, Enter-SigningMaterial before hvigor, and
# Exit-SigningMaterial in a finally block. The profile as it was before the values were written is
# also kept outside the repository (see Get-SigningRestoreFile), so that a run which is killed
# before its finally block (process killed, window closed, power loss) is undone by the next run.
$Script:ProfileOriginal = $null
$Script:SigningValuePattern = '"(certpath|storePassword|keyAlias|keyPassword|profile|signAlg|storeFile)"\s*:\s*"([^"]*)"'

function Get-DevEcoHome {
    # The first DevEco Studio install that has hvigor, or $null when there is none.
    # DEVECO_STUDIO_HOME selects an install explicitly.
    foreach ($c in @($env:DEVECO_STUDIO_HOME, "C:\Program Files\Huawei\DevEco Studio", "C:\DevEco Studio", "$env:LOCALAPPDATA\Huawei\DevEco Studio")) {
        if ($c -and (Test-Path "$c\tools\hvigor\bin\hvigorw.bat")) { return $c }
    }
    return $null
}

function Get-SigningMaterial {
    # Returns a hashtable with the seven signing values, or $null when they are not all available.
    # Source 1: the JSON file named by OHPCD_SIGNING_FILE
    #           (default: <user profile>\.ohpcd\signing\polaristerm.json, with the keys used by the build profile).
    # Source 2: the variables OHPCD_SIGN_CERTFILE, OHPCD_SIGN_KEYSTORE, OHPCD_SIGN_KEYALIAS, OHPCD_SIGN_KEYPWD,
    #           OHPCD_SIGN_KEYSTOREPWD and OHPCD_SIGN_PROFILE (signAlg defaults to SHA256withECDSA).
    # Variables win over the file. The values are never written to the console or the log.
    # The values go into the build profile as they are. storePassword and keyPassword have to be the encrypted
    # strings that DevEco Studio writes: hvigor always decrypts them, with the folder "material" that sits next
    # to the keystore (the directory of storeFile), and rejects plaintext passwords (errors 00303116, 00303242,
    # 00308018). So the keystore is used together with that folder. signAlg must be SHA256withECDSA.
    $m = @{}
    $file = $env:OHPCD_SIGNING_FILE
    if (-not $file) { $file = Join-Path $env:USERPROFILE ".ohpcd\signing\polaristerm.json" }
    if (Test-Path $file) {
        $j = Get-Content $file -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($k in $Script:SignKeys) { if ($j.$k) { $m[$k] = [string]$j.$k } }
    }
    $vars = @{ certpath = "OHPCD_SIGN_CERTFILE"; storeFile = "OHPCD_SIGN_KEYSTORE"; keyAlias = "OHPCD_SIGN_KEYALIAS"
               keyPassword = "OHPCD_SIGN_KEYPWD"; storePassword = "OHPCD_SIGN_KEYSTOREPWD"; profile = "OHPCD_SIGN_PROFILE" }
    foreach ($k in $vars.Keys) {
        $v = [Environment]::GetEnvironmentVariable($vars[$k])
        if ($v) { $m[$k] = $v }
    }
    if (-not $m["signAlg"]) { $m["signAlg"] = "SHA256withECDSA" }
    foreach ($k in $Script:SignKeys) { if (-not $m[$k]) { return $null } }
    return $m
}

function ConvertTo-JsonString([string]$s) {
    return '"' + $s.Replace('\', '\\').Replace('"', '\"') + '"'
}

function Get-SigningRestoreFile {
    # The file, outside the repository, that holds the build profile as it was before the signing
    # values were written. One per repository location. It never holds signing values.
    $base = $env:LOCALAPPDATA
    if (-not $base) { $base = [System.IO.Path]::GetTempPath() }
    $h = [System.Security.Cryptography.SHA256]::Create()
    $id = ([System.BitConverter]::ToString($h.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Script:RepoRoot.ToLower())))).Replace("-", "").Substring(0, 16).ToLower()
    return Join-Path (Join-Path $base "ohpcd\signing-restore") ("polaristerm-$id.build-profile.json5")
}

function Test-SigningValuesPresent([byte[]]$Bytes) {
    # $true when any of the seven signing values in the given profile bytes is not empty.
    $text = [System.Text.Encoding]::UTF8.GetString($Bytes)
    foreach ($m in [regex]::Matches($text, $Script:SigningValuePattern)) {
        if ($m.Groups[2].Value) { return $true }
    }
    return $false
}

function Restore-SigningMaterial {
    # Puts the build profile back after a run that ended before its finally block. Returns $true
    # when there was something to undo. Called at the start of every build script.
    $keep = Get-SigningRestoreFile
    if (-not (Test-Path $keep)) { return $false }
    $bytes = [System.IO.File]::ReadAllBytes($keep)
    $dirty = $false
    if (Test-Path $Script:ProfileFile) { $dirty = Test-SigningValuesPresent ([System.IO.File]::ReadAllBytes($Script:ProfileFile)) }
    if ($dirty -or -not (Test-Path $Script:ProfileFile)) {
        [System.IO.File]::WriteAllBytes($Script:ProfileFile, $bytes)
    }
    Remove-Item $keep -Force
    return $true
}

function Enter-SigningMaterial([hashtable]$Material) {
    # Writes the signing values into the build profile for the duration of the hvigor run.
    # The committed file carries empty values for them. The script stops when the file is not in that
    # state: an earlier run did not put it back, and writing into it would mix two sets of values.
    # It also stops when the folder "material" is not next to the keystore: hvigor cannot decrypt the
    # passwords without it (see Get-SigningMaterial).
    $keystoreDir = Split-Path ([string]$Material["storeFile"]) -Parent
    $materialDir = Join-Path $(if ($keystoreDir) { $keystoreDir } else { "." }) "material"
    if (-not (Test-Path $materialDir)) {
        Write-Host "FATAL: the folder material is missing next to the keystore; hvigor cannot decrypt the signing passwords without it. Keep the keystore together with its material folder." -ForegroundColor Red
        exit 1
    }
    $bytes = [System.IO.File]::ReadAllBytes($Script:ProfileFile)
    $hasBom = $bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF
    $text = [System.Text.Encoding]::UTF8.GetString($bytes)
    if ($hasBom) { $text = $text.Substring(1) }
    foreach ($k in $Script:SignKeys) {
        $pattern = '("' + [regex]::Escape($k) + '"\s*:\s*)""'
        if (-not [regex]::IsMatch($text, $pattern)) {
            Write-Host "FATAL: hap\ohos_hap\build-profile.json5 is not in its committed state (the signing value for $k is not empty). Restore it with: git checkout -- hap/ohos_hap/build-profile.json5" -ForegroundColor Red
            exit 1
        }
        $replacement = '${1}' + ((ConvertTo-JsonString $Material[$k]).Replace('$', '$$'))
        $text = [regex]::Replace($text, $pattern, $replacement)
    }
    $keep = Get-SigningRestoreFile
    $dir = Split-Path $keep -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    [System.IO.File]::WriteAllBytes($keep, $bytes)
    $Script:ProfileOriginal = $bytes
    [System.IO.File]::WriteAllText($Script:ProfileFile, $text, (New-Object System.Text.UTF8Encoding($hasBom)))
}

function Exit-SigningMaterial {
    # Puts the build profile back byte for byte and removes the copy kept outside the repository.
    # Safe to call when nothing was written.
    if ($Script:ProfileOriginal) {
        [System.IO.File]::WriteAllBytes($Script:ProfileFile, $Script:ProfileOriginal)
        $Script:ProfileOriginal = $null
    }
    $keep = Get-SigningRestoreFile
    if (Test-Path $keep) { Remove-Item $keep -Force }
}

function Get-Sha256([string]$path) {
    if (Test-Path $path) { return (Get-FileHash $path -Algorithm SHA256).Hash.ToLower() }
    return "missing"
}

function Get-CacheDirectory {
    # The directory of downloaded files and of what a build moves aside: OHPCD_CACHE_DIR, or
    # %LOCALAPPDATA%\ohpcd\cache\polaristerm.
    if ($env:OHPCD_CACHE_DIR) { return $env:OHPCD_CACHE_DIR }
    return (Join-Path $env:LOCALAPPDATA "ohpcd\cache\polaristerm")
}

function Remove-StaleBuildDirectories {
    # Remove-BuildDirectory moves a directory into "stale" when deleted files in it are still listed. A later
    # build removes it when nothing keeps those files listed any more.
    $stale = Join-Path (Get-CacheDirectory) "stale"
    if (Test-Path -LiteralPath $stale) { Remove-Item -LiteralPath $stale -Recurse -Force -ErrorAction SilentlyContinue }
}

function Remove-BuildDirectory([string]$path) {
    # Removes a directory of the working tree and returns $true when it is gone. A process can keep a file of
    # it open for a moment after it has exited (hvigor does), so the removal is tried again for a few seconds.
    # A directory that stays would make the build package stale files: the callers stop the build when this
    # returns $false.
    Remove-StaleBuildDirectories
    foreach ($i in 1..10) {
        if (-not (Test-Path -LiteralPath $path)) { return $true }
        Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction SilentlyContinue
        if (-not (Test-Path -LiteralPath $path)) { return $true }
        Start-Sleep -Milliseconds 500
    }
    # A deleted file stays listed in its directory while another process keeps a handle to it open (a virus
    # scanner or the search indexer can do so for minutes), and the directories above it cannot be removed
    # until then. Such a file is reported as not found. When nothing else is left, the directory is moved
    # into the cache directory, out of the working tree; a later build removes it there.
    $listed = @(Get-ChildItem -LiteralPath $path -Recurse -Force -File -ErrorAction SilentlyContinue |
        Where-Object { Test-Path -LiteralPath $_.FullName })
    if ($listed.Count -gt 0) { return $false }
    $module = Split-Path (Split-Path $path -Parent) -Leaf
    $stale = Join-Path (Get-CacheDirectory) "stale"
    $target = Join-Path $stale ("{0}-{1}-{2}" -f $module, (Split-Path $path -Leaf), (Get-Date -Format "yyyyMMdd-HHmmss-fff"))
    try {
        New-Item -ItemType Directory -Force $stale | Out-Null
        Move-Item -LiteralPath $path -Destination $target -ErrorAction Stop
    } catch { return $false }
    if ($log) { "build cache moved aside; deleted files in it are still listed: $path -> $target" | Out-File $log -Append -Encoding utf8 }
    return $true
}
