import { GROUND } from './world'

/**
 * The information boards standing in the carnival. Only WHERE a board stands and how its sign reads lives here;
 * what its panel says comes from the site's own data modules (src/data/**), so updating a competition, a date or
 * a link updates the board with no remodelling.
 */
export interface Board {
  id: 'competitions'
  x: number
  z: number
  /** rotation about y; 0 faces +z (towards where the visitor starts) */
  yaw: number
  sign: string
  sub: string
  /** the prompt, after "[E]" */
  prompt: string
}

export const BOARDS: Board[] = [{ id: 'competitions', x: 6, z: 132, yaw: 0, sign: 'Competitions', sub: 'Enter the Ring', prompt: 'View competitions' }]

export const BOARD_Y = GROUND
/** how close the visitor must be to a board for its prompt to show (world metres) */
export const REACH = 7
