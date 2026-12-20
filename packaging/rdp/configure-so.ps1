# Step of packaging\rdp\build.ps1: configure a FreeRDP build tree for shared libraries
# (libfreerdp3.so, libfreerdp-client3.so, libwinpr3.so). It adds -Shared to configure.ps1 and takes the same
# parameters. The library shipped in the application does not need this tree.
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
& (Join-Path $PSScriptRoot "configure.ps1") -Shared @args
exit $LASTEXITCODE
