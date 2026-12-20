// ./pty 与 ./devenv 的替身（一起导出，谁导入就用得到的那一个）。
// 调试日志收进数组：测试据此核对宿主没有把票据、令牌、地址里的口令写进日志。
// 开终端的两个函数（createPty、defaultShell）只有远程访问的会话会调用：见文件末尾。
export const debugLines = []

export function ptyDebugLog(tag, detail) {
  debugLines.push(`${tag}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`)
}

/* 退出流程开始之后日志直接写文件：替身里没有缓冲，什么都不用做 */
export function ptyDebugLogWriteDirect() {}

export function dvHome() {
  return { home: '' }
}

/* 远程访问的会话要开一个终端：替身不开，只把开的时候用的列数与行数记在 __ohpcdHostTest.ptys 里
   （测试据此核对这两个数来自客户端的终端） */
export function createPty(opts) {
  const st = globalThis.__ohpcdHostTest
  ;(st.ptys ??= []).push({ cols: opts.cols, rows: opts.rows })
  const pty = { onData() {}, onExit() {}, write() {}, kill() {} }
  return { pty }
}

export function defaultShell() {
  return { file: 'sh', args: [] }
}
