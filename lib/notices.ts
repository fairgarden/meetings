import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm'
import { CouldNotAsk, orNothing, SaidNo } from './asking.ts'
import { openBlanks } from './blanks.ts'
import type { Did } from './changes.ts'
import { db, type Transaction } from './db.ts'
import { moveTo, standOf, type Stand } from './delivering.ts'
import { fileKey, keep } from './files.ts'
import { isToCome } from './kinds.ts'
import { bringAlong, notOn } from './joined-since.ts'
import { forgetSealed } from './live/holding.ts'
import { logError } from './log.ts'
import { callOff, isReady, mailLater, sendMailings } from './mailings.ts'
import { accountsOf, askNoticeAgain, changedSince, changeMeeting, isPurposeTooLate, meetingAt, NotDone, refreshRoster, toldOf, wholeMeeting, type Item, type Mailing, type Meeting, type WholeMeeting } from './meetings.ts'
import { carryIn } from './next-agenda.ts'
import { NoPrinterError } from './pdf.ts'
import { bookingsOf, isPlaceOpen, tellToTell, toTell } from './placing.ts'
import { canGoAt } from './notice-times.ts'
import { noticeDueIs, planAhead } from './planned-ahead.ts'
import type { Asked, Who } from './rights.ts'
import { attendees, items, mailings, meetings } from './schema.ts'
import { inOtherWords, keepSent, keepTold, versionsAt } from './sent.ts'
import { serviceUrl } from './services.ts'
import type { Site } from './site.ts'
import { wallAt } from './times.ts'
import { unsentOf, type ToldOf } from './unsent.ts'
import { endAll, endOf, follow, handOver, hasReached, isWaiting, lookAgain, noticeOf, sentByNow, takeBack, takenBackOf, waitFor } from './waiting-notice.ts'
import { isWordless, talkAboutTheRest } from './year/asking.ts'
import { bringYearIfAtAll } from './year/bringing.ts'

/**
 * Telling everybody a meeting is of: when and where it is and what it is about;
 * later, that some of that has changed; or that it is called off. Where no
 * service delivers email it is marked as given all the same, and whoever keeps
 * the meeting prints it and hands it out.
 */

/** What everybody has to know and nobody has said yet. The first four keep the notice from going. */
export type Missing = 'where' | 'place' | 'opens' | 'purpose' | 'blanks' | 'words' | 'whose' | 'agenda' | 'chair' | 'secretary'

/** What is on the agenda with something in it still to be filled in. */
export const withBlanks = (items: readonly Item[]): Item[] => items.filter(({ state, filled }) => state === 'on' && filled !== null && openBlanks(filled).length > 0)

/** What nobody has said what to vote on, and what there is to do that nobody has said whose it is. */
export const withoutWords = (items: readonly Item[]): Item[] => items.filter((one) => one.kind === 'motion' && isWordless(one))
export const withoutCommittee = (items: readonly Item[]): { item: Item; title: string }[] =>
  items.flatMap((item) => (item.state === 'on' && item.outcome === null ? (item.work ?? []).flatMap(({ committee, tasks }) => (committee === '' ? tasks.map(({ title }) => ({ item, title })) : [])) : []))

/** What is to be put right before the notice goes, or had better be. */
export const missingIn = ({ meeting, items }: Pick<WholeMeeting, 'meeting' | 'items'>, { asksForWords = false }: { /** Its notice has to say what is to be decided: see `noticeAsksForWords`. */ asksForWords?: boolean } = {}): Missing[] => [
  ...(meeting.placeIs || meeting.joinUrl ? [] : (['where'] as const)),
  // Nobody there has said yes: it could not be held where the notice says.
  ...(isPlaceOpen(meeting) ? (['place'] as const) : []),
  // Everybody would stand before a locked door.
  ...(meeting.nobodyOpens ? (['opens'] as const) : []),
  ...(meeting.kind === 'special' && !meeting.purpose ? (['purpose'] as const) : []),
  ...(asksForWords && withBlanks(items).length > 0 ? (['blanks'] as const) : []),
  ...(withoutWords(items).length > 0 ? (['words'] as const) : []),
  ...(withoutCommittee(items).length > 0 ? (['whose'] as const) : []),
  ...(meeting.kind !== 'special' && !items.some(({ state }) => state === 'on') ? (['agenda'] as const) : []),
  ...(meeting.chair ? [] : (['chair'] as const)),
  ...(meeting.secretary ? [] : (['secretary'] as const)),
]
const HOLDS_IT_UP: readonly Missing[] = ['where', 'place', 'opens', 'purpose']
/** What keeps it from going, of what is missing. */
export const holdingUp = (missing: readonly Missing[]): Missing[] => missing.filter((one) => HOLDS_IT_UP.includes(one))
export const canGo = (missing: readonly Missing[]): boolean => holdingUp(missing).length === 0

/** How long one waits for its agenda to be printed. After that it goes without. */
const PRINTED_WITHIN_MS = 90_000

/** Who is on the body may have changed since the meeting was scheduled, and with that whether anybody gets in: looked up before anything is held. */
const lookWhoIsOn = async (site: Site, code: string): Promise<void> => {
  const meeting = await meetingAt(site.tenant, code)
  if (meeting?.state !== 'planned' || isWaiting(meeting)) return
  await refreshRoster(site, meeting, { matters: true })
  await askNoticeAgain(site, code)
}

/** One that was taken back is to be so at the service that delivers it too, before another goes: or some would have two. */
const isBack = async (site: Site, code: string): Promise<void> => {
  try {
    await endAll(site, code)
  } catch (error) {
    throw inTheWay(error, 'not-reached')
  }
}

/** The first time somebody presses *Send the Notice* it goes, and any other time that is done already. Gives back which mailing it is, for what is printed with it. */
export const sendNotice = async (site: Site, code: string, who: Who): Promise<string | undefined> => {
  const { tenant } = site
  await lookWhoIsOn(site, code)
  await isBack(site, code)
  const versions = await versionsAt(site, code)
  let mailing: string | undefined
  await changeMeeting(site, code, who, 'send-notice', {}, async (tx, { meeting, timeZone }) => {
    if (meeting.state !== 'planned' || isWaiting(meeting)) return undefined
    if (!canGo(missingIn({ meeting, items: [] }))) throw new NotDone('wrong')
    await talkAboutTheRest(tx, meeting)
    await keepSent(tx, meeting, versions)
    const noticedAt = new Date()
    const now: Meeting = { ...meeting, state: 'noticed', noticedAt, told: toldOf(meeting) }
    await tx.update(meetings).set({ state: now.state, noticedAt, told: now.told }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
    if (serviceUrl(site, 'delivery')) mailing = await mailLater(tx, { tenant, meeting: code, what: 'notice', at: new Date(Date.now() + PRINTED_WITHIN_MS), expiresAt: meeting.startsAt })
    await planAhead(tx, now, timeZone)
    return { what: 'noticed', detail: { to: (await accountsOf(tx, tenant, code)).length } }
  })
  return mailing
}

/** What a service said, as what became of a form. */
const inTheWay = (error: unknown, otherwise: NotDone['why']): unknown => {
  if (error instanceof CouldNotAsk) return new NotDone('not-reached')
  if (!(error instanceof SaidNo)) return error
  logError('[meetings] a notice was turned away', error)
  return new NotDone(otherwise)
}

/**
 * Have the notice go at a time. The service that delivers it is given it at
 * once, as it will be, so that its letters can be printed and mailed until
 * then: from here on what it says stays as it is, or it is taken back. Where it
 * can't be handed in it is not scheduled. Whoever comes second finds that it is.
 */
export const scheduleNotice = async (site: Site, code: string, who: Who, goesAt: Date, print: () => Promise<Uint8Array>): Promise<void> => {
  const { tenant } = site
  await lookWhoIsOn(site, code)
  await isBack(site, code)
  const versions = await versionsAt(site, code)
  let mailing: string | undefined
  await changeMeeting(site, code, who, 'send-notice', {}, async (tx, { meeting, timeZone }) => {
    if (meeting.state !== 'planned' || isWaiting(meeting)) return undefined
    if (!canGo(missingIn({ meeting, items: [] })) || !canGoAt(goesAt, meeting)) throw new NotDone('wrong')
    await talkAboutTheRest(tx, meeting)
    await keepSent(tx, meeting, versions)
    mailing = await waitFor(tx, meeting, goesAt, timeZone)
    // Said once it is: nobody has it yet.
    return undefined
  })
  if (!mailing) return
  const id = mailing
  try {
    await handOver(site, id, who.sub, () => printed(site, id, print))
  } catch (error) {
    throw inTheWay(error, 'turned-away')
  }
}

/** The one that waits for its time, for whoever may do something about it. */
const theOneThatWaits = async (site: Site, code: string, who: Who, isRight: (meeting: Meeting) => boolean): Promise<Mailing & { name: string }> => {
  await changeMeeting(site, code, who, 'send-notice', {}, async (_, { meeting }) => {
    if (!isWaiting(meeting)) throw new NotDone(isToCome(meeting.state) ? 'moved-on' : 'over')
    if (!isRight(meeting)) throw new NotDone('wrong')
    return undefined
  })
  const waits = noticeOf((await wholeMeeting(site.tenant, code))?.mailings ?? [])
  // Somebody is just handing it in.
  if (!waits?.name) throw new NotDone('moved-on')
  return { ...waits, name: waits.name }
}

/** Have it go at another time than it was given; its letters stay as they are. `at` that has passed is now. */
const move = async (site: Site, code: string, who: Who, at: Date, isRight: (meeting: Meeting) => boolean, then: (tx: Transaction, meeting: Meeting, waits: Mailing, timeZone: string) => Promise<Did>): Promise<void> => {
  const waits = await theOneThatWaits(site, code, who, isRight)
  try {
    await moveTo(site, waits.name, at)
  } catch (error) {
    // It went meanwhile, or somebody there stopped it; or nobody knows whether it goes at the other time now. What is so there is so here.
    const stand = await orNothing(standOf(site, waits.name)).catch(() => undefined)
    if (stand && (await follow(site, waits, stand))) return
    if (!stand) await lookAgain(waits)
    if (error instanceof SaidNo && error.code === 409) throw new NotDone('moved-on')
    throw inTheWay(error, 'too-far')
  }
  await changeMeeting(site, code, who, 'send-notice', {}, async (tx, { meeting, timeZone }) => (isWaiting(meeting) ? then(tx, meeting, waits, timeZone) : undefined))
}
const itself = ({ tenant, id }: Mailing) => and(eq(mailings.tenant, tenant), eq(mailings.id, id))

export const changeWhen = async (site: Site, code: string, who: Who, goesAt: Date): Promise<void> => {
  await move(site, code, who, goesAt, (meeting) => canGoAt(goesAt, meeting), async (tx, meeting, waits, timeZone) => {
    await tx.update(mailings).set({ goesAt, nextAt: goesAt }).where(itself(waits))
    await tx.update(meetings).set({ noticeGoesAt: goesAt }).where(and(eq(meetings.tenant, meeting.tenant), eq(meetings.code, code)))
    await planAhead(tx, { ...meeting, noticeGoesAt: goesAt }, timeZone)
    return { what: 'notice-moved', detail: { at: goesAt.toISOString() } }
  })
  await bringAlong(site, code, goesAt)
}

/** Have it go now, and not wait for its time. */
export const sendItNow = async (site: Site, code: string, who: Who): Promise<void> => {
  const at = new Date()
  await move(site, code, who, at, () => true, async (tx, meeting, waits, timeZone) => {
    await tx.update(mailings).set({ goesAt: at, sentAt: at, nextAt: null }).where(itself(waits))
    const now: Meeting = { ...meeting, state: 'noticed', noticedAt: at, noticeGoesAt: null }
    await tx.update(meetings).set({ state: now.state, noticedAt: at, noticeGoesAt: null }).where(and(eq(meetings.tenant, meeting.tenant), eq(meetings.code, code)))
    await planAhead(tx, now, timeZone)
    return { what: 'noticed', detail: { to: waits.sentTo ?? 0 } }
  })
  await bringAlong(site, code, at)
}

/** Have the notice that went go to whoever joined since as well. The first time somebody presses that it goes, and any other time it did. */
export const sendToJoined = async (site: Site, code: string, who: Who): Promise<void> => {
  const { tenant } = site
  let isThere = false
  await changeMeeting(site, code, who, 'send-notice', {}, async (tx, { meeting }) => {
    if (meeting.state !== 'noticed' || !serviceUrl(site, 'delivery')) return undefined
    const of = <Table extends typeof mailings | typeof attendees>(table: Table) => and(eq(table.tenant, tenant), eq(table.meeting, code))
    const all = await tx.select().from(mailings).where(of(mailings)).orderBy(asc(mailings.nth))
    const whom = notOn({ mailings: all.map((one) => sentByNow(one)), attendees: await tx.select().from(attendees).where(of(attendees)) }).flatMap(({ account }) => account ?? [])
    if (whom.length === 0) return undefined
    // The agenda as it was printed last.
    const printed = all.findLast(({ what, takenBackAt, printed: its }) => (what === 'notice' || what === 'correction') && takenBackAt === null && its !== null)?.printed
    await mailLater(tx, { tenant, meeting: code, what: 'notice-besides', at: new Date(), expiresAt: meeting.startsAt, whom, printed })
    isThere = true
    return { what: 'notice-besides', detail: { to: whom.length } }
  })
  if (isThere) await sendMailings(site).catch((error: unknown) => logError('[meetings] what somebody who joined is to be told could not be', error))
}

/** Have it not go at all, for now. With `ordering` it is for whoever may put the agenda in order too: they can't while it waits. */
export const takeBackNotice = async (site: Site, code: string, who: Who, ordering?: Pick<Asked, 'mayOrder'>): Promise<void> =>
  changeMeeting(site, code, who, ordering ? 'order' : 'send-notice', { ...ordering }, async (tx, { meeting, timeZone }) => {
    if (!isWaiting(meeting)) {
      if (meeting.state === 'planned') return undefined
      throw new NotDone('moved-on')
    }
    await takeBack(tx, meeting, timeZone, { by: who.sub })
    return { what: 'notice-taken-back', detail: {} }
  })

/** Tell everybody what is not any more as they were told. Nothing where there is nothing of that kind. */
export const sendCorrection = async (site: Site, code: string, who: Who): Promise<string | undefined> => {
  const { tenant } = site
  await askNoticeAgain(site, code)
  const versions = await versionsAt(site, code)
  let mailing: string | undefined
  await changeMeeting(site, code, who, 'send-notice', {}, async (tx, { meeting, timeZone }) => {
    if (meeting.state !== 'noticed') return undefined
    for (const [id, { version }] of versions) if (version !== null) await tx.update(items).set({ version }).where(and(eq(items.tenant, tenant), eq(items.id, id)))
    const drafts = inOtherWords(await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), eq(items.kind, 'amendment'))))
    if (changedSince(meeting).length === 0 && drafts.length === 0) return undefined
    if (!canGo(missingIn({ meeting, items: [] }))) throw new NotDone('wrong')
    if (isPurposeTooLate(meeting, timeZone)) throw new NotDone('purpose-too-late')
    await tx.update(meetings).set({ told: toldOf(meeting) }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
    await keepTold(tx, meeting, drafts, versions, { isLate: noticeDueIs(meeting, timeZone) === 'late' })
    if (serviceUrl(site, 'delivery')) mailing = await mailLater(tx, { tenant, meeting: code, what: 'correction', at: new Date(Date.now() + PRINTED_WITHIN_MS), expiresAt: meeting.startsAt, before: { ...meeting.told!, drafts: drafts.map(({ id }) => id) } })
    return { what: 'corrected', detail: { to: (await accountsOf(tx, tenant, code)).length } }
  })
  return mailing
}

/** Call a meeting off. Whoever was told of it is told of that. */
export const cancelMeeting = async (site: Site, code: string, who: Who, because: string | null): Promise<void> => {
  const { tenant } = site
  let takenBack: string[] = []
  await changeMeeting(site, code, who, 'cancel', {}, async (tx, { meeting, timeZone }) => {
    if (!isToCome(meeting.state)) return undefined
    const now: Meeting = { ...meeting, state: 'cancelled', cancelledAt: new Date(), cancelledBecause: because }
    await tx.update(meetings).set({ state: now.state, cancelledAt: now.cancelledAt, cancelledBecause: because }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
    // One that is on its way may have reached somebody. Of one that waits for its time that is known once it is taken back: see `waiting-notice.ts`.
    const went = hasReached((await tx.select().from(mailings).where(and(eq(mailings.tenant, tenant), eq(mailings.meeting, code)))).map((one) => sentByNow(one)))
    await callOff(tx, tenant, code)
    await forgetSealed(tx, tenant, code)
    if (isWaiting(meeting)) await takeBack(tx, { ...now, noticeGoesAt: meeting.noticeGoesAt }, timeZone, { by: who.sub })
    else await planAhead(tx, now, timeZone)
    // Somebody keeps a room free for it.
    if (toTell(now, await bookingsOf(tx, tenant, [code])).length > 0) await tellToTell(tx, now, who.sub)
    if (went) await mailLater(tx, { tenant, meeting: code, what: 'cancellation', at: new Date(), expiresAt: meeting.startsAt })
    // What was on its agenda comes up at the next one, where that is there already. One that is scheduled later begins with it.
    takenBack = await carryIn(tx, now, who.sub)
    return { what: 'cancelled', detail: {} }
  })
  for (const one of takenBack) await endOf(site, one)
  // What the year had for it is for another one now.
  const its = await meetingAt(tenant, code)
  if (its) await bringYearIfAtAll(site, its.body)
}

/** Whether calling it off is told to anybody: only where somebody has the notice, by email or in a letter. */
export const wasTold = ({ mailings: all }: Pick<WholeMeeting, 'mailings'>): boolean => hasReached(all)

/** Print what goes with a mailing, and keep it: undefined where it can't be, and that goes without. */
const printed = async ({ tenant }: Site, mailing: string, print: () => Promise<Uint8Array>): Promise<string | undefined> => {
  try {
    const key = fileKey(tenant, 'mailings', mailing)
    await keep(key, await print(), 'application/pdf')
    return key
  } catch (error) {
    if (error instanceof NoPrinterError) console.warn('[meetings] a notice goes without its agenda as a file, since there is nothing to print it with')
    else logError('[meetings] an agenda could not be printed, and the notice goes without it', error)
    return undefined
  }
}

/** Print what goes with a mailing, and have it go. One that can't be printed goes without. Gives back whether something could not be sent. */
export const printAndSend = async (site: Site, mailing: string, print: () => Promise<Uint8Array>): Promise<boolean> => {
  await isReady(site.tenant, mailing, await printed(site, mailing, print))
  return sendMailings(site).catch((error: unknown) => {
    logError('[meetings] what everybody is to be told could not be', error)
    return false
  })
}

/** One thing there is to do before a meeting. Each has words of its own on the page of it. */
export interface Step {
  what: 'opens' | 'again' | 'where' | 'purpose' | 'runs' | 'agenda' | 'place' | 'waiting' | 'notice' | 'letters' | 'correction' | 'print'
  /** One that is `set` waits for its time, and for nobody. One that is `unsent` was done, and the service that delivers it has yet to take it. */
  is: 'to-do' | 'done' | 'late' | 'set' | 'unsent'
}

/** Its notice was to go at a time and was taken back, and has yet to be scheduled again. */
export const isToGoAgain = ({ meeting, mailings: all }: Pick<WholeMeeting, 'meeting' | 'mailings'>): boolean => meeting.state === 'planned' && !isWaiting(meeting) && takenBackOf(all).length > 0

/** The same of many, by their codes. */
export const toGoAgain = async (tenant: string, those: readonly Meeting[]): Promise<Set<string>> => {
  const codes = those.filter((one) => one.state === 'planned' && !isWaiting(one)).map(({ code }) => code)
  if (codes.length === 0) return new Set()
  const rows = await (await db())
    .selectDistinct({ meeting: mailings.meeting })
    .from(mailings)
    .where(and(eq(mailings.tenant, tenant), inArray(mailings.meeting, codes), eq(mailings.what, 'notice'), isNotNull(mailings.takenBackAt), isNotNull(mailings.name)))
  return new Set(rows.map(({ meeting }) => meeting))
}

/** What is left to do before a meeting, in order, for whoever keeps it. `letters` is how many of its notice there are, where that was given a time and it could be asked. From when it was to begin there is nothing before it any more. */
export const stepsBefore = (whole: Pick<WholeMeeting, 'meeting' | 'items' | 'mailings' | 'timeZone'>, letters?: Stand['letters'], now = new Date()): Step[] => {
  const { meeting, items, mailings: all, timeZone } = whole
  if (!isToCome(meeting.state) || meeting.startsAt <= now) return []
  const isSet = isWaiting(meeting)
  const isAgain = isToGoAgain(whole)
  const goesAt = noticeOf(all)?.goesAt
  const isPastMailing = goesAt != null && wallAt(now, timeZone).day > wallAt(goesAt, timeZone).day
  const missing = missingIn(whole)
  const isLate = noticeDueIs(meeting, timeZone, now) === 'late'
  const isMissing = (...which: Missing[]) => which.some((one) => missing.includes(one))
  const unsent = unsentOf(whole)
  const isUnsent = (which: ToldOf) => unsent.some(({ what }) => what === which)
  const step = (what: Step['what'], isDone: boolean): Step => ({ what, is: isDone ? 'done' : 'to-do' })
  return [
    // Before all else: it is booked, and nobody gets in.
    ...(isMissing('opens') ? [{ what: 'opens', is: isLate && meeting.state === 'planned' ? 'late' : 'to-do' } satisfies Step] : []),
    // Everything was ready, and somebody thinks that it is seen to.
    ...(isAgain ? [{ what: 'again', is: isLate ? 'late' : 'to-do' } satisfies Step] : []),
    // First of the rest, since somebody else's answer takes days, and everything else can be done meanwhile. One that needs no booking, or is only a call, has nothing to do about it.
    ...(isMissing('place') ? [{ what: 'place', is: isLate ? 'late' : 'to-do' } satisfies Step] : meeting.placeIs === 'booked' && !isMissing('opens') ? [step('place', true)] : []),
    ...(isMissing('where') ? [step('where', false)] : []),
    ...(isMissing('purpose') ? [step('purpose', false)] : []),
    ...(isMissing('chair', 'secretary') ? [step('runs', false)] : []),
    ...(meeting.kind === 'special' ? [] : [step('agenda', (meeting.state === 'noticed' || isSet) && !isMissing('agenda'))]),
    ...(isAgain ? [] : [{ what: 'notice', is: meeting.state === 'noticed' ? (isUnsent('notice') ? 'unsent' : 'done') : isSet ? 'set' : isLate ? 'late' : 'to-do' } satisfies Step]),
    ...(letters && letters.toMail + letters.mailed > 0 ? [{ what: 'letters', is: letters.toMail === 0 ? 'done' : isPastMailing ? 'late' : 'to-do' } satisfies Step] : []),
    // Of another day, or another purpose, everybody is told in time like of the first.
    ...(changedSince(meeting).length > 0 || (meeting.state === 'noticed' && inOtherWords(items).length > 0) ? [{ what: 'correction', is: isLate && changedSince(meeting).some((which) => which === 'startsAt' || which === 'purpose') ? 'late' : 'to-do' } satisfies Step] : isUnsent('correction') ? [{ what: 'correction', is: 'unsent' } satisfies Step] : []),
    ...(items.some(({ state }) => state === 'asked') ? [step('waiting', false)] : []),
    step('print', false),
  ]
}

/** How many it goes to, and how many it can't reach. */
export const reachOf = ({ meeting, attendees }: Pick<WholeMeeting, 'meeting' | 'attendees'>): { to: number; without: number; /** Those of them who are on the list here by name. */ names: string[] } => {
  const without = attendees.filter(({ account }) => account === null)
  return { to: attendees.length - without.length, without: without.length + meeting.withoutAccount, names: without.flatMap(({ name }) => (name ? [name] : [])) }
}

export const isDelivered = (site: Site): boolean => serviceUrl(site, 'delivery') !== undefined
