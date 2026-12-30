import { and, eq, inArray, sql } from 'drizzle-orm'
import { newerClaims, type ClaimsChange, type ClaimValue, type LastTold } from '@fairgarden/policy/signals'
import { db, type Transaction } from './db.ts'
import { forgetSome, holding, isOver, OUTLASTED, revoke } from './revocations.ts'
import { people, type KnownClaim } from './schema.ts'
import type { Session } from './session.ts'

/**
 * Who has signed in here, and what the members service said they are when they
 * did: whether they are a member, and which roles they have. Nobody is given a
 * role here: what one is on is worked out in `bodies.ts`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type Person = typeof people.$inferSelect

/** What somebody is here, by their last sign-in. */
export interface Standing {
  sub: string
  member: boolean
  roles: string[]
}

/** What somebody is to the organization, as the id service has it from whichever service says. */
type Membership = Pick<Standing, 'member' | 'roles'>
const NOTHING: Membership = { member: false, roles: [] }

/** What somebody lets this service know: null of what they share no more, and nothing of what was not said. */
interface Told {
  name?: string | null
  email?: string | null
  membership?: Membership | null
}

/** What is known of somebody, in a transaction that has them to itself: and held, so that nobody takes it for old meanwhile. */
const personIn = async (tx: Transaction, tenant: string, sub: string): Promise<Person | undefined> =>
  (await tx.select().from(people).where(and(eq(people.tenant, tenant), eq(people.sub, sub))).for('update'))[0]

/** When this service was last told of a claim. An address is one thing here, with whether it is verified. */
const lastTold =
  (person: Person | undefined): LastTold =>
  (claim) => {
    const at = person?.told[(claim === 'email_verified' ? 'email' : claim) as KnownClaim]
    return at === undefined ? undefined : new Date(at)
  }

/** Write what somebody is told to be, and when that was, in a transaction that has them to itself. Of their address only when. */
const keep = async (tx: Transaction, tenant: string, sub: string, person: Person | undefined, { name, email, membership }: Told, at: Date): Promise<void> => {
  const told = Object.fromEntries(Object.entries({ name, email, membership }).flatMap(([claim, is]) => (is === undefined ? [] : [[claim, at.getTime()]])))
  if (Object.keys(told).length === 0) return
  // Whoever has been in stays, beside what they did here. Of anybody else it is only for a session of theirs to go by.
  const stays = person?.member === true || membership?.member === true || person?.forgetAt === null
  const set = {
    ...(name ? { name } : {}),
    ...(membership === undefined ? {} : (membership ?? NOTHING)),
    told: { ...person?.told, ...told },
    forgetAt: stays ? null : OUTLASTED,
  }
  await tx
    .insert(people)
    .values({ tenant, sub, ...set })
    .onConflictDoUpdate({ target: [people.tenant, people.sub], set: { ...set, updatedAt: sql`now()` } })
  if (!stays) await forgetSome(tx, tenant)
}

/**
 * Take what somebody's sign-in tells: only what nothing as new is known of,
 * which is the test an event goes through as well, since either can be the
 * older. Undefined, and nothing is taken, where the session it would begin is
 * over already. Else whether they are a member: of somebody who is none and
 * never was, nothing is kept.
 */
export const rememberSignIn = async (
  tenant: string,
  { sub, name, member, roles = [], ...session }: Pick<Session, 'sub' | 'sid' | 'at' | 'toldAt' | 'name'> & { member: boolean; roles?: string[] }
): Promise<{ reads: boolean } | undefined> =>
  holding(tenant, sub, async (tx) => {
    const { rows } = await tx.execute<{ over: boolean }>(sql`select ${isOver(tenant, { sub, ...session })} as over`)
    if (rows[0].over) return undefined
    const person = await personIn(tx, tenant, sub)
    if (!person && !member) return { reads: false }
    const at = new Date(session.toldAt)
    // Always told of, and as nothing where the id service says nothing: what lets somebody in is never what was known before.
    const told: Told = { name, membership: { member, roles: member ? roles : [] } }
    const newer = newerClaims({ name: name ?? null, membership: null }, at, lastTold(person))
    await keep(tx, tenant, sub, person, Object.fromEntries(Object.entries(told).filter(([claim]) => claim in newer)), at)
    return { reads: 'membership' in newer ? member : person?.member === true }
  })

/** What the id service says that somebody lets this service know now, as an event has it. */
export const changeClaims = async (tenant: string, { sub, at, newerThan }: ClaimsChange): Promise<void> =>
  holding(tenant, sub, async (tx) => {
    const person = await personIn(tx, tenant, sub)
    const { name, email, email_verified: verified, membership } = newerThan(lastTold(person))
    const text = (value: ClaimValue | undefined) => (typeof value === 'string' && value ? value : null)
    await keep(
      tx,
      tenant,
      sub,
      person,
      {
        ...(name === undefined ? {} : { name: text(name) }),
        // Which address it is now is kept nowhere: a session of theirs shows none, until they sign in again.
        ...(email === undefined && verified === undefined ? {} : { email: null }),
        // An event has no more of it than that they share it no more: what they are now, they are told as they sign in.
        ...(membership === null ? { membership } : {}),
      },
      at
    )
  })

/**
 * A session as things are now: whether it is over; whether whoever has it is a
 * member; and what to call them, which is what the session has only where
 * nobody was told of that since. In one read, since every page asks.
 */
export const asOfNow = async (session: Session): Promise<{ over: boolean; reads: boolean } & Pick<Session, 'name' | 'email'>> => {
  const { tenant, sub, toldAt } = session
  const [{ over, person }] = await (await db())
    .select({ over: isOver(tenant, session), person: people })
    .from(sql`(select 1) as one`)
    .leftJoin(people, and(eq(people.tenant, tenant), eq(people.sub, sub)))
  const isTold = (claim: 'name' | 'email') => person !== null && (person.told[claim] ?? -1) >= toldAt
  return {
    over,
    reads: person?.member === true,
    name: person && (session.name === undefined || isTold('name')) ? person.name : session.name,
    // Only an event tells of an address here, and it is none that is kept.
    email: isTold('email') ? null : session.email,
  }
}

/** What somebody is here now. */
export const standingOf = async (tenant: string, sub: string): Promise<Standing> => {
  const [person] = await (await db()).select().from(people).where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
  return { sub, member: person?.member === true, roles: person?.member ? person.roles : [] }
}

/**
 * What they are to the organization has changed: they are nothing here until
 * they sign in again, and are told anew, be it in the second of the last time.
 */
export const endSessionsOf = async (tenant: string, sub: string): Promise<void> =>
  holding(tenant, sub, async (tx) => {
    await tx
      .update(people)
      .set({ ...NOTHING, told: sql`${people.told} - 'membership'`, updatedAt: sql`now()` })
      .where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
    // The moment is from once nobody else has them: whoever came in while this waited is out as well.
    await revoke(tx, tenant, 'begun', sub, sql`clock_timestamp()`)
  })

/** What to call whoever did something here, by their `sub`. Nobody who shares no name is there. */
export const namesOf = async (tenant: string, subs: Iterable<string>): Promise<Map<string, string>> => {
  const wanted = [...new Set(subs)]
  if (wanted.length === 0) return new Map()
  const found = await (await db()).select({ sub: people.sub, name: people.name }).from(people).where(and(eq(people.tenant, tenant), inArray(people.sub, wanted)))
  return new Map(found.flatMap(({ sub, name }) => (name ? [[sub, name]] : [])))
}
