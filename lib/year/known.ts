import { bodiesOf, isBodyRef, nameOfBody } from '../bodies.ts'
import type { Site } from '../site.ts'
import { MONTHS, monthOn, wallAt } from '../times.ts'
import { yearOf } from './business.ts'

/** Something that a body's year has for a committee, with the next month it is done in: nobody has to type it. */
export interface WorkKnown {
  title: string
  month: string
  policy: string
  /** Whose it is, where the documents say so. */
  committee: string | null
}

export const workKnown = async (site: Site, body: string, timeZone: string): Promise<WorkKnown[]> => {
  if (!isBodyRef(body)) return []
  const [lines = [], bodies] = await Promise.all([yearOf(site, body), bodiesOf(site)])
  const { day } = wallAt(new Date(), timeZone)
  return lines.flatMap(({ as, title, months, policy, to }) => {
    const next = as === 'task' && policy ? Array.from({ length: 12 }, (_, nth) => monthOn(day, nth)).find((month) => months.includes(MONTHS[Number(month.slice(5)) - 1])) : undefined
    return next ? [{ title, month: next, policy: policy!.title, committee: to && isBodyRef(to) ? nameOfBody(to, bodies) : null }] : []
  })
}
