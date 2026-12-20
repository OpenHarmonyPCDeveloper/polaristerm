# Step of packaging\rdp\build.ps1: run CMake for FreeRDP with the HarmonyOS NDK toolchain
# (aarch64-linux-ohos) and create a build tree. By default the tree builds the static libraries
# libfreerdp3.a, libfreerdp-client3.a and libwinpr3.a that are linked into librdp_node.so; with -Shared it is
# configured for shared FreeRDP libraries instead.
# The file names that the compiler embeds (the __FILE__ macro) start with -SourceLabel, -BuildLabel and
# "OpenSSL" instead of the absolute paths of the directories, so the libraries do not depend on where the
# sources are stored.
# ASCII-only comments: Windows PowerShell 5.1 misparses UTF-8 comments in a file without BOM.
param(
    [Parameter(Mandatory = $true)][string]$SourceDir,    # FreeRDP sources, with packaging\rdp\freerdp-ohos.patch applied
    [Parameter(Mandatory = $true)][string]$BuildDir,     # build tree to create; an existing tree is removed first
    [Parameter(Mandatory = $true)][string]$OpenSslDir,   # directory with lib\libcrypto.a, lib\libssl.a and include\
    [Parameter(Mandatory = $true)][string]$SdkRoot,      # HarmonyOS NDK (its "native" directory)
    [string]$SourceLabel = "FreeRDP",                    # replacement for $SourceDir in embedded file names; "" keeps absolute paths
    [string]$BuildLabel = "FreeRDP-build",               # replacement for $BuildDir in embedded file names
    [switch]$Shared,                                    # configure shared FreeRDP libraries instead of static ones
    [string]$Log = ""                                   # file that receives the complete CMake output
)
$ErrorActionPreference = "Continue"

function Fail([string]$m) { Write-Host "configure.ps1: $m" -ForegroundColor Red; exit 1 }

$cmake = Join-Path $SdkRoot "build-tools\cmake\bin\cmake.exe"
$ninja = Join-Path $SdkRoot "build-tools\cmake\bin\ninja.exe"
$toolchain = Join-Path $SdkRoot "build\cmake\ohos.toolchain.cmake"
foreach ($f in @($cmake, $ninja, $toolchain,
        (Join-Path $OpenSslDir "lib\libcrypto.a"), (Join-Path $OpenSslDir "lib\libssl.a"), (Join-Path $OpenSslDir "include\openssl\ssl.h"),
        (Join-Path $SourceDir "CMakeLists.txt"))) {
    if (-not (Test-Path $f)) { Fail "not found: $f" }
}

# CMake arguments carry paths with forward slashes.
$src = $SourceDir.Replace("\", "/").TrimEnd("/")
$bld = $BuildDir.Replace("\", "/").TrimEnd("/")
$ssl = $OpenSslDir.Replace("\", "/").TrimEnd("/")
$bin = (Join-Path $SdkRoot "build-tools\cmake\bin").Replace("\", "/")

# The toolchain puts its own release flags (-O2 -DNDEBUG) in front of this value. The path mapping goes here and
# not into CMAKE_C_FLAGS because FreeRDP stores CMAKE_C_FLAGS as a text string inside its libraries.
$maps = @()
if ($SourceLabel) {
    $maps += "-ffile-prefix-map=$src=$SourceLabel"
    if ($BuildLabel -and -not ($bld.StartsWith($src) -or $src.StartsWith($bld))) {
        $maps += "-ffile-prefix-map=$bld=$BuildLabel"
    }
    $maps += "-ffile-prefix-map=$ssl=OpenSSL"
}

$cmakeArgs = @(
    "-G", "Ninja",
    "-DCMAKE_MAKE_PROGRAM=$bin/ninja.exe",
    "-DOHOS_STL=c++_shared", "-DOHOS_ARCH=arm64-v8a", "-DOHOS_PLATFORM=OHOS",
    "-DCMAKE_TOOLCHAIN_FILE=$(($toolchain.Replace("\", "/")))",
    "-DCMAKE_BUILD_TYPE=Release",
    "-DCMAKE_C_FLAGS=-D__OHOS__=1 -DOHOS=1",
    # No link-time optimization: FreeRDP enables it by default, and the LTO linker then names internal
    # symbols with a hash of the module path, so the library would differ with the build directory.
    "-DCMAKE_INTERPROCEDURAL_OPTIMIZATION=OFF"
)
if ($maps.Count -gt 0) { $cmakeArgs += "-DCMAKE_C_FLAGS_RELEASE=$($maps -join ' ')" }
if ($Shared) {
    $cmakeArgs += "-DBUILD_SHARED_LIBS=ON"
} else {
    $cmakeArgs += "-DFREERDP_BUILD_STATIC=ON", "-DBUILD_SHARED_LIBS=OFF"
}
$cmakeArgs += @(
    "-DWITH_SERVER=OFF", "-DWITH_CLIENT=ON", "-DWITH_CLIENT_SDL=OFF",
    "-DWITH_CAIRO=OFF", "-DWITH_FFMPEG=OFF", "-DWITH_SWSCALE=OFF", "-DWITH_JPEG=OFF",
    "-DWITH_PULSE=OFF", "-DWITH_ALSA=OFF", "-DWITH_OSS=OFF", "-DWITH_PCSC=OFF",
    "-DWITH_LIBUSB=OFF", "-DCHANNEL_URBDRC=OFF", "-DWITH_PKCS11=OFF", "-DWITH_KRB5=OFF",
    "-DWITH_UNICODE_BUILTIN=ON", "-DWITH_X11=OFF", "-DCHANNEL_PRINTER=OFF", "-DWITH_FUSE=OFF",
    "-DWITH_VAAPI=OFF", "-DWITH_LIBUSB=OFF", "-DCHANNEL_URBDRC=OFF", "-DWITH_UDPCAKER=OFF",
    "-DCHANNEL_PARALLEL=OFF", "-DCHANNEL_SERIAL=OFF",
    "-DCHANNEL_SMARTCARD=OFF", "-DWITH_WAYLAND=OFF", "-DWITH_GSSAPI=OFF", "-DWITH_GPROF=OFF",
    "-DWITH_LIBSYSTEMD=OFF", "-DWITH_VALGRIND_MEMCHECK=OFF",
    "-DWITH_OPENSSL=ON",
    "-DOPENSSL_ROOT_DIR=$ssl",
    "-DOPENSSL_INCLUDE_DIR=$ssl/include",
    "-DOPENSSL_CRYPTO_LIBRARY=$ssl/lib/libcrypto.a",
    "-DOPENSSL_SSL_LIBRARY=$ssl/lib/libssl.a",
    $src
)

if (Test-Path $BuildDir) { Remove-Item -Recurse -Force $BuildDir -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Force $BuildDir | Out-Null
Push-Location $BuildDir
$text = & $cmake @cmakeArgs 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ } }
$code = $LASTEXITCODE
Pop-Location
if ($Log) { $text | Set-Content -Path $Log -Encoding UTF8 }
$text | Select-Object -Last 12 | ForEach-Object { Write-Host "    $_" }
if ($code -ne 0) {
    $where = ""
    if ($Log) { $where = ", see $Log" }
    Fail ("CMake failed (exit $code)$where")
}
exit 0
