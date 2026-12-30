import { and, eq, inArray } from 'drizzle-orm'
import { orNothing, SaidNo } from './asking.ts'
import { isSameName, type BodyRef } from './bodies.ts'
import { db } from './db.ts'
import { holdersOf } from './holders.ts'
import type { Booker } from './kinds.ts'
import { logError } from './log.ts'
import { placeKeepersOf, type PlaceKeepers } from './planning-rules.ts'
import type { Roster } from './rosters.ts'
import { people } from './schema.ts'
import type { Site } from './site.ts'

/**
 * Whose job it is to book the places of a body's meetings. The organization's
 * documents say which position that is, and the id service who holds it now.
 */

/** Where the documents say nothing. */
export const USUAL: PlaceKeepers = { positions: ['Vice President', 'Vice Chair', 'Vice Chairperson'], heads: false }

/** Who holds a position today, member or not: undefined where nobody could say. */
const holding = async (site: Site) => {
  try {
    return await orNothing(holdersOf(site))
  } catch (error) {
    if (!(error instanceof SaidNo)) throw error
    logError('[meetings] who holds which position was not said', error)
    return undefined
  }
}

/** Those of these who were members the last time anything was heard of them: nobody else can open a page here. */
const members = async (tenant: string, those: readonly Booker[]): Promise<Booker[]> => {
  if (those.length === 0) return []
  const gone = await (await db())
    .select({ sub: people.sub })
    .from(people)
    .where(and(eq(people.tenant, tenant), eq(people.member, false), inArray(people.sub, those.map(({ account }) => account))))
  return those.filter(({ account }) => !gone.some(({ sub }) => sub === account))
}

/**
 * Whoever that is now, and what they are. Empty where nobody is, and it is for
 * whoever keeps the minutes; undefined where the documents could not be read,
 * and whoever it was goes on.
 */
export const askForBookers = async (site: Site, body: BodyRef, roster: Roster | undefined): Promise<Booker[] | undefined> => {
  const said = await placeKeepersOf(site)
  if (said === undefined) return undefined
  const { positions, heads } = said ?? USUAL
  const own = heads && body.startsWith('committee:') ? (roster?.people ?? []).filter(({ chairs }) => chairs).map(({ account, positions: held }) => ({ account, title: held[0] ?? null })) : []
  if (own.length > 0) return own
  const isOne = (title: string) => positions.some((position) => isSameName(position, title))
  const held = ((await holding(site)) ?? []).flatMap(({ account, position: { title } }) => (isOne(title) ? [{ account, title }] : []))
  // The members service has what somebody is as well, of whoever is on this body.
  const known = held.length > 0 ? held : (roster?.people ?? []).flatMap(({ account, positions: titles }) => titles.filter(isOne).slice(0, 1).map((title) => ({ account, title })))
  const once = known.filter(({ account }, nth) => known.findIndex((one) => one.account === account) === nth)
  return members(site.tenant, once)
}
