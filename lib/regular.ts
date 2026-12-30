import { z } from 'zod'
import { DAYS, isTime, MONTHS, OFTEN, TWICE, WEEKS, type Month, type Regular } from './times.ts'

/**
 * The day a body meets by itself, as a document says it: "monthly", "first",
 * "monday". The hours may be missing. Whatever else of it is not known is
 * taken as if it were not there; and without a day that anybody could find on
 * a calendar, nothing was said.
 */

const time = z.string().refine(isTime).nullable().catch(null)
/** Names of months, each once, in the order they are said in. */
const isMonth = (said: unknown): said is Month => MONTHS.some((one) => one === said)
export const monthsSaid = (said: unknown): Month[] => (Array.isArray(said) ? [...new Set(said.filter(isMonth))] : [])
export const RegularTerms = z
  .object({ often: z.enum(OFTEN), week: z.unknown().optional(), day: z.enum(DAYS), starts: time, ends: time, months: z.unknown().optional() })
  .transform(({ often, week, day, starts, ends, months: said }): Regular | null => {
    const on = often === 'weekly' ? null : (often === 'twice-a-month' ? TWICE : WEEKS).find((one) => one === week)
    const months = monthsSaid(said)
    return on === undefined ? null : { often, week: on, day, starts, ...(starts && ends && { ends }), ...(months.length > 0 && { months }) }
  })
  .nullable()
  .catch(null)
