/**
 * 构建期常量（electron.vite.config.ts 的 define 注入，三个构建目标都有）。
 * 是否开发版由构建时的环境变量 OHPCD_BUILD_FLAVOR 决定：只有等于 dev 才算开发版。
 */
declare const __OHPCD_DEV_BUILD__: boolean
