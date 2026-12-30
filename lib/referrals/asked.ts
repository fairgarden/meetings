import { and, asc, eq, inArray, isNotNull, or } from 'drizzle-orm'
import { MEMBERSHIP } from '../bodies.ts'
import { db } from '../db.ts'
import { isId } from '../ids.ts'
import { TO_COME } from '../kinds.ts'
import type { File, Item, Meeting } from '../meetings.ts'
import { keepsBody, type Who } from '../rights.ts'
import { attendees, files, items, meetings, referrals } from '../schema.ts'
import { backAt, isAnswered, isOpen, thisOne, withThem, type Referral } from './linking.ts'
import { isOnIt } from './reporting.ts'
import { askedBy } from './sending.ts'

/** What a committee was asked, as whoever is on it reads it. */

/** The thing as those have it who were asked: by whose word, and with what they said of it, but nothing of what became of it elsewhere. */
export const asTheyHaveIt = (one: Referral, item: Item, from: Meeting): Item => ({
  ...item,
  ...(one.what === 'work' ? { title: null, motion: null, mover: null, moverName: null, work: null } : {}),
  asks: askedBy(one, from),
  tasks: one.tasks,
  recommends: one.says?.recommends ?? null,
  report: one.says?.report ?? null,
  approvals: null,
  outcome: null,
  fromOutcome: null,
  // What there is of a recommendation is theirs, and not of whoever asked.
  fromCommittee: one.name,
})

export interface Asked {
  referral: Referral
  /** What it is about, as it is with whoever asked, and their meeting. */
  item: Item
  from: Meeting
  /** Whom that meeting has: whoever moved it is one of them. */
  names: Map<string, string>
  files: File[]
  /** On which agenda of their own it is, where that is still to come. */
  theirs: { meeting: Meeting; item: string } | undefined
  /** The meeting that waits for it, where that is scheduled. */
  back: Meeting | undefined
}

/** One by its id, for what is written of it. */
export const askedOne = async (tenant: string, id: string): Promise<Pick<Asked, 'referral' | 'item' | 'from'> | undefined> => {
  const [found] = await (
    await db()
  )
    .select({ referral: referrals, item: items, from: meetings })
    .from(referrals)
    .innerJoin(items, and(eq(items.tenant, referrals.tenant), eq(items.id, referrals.item)))
    .innerJoin(meetings, and(eq(meetings.tenant, referrals.tenant), eq(meetings.code, referrals.meeting)))
    .where(thisOne({ tenant, id }))
  return found
}

/** The same with all there is around it, for whoever is on the body that is asked; undefined for anybody else, as for one that is not there. */
export const askedOf = async (tenant: string, who: Who, id: string): Promise<Asked | undefined> => {
  const database = await db()
  const found = isId(id) ? await askedOne(tenant, id) : undefined
  if (!found || !isOnIt(who, found.referral)) return undefined
  const { referral, item, from } = found
  const [people, own, [theirs], back] = await Promise.all([
    database.select({ account: attendees.account, name: attendees.name }).from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, from.code))),
    database.select().from(files).where(and(eq(files.tenant, tenant), eq(files.item, item.id))).orderBy(asc(files.position)),
    database.select({ item: items.id, meeting: meetings }).from(items).innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting))).where(and(withThem(referral), eq(items.state, 'on'), inArray(meetings.state, [...TO_COME, 'gathering', 'inSession']))).orderBy(asc(meetings.startsAt)).limit(1),
    database.transaction((tx) => (referral.what === 'approval' ? Promise.resolve(from) : backAt(tx, referral))),
  ])
  return { referral, item, from, names: new Map(people.flatMap(({ account, name }) => (account && name ? [[account, name]] : []))), files: own, theirs, back }
}

/** Which of these a committee has yet to answer, also where they are set aside on the agenda of whoever asked. */
export const stillWithThem = async (tenant: string, its: readonly Pick<Item, 'id' | 'referral' | 'asks'>[]): Promise<Set<string>> => {
  const ids = its.flatMap(({ referral, asks }) => (referral && !asks ? [referral] : []))
  const open = ids.length === 0 ? [] : await (await db()).select().from(referrals).where(and(eq(referrals.tenant, tenant), inArray(referrals.id, ids), isOpen))
  return new Set(its.flatMap(({ id, referral, asks }) => (!asks && open.some((one) => one.id === referral && !isAnswered(one)) ? [id] : [])))
}

export interface Waiting {
  referral: Referral
  item: Item
  from: Meeting
  /** That a body of theirs was asked, or that nobody could be told of it. */
  why: 'asked' | 'nobody'
}

/** Whether somebody is on a body that is asked about an item, or was: what is read with it is theirs to read then too. */
export const isAskedAbout = async (tenant: string, who: Who, item: string): Promise<boolean> => {
  const [bodies, elsewhere] = [who.seats.bodies.filter((body) => body !== MEMBERSHIP), and(eq(referrals.tenant, tenant), eq(referrals.item, item))]
  if (bodies.length === 0) return false
  return (await (await db()).select({ body: referrals.body }).from(referrals).where(elsewhere)).some((one) => isOnIt(who, one))
}

/** What one meeting asked of one body in one way, and has nothing of yet: an email is of all of it. */
export const askedTogether = async (tenant: string, { code, body, as }: { code: string; body: string; as: string }): Promise<{ from: Meeting; those: { referral: Referral; item: Item }[] } | undefined> => {
  const all = await (
    await db()
  )
    .select({ referral: referrals, item: items, from: meetings })
    .from(referrals)
    .innerJoin(items, and(eq(items.tenant, referrals.tenant), eq(items.id, referrals.item)))
    .innerJoin(meetings, and(eq(meetings.tenant, referrals.tenant), eq(meetings.code, referrals.meeting)))
    .where(and(eq(referrals.tenant, tenant), eq(referrals.meeting, code), eq(referrals.body, body), isOpen))
    .orderBy(asc(referrals.createdAt), asc(items.position))
  const those = all.filter(({ referral }) => referral.what === as && !isAnswered(referral))
  return those.length > 0 ? { from: those[0].from, those } : undefined
}

/** What there is to do about for somebody: what a body of theirs was asked and has said nothing of; and for whoever keeps the meeting that asked, or added a draft that waits for that, what nobody could be told of. */
export const waitingReferrals = async (tenant: string, who: Who): Promise<Waiting[]> => {
  const { bodies, chairs, keepsMinutes } = who.seats
  const isTheirDraft = and(eq(referrals.what, 'approval'), eq(items.askedBy, who.sub))
  const isPlain = bodies.every((body) => body === MEMBERSHIP) && chairs.length + keepsMinutes.length === 0
  const all = await (
    await db()
  )
    .select({ referral: referrals, item: items, from: meetings })
    .from(referrals)
    .innerJoin(items, and(eq(items.tenant, referrals.tenant), eq(items.id, referrals.item)))
    .innerJoin(meetings, and(eq(meetings.tenant, referrals.tenant), eq(meetings.code, referrals.meeting)))
    .where(and(eq(referrals.tenant, tenant), isOpen, isPlain ? isTheirDraft : or(eq(referrals.what, 'approval'), eq(meetings.state, 'adjourned'), isNotNull(referrals.toldAt))))
    .orderBy(asc(referrals.by), asc(referrals.createdAt), asc(items.position))
    .limit(200)
  return all.flatMap((one): Waiting[] => {
    if (isAnswered(one.referral)) return []
    if (isOnIt(who, one.referral) && one.referral.body !== MEMBERSHIP) return [{ ...one, why: 'asked' }]
    const isTheirs = keepsBody(who, one.from.body) || (one.referral.what === 'approval' && one.item.askedBy === who.sub)
    return (one.referral.waits === 'no-committee' || one.referral.waits === 'no-head') && isTheirs ? [{ ...one, why: 'nobody' }] : []
  })
}
