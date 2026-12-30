import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm'
import { named } from '../agenda.ts'
import { isAmong } from '../bodies.ts'
import { db, type Transaction } from '../db.ts'
import { isAllDone, TO_COME, type Reported, type Task } from '../kinds.ts'
import { NotDone, type Item, type Meeting } from '../meetings.ts'
import { changeAgenda } from '../on-agenda.ts'
import { keepsBody, type Who } from '../rights.ts'
import { isSame } from '../same.ts'
import { items, meetings, referrals } from '../schema.ts'
import type { Site } from '../site.ts'
import { thisOne, withThem, withUs, type Referral } from './linking.ts'
import { saidOn, withWordOf } from './said.ts'

/**
 * What a committee says of what it was sent. What it decided at a meeting of
 * its own is its report by itself, once that is over; and without a meeting its
 * head writes it. Either way it is on the agenda that has the thing back, for
 * its head to look over until that meeting begins.
 */

const bare = ({ recommends, report }: Reported): Reported => ({ recommends, report })

/** Write down what they say, here and wherever it is to be heard. What somebody wrote there over what was said before stays. */
const sayIt = async (tx: Transaction, one: Referral, says: Reported | null, by: string, but?: string): Promise<void> => {
  const before = one.says
  await tx.update(referrals).set({ says }).where(thisOne(one))
  const back = await tx
    .select({ item: items, meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(withUs(one), inArray(items.state, ['on', 'asked']), inArray(meetings.state, [...TO_COME])))
  for (const { item, meeting } of back) {
    if (item.id === but) continue
    await changeAgenda(
      tx,
      meeting,
      by,
      async () => {
        const isTheirs = item.report === null || item.report === (before?.report ?? null)
        const is = { recommends: says?.recommends ?? null, report: isTheirs ? (says?.report ?? null) : item.report }
        if (isSame(is, bare(item))) return []
        await tx.update(items).set(is).where(and(eq(items.tenant, one.tenant), eq(items.id, item.id)))
        return [{ what: 'item-changed', detail: named(item) }]
      },
      { isBeside: true }
    )
  }
}

/** The same of what they are to do: how each thing stands. Once all of it is done there is nothing left of it for their own meetings. */
export const sayTasksOf = async (tx: Transaction, one: Referral, tasks: Task[], by: string, but?: string): Promise<void> => {
  if (isSame(tasks, one.tasks)) return
  await tx.update(referrals).set({ tasks }).where(thisOne(one))
  const there = await tx
    .select({ item: items, meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, one.tenant), eq(items.referral, one.id), inArray(items.state, ['on', 'asked']), inArray(meetings.state, [...TO_COME])))
  for (const { item, meeting } of there) {
    if (item.id === but) continue
    await changeAgenda(
      tx,
      meeting,
      by,
      async () => {
        const isOver = item.asks !== null && isAllDone(tasks)
        await tx.update(items).set({ tasks, ...(isOver ? { state: 'aside' as const } : {}) }).where(and(eq(items.tenant, one.tenant), eq(items.id, item.id)))
        return [{ what: isOver ? 'item-set-aside' : 'item-changed', detail: named(item) }]
      },
      { isBeside: true }
    )
  }
}
/** On which agendas it was, of the meetings that are over, the last first: theirs, or those of whoever asked. */
export const heardAt = (tx: Transaction, one: Referral, whose: typeof withThem) =>
  tx.select({ item: items, meeting: meetings }).from(items).innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting))).where(and(whose(one), eq(meetings.state, 'adjourned'))).orderBy(desc(meetings.startsAt))

const wordAt = ({ item, meeting }: { item: Item; meeting: Meeting }): Reported => ({ ...bare(item), at: item.id, on: (item.saidAt ?? meeting.adjournedAt ?? meeting.startsAt).toISOString() })
const saysAny = ({ recommends, report }: Pick<Reported, 'recommends' | 'report'>) => recommends !== null || report !== null

/** How what they are to do stands, by what was said at one item: at an older meeting nothing is said of it any more. */
const hearTasks = async (tx: Transaction, one: Referral, item: Item, whose: typeof withThem, by: string): Promise<Referral> => {
  if (!item.tasks || !one.tasks || (await heardAt(tx, one, whose))[0]?.item.id !== item.id) return one
  const tasks = withWordOf(one.tasks, item)
  await sayTasksOf(tx, one, tasks, by, item.id)
  return { ...one, tasks }
}

/** What was said at a meeting of whoever asked, once that is over: it is what there is of it from then on, unless somebody said something later. Gives it back as it is then. */
export const hearOf = async (tx: Transaction, was: Referral, item: Item, meeting: Meeting, by: string): Promise<Referral> => {
  const one = await hearTasks(tx, was, item, withUs, by)
  if (one.what !== 'report' || meeting.state !== 'adjourned') return one
  const word = item.saidAt && saysAny(item) ? wordAt({ item, meeting }) : null
  // What was undone there is what they said before, as far as that was at a meeting of theirs.
  const says = one.says?.at === item.id ? (word ?? (await decidedOf(tx, one))) : word && word.on! > (one.says?.on ?? '') ? word : one.says
  if (!isSame(says, one.says)) await sayIt(tx, one, says, by, item.id)
  return { ...one, says }
}

/** What they decided at the last of their meetings that dealt with it. */
const decidedOf = async (tx: Transaction, one: Referral): Promise<Reported | null> => {
  const last = (await heardAt(tx, one, withThem)).find(({ item }) => saysAny(item))
  return last ? wordAt(last) : null
}

/** What a committee said at a meeting that is over, or that was put right since, of what it was sent. */
export const reportBack = async (site: Site, code: string, by: string): Promise<void> => {
  const { tenant } = site
  const theirs = and(eq(items.tenant, tenant), eq(items.meeting, code), isNotNull(items.asks), isNotNull(items.referral))
  const database = await db()
  if ((await database.select({ id: items.id }).from(items).where(theirs).limit(1)).length === 0) return
  await database.transaction(async (tx) => {
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
    for (const item of await tx.select().from(items).where(theirs)) {
      const [was] = await tx.select().from(referrals).where(thisOne({ tenant, id: item.referral! })).for('update')
      if (!was || was.endedAt) continue
      const one = meeting.state === 'adjourned' ? await hearTasks(tx, was, item, withThem, by) : was
      if (item.asks!.what !== 'report') continue
      const says = await decidedOf(tx, one)
      const isOfTheirs = one.says?.at !== undefined && (await tx.select({ id: items.id }).from(items).where(and(withThem(one), eq(items.id, one.says.at)))).length > 0
      // What their head wrote since is the later word, and so is what somebody said for them at the meeting that asked.
      if (one.says && !isOfTheirs && (says === null || says.on! <= (one.says.on ?? ''))) continue
      if (!isSame(says, one.says)) await sayIt(tx, one, says, by)
    }
  })
}

/** Whether somebody speaks for them: whoever heads them, or keeps their minutes. */
export const speaksFor = (who: Who, { body }: Pick<Referral, 'body'>): boolean => keepsBody(who, body)
/** Whether somebody may read what they were sent. */
export const isOnIt = ({ seats }: Who, { body }: Pick<Referral, 'body'>): boolean => isAmong(seats.bodies, body)

/** The head of a committee writes what it says, where it doesn't meet about it, or puts right what is there. */
export const sayFor = async (site: Site, who: Who, id: string, says: Pick<Reported, 'recommends' | 'report'>): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const [one] = await tx.select().from(referrals).where(thisOne({ tenant: site.tenant, id })).for('update')
    if (!one || !isOnIt(who, one)) throw new NotDone('gone')
    if (!speaksFor(who, one)) throw new NotDone('not-yours')
    if (one.endedAt || one.what !== 'report') throw new NotDone('over')
    const is = says.recommends || says.report ? { ...bare(says), on: new Date().toISOString() } : null
    if (!isSame(is && bare(is), one.says && bare(one.says))) await sayIt(tx, one, is, who.sub)
  })

/** The same of what they are to do. */
export const sayTasksFor = async (site: Site, who: Who, id: string, now: (tasks: readonly Task[]) => Task[]): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const [one] = await tx.select().from(referrals).where(thisOne({ tenant: site.tenant, id })).for('update')
    if (!one || !isOnIt(who, one)) throw new NotDone('gone')
    if (!speaksFor(who, one)) throw new NotDone('not-yours')
    if (one.endedAt || !one.tasks) throw new NotDone('over')
    await sayTasksOf(tx, one, saidOn(one.tasks, now(one.tasks), { on: new Date().toISOString() }), who.sub)
  })

/** The same, where it was written on the page of the item that is back: that says so by then. */
export const alsoSaid = async (tx: Transaction, { tenant, id, referral }: Pick<Item, 'tenant' | 'id' | 'referral'>, says: Pick<Reported, 'recommends' | 'report'>, by: string): Promise<void> => {
  const [one] = referral ? await tx.select().from(referrals).where(thisOne({ tenant, id: referral })) : []
  if (one && !one.endedAt) await sayIt(tx, one, says.recommends || says.report ? { ...bare(says), on: new Date().toISOString() } : null, by, id)
}
