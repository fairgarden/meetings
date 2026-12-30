import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import { isBodyRef } from './bodies.ts'
import type { ChangeDetails, Did } from './changes.ts'
import { db, type Transaction } from './db.ts'
import { writeTo } from './emails.ts'
import { isToCome, TO_COME } from './kinds.ts'
import { changeMeeting, lastsOf, meetingAt, NotDone, refreshRoster, timeZoneOf, type Meeting } from './meetings.ts'
import { addPlaceTo, bookingsOf, hadFor, inTurn, isAboutNow, isBooked, isPlaceOpen, isRefused, mustBeUsable, namesOfPlaces, settle, tellBookers, toTell, usableAt, type Booking, type KnownPlace, type PlaceSaid } from './placing.ts'
import { regularDayOf } from './planning-rules.ts'
import { remindOfPlace } from './planned-ahead.ts'
import { settleAgain } from './places.ts'
import { bookersOf, type Who } from './rights.ts'
import { bookings, keptPlaces, meetings, places } from './schema.ts'
import type { Site } from './site.ts'
import { isRegularDay, wallAt } from './times.ts'
import { isFor } from './usable.ts'
import { asOfNow } from './waiting-notice.ts'

/**
 * Asking for the place of a meeting: who was asked, and what they said. Each
 * is a change to the meeting, made through `changeMeeting`; what comes of it
 * for the meeting is for `settle` to say. Two who ring up different places at
 * once come one after the other, and the second is told that it has one.
 */

/** What was learned of a place on the way, of what was not known of it. It is kept with the place. */
export type Learned = Partial<Pick<KnownPlace, 'wheelchair' | 'restroom' | 'restroomNote'>>
/** What `mayBook` answered. */
export interface Asking {
  mayBook: boolean | null | undefined
}

/** What there is of asking for the place of a meeting: whom, since when, and what they said. */
export const askedFor = async (tenant: string, code: string): Promise<Booking[]> => bookingsOf(await db(), tenant, [code])

export interface WaitsForBooker {
  meeting: Meeting
  what: 'opens' | 'book' | 'tell'
  /** What the place is called that nobody opens. */
  place?: string
}
/** What waits for somebody whose job it is to book places: a meeting with a place that nobody opens, or none that has said yes, and one that some place has to be told of. They may be able to see nothing else of it. */
export const waitsForBooker = async (tenant: string, sub: string): Promise<WaitsForBooker[]> => {
  const database = await db()
  const those = (
    await database
      .select()
      .from(meetings)
      .where(and(eq(meetings.tenant, tenant), inArray(meetings.state, [...TO_COME, 'cancelled']), gt(meetings.startsAt, sql`now()`)))
      .orderBy(asc(meetings.startsAt), asc(meetings.code))
  )
    .filter((one) => bookersOf(one).includes(sub))
    .map((one) => asOfNow(one))
  const all = await bookingsOf(database, tenant, those.map(({ code }) => code))
  const names = await namesOfPlaces(database, tenant, those.flatMap(({ nobodyOpens }) => (nobodyOpens ? [nobodyOpens.place] : [])))
  return those.flatMap((meeting): WaitsForBooker[] => {
    const own = all.filter((one) => one.meeting === meeting.code)
    const { nobodyOpens } = meeting
    return [
      ...(isToCome(meeting.state) && nobodyOpens ? [{ meeting, what: 'opens' as const, place: names.get(nobodyOpens.place) }] : []),
      ...(isToCome(meeting.state) && isPlaceOpen(meeting) ? [{ meeting, what: 'book' as const }] : []),
      ...(toTell(meeting, own).length > 0 ? [{ meeting, what: 'tell' as const }] : []),
    ]
  })
}

interface Its {
  tx: Transaction
  meeting: Meeting
  timeZone: string
  place: KnownPlace
  /** What there is of asking there already. */
  was: Booking | undefined
  all: Booking[]
}
type Named = { [Of in keyof ChangeDetails]: ChangeDetails[Of] extends { place: string } ? Of : never }[keyof ChangeDetails]

const learn = async (tx: Transaction, { tenant, id }: KnownPlace, learned: Learned) => {
  if (Object.keys(learned).length > 0) await tx.update(places).set(learned).where(and(eq(places.tenant, tenant), eq(places.id, id)))
}

/** Do something about one place of a meeting. `apply` says whether there was anything to do. */
const about = async (site: Site, code: string, who: Who, id: string, asked: Asking, what: Named, apply: (its: Its) => Promise<boolean>): Promise<void> => {
  // Whether anybody can open it who is coming, where that could not be said before.
  const its = await meetingAt(site.tenant, code)
  if (its) await refreshRoster(site, its)
  await changeMeeting(site, code, who, 'book', asked, async (tx, { meeting, timeZone }): Promise<Did | undefined> => {
    const [place] = await tx.select().from(places).where(and(eq(places.tenant, site.tenant), eq(places.id, id)))
    if (!place) throw new NotDone('gone')
    const all = await bookingsOf(tx, site.tenant, [code])
    return (await apply({ tx, meeting, timeZone, place, was: all.find((one) => one.place === id), all })) ? { what, detail: { place: place.name } } : undefined
  })
}

type Written = Omit<typeof bookings.$inferInsert, 'tenant' | 'meeting' | 'place' | 'startsAt' | 'endsAt'>
/** Write down how it stands with a place, for the time the meeting is at now. */
const write = async ({ tx, meeting, place, was }: Its, now: Written) => {
  const row = { askedAt: was && isAboutNow(was, meeting) ? was.askedAt : null, askedBy: was && isAboutNow(was, meeting) ? was.askedBy : null, answeredAt: null, answeredBy: null, saidBy: null, toKnow: null, isKept: false, had: was ? hadFor(was, meeting) : null, toldAt: null, ...now, startsAt: meeting.startsAt, endsAt: meeting.endsAt }
  await tx
    .insert(bookings)
    .values({ ...row, tenant: meeting.tenant, meeting: meeting.code, place: place.id })
    .onConflictDoUpdate({ target: [bookings.tenant, bookings.meeting, bookings.place], set: row })
}

/** Still to be found: it is to be held, and nobody has said yes yet. Whoever comes second is told that somebody has. */
const isWanted = ({ meeting }: Pick<Its, 'meeting'>) => {
  if (!isToCome(meeting.state)) throw new NotDone('over')
  if (meeting.placeIs === 'booked') throw new NotDone('booked')
  if (!isPlaceOpen(meeting)) throw new NotDone('wrong')
}
/** The same, and the meeting can be there at all. */
const canBeThere = async (its: Its) => {
  isWanted(its)
  await mustBeUsable(its.tx, its.meeting, its.place.id)
}
/** Whoever keeps the minutes sends the notice, and waits for this. */
const tellSecretary = async (tx: Transaction, { tenant, code, secretary }: Meeting, what: string, place: string, by: string) => {
  if (secretary && secretary !== by) await writeTo(tx, tenant, [{ sub: secretary, about: { what, code, place } }])
}

/** They were asked, and have yet to answer. */
export const askedAt = async (site: Site, code: string, who: Who, id: string, learned: Learned, asked: Asking): Promise<void> =>
  about(site, code, who, id, asked, 'place-asked', async (its) => {
    const { tx, meeting, timeZone, place, was, all } = its
    await canBeThere(its)
    await learn(tx, place, learned)
    if (was?.state === 'asked' && was.toldAt === null && isAboutNow(was, meeting)) return false
    await write(its, { state: 'asked', askedAt: new Date(), askedBy: who.sub })
    // It is where the meeting is most likely to be, unless another was asked before.
    const isAsked = all.some((one) => one.place === meeting.placeId && one.state === 'asked' && isAboutNow(one, meeting))
    await settle(tx, isAsked ? meeting : { ...meeting, placeId: id }, timeZone)
    return true
  })

/** They said yes: it is booked, and that is where the meeting is. */
export const saidYes = async (site: Site, code: string, who: Who, id: string, learned: Learned, asked: Asking): Promise<void> =>
  about(site, code, who, id, asked, 'place-booked', async (its) => {
    const { tx, meeting, timeZone, place, was } = its
    if (was && isBooked(was, meeting) && meeting.placeId === id) return false
    await canBeThere(its)
    await learn(tx, place, learned)
    if (!was || !isBooked(was, meeting)) await write(its, { state: 'booked', answeredAt: new Date(), answeredBy: who.sub, had: null })
    await settle(tx, { ...meeting, placeId: id }, timeZone)
    await tellSecretary(tx, meeting, 'place-booked', id, who.sub)
    return true
  })

/** They said no: the next place in turn is asked. */
export const saidNo = async (site: Site, code: string, who: Who, id: string, learned: Learned, asked: Asking): Promise<void> =>
  about(site, code, who, id, asked, 'place-refused', async (its) => {
    const { tx, meeting, timeZone, place, was } = its
    isWanted(its)
    await learn(tx, place, learned)
    if (was && isRefused(was, meeting)) return false
    await write(its, { state: 'refused', answeredAt: new Date(), answeredBy: who.sub })
    const { meeting: now, bookings: those } = await settle(tx, meeting, timeZone)
    const known = await tx.select().from(places).where(eq(places.tenant, now.tenant))
    if (inTurn(known, those, now, await usableAt(tx, now, known)).open.length === 0) await tellSecretary(tx, now, 'place-none', id, who.sub)
    return true
  })

/** They had said yes, or nobody had to be asked, and it can't be there after all. */
export const fellThrough = async (site: Site, code: string, who: Who, id: string, asked: Asking): Promise<void> =>
  about(site, code, who, id, asked, 'place-lost', async (its) => {
    const { tx, meeting, timeZone, place, was } = its
    if (!isToCome(meeting.state)) throw new NotDone('over')
    const lost = { state: 'lost' as const, had: null, answeredAt: new Date(), answeredBy: who.sub }
    if (was && isBooked(was, meeting)) await tx.update(bookings).set(lost).where(ofBooking(was))
    else if (place.ours && meeting.placeId === id && !(was && isRefused(was, meeting))) await write(its, lost)
    else return false
    const { meeting: now } = await settle(tx, meeting, timeZone)
    await remindOfPlace(tx, now, timeZone)
    await tellBookers(tx, now, 'lost', who.sub, undefined, id)
    await tellSecretary(tx, now, 'place-lost', id, who.sub)
    return true
  })
const ofBooking = ({ tenant, meeting, place }: Booking) => and(eq(bookings.tenant, tenant), eq(bookings.meeting, meeting), eq(bookings.place, place))

/** Have it at a place that needs no booking, or that has it down already. */
export const meetAt = async (site: Site, code: string, who: Who, id: string, asked: Asking): Promise<void> =>
  about(site, code, who, id, asked, 'place-picked', async (its) => {
    const { tx, meeting, timeZone, place, was } = its
    await canBeThere(its)
    if (!place.ours && !(was && isBooked(was, meeting))) throw new NotDone('wrong')
    // It can be there after all.
    if (place.ours && was) await tx.delete(bookings).where(ofBooking(was))
    await settle(tx, { ...meeting, placeId: id }, timeZone)
    await tellSecretary(tx, meeting, 'place-booked', id, who.sub)
    return true
  })

/** They were told that nobody comes. */
export const wereTold = async (site: Site, code: string, who: Who, id: string, asked: Asking): Promise<void> =>
  about(site, code, who, id, asked, 'place-told', async ({ tx, meeting, was, all }) => {
    if (!was || !toTell(meeting, all).includes(was)) return false
    await tx.update(bookings).set({ toldAt: new Date(), had: null }).where(ofBooking(was))
    return true
  })

export interface Noted {
  /** Who said yes there, and what else to know. */
  saidBy: string | null
  toKnow: string | null
  /** Until when they keep it for every regular meeting; null where they don't, and undefined where that was not asked. */
  until?: string | null
}

/** Whether a meeting is on the day its body meets by itself, so that a place can be kept for all of them: the day as the documents have it. */
export const regularDayFor = async (site: Site, { body, kind, startsAt }: Pick<Meeting, 'body' | 'kind' | 'startsAt'>, timeZone: string) => {
  if (kind !== 'regular' || !isBodyRef(body)) return undefined
  const regular = await regularDayOf(site, body)
  return regular && isRegularDay(wallAt(startsAt, timeZone).day, regular) ? regular : undefined
}

/** What there is to know of a place that is booked. For whoever books it, so nobody else is told that it was written. */
export const noteDown = async (site: Site, code: string, who: Who, id: string, { saidBy, toKnow, until }: Noted, learned: Learned, asked: Asking): Promise<void> => {
  const { tenant } = site
  const [its, timeZone] = [(await (await db()).select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))))[0], await timeZoneOf(tenant)]
  // Before the row is held, as the documents are asked.
  const regular = its && until ? await regularDayFor(site, its, timeZone!) : undefined
  let isKept = false
  await changeMeeting(site, code, who, 'book', asked, async (tx, { meeting }) => {
    const was = (await bookingsOf(tx, tenant, [code])).find((one) => one.place === id)
    const [place] = await tx.select().from(places).where(and(eq(places.tenant, tenant), eq(places.id, id)))
    if (!place || !was || !isBooked(was, meeting)) throw new NotDone('gone')
    await learn(tx, place, learned)
    await tx.update(bookings).set({ saidBy, toKnow }).where(ofBooking(was))
    if (until === undefined) return undefined
    const own = and(eq(keptPlaces.tenant, tenant), eq(keptPlaces.place, id), eq(keptPlaces.body, meeting.body))
    if (until === null) {
      await tx.delete(keptPlaces).where(own)
      return undefined
    }
    if (!regular || !isAboutNow(its, meeting) || !isFor(place, meeting)) throw new NotDone('wrong')
    const kept = { week: regular.week, day: regular.day, starts: wallAt(meeting.startsAt, timeZone!).time, lasts: lastsOf(meeting), until, saidBy, by: who.sub, at: new Date() }
    await tx.insert(keptPlaces).values({ ...kept, tenant, place: id, body: meeting.body }).onConflictDoUpdate({ target: [keptPlaces.tenant, keptPlaces.place, keptPlaces.body], set: kept })
    isKept = true
    return undefined
  })
  // Those that are planned already are booked with it.
  if (isKept) await settleAgain(site, id, who.sub)
}

/** Try a place that is not on the list, or put it there with this. */
export const tryAnother = async (site: Site, code: string, who: Who, said: PlaceSaid, isListed: boolean, asked: Asking): Promise<void> =>
  changeMeeting(site, code, who, 'book', asked, async (tx, { meeting, timeZone }) => {
    isWanted({ meeting })
    const added = await addPlaceTo(tx, site.tenant, said, who.sub, isListed)
    await settle(tx, { ...meeting, placeId: added.id }, timeZone)
    if (added.ours) await tellSecretary(tx, meeting, 'place-booked', added.id, who.sub)
    return { what: 'place-picked', detail: { place: added.name } }
  })
