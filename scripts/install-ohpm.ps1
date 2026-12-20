# Installs the packages of the HarmonyOS project with ohpm, the package manager that comes with DevEco Studio.
# They are declared in the oh-package.json5 files under hap\ohos_hap:
#   the link from the electron module to the web_engine module (electron\oh_modules\web_engine), without which
#   the ArkTS compilation of the electron module stops with "Cannot find module 'web_engine'";
#   @ohos/hypium, inversify and reflect-metadata from the ohpm registry (https://ohpm.openharmony.cn).
# The oh_modules directories and the lock files are not part of the repository, so a fresh checkout needs this
# before its first build. Nothing is done when the link to web_engine exists; -Force installs again.
# ohpm resolves the versions anew on a fresh checkout. The registry is needed for that.
#   ohpm install --all      is what DevEco Studio runs when a project is synchronised.
# Environment variables:
#   DEVECO_STUDIO_HOME  installation directory of DevEco Studio (otherwise the usual locations are tried)
# Any failing step ends the script with exit code 1.
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
param([switch]$Force)
$ErrorActionPreference = "Continue"

function Fail([string]$m) { Write-Host "install-ohpm.ps1: $m" -ForegroundColor Red; exit 1 }

. (Join-Path $PSScriptRoot "common.ps1")
$project = Join-Path $Script:RepoRoot "hap\ohos_hap"
$link = Join-Path $project "electron\oh_modules\web_engine"
if (-not $Force -and (Test-Path $link)) {
    Write-Host "ohpm  the packages of the HarmonyOS project are installed; nothing to do"
    exit 0
}
$deveco = Get-DevEcoHome
$ohpm = if ($deveco) { Join-Path $deveco "tools\ohpm\bin\ohpm.bat" } else { "" }
if (-not $ohpm -or -not (Test-Path $ohpm)) {
    Fail "ohpm.bat not found under any DevEco Studio install (set DEVECO_STUDIO_HOME)"
}
Write-Host "ohpm install --all (hap\ohos_hap)"
Push-Location $project
$text = & $ohpm install --all 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }
$code = $LASTEXITCODE
Pop-Location
$text | Select-Object -Last 3 | ForEach-Object { Write-Host "    $_" }
if ($code -ne 0) { Fail "ohpm install failed (exit $code)" }
if (-not (Test-Path $link)) { Fail "ohpm install did not create the link electron\oh_modules\web_engine" }
Write-Host "ohpm  the packages of the HarmonyOS project are installed"
exit 0
