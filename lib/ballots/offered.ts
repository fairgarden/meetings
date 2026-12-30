import { bodiesOf, type Body } from '../bodies.ts'
import type { Holder } from '../holders.ts'
import type { Meeting, Item } from '../meetings.ts'
import { positionsOf, type Position } from '../planning-rules.ts'
import type { Site } from '../site.ts'
import { addDays } from '../times.ts'
import { holdersNow } from './serving.ts'
import { isPositionOf } from './whose.ts'

/**
 * Which positions somebody has to be elected to by a meeting: those whose term
 * is over by then, or not long after, and those that nobody holds. An agenda
 * offers each, and adds none by itself.
 */

/** A term that is over this long after the meeting is elected at it: the next one is a month later. */
export const SOON_DAYS = 31

export interface Offered {
  position: Position
  /** Whose terms are over by then. */
  ends: Holder[]
  /** How many more could hold it than do. */
  empty: number
}

export const offeredFor = ({ body, day, positions, holders, bodies, planned }: { body: string; /** The meeting's own. */ day: string; positions: readonly Position[]; holders: readonly Holder[]; bodies: readonly Pick<Body, 'ref'>[]; /** The ids of those that are on the agenda already. */ planned: ReadonlySet<string> }): Offered[] =>
  positions.flatMap((position) => {
    if (!position.elected || planned.has(position.id) || !isPositionOf(body, position, { positions, bodies })) return []
    const those = holders.filter((one) => one.position.id === position.id)
    const ends = those.filter(({ until }) => until != null && until <= addDays(day, SOON_DAYS))
    const empty = Math.max(0, (position.seats ?? 1) - those.length)
    return ends.length + empty > 0 ? [{ position, ends, empty }] : []
  })

/** How many are elected to it at a meeting, as far as anybody can tell: whoever's term is over by then, and whoever is missing. */
export const seatsToElect = (position: Pick<Position, 'id' | 'seats'>, holders: readonly Holder[] | undefined, day: string): number => {
  const seats = position.seats ?? 1
  if (!holders) return 1
  const stay = holders.filter((one) => one.position.id === position.id && !(one.until != null && one.until <= addDays(day, SOON_DAYS))).length
  return Math.max(1, seats - stay)
}

/** The same for one meeting. Nothing where nobody can tell who holds what, and nothing of a special one: that has only what it was called for. */
export const offeredAt = async (site: Site, { body, kind }: Pick<Meeting, 'body' | 'kind'>, items: readonly Pick<Item, 'kind' | 'state' | 'effect'>[], day: string): Promise<Offered[]> => {
  if (kind === 'special') return []
  const positions = await positionsOf(site)
  if (!positions.some(({ elected }) => elected)) return []
  const [holders, bodies] = await Promise.all([holdersNow(site), bodiesOf(site)])
  const planned = new Set(items.flatMap((one) => (one.kind === 'election' && (one.state === 'on' || one.state === 'asked') && one.effect?.what === 'office' ? [one.effect.position.id] : [])))
  return holders ? offeredFor({ body, day, positions, holders, bodies, planned }) : []
}
