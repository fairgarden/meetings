import { and, eq, getTableColumns, lte, sql } from 'drizzle-orm'
import { SaidNo } from './asking.ts'
import { isPreview } from './config.ts'
import { db, type Transaction } from './db.ts'
import { deliver } from './delivering.ts'
import { logError, withoutValues } from './log.ts'
import { inDays, inSeconds, LEASE_S, lookingFor, MOST_AT_ONCE, now, sendAll, waitAfter } from './outbox.ts'
import { emails } from './schema.ts'
import { serviceUrl } from './services.ts'
import { siteToDo, type Site } from './site.ts'

/**
 * What one person is sent an email about. What it is about is written down as
 * it comes about, and the email once it goes: see `outbox.ts` for how it gets
 * there, and `emails-written.tsx` for what it says. Where no service delivers
 * email, none is sent, and everything here is on a page all the same.
 */

/**
 * What an email is about: `what` names what writes it, in `emails-written.tsx`,
 * and the rest is what that needs to find it again.
 */
export interface About {
  what: string
  [detail: string]: string | number
}

/** How long it is tried for: after that it is old news. */
const GIVEN_UP_DAYS = 3

export type Row = typeof emails.$inferSelect

const looking = lookingFor('emails')
/** Those of a preview are a preview's to send, and those of the site the site's. */
const ofThisOne = (tenant: string) => and(eq(emails.tenant, tenant), eq(emails.preview, isPreview()))

/** Somebody to be sent an email: once the transaction in which this comes about is over, or `at` a time, if it is still of use then. */
export interface ToWrite {
  sub: string
  about: About
  at?: Date
}

const DAY_MS = 24 * 60 * 60 * 1000

export const writeTo = async (tx: Pick<Transaction, 'insert'>, tenant: string, whom: readonly ToWrite[]): Promise<void> => {
  if (whom.length === 0) return
  const rows = whom.map(({ sub, about, at }) => ({ tenant, sub, about, preview: isPreview(), nextAt: at ?? now, expiresAt: at ? new Date(at.getTime() + GIVEN_UP_DAYS * DAY_MS) : inDays(GIVEN_UP_DAYS) }))
  await tx.insert(emails).values(rows)
  looking.wasWritten()
}

/** Those that wait about a meeting, of one kind: for one that is planned anew, or gone. */
const waitingAbout = (tenant: string, what: string, code: string) => and(eq(emails.tenant, tenant), sql`${emails.about}->>'what' = ${what}`, sql`${emails.about}->>'code' = ${code}`)
export const takeBackEmails = async (tx: Pick<Transaction, 'delete'>, tenant: string, what: string, code: string): Promise<void> => {
  await tx.delete(emails).where(waitingAbout(tenant, what, code))
}
/** Who is to be sent one of a kind about a meeting already, and need not be written to twice. */
export const waitFor = async (tx: Pick<Transaction, 'select'>, tenant: string, what: string, code: string): Promise<string[]> =>
  (await tx.select({ sub: emails.sub }).from(emails).where(waitingAbout(tenant, what, code))).map(({ sub }) => sub)

const its = ({ tenant, id }: Row) => and(eq(emails.tenant, tenant), eq(emails.id, id))

/** Take on what is to be sent now, if nobody has. */
const take = async (tenant: string): Promise<Row[]> => {
  const database = await db()
  const due = database
    .$with('due')
    .as(database.select({ id: emails.id }).from(emails).where(and(ofThisOne(tenant), lte(emails.nextAt, now))).orderBy(emails.nextAt).limit(MOST_AT_ONCE).for('update', { skipLocked: true }))
  return database
    .with(due)
    .update(emails)
    .set({ attempts: sql`${emails.attempts} + 1`, nextAt: inSeconds(LEASE_S) })
    .from(due)
    .where(and(eq(emails.tenant, tenant), eq(emails.id, due.id)))
    .returning(getTableColumns(emails))
}

const secondsUntilNext = async (tenant: string): Promise<number | null> => {
  const [{ seconds }] = await (await db()).select({ seconds: sql<number | null>`extract(epoch from min(${emails.nextAt}) - ${now})::float8` }).from(emails).where(ofThisOne(tenant))
  return seconds
}

/** Write one, and have it sent. Undefined where that is done with, and else what is in the way. */
const sendOne = async (site: Site, row: Row): Promise<Error | undefined> => {
  const database = await db()
  try {
    // Only here: whoever only has something written down needs none of how it looks.
    const { emailFor } = await import('./emails-written.tsx')
    const email = await emailFor(site, row)
    if (email) await deliver(site, row.sub, { expiresAt: row.expiresAt, ...email }, `${row.about.what}-${row.id}`)
    await database.delete(emails).where(its(row))
    return undefined
  } catch (error) {
    // That there is nothing at that address is nothing it says of this email.
    if (error instanceof SaidNo && error.code !== 404) {
      await database.delete(emails).where(its(row))
      logError(`[meetings] an email about ${row.about.what} was turned away, and is not sent`, error)
      return undefined
    }
    await database.update(emails).set({ nextAt: inSeconds(waitAfter(row.attempts)) }).where(its(row))
    return withoutValues(error)
  }
}

/** Send what there is to send on a site, as far as it can be now. */
export const sendEmails = async (of: Site): Promise<void> => {
  // On its own domain, whichever address of this deployment somebody came by.
  const site = siteToDo(of, of.tenant)
  if (!site) return
  const { tenant } = site
  const isSent = serviceUrl(site, 'delivery') !== undefined
  const gone = await (await db()).delete(emails).where(and(ofThisOne(tenant), isSent ? lte(emails.expiresAt, now) : undefined)).returning({ id: emails.id })
  if (!isSent) return
  if (gone.length > 0) console.warn(`[meetings] ${gone.length} emails could not be sent in ${GIVEN_UP_DAYS} days, and are not any more`)
  await sendAll({ what: 'an email', take: () => take(tenant), send: (row) => sendOne(site, row), untilNext: () => secondsUntilNext(tenant) })
}

/** Send them as somebody comes by, once they have their answer. It never throws. */
export const sendAfter = async (site: Site): Promise<void> => {
  if (!looking.isTime(site.tenant)) return
  await sendEmails(site).catch((error: unknown) => logError('[meetings] what is to be sent could not be', error))
}
