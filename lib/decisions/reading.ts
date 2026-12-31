import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or } from 'drizzle-orm'
import { canTell } from '../ballots/telling.ts'
import { db } from '../db.ts'
import { effectOf } from '../effects.ts'
import { itemInWords, whoInSentence } from '../in-words.ts'
import { isAllDone, TO_COME, type Outcome, type Task } from '../kinds.ts'
import type { LanguageTag } from '../languages.ts'
import type { HeldMotion } from '../live/held.ts'
import { datesOf, timeZoneOf, type Item, type Meeting } from '../meetings.ts'
import { archivedDecisions, attendees, candidates, items, meetings, minutes, motions, referrals, tellings, ways } from '../schema.ts'
import type { Site } from '../site.ts'
import { wallAt } from '../times.ts'
import { isDecision, kindOf, natureOf, votedOn, worthOf, type Nature, type Worth } from './decided.ts'
import type { DecisionKind } from './kinds.ts'
import { archivedOf, decisionStands, isUnnamed, STANDS, standsOf, type Archived, type Stands, type Told, type WayStands } from './standing.ts'

/** Every decision of some meetings, with what carries it out and how far that has come, as this service has it. Nobody else is asked. */

export type Way = typeof ways.$inferSelect
/** That something decided later is in a part of it: since which day, and what it is called there. */
export interface Changed {
  on: string
  title: string | null
}
/** And the last day it was in force, where the documents say something later since; or, where they do of a part of it, what that was. */
export type StandingWay = Way & { until?: string; changed?: Changed }

export interface Decision {
  /** The item it was decided at: that is what it is called in an address. */
  id: string
  meeting: Meeting
  item: Item
  /** Null for one that was decided by a ballot alone. */
  motion: HeldMotion | null
  /** The day it was decided, where the organization is. */
  heldOn: string
  nature: Nature
  kind: DecisionKind
  worth: Worth
  title: string
  /** "Dan W. moved that the organization buy two hoses." Null for an election. */
  reads: string | null
  /** Who moved it, by name; null where nobody knows. */
  by: string | null
  elected: string[]
  ways: StandingWay[]
  /** Where each of those stands, in the same order. */
  each: Stands[]
  /** It is in force, but for a part of it that says something else since. */
  changed: Changed | null
  told: Told | null
  /** Of minutes that others are to approve, and haven’t: whose agenda they are on, and for which day; or whose they go on, where no meeting is planned. */
  handed: { to: string; on: string | null; meeting: Meeting | null } | null
  /** That somebody put it among the archived ones. */
  archivedBy: typeof archivedDecisions.$inferSelect | null
  /** The day its minutes were approved. */
  approvedOn: string | null
  stands: Stands
  archived: Archived | null
}

const toldOf = (site: Site, item: Item, telling: typeof tellings.$inferSelect | undefined): Told => {
  const what = item.kind === 'election' || effectOf(item)?.what === 'office' ? 'position' : 'committee'
  if (telling) return telling.state === 'waiting' ? 'on-its-way' : telling.state
  return canTell(site, { what }) ? 'untold' : 'by-hand'
}

/** What became of one at the meeting it went on to. One that was put off there goes on to the next. */
const becameOf = (item: Pick<Item, 'state' | 'outcome'> | undefined): 'to-come' | 'adopted' | 'not' => {
  if (!item || item.state === 'aside' || item.state === 'withdrawn') return 'not'
  return item.outcome === 'adopted' ? 'adopted' : item.outcome !== null && NOT_TAKEN.has(item.outcome) ? 'not' : 'to-come'
}
const NOT_TAKEN: ReadonlySet<Outcome> = new Set(['lost', 'withdrawn', 'unseconded', 'dropped', 'let-go'])

/** The day committees were done with all they were sent; null as long as they aren’t, or nobody has asked them yet. */
const doneOnOf = (sent: readonly { tasks: Task[] | null }[]): string | null => {
  const tasks = sent.flatMap((one) => one.tasks ?? [])
  return tasks.length > 0 && isAllDone(tasks) ? tasks.map(({ done }) => done!).sort().at(-1)! : null
}

/** Where one stands once the day of what was decided is past: what somebody was to do by hand is no longer to be done. */
const ofItsDay = (one: WayStands, isPast: boolean): Stands => {
  const stands = standsOf(one)
  return isPast && (stands === 'recorded' || isUnnamed(one)) ? 'past' : stands
}

/** The decisions of these meetings that are over, the newest first and each meeting's in the order of its agenda. */
export const decisionsIn = async (site: Site, over: readonly Meeting[], locale: LanguageTag, { only, now = new Date() }: { /** The one with this id. */ only?: string; now?: Date } = {}): Promise<Decision[]> => {
  const { tenant } = site
  const codes = over.filter(({ state }) => state === 'adjourned').map(({ code }) => code)
  if (codes.length === 0) return []
  const database = await db()
  const its = (await database.select().from(items).where(and(eq(items.tenant, tenant), inArray(items.meeting, codes), inArray(items.outcome, ['adopted', 'done']), ...(only ? [eq(items.id, only)] : []))).orderBy(asc(items.position))).filter(isDecision)
  if (its.length === 0) return []
  const ids = its.map(({ id }) => id)
  const at = [...new Set(its.map(({ meeting }) => meeting))]
  const approving = database.select().from(minutes).where(and(eq(minutes.tenant, tenant), inArray(minutes.meeting, at), isNotNull(minutes.approvedAt)))
  const [zone, moved, carrying, told, put, names, serving, approved, dates, sent] = await Promise.all([
    timeZoneOf(tenant),
    database.select().from(motions).where(and(eq(motions.tenant, tenant), inArray(motions.item, ids), eq(motions.isItems, true), eq(motions.outcome, 'adopted'))).orderBy(desc(motions.nth)),
    database.select().from(ways).where(and(eq(ways.tenant, tenant), inArray(ways.item, ids))).orderBy(asc(ways.madeAt), asc(ways.id)),
    database.select().from(tellings).where(and(eq(tellings.tenant, tenant), inArray(tellings.id, ids))),
    database.select().from(archivedDecisions).where(and(eq(archivedDecisions.tenant, tenant), inArray(archivedDecisions.item, ids))),
    database.selectDistinct({ meeting: attendees.meeting, account: attendees.account, name: attendees.name }).from(attendees).where(and(eq(attendees.tenant, tenant), inArray(attendees.meeting, at), isNotNull(attendees.account), isNotNull(attendees.name))),
    database
      .select({ election: candidates.election, name: candidates.name })
      .from(candidates)
      .where(and(eq(candidates.tenant, tenant), inArray(candidates.election, ids), isNotNull(candidates.round), or(isNull(candidates.takes), ne(candidates.takes, 'no'))))
      .orderBy(asc(candidates.round), asc(candidates.nth)),
    approving,
    datesOf(tenant, its.map(({ minutesOf }) => minutesOf)),
    its.some(({ work }) => work) ? database.select({ item: referrals.item, tasks: referrals.tasks }).from(referrals).where(and(eq(referrals.tenant, tenant), inArray(referrals.item, ids), eq(referrals.what, 'work'))) : [],
  ])
  const timeZone = zone ?? 'UTC'
  const today = wallAt(now, timeZone).day
  const dayOf = ({ startedAt, startsAt }: Pick<Meeting, 'startedAt' | 'startsAt'>) => wallAt(startedAt ?? startsAt, timeZone).day
  const approvers = [...new Set(approved.flatMap(({ approvedBy }) => (approvedBy ? [approvedBy] : [])))]
  const by = approvers.length > 0 ? await database.select().from(meetings).where(and(eq(meetings.tenant, tenant), inArray(meetings.code, approvers))) : []
  const further = carrying.flatMap(({ further: one }) => (one ? [one.item] : []))
  const handedOn = its.flatMap(({ year, meeting }) => (year?.as === 'minutes' && !approved.some((one) => one.meeting === meeting) ? [meeting] : []))
  const waiting =
    handedOn.length === 0
      ? []
      : await database
          .select({ of: items.minutesOf, meeting: meetings })
          .from(items)
          .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
          .where(and(eq(items.tenant, tenant), eq(items.kind, 'minutes'), inArray(items.minutesOf, handedOn), eq(items.state, 'on'), isNull(items.outcome), inArray(meetings.state, [...TO_COME, 'gathering', 'inSession'])))
          .orderBy(asc(meetings.startsAt))
  const elsewhere = further.length > 0 ? await database.select({ id: items.id, state: items.state, outcome: items.outcome }).from(items).where(and(eq(items.tenant, tenant), inArray(items.id, further))) : []
  const all = await Promise.all(
    its.map(async (item): Promise<Decision> => {
      const meeting = over.find(({ code }) => code === item.meeting)!
      const motion = moved.find((one) => one.item === item.id) ?? null
      const called = new Map(names.filter((one) => one.meeting === item.meeting).map(({ account, name }) => [account!, name!]))
      const words = await itemInWords(item, { locale, timeZone, dates, names: called, body: meeting.body }, { isPast: true })
      const row = approved.find((one) => one.meeting === item.meeting)
      const approver = by.find(({ code }) => code === row?.approvedBy)
      const approvedOn = row ? (approver ? dayOf(approver) : wallAt(row.approvedAt!, timeZone).day) : null
      const mine = carrying.filter((one) => one.item === item.id)
      const nature = natureOf({ item, motion }, meeting)
      const kind = kindOf({ item, motion })
      const worth = worthOf(item.filled)
      const laterOf = (says: Way['says']) => (says?.replaced ? { on: wallAt(new Date(says.replaced.since), timeZone).day, title: says.replaced.title ?? null } : undefined)
      const untilOf = (says: Way['says']) => (says?.replaced?.partly ? undefined : laterOf(says)?.on)
      const stands = {
        nature,
        kind,
        ways: mine.map(({ does, state, says, ended, settled, replaced, further }) => ({ does, state, says, ended, settled, replacedOn: replaced ? wallAt(new Date(replaced.at), timeZone).day : (untilOf(says) ?? says?.instead?.heldOn), further: further && becameOf(elsewhere.find(({ id }) => id === further.item)), isToCome: 'begins' in does && does.begins !== undefined && does.begins > today, isUnsaid: does.what !== 'amendment' && !votedOn(motion) })),
        told: nature === 'people' ? toldOf(site, item, told.find(({ id }) => id === item.id)) : null,
        doneOn: nature === 'work' ? doneOnOf(sent.filter((one) => one.item === item.id)) : nature === 'minutes' ? approvedOn : null,
      }
      const archivedBy = put.find((one) => one.item === item.id) ?? null
      const there = waiting.find(({ of }) => of === item.meeting)?.meeting ?? null
      const archived = archivedOf({ ...stands, day: worth.day, byHand: archivedBy && wallAt(archivedBy.at, timeZone).day, approvedOn, today })
      const isPast = archived?.because === 'day-past'
      const each = stands.ways.map((one) => ofItsDay(one, isPast))
      const whole = isPast ? (STANDS.find((one) => each.includes(one)) ?? 'past') : decisionStands(stands)
      const changes = mine.flatMap(({ says, replaced }) => (replaced ? [] : (laterOf(says) ?? [])))
      return {
        id: item.id,
        meeting,
        item,
        motion,
        heldOn: dayOf(meeting),
        nature,
        kind,
        worth,
        title: words.title,
        reads: words.motion,
        by: words.by,
        elected: serving.filter(({ election }) => election === item.id).map(({ name }) => name),
        ways: mine.map((way) => ({ ...way, ...(way.replaced ? {} : way.says?.replaced?.partly ? { changed: laterOf(way.says) } : { until: untilOf(way.says) }) })),
        each,
        changed: whole === 'in-force' || whole === 'done' ? (changes.sort((one, other) => one.on.localeCompare(other.on))[0] ?? null) : null,
        told: stands.told,
        handed: nature === 'minutes' && !approvedOn ? { to: await whoInSentence(there ?? { body: item.year!.to!, bodyName: null }, locale), on: there && dayOf(there), meeting: there } : null,
        archivedBy,
        approvedOn,
        stands: whole,
        archived,
      }
    })
  )
  const order = new Map(over.map(({ code }, nth) => [code, nth]))
  return all.sort((one, other) => order.get(one.item.meeting)! - order.get(other.item.meeting)! || one.item.position - other.item.position)
}
