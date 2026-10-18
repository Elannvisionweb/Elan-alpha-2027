import { useEffect, useRef, type ReactNode } from 'react'
import { getLenis } from '../../lib/motion'

/**
 * The playbill: a modal sheet for an event / competition / workshop's details.
 * Native <dialog> gives focus trapping and Esc; smooth scrolling pauses while it is open.
 */
export default function DetailDialog({ open, onClose, labelledBy, tone = 'velvet', children }: { open: boolean; onClose: () => void; labelledBy: string; tone?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      getLenis()?.stop()
    } else if (!open && d.open) d.close()
  }, [open])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const handle = () => {
      getLenis()?.start()
      onClose()
    }
    d.addEventListener('close', handle)
    return () => d.removeEventListener('close', handle)
  }, [onClose])
  return (
    <dialog ref={ref} className="playbill" aria-labelledby={labelledBy} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      {open && (
        <div className={`playbill__card tone-${tone}`}>
          <button className="playbill__close" onClick={() => ref.current?.close()} aria-label="Close details">
            ×
          </button>
          {children}
        </div>
      )}
    </dialog>
  )
}
