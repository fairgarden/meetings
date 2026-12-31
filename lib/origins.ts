import { and, eq, inArray, ne, notInArray, or, sql } from 'drizzle-orm'
import { isSameBody } from './bodies.ts'
import type { Executor, Transaction } from './db.ts'
import type { ItemKind } from './kinds.ts'
import type { Meeting } from './meetings.ts'
import { items, meetings } from './schema.ts'

/**
 * What goes from meeting to meeting is an item of its own on each agenda, which
 * says which one it came from. It is known again by where it came from first,
 * however many meetings it went through: a meeting that was put in between has
 * it from the same one as the meeting after that.
 */

/** What each of some came from, itself first and where it is from last: an item, or something that was said of minutes. */
export const cameFrom = async (database: Executor, tenant: string, ids: readonly string[]): Promise<Map<string, string[]>> => {
  const lines = new Map<string, string[]>()
  if (ids.length === 0) return lines
  const those = sql.join([...new Set(ids)].map((id) => sql`(${id}::uuid)`), sql`, `)
  const { rows } = await database.execute<{ start: string; id: string }>(sql`
    with recursive line (start, id, nth) as (
      select id, id, 0 from (values ${those}) as those (id)
      union all
      select line.start, before.from_item, line.nth + 1
      from line join ${items} as before on before.tenant = ${tenant} and before.id = line.id
      where before.from_item is not null and line.nth < 1000
    )
    select start, id from line order by start, nth`)
  for (const { start, id } of rows) lines.set(start, [...(lines.get(start) ?? []), id])
  return lines
}
/** All that these go on from, on whichever agenda that was: also on one of a meeting that was called off in between. */
export const everFrom = async (database: Executor, tenant: string, those: readonly { fromItem: string | null }[]): Promise<string[]> =>
  [...new Set([...(await cameFrom(database, tenant, those.flatMap(({ fromItem }) => fromItem ?? []))).values()].flat())]
export const originOf = (lines: ReadonlyMap<string, readonly string[]>, id: string): string => lines.get(id)?.at(-1) ?? id

/** What makes two of them the same thing: several committees can each have a report to give by one item, and minutes are of one meeting. */
export const thingOf = ({ kind, minutesOf, fromCommittee }: { kind: ItemKind; minutesOf: string | null; fromCommittee: string | null }, origin: string): string =>
  kind === 'minutes' ? `minutes ${minutesOf}` : `${kind} ${origin} ${kind === 'report' ? (fromCommittee ?? '').toLowerCase() : ''}`

/** Whatever came from each of some, on any agenda, with which of them that was; those themselves too. */
const wentOnFrom = async (database: Executor, tenant: string, ids: readonly string[]): Promise<Map<string, string>> => {
  if (ids.length === 0) return new Map()
  const those = sql.join(ids.map((id) => sql`(${id}::uuid)`), sql`, `)
  const { rows } = await database.execute<{ start: string; id: string }>(sql`
    with recursive line (start, id, nth) as (
      select id, id, 0 from (values ${those}) as those (id)
      union all
      select line.start, next.id, line.nth + 1
      from line join ${items} as next on next.tenant = ${tenant} and next.from_item = line.id
      where line.nth < 1000
    )
    select start, id from line`)
  return new Map(rows.map(({ start, id }) => [id, start]))
}

type Known = { kind: ItemKind; minutesOf: string | null; fromCommittee: string | null; fromItem: string | null }

/**
 * Which of these that a meeting left are another one's by now, of the same
 * body: one that was held since, or comes before `to`, and has the same thing on
 * its agenda. It goes on from there.
 */
export const withOthers = async (tx: Transaction, { tenant, body, code, state, startsAt }: Pick<Meeting, 'tenant' | 'body' | 'code' | 'state' | 'startsAt'>, to: Pick<Meeting, 'code' | 'startsAt'>, those: readonly Known[]): Promise<Set<string>> => {
  const lines = await cameFrom(tx, tenant, those.flatMap(({ fromItem }) => fromItem ?? []))
  const lineOf = ({ fromItem }: Known) => (fromItem ? (lines.get(fromItem) ?? []) : [])
  const wanted = new Map(those.map((one) => [thingOf(one, one.fromItem ? originOf(lines, one.fromItem) : ''), lineOf(one)]))
  const went = await wentOnFrom(tx, tenant, [...new Set(those.flatMap(({ kind, fromItem }) => (kind !== 'minutes' && fromItem ? [originOf(lines, fromItem)] : [])))])
  const which = [...(went.size > 0 ? [inArray(items.id, [...went.keys()])] : []), ...those.flatMap(({ kind, minutesOf }) => (kind === 'minutes' && minutesOf ? [and(eq(items.kind, 'minutes'), eq(items.minutesOf, minutesOf))] : []))]
  if (which.length === 0) return new Set()
  const elsewhere = await tx
    .select({ id: items.id, kind: items.kind, minutesOf: items.minutesOf, fromCommittee: items.fromCommittee, body: meetings.body, state: meetings.state, startsAt: meetings.startsAt })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), or(...which), inArray(items.state, ['on', 'asked', 'waits']), ne(meetings.state, 'cancelled'), notInArray(items.meeting, [code, to.code])))
  return new Set(
    elsewhere.flatMap((one) => {
      const thing = thingOf(one, went.get(one.id) ?? '')
      // One that it came from itself is no other one.
      const isLater = one.state === 'adjourned' ? state === 'cancelled' || one.startsAt > startsAt : one.startsAt < to.startsAt
      return isSameBody(one.body, body) && isLater && wanted.has(thing) && !wanted.get(thing)!.includes(one.id) ? [thing] : []
    })
  )
}

/** Whether the minutes of a meeting are on an agenda, whosever that is. */
export const areOnAgenda = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>): Promise<boolean> =>
  (
    await tx
      .select({ id: items.id })
      .from(items)
      .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
      .where(and(eq(items.tenant, tenant), eq(items.kind, 'minutes'), eq(items.minutesOf, code), eq(items.state, 'on'), ne(items.meeting, code), ne(meetings.state, 'cancelled')))
      .limit(1)
  ).length > 0
