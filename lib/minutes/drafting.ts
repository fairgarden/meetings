import { createHash } from 'node:crypto'
import { inSections } from '../agenda-order.ts'
import { BLANK, NOT_COUNTED } from '../ballots/kinds.ts'
import type { Filled } from '../blanks.ts'
import type { Around } from '../in-words.ts'
import { isTalk, purposeOf, type Effect } from '../kinds.ts'
import { candidatesOf, countOfElection, elected, seatsLeft } from '../live/electing.ts'
import { isBecause, withWhatCame } from '../live/kinds.ts'
import { answersTo, isMain, quorumOf, type Ballot, type Held, type HeldMotion } from '../live/held.ts'
import type { Attendee, File, Item } from '../meetings.ts'
import { isDay } from '../times.ts'
import { rulesOf, type MotionKind } from '../order/motions.ts'
import type { Called, Cast, End, Entry, Minutes, Officer, Round, Said, SaidElection, SaidMinutes, SaidMotion, Somebody } from './kinds.ts'

/**
 * The minutes of a meeting, made from what was written down at it: what was
 * done, and not what was said. Which motions are in them is the book's to say
 * (`order/motions.ts`), unless whoever writes them has it otherwise. They name
 * whoever chaired, kept them, reported, moved, stood, was elected, or answered
 * as the roll was called, and nobody else: who seconded something, who was
 * excused, and why, is not in them.
 *
 * It reads and writes nothing by itself.
 */

export interface AroundMinutes {
  timeZone: string
  /** When each meeting was whose minutes were up. */
  dates: Around['dates']
  files: readonly File[]
  /** The documents have the minutes say who was there. */
  listNames: boolean
  next: { startsAt: Date; place: string | null } | null
  /** What each motion of the last meeting was about, for what was put right about it. */
  titles?: ReadonlyMap<string, string>
}

/** What is done to a motion is said with that, as what became of it. */
const SAID_WITH_IT: ReadonlySet<MotionKind> = new Set(['amend', 'refer', 'postpone', 'postpone-indefinitely', 'table'])
/** What takes something from before the meeting, and with it whatever it is about. */
const DISPOSES: ReadonlySet<MotionKind> = new Set(['refer', 'postpone', 'postpone-indefinitely', 'table', 'object-to-considering'])

/** Whether the book has it in the minutes. */
export const byTheBook = ({ kind, state, outcome, recommends }: Pick<HeldMotion, 'kind' | 'state' | 'outcome'> & Partial<Pick<HeldMotion, 'recommends'>>): boolean => {
  if (state !== 'decided' || outcome === null) return false
  // That a committee has longer for something is about nothing else that is in them.
  if (kind === 'refer' && recommends) return outcome === 'adopted'
  if (SAID_WITH_IT.has(kind)) return false
  // When it was over says that already.
  if (kind === 'adjourn') return false
  // That nobody would have it is said with what it was about.
  if (kind === 'object-to-considering') return outcome === 'adopted'
  const { minutes } = rulesOf(kind)
  return minutes === 'always' || (minutes === 'adopted' && outcome === 'adopted')
}
export const isIn = (motion: Pick<HeldMotion, 'kind' | 'state' | 'outcome' | 'inMinutes'> & Partial<Pick<HeldMotion, 'recommends'>>): boolean => (motion.outcome === null ? false : (motion.inMinutes ?? byTheBook(motion)))

/** Without whose accounts they are. */
const withoutAccounts = (effect: Effect | null): Effect | null => {
  if (!effect) return null
  const { names: _names, others: _others, ...its } = effect
  return { ...its, who: [] }
}
const namesAlone = (filled: Filled | null): Filled | null => filled && { ...filled, blanks: filled.blanks.map((blank) => (blank.is && 'person' in blank.is ? { ...blank, is: { ...blank.is, account: null } } : blank)) }
export const calledOf = ({ kind, title, motion, filled, reporter, minutesOf, fromOutcome, fromCommittee, effect, asks, tasks }: Item): Called => ({
  kind,
  title,
  motion,
  filled: namesAlone(filled),
  mover: null,
  moverName: null,
  reporter,
  minutesOf,
  fromOutcome,
  fromCommittee,
  effect: withoutAccounts(effect),
  ...(asks ? { asks } : {}),
  ...(tasks ? { tasks } : {}),
})

const nameOf = ({ attendees }: Pick<Held, 'attendees'>, account: string): string | null => attendees.find((one) => one.account === account)?.name ?? null

const moverOf = (held: Held, { mover, moverName, fromCommittee }: HeldMotion): Somebody | null => (moverName ? { name: moverName } : mover ? { name: nameOf(held, mover) } : fromCommittee ? { name: fromCommittee } : null)

/** What was adopted about it that took it from before the meeting: the two were over at one moment. */
export const disposedBy = ({ motions }: Pick<Held, 'motions'>, motion: HeldMotion): HeldMotion | undefined =>
  motions.findLast((one) => one.id !== motion.id && DISPOSES.has(one.kind) && one.item === motion.item && one.state === 'decided' && one.decidedAt?.getTime() === motion.decidedAt?.getTime() && one.nth > motion.nth)

const endOf = (held: Held, motion: HeldMotion): End => {
  const outcome = motion.why === 'no-second' ? 'unseconded' : motion.outcome!
  const by = outcome === 'referred' || outcome === 'postponed' || outcome === 'dropped' ? disposedBy(held, motion) : undefined
  return {
    outcome,
    ...(motion.wordsFirst !== null && isMain(motion.kind) ? { isAmended: true } : {}),
    ...(outcome === 'referred' && by?.committee ? { committee: by.committee, ...(isDay(by.until) ? { reportsOn: by.until } : {}) } : {}),
    // One that the chair had come up next has no motion that says so.
    ...(outcome === 'postponed' ? { until: by?.until ?? 'next' } : {}),
    ...(by?.kind === 'object-to-considering' ? { isRefused: true } : {}),
    ...(outcome === 'not-yet' ? { unmet: motion.unmet ?? [] } : {}),
  }
}

const tellersOf = ({ counts }: Pick<Held, 'counts'>, { id, cast, needed, blank, notCounted, whyNotCounted }: Ballot): Cast => {
  const many = (choice: string) => counts.find((one) => one.ballot === id && one.choice === choice)?.votes
  return { cast: cast ?? 0, needed: needed || null, blank: many(BLANK) ?? blank ?? 0, notCounted: many(NOT_COUNTED) ?? notCounted ?? 0, whyNotCounted }
}

/** That one was held and did not count is in the minutes, with why. */
const droppedIn = ({ ballots }: Pick<Held, 'ballots'>, is: (ballot: Ballot) => boolean): string[] => ballots.filter((one) => one.state === 'dropped' && is(one)).flatMap(({ why }) => why ?? [])

const rollOf = (held: Held, motion: string): SaidMotion['roll'] => {
  const answers = answersTo(held, motion)
  const who = (which: string) => held.attendees.filter(({ id }) => answers.get(id) === which)
  const names = (which: string) => who(which).flatMap(({ name }) => name ?? [])
  return { yes: names('yes'), no: names('no'), abstain: names('abstain'), nameless: held.attendees.filter(({ id, name }) => answers.has(id) && name === null).length }
}

/** What a motion is about reads as it was put to the vote. */
const readsAs = (motion: HeldMotion, item: Item | undefined): Called => ({
  ...(item ? calledOf(item) : { kind: 'motion', title: motion.title, mover: null, moverName: null, reporter: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null }),
  // One about a change to the documents has words of its own as long as nobody gave it others.
  motion: motion.words ?? (motion.filled ? null : (item?.motion ?? null)),
  filled: motion.filled ?? (motion.words ? null : (item?.filled ?? null)),
})

/** One motion as the minutes say it, whether it is in them or not. */
export const saidMotion = (held: Held, motion: HeldMotion): SaidMotion => {
  const { id, kind, method, committee, until, lasts, ruling, why, letThrough } = motion
  const item = motion.isItems ? held.items.find((one) => one.id === motion.item) : undefined
  const about = motion.on === null ? undefined : held.motions.find((one) => one.id === motion.on)
  const isOwn = isMain(kind) && Boolean(motion.words || motion.filled || item)
  const ballot = held.ballots.findLast((one) => one.motion === id && one.state === 'declared')
  return {
    said: 'motion',
    id,
    kind,
    by: moverOf(held, motion),
    called: isOwn ? readsAs(motion, item) : null,
    words: isOwn || kind === 'amend' ? null : motion.words,
    committee,
    until,
    lasts,
    on: kind === 'reconsider' ? ((about?.isItems ? held.items.find((one) => one.id === about.item)?.title : about?.title) ?? null) : null,
    end: endOf(held, motion),
    method,
    count: motion.for !== null && motion.against !== null ? { for: motion.for, against: motion.against, abstained: motion.abstained } : null,
    ballot: ballot ? tellersOf(held, ballot) : null,
    dropped: droppedIn(held, (one) => one.motion === id),
    roll: method === 'roll-call' ? rollOf(held, id) : null,
    ruling,
    ...(isBecause(why) && why !== 'no-second' ? { why } : {}),
    ...(item?.belongs && isMain(kind) ? { belongs: true } : {}),
    ...(kind === 'refer' && motion.recommends ? { isMoreTime: true } : {}),
    ...(item?.work && motion.outcome === 'adopted' && method === 'consent' ? { work: item.work } : {}),
    letThrough,
  }
}

/** Who gave it: said by name where one person holds the position that it is of, or where it is somebody's by name. */
const reporterOf = ({ attendees }: Held, { reporter }: Item): string | null => {
  if (!reporter) return null
  const holders = attendees.filter(({ positions, name }) => name !== null && (positions.includes(reporter) || name === reporter))
  return holders.length === 1 ? holders[0].name : null
}

const saidElection = (held: Held, item: Item): SaidElection | null => {
  const its = held.elections.find(({ id }) => id === item.id)
  if (!its) return null
  const all = candidatesOf(held, its.id)
  const rounds = held.ballots
    .filter(({ election, state }) => election === its.id && state === 'declared')
    .sort((one, other) => one.round - other.round)
    .map((ballot): Round => ({
      nth: ballot.round,
      method: ballot.method,
      // Whoever was written in is there by the name that somebody wrote.
      lines: countOfElection(held, ballot, held.counts, { runoff: 'everyone' })
        .tally.map(({ name, votes }) => ({ name, votes }))
        .sort((one, other) => other.votes - one.votes),
      tellers: tellersOf(held, ballot),
      elected: all.filter(({ round, how }) => round === ballot.round && how !== 'declared').map(({ name }) => name),
    }))
  if (rounds.length === 0 && all.every(({ round }) => round === null) && item.outcome !== 'adopted') return null
  return {
    said: 'election',
    ...(item.belongs ? { belongs: true } : {}),
    position: its.title,
    seats: its.seats,
    stood: all.filter(({ withdrawn, accepts, mayServe, round }) => round !== null || (!withdrawn && accepts !== 'no' && mayServe !== false)).map(({ name }) => name),
    rounds,
    dropped: droppedIn(held, ({ election }) => election === its.id),
    declared: all.filter(({ how }) => how === 'declared').map(({ name }) => name),
    elected: elected(held, its.id).map(({ name }) => name),
    refused: all.filter(({ round, takes }) => round !== null && takes === 'no').map(({ name }) => name),
    from: its.from,
    until: its.until,
    left: seatsLeft(held, its),
  }
}

const saidMinutes = (item: Item, titles: ReadonlyMap<string, string>): SaidMinutes => ({
  said: 'minutes',
  of: item.minutesOf,
  corrections: item.corrections.flatMap(({ about, end, ...one }) => (end === 'agreed' || end === 'voted' ? [{ words: withWhatCame(one), about: about === null ? null : (titles.get(about) ?? null), end }] : [])),
})

/** Of what another body asked of this one: what that was, and what they found out, or how the work stood. */
const saidOfAsked = (held: Held, item: Item, { isAttached, isMoved }: { isAttached: boolean; isMoved: boolean }): Said[] => {
  const { outcome, tasks, mover, moverName, motion, filled } = item
  if (tasks) return tasks.some(({ done, says }) => done || says) ? [{ said: 'report', by: null, tasks, isAttached }] : []
  if (!isMoved && outcome !== 'done') return []
  return [...(motion || filled ? [{ said: 'sent', called: calledOf(item), by: moverName ? { name: moverName } : mover ? { name: nameOf(held, mover) } : null } satisfies Said] : []), ...(isMoved ? [] : [{ said: 'report', by: null, isAttached } satisfies Said])]
}

const entryOf = (held: Held, item: Item, { files, titles = new Map() }: AroundMinutes): Entry => {
  const own = files.filter((file) => file.item === item.id).sort((one, other) => one.position - other.position)
  const moved = held.motions.filter((motion) => motion.item === item.id && isIn(motion)).sort((one, other) => one.nth - other.nth)
  const election = item.kind === 'election' ? saidElection(held, item) : null
  const { effect } = item
  const said: Said[] = [
    ...(item.kind === 'report' && item.outcome === 'done' ? [{ said: 'report', by: reporterOf(held, item), ...(item.tasks ? { tasks: item.tasks } : {}), ...(isTalk(item) ? { isTalk: true as const } : {}), ...(item.year?.did ? { did: item.year.did } : {}), isAttached: Boolean(item.report) || own.length > 0 } satisfies Said] : []),
    // What a committee was sent is before the meeting again with what it says of that.
    ...(item.kind !== 'report' && item.fromCommittee !== null && (item.report || item.recommends) && moved.length > 0 ? [{ said: 'report', by: null, committee: item.fromCommittee, ...(item.recommends ? { recommends: item.recommends } : {}), isAttached: Boolean(item.report) } satisfies Said] : []),
    ...(item.asks ? saidOfAsked(held, item, { isAttached: Boolean(item.report) || own.length > 0, isMoved: moved.length > 0 }) : []),
    ...(item.kind === 'minutes' && item.outcome === 'adopted' ? [saidMinutes(item, titles)] : []),
    ...(election ? [election] : []),
    ...(effect?.what === 'office' && effect.how === 'resigned' && item.outcome === 'done' ? [{ said: 'resigned', who: effect.who.map((account) => ({ name: nameOf(held, account) })), position: effect.position.title } satisfies Said] : []),
    ...moved.map((motion) => saidMotion(held, motion)),
  ]
  return {
    id: item.id,
    called: calledOf(item),
    said,
    summary: item.summary?.trim() || null,
    report: item.report,
    documents: own.filter(({ kind }) => kind === 'document').map(({ id, name }) => ({ id, name })),
    photos: own.filter(({ kind }) => kind === 'photo').map(({ id, name, alt, caption, width, height }) => ({ id, name, alt, caption, width: width ?? 4, height: height ?? 3 })),
    change: item.kind === 'amendment' && item.draft ? { draft: item.draft, version: held.motions.findLast((one) => one.isItems && one.item === item.id)?.version ?? null } : null,
  }
}

/** Whether there is anything about it for the minutes to have. */
export const hasSaid = ({ said, summary }: Pick<Entry, 'said' | 'summary'>): boolean => said.length > 0 || summary !== null

const officer = ({ attendees }: Held, account: string | null): Officer | null => {
  const one = account === null ? undefined : attendees.find((each) => each.account === account)
  return account === null ? null : { name: one?.name ?? null, positions: one?.positions ?? [] }
}

/** They were in the room, or on the call, though they may have left before it was over. */
export const wasThere = ({ status }: Pick<Attendee, 'status'>): boolean => status === 'here' || status === 'online' || status === 'left'
/** How many of them nothing can be sent to. Whoever was invited and stayed away is none of them. */
export const toGiveByHand = (attendees: readonly Pick<Attendee, 'account' | 'status'>[]): number => attendees.filter((one) => one.account === null && wasThere(one)).length

/** Everything that was on the agenda, also what there is nothing to say of: for whoever writes them. */
export const piecesOf = (held: Held, around: AroundMinutes): Minutes['parts'] =>
  inSections(
    held.sections,
    held.items.filter(({ state }) => state === 'on')
  ).map(({ section, items: own }) => ({ section: section?.name ?? null, entries: own.map((item) => entryOf(held, item, around)) }))

export const minutesOf = (held: Held, around: AroundMinutes): Minutes => {
  const { meeting, items, attendees } = held
  const on = items.filter(({ state }) => state === 'on')
  const there = attendees.filter(wasThere)
  const voting = there.filter(({ votes }) => votes)
  const guests = there.filter(({ votes }) => !votes)
  const quorum = quorumOf(held)
  const byCall = there.some(({ status }) => status === 'online')
  const parts = piecesOf(held, around).map(({ section, entries }) => ({ section, entries: entries.filter(hasSaid) }))
  const isSaid = new Set(parts.flatMap(({ entries }) => entries.map(({ id }) => id)))
  const named = (those: readonly Attendee[]) => those.flatMap(({ name }) => name ?? [])
  return {
    body: meeting.body,
    bodyName: meeting.bodyName,
    kind: meeting.kind,
    title: meeting.title,
    purpose: purposeOf(meeting),
    timeZone: around.timeZone,
    startsAt: meeting.startsAt.toISOString(),
    startedAt: meeting.startedAt?.toISOString() ?? null,
    adjournedAt: meeting.adjournedAt?.toISOString() ?? null,
    place: meeting.place,
    byCall,
    chair: officer(held, meeting.chair),
    secretary: officer(held, meeting.secretary),
    there: voting.length,
    online: voting.filter(({ status }) => status === 'online').length,
    ...(byCall && meeting.quorumSeen?.elsewhere ? { elsewhere: meeting.quorumSeen.elsewhere } : {}),
    guests: guests.length,
    quorum: quorum ? { needed: quorum.needed, isEnough: meeting.quorumSeen?.had === true || quorum.enough === true, ...(quorum.outOfReach?.needed === null ? { never: true as const } : {}) } : null,
    names: around.listNames ? { voting: named(voting), guests: named(guests), nameless: there.filter(({ name }) => name === null).length } : null,
    opening: held.motions.filter((motion) => motion.item === null && isIn(motion)).map((motion) => saidMotion(held, motion)),
    parts: parts.filter(({ entries }) => entries.length > 0),
    left: on.filter(({ id, outcome }) => !isSaid.has(id) && (outcome === 'unreached' || outcome === 'passed')).map(calledOf),
    next: around.next && { startsAt: around.next.startsAt.toISOString(), place: around.next.place },
    ...datesKept(new Map([...around.dates].filter(([code]) => on.some(({ minutesOf }) => minutesOf === code)))),
  }
}

/** When those meetings were, as minutes have it. */
export const datesKept = (dates: Around['dates']): Pick<Minutes, 'dates' | 'called'> => {
  const called = [...dates].flatMap(([code, one]) => (one.called ? [[code, one.called] as const] : []))
  return { dates: Object.fromEntries([...dates].map(([code, { at }]) => [code, at.toISOString()])), ...(called.length > 0 ? { called: Object.fromEntries(called) } : {}) }
}

/** In one order, whatever order it was put together, or came back from the database, in. */
const inOrder = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(inOrder) : value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined).sort(([one], [other]) => (one < other ? -1 : 1)).map(([name, one]) => [name, inOrder(one)])) : value

/** Which minutes these are: another for any other word of them. */
export const digestOf = (minutes: Minutes): string => createHash('sha256').update(JSON.stringify(inOrder(minutes))).digest('base64url')
