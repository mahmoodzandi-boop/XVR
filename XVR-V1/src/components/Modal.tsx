import type { ReactNode } from 'react'
import Icon from './Icons'
export default function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal"><header className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="بستن"><Icon name="close"/></button></header>{children}</section></div>
}
