import { and, eq, inArray, isNotNull, or, isNull } from 'drizzle-orm'
import type { Executor } from '../db.ts'
import type { Election } from '../live/held.ts'
import type { Item } from '../meetings.ts'
import { cameFrom } from '../origins.ts'
import { candidates, elections, meetings } from '../schema.ts'

/**
 * An election that a meeting didn't come to the end of is on the agenda of the
 * next. That meeting can be what puts it right: the votes were counted wrong,
 * and somebody was elected after all. The election is before it all the same, as
 * nothing leaves an agenda by itself while a meeting is held, so it is said
 * beside it that nobody has to be elected any more, and nothing asks for names
 * unless whoever keeps the meeting does.
 */

/** Who was elected where it came from, and when that was. */
export interface FilledBy {
  names: readonly string[]
  at: Date
}

/** Whether nobody has to be elected to it any more, and the meeting hasn't asked for names all the same: from then on it is an election like any other. */
export const isFilledAlready = ({ id, state }: Pick<Election, 'id' | 'state'>, filled: ReadonlyMap<string, FilledBy> | undefined): boolean => state === 'planned' && filled?.has(id) === true

/** Of these elections, by the item, those for which an earlier meeting has somebody for every seat by now. */
export const filledSince = async (database: Executor, tenant: string, items: readonly Pick<Item, 'id' | 'kind' | 'outcome' | 'fromItem'>[]): Promise<ReadonlyMap<string, FilledBy>> => {
  const all = new Map<string, FilledBy>()
  const open = items.filter(({ kind, outcome, fromItem }) => kind === 'election' && outcome === null && fromItem !== null)
  if (open.length === 0) return all
  const lines = await cameFrom(database, tenant, open.map(({ id }) => id))
  const before = [...new Set(open.flatMap(({ id }) => lines.get(id)?.slice(1) ?? []))]
  if (before.length === 0) return all
  const those = await database
    .select({ id: elections.id, seats: elections.seats, name: candidates.name, startedAt: meetings.startedAt, startsAt: meetings.startsAt })
    .from(elections)
    .innerJoin(meetings, and(eq(meetings.tenant, elections.tenant), eq(meetings.code, elections.meeting)))
    .innerJoin(candidates, and(eq(candidates.tenant, elections.tenant), eq(candidates.election, elections.id), isNotNull(candidates.round), or(isNull(candidates.takes), eq(candidates.takes, 'yes'))))
    .where(and(eq(elections.tenant, tenant), inArray(elections.id, before)))
    .orderBy(candidates.nth)
  for (const { id } of open) {
    for (const from of lines.get(id)?.slice(1) ?? []) {
      const its = those.filter((one) => one.id === from)
      if (its.length > 0 && its.length >= its[0].seats) all.set(id, { names: its.map(({ name }) => name), at: its[0].startedAt ?? its[0].startsAt })
    }
  }
  return all
}
