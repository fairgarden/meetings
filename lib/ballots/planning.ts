import { randomUUID } from 'node:crypto'
import { and, asc, eq, isNull, ne, or } from 'drizzle-orm'
import type { Transaction } from '../db.ts'
import type { Effect, ItemKind } from '../kinds.ts'
import { candidates, elections } from '../schema.ts'

/**
 * What is elected, from an item on the agenda. How many, from when, and until
 * when are said on the item, so that an election that is put off to the next
 * meeting is the same one there; and each has a row of its own, for whoever is
 * nominated and what becomes of it.
 */

export type Election = typeof elections.$inferSelect

interface ItsItem {
  tenant: string
  meeting: string
  id: string
  kind: ItemKind
  effect: Effect | null
}

export const electionFrom = ({ tenant, meeting, id, kind, effect }: ItsItem): Election | undefined => {
  if (kind !== 'election' || effect?.what !== 'office' || effect.how !== 'elected') return undefined
  const { position, sits = [], seats = 1, kind: why = 'term', from = null, until = null } = effect
  return { tenant, meeting, id, position: position.id, title: position.title, sits, seats, kind: why, from, until, needsSecond: false, state: 'planned' }
}

/** Give each new item that is an election its row. */
export const planElections = async (tx: Transaction, those: readonly ItsItem[]): Promise<void> => {
  const rows = those.flatMap((one) => electionFrom(one) ?? [])
  if (rows.length > 0) await tx.insert(elections).values(rows)
}

/** Whoever stands in an election that a meeting left stands in it at the next one too: as they were nominated, and with what they said. */
export const standAgain = async (tx: Transaction, tenant: string, from: string, to: Pick<Election, 'meeting' | 'id'>): Promise<void> => {
  const those = await tx
    .select()
    .from(candidates)
    .where(
      and(
        eq(candidates.tenant, tenant),
        eq(candidates.election, from),
        isNull(candidates.round),
        eq(candidates.withdrawn, false),
        or(isNull(candidates.accepts), ne(candidates.accepts, 'no')),
        or(isNull(candidates.mayServe), eq(candidates.mayServe, true))
      )
    )
    .orderBy(asc(candidates.nth))
  if (those.length > 0) await tx.insert(candidates).values(those.map((one) => ({ ...one, id: randomUUID(), meeting: to.meeting, election: to.id, isOff: false })))
}

/** What was changed about one before the meeting. */
export const replanned = ({ position, title, sits, seats, kind, from, until }: Election) => ({ position, title, sits, seats, kind, from, until })
