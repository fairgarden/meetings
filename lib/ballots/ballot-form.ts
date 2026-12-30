import { NOTHING, type Picks } from './kinds.ts'

/** What a ballot and the action that takes it say to each other. The browser has this too. */

/** How far somebody is with it: what they picked goes back and forth with them, and is kept nowhere. */
export interface Casting {
  picks?: Picks
  /** They have picked, and look it over before it is cast. */
  isLook?: boolean
  /** Why it was not taken, by a word that the page has a sentence for. */
  error?: string
  at?: number
}

/** Beside the choices: a name of their own, and nothing at all. */
export const OTHER = 'other'
export const NONE = 'none'
/** In which box each name is that they write. */
export const nameBox = (nth: number) => `name-${nth}`

const MOST_NAME = 120

/** What is on it as it was sent, or what is missing. */
export const picksIn = (form: FormData, { seats }: { seats: number }): { picks: Picks } | { wrong: 'needs-pick' | 'needs-name' } => {
  const picked = form.getAll('pick').filter((one): one is string => typeof one === 'string')
  const written = Array.from({ length: seats }, (_, nth) => form.get(nameBox(nth + 1)))
    .filter((one): one is string => typeof one === 'string')
    .map((one) => one.trim().slice(0, MOST_NAME))
    .filter((one) => one !== '')
  if (picked.includes(NONE)) return { picks: NOTHING }
  if (seats > 1) return { picks: { choices: picked, written } }
  if (picked.includes(OTHER)) return written.length > 0 ? { picks: { choices: [], written: written.slice(0, 1) } } : { wrong: 'needs-name' }
  return picked.length > 0 ? { picks: { choices: picked, written: [] } } : { wrong: 'needs-pick' }
}
