/* 对话框是在回车（或空格）还按着的时候打开的——例如在快速连接框里按回车打开了一个纯提示：
   这一次按键余下的事件落在对话框里获得焦点的按钮上，会把它当场按掉，看上去就像没有出现过。
   浏览器里按钮是由字符事件（keypress）触发的；按住不放时，每一次重复都带一个字符事件。
   所以：打开之后、按键松开之前，键盘触发的点击和提交一律不算；松开之后等那一下按键处理完再恢复
   （空格是在松开的那一下触发点击的）。松开之后再按，照常生效。鼠标点击不受影响。
   键盘触发的点击，click 事件的 detail 是 0；鼠标点击从 1 起。 */

const ACTIVATION_KEYS = new Set(['Enter', ' '])

export interface OpeningKeyGuard {
  /** 一次按键按下 */
  keyDown(key: string): void
  /** 一次按键松开 */
  keyUp(key: string): void
  /** 窗口失去焦点：按着的键可能已经松开而这里没有收到 */
  release(): void
  /** 对话框打开之后调用一次 */
  opened(): void
  /** 现在要不要忽略键盘触发的点击与提交 */
  blocks(): boolean
}

export function createOpeningKeyGuard(): OpeningKeyGuard {
  const held = new Set<string>()
  let ignoring = false
  return {
    keyDown(key) { if (ACTIVATION_KEYS.has(key)) held.add(key) },
    keyUp(key) {
      held.delete(key)
      if (ignoring && held.size === 0) setTimeout(() => { ignoring = false }, 0)
    },
    release() { held.clear(); ignoring = false },
    opened() { if (held.size > 0) ignoring = true },
    blocks() { return ignoring },
  }
}
