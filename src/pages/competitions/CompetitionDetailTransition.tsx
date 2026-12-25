import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { competitionsPage as P, rupees } from '../../data/pages/competitions'
import { gsap, lockScroll, SplitText } from '../../lib/motion'
import { Arrow } from './CategoryPanel'
import { getCompetition, stageOf, statusLabel } from './model'
import { magnetic, MQ, reducedMotion } from './motion'
import Poster from './Poster'

/**
 * Scene 6: a competition's details. The picture of the card that was clicked
 * flies out of the card and grows into the view's main visual while the page
 * darkens behind; the title rises out of a mask and the sections follow in turn.
 * Closing sends the picture back into its card. A native modal <dialog>: focus
 * stays inside, Esc closes, the page underneath stops scrolling. Linkable as
 * ?competition=<id>; the browser's back button closes it.
 */
export default function CompetitionDetailTransition({
  id,
  source,
  list,
  onClose,
  onGo,
}: {
  id: string | null
  source: RefObject<HTMLElement | null>
  list: string[]
  onClose: () => void
  onGo: (id: string) => void
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const animated = useRef<string | null>(null)
  const undo = useRef<() => void>(() => undefined)

  // keep the last competition on screen while the closing animation runs
  const [shown, setShown] = useState(id)
  const [prev, setPrev] = useState(id)
  if (id !== prev) {
    setPrev(id)
    if (id) setShown(id)
  }

  useLayoutEffect(() => {
    const d = dlg.current
    if (!d) return
    const reduce = reducedMotion()
    const content = () => [...panel.current!.querySelectorAll<HTMLElement>('[data-in]')]

    if (id && shown === id && !d.open) {
      d.showModal()
      lockScroll(true)
      panel.current!.scrollTop = 0
      animated.current = id
      if (window.matchMedia(MQ.fine).matches) undo.current = magnetic(panel.current!)
      if (reduce) return
      const f = frame.current!
      const to = f.getBoundingClientRect()
      const r = source.current?.querySelector('.poster')?.getBoundingClientRect()
      const split = SplitText.create(panel.current!.querySelector('.cdetail__title'), { type: 'lines', mask: 'lines' })
      const tl = gsap.timeline({ onComplete: () => split.revert() })
      tl.fromTo(d.querySelector('.cdetail__backdrop'), { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0)
      if (r && r.width > 0 && r.bottom > 0 && r.top < innerHeight)
        tl.fromTo(f, { top: r.top, left: r.left, width: r.width, height: r.height }, { top: to.top, left: to.left, width: to.width, height: to.height, duration: 0.9, ease: 'expo.inOut', clearProps: 'top,left,width,height' }, 0)
      else tl.fromTo(f, { opacity: 0, scale: 1.05 }, { opacity: 1, scale: 1, duration: 0.8, ease: 'expo.out', clearProps: 'opacity,scale' }, 0)
      tl.fromTo(panel.current, { opacity: 0, xPercent: 6 }, { opacity: 1, xPercent: 0, duration: 0.8, ease: 'expo.out', clearProps: 'opacity,transform' }, 0.35)
        .from(split.lines, { yPercent: 110, duration: 0.9, ease: 'expo.out', stagger: 0.08 }, 0.5)
        .from(content(), { y: 22, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.06, clearProps: 'transform,opacity' }, 0.6)
      return
    }

    if (id && d.open && animated.current !== id) {
      // stepping to the previous / next competition
      animated.current = id
      panel.current!.scrollTop = 0
      undo.current()
      if (window.matchMedia(MQ.fine).matches) undo.current = magnetic(panel.current!)
      if (reduce) return
      gsap.fromTo(frame.current!.querySelector('.poster'), { opacity: 0.2, scale: 1.04 }, { opacity: 1, scale: 1, duration: 0.7, ease: 'power2.out', clearProps: 'opacity,scale' })
      gsap.from(content(), { y: 18, opacity: 0, duration: 0.6, ease: 'expo.out', stagger: 0.04, clearProps: 'transform,opacity' })
      return
    }

    if (!id && d.open) {
      const finish = () => {
        undo.current()
        d.close()
        lockScroll(false)
        animated.current = null
        setShown(null)
        source.current?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true })
      }
      if (reduce) return finish()
      const f = frame.current!
      const r = source.current?.isConnected ? source.current.querySelector('.poster')?.getBoundingClientRect() : undefined
      const from = f.getBoundingClientRect()
      const tl = gsap.timeline({ onComplete: finish })
      tl.to(panel.current, { opacity: 0, xPercent: 4, duration: 0.35, ease: 'power2.in' }, 0)
      if (r && r.width > 0 && r.bottom > 0 && r.top < innerHeight)
        tl.fromTo(f, { top: from.top, left: from.left, width: from.width, height: from.height }, { top: r.top, left: r.left, width: r.width, height: r.height, duration: 0.75, ease: 'expo.inOut' }, 0.1)
      else tl.to(f, { opacity: 0, duration: 0.4 }, 0.1)
      tl.to(d.querySelector('.cdetail__backdrop'), { opacity: 0, duration: 0.45, ease: 'power2.inOut' }, 0.4)
      tl.set([f, panel.current], { clearProps: 'all' })
    }
  }, [id, shown, source])

  const c = getCompetition(shown)
  const s = c ? stageOf(c) : undefined
  const at = c ? list.indexOf(c.id) : -1
  const prevC = at > 0 ? getCompetition(list[at - 1]) : undefined
  const nextC = at >= 0 && at < list.length - 1 ? getCompetition(list[at + 1]) : undefined
  // details the team hasn't written yet are left to the official listing
  const missing = c ? [!c.rules?.length && 'rules', !c.eligibility && 'eligibility', !c.teamSize && 'team size', !c.deadline && 'deadlines'].filter((x): x is string => !!x) : []

  return (
    <dialog
      ref={dlg}
      className="cdetail"
      aria-labelledby="cdetail-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      {c && s && (
        <div className="cdetail__wrap" style={{ '--a': s.accent } as CSSProperties}>
          <div className="cdetail__backdrop" onClick={onClose} aria-hidden />
          <div className="cdetail__frame" ref={frame}>
            <Poster c={c} stage={s} eager sizes="(min-width: 900px) 46vw, 100vw" />
          </div>
          <div className="cdetail__panel" ref={panel} data-lenis-prevent>
            <button type="button" className="cdetail__close" onClick={onClose}>
              Close <span aria-hidden>×</span>
            </button>
            <p className="cdetail__crumbs" data-in>
              {s.arena.label} · {s.short}
              {c.status && <span className={`ccard__status is-${c.status}`}>{statusLabel[c.status]}</span>}
            </p>
            <h2 id="cdetail-title" className="cdetail__title">
              {c.title}
            </h2>
            <p className="cdetail__type" data-in>
              {c.type}
            </p>

            <div className="cdetail__cta" data-in>
              {c.registerUrl ? (
                <span className="cmag" data-magnetic>
                  <a className="btn" href={c.registerUrl} target="_blank" rel="noopener noreferrer">
                    Register on Unstop<span className="sr-only"> (opens in a new tab)</span>
                    <svg viewBox="0 0 24 24" aria-hidden width="16" height="16">
                      <path d="M7 17L17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </a>
                </span>
              ) : (
                <p className="cdetail__soon">Registration opens soon</p>
              )}
              {c.prize ? (
                <p className="cdetail__prize">
                  <small>Prize pool</small>₹{rupees(c.prize)}
                </p>
              ) : null}
            </div>

            <section className="cdetail__sec" data-in>
              <h3>About</h3>
              <p>{c.description}</p>
            </section>

            <dl className="cdetail__facts" data-in>
              <div>
                <dt>Category</dt>
                <dd>
                  {s.arena.label} · {s.title}
                </dd>
              </div>
              <div>
                <dt>Format</dt>
                <dd>{c.type}</dd>
              </div>
              {c.teamSize && (
                <div>
                  <dt>Team size</dt>
                  <dd>{c.teamSize}</dd>
                </div>
              )}
              <div>
                <dt>{c.schedule ? 'When' : 'Festival dates'}</dt>
                <dd>{c.schedule ?? P.dates}</dd>
              </div>
              <div>
                <dt>{c.venue && /^(Online|Hybrid)/.test(c.venue) ? 'Mode' : 'Venue'}</dt>
                <dd>{c.venue ?? P.venue}</dd>
              </div>
              {c.deadline && (
                <div>
                  <dt>Registration deadline</dt>
                  <dd>{c.deadline}</dd>
                </div>
              )}
              {c.contacts?.length ? (
                <div>
                  <dt>Contact</dt>
                  <dd className="cdetail__contacts">
                    {c.contacts.map((p) => (
                      <a key={p.phone} href={`tel:${p.phone.replace(/[^+\d]/g, '')}`}>
                        {p.name} <span>{p.phone}</span>
                      </a>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>

            {c.eligibility && (
              <section className="cdetail__sec" data-in>
                <h3>Eligibility</h3>
                <p>{c.eligibility}</p>
              </section>
            )}
            {c.rules?.length ? (
              <section className="cdetail__sec" data-in>
                <h3>Rules</h3>
                <ol>
                  {c.rules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ol>
              </section>
            ) : null}
            {missing.length > 0 && (
              <section className="cdetail__sec cdetail__more" data-in>
                <h3>Rules and eligibility</h3>
                {c.registerUrl ? (
                  <>
                    <p>The full {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} for {c.title} are on its official listing.</p>
                    <a className="clink" href={c.registerUrl} target="_blank" rel="noopener noreferrer">
                      Read them on Unstop<span className="sr-only"> (opens in a new tab)</span> <Arrow />
                    </a>
                  </>
                ) : (
                  <p>The full {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} for {c.title} will be shared when registration opens.</p>
                )}
              </section>
            )}

            {(prevC || nextC) && (
              <nav className="cdetail__nav" aria-label="More competitions" data-in>
                {prevC ? (
                  <button type="button" onClick={() => onGo(prevC.id)}>
                    <small>Previous</small>
                    {prevC.title}
                  </button>
                ) : (
                  <span />
                )}
                {nextC && (
                  <button type="button" className="is-next" onClick={() => onGo(nextC.id)}>
                    <small>Next</small>
                    {nextC.title}
                  </button>
                )}
              </nav>
            )}
          </div>
        </div>
      )}
    </dialog>
  )
}
