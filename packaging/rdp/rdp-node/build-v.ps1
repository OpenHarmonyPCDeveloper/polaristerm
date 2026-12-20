# Build rdp-node with a variant other than the default, for experiments:
#   powershell -File build-v.ps1 <variant> <the parameters of build.ps1, at least -BuildDir and -SdkRoot>
# The application uses the default variant "full" (build.ps1 without -Variant).
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
if ($args.Count -lt 1) {
    Write-Host "usage: build-v.ps1 <full|sslinit|stub|newprobe|winpronly|freerdpwhole|fullwhole> <parameters of build.ps1>" -ForegroundColor Red
    exit 1
}
$variant = $args[0]
$rest = @($args | Select-Object -Skip 1)
& (Join-Path $PSScriptRoot "build.ps1") -Variant $variant @rest
exit $LASTEXITCODE
