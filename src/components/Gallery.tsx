import { useCallback, useEffect, useRef, useState } from 'react'
import { gallery } from '../data/fest'
import { gsap, getLenis, revealChars, useGSAP } from '../lib/motion'
import './gallery.css'

const LAYOUT = ['g-a', 'g-b', 'g-c', 'g-d', 'g-e', 'g-f', 'g-g']

export default function Gallery() {
  const root = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState<number | null>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.gallery__title')[0])
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        q('.gallery__item').forEach((item, i) => {
          const img = item.querySelector('img')
          gsap.fromTo(
            item,
            { clipPath: 'inset(100% 0% 0% 0%)' },
            { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.3, ease: 'power3.inOut', delay: (i % 3) * 0.08, scrollTrigger: { trigger: item, start: 'top 88%', once: true } },
          )
          if (img) {
            gsap.fromTo(img, { yPercent: -8 }, { yPercent: 8, ease: 'none', scrollTrigger: { trigger: item, start: 'top bottom', end: 'bottom top', scrub: true } })
          }
        })
      })
    },
    { scope: root },
  )

  const show = useCallback((i: number) => setIndex((i + gallery.length) % gallery.length), [])

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (index !== null && !d.open) {
      d.showModal()
      getLenis()?.stop()
    }
  }, [index])

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    const onClose = () => {
      setIndex(null)
      getLenis()?.start()
    }
    const onKey = (e: KeyboardEvent) => {
      if (!d.open) return
      if (e.key === 'ArrowRight') setIndex((i) => (i === null ? i : (i + 1) % gallery.length))
      if (e.key === 'ArrowLeft') setIndex((i) => (i === null ? i : (i - 1 + gallery.length) % gallery.length))
    }
    d.addEventListener('close', onClose)
    window.addEventListener('keydown', onKey)
    return () => {
      d.removeEventListener('close', onClose)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const cur = index !== null ? gallery[index] : null
  return (
    <section id="gallery" ref={root} className="gallery section" aria-labelledby="gallery-title">
      <div className="wrap">
        <div className="gallery__head">
          <div>
            <p className="eyebrow">The Gallery</p>
            <h2 id="gallery-title" className="gallery__title display">
              Postcards from the Big Top
            </h2>
          </div>
          <p className="gallery__note">
            Theme artwork for this edition. Photographs from past and present editions will be added here.
          </p>
        </div>
        <ul className="gallery__grid">
          {gallery.map((g, i) => (
            <li key={g.src} className={`gallery__item ${LAYOUT[i % LAYOUT.length]}`}>
              <button onClick={() => show(i)} aria-label={`Open image: ${g.alt}`}>
                <img src={g.src} alt="" loading="lazy" width={g.w} height={g.h} />
                <span className="gallery__cap">
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  {g.alt}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <dialog ref={dialog} className="lightbox" aria-label="Image viewer" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        {cur && index !== null && (
          <figure className="lightbox__figure">
            <img key={cur.src} src={cur.src} alt={cur.alt} />
            <figcaption>
              <span>
                {index + 1} / {gallery.length}
              </span>
              {cur.alt}
            </figcaption>
            <button className="lightbox__btn lightbox__prev" onClick={() => show(index - 1)} aria-label="Previous image">
              ‹
            </button>
            <button className="lightbox__btn lightbox__next" onClick={() => show(index + 1)} aria-label="Next image">
              ›
            </button>
            <button className="lightbox__close" onClick={() => dialog.current?.close()} aria-label="Close image viewer">
              ×
            </button>
          </figure>
        )}
      </dialog>
    </section>
  )
}
