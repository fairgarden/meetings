import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, exists, gt, gte, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm'
import { orNothing, SaidNo } from './asking.ts'
import { standingIn } from './ballots/asked.ts'
import { filledSince, type FilledBy } from './ballots/filled.ts'
import { planElections, standAgain } from './ballots/planning.ts'
import { askForBookers } from './bookers.ts'
import { bodiesOf, isAmong, isBodyRef, isSameBody, MEMBERSHIP, nameOfBody, seatsOf, type BodyRef } from './bodies.ts'
import { carriedOver, type LastMeeting, type Line } from './carry-over.ts'
import type { Did } from './changes.ts'
import { newCode } from './code.ts'
import type { Dated } from './in-words.ts'
import { isPreview } from './config.ts'
import { db, type Executor, type Transaction } from './db.ts'
import { isToCome, purposeOf, TO_COME, type Booker, type MeetingKind, type Told } from './kinds.ts'
import { handInBesides, waitBesides } from './joined-since.ts'
import { isCalled } from './live/electing.ts'
import { handedTo, isWithOthers, settleWhere } from './minutes/handing.ts'
import { bringLate, bringOver, calledOffAfter, carryAgain, leftFor, withoutOthers } from './next-agenda.ts'
import { bringYearIfAtAll } from './year/bringing.ts'
import { NotDone } from './not-done.ts'
import { namesOf, type Standing } from './people.ts'
import { agendaClosesBefore, noticeFor, noticeNow, orderOfBusiness } from './planning-rules.ts'
import { seeWhoOpens, tellNobodyOpens } from './opening.ts'
import { bookingsOf, FOR_ALL, isPlaceOpen, mustBeUsable, settle, takeWhere, tellBookers, tellToTell, toTell, type PlaceForAll, type Where } from './placing.ts'
import { noticeDueIs, planAhead, remindOfPlace } from './planned-ahead.ts'
import { linkBack } from './referrals/linking.ts'
import { bringAsked } from './referrals/sending.ts'
import { bookersOf, keeps, keepsBody, may, type Action, type Asked, type Who } from './rights.ts'
import { rosterOf, type Roster, type RosterPerson } from './rosters.ts'
import { attendees, changes, files, items, mailings, meetings, places, sections, settings } from './schema.ts'
import { isSame } from './same.ts'
import type { Site } from './site.ts'
import { addDays, instantAt, isTimeZone, wallAt, type Wall } from './times.ts'
import { asOfNow, endOf, isWaiting, saysNow, sentByNow, takeBackIfOther, turnOver } from './waiting-notice.ts'

/**
 * The meetings of a site: scheduled, changed, and read.
 *
 * Nothing about one is changed but through `changeMeeting`. It holds the
 * meeting's row, so that two who press at once come one after the other; looks
 * whether whoever does it may, by what the meeting is by then; and writes down
 * what they did. What the documents and the other services say is asked for
 * before that, since nobody waits for a service while holding a row.
 */

export type Meeting = typeof meetings.$inferSelect
export type Section = typeof sections.$inferSelect
export type Item = typeof items.$inferSelect
export type Attendee = typeof attendees.$inferSelect
export type File = typeof files.$inferSelect
export type Change = typeof changes.$inferSelect
export type Mailing = typeof mailings.$inferSelect

export { NotDone }

/** Somebody with what they sit on, as the documents have it now. */
export const whoIs = async (site: Site, standing: Standing): Promise<Who> => ({ sub: standing.sub, seats: await seatsOf(site, standing) })

/** The time zone a site's meetings are held in. Null before the first was scheduled, as that is when it is asked. */
export const timeZoneOf = async (tenant: string): Promise<string | null> => (await (await db()).select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant)))[0]?.timeZone ?? null

const its = (tenant: string, code: string) => and(eq(meetings.tenant, tenant), eq(meetings.code, code))

/** A meeting with all there is of it but what is in its files. */
export interface WholeMeeting {
  meeting: Meeting
  timeZone: string
  /** Where it is, with what everybody is told of that. */
  at: PlaceForAll | null
  sections: Section[]
  items: Item[]
  files: File[]
  attendees: Attendee[]
  mailings: Mailing[]
  /** Who stands in each election, by the item it is. */
  standing: ReadonlyMap<string, readonly string[]>
  /** And who was elected before it after all, where there is nobody left to elect. */
  filled: ReadonlyMap<string, FilledBy>
}

export const wholeIn = async (database: Executor, tenant: string, code: string): Promise<WholeMeeting | undefined> => {
  const [found] = await database.select({ meeting: meetings, timeZone: settings.timeZone }).from(meetings).innerJoin(settings, eq(settings.tenant, meetings.tenant)).where(its(tenant, code))
  if (!found) return undefined
  const of = <Table extends typeof sections | typeof items | typeof attendees | typeof mailings>(table: Table) => and(eq(table.tenant, tenant), eq(table.meeting, code))
  const [at = null] = found.meeting.placeId ? await database.select(FOR_ALL).from(places).where(and(eq(places.tenant, tenant), eq(places.id, found.meeting.placeId))) : []
  const ownSections = await database.select().from(sections).where(of(sections)).orderBy(asc(sections.position))
  const ownItems = await database.select().from(items).where(of(items)).orderBy(asc(items.position))
  const ownFiles = ownItems.length > 0 ? await database.select().from(files).where(and(eq(files.tenant, tenant), inArray(files.item, ownItems.map(({ id }) => id)))).orderBy(asc(files.position)) : []
  const people = await database.select().from(attendees).where(of(attendees)).orderBy(sql`lower(${attendees.name}) nulls last`, asc(attendees.id))
  const standing = await standingIn(database, tenant, ownItems.flatMap(({ id, kind }) => (kind === 'election' ? [id] : [])))
  const filled = await filledSince(database, tenant, ownItems)
  const sent = await database.select().from(mailings).where(of(mailings)).orderBy(asc(mailings.nth))
  return { ...found, meeting: asOfNow(found.meeting), at, sections: ownSections, items: ownItems, files: ownFiles, attendees: people, mailings: sent.map((one) => sentByNow(one)), standing, filled }
}
export const wholeMeeting = async (tenant: string, code: string): Promise<WholeMeeting | undefined> => wholeIn(await db(), tenant, code)

/** Whose meeting it is. */
export const bodyOf = async (tenant: string, code: string): Promise<string | undefined> => (await (await db()).select({ body: meetings.body }).from(meetings).where(its(tenant, code)))[0]?.body

/** One by itself, as it is now. */
export const meetingAt = async (tenant: string, code: string): Promise<Meeting | undefined> => {
  const [meeting] = await (await db()).select().from(meetings).where(its(tenant, code))
  return meeting && asOfNow(meeting)
}

/** What was changed about one, the last first. */
export const changesOf = async (tenant: string, code: string, most = 50): Promise<Change[]> =>
  (await db()).select().from(changes).where(and(eq(changes.tenant, tenant), eq(changes.meeting, code))).orderBy(desc(changes.revision)).limit(most)

/** How long after it was to begin one that nobody opened is still among those to come. */
const STILL_TO_COME = sql`interval '1 day'`
export const isNotPast = (): SQL => gt(meetings.endsAt, sql`now() - ${STILL_TO_COME}`)

/** Which meetings somebody has to do with, by body: a committee can go by another id than it did then, so that is looked at here. */
const seen = (who: Who, all: readonly Meeting[]): Meeting[] => all.filter((meeting) => may('see', who, meeting)).map((meeting) => asOfNow(meeting))

/** Every meeting to come that they may see, the next first. One that was called off is among them until its day is over. */
export const meetingsToCome = async (tenant: string, who: Who): Promise<Meeting[]> =>
  seen(
    who,
    await (await db())
      .select()
      .from(meetings)
      .where(and(eq(meetings.tenant, tenant), ne(meetings.state, 'adjourned'), isNotPast()))
      .orderBy(asc(meetings.startsAt), asc(meetings.code))
  )

/** Those that are over, the last first. */
export const meetingsOver = async (tenant: string, who: Who, most = 200): Promise<Meeting[]> =>
  seen(
    who,
    await (await db())
      .select()
      .from(meetings)
      .where(and(eq(meetings.tenant, tenant), or(eq(meetings.state, 'adjourned'), and(ne(meetings.state, 'cancelled'), lt(meetings.endsAt, sql`now() - ${STILL_TO_COME}`)))))
      .orderBy(desc(meetings.startsAt), asc(meetings.code))
      .limit(most)
  )

/** What somebody said of these meetings, whether they come. */
export const answersOf = async (tenant: string, sub: string, codes: readonly string[]): Promise<Map<string, Attendee>> => {
  if (codes.length === 0) return new Map()
  const rows = await (await db()).select().from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.account, sub), inArray(attendees.meeting, [...codes])))
  return new Map(rows.map((row) => [row.meeting, row]))
}

/** How many items of each of these wait for the meeting's own yes. */
export const howManyWait = async (tenant: string, codes: readonly string[]): Promise<Map<string, number>> => {
  if (codes.length === 0) return new Map()
  const rows = await (await db())
    .select({ meeting: items.meeting, many: sql<number>`count(*)::int` })
    .from(items)
    .where(and(eq(items.tenant, tenant), inArray(items.meeting, [...codes]), eq(items.state, 'asked')))
    .groupBy(items.meeting)
  return new Map(rows.map(({ meeting, many }) => [meeting, many]))
}

/** A body's meetings before a moment, the last first, but for those that were called off with nothing on them. */
export const earlierOf = async (database: Executor, tenant: string, body: string, before: Date): Promise<Meeting[]> => {
  const hadAny = exists(database.select({ id: items.id }).from(items).where(and(eq(items.tenant, meetings.tenant), eq(items.meeting, meetings.code))))
  const earlier = await database
    .select()
    .from(meetings)
    .where(and(eq(meetings.tenant, tenant), lt(meetings.startsAt, before), or(ne(meetings.state, 'cancelled'), hadAny)))
    .orderBy(desc(meetings.startsAt))
    .limit(300)
  return earlier.filter((one) => isSameBody(one.body, body))
}
/** How long one is to take, in minutes. */
export const lastsOf = ({ startsAt, endsAt }: Pick<Meeting, 'startsAt' | 'endsAt'>): number => Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000)

/** The last there is of a body's, held or to come: any, and one that was held on a day of its own. And when those to come are. */
export const latestOf = async (tenant: string, body: string): Promise<{ last?: Meeting; lastRegular?: Meeting; toCome: Date[] }> => {
  const all = (await earlierOf(await db(), tenant, body, new Date('9999-01-01'))).filter(({ state }) => state !== 'cancelled')
  return { last: all[0], lastRegular: all.find(({ kind }) => kind !== 'special'), toCome: all.filter(({ state }) => isToCome(state)).map(({ startsAt }) => startsAt) }
}
/** What a meeting's agenda came to, for the next one to go on from. */
export const agendaOf = async (database: Executor, tenant: string, { code, state, startsAt, startedAt }: Meeting): Promise<LastMeeting> => {
  const whole = await wholeIn(database, tenant, code)
  return { code, state, ...(whole ? { day: wallAt(startedAt ?? startsAt, whole.timeZone).day } : {}), sections: whole?.sections ?? [], items: whole?.items ?? [] }
}
/** The meeting that one's agenda was begun from, with its own. */
export const previousOf = async (tenant: string, { previous }: Pick<Meeting, 'previous'>): Promise<LastMeeting | undefined> => {
  if (!previous) return undefined
  const database = await db()
  const [meeting] = await database.select().from(meetings).where(its(tenant, previous))
  return meeting && agendaOf(database, tenant, meeting)
}
/** When each of these was, by its code: for "the minutes of January 12". One that was held is of the day that it was held on. */
export const datesOf = async (tenant: string, codes: Iterable<string | null>): Promise<Map<string, Dated>> => {
  const wanted = [...new Set([...codes].filter((code) => code !== null))]
  if (wanted.length === 0) return new Map()
  const { code, startsAt, startedAt, title, body, bodyName, kind } = meetings
  const rows = await (await db()).select({ code, startsAt, startedAt, title, body, bodyName, kind }).from(meetings).where(and(eq(meetings.tenant, tenant), inArray(code, wanted)))
  const timeZone = rows.length > 1 ? ((await timeZoneOf(tenant)) ?? 'UTC') : 'UTC'
  const those = rows.map(({ startsAt, startedAt, code, ...called }) => ({ code, at: startedAt ?? startsAt, called, day: wallAt(startedAt ?? startsAt, timeZone).day }))
  // Two of one day are told apart by what they are called.
  return new Map(those.map(({ code, at, called, day }) => [code, { at, ...(those.some((one) => one.code !== code && one.day === day) ? { called } : {}) }]))
}

/** Write down who changed what about a meeting, with its next `revision`. */
export const writeDown = async (tx: Transaction, { tenant, code, revision: before }: Pick<Meeting, 'tenant' | 'code' | 'revision'>, by: string, did: Did): Promise<void> => {
  const revision = before + 1
  await tx.update(meetings).set({ revision }).where(its(tenant, code))
  await tx.insert(changes).values({ tenant, meeting: code, revision, by, what: did.what, detail: did.detail as Record<string, unknown> })
}

/** What somebody does with what is theirs, or could be anybody's. It is no change to a notice that waits, any more than to one that has gone: only whoever keeps the meeting makes one. */
const OWN: readonly Action[] = ['ask', 'change-item', 'add-files', 'report', 'take-back']

/**
 * Change something about a meeting. `apply` is given the meeting as it is by
 * then, and says what it did, for everybody who keeps it to read; undefined
 * where there was nothing to do. Throws `NotDone`.
 *
 * Where its notice waits for its time, and says something else than is so with
 * this, or nobody who can open the place is coming any more, that is taken back.
 */
export const changeMeeting = async (
  site: Site,
  code: string,
  who: Who,
  action: Action,
  { item: which, ...asked }: { /** The item it is about, by its id. */ item?: string } & Pick<Asked, 'mayOrder' | 'mayBook'>,
  apply: (tx: Transaction, its: { meeting: Meeting; timeZone: string; item?: Item }) => Promise<Did | undefined>
): Promise<void> => {
  const { tenant } = site
  const isTakenBack = await (await db()).transaction(async (tx) => {
    await turnOver(tx, tenant, eq(meetings.code, code))
    const [meeting] = await tx.select().from(meetings).where(its(tenant, code)).for('update')
    if (!meeting) throw new NotDone('gone')
    const [item] = which === undefined ? [] : await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), eq(items.id, which)))
    if (which !== undefined && !item) throw new NotDone('gone')
    const [expected] = await tx.select({ id: attendees.id }).from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code), eq(attendees.account, who.sub)))
    const about = { ...asked, isExpected: expected !== undefined, ...(item ? { item } : {}) }
    // Whoever books its place can be somebody who is not to know the rest.
    if (!may('see', who, meeting, about) && !may(action, who, meeting, about)) throw new NotDone('gone')
    if (!may(action, who, meeting, about)) throw new NotDone(isToCome(meeting.state) ? 'not-yours' : meeting.state === 'gathering' || meeting.state === 'inSession' ? 'begun' : 'over')
    const [{ timeZone }] = await tx.select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant))
    const said = isWaiting(meeting) && action !== 'fill' && (keeps(who, meeting) || !OWN.includes(action)) ? await saysNow(tx, meeting) : undefined
    const did = await apply(tx, { meeting, timeZone, ...(item ? { item } : {}) })
    if (!did) return false
    await writeDown(tx, meeting, who.sub, did)
    const why = { by: who.sub, what: did.what }
    await seeWhoOpens(tx, meeting, timeZone, why)
    return said !== undefined && takeBackIfOther(tx, meeting, said, timeZone, why)
  })
  if (isTakenBack) await endOf(site, code)
}

/** Who is on a body now; undefined where nobody could be asked, and names are typed in. */
export const askForRoster = async (site: Site, body: BodyRef): Promise<Roster | undefined> => {
  try {
    return await orNothing(rosterOf(site, body))
  } catch (error) {
    if (error instanceof SaidNo) return undefined
    throw error
  }
}

/** Have whoever can open a place be called there as they are now. */
const renameOpeners = async (tx: Transaction, tenant: string, people: readonly RosterPerson[]): Promise<void> => {
  const those = await tx.select({ id: places.id, openers: places.openers }).from(places).where(and(eq(places.tenant, tenant), sql`jsonb_array_length(${places.openers}) > 0`))
  for (const { id, openers } of those) {
    const now = openers.map((one) => ({ ...one, name: (people.find(({ account }) => account === one.account) ?? one).name }))
    if (now.some(({ name }, nth) => name !== openers[nth].name)) await tx.update(places).set({ openers: now }).where(and(eq(places.tenant, tenant), eq(places.id, id)))
  }
}

/**
 * Have a meeting's people as the members service has them now. Whoever is no
 * longer on the body goes, unless they said something, were marked, or run it,
 * and then it is written down that they are not, and have no vote; and somebody
 * who was added by hand stays. Nobody is looked up once it has begun, so what
 * somebody voted there counts, whatever they leave after that.
 */
export const takeRoster = async (tx: Transaction, tenant: string, { code, chair, secretary }: Pick<Meeting, 'code' | 'chair' | 'secretary'>, { people, withoutAccount = 0, suspended }: Roster): Promise<void> => {
  const rows = people.map(({ account, name, positions, votes }) => ({ tenant, meeting: code, account, name, positions, votes, onBody: true }))
  for (let at = 0; at < rows.length; at += 500) {
    await tx
      .insert(attendees)
      .values(rows.slice(at, at + 500))
      .onConflictDoUpdate({ target: [attendees.tenant, attendees.meeting, attendees.account], set: { name: sql`excluded.name`, positions: sql`excluded.positions`, votes: sql`excluded.votes`, onBody: true } })
  }
  const there = new Set<string | null>(people.map(({ account }) => account))
  const others = (
    await tx
      .select({ id: attendees.id, account: attendees.account, said: attendees.said, markedBy: attendees.markedBy, votes: attendees.votes, onBody: attendees.onBody })
      .from(attendees)
      .where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code), sql`${attendees.account} is not null`))
  ).filter(({ account }) => !there.has(account))
  const stays = ({ account, said, markedBy }: (typeof others)[number]) => said !== null || markedBy !== null || account === chair || account === secretary
  const of = (those: typeof others) => and(eq(attendees.tenant, tenant), inArray(attendees.id, those.map(({ id }) => id)))
  const [gone, left] = [others.filter((one) => !stays(one)), others.filter((one) => stays(one) && (one.onBody === true || (one.onBody === false && one.votes)))]
  if (gone.length > 0) await tx.delete(attendees).where(of(gone))
  if (left.length > 0) await tx.update(attendees).set({ onBody: false, votes: false }).where(of(left))
  await renameOpeners(tx, tenant, people)
  await tx.update(meetings).set({ rosterAt: sql`now()`, withoutAccount, suspended: suspended ?? null }).where(its(tenant, code))
}

/** How old what is known of who is on a body can be, until somebody looks. */
const OLD_MS = 15 * 60 * 1000
export const isRosterOld = ({ state, rosterAt }: Pick<Meeting, 'state' | 'rosterAt'>, now = Date.now()): boolean => isToCome(state) && (rosterAt === null || now - rosterAt.getTime() >= OLD_MS)

/** Have it be somebody else's job to book its place, and tell them where that is still to do. */
const handBooking = async (tx: Transaction, meeting: Meeting, bookers: Booker[], timeZone: string): Promise<void> => {
  const before = bookersOf(meeting)
  const now: Meeting = { ...meeting, bookers }
  if (isSame(meeting.bookers, bookers)) return
  await tx.update(meetings).set({ bookers }).where(its(meeting.tenant, meeting.code))
  const added = bookersOf(now).filter((sub) => !before.includes(sub))
  if (meeting.nobodyOpens) {
    const { place, told } = meeting.nobodyOpens
    await tellNobodyOpens(tx, now, place, added.filter((sub) => !told.includes(sub)), told)
  }
  if (added.length === 0 || !isPlaceOpen(now)) return
  await remindOfPlace(tx, now, timeZone)
  await tellBookers(tx, now, 'scheduled', null, added)
}

/** Who is on a body changes until it meets, and so do who books its place and who opens that: have it looked up again, where that was a while ago, or where it `matters` now. */
export const refreshRoster = async (site: Site, { code, body, ...meeting }: Meeting, { matters = false }: { matters?: boolean } = {}): Promise<void> => {
  const isDue = (one: Pick<Meeting, 'state' | 'rosterAt'>) => isRosterOld(one) || (matters && isToCome(one.state))
  if (!isDue(meeting) || !isBodyRef(body)) return
  const roster = await askForRoster(site, body)
  if (!roster) return
  const bookers = await askForBookers(site, body, roster)
  const { tenant } = site
  const { isTakenBack, besides } = await (await db()).transaction(async (tx): Promise<{ isTakenBack?: boolean; besides?: string }> => {
    await turnOver(tx, tenant, eq(meetings.code, code))
    const [now] = await tx.select().from(meetings).where(its(tenant, code)).for('update')
    // Somebody else had it looked up meanwhile, or it is being held by now.
    if (!now || !isDue(now)) return {}
    const said = isWaiting(now) ? await saysNow(tx, now) : undefined
    await takeRoster(tx, tenant, now, roster)
    const [{ timeZone }] = await tx.select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant))
    if (bookers) await handBooking(tx, now, bookers, timeZone)
    await seeWhoOpens(tx, now, timeZone, { by: null })
    if (said !== undefined && (await takeBackIfOther(tx, now, said, timeZone, { by: null }))) return { isTakenBack: true }
    return { besides: await waitBesides(tx, now) }
  })
  if (isTakenBack) await endOf(site, code)
  if (besides) await handInBesides(site, besides)
}

/** Have how early everybody is to be told of a meeting be as the documents have it now: they may have changed since it was scheduled, and each notice goes by what they say then. */
export const askNoticeAgain = async (site: Site, code: string): Promise<void> => {
  const { tenant } = site
  const meeting = await meetingAt(tenant, code)
  if (!meeting || !isToCome(meeting.state) || !isBodyRef(meeting.body)) return
  const notice = await noticeNow(site, meeting.body, meeting.kind)
  if (!notice) return
  const says = { noticeDays: notice.days, noticeHours: notice.hours ?? null, noticeInDocuments: notice.inDocuments }
  const isOther = (one: Meeting) => one.noticeDays !== says.noticeDays || one.noticeHours !== says.noticeHours || one.noticeInDocuments !== says.noticeInDocuments
  if (!isOther(meeting)) return
  await (await db()).transaction(async (tx) => {
    const [now] = await tx.select().from(meetings).where(its(tenant, code)).for('update')
    if (!now || !isToCome(now.state) || !isOther(now)) return
    await tx.update(meetings).set(says).where(its(tenant, code))
    const [{ timeZone }] = await tx.select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant))
    if (now.state === 'planned') await planAhead(tx, { ...now, ...says }, timeZone)
  })
}

/** Something about somebody has changed at the members service: whoever they can open the place for is looked up again, now or else by the next one who looks. */
export const lookAgainFor = async (site: Site, sub: string): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const those = (
    await database
      .select({ meeting: meetings, openers: places.openers })
      .from(meetings)
      .innerJoin(places, and(eq(places.tenant, meetings.tenant), eq(places.id, meetings.placeId)))
      .where(and(eq(meetings.tenant, tenant), inArray(meetings.state, [...TO_COME]), gt(meetings.endsAt, sql`now()`)))
  ).filter(({ openers }) => openers.some(({ account }) => account === sub))
  for (const { meeting } of those) {
    await database.update(meetings).set({ rosterAt: new Date(0) }).where(and(its(tenant, meeting.code), isNotNull(meetings.rosterAt)))
    await refreshRoster(site, meeting, { matters: true })
  }
}

export interface ToSchedule {
  body: BodyRef
  kind: MeetingKind
  title: string | null
  purpose: string | null
  at: Wall
  /** How long it is to take, in minutes. */
  lasts: number
  where: Where
  joinUrl: string | null
  /** Asked with the first meeting: after that the site has one. */
  timeZone?: string
}

const isTaken = (error: unknown): boolean => [error, (error as { cause?: unknown }).cause].some((one) => (one as { code?: unknown } | undefined)?.code === '23505')

/** Schedule a meeting, with an agenda that starts from the last one, and give back its code. Sent twice, it is one meeting. */
export const scheduleMeeting = async (site: Site, who: Who, { body, kind, title, purpose, at, lasts, where, joinUrl, timeZone: said }: ToSchedule): Promise<string> => {
  if (!keepsBody(who, body)) throw new NotDone('not-yours')
  const { tenant } = site
  const timeZone = (await timeZoneOf(tenant)) ?? said
  if (!isTimeZone(timeZone)) throw new NotDone('wrong')
  const startsAt = instantAt(at, timeZone)
  if (startsAt <= new Date() || (kind === 'special' && !purpose)) throw new NotDone('wrong')
  const [roster, notice, closes, order, bodies] = await Promise.all([askForRoster(site, body), noticeFor(site, body, kind), body === MEMBERSHIP ? agendaClosesBefore(site) : null, kind === 'special' ? [] : orderOfBusiness(site), bodiesOf(site)])
  const [names, bookers = []] = await Promise.all([namesOf(tenant, [who.sub]), askForBookers(site, body, roster)])
  // By the documents; and whoever schedules it takes the part of theirs that nobody is known to have.
  const own = (seat: readonly string[]) => (isAmong(seat, body) ? who.sub : null)
  const chair = roster?.people.find(({ chairs }) => chairs)?.account ?? own(who.seats.chairs)
  const secretary = roster?.people.find(({ keepsMinutes }) => keepsMinutes)?.account ?? own(who.seats.keepsMinutes)
  const row = {
    tenant,
    body,
    bodyName: nameOfBody(body, bodies),
    kind,
    title,
    purpose,
    startsAt,
    endsAt: new Date(startsAt.getTime() + lasts * 60_000),
    joinUrl,
    bookers,
    chair,
    secretary,
    noticeDays: notice.days,
    noticeInDocuments: notice.inDocuments,
    noticeHours: notice.hours ?? null,
    // Until that day is over, where the organization is.
    agendaClosesAt: closes === null ? null : instantAt({ day: addDays(at.day, 1 - Math.max(1, closes)), time: '00:00' }, timeZone),
    scheduledBy: who.sub,
    preview: isPreview(),
  }
  for (let attempt = 0; ; attempt += 1) {
    const code = newCode()
    const takenBack: string[] = []
    try {
      const scheduled = await (await db()).transaction(async (tx) => {
        await tx.insert(settings).values({ tenant, timeZone }).onConflictDoNothing()
        // Whoever else schedules one here meanwhile comes after this.
        await tx.select().from(settings).where(eq(settings.tenant, tenant)).for('update')
        const isTheSame = [eq(meetings.body, body), eq(meetings.startsAt, startsAt), eq(meetings.kind, kind), sql`${meetings.title} is not distinct from ${title}`, sql`${meetings.purpose} is not distinct from ${purpose}`]
        const [same] = await tx
          .select({ code: meetings.code })
          .from(meetings)
          .where(and(eq(meetings.tenant, tenant), ...isTheSame, eq(meetings.scheduledBy, who.sub), eq(meetings.state, 'planned'), gte(meetings.createdAt, sql`now() - interval '1 hour'`)))
        if (same) return same.code
        const earlier = await earlierOf(tx, tenant, body, startsAt)
        // A special meeting had its purpose alone: the one before it is what this one goes on from, and its minutes are to be approved all the same.
        const at = earlier.findIndex(({ kind: which }) => which !== 'special')
        const [last, special] = [earlier[at], (at < 0 ? earlier : earlier.slice(0, at)).filter(({ state }) => state !== 'cancelled').reverse()]
        // One that was called off left what it had; and the one that is held in its place is what this one comes after.
        const regular = at < 0 ? [] : earlier.slice(at).filter(({ kind: which }) => which !== 'special')
        const before = regular.findIndex(({ state }) => state !== 'cancelled')
        const besides = regular.slice(1, before + 1)
        const placed = await takeWhere(tx, tenant, where, who.sub)
        if (!placed) throw new NotDone('wrong')
        const [added] = await tx.insert(meetings).values({ ...row, ...placed, code, previous: kind === 'special' ? null : (regular[before]?.code ?? null), revision: 1 }).returning()
        if (roster) await takeRoster(tx, tenant, added, roster)
        else await tx.insert(attendees).values({ tenant, meeting: code, account: who.sub, name: names.get(who.sub) ?? null })
        // By who is invited, which says whether anybody gets in.
        if (placed.placeId) await mustBeUsable(tx, added, placed.placeId)
        const { meeting } = await settle(tx, added, timeZone)
        await tx.insert(changes).values({ tenant, meeting: code, revision: 1, by: who.sub, what: 'scheduled' })
        // A special meeting is about its purpose alone.
        if (kind !== 'special') {
          const { day } = wallAt(meeting.startsAt, timeZone)
          const lines = carriedOver(last && (await leftFor(tx, last, meeting, day)), { day, order, special: special.map((one) => one.code) })
          const own: Line[] = []
          // Minutes that others approved in the meantime, or are to, are not for this one.
          for (const line of last ? await withoutOthers(tx, last, meeting, lines) : lines) if (!('item' in line && line.item.kind === 'minutes' && line.item.minutesOf && (await isWithOthers(tx, meeting, line.item.minutesOf)))) own.push(line)
          await begin(tx, tenant, meeting, own, who.sub)
          for (const one of [...besides, ...special.filter(({ state }) => state === 'adjourned'), ...(await calledOffAfter(tx, meeting))]) await bringOver(tx, one, meeting, who.sub, timeZone)
          await bringLate(tx, meeting, timeZone, who.sub)
          await linkBack(tx, meeting, timeZone)
          await bringAsked(tx, meeting, who.sub)
          for (const one of await handedTo(tx, tenant, body)) takenBack.push(...(await settleWhere(tx, one, who.sub)))
        }
        await planAhead(tx, meeting, timeZone)
        if (isPlaceOpen(meeting)) await tellBookers(tx, meeting, 'scheduled', who.sub)
        return code
      })
      for (const one of takenBack) await endOf(site, one)
      await bringYearIfAtAll(site, body)
      return scheduled
    } catch (error) {
      if (!isTaken(error) || attempt >= 5) throw error
    }
  }
}

/** Write down the agenda a meeting begins with, and what was read beside what is carried over. */
const begin = async (tx: Transaction, tenant: string, { code }: Meeting, lines: readonly Line[], by: string): Promise<void> => {
  for (const [place, line] of lines.entries()) {
    const at = { tenant, meeting: code, position: (place + 1) * 1024 }
    if ('section' in line) {
      await tx.insert(sections).values({ ...at, name: line.section })
      continue
    }
    const [{ id }] = await tx.insert(items).values({ ...at, ...line.item, askedBy: line.item.askedBy ?? line.item.mover ?? by }).returning({ id: items.id })
    await planElections(tx, [{ ...at, id, ...line.item }])
    if (line.item.fromItem && line.item.kind === 'election') await standAgain(tx, tenant, line.item.fromItem, { meeting: code, id })
    if (line.item.fromItem && (line.item.fromOutcome !== 'referred' || line.item.kind !== 'report')) await copyFiles(tx, tenant, line.item.fromItem, id)
  }
}

/** The same files beside another item: what is in them is there once, and stays for as long as either has it. */
export const copyFiles = async (tx: Transaction, tenant: string, from: string, to: string): Promise<void> => {
  const those = (await tx.select().from(files).where(and(eq(files.tenant, tenant), eq(files.item, from)))).map((file) => ({ file, id: randomUUID() }))
  if (those.length === 0) return
  await tx.insert(files).values(those.map(({ file, id }) => ({ ...file, id, item: to })))
  const which = and(eq(items.tenant, tenant), eq(items.id, to))
  const [copy] = await tx.select({ filled: items.filled }).from(items).where(which)
  const document = copy?.filled?.document
  const now = those.find(({ file }) => file.id === document?.file)?.id ?? null
  // The document that goes with the motion is the one beside this one.
  if (document) await tx.update(items).set({ filled: { ...copy.filled!, document: { ...document, file: now } } }).where(which)
}

export interface Details {
  title: string | null
  purpose: string | null
  at: Wall
  lasts: number
  /** Nothing where it stays as it is. */
  where?: Where
  joinUrl: string | null
  /** Accounts of whoever is expected at it. */
  chair: string | null
  secretary: string | null
}

type ToTell = Pick<Meeting, 'startsAt' | 'endsAt' | 'place' | 'joinUrl' | 'title' | 'purpose'>
/** When and where a meeting is, what it is called, and what for, as it is told to everybody. */
export const toldOf = ({ startsAt, endsAt, place, joinUrl, title, purpose }: ToTell): Told => ({ startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), place, joinUrl, title, purpose })
/** What is not any more as everybody was told: nothing, before they were. */
export const changedSince = (meeting: ToTell & Pick<Meeting, 'told'>): (keyof Told)[] => {
  const { told } = meeting
  const now = toldOf(meeting)
  return told ? (Object.keys(now) as (keyof Told)[]).filter((which) => told[which] !== undefined && told[which] !== now[which]) : []
}
/** Whether its purpose is another than they have, and it is too late by the documents for everybody to be told of that in time. */
export const isPurposeTooLate = (meeting: Pick<Meeting, 'told' | 'purpose' | 'startsAt' | 'noticeDays' | 'noticeHours' | 'noticeInDocuments'>, timeZone: string): boolean => purposeOf(meeting) !== meeting.purpose && noticeDueIs(meeting, timeZone) === 'late'

/** Change when and where it is, what it is called, or who runs it. */
export const changeDetails = async (site: Site, code: string, who: Who, { at, lasts, where, chair, secretary, ...said }: Details): Promise<void> => {
  await askNoticeAgain(site, code)
  let movedOf: string | undefined
  await changeMeeting(site, code, who, 'change', {}, async (tx, { meeting, timeZone }) => {
    const startsAt = instantAt(at, timeZone)
    const endsAt = new Date(startsAt.getTime() + lasts * 60_000)
    if ((!isSame(startsAt, meeting.startsAt) && startsAt <= new Date()) || (meeting.kind === 'special' && !said.purpose)) throw new NotDone('wrong')
    const there = await tx.select({ account: attendees.account }).from(attendees).where(and(eq(attendees.tenant, site.tenant), eq(attendees.meeting, code)))
    const isThere = (account: string | null) => account === null || there.some((one) => one.account === account)
    if (!isThere(chair) || !isThere(secretary)) throw new NotDone('wrong')
    const isMoved = !isSame(startsAt, meeting.startsAt)
    // Everybody is to have the new one in time: until they do, the one they were told holds.
    if ((isMoved || said.purpose !== meeting.purpose) && isPurposeTooLate({ ...meeting, startsAt, purpose: said.purpose }, timeZone)) throw new NotDone('purpose-too-late')
    const placed = where && (await takeWhere(tx, site.tenant, where, who.sub, meeting.placeId))
    if (where && !placed) throw new NotDone('wrong')
    const isElsewhere = placed !== undefined && (placed.placeId !== meeting.placeId || (placed.placeIs === null) !== (meeting.placeIs === null))
    if (isElsewhere && placed.placeId) await mustBeUsable(tx, meeting, placed.placeId)
    // It closes as long before it as it did.
    const agendaClosesAt = isMoved && meeting.agendaClosesAt ? new Date(startsAt.getTime() - (meeting.startsAt.getTime() - meeting.agendaClosesAt.getTime())) : meeting.agendaClosesAt
    const which = [
      ...(isMoved || !isSame(endsAt, meeting.endsAt) ? (['time'] as const) : []),
      ...(isElsewhere ? (['place'] as const) : []),
      ...(said.joinUrl === meeting.joinUrl ? [] : (['link'] as const)),
      ...(said.title === meeting.title ? [] : (['title'] as const)),
      ...(said.purpose === meeting.purpose ? [] : (['purpose'] as const)),
    ]
    const handed = (['chair', 'secretary'] as const).find((part) => ({ chair, secretary })[part] !== meeting[part])
    if (which.length === 0 && !handed) return undefined
    const before = { ...meeting, waiting: toTell(meeting, await bookingsOf(tx, site.tenant, [code])).length }
    const [changed] = await tx.update(meetings).set({ ...said, startsAt, endsAt, chair, secretary, agendaClosesAt, ...(isElsewhere ? placed : {}) }).where(its(site.tenant, code)).returning()
    const { meeting: now, bookings } = await settle(tx, changed, timeZone)
    if (isMoved) movedOf = now.body
    if (isMoved || handed || isElsewhere) await planAhead(tx, now, timeZone)
    // All of them of what is new about it, or whoever it is for from now on.
    const isNew = !isPlaceOpen(before) || which.includes('time') || isElsewhere
    const whom = bookersOf(now).filter((sub) => isNew || !bookersOf(meeting).includes(sub))
    if (isPlaceOpen(now) && whom.length > 0) await tellBookers(tx, now, which.includes('time') ? 'moved' : 'changed', who.sub, whom)
    if (toTell(now, bookings).length > before.waiting) await tellToTell(tx, now, who.sub)
    // Who runs it is the more to know of the two, where both are changed at once.
    if (handed) return { what: 'handed', detail: { part: handed, to: (await nameAt(tx, site.tenant, code, { chair, secretary }[handed])) ?? '' } }
    return { what: 'changed', detail: { which } }
  })
  if (movedOf === undefined) return
  await carryAgain(site, code, who.sub)
  // Another month has something else in it, and so have the others around it.
  await bringYearIfAtAll(site, movedOf)
}

const nameAt = async (tx: Transaction, tenant: string, code: string, account: string | null): Promise<string | null> =>
  account === null ? null : ((await tx.select({ name: attendees.name }).from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code), eq(attendees.account, account))))[0]?.name ?? null)

/** Somebody comes, or can't, and says why if they like. */
export const answerFor = async (site: Site, code: string, who: Who, { coming, reason }: { coming: boolean; reason: string | null }, name: string | null): Promise<void> =>
  changeMeeting(site, code, who, 'answer', {}, async (tx) => {
    const said = { said: coming ? ('coming' as const) : ('cannot' as const), status: coming ? ('expected' as const) : ('excused' as const), reason: coming ? null : reason }
    await tx
      .insert(attendees)
      .values({ tenant: site.tenant, meeting: code, account: who.sub, name, ...said })
      // Somebody who is on the body no more, and says that they come all the same, does.
      .onConflictDoUpdate({ target: [attendees.tenant, attendees.meeting, attendees.account], set: { ...said, ...(coming ? { onBody: sql`nullif(${attendees.onBody}, false)` } : {}) } })
    return { what: 'answered', detail: { coming } }
  })

/** Somebody with no account, by their name. */
export const addPerson = async (site: Site, code: string, who: Who, { name, votes, isAnother = false }: { name: string; votes: boolean; /** Whoever adds them has said that it is another person than the one by that name who is there. */ isAnother?: boolean }): Promise<void> =>
  changeMeeting(site, code, who, 'change', {}, async (tx) => {
    const there = await tx.select({ name: attendees.name }).from(attendees).where(and(eq(attendees.tenant, site.tenant), eq(attendees.meeting, code)))
    if (!isAnother && isCalled(there, name)) throw new NotDone('same-name')
    await tx.insert(attendees).values({ tenant: site.tenant, meeting: code, name, votes })
    return { what: 'person-added', detail: { name } }
  })

/** One who was added by name, and by mistake. Whoever the members service has on the body stays. */
export const removePerson = async (site: Site, code: string, who: Who, id: string): Promise<void> =>
  changeMeeting(site, code, who, 'change', {}, async (tx) => {
    const [gone] = await tx
      .delete(attendees)
      .where(and(eq(attendees.tenant, site.tenant), eq(attendees.meeting, code), eq(attendees.id, id), isNull(attendees.account), isNull(attendees.markedBy)))
      .returning({ name: attendees.name })
    return gone && { what: 'person-removed', detail: { name: gone.name ?? '' } }
  })

/** Everybody a mailing goes to, by their accounts. */
export const accountsOf = async (database: Executor, tenant: string, code: string): Promise<string[]> =>
  (await database.select({ account: attendees.account }).from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code), sql`${attendees.account} is not null`)).orderBy(asc(attendees.account))).map(({ account }) => account!)
