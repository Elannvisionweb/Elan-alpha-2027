import Acts from '../components/Acts'
import Events from '../components/Events'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import Schedule from '../components/Schedule'
import { fest } from '../data/fest'
import { eventCategories, eventsIntro } from '../data/pages/events'
import { scrollToTarget } from '../lib/motion'

const jump = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault()
  scrollToTarget(id)
}

/** Events: the non-competitive programme — headliners, the poster wall and the running order. */
export default function EventsPage() {
  return (
    <div className="page page--events">
      <PageHero intro={eventsIntro}>
        <ul className="phero__chips" aria-label="Kinds of events">
          {eventCategories.map((c) => (
            <li key={c.id}>{c.label}</li>
          ))}
          <li>{fest.datesLabel}</li>
        </ul>
        <nav className="phero__jumps" aria-label="On this page">
          <a href="#acts" onClick={jump('#acts')}>
            Headliners
          </a>
          <a href="#programme" onClick={jump('#programme')}>
            The bill
          </a>
          <a href="#schedule" onClick={jump('#schedule')}>
            Schedule
          </a>
        </nav>
      </PageHero>
      <PageBody>
        <Acts />
        <Events />
        <Schedule />
      </PageBody>
    </div>
  )
}
