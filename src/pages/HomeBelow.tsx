import { useEffect } from 'react'
import DarkRoom from '../components/DarkRoom'
import Programme from '../components/Programme'
import Story, { Note } from '../components/Story'
import TicketDialog from '../components/TicketDialog'
import Watcher from '../components/Watcher'
import { ScrollTrigger } from '../lib/motion'

/**
 * Everything on the home page below the 3D stage, as its own chunk (Home.tsx loads it while the intro plays and mounts
 * it when the show is handed over). The landing's first download then carries none of it, nor what it imports: the
 * bill of fare reads every inner page's intro, which pulled those pages' whole data files (events, competitions,
 * workshops, accommodation, sponsors, contact) into `/` before the gate.
 */
export default function HomeBelow() {
  // mounted under a stage that was measured without it: every scroll trigger is measured again now
  useEffect(() => {
    ScrollTrigger.refresh()
  }, [])
  return (
    <>
      <Story />
      <Watcher />
      <DarkRoom />
      <Note />
      <Programme />
      <TicketDialog />
    </>
  )
}
