import { NotDone } from '../not-done.ts'
import { BOARD, MEMBERSHIP, sitsAt } from '../bodies.ts'
import { timeZoneOf } from '../meetings.ts'
import { positionsOf } from '../planning-rules.ts'
import type { Count } from '../order/votes.ts'
import { isSame } from '../same.ts'
import type { Site } from '../site.ts'
import { aboutOf, type OfMotion } from './about.ts'
import { allOf, answersTo, couldVote, countOf, countsAs, quorumOf, reachOfQuorum, takesOf, votersOf, type Held, type HeldMotion, type OutOfReach } from './held.ts'
import type { QuorumSeen } from './kinds.ts'
import { comesOf, comesUncounted, goesByAll, mayChairVote, quorumFor, whatItTakes, type Comes, type Present, type Those, type VotedOn, type WhatItTakes } from './rules.ts'

/** What comes of a count, as the documents have it, and whether that is still so by the time it is written down. */

/** Who could be there, and how many of those there are that the documents ask for some of. Where nobody is known to be one, nobody knows. */
export const thoseOf = ({ meeting, attendees }: Pick<Held, 'meeting' | 'attendees'>): Those => {
  const some = attendees.filter((one) => countsAs(meeting, one)).length
  const { seats } = meeting.quorumSeen ?? {}
  return { body: meeting.body, voters: couldVote({ meeting, attendees }), ...(meeting.body === MEMBERSHIP && meeting.rosterAt !== null ? { members: allOf({ meeting, attendees }) } : {}), ...(meeting.body === BOARD && seats ? { seats } : {}), ...(some === 0 ? {} : meeting.body === MEMBERSHIP ? { executive: { present: some, size: some } } : { officers: some }) }
}

/** The same of a meeting that nobody has opened yet: which positions the documents ask for some of is looked up, and how many seats a board has. */
export const thoseBefore = async (site: Site, { meeting, attendees }: Pick<Held, 'meeting' | 'attendees'>): Promise<{ those: Those; seen: Pick<QuorumSeen, 'sits' | 'seats'> }> => {
  const [sits, positions] = await Promise.all([sitsAt(site, meeting.body, attendees.flatMap(({ positions: theirs }) => theirs)), meeting.body === BOARD ? positionsOf(site) : []])
  const seats = positions.find((one) => one.seats && one.on.includes(BOARD))?.seats
  const seen = { ...(sits ? { sits } : {}), ...(seats ? { seats } : {}) }
  return { those: thoseOf({ attendees, meeting: { ...meeting, quorumSeen: { voters: 0, inDocuments: false, ...seen } } }), seen }
}

/** Of one that is still to come: why nothing could be decided there, though everybody came. Null where it could, and where nobody knows yet who is on the body. */
export const outOfReachBefore = async (site: Site, held: Pick<Held, 'meeting' | 'attendees'>): Promise<OutOfReach | null> => {
  const { those } = await thoseBefore(site, held)
  return those.voters === 0 ? null : reachOfQuorum(await quorumFor(site, those), those.voters)
}

/** Who took part in a vote: whoever is there and has one, and whoever voted on it and has gone since, or did from home. Not more than there are who can. */
const takingPart = (held: Held, motion?: string): Held['attendees'] => {
  if (motion === undefined) return votersOf(held)
  const ballots = new Set(held.ballots.filter((one) => one.motion === motion && one.state !== 'dropped').map(({ id }) => id))
  const voted = new Set([...held.votes.filter((one) => one.motion === motion).map(({ person }) => person), ...held.turns.filter(({ ballot }) => ballots.has(ballot)).map(({ person }) => person)])
  const there = new Set(votersOf(held))
  return held.attendees.filter((one) => there.has(one) || (one.votes && voted.has(one.id)))
}

/** Who is there, as the documents ask for it; or who took part in a vote. */
export const presentAt = (held: Held, motion?: string, cast = 0): Present => {
  const { meeting } = held
  const those = thoseOf(held)
  const there = takingPart(held, motion)
  const quorum = quorumOf(held)
  const enough = quorum?.enough
  const isUnsure = enough === null || Math.max(there.length, cast) === 0
  // Of slips it is only known how many there were.
  const present = Math.max(there.length, cast, isUnsure ? Math.min(quorum?.needed ?? 1, Math.max(1, those.voters)) : 0)
  const some = isUnsure ? Math.min(present, those.executive?.size ?? those.officers ?? 0) : there.filter((one) => countsAs(meeting, one)).length
  return {
    ...those,
    voters: Math.max(those.voters, present),
    present,
    ...(those.officers === undefined ? {} : { officers: some }),
    ...(those.executive === undefined ? {} : { executive: { ...those.executive, present: some } }),
    quorum: enough !== false,
    ...(isUnsure ? { isUnsure: true as const } : {}),
  }
}

/** How many took part in it, to be written down with it. Null where nobody has written down who is there. */
export const takingPartIn = (held: Held, motion?: string, cast = 0): number | null => {
  const { present, isUnsure } = presentAt(held, motion, cast)
  return isUnsure ? null : present
}

/** A motion, for what the documents and the book make of a vote on it. */
export const votedOnOf = (held: Pick<Held, 'meeting' | 'items'>, motion: OfMotion & Pick<HeldMotion, 'takes'>, timeZone: string): VotedOn => ({ kind: motion.kind, takes: takesOf(held, motion), told: motion.told, about: aboutOf(held, motion, timeZone) })
const zoneOf = async ({ tenant }: Site): Promise<string> => (await timeZoneOf(tenant)) ?? 'UTC'

/** What it takes with those who are there now: whoever voted on it and has gone since is one of them. */
export const takesNow = async (site: Site, held: Held, motion: HeldMotion): Promise<WhatItTakes | undefined> => whatItTakes(site, presentAt(held, motion.state === 'voting' ? motion.id : undefined), votedOnOf(held, motion, await zoneOf(site)))
/** What a rule goes by that asks for some of all the members: how many those are as they are counted here, and how many of them are suspended. */
export interface AllMembers {
  members: number
  /** Null where nobody has said, so that they are not among them. */
  suspended: number | null
}
/** Null where a vote on it goes by no such rule, and where nobody knows how many there are. */
export const byAllMembers = async (site: Site, held: Held, motion: HeldMotion): Promise<AllMembers | null> => {
  const there = presentAt(held, motion.id)
  if (there.members === undefined || !(await goesByAll(site, there, votedOnOf(held, motion, await zoneOf(site))))) return null
  return { members: there.members, suspended: held.meeting.suspended }
}
/** What comes of a vote that nobody counted, where the chair said that it carried. Null where that turns on how it went, and undefined where it is about how the meeting is held. */
export const heardAt = async (site: Site, held: Held, motion: HeldMotion, { isConsent }: { isConsent: boolean }): Promise<Comes | null | undefined> => {
  const its = votedOnOf(held, motion, await zoneOf(site))
  return its.about.matters.length === 0 ? undefined : comesUncounted(site, presentAt(held), its, { isConsent })
}

/** What a count comes to, and whether the chair, who has not voted, would change that. */
export interface Counted extends Comes {
  /** It is a tie, or one vote short, and the chair may vote. */
  chair: boolean
}
export const countedAt = async ({ site }: { site: Site }, held: Held, motion: HeldMotion, count: Count & { /** Of a ballot: those with nothing on them. */ abstained?: number }): Promise<Counted | undefined> => {
  const cast = count.for + count.against
  const there = presentAt(held, motion.id, cast + (count.abstained ?? 0))
  const its = votedOnOf(held, motion, await zoneOf(site))
  const comes = await comesOf(site, there, its, count)
  if (!comes) return undefined
  // By name everybody was called, the chair last. Otherwise a chair who is a member votes where that decides it.
  const votes = held.attendees.some(({ account, votes: hasVote }) => account !== null && account === held.meeting.chair && hasVote)
  const isLeft = votes && motion.method !== 'roll-call' && motion.method !== 'ballot' && cast < there.present
  const others = isLeft ? await Promise.all([{ ...count, for: count.for + 1 }, { ...count, against: count.against + 1 }].map((one) => comesOf(site, there, its, one))) : []
  return { ...comes, chair: others.some((one) => one?.adopted !== comes.adopted) && (await mayChairVote(site, count.for === count.against)) }
}

/** How a vote by name stands, as the page has it that somebody declares it from. */
export const rollSeen = (held: Pick<Held, 'votes'>, motion: string): string => {
  const { for: inFavor, against, abstained } = countOf(answersTo(held, motion).values())
  return [inFavor, against, abstained].join('-')
}

/**
 * The documents are asked before the meeting is held, as nobody waits for them
 * while holding it, and what they were asked about can be other by then.
 * `basis` is all of that: whoever declares then looks at what is there now,
 * and declares again.
 */
export const stillSo = (basis: (held: Held) => unknown, was: Held, why: 'counts-changed' | 'corrections-changed' = 'counts-changed'): ((held: Held) => void) => {
  const before = basis(was)
  return (held) => {
    if (!isSame(before, basis(held))) throw new NotDone(why)
  }
}
