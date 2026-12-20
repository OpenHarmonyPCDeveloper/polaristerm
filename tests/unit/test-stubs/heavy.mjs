// ./pty 与 ./devenv 的替身（一起导出，谁导入就用得到的那一个）。
// 调试日志收进数组：测试据此核对宿主没有把票据、令牌、地址里的口令写进日志。
export const debugLines = []

export function ptyDebugLog(tag, detail) {
  debugLines.push(`${tag}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`)
}

export function dvHome() {
  return { home: '' }
}
