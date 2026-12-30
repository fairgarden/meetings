import { wallAt } from '@fairgarden/meetings/lib/times'
import type { Pool } from 'pg'
import { ZONE } from './meeting'
import { MEETS, yearFor } from './year'

/** The days of a garden's year that is still ahead, whenever this runs. */

const THIS_YEAR = Number(wallAt(new Date(), ZONE).day.slice(0, 4))
/** The second Monday of a month, by its number: of next year, or of so many years after that. */
export const mondayOf = (month: number, after = 0): string => {
  const [year, first] = [THIS_YEAR + 1 + after, new Date(Date.UTC(THIS_YEAR + 1 + after, month - 1, 1)).getUTCDay()]
  return `${year}-${String(month).padStart(2, '0')}-${String(1 + ((8 - first) % 7) + 7).padStart(2, '0')}`
}
/** The month of one, as something that is due in it has that. */
export const monthOf = (month: number, after = 0): string => mondayOf(month, after).slice(0, 7)

type Answer = { terms: unknown } | null | undefined
/** What the documents say, in the place of the questions they are asked: nothing for null, and undefined where they can't be read. */
export const documents: { year: (body: unknown) => Answer } & Record<string, unknown> = { year: () => null }
const BODIES = [{ id: 'membership', meets: MEETS }, { id: 'executive' }, { id: 'committee:tool', name: 'Tool Committee' }, { id: 'committee:compost', name: 'Compost Committee' }]
/** For `vi.mock` of `lib/policy`. */
export const answer = async (_: unknown, question: string, facts: { body?: unknown }) => {
  const said = question === 'recurring-business' ? documents.year(facts.body) : question === 'when-the-members-meet' && !(question in documents) ? { terms: MEETS } : question === 'bodies' ? { terms: { bodies: BODIES } } : question in documents ? (documents[question] as Answer) : null
  return said === undefined ? undefined : said === null ? { answered: false } : { answered: true, ...said }
}
/** As the garden has it. */
export const theGardensYear = (body: unknown): Answer => {
  const terms = yearFor(body)
  return terms ? { terms } : null
}

/** One that is planned was held on its day, and everything on it was dealt with. */
export const wasHeld = async (pool: Pool, code: string, { outcome = 'done' }: { outcome?: string | null } = {}) => {
  await pool.query("update meetings_items set outcome = $2 where meeting = $1 and state = 'on' and outcome is null", [code, outcome])
  await pool.query("update meetings_meetings set state = 'adjourned', noticed_at = now(), started_at = starts_at, adjourned_at = ends_at where code = $1", [code])
}
