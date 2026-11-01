import { useEffect, useRef, useState } from 'react'
import { fest } from '../data/fest'
import { tickets, type TicketId } from '../data/pages/home'
import { prefersReducedMotion } from '../lib/device'
import { getLenis, gsap } from '../lib/motion'
import { Link } from '../lib/router'
import { emit, stage, useApp } from '../lib/store'
import './ticket.css'

/**
 * The overlay a sign on the stage opens: an admission ticket with real text.
 * The seat leans in towards the signpost, the ticket is dealt onto the screen and
 * stamped; Back tears off the ringmaster's stub and drops the ticket away.
 * Native <dialog>: focus stays inside, Esc works the same as Back.
 */
export default function TicketDialog() {
  const id = useApp((s) => s.ticket)
  const ref = useRef<HTMLDialogElement>(null)
  const [shown, setShown] = useState<TicketId | null>(null)
  const closing = useRef(false)

  // the seat leans in first; the ticket follows as it arrives
  useEffect(() => {
    if (!id) return
    closing.current = false
    getLenis()?.stop()
    emit('bulb')
    const still = prefersReducedMotion()
    if (!still) gsap.to(stage, { focus: 1, duration: 0.8, ease: 'power3.inOut', overwrite: 'auto' })
    const call = gsap.delayedCall(still ? 0 : 0.34, () => setShown(id))
    return () => void call.kill()
  }, [id])

  useEffect(() => {
    const d = ref.current
    if (!d || !shown) return
    if (!d.open) d.showModal()
    if (prefersReducedMotion()) return
    const q = gsap.utils.selector(d)
    const tl = gsap.timeline()
    tl.fromTo(q('.tkt__ticket'), { y: '60vh', rotate: -7, scale: 0.82, autoAlpha: 0 }, { y: 0, rotate: 0, scale: 1, autoAlpha: 1, duration: 0.85, ease: 'expo.out' }, 0)
      .fromTo(q('.tkt__stub'), { xPercent: -18, rotate: -3 }, { xPercent: 0, rotate: 0, duration: 0.9, ease: 'expo.out' }, 0.1)
      .fromTo(q('.tkt__rise'), { y: 22, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: 'expo.out', stagger: 0.08 }, 0.32)
      .fromTo(q('.tkt__stamp'), { scale: 2.2, autoAlpha: 0, rotate: 8 }, { scale: 1, autoAlpha: 0.8, rotate: -11, duration: 0.3, ease: 'power4.in' }, 0.72)
      .to(q('.tkt__ticket'), { y: 3, duration: 0.05, yoyo: true, repeat: 1 }, 1.02)
    return () => void tl.kill()
  }, [shown])

  const finish = () => {
    ref.current?.close()
    setShown(null)
    useApp.getState().closeTicket()
    getLenis()?.start()
    if (prefersReducedMotion()) stage.focus = 0
    else gsap.to(stage, { focus: 0, duration: 0.9, ease: 'power3.inOut', overwrite: 'auto' })
  }

  const back = () => {
    const d = ref.current
    if (!d || closing.current) return
    closing.current = true
    if (prefersReducedMotion()) return finish()
    const q = gsap.utils.selector(d)
    gsap
      .timeline({ onComplete: finish })
      .to(q('.tkt__stub'), { x: 46, y: 80, rotate: 11, autoAlpha: 0, duration: 0.5, ease: 'power2.in' }, 0)
      .to(q('.tkt__main'), { y: 90, rotate: 2, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, 0.1)
  }

  const t = shown ? tickets[shown] : null
  return (
    <dialog
      ref={ref}
      className="tkt"
      aria-labelledby="ticket-title"
      onCancel={(e) => {
        e.preventDefault()
        back()
      }}
      onClick={(e) => e.target === ref.current && back()}
    >
      {t && (
        <div className="tkt__ticket">
          <article className="tkt__main">
            <div className="tkt__rim" aria-hidden />
            <div className="tkt__paper" aria-hidden />
            <div className="tkt__copy">
              <h2 id="ticket-title" className="tkt__title tkt__rise">
                {t.lettering ? (
                  <>
                    <span className="sr-only">{t.title}</span>
                    <span className="tkt__lettering" aria-hidden style={{ WebkitMaskImage: `url(${t.lettering.src})`, maskImage: `url(${t.lettering.src})`, aspectRatio: t.lettering.aspect }} />
                  </>
                ) : (
                  t.title
                )}
              </h2>
              {t.body.map((p) => (
                <p key={p} className="tkt__body tkt__rise">
                  {p}
                </p>
              ))}
              <div className="tkt__actions tkt__rise">
                <button className="tkt__back" onClick={back} autoFocus>
                  Back
                </button>
                <Link className="tkt__more" to={t.link.to} onClick={finish}>
                  {t.link.label} <span aria-hidden>→</span>
                </Link>
              </div>
            </div>
            <div className="tkt__stamp" aria-hidden>
              <span>Admit One</span>
              <small>{fest.datesLabel}</small>
            </div>
            <i className="tkt__holes" aria-hidden />
          </article>
          <div className="tkt__stub" aria-hidden>
            <img src="/assets/design/ringmaster.webp" alt="" width={533} height={719} />
          </div>
        </div>
      )}
    </dialog>
  )
}
