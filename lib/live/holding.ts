import { and, asc, desc, eq, getTableColumns, inArray, sql } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import type { Filled } from '../blanks.ts'
import type { Did } from '../changes.ts'
import { db, type Transaction } from '../db.ts'
import { isToCome } from '../kinds.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import type { Meeting } from '../meetings.ts'
import { approveWith, isApproved, type TheirRecord } from '../minutes/approving.ts'
import { keyOf } from '../minutes/correcting.ts'
import { putIn, settledRights, type WorkedOut } from '../minutes/in-record.ts'
import type { SinceSent } from '../minutes/kinds.ts'
import { notBeingApproved, noteSince, turnedDown, type OfRecord } from '../minutes/since-sent.ts'
import { NotDone } from '../not-done.ts'
import { withTimes } from '../referrals/said.ts'
import { may, type Action, type Who } from '../rights.ts'
import { isSame } from '../same.ts'
import { attendees, ballotCounts, ballots, ballotTurns, candidates, changes, elections, files, hands, items, meetings, motions, sealedBallots, sections, undoes, votes } from '../schema.ts'
import type { Site } from '../site.ts'
import type { Doing } from './doing.ts'
import { type Ballot, type BallotCount, type BallotTurn, type Held } from './held.ts'
import type { Before, Correction, RecordBefore, RollAnswer, RowsBefore } from './kinds.ts'
import { isRepeated, type Pressed } from './pressed.ts'
import { asItMust, type DeedName } from './needs.ts'
import { changedIn, merged } from './rows.ts'

/**
 * A meeting that is being held, in the database. Whatever is done at one goes
 * through `hold`: it holds the meeting's row, so that two who press at once come
 * one after the other; looks whether what `needs.ts` asks for that deed is so;
 * has one of `doing.ts` say how everything is then; and writes the rows that
 * are other, and how they were, for as long as that can be taken back.
 */

type Row = Record<string, unknown>

/** All there is of one while it is held, with its row locked where something is about to be done. */
export const heldIn = async (tx: Transaction, meeting: Meeting): Promise<Held> => {
  const { tenant, code } = meeting
  const of = (table: typeof sections | typeof items | typeof attendees | typeof motions | typeof hands | typeof elections | typeof candidates | typeof ballots) => and(eq(table.tenant, tenant), eq(table.meeting, code))
  const itsSections = await tx.select().from(sections).where(of(sections)).orderBy(asc(sections.position))
  const itsItems = await tx.select().from(items).where(of(items)).orderBy(asc(items.position))
  const people = await tx.select().from(attendees).where(of(attendees)).orderBy(sql`lower(${attendees.name}) nulls last`, asc(attendees.id))
  const itsMotions = await tx.select().from(motions).where(of(motions)).orderBy(asc(motions.nth))
  const answers = itsMotions.some(({ method }) => method === 'roll-call')
    ? await tx.select({ motion: votes.motion, person: votes.person, answer: votes.answer }).from(votes).where(and(eq(votes.tenant, tenant), inArray(votes.motion, itsMotions.map(({ id }) => id))))
    : []
  const up = await tx.select().from(hands).where(of(hands)).orderBy(asc(hands.raisedAt), asc(hands.account))
  const read = itsItems.length > 0 ? await tx.select({ id: files.id, item: files.item }).from(files).where(and(eq(files.tenant, tenant), inArray(files.item, itsItems.map(({ id }) => id)))) : []
  const elected = itsItems.some(({ kind }) => kind === 'election') ? await tx.select().from(elections).where(of(elections)).orderBy(asc(elections.id)) : []
  const standing = elected.length > 0 ? await tx.select().from(candidates).where(of(candidates)).orderBy(asc(candidates.nth), asc(candidates.id)) : []
  const itsBallots = await tx.select().from(ballots).where(of(ballots)).orderBy(asc(ballots.openedAt), asc(ballots.id))
  const [turns, counts] = [await turnsOf(tx, tenant, itsBallots.map(({ id }) => id)), await countsOf(tx, tenant, itsBallots.filter(isCounted).map(({ id }) => id))]
  return { meeting, sections: itsSections, items: itsItems, attendees: people, motions: itsMotions, votes: answers, hands: up, elections: elected, candidates: standing, ballots: itsBallots, turns, counts, files: read }
}

/** Nobody has the count of a ballot that is open, whoever they are. */
const isCounted = ({ state }: Ballot): boolean => state === 'closed' || state === 'declared'
export const turnsOf = async (tx: Transaction, tenant: string, those: readonly string[]): Promise<BallotTurn[]> =>
  those.length === 0
    ? []
    : tx
        .select({ ballot: ballotTurns.ballot, person: ballotTurns.person, how: ballotTurns.how })
        .from(ballotTurns)
        .where(and(eq(ballotTurns.tenant, tenant), inArray(ballotTurns.ballot, [...those])))
        .orderBy(asc(ballotTurns.person))
export const countsOf = async (tx: Transaction, tenant: string, those: readonly string[]): Promise<BallotCount[]> =>
  those.length === 0
    ? []
    : tx
        .select({ ballot: ballotCounts.ballot, choice: ballotCounts.choice, name: ballotCounts.name, votes: ballotCounts.votes })
        .from(ballotCounts)
        .where(and(eq(ballotCounts.tenant, tenant), inArray(ballotCounts.ballot, [...those])))
        .orderBy(asc(ballotCounts.choice))

/** The same to read, all as it was at one moment. */
export const heldAt = async (tenant: string, code: string): Promise<Held | undefined> =>
  (await db()).transaction(
    async (tx) => {
      const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
      return meeting && heldIn(tx, meeting)
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' }
  )

/** Where something was moved to on the agenda stays: a row that goes leaves the rest in order, whatever numbers they have. */
const KEPT: ReadonlySet<string> = new Set(['position', 'revision'])

/** What is other between two lists of rows: those that are new, those with other columns, and those that went. */
const between = <Its extends { id: string }>(was: readonly Its[], is: readonly Its[]) => {
  const before = new Map(was.map((row) => [row.id, row]))
  const now = new Set(is.map(({ id }) => id))
  return {
    added: is.filter(({ id }) => !before.has(id)),
    changed: is.flatMap((row) => {
      const old = before.get(row.id)
      const which = old && old !== row ? changedIn(old, row) : []
      return which.length > 0 ? [{ row, old: old!, which }] : []
    }),
    gone: was.filter(({ id }) => !now.has(id)),
  }
}
type Between<Its extends { id: string }> = ReturnType<typeof between<Its>>

const picked = (row: Row, which: readonly string[]): Row => Object.fromEntries(which.map((name) => [name, row[name]]))
const rowsBefore = <Its extends { id: string }>({ added, changed, gone }: Between<Its>): RowsBefore => ({
  ...Object.fromEntries(added.map(({ id }) => [id, null])),
  ...Object.fromEntries(changed.map(({ row, old, which }) => [row.id, picked(old as Row, which.filter((name) => !KEPT.has(name)))])),
  ...Object.fromEntries(gone.map((row) => [row.id, row as Row])),
})

const answersIn = ({ votes: all }: Pick<Held, 'votes'>) => {
  const by = new Map<string, Record<string, RollAnswer>>()
  for (const { motion, person, answer } of all) by.set(motion, { ...by.get(motion), [person]: answer })
  return by
}

/** What everything that is other was before. */
export const beforeOf = (was: Held, is: Held): Before => {
  const own = changedIn(was.meeting, is.meeting).filter((name) => !KEPT.has(name))
  const [all, now] = [answersIn(was), answersIn(is)]
  const others = [...new Set([...all.keys(), ...now.keys()])].filter((motion) => !isSame(all.get(motion) ?? {}, now.get(motion) ?? {}))
  return {
    ...(own.length > 0 ? { meeting: picked(was.meeting, own) } : {}),
    items: rowsBefore(between(was.items, is.items)),
    motions: rowsBefore(between(was.motions, is.motions)),
    elections: rowsBefore(between(was.elections, is.elections)),
    candidates: rowsBefore(between(was.candidates, is.candidates)),
    ballots: rowsBefore(between(was.ballots, is.ballots)),
    votes: Object.fromEntries(others.map((motion) => [motion, all.get(motion) ?? {}])),
  }
}

/** The votes that are others by now, as they were. */
const votesBefore = (was: Pick<Held, 'counts'>, is: Pick<Held, 'counts'>): Record<string, number | null> => {
  const before = new Map(was.counts.map((one) => [keyOf(one), one.votes]))
  return Object.fromEntries(is.counts.flatMap((one) => (before.get(keyOf(one)) === one.votes ? [] : [[keyOf(one), before.get(keyOf(one)) ?? null]])))
}
export const recordBefore = (was: Held, is: Held): RecordBefore => ({ ...beforeOf(was, is), attendees: rowsBefore(between(was.attendees, is.attendees)), counts: votesBefore(was, is) })

/** A row as it was kept, with its times as times again. */
const revived = (table: PgTable, row: Row): Row => {
  const columns = getTableColumns(table) as Record<string, PgColumn>
  return Object.fromEntries(Object.entries(row).map(([name, value]) => [name, typeof value === 'string' && columns[name]?.dataType === 'date' ? new Date(value) : value]))
}
const restored = <Its extends { id: string }>(table: PgTable, rows: readonly Its[], before: RowsBefore = {}): Its[] => {
  const back = rows.flatMap((row) => {
    const was = before[row.id]
    return was === undefined ? [row] : was === null ? [] : [{ ...row, ...revived(table, was) }]
  })
  const there = new Set(rows.map(({ id }) => id))
  return [...back, ...Object.entries(before).flatMap(([id, was]) => (was && !there.has(id) ? [revived(table, was) as Its] : []))]
}

/** The document that was added to a motion in the meantime stays with it. */
const withDocuments = <Its extends { id: string; filled: Filled | null }>(back: readonly Its[], now: readonly Its[]): Its[] =>
  back.map((row) => {
    const document = now.find(({ id }) => id === row.id)?.filled?.document
    return document?.file && row.filled?.document && !row.filled.document.file ? { ...row, filled: { ...row.filled, document } } : row
  })

/**
 * Everything as it was before something was done, but for what has nothing to
 * do with that. What somebody wrote in the meantime about an item that goes
 * with it is written down where the meeting is again.
 */
export const takenBack = (held: Held, before: RecordBefore): Held => {
  const meeting = { ...held.meeting, ...revived(meetings, before.meeting ?? {}) } as Meeting
  const back = withDocuments(restored(items, held.items, before.items), held.items)
  const lost = held.items.filter(({ id, notes }) => notes && !back.some((one) => one.id === id)).map(({ notes }) => notes!)
  const to = meeting.step?.startsWith('item:') ? meeting.step.slice(5) : undefined
  const at = back.find(({ id }) => id === to) ?? back.findLast(({ state }) => state === 'on')
  const motionsBack = withDocuments(restored(motions, held.motions, before.motions), held.motions)
  const others = Object.entries(before.votes ?? {})
  return {
    ...held,
    meeting,
    items: lost.length === 0 || !at ? back : back.map((row) => (row.id === at.id ? { ...row, notes: [row.notes, ...lost].filter(Boolean).join('\n\n') } : row)),
    motions: motionsBack,
    ...(before.attendees ? { attendees: restored(attendees, held.attendees, before.attendees) } : {}),
    ...(before.counts ? { counts: held.counts.flatMap((one) => (before.counts![keyOf(one)] === null ? [] : [{ ...one, votes: before.counts![keyOf(one)] ?? one.votes }])) } : {}),
    elections: restored(elections, held.elections, before.elections),
    candidates: restored(candidates, held.candidates, before.candidates),
    ballots: restored(ballots, held.ballots, before.ballots),
    votes: [
      ...held.votes.filter(({ motion }) => !others.some(([which]) => which === motion)),
      ...others.flatMap(([motion, answers]) => (motionsBack.some(({ id }) => id === motion) ? Object.entries(answers).map(([person, answer]) => ({ motion, person, answer })) : [])),
    ],
  }
}

type SaidOf = readonly Correction[]
/** The record of a meeting without what the one that approves its minutes turned down, of what was put right in it since everybody was sent them. */
export const withoutTurnedDown = (record: Held, corrections: SaidOf, sinceSent: SinceSent | null | undefined): Held => turnedDown(corrections, sinceSent).reduce(takenBack, record)
/** The record as everybody was sent it: without anything that was put right in it since. */
export const asSent = (record: Held, sinceSent: SinceSent | null | undefined): Held =>
  Object.values(sinceSent ?? {})
    .sort((one, other) => (one.at < other.at ? 1 : -1))
    .reduce((now, { before }) => takenBack(now, before), record)

/** Write the rows that are other, with the meeting's next `revision`. */
const write = async (tx: Transaction, was: Held, is: Held): Promise<boolean> => {
  const { tenant, code, revision } = was.meeting
  const own = changedIn(was.meeting, is.meeting)
  const all = {
    items: between(was.items, is.items),
    motions: between(was.motions, is.motions),
    attendees: between(was.attendees, is.attendees),
    sections: between(was.sections, is.sections),
    elections: between(was.elections, is.elections),
    candidates: between(was.candidates, is.candidates),
    ballots: between(was.ballots, is.ballots),
  }
  const update = async (table: typeof items | typeof motions | typeof attendees | typeof sections | typeof elections | typeof candidates | typeof ballots, { changed }: { changed: readonly { row: { id: string }; which: readonly string[] }[] }) => {
    for (const { row, which } of changed) await tx.update(table).set(picked(row as Row, which)).where(and(eq(table.tenant, tenant), eq(table.id, row.id)))
  }
  if (all.attendees.added.length > 0) await tx.insert(attendees).values(all.attendees.added)
  if (all.items.added.length > 0) await tx.insert(items).values(all.items.added)
  if (all.motions.added.length > 0) await tx.insert(motions).values(all.motions.added)
  if (all.elections.added.length > 0) await tx.insert(elections).values(all.elections.added)
  if (all.candidates.added.length > 0) await tx.insert(candidates).values(all.candidates.added)
  if (all.ballots.added.length > 0) await tx.insert(ballots).values(all.ballots.added)
  await update(sections, all.sections)
  await update(items, all.items)
  await update(attendees, all.attendees)
  await update(motions, all.motions)
  await update(elections, all.elections)
  await update(candidates, all.candidates)
  await update(ballots, all.ballots)
  if (all.candidates.gone.length > 0) await tx.delete(candidates).where(and(eq(candidates.tenant, tenant), inArray(candidates.id, all.candidates.gone.map(({ id }) => id))))
  if (all.motions.gone.length > 0) await tx.delete(motions).where(and(eq(motions.tenant, tenant), inArray(motions.id, all.motions.gone.map(({ id }) => id))))
  if (all.attendees.gone.length > 0) await tx.delete(attendees).where(and(eq(attendees.tenant, tenant), inArray(attendees.id, all.attendees.gone.map(({ id }) => id))))
  if (all.items.gone.length > 0) await tx.delete(items).where(and(eq(items.tenant, tenant), inArray(items.id, all.items.gone.map(({ id }) => id))))

  const [answered, answers] = [answersIn(was), answersIn(is)]
  let isOther = own.length > 0 || Object.values(all).some(({ added, changed, gone }) => added.length + changed.length + gone.length > 0)
  for (const motion of new Set([...answered.keys(), ...answers.keys()])) {
    const [old, now] = [answered.get(motion) ?? {}, answers.get(motion) ?? {}]
    if (isSame(old, now) || !is.motions.some(({ id }) => id === motion)) continue
    isOther = true
    const gone = Object.keys(old).filter((person) => !now[person])
    if (gone.length > 0) await tx.delete(votes).where(and(eq(votes.tenant, tenant), eq(votes.motion, motion), inArray(votes.person, gone)))
    for (const [person, answer] of Object.entries(now)) {
      if (old[person] !== answer) await tx.insert(votes).values({ tenant, motion, person, answer }).onConflictDoUpdate({ target: [votes.tenant, votes.motion, votes.person], set: { answer } })
    }
  }

  const isIts = ({ ballot, choice }: Pick<BallotCount, 'ballot' | 'choice'>) => and(eq(ballotCounts.tenant, tenant), eq(ballotCounts.ballot, ballot), eq(ballotCounts.choice, choice))
  for (const one of was.counts) {
    const now = is.counts.find((other) => keyOf(other) === keyOf(one))
    if (now?.votes === one.votes) continue
    isOther = true
    if (now) await tx.update(ballotCounts).set({ votes: now.votes }).where(isIts(one))
    else await tx.delete(ballotCounts).where(isIts(one))
  }
  const counted = is.counts.filter((one) => !was.counts.some((other) => keyOf(other) === keyOf(one)))
  if (counted.length > 0) await tx.insert(ballotCounts).values(counted.map((one) => ({ tenant, ...one })))
  isOther ||= counted.length > 0

  const nameOf = ({ account, kind }: { account: string; kind: string }) => `${kind}:${account}`
  const [up, raised] = [new Set(was.hands.map(nameOf)), new Set(is.hands.map(nameOf))]
  for (const hand of was.hands) if (!raised.has(nameOf(hand))) await tx.delete(hands).where(and(eq(hands.tenant, tenant), eq(hands.meeting, code), eq(hands.account, hand.account), eq(hands.kind, hand.kind)))
  const more = is.hands.filter((hand) => !up.has(nameOf(hand)))
  if (more.length > 0) await tx.insert(hands).values(more)
  isOther ||= more.length > 0 || is.hands.length !== was.hands.length

  if (isOther) await tx.update(meetings).set({ ...picked(is.meeting, own), revision: revision + 1 }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
  return isOther
}

/** What a committee is asked says when somebody said something of it: see `referrals/said.ts`. */
const withWhen = (was: Held, is: Held, now: Date): Held => (is.items === was.items ? is : { ...is, items: withTimes(was.items, is.items, now) })

/** The ballots from home that nobody opened, once there is no meeting for them. */
export const forgetSealed = async (tx: Transaction, tenant: string, code: string): Promise<void> =>
  void (await tx.delete(sealedBallots).where(and(eq(sealedBallots.tenant, tenant), inArray(sealedBallots.item, tx.select({ id: items.id }).from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code)))))))

/** The record of a meeting that was put right by the approval of its minutes at another. */
export interface PutRight {
  was: Held
  is: Held
}
/** The record of another meeting, for as long as this one holds its row. What is put right in it is added to `all`. */
const theirRecord = (tx: Transaction, { worked, ...doing }: Doing & Pick<Asked, 'worked'>, all: PutRight[] = []): TheirRecord => ({
  putRight: async (meeting, corrections, sinceSent) => {
    if (settledRights(corrections).length + turnedDown(corrections, sinceSent).length === 0 && !worked) return undefined
    // What comes of it is worked out before, as the documents are asked for that.
    if (!worked) throw new NotDone('corrections-changed')
    const was = await heldIn(tx, meeting)
    const is = withWhen(was, putIn(withoutTurnedDown(was, corrections, sinceSent), worked, doing), doing.now)
    if (!(await write(tx, was, is))) return undefined
    all.push({ was, is })
    return recordBefore(was, is)
  },
  putBack: async (meeting, before) => {
    const is = await heldIn(tx, meeting)
    await write(tx, is, takenBack(is, before))
  },
})

/** How long after it was adjourned somebody can still take that back. */
export const LAST_WORD_MS = 60 * 60 * 1000

interface Asked {
  /** What is done, and to which motion, item, or ballot, by its id: what has to be so for it is in `needs.ts`. */
  deed: DeedName
  about?: string
  now?: Date
  locale: string
  /** Which press it was: one that was done already is not done again. */
  pressed?: Pressed
  /** What is known by now of the rest: whether something is on the table since the last meeting. */
  onTable?: boolean
  /** What the record of another meeting is put right with, as its minutes are approved, and what comes of that. */
  worked?: WorkedOut
}

const lockedFor = async (tx: Transaction, { tenant }: Site, code: string, who: Who, action: Action, now: Date): Promise<Held> => {
  const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
  if (!meeting) throw new NotDone('gone')
  const held = await heldIn(tx, meeting)
  const asked = { now, isExpected: held.attendees.some(({ account }) => account === who.sub) }
  if (!may('see', who, meeting, asked)) throw new NotDone('gone')
  if (!may(action, who, meeting, asked)) {
    if (!may(action, who, { ...meeting, state: 'inSession' }, asked)) throw new NotDone('not-yours')
    throw new NotDone(isToCome(meeting.state) ? 'too-early' : 'over')
  }
  // Somebody who was elected without being there can say so whenever they hear of it.
  if (action !== 'take-office' && meeting.state === 'adjourned' && (await isApproved(tx, tenant, code))) throw new NotDone('minutes-approved')
  return held
}

/** What else is read and written with it, in the same transaction, once the rows are there: a ballot has some that are no business of anything else. */
export type Besides = (tx: Transaction, is: Held, theirs: readonly PutRight[]) => Promise<void>

/** Do something in one transaction, unless the same press did it before: then everything is as it is by now, for whoever goes on from there. */
const oncePressed = async ({ tenant }: Site, code: string, pressed: Pressed | undefined, what: (tx: Transaction) => Promise<Held>): Promise<Held> => {
  const held = await (await db()).transaction(async (tx) => {
    if (!pressed || pressed.isDone) return what(tx)
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    if (!meeting) throw new NotDone('gone')
    return (await isRepeated(tx, meeting, pressed)) ? heldIn(tx, meeting) : what(tx)
  })
  // Whatever else belongs to it is done as well.
  if (pressed) pressed.isDone = true
  return held
}

/**
 * Do something at a meeting. `undo` is what that is called where it can be
 * taken back, and `did` what everybody reads of it afterwards. Gives back how
 * everything is then. Throws `NotDone`.
 */
export const hold = async (
  site: Site,
  code: string,
  who: Who,
  action: 'keep' | 'join' | 'nominate' | 'take-office' | 'reopen' | 'write-minutes',
  { deed, about, undo, did, pressed, worked, now = new Date(), ...asked }: Asked & { undo?: string; did?: Did },
  how: (held: Held, doing: Doing) => Held,
  besides?: Besides
): Promise<Held> =>
  oncePressed(site, code, pressed, async (tx) => {
    const was = await lockedFor(tx, site, code, who, action, now)
    asItMust(was, deed, about)
    const doing: Doing = { by: who.sub, now, ...asked }
    const is = withWhen(was, how(was, doing), now)
    const { tenant, revision } = was.meeting
    if (!(await write(tx, was, is))) {
      if (!besides) return was
      // What is besides can be other all the same, as the numbers of a count are, or whose turn it is on another device.
      await besides(tx, is, [])
      await tx.update(meetings).set({ revision: revision + 1 }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
      if (did) await tx.insert(changes).values({ tenant, meeting: code, revision: revision + 1, by: who.sub, what: did.what, detail: did.detail as Record<string, unknown> })
      return { ...is, meeting: { ...is.meeting, revision: revision + 1 } }
    }
    const theirs: PutRight[] = []
    const records = await approveWith(tx, was, is, now, theirRecord(tx, { ...doing, ...(worked ? { worked } : {}) }, theirs))
    await besides?.(tx, is, theirs)
    if (undo) await tx.insert(undoes).values({ tenant, meeting: code, revision: revision + 1, by: who.sub, what: undo, before: { ...beforeOf(was, is), ...(Object.keys(records).length > 0 ? { records } : {}) } })
    if (did) await tx.insert(changes).values({ tenant, meeting: code, revision: revision + 1, by: who.sub, what: did.what, detail: did.detail as Record<string, unknown> })
    return { ...is, meeting: { ...is.meeting, revision: revision + 1 } }
  })

/** The last that can be taken back, and what it was. */
export const lastDone = async (tenant: string, code: string): Promise<{ what: string; revision: number } | undefined> =>
  (await (await db()).select({ what: undoes.what, revision: undoes.revision }).from(undoes).where(and(eq(undoes.tenant, tenant), eq(undoes.meeting, code))).orderBy(desc(undoes.revision)).limit(1))[0]

/** Take the last back: `revision` is which that was as they looked, so that two who press at once don't take back two things. */
export const undo = async (site: Site, code: string, who: Who, revision: number, { now = new Date(), pressed }: { now?: Date; pressed?: Pressed } = {}): Promise<Held> =>
  oncePressed(site, code, pressed, async (tx) => {
    const { tenant } = site
    const [meeting] = await tx.select({ state: meetings.state, adjournedAt: meetings.adjournedAt }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    const isJustOver = meeting?.state === 'adjourned' && meeting.adjournedAt !== null && now.getTime() - meeting.adjournedAt.getTime() < LAST_WORD_MS
    const was = await lockedFor(tx, site, code, who, isJustOver ? 'reopen' : 'keep', now)
    const [last] = await tx.select().from(undoes).where(and(eq(undoes.tenant, tenant), eq(undoes.meeting, code))).orderBy(desc(undoes.revision)).limit(1)
    if (!last || last.revision !== revision) throw new NotDone('nothing-done')
    asItMust(was, 'undo')
    const is = takenBack(was, last.before)
    await write(tx, was, is)
    await approveWith(tx, was, is, now, theirRecord(tx, { by: who.sub, now, locale: DEFAULT_LANGUAGE }), last.before.records)
    await tx.delete(undoes).where(and(eq(undoes.tenant, tenant), eq(undoes.meeting, code), eq(undoes.revision, revision)))
    return { ...is, meeting: { ...is.meeting, revision: was.meeting.revision + 1 } }
  })

interface Typed {
  from: string
  to: string
}
const takeWords = async (site: Site, code: string, who: Who, item: string, { from, to }: Typed, { field, action, of }: { field: 'notes' | 'summary'; action: Action; /** What of the record it is. */ of?: OfRecord }): Promise<string> =>
  (await db()).transaction(async (tx) => {
    const { tenant } = site
    const now = new Date()
    const held = await lockedFor(tx, site, code, who, action, now)
    const was = held.items.find(({ id }) => id === item)
    if (!was) throw new NotDone('gone')
    if (of) await notBeingApproved(tx, held.meeting)
    const words = merged(from, to, was[field] ?? '')
    if (words === (was[field] ?? '')) return words
    await tx.update(items).set({ [field]: words || null }).where(and(eq(items.tenant, tenant), eq(items.id, item)))
    if (of) await noteSince(tx, held.meeting, of, { items: { [item]: { [field]: was[field] } } }, ({ items: before }) => (before?.[item]?.[field] ?? '') !== words, { by: who.sub, why: null, now })
    return words
  })
/**
 * Write down what somebody typed about an item. It is nothing anybody else sees
 * at the meeting, so nothing is told of it; and where somebody else wrote in it
 * since `from`, both are kept. Gives back all that is there.
 */
export const takeNotes = (site: Site, code: string, who: Who, item: string, typed: Typed): Promise<string> => takeWords(site, code, who, item, typed, { field: 'notes', action: 'keep' })
/** The same of what the minutes say of it, once the meeting is over. */
export const takeSummary = (site: Site, code: string, who: Who, item: string, typed: Typed): Promise<string> => takeWords(site, code, who, item, typed, { field: 'summary', action: 'write-minutes', of: `summary:${item}` })
