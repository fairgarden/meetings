import { and, eq, getTableColumns, gt, inArray, isNotNull, isNull, lt, lte, or, sql, type SQL } from 'drizzle-orm'
import { SaidNo } from './asking.ts'
import { isPreview } from './config.ts'
import { db, type Transaction } from './db.ts'
import { asOne, deliverToMany } from './delivering.ts'
import type { MailingKind, NoticeSaid, Told } from './kinds.ts'
import { logError, withoutValues } from './log.ts'
import { inSeconds, keepAt, LEASE_S, lookingFor, now, sendAll, waitAfter } from './outbox.ts'
import { mailings } from './schema.ts'
import { serviceUrl } from './services.ts'
import { siteToDo, type Site } from './site.ts'

/**
 * What everybody a meeting is of is sent: its notice, a correction, that it is
 * called off, and a reminder. Each is written down in the change that brings it
 * about, once, and what it says as it goes: see `mailings-written.tsx`. It
 * stays, to say when it went and to how many. A notice that was given a time is
 * among them, and is with the service that delivers it from the start: see
 * `waiting-notice.ts`.
 */

export type Row = typeof mailings.$inferSelect

const looking = lookingFor('mailings')
const ofThisOne = (tenant: string) => and(eq(mailings.tenant, tenant), eq(mailings.preview, isPreview()))
const its = ({ tenant, id }: Pick<Row, 'tenant' | 'id'>) => and(eq(mailings.tenant, tenant), eq(mailings.id, id))
const ofMeeting = (tenant: string, meeting: string, what: MailingKind) => and(eq(mailings.tenant, tenant), eq(mailings.meeting, meeting), eq(mailings.what, what))

export interface ToSend {
  tenant: string
  meeting: string
  what: MailingKind
  at: Date
  /** After this it is of no use. */
  expiresAt: Date
  /** What a correction corrects. */
  before?: Told
  /** Of a notice that was given a time: when that is, and what it says. `at` is by when it is to be handed in. */
  goesAt?: Date
  said?: NoticeSaid
  /** Of one that is not for everybody: whom it is for. What is printed with it is there by now. */
  whom?: string[]
  printed?: string | null
}

/** Something is there to be sent, or to be done about what was. */
export const noteWritten = (): void => looking.wasWritten()

/** Have one sent, after any of its kind that went before it. Gives back what it is known by. */
export const mailLater = async (tx: Transaction, { at, ...row }: ToSend): Promise<string> => {
  const [{ nth }] = await tx.select({ nth: sql<number>`coalesce(max(${mailings.nth}), 0)::int + 1` }).from(mailings).where(ofMeeting(row.tenant, row.meeting, row.what))
  const [{ id }] = await tx.insert(mailings).values({ ...row, nth, nextAt: at, preview: isPreview() }).returning({ id: mailings.id })
  looking.wasWritten()
  return id
}

const isWaiting = and(isNull(mailings.sentAt), isNotNull(mailings.nextAt))
/** Those that have not gone yet are not to go any more. One that was given a time is somebody else's by now, and is taken back there. */
export const callOff = async (tx: Pick<Transaction, 'delete'>, tenant: string, meeting: string, what?: MailingKind): Promise<void> => {
  await tx.delete(mailings).where(and(eq(mailings.tenant, tenant), eq(mailings.meeting, meeting), what && eq(mailings.what, what), isNull(mailings.goesAt), isWaiting))
}

/** What goes with one is there, or can't be had: it waits for nothing any more. */
export const isReady = async (tenant: string, id: string, printed?: string): Promise<void> => {
  await (await db())
    .update(mailings)
    .set({ nextAt: now, ...(printed ? { printed } : {}) })
    .where(and(its({ tenant, id }), isWaiting, eq(mailings.attempts, 0)))
  looking.wasWritten()
}

/** One at a time: each can have a file with it, and each goes to everybody. */
const take = async (tenant: string): Promise<Row[]> => {
  const database = await db()
  const due = database
    .$with('due')
    .as(database.select({ id: mailings.id }).from(mailings).where(and(ofThisOne(tenant), lte(mailings.nextAt, now))).orderBy(mailings.nextAt).limit(1).for('update', { skipLocked: true }))
  return database
    .with(due)
    .update(mailings)
    .set({ attempts: sql`${mailings.attempts} + 1`, nextAt: inSeconds(LEASE_S) })
    .from(due)
    .where(and(eq(mailings.tenant, tenant), eq(mailings.id, due.id)))
    .returning(getTableColumns(mailings))
}

const untilNext = async (tenant: string, which?: SQL): Promise<number | null> => {
  const [{ seconds }] = await (await db()).select({ seconds: sql<number | null>`extract(epoch from min(${mailings.nextAt}) - ${now})::float8` }).from(mailings).where(and(ofThisOne(tenant), which))
  return seconds
}
/** What can't wait for whoever comes by next, and would be of use by the time it is tried again: that a meeting is called off or is another one now, and that a notice doesn't go after all. */
const cantWait = and(lt(mailings.nextAt, mailings.expiresAt), or(isNotNull(mailings.takenBackAt), and(inArray(mailings.what, ['correction', 'cancellation']), gt(mailings.attempts, 0))))

const send = async (site: Site, row: Row): Promise<Error | undefined> => {
  if (row.goesAt) {
    const failed = await (await import('./waiting-notice.ts')).seeTo(site, row)
    // One that could not be handed in is out of the way by now, and whoever it was for is still without.
    if (!failed && row.what === 'notice-besides') await (await import('./joined-since.ts')).catchUp(site, row.meeting)
    return failed
  }
  const database = await db()
  const end = (set: { sentAt?: SQL; name?: string | null; sentTo?: number; whom?: string[] }) => database.update(mailings).set({ ...set, nextAt: null }).where(its(row))
  try {
    const { mailingFor } = await import('./mailings-written.tsx')
    const written = await mailingFor(site, row)
    const parts = written ? [written, ...(written.apart ? [written.apart] : [])].filter(({ to }) => to.length > 0) : []
    if (parts.length === 0) {
      await end({ sentTo: 0 })
      return undefined
    }
    const names: string[] = []
    for (const part of parts) names.push(await deliverToMany(site, part.to, { expiresAt: row.expiresAt, ...part.email }, `${row.what}-${row.id}${part === written ? '' : '-apart'}`))
    await end({ sentAt: now, name: asOne(names.filter(Boolean)) || null, sentTo: parts.reduce((many, { to }) => many + to.length, 0), whom: parts.flatMap(({ to }) => to.map(({ account }) => account)) })
    return undefined
  } catch (error) {
    if (error instanceof SaidNo && error.code !== 404) {
      await end({})
      logError(`[meetings] the ${row.what} of a meeting was turned away, and is not sent`, error)
      return undefined
    }
    await database.update(mailings).set({ nextAt: inSeconds(waitAfter(row.attempts)) }).where(its(row))
    return withoutValues(error)
  }
}

/** Send what there is to send on a site, as far as it can be now. Gives back whether any of it could not be. */
export const sendMailings = async (of: Site): Promise<boolean> => {
  const site = siteToDo(of, of.tenant)
  if (!site) return false
  const { tenant } = site
  const isSent = serviceUrl(site, 'delivery') !== undefined
  const gone = await (await db())
    .update(mailings)
    .set({ nextAt: null })
    .where(and(ofThisOne(tenant), isNotNull(mailings.nextAt), isSent ? lte(mailings.expiresAt, now) : or(lte(mailings.expiresAt, now), lte(mailings.nextAt, now))))
    .returning({ what: mailings.what })
  if (!isSent) return false
  let isLeft = false
  const orLeft = async (row: Row) => {
    const problem = await send(site, row)
    if (problem) isLeft = true
    return problem
  }
  for (const { what } of gone) console.warn(`[meetings] the ${what} of a meeting could not be sent in time, and is not any more`)
  await sendAll({ what: 'what everybody at a meeting is told', take: () => take(tenant), send: orLeft, untilNext: () => untilNext(tenant) })
  return isLeft
}

/** Go on with what of it can't wait, where there is any. Only after an answer: it can take some minutes. It never throws. */
export const keepMailing = async (of: Site): Promise<void> => {
  const site = siteToDo(of, of.tenant)
  if (!site || serviceUrl(site, 'delivery') === undefined) return
  await keepAt({ untilNext: () => untilNext(site.tenant, cantWait), send: () => sendMailings(site) }).catch((error: unknown) => logError('[meetings] what can’t wait could not be sent', error))
}

/** Send them as somebody comes by, once they have their answer, and give back whether any could not be. It never throws. */
export const mailAfter = async (site: Site): Promise<boolean> => {
  if (!looking.isTime(site.tenant)) return false
  return sendMailings(site).catch((error: unknown) => {
    logError('[meetings] what everybody is to be told could not be', error)
    return false
  })
}
