import { and, eq, isNotNull, isNull, lte, sql, type SQL } from 'drizzle-orm'
import { CouldNotAsk, SaidNo } from './asking.ts'
import { db, type Transaction } from './db.ts'
import { handIn, asOne, requestsFor, standOf, takeBackAll, type Request, type Stand } from './delivering.ts'
import { writeTo } from './emails.ts'
import { fileKey, keep, keptAt, letGoOf } from './files.ts'
import type { NoticeSaid, Told } from './kinds.ts'
import { logError, withoutValues } from './log.ts'
import { mailLater, noteWritten, type Row } from './mailings.ts'
import { NotDone, wholeIn, writeDown, type Mailing, type Meeting } from './meetings.ts'
import { otherThan, saidOf } from './notice-said.ts'
import { inSeconds, now, RIGHT_AWAY_S, waitAfter } from './outbox.ts'
import { isPlaceOpen } from './placing.ts'
import { planAhead } from './planned-ahead.ts'
import { mailings, meetings, settings } from './schema.ts'
import type { Site } from './site.ts'

/**
 * A notice that was given a time to go at. The service that delivers it has it
 * from when it is scheduled, with every word as it will be: so whoever gets a
 * letter can be mailed one before then, and it says the same as the email.
 *
 * What that service has and what is written down here can't be changed in one
 * go. So whatever is to be done there is written down first, in the change that
 * brings it about, and done after that; and what nobody knows the end of, as an
 * answer never came, is seen to again by whoever comes by: see `mailings.ts`.
 * Nothing goes out that is not so any more, for as long as that service answers.
 *
 * The meeting counts as told of from the time the notice goes, and not before.
 * No clock turns it over: it is read so by whoever looks from then on.
 */

/** Its notice is scheduled, and has not gone. */
export const isWaiting = ({ state, noticeGoesAt }: Pick<Meeting, 'state' | 'noticeGoesAt'>): boolean => state === 'planned' && noticeGoesAt !== null

/** A meeting as it is now: told of, once the time of its notice has come. */
export const asOfNow = <Its extends Pick<Meeting, 'state' | 'noticeGoesAt' | 'noticedAt'>>(meeting: Its, at = new Date()): Its =>
  isWaiting(meeting) && meeting.noticeGoesAt! <= at ? { ...meeting, state: 'noticed', noticedAt: meeting.noticeGoesAt, noticeGoesAt: null } : meeting
/** The same of what went with it. */
export const sentByNow = (mailing: Mailing, at = new Date()): Mailing => (mailing.goesAt && mailing.goesAt <= at && mailing.name && !mailing.sentAt && !mailing.takenBackAt ? { ...mailing, sentAt: mailing.goesAt } : mailing)

/** Write that down of every meeting that `which` finds, before it is held on to or changed. */
export const turnOver = async (tx: Transaction, tenant: string, which?: SQL): Promise<void> => {
  await tx
    .update(meetings)
    .set({ state: 'noticed', noticedAt: sql`${meetings.noticeGoesAt}`, noticeGoesAt: null })
    .where(and(eq(meetings.tenant, tenant), eq(meetings.state, 'planned'), lte(meetings.noticeGoesAt, new Date()), which))
}

/** The notice, for everybody or for whoever joined since. */
const isOne = ({ what }: Pick<Mailing, 'what'>): boolean => what === 'notice' || what === 'notice-besides'
/** The one for everybody that is to go, or went; and all that were taken back, the first first. */
export const noticeOf = (all: readonly Mailing[]): Mailing | undefined => all.findLast(({ what, takenBackAt }) => what === 'notice' && takenBackAt === null)
export const takenBackOf = (all: readonly Mailing[]): Mailing[] => all.filter((one) => isOne(one) && one.takenBackAt !== null && one.name !== null)
/** Whether the service that delivers it has yet to say that one doesn't go. */
export const isGoingBack = (all: readonly Mailing[]): boolean => all.some(({ takenBackAt, nextAt }) => takenBackAt !== null && nextAt !== null)
/** Whether anybody has one: it went, or some were mailed a letter of it. */
export const hasReached = (all: readonly Mailing[]): boolean => all.some((one) => isOne(one) && (one.sentAt !== null || (one.goesAt === null && one.attempts > 0) || one.lettersMailed > 0))

const its = ({ tenant, id }: Pick<Row, 'tenant' | 'id'>) => and(eq(mailings.tenant, tenant), eq(mailings.id, id))
/** Those of a meeting that were given a time, and are to go at it. */
const waitingOf = ({ tenant, code }: Pick<Meeting, 'tenant' | 'code'>) => and(eq(mailings.tenant, tenant), eq(mailings.meeting, code), isNotNull(mailings.goesAt), isNull(mailings.takenBackAt), isNull(mailings.sentAt))

/** The meeting a mailing is of, held. */
const holding = async (tx: Transaction, { tenant, meeting: code }: Pick<Row, 'tenant' | 'meeting'>): Promise<{ meeting: Meeting; timeZone: string }> => {
  const [found] = await tx
    .select({ meeting: meetings, timeZone: settings.timeZone })
    .from(meetings)
    .innerJoin(settings, eq(settings.tenant, meetings.tenant))
    .where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
    .for('update', { of: meetings })
  return found
}
const change = async (tx: Transaction, meeting: Meeting, set: Partial<Meeting>): Promise<Meeting> => {
  await tx.update(meetings).set(set).where(and(eq(meetings.tenant, meeting.tenant), eq(meetings.code, meeting.code)))
  return { ...meeting, ...set }
}

/** What the notice of a meeting says as that is now. */
export const saysNow = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>): Promise<NoticeSaid> => saidOf((await wholeIn(tx, tenant, code))!)

/** Who brought it about that it is taken back, and by what, as `changes.ts` calls it. */
export interface Why {
  by: string | null
  what?: string
}

/** Whoever keeps the minutes sends the notice; and where that is nobody yet, whoever runs the meeting. */
const tellWhoSends = async (tx: Transaction, { tenant, code, chair, secretary, noticeGoesAt, nobodyOpens }: Meeting, { by, what }: Why): Promise<void> => {
  const sends = secretary ?? chair
  // Of a place that fell through, or that nobody opens, they are written to all the same, and that says this as well.
  if (sends === null || sends === by || nobodyOpens || (what === 'place-lost' && secretary !== null)) return
  await writeTo(tx, tenant, [{ sub: sends, about: { what: 'notice-taken-back', code, was: noticeGoesAt!.toISOString() } }])
}

/** Have it not go, as part of a change to its meeting: it is to be scheduled again, and is due like any other until then. `endOf` is to follow, once the change is made. */
export const takeBack = async (tx: Transaction, meeting: Meeting, timeZone: string, why: Why): Promise<Meeting> => {
  await tx.update(mailings).set({ takenBackAt: now, nextAt: now, attempts: 0 }).where(waitingOf(meeting))
  const after = await change(tx, meeting, { noticeGoesAt: null, told: null })
  await planAhead(tx, after, timeZone)
  if (after.state === 'planned') await tellWhoSends(tx, meeting, why)
  noteWritten()
  return after
}

/** After a change to a meeting whose notice waits: take that back where it says something else than is so now, nobody at the place says yes any more, or nobody gets in there. Gives back whether it was. */
export const takeBackIfOther = async (tx: Transaction, { tenant, code }: Meeting, before: NoticeSaid, timeZone: string, why: Why): Promise<boolean> => {
  const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
  if (!isWaiting(meeting)) return meeting.state !== 'noticed'
  if (!isPlaceOpen(meeting) && !meeting.nobodyOpens && otherThan(before, await saysNow(tx, meeting)).length === 0) return false
  await takeBack(tx, meeting, timeZone, why)
  return true
}

const asTold = ({ startsAt, endsAt, place, joinUrl, title, purpose }: NoticeSaid): Told => ({ startsAt, endsAt, place, joinUrl, title, purpose })

/** One that was handed in, and nobody knows whether it was taken: the same again says what it is called. */
const nameAgain = async (site: Site, { asked, goesAt }: Row): Promise<string | null> => {
  // Once its time has come it would go with this. Whoever tried was told that it is not scheduled.
  if (!asked || goesAt!.getTime() < Date.now() + 60_000) return null
  const requests = JSON.parse((await keptAt(asked)).toString()) as Request[]
  const names: string[] = []
  for (const request of requests) names.push(await handIn(site, request))
  return asOne(names)
}

/** Have the service that delivers it take one back, and write down what came of that. Throws as `ask` does where that is still to do. */
const end = async (site: Site, row: Row): Promise<void> => {
  let name = row.name
  let found = { gone: 0, mailed: 0 }
  try {
    name ??= await nameAgain(site, row)
    if (name) found = await takeBackAll(site, name)
  } catch (error) {
    // It has none by that name, or never took it. With any other no it still has it, and it would go.
    if (!(error instanceof SaidNo && (name === null || error.code === 404))) throw error
    logError('[meetings] a notice could not be taken back, as there is none', error)
  }
  const { gone, mailed } = found
  await (await db()).transaction(async (tx) => {
    const { meeting, timeZone } = await holding(tx, row)
    // Its time came as it was taken back, and some had the email by then.
    const wasSent = gone > mailed
    const done = and(its(row), isNotNull(mailings.takenBackAt), isNotNull(mailings.nextAt))
    // One for whoever joined since was never seen by anybody, so nothing is left of it.
    const [ended] =
      gone === 0 && mailed === 0 && (row.name === null || row.what === 'notice-besides')
        ? await tx.delete(mailings).where(done).returning({ id: mailings.id })
        : await tx
            .update(mailings)
            .set({ name, nextAt: null, asked: null, lettersMailed: mailed, ...(wasSent ? { takenBackAt: null, sentAt: row.goesAt, sentTo: gone } : {}) })
            .where(done)
            .returning({ id: mailings.id })
    // Somebody else has seen to it meanwhile.
    if (!ended) return
    if (wasSent && row.what === 'notice' && meeting.state === 'planned' && meeting.noticeGoesAt === null) await planAhead(tx, await change(tx, meeting, { state: 'noticed', noticedAt: row.goesAt, told: asTold(row.said!) }), timeZone)
    // Called off with it: whoever was told of it is told of that.
    if (gone > 0 && meeting.state === 'cancelled') {
      const [told] = await tx.select({ id: mailings.id }).from(mailings).where(and(eq(mailings.tenant, row.tenant), eq(mailings.meeting, row.meeting), eq(mailings.what, 'cancellation')))
      if (!told) await mailLater(tx, { tenant: row.tenant, meeting: row.meeting, what: 'cancellation', at: new Date(), expiresAt: meeting.startsAt })
    }
  })
  if (row.asked) await letGoOf([row.asked])
}

const goingBack = async (tenant: string, code: string): Promise<Row[]> =>
  (await db()).select().from(mailings).where(and(eq(mailings.tenant, tenant), eq(mailings.meeting, code), isNotNull(mailings.takenBackAt), isNotNull(mailings.nextAt)))

/** Have every notice of a meeting that was taken back not go. Throws as `ask` does where one still may. */
export const endAll = async (site: Site, code: string): Promise<void> => {
  for (const row of await goingBack(site.tenant, code)) await end(site, row)
}
/** The same right after a change. What can't be done now is done as soon as it can: nobody waits for it. */
export const endOf = async (site: Site, code: string): Promise<void> => {
  try {
    await endAll(site, code)
  } catch (error) {
    console.warn('[meetings] a notice is still to be taken back, which is tried again', withoutValues(error))
  }
}

/** How long somebody has, who hands one in: until it is printed, and has been taken. */
export const HANDED_IN_WITHIN_S = 180

/** What goes at a time is written down as that is asked for, before the service that delivers it is. */
export const waitFor = async (tx: Transaction, meeting: Meeting, goesAt: Date, timeZone: string): Promise<string> => {
  const id = await mailLater(tx, { tenant: meeting.tenant, meeting: meeting.code, what: 'notice', at: new Date(Date.now() + HANDED_IN_WITHIN_S * 1000), expiresAt: meeting.startsAt, goesAt, said: await saysNow(tx, meeting) })
  await planAhead(tx, await change(tx, meeting, { noticeGoesAt: goesAt, told: asTold(await saysNow(tx, meeting)) }), timeZone)
  return id
}

/** It is not scheduled after all. `isTaken` where that service may have it all the same, so that it has to be asked to take it back. */
const giveUp = async (site: Site, id: string, isTaken: boolean): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const row = { tenant: site.tenant, id }
    const [found] = await tx.select({ meeting: mailings.meeting, what: mailings.what }).from(mailings).where(its(row))
    // It was taken back meanwhile, and that is done.
    if (!found) return
    const { meeting, timeZone } = await holding(tx, { ...row, ...found })
    const [was] = isTaken
      ? await tx.update(mailings).set({ takenBackAt: now, nextAt: inSeconds(RIGHT_AWAY_S) }).where(and(its(row), isNull(mailings.takenBackAt))).returning({ id: mailings.id })
      : await tx.delete(mailings).where(and(its(row), isNull(mailings.takenBackAt))).returning({ id: mailings.id })
    if (was && found.what === 'notice' && isWaiting(meeting)) await planAhead(tx, await change(tx, meeting, { noticeGoesAt: null, told: null }), timeZone)
  })

/** Once more right away, where there was no answer: it may have been only a moment, and the same one twice is one. */
const onceMore = async <Answer>(asked: () => Promise<Answer>): Promise<Answer> => {
  try {
    return await asked()
  } catch (error) {
    if (!(error instanceof CouldNotAsk)) throw error
    return asked()
  }
}

/**
 * Hand it in with the service that delivers it, once `print` has printed what
 * goes with it. Where that can't be, it is not scheduled, and this throws what
 * was in the way. Nothing comes of it either where somebody changed something
 * meanwhile, and it was taken back by that. `by` is whoever scheduled it: one
 * for whoever joined since nobody did.
 */
export const handOver = async (site: Site, id: string, by: string | null, print?: () => Promise<string | undefined>): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const row = { tenant, id }
  const asked = fileKey(tenant, 'asked', id)
  const names: string[] = []
  let isAsked = false
  try {
    const printed = await print?.()
    const [mailing] = await database.select().from(mailings).where(and(its(row), isNull(mailings.takenBackAt)))
    const { mailingFor } = await import('./mailings-written.tsx')
    const written = mailing && (await mailingFor(site, { ...mailing, printed: printed ?? mailing.printed }))
    if (!written) return await giveUp(site, id, false)
    if (written.to.length === 0) throw new NotDone('wrong')
    const [{ timeZone }] = await database.select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant))
    const requests = await requestsFor(site, written.to, { expiresAt: mailing.expiresAt, goes: { at: mailing.goesAt!, timeZone }, ...written.email }, `notice-${id}`)
    await keep(asked, Buffer.from(JSON.stringify(requests)), 'application/json')
    const [still] = await database
      .update(mailings)
      .set({ asked, sentTo: written.to.length, whom: written.to.map(({ account }) => account), ...(printed ? { printed } : {}) })
      .where(and(its(row), isNull(mailings.takenBackAt)))
      .returning({ id: mailings.id })
    if (!still) return await letGoOf([asked])
    isAsked = true
    for (const request of requests) names.push(await onceMore(() => handIn(site, request)))
  } catch (error) {
    // A no to the first is an answer, and there is nothing to take back.
    const isTaken = isAsked && !(error instanceof SaidNo && names.length === 0)
    await giveUp(site, id, isTaken)
    if (!isTaken && isAsked) await letGoOf([asked])
    throw error
  }
  await taken(site, id, by, asOne(names))
  await letGoOf([asked])
}

/** It was taken: that is written down, and who scheduled it. Where somebody changed something meanwhile, it is taken back at once. */
const taken = async (site: Site, id: string, by: string | null, name: string): Promise<void> => {
  const row = { tenant: site.tenant, id }
  const code = await (await db()).transaction(async (tx) => {
    const [found] = await tx.select().from(mailings).where(its(row))
    if (!found) return undefined
    const { meeting } = await holding(tx, found)
    const [now_] = await tx.update(mailings).set({ name, asked: null, nextAt: sql`case when ${mailings.takenBackAt} is null then ${mailings.goesAt} else ${now} end` }).where(its(row)).returning()
    if (!now_.takenBackAt && by !== null) await writeDown(tx, meeting, by, { what: 'notice-scheduled', detail: { at: now_.goesAt!.toISOString(), to: now_.sentTo ?? 0 } })
    return meeting.code
  })
  noteWritten()
  if (code) await endOf(site, code)
}

/** Somebody who looks after deliveries stopped it there: of all that waited nothing does, and none of it was sent. */
const wasStopped = ({ waiting, cancelled, sent, letters }: Stand): boolean => waiting === 0 && cancelled > 0 && sent <= letters.mailed

/** Have it here as it is at the service that delivers it, where somebody there stopped it, or had it go at another time. Whether they did. */
export const follow = async (site: Site, { tenant, id }: Pick<Row, 'tenant' | 'id'>, stand: Stand): Promise<boolean> =>
  (await db()).transaction(async (tx) => {
    const [{ code }] = await tx.select({ code: mailings.meeting }).from(mailings).where(its({ tenant, id }))
    const { meeting, timeZone } = await holding(tx, { tenant, meeting: code })
    const [row] = await tx.select().from(mailings).where(and(its({ tenant, id }), isNotNull(mailings.name), isNull(mailings.takenBackAt), isNull(mailings.sentAt)))
    if (!row || (meeting.state !== 'planned' && meeting.state !== 'noticed')) return false
    if (wasStopped(stand)) {
      await tx.update(mailings).set({ takenBackAt: now, nextAt: null, lettersMailed: stand.letters.mailed }).where(its(row))
      if (row.what !== 'notice') return true
      // Whoever joined since doesn't get it by themselves.
      await tx.update(mailings).set({ takenBackAt: now, nextAt: now }).where(waitingOf(meeting))
      noteWritten()
      const after = await change(tx, meeting, { state: 'planned', noticedAt: null, noticeGoesAt: null, told: null })
      await planAhead(tx, after, timeZone)
      await tellWhoSends(tx, { ...after, noticeGoesAt: row.goesAt }, { by: null })
      return true
    }
    // One for whoever joined since goes when the notice does: see `joined-since.ts`.
    const at = row.what === 'notice' ? stand.goesAt : undefined
    if (!at || at.getTime() === row.goesAt!.getTime()) return false
    await tx.update(mailings).set({ goesAt: at, nextAt: at }).where(its(row))
    await planAhead(tx, await change(tx, meeting, { state: 'planned', noticedAt: null, noticeGoesAt: at }), timeZone)
    return true
  })

/** Nobody knows whether something that was asked of it was done: have it looked at again soon. */
export const lookAgain = async (row: Pick<Row, 'tenant' | 'id'>): Promise<void> => {
  await (await db()).update(mailings).set({ nextAt: inSeconds(waitAfter(2)) }).where(and(its(row), isNull(mailings.takenBackAt), isNull(mailings.sentAt)))
}

/** After this many tries its time is gone by, and what that service has to say of it changes nothing. */
const ASKED_AT_MOST = 6

/** See to one that is due: it was taken back, and that service is to be told; it was being handed in, and never got there; or its time has come. */
export const seeTo = async (site: Site, row: Row): Promise<Error | undefined> => {
  const again = async (error: unknown) => {
    await (await db()).update(mailings).set({ nextAt: inSeconds(waitAfter(row.attempts)) }).where(and(its(row), isNotNull(mailings.nextAt)))
    return withoutValues(error)
  }
  try {
    if (!row.takenBackAt && !row.name) await giveUp(site, row.id, true)
    if (row.takenBackAt || !row.name) {
      await endAll(site, row.meeting)
      return undefined
    }
    const stand = await standOf(site, row.name).catch((error: unknown) => {
      if (error instanceof SaidNo || row.attempts >= ASKED_AT_MOST) return undefined
      throw error
    })
    if (stand && (await follow(site, row, stand))) return undefined
    await (await db()).transaction(async (tx) => {
      await turnOver(tx, row.tenant, eq(meetings.code, row.meeting))
      const isOver = row.goesAt! <= new Date()
      await tx.update(mailings).set(isOver ? { sentAt: row.goesAt, nextAt: null } : { nextAt: row.goesAt }).where(and(its(row), isNull(mailings.takenBackAt)))
    })
    return undefined
  } catch (error) {
    if (!(error instanceof CouldNotAsk)) logError('[meetings] a notice that waits could not be seen to', error)
    return again(error)
  }
}
