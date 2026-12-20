// Electron 的替身：只有 runner-host.ts 用到的 app、ipcMain 与 shell。
// 测试在导入宿主之前把 globalThis.__ohpcdHostTest 准备好（数据目录、登记下来的通道处理函数）。
// shell.openPath 只记下被要求打开的目录（记在 openPathCalls 里），返回 '' 表示系统已经打开。
const state = () => globalThis.__ohpcdHostTest

export const app = {
  getPath: () => state().userData,
  getVersion: () => '0.0.0',
  on: (event, handler) => { state().appOn.push([event, handler]) },
  quit: () => { state().quitCalls++ },
}

export const ipcMain = {
  handle: (channel, handler) => { state().handlers.set(channel, handler) },
  on: (channel, handler) => { state().handlers.set(`on:${channel}`, handler) },
}

export const shell = {
  openPath: async (p) => {
    const st = state()
    ;(st.openPathCalls ??= []).push(p)
    return st.openPathError || ''
  },
}
