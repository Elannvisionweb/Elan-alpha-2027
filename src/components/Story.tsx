import TentEdge from './TentEdge'
import './story.css'

/**
 * Where the 3D stage hands the page over (the hero scrolls to #story): the tent's scalloped edge, above what the cards
 * said (HomeInfo).
 */
export default function Story() {
  return (
    <section id="story" className="story">
      <TentEdge />
    </section>
  )
}
