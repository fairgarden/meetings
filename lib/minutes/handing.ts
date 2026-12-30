import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import { named } from '../agenda.ts'
import { isBodyRef, isSameBody } from '../bodies.ts'
import type { Did } from '../changes.ts'
import type { Transaction } from '../db.ts'
import { TO_COME } from '../kinds.ts'
import type { Item, Meeting } from '../meetings.ts'
import { changeAgenda, putOnAgenda } from '../on-agenda.ts'
import { cameFrom } from '../origins.ts'
import { items, meetings } from '../schema.ts'
import { SECTION } from '../section-names.ts'
import { isApproved } from './approving.ts'

/**
 * Before a long time without a meeting the members can say that somebody else
 * approves the minutes of the last one: the executive committee, by Robert's
 * Rules (48:12). They are on the agenda of its next meeting then and not on the
 * members' own, and once they are approved there they are approved.
 */

const ITS_MINUTES = { kind: 'minutes', title: null, motion: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, fromCommittee: null, minutes: null, effect: null, fromOutcome: null } as const

/** That others approve the minutes of a meeting, as it was decided there. Undefined where nobody ever put that. */
const handedAt = async (tx: Transaction, tenant: string, code: string): Promise<{ id: string; to: string | undefined } | undefined> => {
  const [one] = await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), eq(items.kind, 'motion'), sql`${items.year}->>'as' = 'minutes'`))
  return one && { id: one.id, to: one.state === 'on' && one.outcome === 'adopted' ? one.year?.to : undefined }
}

interface There {
  item: Item
  meeting: Meeting
}
/** Where they are on the agenda of a meeting that is still to be held, or were until they went from there by themselves. */
const whereTheyAre = async (tx: Transaction, tenant: string, of: string): Promise<There[]> =>
  tx
    .select({ item: items, meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), eq(items.kind, 'minutes'), eq(items.minutesOf, of), isNull(items.outcome), or(eq(items.state, 'on'), and(eq(items.state, 'aside'), eq(items.goneByItself, true))), inArray(meetings.state, [...TO_COME])))
    .orderBy(meetings.startsAt)

/** The next meeting of a body that is still to be held. A special one is about its purpose alone. */
const nextOf = async (tx: Transaction, tenant: string, body: string): Promise<Meeting | undefined> =>
  (await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), inArray(meetings.state, [...TO_COME]), ne(meetings.kind, 'special'))).orderBy(meetings.startsAt)).find((one) => isSameBody(one.body, body))

/**
 * Have the minutes of a meeting come up where they are to be approved, and
 * nowhere else: at the next one of whoever they were handed to, and at the next
 * of the same people where nobody was, or those have no meeting. What was put
 * somewhere by hand stays. Gives back the codes of those where a notice that
 * waits for its time says something else by that: `endOf` is for whoever called.
 */
export const settleWhere = async (tx: Transaction, { tenant, code, state, body }: Meeting, by: string): Promise<string[]> => {
  const taken: (string | undefined)[] = []
  const change = async (to: Pick<Meeting, 'code'>, how: () => Promise<Did[]>) => void taken.push(await changeAgenda(tx, { tenant, code: to.code }, by, how))
  const [hand, there] = [await handedAt(tx, tenant, code), await whereTheyAre(tx, tenant, code)]
  const stand = async ({ item, meeting }: There, isOn: boolean) => {
    if ((item.state === 'on') === isOn) return
    await change(meeting, async () => {
      await tx.update(items).set({ state: isOn ? 'on' : 'aside', goneByItself: !isOn }).where(and(eq(items.tenant, tenant), eq(items.id, item.id)))
      return [{ what: isOn ? 'item-put-back' : 'item-set-aside', detail: named(item) }]
    })
  }

  const isOver = state !== 'adjourned' || (await isApproved(tx, tenant, code))
  const to = isOver || !hand?.to || !isBodyRef(hand.to) ? undefined : await nextOf(tx, tenant, hand.to)
  if (isOver) for (const one of there) await stand(one, false)
  else if (to) {
    for (const one of there) if (one.meeting.code !== to.code) await stand(one, false)
    const its = there.find(({ meeting }) => meeting.code === to.code)
    if (its) await stand(its, true)
    else await change(to, async () => [(await putOnAgenda(tx, to, { ...ITS_MINUTES, minutesOf: code, fromItem: hand!.id }, { section: SECTION.minutes, by })).did])
  } else {
    // Nobody has it to do any more, or not for now: what went there by that alone goes again.
    const lines = hand ? await cameFrom(tx, tenant, there.map(({ item }) => item.id)) : new Map<string, string[]>()
    const others = there.filter(({ meeting }) => !isSameBody(meeting.body, body))
    for (const one of others) if (hand && lines.get(one.item.id)?.includes(hand.id)) await stand(one, false)
    const own = there.filter(({ meeting }) => isSameBody(meeting.body, body))
    const isElsewhere = others.some(({ item }) => item.state === 'on' && !(hand && lines.get(item.id)?.includes(hand.id)))
    if (!isElsewhere && own.length > 0 && !own.some(({ item }) => item.state === 'on')) await stand(own[0], true)
  }
  return taken.filter((one) => one !== undefined)
}

/** The minutes that others handed to a body, and that it has not approved, for a meeting of it that was scheduled just now. */
export const handedTo = async (tx: Transaction, tenant: string, body: string): Promise<Meeting[]> =>
  (
    await tx
      .select({ item: items, meeting: meetings })
      .from(items)
      .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
      .where(and(eq(items.tenant, tenant), eq(items.kind, 'motion'), sql`${items.year}->>'as' = 'minutes'`, eq(items.outcome, 'adopted'), eq(meetings.state, 'adjourned')))
  ).flatMap(({ item, meeting }) => (item.year?.to !== undefined && isSameBody(item.year.to, body) ? [meeting] : []))

/** Whether the minutes of a meeting need no place on the agenda of the next one of the same people: they are approved, or others have them. */
export const isWithOthers = async (tx: Transaction, { tenant, body }: Pick<Meeting, 'tenant' | 'body'>, of: string): Promise<boolean> =>
  (await isApproved(tx, tenant, of)) || (await whereTheyAre(tx, tenant, of)).some(({ item, meeting }) => item.state === 'on' && !isSameBody(meeting.body, body))
