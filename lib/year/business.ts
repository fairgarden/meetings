import { z } from 'zod'
import { isBodyRef } from '../bodies.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import { motionIn } from '../motion-sentences.ts'
import { askRules } from '../policy.ts'
import { monthsSaid } from '../regular.ts'
import type { Site } from '../site.ts'
import type { Month } from '../times.ts'
import { LINE_KINDS, type LineKind, type PolicyOf } from './kinds.ts'

/**
 * What an organization does every year, as its documents have it: the budget in
 * March, the nominations in September. They are asked for all of a body's year
 * at once, each line with its months, since a meeting has more than its own
 * month: those before it in which nobody met, and of what is to be done those
 * until the next.
 */

const words = (most: number) => z.string().trim().min(1).max(most)
/** Who brings something, or whose it is to do. What is known of neither kind is nobody. */
const Ref = words(120).optional().catch(undefined)
const Line = z.object({
  routine: words(200),
  id: words(200),
  title: words(300),
  as: z.enum(LINE_KINDS).catch('discussion'),
  from: Ref,
  motion: words(4000).optional().catch(undefined),
  every: z.number().int().min(1).max(100).catch(1),
  unit: z.string().catch('year'),
  months: z.unknown().optional(),
  for: z.unknown().optional(),
  to: Ref,
  standing: z.unknown().optional(),
  policy: z.object({ title: words(300), path: z.string().regex(/^\/(?!\/)[^\s\\]*$/).max(500) }).optional().catch(undefined),
})
const Terms = z.object({ business: z.array(Line.nullable().catch(null)).max(2000).catch([]) })

/** One of them. */
export interface YearLine {
  routine: string
  line: string
  title: string
  as: LineKind
  /** `position:treasurer`, or a body as `bodies.ts` has it. */
  from?: string
  /** What the meeting is asked to do. Without it whoever brings it writes that. */
  motion?: string
  /** Every so many years. */
  years: number
  months: readonly Month[]
  /** The members' matter, for as long as they don't meet. */
  isMembers: boolean
  /** Whose it is to do, and whether that is so without a vote. */
  to?: string
  isStanding: boolean
  policy?: PolicyOf
}

const POSITION = /^position:[^\s:]+$/
/** The months of a line are what anybody can plan by: one without any comes up somewhere else. */
export const linesIn = (terms: unknown): YearLine[] =>
  (Terms.safeParse(terms ?? {}).data?.business ?? []).flatMap((one) => {
    const months = one ? monthsSaid(one.months) : []
    if (!one || months.length === 0) return []
    const { routine, id, title, as, from, motion, every, unit, to, policy } = one
    return [
      {
        routine,
        line: id,
        title,
        as,
        ...(from && (POSITION.test(from) || isBodyRef(from)) ? { from } : {}),
        ...(motion ? { motion } : {}),
        years: unit === 'year' ? every : 1,
        months,
        isMembers: one.for === 'membership',
        ...(to && isBodyRef(to) ? { to } : {}),
        isStanding: one.standing === true,
        ...(policy ? { policy } : {}),
      },
    ]
  })

/** All of a body's year. None where the documents don't have any, and undefined where they could not be read: then nothing is known, and whatever is there stays. */
export const yearOf = async (site: Site, body: string): Promise<YearLine[] | undefined> => {
  const said = await askRules(site, 'recurring-business', { body }, { purpose: 'Show' })
  if (!said?.answered) return said && []
  // A motion is kept as it goes on after "that", whoever writes it.
  return Promise.all(linesIn(said.terms).map(async ({ motion, ...line }) => ({ ...line, ...(motion ? { motion: (await motionIn(motion, DEFAULT_LANGUAGE)) ?? motion } : {}) })))
}
