import { and, asc, eq, exists, gt, gte, inArray, or, sql } from 'drizzle-orm'
import { inLine, putAfter } from './agenda-order.ts'
import { isSameName } from './bodies.ts'
import { USUAL } from './bookers.ts'
import { db, type Transaction } from './db.ts'
import { TO_COME } from './kinds.ts'
import { NotDone, timeZoneOf, writeDown, type Meeting } from './meetings.ts'
import { seeWhoOpens } from './opening.ts'
import { addPlaceTo, isPlaceOpen, settle, tellBookers, type KnownPlace, type PlaceSaid } from './placing.ts'
import { mayBook } from './planning-rules.ts'
import { remindOfPlace } from './planned-ahead.ts'
import type { Who } from './rights.ts'
import { bookings, keptPlaces, meetings, places, settings } from './schema.ts'
import type { Site } from './site.ts'
import { wallAt } from './times.ts'
import { isFor } from './usable.ts'
import { endOf, isWaiting, saysNow, takeBackIfOther, turnOver } from './waiting-notice.ts'

/**
 * The list of places where meetings are held, in the order they are asked in.
 *
 * Whom to ask there, and the note, are for whoever may book one. So a page or
 * an email that anybody else has is given `FOR_ALL` of a place, and what is
 * here is read for the list and for booking alone.
 */

export type KeptPlace = typeof keptPlaces.$inferSelect

/** What somebody has to do with the list. */
export interface PlacesRights {
  /** They chair a body, keep its minutes, or book its places. */
  sees: boolean
  /** They may book one, and so change the list, and know whom to ask. */
  books: boolean
}

/** What somebody may do with it: what the documents let them do for any body they are on. Where they could not be read, nobody is let in on a guess. */
export const placesRights = async (site: Site, { sub, seats }: Who, roles: readonly string[], purpose: 'Show' | 'Act'): Promise<PlacesRights> => {
  const keepsAny = seats.chairs.length > 0 || seats.keepsMinutes.length > 0
  for (const body of seats.bodies) {
    const said = await mayBook(site, { sub, roles, body }, purpose)
    if (said === undefined) return { sees: keepsAny, books: false }
    if (said === null) {
      const books = keepsAny || seats.officer || roles.some((role) => USUAL.positions.some((position) => isSameName(position, role)))
      return { sees: books, books }
    }
    if (said) return { sees: true, books: true }
  }
  return { sees: keepsAny, books: false }
}

const its = (tenant: string, id: string) => and(eq(places.tenant, tenant), eq(places.id, id))
const listed = async (database: Pick<Transaction, 'select'>, tenant: string): Promise<KnownPlace[]> => inLine(await database.select().from(places).where(and(eq(places.tenant, tenant), eq(places.listed, true))))

/** The list, with whom to ask at each. */
export const placesOf = async (tenant: string): Promise<KnownPlace[]> => listed(await db(), tenant)
/** One that is on it. */
export const placeOf = async (tenant: string, id: string): Promise<KnownPlace | undefined> => (await placesOf(tenant)).find((one) => one.id === id)
/** Those a page about a meeting has to do with: the list, and any other that it is at, or was asked for it. */
export const placesFor = async (tenant: string, { code, placeId }: Pick<Meeting, 'code' | 'placeId'>): Promise<KnownPlace[]> => {
  const database = await db()
  const asked = exists(database.select({ place: bookings.place }).from(bookings).where(and(eq(bookings.tenant, tenant), eq(bookings.meeting, code), eq(bookings.place, places.id))))
  return database.select().from(places).where(and(eq(places.tenant, tenant), or(eq(places.listed, true), asked, placeId ? eq(places.id, placeId) : undefined)))
}

/** What each place keeps for the regular meetings of a body, as long as it does: to the end of its last day, where the organization is. */
export const keptAtPlace = async (tenant: string, place?: string): Promise<KeptPlace[]> => {
  const today = wallAt(new Date(), (await timeZoneOf(tenant)) ?? 'UTC').day
  return (await db()).select().from(keptPlaces).where(and(eq(keptPlaces.tenant, tenant), place ? eq(keptPlaces.place, place) : undefined, gte(keptPlaces.until, today))).orderBy(asc(keptPlaces.body))
}

export const addPlace = async ({ tenant }: Site, said: PlaceSaid, by: string): Promise<string> => (await (await db()).transaction((tx) => addPlaceTo(tx, tenant, said, by))).id

/** Work out anew where each meeting is that is to be held at a place, once something about that has changed. Gives back those whose notice waited for its time and says something else: it was taken back, and `endOf` is to follow. */
const settleThose = async (tx: Transaction, tenant: string, those: readonly Meeting[], by: string): Promise<string[]> => {
  const back: string[] = []
  if (those.length === 0) return back
  const [{ timeZone }] = await tx.select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant))
  for (const was of those) {
    const said = isWaiting(was) ? await saysNow(tx, was) : undefined
    const { meeting: now } = await settle(tx, was, timeZone)
    if (now.place !== was.place || now.placeIs !== was.placeIs) {
      await remindOfPlace(tx, now, timeZone)
      if (isPlaceOpen(now) && !isPlaceOpen(was)) await tellBookers(tx, now, 'changed', by)
      await writeDown(tx, was, by, now.placeIs === 'booked' && was.placeIs !== 'booked' ? { what: 'place-booked', detail: { place: now.place ?? '' } } : { what: 'changed', detail: { which: ['place'] } })
    }
    await seeWhoOpens(tx, now, timeZone, { by })
    if (said && (await takeBackIfOther(tx, now, said, timeZone, { by }))) back.push(was.code)
  }
  return back
}
/** The meetings to come that are to be there, each held until this is over. */
const thereNext = async (tx: Transaction, tenant: string, place: string) => {
  await turnOver(tx, tenant, eq(meetings.placeId, place))
  return tx
    .select()
    .from(meetings)
    .where(and(eq(meetings.tenant, tenant), eq(meetings.placeId, place), inArray(meetings.state, [...TO_COME]), gt(meetings.endsAt, sql`now()`)))
    .orderBy(asc(meetings.code))
    .for('update')
}
/** Once that is done, with the notice of each of these that was taken back. */
const endThose = async (site: Site, codes: readonly string[]) => {
  for (const code of codes) await endOf(site, code)
}

export const settleAgain = async (site: Site, place: string, by: string): Promise<void> => {
  const { tenant } = site
  await endThose(site, await (await db()).transaction(async (tx) => settleThose(tx, tenant, await thereNext(tx, tenant, place), by)))
}
/** How many meetings to come are to be there and have a notice that waits, which goes back once the place is called something else. */
export const noticesFor = async (tenant: string, place: string): Promise<number> =>
  (await db()).$count(meetings, and(eq(meetings.tenant, tenant), eq(meetings.placeId, place), eq(meetings.state, 'planned'), gt(meetings.noticeGoesAt, new Date())))

/** Change what is known of one: whoever has a meeting there is told of it as it is from then on. */
export const changePlace = async (site: Site, id: string, said: PlaceSaid, by: string): Promise<void> => {
  const { tenant } = site
  const back = await (await db()).transaction(async (tx) => {
    await thereNext(tx, tenant, id)
    const [now] = await tx.update(places).set(said).where(and(its(tenant, id), eq(places.listed, true))).returning({ id: places.id })
    if (!now) throw new NotDone('gone')
    // It isn't kept for meetings that it is not for. What is booked already stays so.
    const kept = await tx.select({ body: keptPlaces.body }).from(keptPlaces).where(and(eq(keptPlaces.tenant, tenant), eq(keptPlaces.place, id)))
    const ended = kept.filter(({ body }) => !isFor(said, { body, kind: 'regular' })).map(({ body }) => body)
    if (ended.length > 0) await tx.delete(keptPlaces).where(and(eq(keptPlaces.tenant, tenant), eq(keptPlaces.place, id), inArray(keptPlaces.body, ended)))
    // With any that was planned there meanwhile.
    return settleThose(tx, tenant, await thereNext(tx, tenant, id), by)
  })
  await endThose(site, back)
}

/** Put one after another, or first with null: the order they are asked in from then on. */
export const movePlace = async ({ tenant }: Site, id: string, after: string | null): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const line = await listed(tx, tenant)
    const moved = line.some((one) => one.id === id) ? putAfter(line, id, after) : undefined
    if (!moved) throw new NotDone('gone')
    for (const { id: which, position } of moved) await tx.update(places).set({ position }).where(its(tenant, which))
  })

/**
 * Take one off the list. A meeting that was there, or was to be, still says
 * where: so it stays then, and whom to ask with it for as long as somebody may
 * have to.
 */
export const takeOff = async ({ tenant }: Site, id: string): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const [gone] = await tx.update(places).set({ listed: false }).where(and(its(tenant, id), eq(places.listed, true))).returning({ id: places.id })
    if (!gone) throw new NotDone('gone')
    await tx.delete(keptPlaces).where(and(eq(keptPlaces.tenant, tenant), eq(keptPlaces.place, id)))
    const [used] = await tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.placeId, id))).limit(1)
    const [asked] = await tx.select({ meeting: bookings.meeting }).from(bookings).where(and(eq(bookings.tenant, tenant), eq(bookings.place, id))).limit(1)
    if (!used && !asked) await tx.delete(places).where(its(tenant, id))
  })

/** They don't keep it any more for the regular meetings of a body. What is booked already stays so, until somebody says otherwise. */
export const keepNoMore = async ({ tenant }: Site, place: string, body: string): Promise<void> => {
  await (await db()).delete(keptPlaces).where(and(eq(keptPlaces.tenant, tenant), eq(keptPlaces.place, place), eq(keptPlaces.body, body)))
}
