import { z } from 'zod'
import { MEMBERSHIP } from './bodies.ts'
import { termsIn } from './planning-rules.ts'
import { askRules } from './policy.ts'
import type { Site } from './site.ts'

/**
 * Whether people may take part in a meeting from somewhere else, by the
 * organization's documents. It is only said, where a link to a call is put
 * down, before the notice goes, and as the names are called: whoever keeps the
 * meeting can go on, since the group can have decided otherwise. Where the
 * documents don't have it and somebody did, the minutes say so.
 */

/**
 * - `no`: a meeting is in person.
 * - `call`: the whole of one can be on a call, and nothing is said of joining one that is at a place.
 * - `yes`: either.
 */
export type HowFar = 'no' | 'call' | 'yes'

export interface FromElsewhere {
  /** Null where the documents don't say, and Robert's Rules have everybody in one room. */
  how: HowFar | null
  /** What they say, in their words. */
  says: string | null
  /** Notices go by post or by hand, and not by email. */
  isByPost: boolean
}

const Terms = z.object({
  members: z.enum(['in-person', 'online', 'joining']).optional().catch(undefined),
  bodies: z.enum(['in-person', 'online']).optional().catch(undefined),
  email: z.string().optional().catch(undefined),
})
const HOW = { 'in-person': 'no', online: 'call', joining: 'yes' } as const

/** Undefined where they could not be read, so that nobody can tell. */
export const fromElsewhere = async (site: Site, body: string): Promise<FromElsewhere | undefined> => {
  const [statement, rule] = await Promise.all([askRules(site, 'meeting-from-elsewhere', {}, { purpose: 'Show' }), askRules(site, 'remote-participation', { 'all-can-hear': true }, { purpose: 'Show' })])
  if (!statement || !rule) return undefined
  const { members, bodies, email } = termsIn(statement, Terms) ?? {}
  const isByPost = email === 'post'
  const said = body === MEMBERSHIP ? members : bodies
  // Of a board or a committee there is one answer, for a call and for joining one alike.
  if (said) return { how: body !== MEMBERSHIP && said === 'online' ? 'yes' : HOW[said], says: (statement.answered && statement.statement) || null, isByPost }
  if (!rule.answered) return { how: null, says: null, isByPost }
  // One that turns on something nobody here knows says neither yes nor no.
  const how = rule.allow ? 'yes' : rule.missing?.length ? null : 'no'
  return { how, says: Object.values(rule.reasons ?? {}).join(' ') || null, isByPost }
}

/** What of a meeting the documents don't have, where somebody takes part from elsewhere. */
export type NotHad = Exclude<HowFar, 'yes'>
export const notHad = (said: Pick<FromElsewhere, 'how'> | undefined, { place }: { place: string | null }): NotHad | undefined => (said?.how === 'no' || (said?.how === 'call' && place !== null) ? said.how : undefined)
