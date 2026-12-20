# Build rdp-node with the default variant "full" (the library shipped in the application):
#   powershell -File build-full.ps1 <the parameters of build.ps1, at least -BuildDir and -SdkRoot>
# This is the same as build.ps1 without -Variant.
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
& (Join-Path $PSScriptRoot "build.ps1") -Variant full @args
exit $LASTEXITCODE
