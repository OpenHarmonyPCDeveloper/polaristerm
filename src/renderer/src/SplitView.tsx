/* 分屏树（33 屏设计）— 一个 Tab 内多终端窗格
   二叉树：leaf = { key, ptyId } / branch = { dir, first, second, ratio }
   v2：全部窗格同屏可见（仅聚焦态区分）；点击窗格任意处聚焦；
   单窗格不渲染窗格条；拆分操作在「视图」菜单 */

import { useCallback } from 'react'
import TermView, { type TermHandle } from './TermView'

export type PaneLeaf = { kind: 'leaf'; key: number; ptyId: number | null }
export type PaneBranch = { kind: 'branch', dir: 'row' | 'col', first: PaneNode, second: PaneNode, ratio: number }
export type PaneNode = PaneLeaf | PaneBranch

export interface SplitPaneInfo {
  key: number
  ptyId: number | null
}

let paneKeySeq = 1
export function nextPaneKey(): number { return ++paneKeySeq }

export function makeLeaf(key: number): PaneLeaf { return { kind: 'leaf', key, ptyId: null } }

export function collectLeaves(node: PaneNode): PaneLeaf[] {
  if (node.kind === 'leaf') return [node]
  return [...collectLeaves(node.first), ...collectLeaves(node.second)]
}

/* 在 target leaf 旁分一个新 pane：返回新树和新 leaf 的 key */
export function splitAt(tree: PaneNode, targetKey: number, dir: 'row' | 'col'): { tree: PaneNode; newKey: number } {
  const newKey = nextPaneKey()
  const walk = (n: PaneNode): PaneNode => {
    if (n.kind === 'leaf') {
      if (n.key === targetKey) {
        return { kind: 'branch', dir, first: n, second: makeLeaf(newKey), ratio: 0.5 }
      }
      return n
    }
    return { ...n, first: walk(n.first), second: walk(n.second) }
  }
  return { tree: walk(tree), newKey }
}

/* 替换子树（关闭 pane 时用兄弟替换父分支） */
export function replaceNode(tree: PaneNode, targetKey: number): { tree: PaneNode; removed: boolean } {
  const walk = (n: PaneNode): { node: PaneNode; removed: boolean } => {
    if (n.kind === 'leaf') return { node: n, removed: false }
    if (n.first.kind === 'leaf' && n.first.key === targetKey) return { node: n.second, removed: true }
    if (n.second.kind === 'leaf' && n.second.key === targetKey) return { node: n.first, removed: true }
    const f = walk(n.first)
    if (f.removed) return { node: { ...n, first: f.node }, removed: true }
    const s = walk(n.second)
    if (s.removed) return { node: { ...n, second: s.node }, removed: true }
    return { node: n, removed: false }
  }
  const r = walk(tree)
  return { tree: r.node, removed: r.removed }
}

/* 分支稳定标识：取其最左叶的 key（结构重排时不变，供 React key 与拖拽定位） */
export function branchKeyOf(n: PaneNode): number {
  return n.kind === 'leaf' ? n.key : branchKeyOf(n.first)
}

interface SplitViewProps {
  tree: PaneNode
  activeKey: number
  onActivate: (key: number) => void
  onClosePane: (key: number) => void
  onSplit: (dir: 'row' | 'col') => void
  /* 分隔条拖拽：按分支稳定 id 更新比例 */
  onRatio: (branchKey: number, ratio: number) => void
  /* TermView 透传 */
  register: (id: number, h: TermHandle, isNew?: boolean) => void
  onPaneAction?: (paneKey: number, what: 'local' | 'remote') => void
  paneTitleOf?: (ptyId: number) => string
  sessions?: Array<{ ptyId: number; title: string }>
  onSwapPane?: (paneKey: number, targetPtyId: number) => void
  onRenameSession?: (ptyId: number) => void
  onWrite?: (ptyId: number, data: string) => void
  fontSize?: number
  lineHeight?: number
  cursorBlink?: boolean
  scrollback?: number
  theme?: 'dark' | 'light'
  termFont?: string
  accent?: string
  searchOpen: boolean
  onSearchClose: () => void
}

export default function SplitView(props: SplitViewProps): JSX.Element {

  const renderNode = useCallback((node: PaneNode): JSX.Element => {
    if (node.kind === 'leaf') {
      const focused = node.key === props.activeKey
      return (
        <div key={node.key}
          className={`split-pane${focused ? ' focused' : ''}`}
          style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 }}
          onMouseDown={() => { if (!focused) props.onActivate(node.key) }}
        >
          {/* 窗格条已废除：多窗格时用边框高亮区分焦点，关闭走视图菜单「关闭当前窗格」 */}
          <div style={{ flex: 1, display: 'flex', minHeight: 0 }} className="split-term-host">
            {node.ptyId !== null && (
              <TermView
                key={node.ptyId}
                ptyId={node.ptyId}
                active={focused}
                searchOpen={props.searchOpen && focused}
                onSearchClose={props.onSearchClose}
                onWrite={props.onWrite}
                fontSize={props.fontSize}
                lineHeight={props.lineHeight}
                cursorBlink={props.cursorBlink}
                scrollback={props.scrollback}
                theme={props.theme}
                termFont={props.termFont}
                accent={props.accent}
                onExit={() => undefined}
                register={props.register}
                paneTitle={node.ptyId != null ? props.paneTitleOf?.(node.ptyId) : '新窗格'}
                sessions={props.sessions}
                onSwitchSession={node.ptyId != null ? (tp) => props.onSwapPane?.(node.key, tp) : undefined}
                onRenameSession={props.onRenameSession}
              />
            )}
            {node.ptyId === null && (
              <div className="empty-state" style={{ height: '100%', gap: 8 }}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>新窗格 · 选择要开启的会话</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="dlg-btn" onClick={() => props.onPaneAction?.(node.key, 'local')}>
                    本地终端
                  </button>
                  <button className="dlg-btn primary" onClick={() => props.onPaneAction?.(node.key, 'remote')}>
                    远程连接
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )
    }
    /* branch：flex row/col + 可拖分隔条（比例驱动 sizer 的 flexGrow） */
    return (
      <div key={`br-${branchKeyOf(node)}`} className={`split-branch ${node.dir}`} style={{
        display: 'flex', flexDirection: node.dir === 'row' ? 'row' : 'column', flex: 1, minWidth: 0, minHeight: 0,
      }}>
        <div className="split-sizer" style={{ display: 'flex', flexGrow: node.ratio, flexBasis: 0, minWidth: 0, minHeight: 0 }}>
          {renderNode(node.first)}
        </div>
        <div
          className={`split-divider ${node.dir}`}
          style={{ flexShrink: 0, background: 'var(--border-default)', cursor: node.dir === 'row' ? 'col-resize' : 'row-resize' }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.preventDefault()
            const host = (e.currentTarget as HTMLElement).parentElement
            if (!host) return
            const rect = host.getBoundingClientRect()
            const key = branchKeyOf(node)
            const horizontal = node.dir === 'row'
            const move = (ev: PointerEvent): void => {
              const r = horizontal
                ? (ev.clientX - rect.left) / Math.max(1, rect.width)
                : (ev.clientY - rect.top) / Math.max(1, rect.height)
              props.onRatio(key, r)
            }
            const up = (): void => {
              document.removeEventListener('pointermove', move)
              document.removeEventListener('pointerup', up)
            }
            document.addEventListener('pointermove', move)
            document.addEventListener('pointerup', up)
          }}
        />
        <div className="split-sizer" style={{ display: 'flex', flexGrow: 1 - node.ratio, flexBasis: 0, minWidth: 0, minHeight: 0 }}>
          {renderNode(node.second)}
        </div>
      </div>
    )
  }, [props.activeKey, props.onActivate, props.onClosePane, props.onRatio, props.register, props.onWrite, props.fontSize, props.lineHeight, props.cursorBlink, props.scrollback, props.theme, props.termFont, props.searchOpen, props.onSearchClose])

  return (
    <div className="split-root" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {renderNode(props.tree)}
    </div>
  )
}
