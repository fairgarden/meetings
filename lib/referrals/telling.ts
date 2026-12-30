import { and, asc, eq, inArray, isNotNull, lte, or, sql, type SQL } from 'drizzle-orm'
import { bodiesOf, isBodyRef } from '../bodies.ts'
import { isPreview } from '../config.ts'
import { db } from '../db.ts'
import { writeTo, type ToWrite } from '../emails.ts'
import { logError } from '../log.ts'
import { askForRoster, timeZoneOf, type Meeting } from '../meetings.ts'
import { inSeconds, laterEachTime, LEASE_S, lookingFor, now } from '../outbox.ts'
import { items, meetings, referrals } from '../schema.ts'
import { siteToDo, type Site } from '../site.ts'
import { askedAgain, seeToApprovals } from './approving.ts'
import { nobodyOn } from './heads.ts'
import { backAt, isAnswered, isOpen, remindAt, thisOne, type Referral } from './linking.ts'

/**
 * That a committee was asked something, it is told in an email: everybody on
 * it, once, and one for all that a meeting sent it; and so it is where that was
 * taken back. Whoever heads it is reminded once, before the day it is wanted
 * by, if nothing was said until then. Where there is no such committee, or
 * nobody heads it, whoever runs the meeting that asked is told that instead,
 * and so is whoever added a draft that waits for them: it waits for them. An email is written down together with that it was, so
 * that nobody has it twice.
 */

const looking = lookingFor('referrals')
const MOST_AT_ONCE = 50
const [TEN_MINUTES_S, AN_HOUR_S, A_DAY_S] = [10 * 60, 60 * 60, 24 * 60 * 60]

/** Those whose time has come, for this one alone: what is asked, and what a committee is yet to hear was taken back. */
const take = async (tenant: string): Promise<Referral[]> => {
  const database = await db()
  return database.transaction(async (tx) => {
    const due = await tx.select({ id: referrals.id }).from(referrals).where(and(eq(referrals.tenant, tenant), or(isOpen, isNotNull(referrals.toldAt)), lte(referrals.nextAt, now))).orderBy(asc(referrals.createdAt)).limit(MOST_AT_ONCE).for('update', { skipLocked: true })
    const all: Referral[] = []
    for (const { id } of due) all.push(...(await tx.update(referrals).set({ nextAt: inSeconds(LEASE_S) }).where(thisOne({ tenant, id })).returning()))
    return all
  })
}

type Next = Partial<Pick<typeof referrals.$inferInsert, 'waits' | 'toldAt' | 'remindedAt'>> & { nextAt?: SQL | Date | null }

/** Write that down of some of them, with whatever emails that is about, unless it is otherwise by then. */
const noted = async (those: readonly Referral[], set: Next, whom: readonly ToWrite[] = []): Promise<void> => {
  const [{ tenant, endedAt }] = those
  await (await db()).transaction(async (tx) => {
    const ids = those.map(({ id }) => id)
    const is = await tx.update(referrals).set({ ...set, attempts: 0 }).where(and(eq(referrals.tenant, tenant), inArray(referrals.id, ids), endedAt ? isNotNull(referrals.endedAt) : isOpen)).returning({ id: referrals.id })
    if (is.length > 0) await writeTo(tx, tenant, whom)
  })
}

/** That nobody is there to be told, or to answer, in one email for each who hears that: whoever ran the meeting that asked, of all of it, and whoever added a draft, of that. */
const toldInstead = async (what: 'committee-missing' | 'nobody-answers', those: readonly Referral[], { chair, secretary }: Pick<Meeting, 'chair' | 'secretary'>): Promise<ToWrite[]> => {
  const drafts = those.filter((one) => one.what === 'approval')
  const added = drafts.length === 0 ? [] : await (await db()).select({ id: items.id, by: items.askedBy }).from(items).where(and(eq(items.tenant, drafts[0].tenant), inArray(items.id, drafts.map(({ item }) => item))))
  const all = new Map<string, Set<string>>()
  const hears = (sub: string | null | undefined, { id }: Referral) => sub && all.set(sub, (all.get(sub) ?? new Set()).add(id))
  for (const one of those) {
    hears(chair ?? secretary, one)
    if (one.what === 'approval') hears(added.find(({ id }) => id === one.item)?.by, one)
  }
  return [...all].map(([sub, ids]) => ({ sub, about: { what, referrals: [...ids].join(' ') } }))
}

/** Tell a committee of some of what one meeting asked of it. Gives back whether anybody was there to be told, and undefined where that can't be said yet. */
const tell = async (site: Site, one: Referral, those: readonly Referral[], from: Meeting): Promise<boolean | undefined> => {
  const { tenant } = site
  if (!isBodyRef(one.body)) return noted([one], { nextAt: null }).then(() => undefined)
  const [roster, bodies] = await Promise.all([askForRoster(site, one.body), bodiesOf(site)])
  // Nobody can say who is on it just now.
  if (!roster) return noted([one], { nextAt: inSeconds(AN_HOUR_S) }).then(() => undefined)
  const waits = nobodyOn(one.body, roster, bodies)
  // That its agenda closed without it was said, and is said once.
  const isClosed = one.waits === 'closed'
  if (waits) {
    const news = isClosed ? [] : those.filter((other) => other.waits !== waits)
    await noted(those, { ...(isClosed ? {} : { waits }), nextAt: inSeconds(A_DAY_S) }, news.length > 0 ? await toldInstead('committee-missing', news, from) : [])
    return false
  }
  await noted(those, { toldAt: new Date(), ...(isClosed ? {} : { waits: null }) }, roster.people.map(({ account }) => ({ sub: account, about: { what: 'sent-to-committee', code: one.meeting, body: one.body, as: one.what } })))
  return true
}

const isTogether = (one: Referral) => (other: Referral) => one.what === other.what && one.meeting === other.meeting && one.body === other.body && (one.waits === 'closed') === (other.waits === 'closed')

interface Seen {
  /** What somebody heard of in this round, or heard was taken back. */
  told: Set<string>
  /** What there is nothing more to do about in this round. */
  done: Set<string>
}
/** See to one. The same email has all of the `batch` that one meeting asked of them, or took back: that is seen to by then. */
const seeTo = async (site: Site, one: Referral, batch: readonly Referral[], { told, done }: Seen): Promise<void> => {
  if (done.has(one.id)) return
  const { tenant } = site
  const database = await db()
  const isDraft = one.what === 'approval'
  const again = () => (isDraft ? askedAgain() : null)
  const those = batch.filter((other) => other === one || (isTogether(one)(other) && !told.has(other.id) && (one.endedAt ? other.endedAt : !other.endedAt && !other.toldAt && !isAnswered(other))))
  const [from] = await database.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, one.meeting)))
  // Whoever ended it too soon went on with it.
  if (!isDraft && from.state !== 'adjourned') return noted([one], { nextAt: inSeconds(TEN_MINUTES_S) })
  if (one.endedAt) {
    const roster = isBodyRef(one.body) ? await askForRoster(site, one.body) : { people: [] }
    if (!roster) return noted([one], { nextAt: inSeconds(AN_HOUR_S) })
    const which = those.map(({ id }) => id)
    await noted(those, { nextAt: null }, roster.people.map(({ account }) => ({ sub: account, about: { what: 'taken-back', referrals: which.join(' ') } })))
    for (const id of which) done.add(id)
    return
  }
  if (isAnswered(one)) return noted([one], { nextAt: again() })
  if (!one.toldAt && !told.has(one.id)) {
    const isThere = await tell(site, one, those, from)
    if (isThere === undefined) return
    for (const { id } of those) (isThere ? told : done).add(id)
    if (!isThere) return
  }
  const timeZone = (await timeZoneOf(tenant)) ?? 'UTC'
  const back = one.what === 'report' ? await database.transaction((tx) => backAt(tx, one)) : undefined
  const at = one.remindedAt ? null : remindAt(back, one.by, timeZone, one.toldAt ?? new Date())
  if (!at || at > new Date()) return noted([one], { nextAt: again() ?? at })
  const roster = isBodyRef(one.body) ? await askForRoster(site, one.body) : { people: [] }
  if (!roster) return noted([one], { nextAt: inSeconds(AN_HOUR_S) })
  const heads = roster.people.filter(({ chairs }) => chairs)
  if (heads.length > 0) return noted([one], { remindedAt: new Date(), nextAt: again() }, heads.map(({ account }) => ({ sub: account, about: { what: 'report-due', referral: one.id } })))
  // Nobody heads them by now: whoever ran the meeting that asked hears that nobody is there to answer, for all of it that is wanted by the same day.
  const unanswered = batch.filter((other) => other === one || (isTogether(one)(other) && other.by === one.by && other.toldAt && !other.remindedAt && !other.endedAt && !isAnswered(other)))
  await noted(unanswered, { remindedAt: new Date(), nextAt: again() }, await toldInstead('nobody-answers', unanswered, from))
  for (const { id } of unanswered) done.add(id)
}

/** One that could not be seen to is tried again, less and less often, and keeps nothing from the others. */
const notNow = async (one: Referral, error: unknown): Promise<void> => {
  logError('[meetings] a committee could not be told what it was asked', error)
  await (await db()).update(referrals).set({ nextAt: laterEachTime(referrals.attempts), attempts: sql`${referrals.attempts} + 1` }).where(and(thisOne(one), isNotNull(referrals.nextAt)))
}

/** See to what committees were asked, as far as its time has come. Nobody hears of it from a preview. */
export const seeToReferrals = async (of: Site): Promise<void> => {
  const site = siteToDo(of, of.tenant)
  if (!site || isPreview()) return
  await seeToApprovals(site).catch((error: unknown) => logError('[meetings] the approval of drafts could not be seen to', error))
  const seen = { told: new Set<string>(), done: new Set<string>() }
  const batch = await take(site.tenant)
  for (const one of batch) await seeTo(site, one, batch, seen).catch((error: unknown) => notNow(one, error))
}
/** The same as somebody comes by, once they have their answer. It never throws. */
export const referralsAfter = async (site: Site): Promise<void> => {
  if (!looking.isTime(site.tenant)) return
  await seeToReferrals(site).catch((error: unknown) => logError('[meetings] what committees were asked could not be seen to', error))
}
