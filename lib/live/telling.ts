import { and, asc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm'
import { decidesAmendments, recordVote, meetingToldOf } from '../amendments.ts'
import { CouldNotAsk, SaidNo } from '../asking.ts'
import { isPreview } from '../config.ts'
import { db } from '../db.ts'
import { logError } from '../log.ts'
import { timeZoneOf, type Item, type Meeting } from '../meetings.ts'
import { items, meetings, motions, votesTold } from '../schema.ts'
import { isSame } from '../same.ts'
import type { Site } from '../site.ts'
import { wallAt } from '../times.ts'
import { couldVote, type Held, type HeldMotion } from './held.ts'
import { heldAt } from './holding.ts'
import type { ToldOfVote } from './kinds.ts'

/**
 * What the members decided about a change to the documents is told to procedure
 * as soon as it is decided, while everybody is still there: where the draft is
 * another by then, they can still vote again. It is told once for each vote,
 * and again with a higher number where that was put right, or undone: then there
 * was none.
 */

type Counted = ToldOfVote['vote']

/** What is to be told of a motion, if anything: how it was counted, by which words. */
export const voteOf = ({ meeting, voters }: { meeting: Pick<Meeting, 'body'>; voters: number }, item: Pick<Item, 'kind' | 'draft'> | undefined, motion: Pick<HeldMotion, 'isItems' | 'state' | 'outcome' | 'for' | 'against' | 'abstained' | 'takingPart' | 'version'>): Counted | undefined => {
  if (item?.kind !== 'amendment' || !item.draft || !motion.isItems || !decidesAmendments(meeting.body)) return undefined
  const { state, outcome, for: inFavor, against, version, takingPart } = motion
  // One that enough voted for before it could count is written down there as well.
  if (state !== 'decided' || (outcome !== 'adopted' && outcome !== 'lost' && outcome !== 'not-yet') || inFavor === null || against === null || !version) return undefined
  // Whoever was there and voted neither way abstained.
  const abstained = Math.max(motion.abstained ?? 0, (takingPart ?? 0) - inFavor - against)
  return { version, inFavor, against, abstained, entitled: Math.max(voters, inFavor + against + abstained) }
}

interface Told {
  draft: string
  told: ToldOfVote
}
export const votesToldAt = async (tenant: string, code: string): Promise<Told[]> => (await db()).select({ draft: votesTold.draft, told: votesTold.told }).from(votesTold).where(and(eq(votesTold.tenant, tenant), eq(votesTold.meeting, code)))

/** Write down what is known of telling it, where nobody told it anything newer meanwhile; and with that the pages that are open are drawn anew. */
const noted = async ({ tenant, code }: Meeting, { draft, item, motion }: Pick<Vote, 'draft' | 'item' | 'motion'>, told: ToldOfVote, was: number): Promise<boolean> =>
  (await db()).transaction(async (tx) => {
    await tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    const [row] = await tx.select({ told: votesTold.told }).from(votesTold).where(and(eq(votesTold.tenant, tenant), eq(votesTold.meeting, code), eq(votesTold.draft, draft)))
    if ((row?.told.revision ?? 0) !== was) return false
    await tx.insert(votesTold).values({ tenant, meeting: code, draft, told }).onConflictDoUpdate({ target: [votesTold.tenant, votesTold.meeting, votesTold.draft], set: { told } })
    // The one it is of has it beside it, and no other has anything of it any more.
    if (item) await tx.update(motions).set({ procedure: null }).where(and(eq(motions.tenant, tenant), eq(motions.item, item.id), isNotNull(motions.procedure), ...(motion ? [ne(motions.id, motion.id)] : [])))
    if (motion) await tx.update(motions).set({ procedure: told }).where(and(eq(motions.tenant, tenant), eq(motions.id, motion.id)))
    if (told.isTold) await tx.update(meetings).set({ revision: sql`${meetings.revision} + 1` }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
    return true
  })

/** How it stands with one draft at a meeting: how they voted on it, if they did, and what was told of that. */
interface Vote {
  draft: string
  item: Item | undefined
  /** The last motion on it that something came of. */
  motion: HeldMotion | undefined
  vote: Counted | undefined
  last: ToldOfVote | undefined
}
const votesOf = (held: Held, all: readonly Told[]): Vote[] => {
  const { meeting } = held
  const voters = couldVote(held)
  const drafts = new Set([...all.map(({ draft }) => draft), ...held.items.flatMap(({ kind, draft }) => (kind === 'amendment' && draft ? [draft] : []))])
  return [...drafts].map((draft) => {
    const those = held.items.filter((one) => one.kind === 'amendment' && one.draft === draft)
    const voted = held.motions.flatMap((motion) => {
      const item = those.find(({ id }) => id === motion.item)
      const vote = voteOf({ meeting, voters }, item, motion)
      return vote ? [{ item, motion, vote }] : []
    })
    return { draft, item: those.at(-1), motion: undefined, vote: undefined, ...voted.at(-1), last: all.find((one) => one.draft === draft)?.told }
  })
}

/** The other meetings that voted on the same draft: which of their votes counts is asked again, by telling each as it was. */
const votedElsewhere = async ({ tenant, code }: Meeting, draft: string): Promise<string[]> => {
  const rows = await (await db())
    .update(votesTold)
    .set({ told: sql`${votesTold.told} || '{"isTold": false}'` })
    .where(and(eq(votesTold.tenant, tenant), eq(votesTold.draft, draft), ne(votesTold.meeting, code), sql`${votesTold.told}->>'isTold' = 'true'`, sql`not ${votesTold.told} ?| array['refused', 'isTakenBack']`))
    .returning({ meeting: votesTold.meeting })
  return rows.map(({ meeting }) => meeting)
}

const NONE = { inFavor: 0, against: 0, abstained: 0, entitled: 0 }

/** Tell procedure of every vote of a meeting that it has yet to hear of, and of each that was none after all. Whatever can't be told now is told the next time somebody looks. */
export const tellVotes = async (site: Site, code: string): Promise<void> => {
  const { tenant } = site
  if (isPreview()) return
  // Next to always there is nothing, and one look says so.
  const [any] = await (await db()).select({ id: items.id }).from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), eq(items.kind, 'amendment'))).limit(1)
  const all = await votesToldAt(tenant, code)
  const held = any || all.length > 0 ? await heldAt(tenant, code) : undefined
  if (!held || held.meeting.preview) return
  const { meeting } = held
  const others: string[] = []
  for (const one of votesOf(held, all)) {
    const { draft, vote, last } = one
    const isSaid = last !== undefined && Boolean(last.isTakenBack) === (vote === undefined) && (vote === undefined || isSame(last.vote, vote))
    if (isSaid ? last.isTold : !vote && !last) continue
    // One vote is one draft at one meeting, however often it was put to it.
    const was = last?.revision ?? 0
    const revision = isSaid ? was : was + 1
    const now = vote ?? last!.vote
    const told = { revision, vote: now, ...(vote ? {} : { isTakenBack: true as const }) }
    if (revision !== was && !(await noted(meeting, one, { ...told, isTold: false }, was))) continue
    const heldOn = wallAt(meeting.startedAt ?? meeting.startsAt, (await timeZoneOf(tenant)) ?? 'UTC').day
    try {
      const { taken, revision: known, counts, ready, missing, instead } = await recordVote(site, draft, { ...now, ...(vote ? {} : { ...NONE, taken: false }), revision, body: meeting.body, heldOn, meeting: meetingToldOf(meeting), minutes: `${site.url}/${code}/minutes` })
      // They had something newer of it: that there was none. It is told as newer than that the next time.
      if (vote && !taken) await noted(meeting, one, { ...told, revision: Math.max(known, revision), isTakenBack: true, isTold: true }, revision)
      else await noted(meeting, one, { ...told, isTold: true, ...(vote ? { counts, ready, missing, ...(instead ? { instead } : {}) } : {}) }, revision)
      if (!isSaid) others.push(...(await votedElsewhere(meeting, draft)))
    } catch (error) {
      if (error instanceof SaidNo) await noted(meeting, one, { ...told, isTold: true, refused: error.reason }, revision)
      // It could not be reached. Nothing is lost by that: see above.
      else if (error instanceof CouldNotAsk) logError('[meetings] procedure could not be told of a vote', error)
      else throw error
    }
  }
  // What was said of theirs can be otherwise by this one.
  for (const other of new Set(others)) await tellVotes(site, other)
}

/** Which items procedure still has a vote on that was taken back here, as it is in force already, or there is no stopping it. Nothing from here changes that. */
export const standsThere = async (tenant: string, code: string): Promise<string[]> => {
  const those = (await votesToldAt(tenant, code)).filter(({ told }) => told.isTakenBack && told.refused === 'Finished').map(({ draft }) => draft)
  if (those.length === 0) return []
  const rows = await (await db()).select({ id: items.id }).from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), eq(items.kind, 'amendment'), inArray(items.draft, those))).orderBy(asc(items.position))
  return rows.map(({ id }) => id)
}
