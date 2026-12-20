/* 「复制」按钮（工作台右栏与设置视图里的路径用它）。按钮自己声明要复制哪个元素：command="--copy" commandfor="元素的 id"。
   支持 Invoker Commands 的内核自己派发 command 事件（这个事件不冒泡，所以在 document 上用捕获阶段听）；
   不支持的内核退回到点击监听。两条路只接其中一条：一次点击不会复制两遍。
   写法按 modern-web-guidance 的 copy-button 一篇核对过：按钮不因为显示反馈而变成不可按；
   复制的结果写在按钮旁边的提示里（role="status"），读屏软件会读到同一句；剪贴板用不了时把失败也显示出来。 */
import { useEffect } from 'react'

const CMD = '--copy'
const SHOW_MS = 2000

/* 每个按钮上「多久以后收起提示」的计时器 */
const timers = new WeakMap<HTMLButtonElement, ReturnType<typeof setTimeout>>()
/* 上一次读出来的结果：连着两次是同一句时，在句尾加一个不占显示宽度的空格，读屏软件才会把它当成新的一句话再读一遍 */
let lastMessage = ''

function report(button: HTMLButtonElement, ok: boolean): void {
  const tip = button.nextElementSibling
  const timer = timers.get(button)
  if (timer) clearTimeout(timer)
  button.removeAttribute('data-copied')
  button.removeAttribute('data-failed')
  let message = ok ? '已复制' : '复制失败'
  if (message === lastMessage) message += '\u00A0'
  lastMessage = message
  if (tip) tip.textContent = ''
  /* 先把提示清空、让这一帧过去，再写新的一句：同一个实时区域里的内容确实换过 */
  void button.offsetWidth
  button.setAttribute(ok ? 'data-copied' : 'data-failed', '')
  requestAnimationFrame(() => { if (tip) tip.textContent = message })
  timers.set(button, setTimeout(() => {
    button.removeAttribute('data-copied')
    button.removeAttribute('data-failed')
    if (tip) tip.textContent = ''
  }, SHOW_MS))
}

async function copy(button: HTMLButtonElement, target: HTMLElement): Promise<void> {
  const text = target.matches('input, textarea')
    ? (target as HTMLInputElement | HTMLTextAreaElement).value
    : (target as HTMLElement).innerText.trim()
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    report(button, true)
  } catch {
    /* 剪贴板不可用（不是安全上下文，或者被拒绝）：把失败显示出来 */
    report(button, false)
  }
}

/** 在 document 上接一条监听（工作台的右栏与设置视图共用的那一条），返回拆掉它的函数。页面上的组件经 useCopyButtons 调用；dev/runner-copybutton.test.mjs 直接调用它核对两条路 */
export function attachCopyListeners(): () => void {
  if ('CommandEvent' in window) {
    const onCommand = (e: Event): void => {
      const ce = e as Event & { command?: string; source?: EventTarget | null; target?: EventTarget | null }
      if (ce.command?.startsWith(CMD) && ce.source instanceof HTMLButtonElement && ce.target instanceof HTMLElement) void copy(ce.source, ce.target)
    }
    document.addEventListener('command', onCommand, true)
    return () => document.removeEventListener('command', onCommand, true)
  }
  const onClick = (e: MouseEvent): void => {
    if (e.defaultPrevented) return
    const el = e.target instanceof Element ? e.target : null
    const button = el?.closest(`button[command^="${CMD}"]`)
    if (!(button instanceof HTMLButtonElement)) return
    const target = document.getElementById(button.getAttribute('commandfor') || '')
    if (target) void copy(button, target)
  }
  document.addEventListener('click', onClick)
  return () => document.removeEventListener('click', onClick)
}

let users = 0
let detach: (() => void) | null = null

/** 页面上有复制按钮的组件挂载时调用；最后一个卸载时才拆掉监听（工作台的右栏与设置视图各有一处，监听只有一份） */
export function useCopyButtons(): void {
  useEffect(() => {
    users += 1
    if (!detach) detach = attachCopyListeners()
    return () => {
      users -= 1
      if (users === 0 && detach) {
        detach()
        detach = null
      }
    }
  }, [])
}
