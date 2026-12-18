import { useRef, type MouseEvent } from "react";
import {
  workshops,
  workshopsAbout,
  workshopsBadge,
  workshopsIntro,
  workshopsStay,
  type Workshop,
} from "../data/pages/workshops";
import { scrollToTarget, useGSAP } from "../lib/motion";
import { Link } from "../lib/router";
import { setupWorkshopsMotion } from "./workshopsMotion";
import "./workshops.css";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault();
  scrollToTarget(`#${id}`, -40);
  history.replaceState(null, "", `#${id}`);
}

/**
 * Workshops: the Apprentice Hall, a gala salon hung in teal damask.
 *
 * The damask hangs still behind the page. Down the page: a gilt-framed title with
 * the Mask Maker's portrait, a notice to apprentices beside a sealed invitation to
 * stay, and each workshop hung as an exhibit (its poster in a gilt frame on cords,
 * its particulars on a card beside it). Motion lives in workshopsMotion.ts.
 */
export default function Workshops() {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => setupWorkshopsMotion(root.current!), { scope: root });

  return (
    <div className="page page--workshops" ref={root}>
      <div className="wveil" aria-hidden>
        <div className="wveil__damask" />
        <div className="wveil__shade" />
      </div>
      <Hero />
      <Notice />
      <Tracks />
    </div>
  );
}

/** four gilt corner flourishes; the frame's rules are drawn in CSS */
function Corners() {
  return (
    <>
      {["tl", "tr", "bl", "br"].map((k) => (
        <svg
          key={k}
          className={`gilt__corner gilt__corner--${k}`}
          viewBox="0 0 64 64"
          aria-hidden
        >
          <path d="M4 60V20C4 10 10 4 20 4h40" />
          <path d="M12 60V26c0-8 6-14 14-14h34" />
          <path d="M20 30c0-6 4-10 10-10M4 4l9 9" />
          <circle cx="20" cy="20" r="3.2" />
        </svg>
      ))}
    </>
  );
}

/* ───────────── the gilt-framed title ───────────── */

function Hero() {
  return (
    <section className="whero" aria-labelledby="page-title">
      <div className="whero__glow" aria-hidden />
      <div className="wrap whero__grid">
        <div className="whero__panel gilt">
          <Corners />
          <span className="gilt__rule gilt__rule--t" aria-hidden />
          <span className="gilt__rule gilt__rule--b" aria-hidden />
          <span className="gilt__rule gilt__rule--l" aria-hidden />
          <span className="gilt__rule gilt__rule--r" aria-hidden />
          <div className="whero__inner">
            <p className="whero__eyebrow">
              <span>{workshopsIntro.act}</span>
              {workshopsIntro.eyebrow}
            </p>
            <h1 id="page-title" className="whero__title display">
              {workshopsIntro.title}
            </h1>
            <p className="whero__script">{workshopsIntro.script}</p>
            <p className="whero__lede">{workshopsIntro.intro}</p>
            <p className="whero__plate">
              <span className="whero__live" aria-hidden />
              {workshopsBadge}
            </p>
            <div className="whero__cta">
              <a
                className="btn btn--gold"
                href="#tracks"
                onClick={(e) => jump(e, "tracks")}
              >
                See the workshops <span aria-hidden>↓</span>
              </a>
              <Link className="whero__alt" to="/accommodation">
                Plan your stay <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </div>

        <figure className="whero__portrait" aria-hidden>
          <div className="whero__oval">
            <img
              src={workshopsIntro.art.src}
              alt=""
              width={workshopsIntro.art.w}
              height={workshopsIntro.art.h}
              decoding="async"
            />
          </div>
          <figcaption className="whero__caption">
            <b>The Mask Maker</b>
            <span>Apprentices wanted</span>
          </figcaption>
        </figure>
      </div>
      <p className="whero__cue" aria-hidden>
        <span /> scroll
      </p>
    </section>
  );
}

/* ───────────── a notice to apprentices, and an invitation to stay ───────────── */

function Notice() {
  const [first, ...rest] = workshopsAbout;
  return (
    <section className="wnotice" aria-label="About the workshops">
      <div className="wrap wnotice__grid">
        <div className="wnotice__text">
          <p className="wkicker">Notice to apprentices</p>
          <p className="wnotice__lead">
            {first.split(" ").map((w, i) => (
              <span key={i} className="wnotice__word">
                {w}{" "}
              </span>
            ))}
          </p>
          {rest.map((p) => (
            <p key={p} className="wnotice__more">
              {p}
            </p>
          ))}
        </div>

        <aside className="winvite" aria-labelledby="stay-title">
          <div className="winvite__card">
            <span className="winvite__seal" aria-hidden>
              E<i>&amp;</i>N
            </span>
            <p className="winvite__tag">{workshopsStay.tag}</p>
            <h2 id="stay-title" className="winvite__title display">
              {workshopsStay.title}
            </h2>
            <p className="winvite__text">{workshopsStay.text}</p>
            <Link className="btn" to="/accommodation">
              {workshopsStay.cta}
            </Link>
          </div>
        </aside>
      </div>
    </section>
  );
}

/* ───────────── the exhibits ───────────── */

function Tracks() {
  return (
    <section className="wtracks" id="tracks" aria-labelledby="tracks-title">
      <div className="wrap">
        <header className="whead">
          <p className="wkicker">{workshopsBadge}</p>
          <h2 id="tracks-title" className="whead__title display">
            Upcoming Workshops
          </h2>
          <ul className="windex" aria-label="Jump to a workshop">
            {workshops.map((w, i) => (
              <li key={w.id}>
                <a href={`#${w.id}`} onClick={(e) => jump(e, w.id)}>
                  <span>{ROMAN[i]}</span>
                  {w.domain}
                </a>
              </li>
            ))}
          </ul>
        </header>
        <ol className="wlist">
          {workshops.map((w, i) => (
            <Exhibit key={w.id} w={w} i={i} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function Exhibit({ w, i }: { w: Workshop; i: number }) {
  return (
    <li className={`wex ${i % 2 ? "is-flip" : ""}`} id={w.id}>
      <div className="wex__hang">
        <span className="wex__rail" aria-hidden />
        <div className="wex__swing">
          <span className="wex__cord wex__cord--l" aria-hidden />
          <span className="wex__cord wex__cord--r" aria-hidden />
          <a
            href={w.unstopUrl}
            target="_blank"
            rel="noreferrer"
            className="wex__frame"
            aria-label={`Register for ${w.title} on Unstop`}
          >
            <span className="wex__tilt">
              <img
                src={w.poster.src}
                alt={w.poster.alt}
                width={w.poster.w}
                height={w.poster.h}
                loading="lazy"
                decoding="async"
              />
              <span className="wex__sheen" aria-hidden />
            </span>
          </a>
          <p className="wex__plaque" aria-hidden>
            No. {ROMAN[i]} · {w.domain}
          </p>
        </div>
      </div>

      <div className="wex__body">
        <p className="wex__domain">
          <span>{ROMAN[i]}</span>
          {w.domain}
        </p>
        <h3 className="wex__title display">{w.title}</h3>
        <p className="wex__sub">{w.subtitle}</p>
        <ul className="wex__facts">
          <li>
            <small>When</small>
            {w.dates}
          </li>
          <li>
            <small>Where</small>
            {w.venue}
          </li>
        </ul>
        <span className="wex__rule" aria-hidden />
        <p className="wex__desc">{w.description}</p>
        <p className="wex__label">What you will learn</p>
        <ol className="wex__learn">
          {w.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
        <div className="wex__foot">
          <ul className="wex__people" aria-label="Coordinators">
            {w.coordinators.map((c) => (
              <li key={c.tel}>
                <a href={`tel:${c.tel}`}>
                  <small>Coordinator</small>
                  <b>{c.name}</b>
                  <span>{c.phone}</span>
                </a>
              </li>
            ))}
          </ul>
          <a
            className="btn btn--gold wex__go"
            href={w.unstopUrl}
            target="_blank"
            rel="noreferrer"
          >
            Register on Unstop <span aria-hidden>↗</span>
            <span className="sr-only"> for {w.title}</span>
          </a>
        </div>
      </div>
    </li>
  );
}
