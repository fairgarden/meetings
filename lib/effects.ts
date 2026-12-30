import type { Filled } from './blanks.ts'
import type { Effect } from './kinds.ts'
import type { Item } from './meetings.ts'

/**
 * What an item changes about who does what, once it is adopted. Whoever keeps
 * the meeting says so of a motion in somebody's own words; one that takes
 * somebody into a committee, or lets them go, is from a template that does, and
 * is about whoever stands in it by then.
 */

/** Which committee such a motion is of, and whether somebody joins it or leaves it. */
export interface OfCommittee {
  how: 'joined' | 'left'
  committee: { id: string; name: string }
}

const ofFilled = ({ people, blanks }: Filled): Effect | null => {
  if (!people) return null
  const [is] = blanks.flatMap((blank) => (blank.is && 'person' in blank.is ? [blank.is] : []))
  if (!is) return null
  const { how, committee } = people
  return { what: 'committee', committee, how, ...(is.account === null ? { who: [], others: [is.person] } : { who: [is.account], names: { [is.account]: is.person } }) }
}

export const effectOf = ({ effect, filled }: Pick<Item, 'effect' | 'filled'>): Effect | null => effect ?? (filled && ofFilled(filled))

/** Everybody it is about, by their account and by the name that was given for them. */
export const peopleOf = ({ who, names, others = [] }: Pick<Effect, 'who' | 'names' | 'others'>): { account: string | null; name: string | null }[] => [...who.map((account) => ({ account, name: names?.[account] ?? null })), ...others.map((name) => ({ account: null, name }))]
