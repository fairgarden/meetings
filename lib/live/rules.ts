import { z } from 'zod'
import { BOARD, MEMBERSHIP } from '../bodies.ts'
import { rulesOf, type MotionKind, type Takes } from '../order/motions.ts'
import { passes, usualQuorum, type Count } from '../order/votes.ts'
import { allows, least, termsIn } from '../planning-rules.ts'
import { askRules, type Permission } from '../policy.ts'
import type { Site } from '../site.ts'

/**
 * What the organization's documents say of a meeting while it is held: how many
 * have to be there, what a motion takes, and what a count comes to. Where they
 * say nothing it goes by Robert's Rules, and what is answered says which of the
 * two it is. They are asked before anything is changed, since nobody waits for
 * them while holding a meeting's row.
 */

/** Who can be there, and who of them is something in the organization. */
export interface Those {
  body: string
  voters: number
  officers: number
}

export interface QuorumSaid {
  needed: number
  /** How many officers have to be among them. */
  officers?: number
  inDocuments: boolean
  /** They could not be read, so there may be a rule that nobody knows of here. */
  unread?: true
}

/** What they say of so many being there. */
const askFor = async (site: Site, { body, voters }: Those, present: number, officers: number) => {
  if (body === MEMBERSHIP) return askRules(site, 'quorum', { 'members-present': present, 'voting-members': voters, 'executive-present': officers }, { purpose: 'Show' })
  if (body === BOARD) return askRules(site, 'board-quorum', { present, 'entire-body': voters, 'officers-present': officers }, { purpose: 'Show' })
  // Of a committee there is only what is said of deciding there: with everybody for it, all it can still want is more people.
  return askRules(site, 'deciding', { 'committee-size': voters, 'committee-present': present, 'votes-for': present, 'votes-against': 0, 'votes-cast': present, 'quorum-present': true }, { purpose: 'Show' })
}

/** The fewest who have to be there for the meeting to decide anything. */
export const quorumFor = async (site: Site, those: Those): Promise<QuorumSaid> => {
  const { voters, officers } = those
  const needed = await least(voters, async (present) => allows(await askFor(site, those, present, officers)))
  if (needed === undefined) return { needed: usualQuorum(voters), inDocuments: false, ...((await askFor(site, those, voters, officers)) ? {} : { unread: true as const }) }
  const among = await least(officers, async (some) => allows(await askFor(site, those, voters, some)))
  // Nobody at all is no meeting, whatever a document leaves open.
  return { needed: Math.max(1, needed), inDocuments: true, ...(among ? { officers: among } : {}) }
}

const OrderTerms = z.object({ small: z.boolean().optional().catch(undefined) })
/** Whether a board or a committee with few people goes by the simpler rules the book has for those: it does, unless the documents say no. */
export const allowsSmall = async (site: Site): Promise<boolean> => termsIn(await askRules(site, 'rules-of-order', {}, { purpose: 'Show' }), OrderTerms)?.small ?? true

/** Whether the chair may vote where that would decide it, at a meeting that is no small board. */
export const mayChairVote = async (site: Site, tied: boolean): Promise<boolean> => allows(await askRules(site, 'chair-votes', { tied }, { purpose: 'Show' })) ?? true

const NextTerms = z.object({ 'at-the-meeting': z.boolean().catch(false) })
/** Whether what the next meeting is about is asked before this one is over. */
export const asksForNext = async (site: Site): Promise<boolean> => termsIn(await askRules(site, 'next-agenda', {}, { purpose: 'Show' }), NextTerms)?.['at-the-meeting'] ?? false

/** Who was there, for how many. */
export interface Present {
  body: string
  voters: number
  present: number
  quorum: boolean
}

/** What the documents make of a vote, on what it is for them to say. Undefined where they say nothing of it. */
const saidOf = async (site: Site, { body, voters, present, quorum }: Present, takes: Takes, isMain: boolean, count: Count): Promise<Permission | undefined> => {
  const cast = count.for + count.against
  const votes = { 'votes-for': count.for, 'votes-cast': cast }
  const said = async () => {
    if (takes === 'two-thirds') return askRules(site, 'supermajority', { ...votes, 'quorum-present': quorum, 'quorum-votes': present }, { purpose: 'Show' })
    // How the group decides is about what it decides: a recess is for the book.
    if (takes !== 'majority' || !isMain) return undefined
    if (body === BOARD) return askRules(site, 'board-decisions', { present, 'entire-body': voters, 'votes-for': count.for, 'all-assets': false }, { purpose: 'Show' })
    const those = body === MEMBERSHIP ? { 'members-present': present, 'voting-members': voters } : { 'committee-size': voters, 'committee-present': present }
    return askRules(site, 'deciding', { ...those, ...votes, 'votes-against': count.against, 'quorum-present': quorum }, { purpose: 'Show' })
  }
  const answer = await said()
  // One that asks for something nobody here knows says nothing of the count.
  return answer?.answered && !(answer.missing?.length && !answer.allow) ? answer : undefined
}

export interface Comes {
  adopted: boolean
  inDocuments: boolean
  /** What stands in its way, in their words. */
  because: string[]
}

/** What a count comes to. Undefined where it is not decided by one. */
export const comesOf = async (site: Site, there: Present, { kind, takes, told, count }: { kind: MotionKind; takes: Takes; told: boolean; count: Count }): Promise<Comes | undefined> => {
  const byBook = passes(takes, count, { told, voters: there.voters })
  if (byBook === undefined) return undefined
  const said = await saidOf(site, there, takes, rulesOf(kind).rank === 1, count)
  return said ? { adopted: said.allow, inDocuments: true, because: Object.values(said.reasons ?? {}) } : { adopted: byBook, inDocuments: false, because: [] }
}

/** So many that no rounding makes one kind of majority look like another. */
const MANY = 60
/**
 * What a motion takes where the documents ask for another vote than the book
 * does, and in what words of theirs: found out by asking them what they make of
 * a vote that is just enough by the book. Nothing where they say the same, or
 * nothing. A change to the documents takes two-thirds, or what they say of
 * whatever takes that.
 */
export const asksOf = async (site: Site, there: Present, kind: MotionKind, { isOfDocuments = false }: { isOfDocuments?: boolean } = {}): Promise<{ takes?: Takes; asks?: string }> => {
  const { takes, rank } = rulesOf(kind)
  const all: Present = { body: there.body, voters: MANY, present: MANY, quorum: true }
  if (isOfDocuments && rank === 1) {
    const enough = (MANY * 2) / 3
    const said = await saidOf(site, all, 'two-thirds', true, { for: enough, against: MANY - enough })
    return { takes: 'two-thirds', ...(said && !said.allow ? words(said) : {}) }
  }
  if (takes !== 'majority' || rank !== 1) return {}
  const ask = (count: Count) => saidOf(site, all, takes, true, count)
  const just = await ask({ for: MANY / 2 + 1, against: MANY / 2 - 1 })
  if (!just || just.allow) {
    // It is enough of the votes: but it can be that too few are there for any vote to do.
    const everybody = just && there.present > 0 ? await saidOf(site, { ...there, quorum: true }, takes, true, { for: there.present, against: 0 }) : undefined
    return everybody && !everybody.allow ? words(everybody) : {}
  }
  const two = (MANY * 2) / 3
  const [enough, less] = await Promise.all([ask({ for: two, against: MANY - two }), ask({ for: two - 1, against: MANY - two + 1 })])
  return { ...(enough?.allow && less && !less.allow ? { takes: 'two-thirds' as const } : {}), ...words(just) }
}
const words = ({ reasons }: Permission): { asks?: string } => {
  const all = Object.values(reasons ?? {})
  return all.length > 0 ? { asks: all.join(' ') } : {}
}
