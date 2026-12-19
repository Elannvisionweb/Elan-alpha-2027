import { Ornament } from '../components/page/Ornament'
import { NAV_LINKS } from '../data/nav'
import { Link } from '../lib/router'
import { themed } from '../data/fest'

/** Any path that is not a page. */
export default function NotFound() {
  return (
    <div className="page page--404">
      <section className="lost" aria-labelledby="page-title">
        <div className="wrap lost__inner">
          <p className="eyebrow">Error 404</p>
          <h1 id="page-title" className="lost__title display">
            This Hall Is Empty
          </h1>
          <p className="lost__script script">the guest you came for has left the ball</p>
          <Ornament className="phero__orn" />
          <Link className="btn" to="/">
            {themed('Back to the gala', 'Back to the show')}
          </Link>
          <ul className="lost__links">
            {NAV_LINKS.map((l) => (
              <li key={l.path}>
                <Link to={l.path}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
