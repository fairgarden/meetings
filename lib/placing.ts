import { and, asc, eq, inArray } from 'drizzle-orm'
import { atTheEnd, inLine } from './agenda-order.ts'
import { isSameBody } from './bodies.ts'
import type { Executor, Transaction } from './db.ts'
import { takeBackEmails, writeTo } from './emails.ts'
import type { Opener, PlaceIs } from './kinds.ts'
import { NotDone, type Meeting } from './meetings.ts'
import { bookersOf } from './rights.ts'
import { attendees, bookings, keptPlaces, meetings, places } from './schema.ts'
import { isRegularDay, wallAt } from './times.ts'
import { canBe, usable, type Invited, type Usable } from './usable.ts'

/**
 * Where a meeting is, and whether anybody there has said yes. It is worked out
 * anew with every change that has to do with it, in the same transaction, and
 * written down with the meeting: so a page, an email and the notice all have
 * the same, and nothing goes by a yes that was for another day.
 */

export type KnownPlace = typeof places.$inferSelect
export type Booking = typeof bookings.$inferSelect

/** What somebody writes of a place. */
export type PlaceSaid = Pick<KnownPlace, 'name' | 'address' | 'door' | 'wheelchair' | 'restroom' | 'restroomNote' | 'ours' | 'holds' | 'usedFor' | 'openers' | 'contactName' | 'contactPhone' | 'contactEmail' | 'note'>

/** As much of one as everybody is told who is invited to a meeting there: never whom to ask, the note, or who has a key. */
export const FOR_ALL = { id: places.id, name: places.name, address: places.address, door: places.door, wheelchair: places.wheelchair, restroom: places.restroom, restroomNote: places.restroomNote, ours: places.ours }
export type PlaceForAll = Pick<KnownPlace, keyof typeof FOR_ALL>

/** "The library, 5 Elm Street" */
export const asTold = ({ name, address }: Pick<KnownPlace, 'name' | 'address'>): string => (address ? `${name}, ${address}` : name)

/** Nobody there has said yes, or nobody knows where it is yet: no notice goes out with that. */
export const isPlaceOpen = ({ placeIs }: Pick<Meeting, 'placeIs'>): boolean => placeIs === 'sought' || placeIs === 'proposed'

type When = Pick<Meeting, 'startsAt' | 'endsAt'>
/** Whether what they said is about the time the meeting is at now. */
export const isAboutNow = (booking: When, meeting: When): boolean => booking.startsAt.getTime() === meeting.startsAt.getTime() && booking.endsAt.getTime() === meeting.endsAt.getTime()
export const isBooked = (booking: Booking, meeting: When): boolean => booking.state === 'booked' && booking.toldAt === null && isAboutNow(booking, meeting)
/** They said no to this very time, or can't have it any more. */
export const isRefused = (booking: Booking, meeting: When): boolean => (booking.state === 'refused' || booking.state === 'lost') && isAboutNow(booking, meeting)
/** Another time, that they had the meeting down for and as far as anybody knows still do. */
export const hadFor = (booking: Booking, meeting: When): Date | null => (booking.toldAt ? null : (booking.had ?? (booking.state === 'booked' && !isAboutNow(booking, meeting) ? booking.startsAt : null)))

/** Whoever waits for a meeting that is not held, or not there: they are to be told. Nobody, while it could still be at any of them. */
export const toTell = (meeting: Pick<Meeting, 'state' | 'placeIs' | 'placeId' | 'startsAt' | 'endsAt'>, those: readonly Booking[]): Booking[] => {
  const isOff = meeting.state === 'cancelled'
  if (!isOff && isPlaceOpen(meeting)) return []
  return those.filter((one) => one.toldAt === null && (one.state === 'asked' || one.state === 'booked' || one.had !== null) && (isOff || one.place !== meeting.placeId))
}

export const bookingsOf = async (database: Executor, tenant: string, codes: readonly string[]): Promise<Booking[]> =>
  codes.length === 0 ? [] : database.select().from(bookings).where(and(eq(bookings.tenant, tenant), inArray(bookings.meeting, [...codes]))).orderBy(asc(bookings.askedAt), asc(bookings.place))

/** Who is invited to a meeting, as far as that goes to say who opens its place. */
export const invitedTo = async (database: Executor, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>): Promise<Invited> => {
  const [its] = await database.select({ rosterAt: meetings.rosterAt }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
  const people = await database.select({ account: attendees.account, status: attendees.status, said: attendees.said, onBody: attendees.onBody }).from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code)))
  return { people, isKnown: its?.rosterAt != null }
}

/** Who can open a place; nobody in particular, where that is anybody. Only for whoever may know, and for those people themselves. */
export const openersOf = async (database: Executor, tenant: string, id: string | null): Promise<Opener[]> =>
  id === null ? [] : ((await database.select({ openers: places.openers }).from(places).where(and(eq(places.tenant, tenant), eq(places.id, id))))[0]?.openers ?? [])

/** Whether a meeting can be at each of these. */
export const usableAt = async <One extends Pick<KnownPlace, 'usedFor' | 'openers'>>(database: Executor, meeting: Pick<Meeting, 'tenant' | 'code' | 'kind' | 'body'>, those: readonly One[]): Promise<(one: One) => Usable> => {
  const invited = those.some(({ openers }) => openers.length > 0) ? await invitedTo(database, meeting) : { people: [], isKnown: true }
  return (one) => usable(one, meeting, invited)
}

/** Throws where a meeting can't be at a place, with why: whoever wants it there has to be told, whatever their page still had. */
export const mustBeUsable = async (tx: Transaction, meeting: Pick<Meeting, 'tenant' | 'code' | 'kind' | 'body'>, id: string): Promise<void> => {
  const those = await tx.select().from(places).where(and(eq(places.tenant, meeting.tenant), eq(places.id, id)))
  const is = await usableAt(tx, meeting, those)
  for (const one of those) {
    const what = is(one)
    if (!canBe(what)) throw new NotDone(what)
  }
}

/** Where somebody says that it is. */
export type Where =
  | { at: 'place'; id: string }
  /** Typed in: only for this meeting, or for the list as well. */
  | { at: 'new'; said: PlaceSaid; isListed: boolean }
  /** Somewhere, and nobody knows where yet. */
  | { at: 'sought' }
  | { at: 'call' }

export type AtPlace = Pick<Meeting, 'placeId' | 'placeIs'>
const isSameWord = (one: string, other: string) => one.localeCompare(other, undefined, { sensitivity: 'base' }) === 0

/** Put a place at the end of the list, or beside it. */
export const addPlaceTo = async (tx: Transaction, tenant: string, said: PlaceSaid, by: string, listed = true): Promise<KnownPlace> => {
  const line = await tx.select({ id: places.id, position: places.position }).from(places).where(eq(places.tenant, tenant))
  const [added] = await tx.insert(places).values({ ...said, tenant, listed, position: atTheEnd(line), addedBy: by }).returning()
  return added
}

/** The place somebody means: `settle` says how far it is. Undefined where there is none on the list, and it is not where the meeting is already. */
export const takeWhere = async (tx: Transaction, tenant: string, where: Where, by: string, now: string | null = null): Promise<AtPlace | undefined> => {
  if (where.at === 'call') return { placeId: null, placeIs: null }
  if (where.at === 'sought') return { placeId: null, placeIs: 'sought' }
  const known = await tx.select().from(places).where(eq(places.tenant, tenant))
  if (where.at === 'place') return known.some(({ id, listed }) => id === where.id && (listed || id === now)) ? { placeId: where.id, placeIs: 'proposed' } : undefined
  const { said, isListed } = where
  // One that is on the list already is that one, with what is known of it.
  const same = known.find(({ listed, name, address }) => listed && isSameWord(name, said.name) && (said.address === null || isSameWord(address ?? '', said.address)))
  return { placeId: (same ?? (await addPlaceTo(tx, tenant, said, by, isListed))).id, placeIs: 'proposed' }
}

/** Whether they have a body's regular meetings down already, and this is one of those. */
const keptFor = async (tx: Transaction, { tenant, body, kind, placeId, startsAt, endsAt }: Meeting, timeZone: string) => {
  if (kind !== 'regular' || placeId === null) return undefined
  const { day, time } = wallAt(startsAt, timeZone)
  const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000
  const those = await tx.select().from(keptPlaces).where(and(eq(keptPlaces.tenant, tenant), eq(keptPlaces.place, placeId)))
  return those.find((one) => isSameBody(one.body, body) && one.starts === time && minutes <= one.lasts && day <= one.until && isRegularDay(day, { week: one.week, day: one.day }))
}

/** What each place is for a meeting: the one that has it already, those that can still be asked in the order of the list, those that said no, and those that it can't be at whatever they say. */
export const inTurn = <One extends Pick<KnownPlace, 'id' | 'listed' | 'position'>>(
  known: readonly One[],
  those: readonly Booking[],
  meeting: Pick<Meeting, 'placeId' | 'startsAt' | 'endsAt'>,
  is: (one: One) => Usable
): { open: One[]; refused: One[]; cannot: One[] } => {
  const about = (id: string) => those.find(({ place }) => place === id)
  const isOpen = ({ id }: One) => !about(id) || !isRefused(about(id)!, meeting)
  const has = ({ id }: One) => about(id) !== undefined && isBooked(about(id)!, meeting)
  const own = inLine(known.filter(({ id, listed }) => listed || id === meeting.placeId || about(id)))
  const first = (one: One) => (has(one) ? 0 : one.id === meeting.placeId ? 1 : 2)
  const [left, refused] = [own.filter(isOpen), own.filter((one) => !isOpen(one))]
  return { open: left.filter((one) => canBe(is(one))).sort((one, other) => first(one) - first(other)), refused, cannot: left.filter((one) => !canBe(is(one))) }
}

/**
 * Work out where a meeting is after something about it has changed, and write
 * it down. Where they said no, or it can't be there, it is the next place in
 * turn that is proposed; one that needs no booking is only ever picked by
 * somebody. What was booked stays so: who can open that is for `opening.ts`.
 */
export const settle = async (tx: Transaction, meeting: Meeting, timeZone: string): Promise<{ meeting: Meeting; bookings: Booking[] }> => {
  const { tenant, code } = meeting
  const of = and(eq(meetings.tenant, tenant), eq(meetings.code, code))
  let those = await bookingsOf(tx, tenant, [code])
  let current: KnownPlace | undefined
  let isSought = meeting.placeIs === 'sought'
  if (meeting.placeId) {
    // Held, so that nobody changes what it is called meanwhile.
    ;[current] = await tx.select().from(places).where(and(eq(places.tenant, tenant), eq(places.id, meeting.placeId))).for('share')
    const own = those.find((one) => one.place === meeting.placeId)
    const isAgreed = current?.ours || (own !== undefined && isBooked(own, meeting))
    if ((own && isRefused(own, meeting)) || (current && !isAgreed && !canBe((await usableAt(tx, meeting, [current]))(current)))) {
      const known = await tx.select().from(places).where(eq(places.tenant, tenant))
      const [next] = inTurn(known, those, meeting, await usableAt(tx, meeting, known)).open
      current = next?.ours ? undefined : next
      isSought = current === undefined
    }
  }
  const placed = { ...meeting, placeId: current?.id ?? null }
  if (current && !current.ours && !those.some((one) => one.place === current.id && isAboutNow(one, meeting) && one.toldAt === null)) {
    const kept = await keptFor(tx, placed, timeZone)
    if (kept) {
      const row = { state: 'booked' as const, startsAt: meeting.startsAt, endsAt: meeting.endsAt, askedAt: null, askedBy: null, answeredAt: kept.at, answeredBy: kept.by, saidBy: kept.saidBy, isKept: true, had: null, toldAt: null }
      await tx.insert(bookings).values({ tenant, meeting: code, place: current.id, ...row }).onConflictDoUpdate({ target: [bookings.tenant, bookings.meeting, bookings.place], set: row })
      those = await bookingsOf(tx, tenant, [code])
    }
  }
  const placeIs: PlaceIs | null = !current ? (isSought ? 'sought' : null) : current.ours ? 'ours' : those.some((one) => one.place === current.id && isBooked(one, meeting)) ? 'booked' : 'proposed'
  const now = { placeId: placed.placeId, placeIs, place: current ? asTold(current) : null }
  await tx.update(meetings).set(now).where(of)
  return { meeting: { ...meeting, ...now }, bookings: those }
}

/** Why a place is to be booked: it is new, it was moved, somebody chose another, or it fell through. */
export type WhyBook = 'scheduled' | 'moved' | 'changed' | 'lost'

/** Tell whoever books it that there is something to book, but for who brought that about: once, whatever was changed twice within a minute. `lost` is the place that fell through. */
export const tellBookers = async (tx: Transaction, meeting: Meeting, why: WhyBook, by: string | null, whom = bookersOf(meeting), lost?: string): Promise<void> => {
  const { tenant, code } = meeting
  await takeBackEmails(tx, tenant, 'place-to-book', code)
  await writeTo(tx, tenant, whom.flatMap((sub) => (sub === by ? [] : [{ sub, about: { what: 'place-to-book', code, why, ...(lost && { place: lost }) } }])))
}
/** Tell them that somebody still waits for a meeting that isn't there any more, or at all. */
export const tellToTell = async (tx: Transaction, meeting: Meeting, by: string): Promise<void> => {
  const { tenant, code } = meeting
  await takeBackEmails(tx, tenant, 'place-to-tell', code)
  await writeTo(tx, tenant, bookersOf(meeting).flatMap((sub) => (sub === by ? [] : [{ sub, about: { what: 'place-to-tell', code } }])))
}

/** What each of these is called, by its id. */
export const namesOfPlaces = async (database: Executor, tenant: string, ids: readonly string[]): Promise<Map<string, string>> =>
  ids.length === 0 ? new Map() : new Map((await database.select({ id: places.id, name: places.name }).from(places).where(and(eq(places.tenant, tenant), inArray(places.id, [...ids])))).map(({ id, name }) => [id, name]))
