import * as fs from 'fs'
import * as path from 'node:path'
import { RUNNER_DIR_NAME, jobWorkDir } from './runner-policy'

/** 作业工作目录定下来之后的结果。inHome = 在用户主目录下；fallback = 本想放到主目录下，但那里建不出目录或写不进去，沿用了应用数据目录 */
export interface WorkRoot { dir: string; inHome: boolean; fallback: boolean }

/** 这里能不能放作业的文件：建得出目录，并且真的写得出一个文件再删得掉。
 *  只看权限位不够——系统按访问控制规则拒绝写入时，权限位上可能看不出来 */
function usable(dir: string): boolean {
  const probe = path.join(dir, `.write-probe-${process.pid}`)
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    fs.writeFileSync(probe, '')
    fs.rmSync(probe, { force: true })
    return true
  } catch {
    try { fs.rmSync(probe, { force: true }) } catch { /* 探针文件没有写出来 */ }
    return false
  }
}

/** 定下作业工作目录并把它建出来（启动 Runner 时的工作根目录参数）。
 *  想放的位置是用户主目录下的 ohpcd-jobs（见 jobWorkDir）；那里建不出目录、或者写不进去时，沿用应用数据目录里原来的位置。
 *  调用方把结果记下来：诊断信息与设置视图里要写明用的是哪一个、为什么 */
export function settleWorkRoot(platform: string, home: string | undefined, userData: string): WorkRoot {
  const want = jobWorkDir(platform, home, userData)
  if (usable(want.dir)) return { dir: want.dir, inHome: want.inHome, fallback: false }
  const old = path.join(userData, RUNNER_DIR_NAME, 'work')
  try { fs.mkdirSync(old, { recursive: true }) } catch { /* 原来的位置也建不出来：Runner 启动时会把它报出来 */ }
  return { dir: old, inHome: false, fallback: want.inHome }
}
