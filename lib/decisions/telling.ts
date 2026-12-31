import { and, eq, isNotNull, isNull, lte, ne, sql } from 'drizzle-orm'
import type { AnyPgColumn, PgUpdateSetSource } from 'drizzle-orm/pg-core'
import { amendmentAt, meetingToldOf } from '../amendments.ts'
import { CouldNotAsk, ifAtAll, SaidNo } from '../asking.ts'
import { isPreview } from '../config.ts'
import { db } from '../db.ts'
import { itemInWords, nameOfMeeting, namesAt, type Around } from '../in-words.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import { couldVote, type Held, type HeldMotion } from '../live/held.ts'
import { heldAt, LAST_WORD_MS } from '../live/holding.ts'
import { logError, withoutValues } from '../log.ts'
import { wasThere } from '../minutes/drafting.ts'
import { keptOf } from '../minutes/keeping.ts'
import { isTaken, type Correction } from '../live/kinds.ts'
import { timeZoneOf, type Item } from '../meetings.ts'
import type { Method } from '../order/votes.ts'
import { inSeconds, LEASE_S, now, sendAll, waitAfter } from '../outbox.ts'
import { isSame } from '../same.ts'
import { ways } from '../schema.ts'
import { serviceUrl } from '../services.ts'
import { siteToDo, type Site } from '../site.ts'
import { instantAt, wallAt } from '../times.ts'
import { haveDone, type ActionSpec } from './actions.ts'
import { asDecided, isAboutTheSame, isAgreed, isAllIn, isToBegin, motionOf } from './carrying.ts'
import { isDecision, kindOf, votedOn, worthOf } from './decided.ts'
import { LATER_FIRST, type WaySays } from './kinds.ts'
import type { Way } from './reading.ts'
import { decisionAt, tellApproval, tellDecision, wouldChange, type Applies, type DecisionSpec, type MotionToldOf, type VoteToldOf } from './settings.ts'
import { thatWords } from './words.ts'
import { looking } from './written.ts'

/**
 * What a meeting decided goes to the service that carries it out: to procedure
 * where it changes the documents, and to another where that does something. What
 * is to be told is worked out as it goes, from how the meeting is written down
 * by then, and goes again with a higher number whenever that is something else.
 * It waits for its turn as an email does, and is tried until it was taken.
 */

/** One of them with everything there is to say of it. */
export interface Its {
  way: Way
  held: Held
  item: Item
  motion: HeldMotion | null
  timeZone: string
  /** The meeting that approved the minutes, if one did, with what it put right about this very motion: once nobody can take that back any more, as what comes of it can't be. */
  approval: { held: Held; code: string; on: string; correction: Correction | undefined } | null
  /** When that is so, where the meeting is over and it isn't yet. */
  approvedFrom: Date | null
  title: string
  /** The words of it, as a sentence of their own: "That the dues be $30 a year." */
  text: string
  by: string | null
}

/** What procedure is told of the motion itself. */
export const toldOf = ({ title, text, by }: Pick<Its, 'title' | 'text' | 'by'>): MotionToldOf => ({ title: title.slice(0, 200), text: text.slice(0, 8000), ...(by ? { movedBy: by.slice(0, 200) } : {}) })

/** How many took part who could vote, and how many could at all, as the documents were asked of that vote here: never fewer than voted. Where nobody wrote down who was there as they voted, it is whoever was at the meeting. */
const present = (held: Pick<Held, 'meeting' | 'attendees'>, cast: number, takingPart: number | null = null) => {
  const there = Math.max(cast, takingPart ?? held.attendees.filter((one) => one.votes && wasThere(one)).length)
  return { present: there, entitled: Math.max(there, couldVote(held)) }
}
/** How it was voted on. Undefined where nobody wrote that down. */
export const voteOf = ({ held, motion }: Pick<Its, 'held' | 'motion'>, adopted: boolean): VoteToldOf | undefined => {
  const was = votedOn(motion)
  if (!was) return undefined
  const { inFavor = 0, against = 0, abstained = 0 } = was
  return { ...was, adopted, ...present(held, inFavor + against + abstained, motion?.takingPart) }
}

const dayOf = ({ startedAt, startsAt }: Held['meeting'], timeZone: string) => wallAt(startedAt ?? startsAt, timeZone).day
const pageOf = (site: Site, code: string) => `${site.url}/${code}/minutes`

/** What is changed, and from which day: what a correction can put right. */
type Changing = Pick<DecisionSpec, 'applies' | 'effectiveOn'>
const changedBy = ({ applies, effectiveOn }: Changing) => [applies, effectiveOn ?? null]

/** What procedure is to know of a motion now. Undefined where there is nothing for it to know: nobody has said yet that it is what was decided. */
export const specOf = (site: Site, { way, held, item, motion, timeZone, approval, ...its }: Its): Omit<DecisionSpec, 'uid' | 'revision'> | undefined => {
  const { does } = way
  const isDecided = isDecision(item)
  const last = way.told as Omit<DecisionSpec, 'uid' | 'revision'> | null
  const heldOn = dayOf(held.meeting, timeZone)
  // Whoever may change it by themselves chose something else since. What changes that is a decision of its own.
  if (last && way.says?.state === 'something-else') return last
  // Something decided later took its place, so nothing comes of it.
  if (last && way.replaced) {
    const { corrected: _, ...rest } = last
    return { ...rest, vote: { ...last.vote, adopted: false } }
  }
  if (!isDecided && (way.toldAt === null || !last || !last.vote.adopted)) return undefined
  const applied = (): DecisionSpec['applies'] | undefined => {
    if (!isDecided) return last!.applies
    // What a meeting put right has the words it had there, whatever is written in the draft since.
    if (last?.corrected && way.corrected?.isValue && does.what === 'draft') return last.applies
    if (does.what === 'setting') return isAgreed(way, item) ? { kind: 'setting', setting: does.setting.name, value: does.value.is } : undefined
    if (does.what !== 'draft') return undefined
    const draft = way.says?.draft
    // Once both have said that those are the words, they are what was voted on.
    if (isAgreed(way, item)) return { kind: 'draft', ...(does.draft ?? draft?.name ? { name: does.draft ?? draft!.name } : {}), ...(draft ? { version: draft.version } : {}) }
    return isToBegin(way) || last ? { kind: 'draft' } : undefined
  }
  const applies = applied()
  const from = !isDecided ? (last?.effectiveOn ? { effectiveOn: last.effectiveOn } : {}) : does.what === 'setting' && does.begins && does.begins > heldOn ? { effectiveOn: does.begins } : {}
  // What is in force is put right by the meeting that approves the minutes, and by no other.
  if (!applies || (last && way.says?.state === 'in-force' && !isSame(changedBy(last), changedBy({ applies, ...from })) && !approval?.correction)) return undefined
  // It was told with how they voted, so what is not so any more is taken back with that.
  const vote = voteOf({ held, motion }, isDecided) ?? (isDecided ? undefined : { ...last!.vote, adopted: false })
  const corrected = correctedBy(site, { way, approval }, { applies, ...from })
  if (!vote || !corrected) return undefined
  const { sent } = item
  const wasSent = held.meeting.noticedAt !== null && sent !== null && 'motion' in sent && isSame([sent.motion, sent.filled?.words, sent.filled?.blanks.map(({ is }) => is), sent.changes ?? null], [item.motion, item.filled?.words, item.filled?.blanks.map(({ is }) => is), item.changes ?? null])
  return {
    body: held.meeting.body,
    heldOn,
    meeting: meetingToldOf(held.meeting),
    ...(wasSent ? { noticedOn: wallAt(held.meeting.noticedAt!, timeZone).day } : {}),
    motion: toldOf(its),
    minutes: pageOf(site, held.meeting.code),
    vote,
    applies,
    ...from,
    ...corrected,
  }
}

/** Once it is in force nothing changes it but the meeting that approves the minutes, as it puts them right: that vote goes with it. Undefined where nobody wrote down how it was taken. */
const correctedBy = (site: Site, { way, approval }: Pick<Its, 'way' | 'approval'>, now: Changing): Pick<DecisionSpec, 'corrected'> | undefined => {
  const last = way.told as DecisionSpec | null
  if (last?.corrected && isSame(changedBy(last), changedBy(now))) return { corrected: last.corrected }
  if (way.says?.state !== 'in-force' || !last || isSame(changedBy(last), changedBy(now)) || !approval?.correction) return {}
  const { end, count } = approval.correction
  const method: Method | undefined = count ? 'counted' : end === 'voted' ? approval.correction.method : 'consent'
  if (!method) return undefined
  const vote = { method, adopted: true, ...present(approval.held, count ? count.for + count.against : 0), ...(count ? { inFavor: count.for, against: count.against } : {}) }
  return { corrected: { heldOn: approval.on, meeting: meetingToldOf(approval.held.meeting), minutes: pageOf(site, approval.code), vote } }
}

/** What another service is to do now, as far as both have said so. */
export const actionOf = async (site: Site, { way, held, item, motion, timeZone, approval }: Its): Promise<Omit<ActionSpec, 'uid' | 'revision'> | undefined> => {
  const { does } = way
  if (does.what !== 'service') return undefined
  const isDecided = isDecision(item)
  if (isDecided ? !isAgreed(way, item) : way.toldAt === null) return undefined
  const vote = voteOf({ held, motion }, isDecided)
  if (isDecided && !vote) return undefined
  const { inFavor, against, present: there, entitled } = vote ?? {}
  return {
    meeting: { body: held.meeting.body, name: await nameOfMeeting(held.meeting, { locale: DEFAULT_LANGUAGE }), heldOn: dayOf(held.meeting, timeZone), url: pageOf(site, held.meeting.code) },
    action: does.action.id,
    ...(isDecided ? { values: Object.fromEntries(Object.entries(does.values).map(([name, { is }]) => [name, is])) } : {}),
    ...(inFavor !== undefined && against !== undefined && there !== undefined && entitled !== undefined ? { vote: { for: inFavor, against, present: there, entitled } } : {}),
    approved: approval !== null,
  }
}

/** What something decided once is asked about: whether it goes against anything in force. */
const asked = ({ item, motion, title }: Pick<Its, 'item' | 'motion' | 'title'>): Applies => {
  const kind = kindOf({ item, motion })
  const { amount, day } = worthOf(item.filled)
  return kind === 'other' ? { kind: 'words' } : { kind, name: title.slice(0, 200), ...(amount ? { budget: amount.money } : {}), ...(day ? { date: day } : {}) }
}

/** Everything there is to say of one of them. Undefined where its meeting goes on again, or is gone. */
export const itsOf = async ({ tenant }: Pick<Site, 'tenant'>, way: Way): Promise<Its | undefined> => {
  const [held, kept, zone] = await Promise.all([heldAt(tenant, way.meeting), keptOf(tenant, way.meeting), timeZoneOf(tenant)])
  const item = held?.items.find(({ id }) => id === way.item)
  if (!held || !item || held.meeting.state !== 'adjourned') return undefined
  const timeZone = zone ?? 'UTC'
  const motion = motionOf(held, item.id) ?? held.motions.filter((one) => one.item === item.id && one.isItems).at(-1) ?? null
  const approvedAt = kept?.approvedAt && kept.approvedBy ? await heldAt(tenant, kept.approvedBy) : undefined
  const over = approvedAt?.meeting.state === 'adjourned' ? approvedAt : undefined
  // For as long as that meeting can go on again, somebody can take the approval back.
  const from = over?.meeting.adjournedAt ? new Date(over.meeting.adjournedAt.getTime() + LAST_WORD_MS) : null
  const approving = from && from > new Date() ? undefined : over
  const corrections = approving?.items.find((one) => one.kind === 'minutes' && one.minutesOf === way.meeting)?.corrections.filter((one) => one.about === motion?.id && isTaken(one.end)) ?? []
  // One of this very thing, or else of the words it is made from.
  const correction = corrections.findLast(({ right }) => right?.of === 'way' && right.way === way.id) ?? corrections.findLast(({ right }) => right?.of !== 'way')
  const around: Around = { locale: DEFAULT_LANGUAGE, timeZone, dates: new Map(), names: namesAt(held.attendees), body: held.meeting.body }
  const words = await itemInWords(item, around, { isPast: true })
  const text = (motion && (await thatWords(motion))) ?? words.title
  return { way, held, item, motion, timeZone, approval: approving ? { held: approving, code: approving.meeting.code, on: dayOf(approving.meeting, timeZone), correction } : null, approvedFrom: approving ? null : from, title: words.title, text, by: words.by }
}

/*
 * How each goes.
 */

type Set = PgUpdateSetSource<typeof ways>
const itsRow = ({ tenant, id }: Pick<Way, 'tenant' | 'id'>) => and(eq(ways.tenant, tenant), eq(ways.id, id))
/** What was told and what came of it is written down in any case. Where somebody has changed something about it since, it stays as they left it, to be looked at again. */
const noted = async (way: Way, { state, problem, nextAt = null, ...is }: Set): Promise<void> => {
  const unlessSince = (value: unknown, column: AnyPgColumn) => sql`case when ${ways.attempts} = ${way.attempts} then ${value} else ${column} end`
  await (await db())
    .update(ways)
    .set({ ...is, nextAt: unlessSince(nextAt, ways.nextAt), ...(state === undefined ? {} : { state: unlessSince(state, ways.state) }), ...(problem === undefined ? {} : { problem: unlessSince(problem, ways.problem) }) })
    .where(itsRow(way))
}
const said = (says: WaySays): Set => ({ says, saidAt: now })
/** Write down what is about to be told, and give back which telling it is: the same, for as long as nobody has answered it. */
const about = async (way: Way, spec: object): Promise<number> => {
  const revision = isSame(way.told, spec) ? way.revision : way.revision + 1
  await (await db()).update(ways).set({ told: spec, revision, isAnswered: false }).where(itsRow(way))
  return revision
}
const isTold = (way: Way, spec: object) => way.isAnswered && isSame(way.told, spec)

/** What stops somebody from being told anything more: it was turned away, for a reason that asking again changes nothing about. */
const AGAIN: ReadonlySet<string> = new Set(['Conflict'])

const tellProcedure = async (site: Site, before: Its): Promise<void> => {
  // Somebody can have put it into force since anybody looked, and what is in force only the meeting that approves the minutes can change.
  const [way] = before.way.toldAt === null ? [before.way] : await lookAgain(site, [before.way])
  const its = { ...before, way }
  const { approval } = its
  const spec = specOf(site, its)
  const later: Set = { nextAt: its.approvedFrom }
  if (!spec) return noted(way, later)
  const isOnItsWay: Set = isAgreed(way, its.item) ? { state: 'told' } : {}
  if (!isTold(way, spec)) {
    const says = await tellDecision(site, { uid: way.id, revision: await about(way, spec), ...spec })
    await noted(way, { ...said(says), isAnswered: true, toldAt: now, problem: null, nextAt: approval ? now : its.approvedFrom, ...isOnItsWay })
  }
  const isLater = approval && approval.held.meeting.startedAt! > its.held.meeting.startedAt!
  if (isLater && !way.isApprovalTold && spec.vote.adopted) {
    const says = await tellApproval(site, way.id, { revision: 1, heldOn: approval.on, meeting: meetingToldOf(approval.held.meeting), minutes: pageOf(site, approval.code) })
    await noted(way, { ...said(says), isApprovalTold: true, ...isOnItsWay })
  } else await noted(way, { ...later, ...isOnItsWay })
}

/** Whether it was told something. */
const tellService = async (site: Site, its: Its): Promise<boolean> => {
  const { way } = its
  const { does } = way
  const spec = await actionOf(site, its)
  const later: Set = { nextAt: its.approvedFrom }
  const notNow = async (is: Set) => {
    await noted(way, is)
    return false
  }
  if (does.what !== 'service' || !spec) return notNow(later)
  // It does it at once, so it hears of it on the day.
  const from = does.begins ? instantAt({ day: does.begins, time: '00:00' }, its.timeZone) : null
  if (from && from > new Date() && way.toldAt === null) return notNow({ nextAt: from })
  if (isTold(way, spec)) return notNow({ ...later, state: 'told' })
  const says = await haveDone(site, does.action.service, { uid: way.id, revision: await about(way, spec), ...spec }, DEFAULT_LANGUAGE)
  await noted(way, { ...said(says), ...later, isAnswered: true, toldAt: now, state: 'told', problem: null, isApprovalTold: spec.approved })
  return true
}

const OF_AMENDMENT: Record<Awaited<ReturnType<typeof amendmentAt>>['state'], WaySays['state']> = { open: 'waiting', review: 'waiting', approved: 'waiting', adopted: 'in-force', closed: 'given-up' }

const ofAmendment = async (site: Site, draft: string, motion: HeldMotion | null): Promise<WaySays> => {
  const { state, editUrl, title, version, effectiveOn } = await amendmentAt(site, draft)
  const { ready, missing, refused, instead } = motion?.procedure ?? {}
  const is = OF_AMENDMENT[state]
  if (is === 'waiting' && refused) return { state: 'refused', reason: refused, draft: { name: draft, title, version, editUrl } }
  if (instead) return { state: is, instead, draft: { name: draft, title, version, editUrl } }
  return { state: is === 'waiting' && ready ? 'ready' : is, ...(is === 'waiting' && missing?.length ? { missing } : {}), ...(effectiveOn ? { effectiveOn } : {}), draft: { name: draft, title, version, editUrl } }
}

/** How often it lets another go first: for about an hour while people come by, and for some hours where only the schedule does. */
const WAITS_FOR_IT = 8
/** What it has to do with what the same meeting decided about the same thing: a service goes by the order in which it hears of them. */
interface Beside {
  /** One from before it is still on its way, so it lets that go first. */
  isToWait: boolean
  /** One from after it was told already, as this one could not be, and is what holds. */
  tookItsPlace?: Way
  /** The same of one that doesn't do all that this one does: whether the rest still holds, somebody has to say. */
  wentFirst?: Way
  /** Those from after it that the service would not do: there they were the first it heard. */
  toTellAgain: Way[]
}
const besideIt = async ({ way, held, item }: Its): Promise<Beside> => {
  if (way.toldAt !== null) return { isToWait: false, toTellAgain: [] }
  const all = (await (await db()).select().from(ways).where(and(eq(ways.tenant, way.tenant), eq(ways.meeting, way.meeting), ne(ways.item, way.item)))).filter((one) => isAboutTheSame(one.does, way.does) && !one.further)
  const inOrder = asDecided(held)
  const isNo = ({ state, says }: Way) => state === 'refused' || says?.state === 'refused' || says?.state === 'given-up'
  const since = isAgreed(way, item) && !way.settled ? all.filter((one) => one.toldAt !== null && one.replaced === null && inOrder(one, way) > 0) : []
  const stand = since.filter((one) => !isNo(one)).sort(inOrder)
  return {
    isToWait: way.attempts <= WAITS_FOR_IT && all.some((one) => one.state === 'waiting' && one.toldAt === null && one.nextAt !== null && inOrder(one, way) < 0),
    ...(stand.length > 0 ? (stand.some((one) => isAllIn(way.does, one.does)) ? { tookItsPlace: stand.at(-1) } : { wentFirst: stand.at(-1) }) : {}),
    toTellAgain: since.filter((one) => one.does.what === 'service' && isNo(one)),
  }
}
/** Tell one again, with nothing else in it: under a higher number a service looks at what it would not do anew. */
const anew = (those: readonly Way[]) => Promise.all(those.map(async (one) => (await db()).update(ways).set({ told: null, isAnswered: false, state: 'waiting', problem: null, attempts: 0, nextAt: now }).where(itsRow(one))))

const sendOne = async (site: Site, due: Way): Promise<Error | undefined> => {
  // What nobody was told of is over only for as long as the later one stands.
  const wasOver = due.replaced !== null && due.toldAt === null
  const way = wasOver ? { ...due, replaced: null } : due
  const service = way.does.what === 'service' ? way.does.action.service : 'procedure'
  try {
    const its = await itsOf(site, way)
    const beside = its && (await besideIt(its))
    // Whether that is all of it is for somebody to say, and they have.
    const tookItsPlace = beside?.tookItsPlace ?? (wasOver && due.replaced?.by ? beside?.wentFirst : undefined)
    if (!tookItsPlace && (wasOver || (way.problem === LATER_FIRST && !beside?.wentFirst))) await noted(way, { replaced: null, state: 'waiting', problem: null, says: null, nextAt: inSeconds(LEASE_S) })
    if (!its || its.held.meeting.preview || way.further || way.does.what === 'kept') await noted(way, {})
    else if (tookItsPlace) await noted(way, { replaced: due.replaced ?? { at: new Date().toISOString(), later: tookItsPlace.item }, state: 'told', problem: null })
    else if (beside?.wentFirst) await noted(way, { says: { state: 'refused', reason: LATER_FIRST, later: beside.wentFirst.item }, state: 'refused', problem: LATER_FIRST })
    else if (beside?.isToWait) await noted(way, { nextAt: inSeconds(waitAfter(way.attempts)) })
    else if (way.does.what === 'service') {
      if (await tellService(site, its)) await anew(beside!.toTellAgain)
    }
    else if (way.does.what === 'amendment') {
      // How they voted was told as they did. What comes of it is an officer's to say, there.
      await noted(way, { ...said(await ofAmendment(site, way.does.draft, its.motion)), state: 'told' })
    } else if (way.does.what === 'hand') {
      const { against } = await wouldChange(site, { body: its.held.meeting.body, motion: toldOf(its), applies: asked(its) })
      await noted(way, said({ state: 'asked', against }))
    } else await tellProcedure(site, its)
    return undefined
  } catch (error) {
    // Without that service there is nothing to wait for: the page says so, and what it would have been told stays as it is.
    if (error instanceof CouldNotAsk && serviceUrl(site, service) === undefined) {
      await noted(way, {})
      return undefined
    }
    if (error instanceof SaidNo && !AGAIN.has(error.reason)) {
      // What somebody does by hand is theirs to do, whatever could not be asked.
      if (way.does.what === 'hand') await noted(way, {})
      // It came into force before that was said, so it is as it was decided, and the later one goes on by itself.
      else if (way.replaced && error.reason === 'Finished') {
        await noted(way, { replaced: null, told: way.told, state: 'told', isAnswered: true })
        await lookAgain(site, [way])
      } else await noted(way, { state: 'refused', problem: error.reason, isAnswered: true })
      logError('[meetings] what carries out a decision was turned away', error)
      return undefined
    }
    await noted(way, { nextAt: inSeconds(waitAfter(way.attempts)) })
    return withoutValues(error)
  }
}

/** What came of these since they were told, as the service that has them says it now: put in what is written down here, for the next page. One that can't be asked stays as it was. */
export const lookAgain = async (site: Site, those: readonly Way[], { patienceMs }: { patienceMs?: number } = {}): Promise<Way[]> =>
  Promise.all(
    those.map(async (way) => {
      if (way.state === 'refused' || way.further) return way
      const saysNow = async (): Promise<WaySays | undefined> => {
        if (way.does.what === 'setting' || way.does.what === 'draft') return way.toldAt ? decisionAt(site, way.id, { patienceMs }) : undefined
        if (way.does.what === 'amendment') return ofAmendment(site, way.does.draft, (await itsOf(site, way))?.motion ?? null)
        return undefined
      }
      const says = await ifAtAll(saysNow())
      if (!says) return way
      await (await db()).update(ways).set(said(says)).where(itsRow(way))
      return { ...way, says }
    })
  )

/** What a list says of them is at most this old for the one who looks at it next. */
const OLD_MS = 60_000
/** Have what the services say of these be new for whoever looks next: nobody waits for it, and a few at a time are enough. */
export const refresh = async (site: Site, those: readonly Way[]): Promise<void> => {
  const isOld = ({ saidAt }: Way) => saidAt === null || Date.now() - saidAt.getTime() > OLD_MS
  const asked = (way: Way) => way.saidAt?.getTime() ?? 0
  const old = those.filter((way) => (way.toldAt !== null || way.does.what === 'amendment') && isOld(way)).sort((one, other) => asked(one) - asked(other))
  await lookAgain(site, old.slice(0, 20)).catch((error: unknown) => logError('[meetings] what came of the decisions could not be looked up', error))
}

/** One after the other, as they were decided. */
const take = async (tenant: string): Promise<Way[]> =>
  (await db()).transaction(async (tx) => {
    const due = await tx.select().from(ways).where(and(eq(ways.tenant, tenant), lte(ways.nextAt, now))).orderBy(ways.nextAt).limit(1).for('update', { skipLocked: true })
    for (const { id } of due) await tx.update(ways).set({ attempts: sql`${ways.attempts} + 1`, nextAt: inSeconds(LEASE_S) }).where(and(eq(ways.tenant, tenant), eq(ways.id, id)))
    return due.map((row) => ({ ...row, attempts: row.attempts + 1 }))
  })
const secondsUntilNext = async (tenant: string): Promise<number | null> => {
  const [{ seconds }] = await (await db()).select({ seconds: sql<number | null>`extract(epoch from min(${ways.nextAt}) - ${now})::float8` }).from(ways).where(and(eq(ways.tenant, tenant), isNotNull(ways.nextAt)))
  return seconds
}

/** Tell what there is to tell on a site, as far as it can be now. */
export const sendDecisions = async (of: Site): Promise<void> => {
  const site = siteToDo(of, of.tenant)
  if (!site || isPreview()) return
  await sendAll({ what: 'what carries out a decision', take: () => take(site.tenant), send: (way) => sendOne(site, way), untilNext: () => secondsUntilNext(site.tenant) })
}
/** The same as somebody comes by, once they have their answer. It never throws. */
export const decisionsAfter = async (site: Site): Promise<void> => {
  if (!looking.isTime(site.tenant)) return
  await sendDecisions(site).catch((error: unknown) => logError('[meetings] what carries out a decision could not be told', error))
}
