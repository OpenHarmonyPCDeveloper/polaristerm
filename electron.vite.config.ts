import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

/* 构建类型：只有构建时显式设置 OHPCD_BUILD_FLAVOR=dev（build-m4.ps1 会设）才是开发版。
   页面与主进程里的 __OHPCD_DEV_BUILD__ 据此决定哪些开发期功能编进包里（调试通道 18222、
   指定 Runner 二进制的覆盖项等）；不设置或设成别的值一律按非开发版处理，这些功能不编进去。 */
const devBuild = process.env.OHPCD_BUILD_FLAVOR === 'dev'
const buildFlags = { __OHPCD_DEV_BUILD__: JSON.stringify(devBuild) }

export default defineConfig({
  main: {
    define: buildFlags,
    // isomorphic-git must be BUNDLED, not externalized: the HAP's app dir
    // carries no node_modules, so a runtime require() crashes main at boot
    plugins: [externalizeDepsPlugin({ exclude: ['isomorphic-git', 'iconv-lite', 'zmodem.js', 'mqtt', 'basic-ftp', 'ssh2'] })]
  },
  preload: {
    define: buildFlags,
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    define: buildFlags,
    plugins: [react()],
    resolve: {
      alias: {
        '@': resolve('src/renderer/src'),
        /* @novnc 包用字符串 exports（非对象），vite 5 解析为 subpath undefined——直接指文件 */
        '@novnc/novnc/core/rfb.js': resolve('node_modules/@novnc/novnc/core/rfb.js')
      }
    },
    // xterm 内部 service 初始化对预构建敏感, 暂时排除 (后续验证)
    optimizeDeps: {
      exclude: []
    }
  }
})
