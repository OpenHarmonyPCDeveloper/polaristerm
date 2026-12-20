import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './app.css'
import './runner.css'

// StrictMode 双挂载会与 xterm 的 dispose 竞态 (dimensions undefined), 开发期关闭
const __boot = document.getElementById('boot-splash')
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(<App />)
/* 启动 splash 淡出（React 首帧渲染完成后） */
requestAnimationFrame(() => requestAnimationFrame(() => {
  if (!__boot) return
  __boot.style.opacity = '0'
  window.setTimeout(() => __boot.remove(), 300)
}))

declare global {
  interface Window { __aitermVersion?: string }
}
void window.terminal.appVersion().then((v) => {
  window.__aitermVersion = v.version
}).catch(() => { /* appVersion 不可用时静默 */ })

/* 调试通道（18222 端口）只在开发版构建里编进了主进程；是否开发版由构建期常量决定
 * （见 electron.vite.config.ts）。这里不再看版本号字符串，也不看 localStorage 里的标记：
 * 运行时改得了的东西，不该决定一条没有身份校验的通道开不开 */
if (__OHPCD_DEV_BUILD__ && window.terminal.e2eDirectEnable) {
  try { window.terminal.e2eDirectEnable() } catch { /* preload older */ }
}
