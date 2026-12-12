import { createPortal } from 'react-dom'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { useUI } from '../store/ui'
import type { Subject } from '../db/types'
import { SubjectGlyph } from './Art'

export function Progress({ value, label = 'Progress', color }: { value: number; label?: string; color?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${v}%`, background: color }} />
    </div>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const first = ref.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-close])')
    first?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [onClose])
  // Rendered at the end of <body> (a portal), so a dialog opened inside a form is never a form inside a form.
  // React still bubbles events through portals, so keys and submits are stopped from reaching the page behind.
  return createPortal(
    <div
      className="overlay"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose() }}
      onSubmit={(e) => e.stopPropagation()}
    >
      <div ref={ref} className="modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { width: 'min(760px, 100%)' } : undefined}>
        <div className="row between" style={{ marginBottom: 6 }}>
          <h2>{title}</h2>
          <button className="iconbtn" data-close aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Toast() {
  const toast = useUI((s) => s.toast)
  if (!toast) return null
  return <div className="toast" role="status">{toast}</div>
}

export function SubjectTile({ subject, due, fresh = 0, progress, to }: { subject: Subject; due: number; fresh?: number; progress: number; to?: string }) {
  return (
    <Link to={to ?? `/deck/${subject.id}`} className={`subject ${subject.color}`}>
      <span className="sub-icon"><SubjectGlyph icon={subject.icon} size={23} /></span>
      <span className="due">{due ? `${due} due` : fresh ? `${fresh} new` : 'Up to date'}</span>
      <span className="name">{subject.name}</span>
      <small>{subject.description}</small>
      <Progress value={progress} label={`${subject.name} long-term progress`} />
    </Link>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

/** A labelled on/off switch with a line of help text. */
export function Toggle({ label, help, value, onChange }: { label: string; help: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="settings-item">
      <div><strong>{label}</strong><p className="small muted">{help}</p></div>
      <button className="switch" role="switch" aria-checked={value} aria-label={label} onClick={() => onChange(!value)} />
    </div>
  )
}
