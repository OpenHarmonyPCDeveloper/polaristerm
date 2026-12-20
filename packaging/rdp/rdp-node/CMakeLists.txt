cmake_minimum_required(VERSION 3.16)
project(rdp-node C)

# Cross build for HarmonyOS (aarch64-linux-ohos) with the NDK toolchain (ohos.toolchain.cmake) and Ninja.
# packaging\rdp\build.ps1 passes the directories:
#   FREERDP_SOURCE_DIR   FreeRDP sources (public headers)
#   FREERDP_BUILD_DIR    FreeRDP build tree: libfreerdp3.a, libfreerdp-client3.a, libwinpr3.a and generated headers
#   FREERDP_HEADER_DIR   build tree whose generated headers are included; empty means FREERDP_BUILD_DIR
#   OPENSSL_ROOT_DIR     directory with lib/libssl.a, lib/libcrypto.a and include
#   ELECTRON_LIBRARY     libelectron.so, linked only with RDP_LINK_MODE=e1
set(FREERDP_SOURCE_DIR "" CACHE PATH "FreeRDP source directory")
set(FREERDP_BUILD_DIR "" CACHE PATH "FreeRDP build tree with the static libraries")
set(FREERDP_HEADER_DIR "" CACHE PATH "FreeRDP build tree with the generated headers (default: FREERDP_BUILD_DIR)")
set(OPENSSL_ROOT_DIR "" CACHE PATH "Directory with the OpenSSL static libraries and headers")
get_filename_component(REPO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../.." ABSOLUTE)
set(ELECTRON_LIBRARY "${REPO_ROOT}/hap/ohos_hap/electron/libs/arm64-v8a/libelectron.so" CACHE FILEPATH "libelectron.so (RDP_LINK_MODE=e1)")

# RDP_VARIANT selects the sources that are linked (see rdp_stub.c and the probe switches in rdp_node.c).
# The library shipped in the application is built with "full".
set(RDP_VARIANT "full" CACHE STRING "full|sslinit|stub|newprobe|winpronly|freerdpwhole|fullwhole")
set(RDP_LINK_MODE "undef" CACHE STRING "undef|e1")
set_property(CACHE RDP_VARIANT PROPERTY STRINGS "full;sslinit;stub;newprobe;winpronly;freerdpwhole;fullwhole")
set_property(CACHE RDP_LINK_MODE PROPERTY STRINGS "undef;e1")

if(RDP_VARIANT STREQUAL "full" OR RDP_VARIANT STREQUAL "fullwhole")
  add_library(rdp-node SHARED rdp_node.c)
else()
  add_library(rdp-node SHARED rdp_stub.c)
endif()

set_target_properties(rdp-node PROPERTIES PREFIX "" SUFFIX ".node")

# The napi_* entry points of the module are self-forwarding functions (napi_fwd.h) and resolve at load time
# from the libelectron.so that is already loaded in the process, so libelectron.so is not linked by default.
# RDP_LINK_MODE=e1 links it at build time, as for a regular Node addon.
if(RDP_LINK_MODE STREQUAL "e1")
  if(NOT EXISTS "${ELECTRON_LIBRARY}")
    message(FATAL_ERROR "ELECTRON_LIBRARY does not exist: ${ELECTRON_LIBRARY}")
  endif()
  target_link_libraries(rdp-node PRIVATE "${ELECTRON_LIBRARY}")
endif()

function(require_dir variable)
  if(NOT ${variable})
    message(FATAL_ERROR "${variable} is not set; run packaging\\rdp\\build.ps1")
  endif()
endfunction()

if(NOT FREERDP_HEADER_DIR)
  set(FREERDP_HEADER_DIR "${FREERDP_BUILD_DIR}")
endif()

if(RDP_VARIANT STREQUAL "full")
  require_dir(FREERDP_SOURCE_DIR)
  require_dir(FREERDP_BUILD_DIR)
  require_dir(OPENSSL_ROOT_DIR)
  target_include_directories(rdp-node PRIVATE
    "${FREERDP_SOURCE_DIR}/include"
    "${FREERDP_SOURCE_DIR}/winpr/include"
    "${FREERDP_HEADER_DIR}/include"
    "${FREERDP_HEADER_DIR}/winpr/include"
  )
  # One self-contained library: static freerdp + client + winpr + openssl.
  target_link_libraries(rdp-node PRIVATE
    "${FREERDP_BUILD_DIR}/libfreerdp/libfreerdp3.a"
    "${FREERDP_BUILD_DIR}/client/common/libfreerdp-client3.a"
    "${FREERDP_BUILD_DIR}/winpr/libwinpr/libwinpr3.a"
    "${OPENSSL_ROOT_DIR}/lib/libssl.a"
    "${OPENSSL_ROOT_DIR}/lib/libcrypto.a"
    -lz -lpthread -ldl -lm)
elseif(RDP_VARIANT STREQUAL "newprobe")
  require_dir(FREERDP_SOURCE_DIR)
  require_dir(FREERDP_BUILD_DIR)
  require_dir(OPENSSL_ROOT_DIR)
  target_compile_definitions(rdp-node PRIVATE RDP_NEW_PROBE=1)
  target_include_directories(rdp-node PRIVATE
    "${FREERDP_SOURCE_DIR}/include"
    "${FREERDP_SOURCE_DIR}/winpr/include"
    "${FREERDP_BUILD_DIR}/include"
    "${FREERDP_BUILD_DIR}/winpr/include"
  )
  target_link_libraries(rdp-node PRIVATE
    -Wl,--whole-archive "${FREERDP_BUILD_DIR}/winpr/libwinpr/libwinpr3.a" -Wl,--no-whole-archive
    "${OPENSSL_ROOT_DIR}/lib/libssl.a"
    "${OPENSSL_ROOT_DIR}/lib/libcrypto.a"
    -lpthread -ldl -lm)
elseif(RDP_VARIANT STREQUAL "fullwhole")
  require_dir(FREERDP_SOURCE_DIR)
  require_dir(FREERDP_BUILD_DIR)
  require_dir(OPENSSL_ROOT_DIR)
  target_include_directories(rdp-node PRIVATE
    "${FREERDP_SOURCE_DIR}/include"
    "${FREERDP_SOURCE_DIR}/winpr/include"
    "${FREERDP_HEADER_DIR}/include"
    "${FREERDP_HEADER_DIR}/winpr/include"
  )
  target_link_libraries(rdp-node PRIVATE
    -Wl,--whole-archive
    "${FREERDP_BUILD_DIR}/libfreerdp/libfreerdp3.a"
    "${FREERDP_BUILD_DIR}/client/common/libfreerdp-client3.a"
    "${FREERDP_BUILD_DIR}/winpr/libwinpr/libwinpr3.a"
    -Wl,--no-whole-archive
    "${OPENSSL_ROOT_DIR}/lib/libssl.a"
    "${OPENSSL_ROOT_DIR}/lib/libcrypto.a"
    -lz -lpthread -ldl -lm)
elseif(RDP_VARIANT STREQUAL "freerdpwhole")
  require_dir(FREERDP_SOURCE_DIR)
  require_dir(FREERDP_BUILD_DIR)
  require_dir(OPENSSL_ROOT_DIR)
  target_include_directories(rdp-node PRIVATE
    "${FREERDP_SOURCE_DIR}/include"
    "${FREERDP_SOURCE_DIR}/winpr/include"
    "${FREERDP_HEADER_DIR}/include"
    "${FREERDP_HEADER_DIR}/winpr/include"
  )
  target_link_libraries(rdp-node PRIVATE
    -Wl,--whole-archive
    "${FREERDP_BUILD_DIR}/libfreerdp/libfreerdp3.a"
    "${FREERDP_BUILD_DIR}/client/common/libfreerdp-client3.a"
    "${FREERDP_BUILD_DIR}/winpr/libwinpr/libwinpr3.a"
    -Wl,--no-whole-archive
    "${OPENSSL_ROOT_DIR}/lib/libssl.a"
    "${OPENSSL_ROOT_DIR}/lib/libcrypto.a"
    -lz -lpthread -ldl -lm)
elseif(RDP_VARIANT STREQUAL "winpronly")
  require_dir(FREERDP_SOURCE_DIR)
  require_dir(FREERDP_BUILD_DIR)
  require_dir(OPENSSL_ROOT_DIR)
  target_include_directories(rdp-node PRIVATE
    "${FREERDP_SOURCE_DIR}/winpr/include"
    "${FREERDP_BUILD_DIR}/winpr/include"
  )
  target_link_libraries(rdp-node PRIVATE
    -Wl,--whole-archive "${FREERDP_BUILD_DIR}/winpr/libwinpr/libwinpr3.a" -Wl,--no-whole-archive
    "${OPENSSL_ROOT_DIR}/lib/libssl.a"
    "${OPENSSL_ROOT_DIR}/lib/libcrypto.a"
    -lpthread -ldl -lm)
elseif(RDP_VARIANT STREQUAL "sslinit")
  require_dir(OPENSSL_ROOT_DIR)
  target_compile_definitions(rdp-node PRIVATE RDP_SSLINIT_PROBE=1)
  target_include_directories(rdp-node PRIVATE "${OPENSSL_ROOT_DIR}/include")
  target_link_libraries(rdp-node PRIVATE
    "${OPENSSL_ROOT_DIR}/lib/libssl.a"
    "${OPENSSL_ROOT_DIR}/lib/libcrypto.a"
    -lpthread -ldl -lm)
endif()
