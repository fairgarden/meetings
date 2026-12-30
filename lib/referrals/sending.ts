import { and, asc, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { named } from '../agenda.ts'
import { nextOf } from '../next-agenda.ts'
import { bodiesOf, bodyCalled, isBodyRef, isSameBody } from '../bodies.ts'
import type { Carried } from '../carry-over.ts'
import type { Did } from '../changes.ts'
import { db, type Transaction } from '../db.ts'
import { forCommittees, isAllDone, TO_COME, type AskedOf, type Outcome, type Task } from '../kinds.ts'
import { meetingAt, timeZoneOf, type Item, type Meeting } from '../meetings.ts'
import { changeAgenda, putOnAgenda } from '../on-agenda.ts'
import { isPreview } from '../config.ts'
import { isApproved } from '../minutes/approving.ts'
import { inSeconds, now } from '../outbox.ts'
import { attendees, items, meetings, motions, referrals } from '../schema.ts'
import type { Site } from '../site.ts'
import { endOf } from '../waiting-notice.ts'
import { doneBy, nextDaysOf, scheduledAfter } from './days.ts'
import { isAnswered, isOpen, linkBack, thisOne, withThem, withUs, type Referral } from './linking.ts'
import { hearOf, heardAt } from './reporting.ts'
import { together } from './working.ts'

/**
 * What a meeting refers to a committee goes on that committee's own agenda, as
 * the meeting is over: on the one of its next meeting, or of the one that is
 * scheduled next. Until the meeting is over it can be undone there; what is
 * undone or put right later changes there too, but for what the committee has
 * dealt with by then: that stays, and is said to be asked for no more.
 */

/** For so long nobody is told: whoever ended the meeting too soon goes on with it, and what was sent can be other then. */
const FIRST_TOLD_AFTER_S = 10 * 60
export const soonTold = () => (isPreview() ? null : inSeconds(FIRST_TOLD_AFTER_S))

/** Nothing became of it yet, or it is for the next one. */
const isStillOpen = (outcome: Outcome | null) => outcome === null || outcome === 'unreached' || outcome === 'passed' || outcome === 'postponed' || outcome === 'not-yet'

/** What is said of it on their own agenda: who asked, and at which of their meetings. */
export const askedBy = ({ what, words, by }: Pick<Referral, 'what' | 'words' | 'by'>, { body, bodyName, startsAt, startedAt }: Meeting): AskedOf => ({ what, body, bodyName, at: (startedAt ?? startsAt).toISOString(), words, by })

/** What a committee has on its agenda of it: the motion in its words, with its blanks, by the name of whoever made it. */
const forThem = async (tx: Transaction, one: Referral): Promise<Carried | undefined> => {
  const [found] = await tx.select({ item: items, meeting: meetings }).from(items).innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting))).where(and(eq(items.tenant, one.tenant), eq(items.id, one.item)))
  if (!found) return undefined
  const { kind, title, motion, filled, about, mover, moverName, draft, changes, effect, bylaws, wordForWord, heldTo } = found.item
  const asks = askedBy(one, found.meeting)
  // What each of several is to do is theirs alone.
  if (one.what === 'work') return { kind: 'motion', title: null, motion: null, about, mover: null, moverName: null, reporter: null, report: null, draft: null, minutesOf: null, fromCommittee: null, minutes: null, effect: null, referral: one.id, asks, tasks: one.tasks, fromItem: null, fromOutcome: null }
  // Whoever made it may be nobody they know by an account at that meeting.
  const [person] = mover && !moverName ? await tx.select({ name: attendees.name }).from(attendees).where(and(eq(attendees.tenant, one.tenant), eq(attendees.meeting, found.meeting.code), eq(attendees.account, mover))) : []
  const name = moverName ?? person?.name ?? null
  return { kind, title, motion, filled, about, mover: name ? null : mover, moverName: name, reporter: null, report: null, draft, minutesOf: null, fromCommittee: null, minutes: null, changes, effect, bylaws, wordForWord, heldTo, referral: one.id, asks, fromItem: null, fromOutcome: null }
}

/** What there is with them of it at a meeting that is to come, or is being held. */
const onTheirs = (tx: Transaction, one: Pick<Referral, 'tenant' | 'id'>) =>
  tx
    .select({ item: items, meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(withThem(one), inArray(items.state, ['on', 'asked']), isNull(items.outcome), inArray(meetings.state, [...TO_COME, 'gathering', 'inSession'])))

/** Have it on the agenda of their next meeting, if there is one, and once. Gives back the code of one whose notice was taken back by that. */
export const putWithThem = async (tx: Transaction, one: Referral, by: string): Promise<string[]> => {
  if ((await onTheirs(tx, one)).length > 0) return []
  const [next] = await scheduledAfter(tx, one.tenant, one.body, new Date())
  if (!next) return []
  const taken = await changeAgenda(tx, next, by, async (to) => {
    const item = await forThem(tx, one)
    return item ? [(await putOnAgenda(tx, to, item, { by, filesOf: one.item })).did] : []
  })
  return taken ? [taken] : []
}

/** It is off every agenda of theirs that is still to come. */
export const takeFromThem = async (tx: Transaction, one: Referral, by: string): Promise<string[]> => {
  const taken: string[] = []
  for (const { item, meeting } of await onTheirs(tx, one)) {
    if (!(TO_COME as readonly string[]).includes(meeting.state)) continue
    const code = await changeAgenda(tx, meeting, by, async (): Promise<Did[]> => {
      await tx.update(items).set({ state: 'aside' }).where(and(eq(items.tenant, one.tenant), eq(items.id, item.id)))
      return [{ what: 'item-set-aside', detail: named(item) }]
    })
    if (code) taken.push(code)
  }
  return taken
}

/** Nothing is asked of them any more: `isBack` where whoever asked took it back. That is said wherever they have it, but in minutes that are approved; and to them, if they were told of it and it still waited for them. */
export const letGoOf = async (tx: Transaction, one: Referral, by: string, { isBack = false }: { isBack?: boolean } = {}): Promise<string[]> => {
  const { tenant } = one
  const taken = await takeFromThem(tx, one, by)
  if (isBack)
    for (const { id, asks, meeting } of await tx.select({ id: items.id, asks: items.asks, meeting: items.meeting }).from(items).where(withThem(one)))
      if (!(await isApproved(tx, tenant, meeting))) await tx.update(items).set({ asks: { ...asks!, isBack: true } }).where(and(eq(items.tenant, tenant), eq(items.id, id)))
  await tx.update(referrals).set({ endedAt: new Date(), nextAt: isBack && one.toldAt && !isAnswered(one) ? soonTold() : null }).where(thisOne(one))
  return taken
}
/** What one is that is asked again: they hear of it as of a new one, but where they were never told that it was taken back. */
const askedAnew = ({ toldAt, nextAt }: Referral) => (toldAt && nextAt ? { endedAt: null, nextAt: now } : { endedAt: null, toldAt: null, remindedAt: null, nextAt: soonTold() })

/** A meeting is done with what it had back from a committee: of what they do, once it heard that all of it is done. */
const isThrough = ({ state, outcome, tasks }: Pick<Item, 'state' | 'outcome' | 'tasks'>): boolean => state === 'on' && !isStillOpen(outcome) && isAllDone(tasks)
const isHeard = async (tx: Transaction, one: Referral): Promise<boolean> => (await heardAt(tx, one, withUs)).some(({ item }) => isThrough(item))
/** Whoever asked it has not taken it back since. */
const isStillAsked = async (tx: Transaction, { tenant, item, what }: Referral): Promise<boolean> => {
  const [found] = await tx.select({ state: items.state, outcome: items.outcome, meeting: meetings.state }).from(items).innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting))).where(and(eq(items.tenant, tenant), eq(items.id, item)))
  return found?.meeting === 'adjourned' && found.state === 'on' && found.outcome === (what === 'work' ? 'adopted' : 'referred')
}

interface Wanted {
  item: Item
  name: string
  body: string
  words: string | null
  /** What they are to do, where it is that and no report. */
  tasks: Task[] | null
}

/** Have what is on their agenda by one be asked by another: they were given more time for it. */
const goesOn = async (tx: Transaction, was: Referral, one: Referral, from: Meeting): Promise<void> => {
  for (const { item } of await onTheirs(tx, was)) await tx.update(items).set({ referral: one.id, asks: askedBy(one, from) }).where(and(eq(items.tenant, one.tenant), eq(items.id, item.id)))
}

/** What a meeting sent to committees, as it is by now, is with them; and what it had back from one is done with. `by` is whoever ended it, or put it right. */
export const sendToCommittees = async (site: Site, code: string, by: string): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const itsItems = and(eq(items.tenant, tenant), eq(items.meeting, code))
  const itsOwn = and(eq(referrals.tenant, tenant), eq(referrals.meeting, code), inArray(referrals.what, ['report', 'work']))
  // Most meetings send nothing anywhere, and nobody has to be asked for those.
  const [any] = await database.select({ id: items.id }).from(items).where(and(itsItems, or(eq(items.outcome, 'referred'), isNotNull(items.work), and(isNotNull(items.referral), isNull(items.asks))))).limit(1)
  const [sent] = await database.select({ id: referrals.id }).from(referrals).where(itsOwn).limit(1)
  const found = any || sent ? await meetingAt(tenant, code) : undefined
  if (!found || !isBodyRef(found.body)) return
  const timeZone = (await timeZoneOf(tenant)) ?? 'UTC'
  const [bodies, days] = await Promise.all([bodiesOf(site), nextDaysOf(database, site, found.body, { after: found.startsAt, timeZone })])

  const takenBack = await database.transaction(async (tx) => {
    const taken: string[] = []
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    const its = await tx.select().from(items).where(itsItems)
    const sending = await tx.select().from(motions).where(and(eq(motions.tenant, tenant), eq(motions.meeting, code), eq(motions.kind, 'refer'), eq(motions.outcome, 'adopted'))).orderBy(asc(motions.nth))
    const wanted: Wanted[] =
      meeting.state !== 'adjourned'
        ? []
        : its.flatMap((item): Wanted[] => {
            const { fromCommittee: name, outcome, state, work, asks } = item
            if (state !== 'on') return []
            if (work && !asks && outcome === 'adopted') return together(forCommittees(work), bodies).map(({ committee, tasks }) => ({ item, name: committee, body: bodyCalled(committee, bodies), words: null, tasks }))
            return name && outcome === 'referred' ? [{ item, name, body: bodyCalled(name, bodies), words: sending.findLast((one) => one.item === item.id)?.words ?? null, tasks: null }] : []
          })
    const isWanted = (one: Referral) => wanted.some(({ item, body }) => item.id === one.item && body === one.body)
    const there = await tx.select().from(referrals).where(itsOwn)
    for (const one of there) if (!one.endedAt && !isWanted(one)) taken.push(...(await letGoOf(tx, one, by, { isBack: true })))

    // What came back from a committee is done with, once this meeting is; and is with them as before where that was undone.
    for (const item of its) {
      if (!item.referral || item.asks) continue
      const [before] = await tx.select().from(referrals).where(thisOne({ tenant, id: item.referral }))
      const was = before && !before.endedAt && item.state === 'on' ? await hearOf(tx, before, item, meeting, by) : before
      // What they are doing is heard at each meeting until all of it is done.
      const isDone = meeting.state === 'adjourned' && isThrough(item)
      if (was && isDone && !was.endedAt) {
        const again = wanted.find((one) => one.item.id === item.id && one.body === was.body)
        if (again) await tx.update(referrals).set({ endedAt: new Date(), nextAt: null }).where(thisOne(was))
        else taken.push(...(await letGoOf(tx, was, by)))
      } else if (was?.endedAt && !isDone && (await isStillAsked(tx, was)) && !(await isHeard(tx, was))) await tx.update(referrals).set({ endedAt: null }).where(thisOne(was))
    }

    const asked: { id: string; isOtherwise: boolean }[] = []
    for (const { item, name, body, words, tasks } of wanted) {
      const was = there.find((one) => one.item === item.id && one.body === body)
      // A later meeting is through with it already.
      if (was?.endedAt && (await isHeard(tx, was))) continue
      const day = tasks ? doneBy(tasks) : (item.backOn ?? days[0]?.day ?? null)
      const as = { name, words }
      const [one] = !was
        ? await tx.insert(referrals).values({ tenant, what: tasks ? 'work' : 'report', tasks, meeting: code, item: item.id, body, by: day, nextAt: soonTold(), ...as }).returning()
        : await tx.update(referrals).set({ ...as, ...(was.endedAt ? { ...askedAnew(was), says: null, by: day } : {}) }).where(thisOne(was)).returning()
      const [before] = item.referral ? await tx.select().from(referrals).where(thisOne({ tenant, id: item.referral })) : []
      if (before && before.id !== one.id && before.body === body) await goesOn(tx, before, one, meeting)
      asked.push({ id: one.id, isOtherwise: was !== undefined && was.words !== words })
    }
    // Whichever of the next ones have it back know by whom that is, and by when it is wanted.
    if (asked.length > 0) for (const to of await nextOf(tx, meeting)) await linkBack(tx, to, timeZone)
    for (const { id, isOtherwise } of asked) {
      const [now] = await tx.select().from(referrals).where(thisOne({ tenant, id }))
      // What was put right in its words is so on their agenda.
      if (isOtherwise) for (const { item: theirs } of await onTheirs(tx, now)) await tx.update(items).set({ asks: askedBy(now, meeting) }).where(and(eq(items.tenant, tenant), eq(items.id, theirs.id)))
      taken.push(...(await putWithThem(tx, now, by)))
    }
    return taken
  })
  for (const one of new Set(takenBack)) await endOf(site, one)
}

/** What a committee is asked, and is on none of its agendas, is on this one, which was just scheduled; and what is asked no more is not. */
export const bringAsked = async (tx: Transaction, { tenant, code, body }: Meeting, by: string): Promise<void> => {
  for (const item of await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), isNotNull(items.asks), eq(items.state, 'on')))) {
    const [one] = item.referral ? await tx.select().from(referrals).where(thisOne({ tenant, id: item.referral })) : []
    if (!one || one.endedAt) await tx.update(items).set({ state: 'aside' }).where(and(eq(items.tenant, tenant), eq(items.id, item.id)))
  }
  const asked = (await tx.select().from(referrals).where(and(eq(referrals.tenant, tenant), isOpen)).orderBy(asc(referrals.createdAt))).filter((one) => isSameBody(one.body, body))
  for (const one of asked) if (one.what === 'work' ? !isAllDone(one.tasks) : one.says === null || one.says.recommends?.what === 'more-time') await putWithThem(tx, one, by)
}
