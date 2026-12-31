import { NotTaken } from '../acting.ts'
import type { Outcome } from '../kinds.ts'
import { presentAt, votedOnOf } from '../live/comes.ts'
import { mustNotBeOthers } from '../ballots/whose.ts'
import { answersTo, countOf, isMain, isTold, wouldChange, type Held, type HeldMotion } from '../live/held.ts'
import { comesOf, comesUncounted, type Comes, type Present } from '../live/rules.ts'
import { timeZoneOf } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import type { Count } from '../order/votes.ts'
import { isSame } from '../same.ts'
import type { Site } from '../site.ts'
import { isDoneThere, putMotionRight, type MotionPutRight } from './correcting.ts'
import { wasThere } from './drafting.ts'

/**
 * What came of a motion, as it is put right after the meeting: by its votes,
 * and by what the documents make of those today, as at the meeting itself. Nobody
 * can say of a vote that was lost that it was adopted: where it was, the count
 * is what is wrong, and that is put right. Where nobody counted, whoever puts
 * it right says what the chair heard, unless the documents have it counted.
 *
 * What is put right of its words, or of who moved it, changes nothing about
 * that: for as long as the votes are what they were, so is what came of them.
 * With other votes the documents are asked about what everybody voted on. The
 * same goes for how many members were suspended, where the documents ask for
 * some of all the members.
 */

/** What somebody says is right of a motion. `outcome` is left out where a count says it. */
export type MotionSaid = Omit<MotionPutRight, 'outcome' | 'unmet'> & { outcome?: Outcome; /** How many members were suspended as they voted on it. */ suspended?: number }

/** That, with what came of it. */
export type MotionCame = MotionPutRight & { /** The documents could not be read, so it is by the book. */ unread?: true }

/** How many voted, each way, as it is written down. Undefined where nobody counted. */
export const countAt = (held: Pick<Held, 'votes'>, motion: Pick<HeldMotion, 'id' | 'method' | 'for' | 'against' | 'abstained'>): (Count & { abstained: number }) | undefined => {
  if (motion.method === 'roll-call') return countOf(answersTo(held, motion.id).values())
  return motion.for === null || motion.against === null ? undefined : { for: motion.for, against: motion.against, abstained: motion.abstained ?? 0 }
}

/** Who took part in it, at a meeting that is over: as many as were written down with the vote, and whoever has left since was there. */
const presentThen = (held: Held, motion: HeldMotion, cast: number): Present => {
  const attendees = held.attendees.map((one) => (wasThere(one) ? { ...one, status: 'here' as const } : one))
  const there = presentAt({ ...held, attendees }, motion.id, cast)
  if (motion.takingPart === null) return there
  const { isUnsure: _, ...known } = there
  return { ...known, present: Math.max(motion.takingPart, cast), quorum: true }
}

const nameOf = ({ adopted, unmet }: Comes, motion: HeldMotion): Outcome => (!adopted ? 'lost' : unmet && isMain(motion.kind) ? 'not-yet' : 'adopted')
/** What can come of a count. */
const BY_COUNT: readonly Outcome[] = ['adopted', 'not-yet', 'lost']

/** The motion as everybody voted on it, and the item with it, for what the documents ask: whatever was put right in its words since. */
const asVotedOn = (held: Held, motion: HeldMotion): { held: Held; motion: HeldMotion } => {
  const { words, filled } = motion.wordsVotedOn ?? motion
  const items = held.items.map((item) => (motion.isItems && item.id === motion.item ? { ...item, motion: words, filled } : item))
  return { held: { ...held, items }, motion: { ...motion, words, filled } }
}

/** How many members are suspended, whom nobody else counts. */
const suspendedAt = ({ meeting }: Pick<Held, 'meeting'>): number => meeting.suspended ?? 0

/**
 * What somebody says is right of a motion, with what came of it by that.
 * Refused where they say that something else did. `record` is the meeting as it
 * is written down, and `asBefore` how it was at other times: the first of those
 * that has the same votes has what came of them, and one with as many suspended
 * goes before the others.
 */
export const heldToVotes = async (site: Site, record: Held, id: string, { suspended: _, ...said }: MotionSaid, { locale, asBefore = [record] }: { locale: string; asBefore?: readonly Held[] }): Promise<MotionCame> => {
  const was = record.motions.find((one) => one.id === id)
  if (!was || was.outcome === null) throw new NotDone('gone')
  const outcome = said.outcome ?? was.outcome
  const asSaid: MotionPutRight = { ...said, outcome, ...(outcome === 'not-yet' ? { unmet: was.unmet ?? [] } : {}) }
  const hasVotes = outcome === 'adopted' || outcome === 'not-yet'
  const would = putMotionRight(record, id, asSaid, { locale, isToAsk: true })
  const is = would.motions.find((one) => one.id === id)!
  const count = countAt(would, is)
  const timeZone = (await timeZoneOf(site.tenant)) ?? 'UTC'
  const comesIn = async (held: Held, motion: HeldMotion): Promise<Comes | null | undefined> => {
    const asked = asVotedOn(held, motion)
    const its = votedOnOf(asked.held, asked.motion, timeZone)
    const there = presentThen(held, motion, count ? count.for + count.against + count.abstained : 0)
    return count ? comesOf(site, there, its, count) : its.about.matters.length === 0 ? undefined : comesUncounted(site, there, its, { isConsent: motion.method === 'consent' })
  }
  const { unmet: __, ...rest } = asSaid
  const cameThen = ({ outcome: then, unmet }: Pick<HeldMotion, 'outcome' | 'unmet'>): MotionCame => ({ ...rest, outcome: then!, ...(then === 'not-yet' ? { unmet: unmet ?? [] } : {}) })
  for (const then of [...asBefore].sort((one, other) => Number(suspendedAt(one) !== suspendedAt(record)) - Number(suspendedAt(other) !== suspendedAt(record)))) {
    const before = then.motions.find((one) => one.id === id)
    if (!before?.outcome || !isSame([is.method, count], [before.method, countAt(then, before)])) continue
    if (count && BY_COUNT.includes(before.outcome) && suspendedAt(then) !== suspendedAt(record) && !isDoneThere(record, was)) {
      // Whether that is other by so many members is for the documents, and not whether they are others by now.
      const [one, other] = [await comesIn(then, before), await comesIn(would, is)]
      if (one && other && !isSame([nameOf(one, before), one.unmet], [nameOf(other, is), other.unmet])) continue
    }
    if (said.outcome === undefined || outcome === before.outcome) return cameThen(before)
    if (count && BY_COUNT.includes(before.outcome)) {
      // What had the votes and doesn't count is adopted to whoever says so, and it is what it was.
      if (before.outcome === 'not-yet' && outcome === 'adopted') return cameThen(before)
      throw new NotTaken({ outcome: `came-${before.outcome}` })
    }
  }
  if (!count && !hasVotes) return asSaid
  const comes = await comesIn(would, is)
  // What the chair decides, or how the meeting was held: nothing of that is another's to decide.
  if (comes === undefined) return asSaid
  if (comes === null || (!count && isTold(would, is))) throw new NotTaken({ outcome: 'came-must-count' })
  const came = nameOf(comes, is)
  if (count ? said.outcome !== undefined && (!BY_COUNT.includes(outcome) || hasVotes !== comes.adopted) : !comes.adopted) throw new NotTaken({ outcome: count ? `came-${came}` : 'came-too-few' })
  // Whose it is to decide was looked at as somebody said that it was adopted, and nobody did here.
  if (came !== 'lost' && was.outcome !== 'adopted' && was.outcome !== 'not-yet') await mustNotBeOthers(site, record.meeting.body, wouldChange(record, was))
  return { ...rest, outcome: came, ...(came === 'not-yet' ? { unmet: comes.unmet! } : {}), ...(comes.unread ? { unread: true } : {}) }
}
