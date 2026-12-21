/* 软件中心（统一包浏览弹窗）：四生态一窗——Python / Node.js / Conan / Harmonybrew
   复用 DevEnvEco 的各生态组件（列表/筛选/翻页/已装徽章/安装卸载/auto 反馈），
   开发环境面板各页只留入口按钮。宽版面承载多列信息（名称/描述/版本/徽章/操作）。 */

import { useEffect, useState } from 'react'
import { X, Code2, Server, Boxes, Package } from 'lucide-react'
import { PipEco, NpmEco, ConanRepo, BrewRepo, type EcoShared } from './DevEnvEco'

export type CenterEco = 'python' | 'node' | 'conan' | 'brew'

const ECOS: Array<{ id: CenterEco; label: string; Icon: typeof Code2 }> = [
  { id: 'python', label: 'Python', Icon: Code2 },
  { id: 'node', label: 'Node.js', Icon: Server },
  { id: 'conan', label: 'Conan', Icon: Boxes },
  { id: 'brew', label: 'Harmonybrew', Icon: Package },
]

export default function SoftwareCenter({ eco, shared, onClose, conanSearchApi }: {
  eco: CenterEco
  shared: EcoShared
  onClose: () => void
  conanSearchApi?: string
}): JSX.Element {
  const [cur, setCur] = useState<CenterEco>(eco)
  const [win, setWin] = useState<{ w: number; h: number }>(() => {
    const w = Number(localStorage.getItem('pt.swcenter.w'))
    const h = Number(localStorage.getItem('pt.swcenter.h'))
    return { w: w >= 640 && w <= innerWidth * 0.96 ? w : 1040, h: h >= 440 && h <= innerHeight * 0.92 ? h : 700 }
  })
  useEffect(() => {
    const h = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => { window.removeEventListener('keydown', h) }
  }, [onClose])
  return (
    <div className="overlay" style={{ zIndex: 860 }} onClick={onClose}>
      <div className="dialog sw-center" style={{ width: win.w, height: win.h }} onClick={(e) => e.stopPropagation()}>
        
        <div className="sw-rs" onMouseDown={(e) => {
          e.preventDefault(); e.stopPropagation()
          const st = { x: e.clientX, y: e.clientY, w: win.w, h: win.h }
          const mv = (ev: MouseEvent): void => setWin({ w: Math.min(innerWidth * 0.96, Math.max(640, st.w - (st.x - ev.clientX))), h: Math.min(innerHeight * 0.92, Math.max(440, st.h - (st.y - ev.clientY))) })
          const up = (): void => {
            window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up)
            setWin((cw) => { try { localStorage.setItem('pt.swcenter.w', String(cw.w)); localStorage.setItem('pt.swcenter.h', String(cw.h)) } catch { /* ignore */ } return cw })
          }
          window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
        }} />
        <div className="sw-head">
          <Package size={14} strokeWidth={1.5} color="var(--status-info)" />
          <span className="sw-title">软件中心</span>
          <span className="sw-sub">安装 · 卸载 · 适配查询</span>
          <span className="split-grow" />
          <button className="dlg-x" title="关闭 (Esc)" onClick={onClose}><X size={13} strokeWidth={1.5} /></button>
        </div>
        <div className="sw-body">
          <div className="sw-rail">
            {ECOS.map(({ id, label, Icon }) => (
              <div key={id} className={`sw-rail-item${cur === id ? ' on' : ''}`} onClick={() => setCur(id)}>
                <Icon size={13} strokeWidth={1.5} className="sw-rail-ic" />
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="sw-content">
            {cur === 'python' && <PipEco shared={shared} currentVer={undefined} />}
            {cur === 'node' && <NpmEco shared={shared} currentVer={undefined} />}
            {cur === 'conan' && <ConanRepo shared={shared} conanSearchApi={conanSearchApi} gotoPython={() => setCur('python')} />}
            {cur === 'brew' && <BrewRepo shared={shared} ecoRev={shared.ecoRev} />}
          </div>
        </div>
      </div>
    </div>
  )
}
