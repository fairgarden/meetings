import { and, asc, eq, inArray, isNotNull, isNull, ne, or } from 'drizzle-orm'
import { db, type Executor, type Transaction } from '../db.ts'
import { writeTo } from '../emails.ts'
import type { Candidate, Held } from '../live/held.ts'
import { candidates, elections, items, meetings } from '../schema.ts'
import { filledSince, isFilledAlready } from './filled.ts'

/**
 * What somebody is asked as they are nominated, whether they would serve; and
 * as they are elected and were not there, whether they take it. They are asked
 * by email and on their first page, and answer on the election's own page.
 */

/** Who stands for what is elected at a meeting, by the item: whoever has said that they would, in the order they were nominated. */
export const standingIn = async (database: Executor, tenant: string, those: readonly string[]): Promise<Map<string, string[]>> => {
  const rows =
    those.length === 0
      ? []
      : await database
          .select({ election: candidates.election, name: candidates.name })
          .from(candidates)
          .where(and(eq(candidates.tenant, tenant), inArray(candidates.election, [...those]), eq(candidates.accepts, 'yes'), eq(candidates.withdrawn, false), or(isNull(candidates.mayServe), eq(candidates.mayServe, true))))
          .orderBy(asc(candidates.nth))
  const all = new Map<string, string[]>()
  for (const { election, name } of rows) all.set(election, [...(all.get(election) ?? []), name])
  return all
}

/** Somebody was nominated, or elected, and has yet to say anything to it. */
export interface AskedOf {
  candidate: string
  election: string
  position: string
  code: string
  /** Who nominated them, by account or by name. */
  by: string | null
  byName: string | null
  isElected: boolean
}
export const askedOf = async (tenant: string, account: string): Promise<AskedOf[]> => {
  const database = await db()
  const rows = await database
    .select({ candidate: candidates.id, election: elections.id, position: elections.title, code: meetings.code, by: candidates.by, byName: candidates.byName, fromCommittee: candidates.fromCommittee, round: candidates.round, state: elections.state, kind: items.kind, outcome: items.outcome, fromItem: items.fromItem })
    .from(candidates)
    .innerJoin(elections, and(eq(elections.tenant, candidates.tenant), eq(elections.id, candidates.election)))
    .innerJoin(items, and(eq(items.tenant, elections.tenant), eq(items.id, elections.id)))
    .innerJoin(meetings, and(eq(meetings.tenant, candidates.tenant), eq(meetings.code, candidates.meeting)))
    .where(
      and(
        eq(candidates.tenant, tenant),
        eq(candidates.account, account),
        eq(candidates.withdrawn, false),
        ne(meetings.state, 'cancelled'),
        or(and(isNull(candidates.round), isNull(candidates.accepts), or(isNull(candidates.mayServe), eq(candidates.mayServe, true)), ne(elections.state, 'decided'), ne(meetings.state, 'adjourned')), and(isNotNull(candidates.round), isNull(candidates.takes)))
      )
    )
    .orderBy(asc(meetings.startsAt), asc(candidates.nth))
  // Nobody is asked whether they would serve where somebody else was elected after all.
  const filled = await filledSince(database, tenant, rows.flatMap(({ round, election, kind, outcome, fromItem }) => (round === null ? [{ id: election, kind, outcome, fromItem }] : [])))
  const open = rows.filter(({ round, election, state }) => round !== null || !isFilledAlready({ id: election, state }, filled))
  return open.map(({ candidate, election, position, code, by, byName, fromCommittee, round }) => ({ candidate, election, position, code, by, byName: fromCommittee ?? byName, isElected: round !== null }))
}

const hasAccount = (one: Candidate): one is Candidate & { account: string } => one.account !== null
/** Somebody presses the wrong name, or takes back what they pressed: nobody is asked before that is seen. */
const SOON_MS = 5 * 60 * 1000
/** Have whoever is on the list by now, and was not before, be asked whether they would serve, or whether they take it. Nobody is who has said so. */
export const askWhoIsNew = async (tx: Transaction, was: Pick<Held, 'candidates'>, is: Pick<Held, 'meeting' | 'candidates'>, { isSoon = false }: { /** At the meeting things are taken back. */ isSoon?: boolean } = {}): Promise<void> => {
  const { tenant, code } = is.meeting
  const at = isSoon ? { at: new Date(Date.now() + SOON_MS) } : {}
  const before = new Map(was.candidates.map((one) => [one.id, one]))
  const isNominated = (one: Candidate | undefined) => one !== undefined && one.round === null && one.accepts === null && !one.withdrawn && one.mayServe !== false
  const isElected = (one: Candidate | undefined) => one !== undefined && one.round !== null && one.takes === null
  const those = is.candidates.filter(hasAccount).flatMap((one) => {
    const what = isElected(one) && !isElected(before.get(one.id)) ? 'elected' : isNominated(one) && !isNominated(before.get(one.id)) ? 'nominated' : undefined
    return what ? [{ sub: one.account, ...at, about: { what, code, candidate: one.id } }] : []
  })
  if (those.length > 0) await writeTo(tx, tenant, those)
}
