import type { Due } from '../kinds.ts'
import { monthOn } from '../times.ts'
import { monthsOf } from './in-order.ts'

/** What the boxes are called in which work for a committee is written down: for the page that has them, and for whoever reads what came of it. */

/** How many can be written down at once, for one committee. */
const NEW_ROWS = 4
export const newRows = (committee: string): string[] => Array.from({ length: NEW_ROWS }, (_, nth) => `new-${nth + 1}-${committee}`)
/** The names of the boxes of one thing: what it is, a month, or a day instead; and of one that is there, whose it is, and why it is nobody's any more. */
export const boxesOf = (row: string) => ({ what: `what:${row}`, month: `month:${row}`, when: `when:${row}`, to: `to:${row}`, why: `why:${row}` })
/** In place of a month, or of a committee; and of a committee that nobody has named yet. */
export const NONE = 'none'
export const UNSAID = 'unsaid'
/** What somebody objects to, where that is all there is. */
export const ALL_OF_IT = 'all'
/** What the box has for something that is done in several months, and the other way round. */
const AND = ','
export const monthsIn = (chosen: string): string[] => chosen.split(AND)
export const chosenIn = (due: Due | null): string => monthsOf(due).join(AND) || NONE
/** The months to choose from: that of the meeting, and up to a year ahead; and what is chosen, whichever that is, and however many. */
export const monthsFor = (day: string, was: Due | null = null): string[] => {
  const [those, is] = [Array.from({ length: 13 }, (_, nth) => monthOn(day, nth)), chosenIn(was)]
  return is === NONE || those.includes(is) ? those : [is, ...those].sort()
}
