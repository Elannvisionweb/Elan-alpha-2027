import { useRef, type ReactNode } from 'react'
import { useReveals } from './useReveals'

/** Everything below a page's hero. Its data-reveal / data-parallax markers are animated on scroll. */
export default function PageBody({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useReveals(ref)
  return (
    <div ref={ref} className="page__body">
      {children}
    </div>
  )
}
