/**
 * 构建期常量（electron.vite.config.ts 的 define 注入，三个构建目标都有）。
 * 是否开发版由构建时的环境变量 OHPCD_BUILD_FLAVOR 决定：只有等于 dev 才算开发版；
 * 不设置或设成别的值都按非开发版处理（调试通道这类只该进开发包的功能默认不编进去）。
 */
declare const __OHPCD_DEV_BUILD__: boolean
