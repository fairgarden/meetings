import { heldAt } from '../live/holding.ts'
import { isThere } from '../live/held.ts'
import type { Item, Meeting } from '../meetings.ts'
import type { Site } from '../site.ts'
import { allowedFromHome, isOpenFromHome, matterOf, sentFromHome, wordsOn, type Matter } from './absentee.ts'

/** What can be voted on from home, for whoever is to be told so. Nothing where the organization's documents don't have that, or can't be read. */

type Its = Pick<Item, 'id' | 'kind' | 'bylaws' | 'state' | 'outcome' | 'motion' | 'filled' | 'title'>

/** Those of the documents' own mind: each matter is asked for once. */
const allowedOf = async <One extends Its>(site: Site, those: readonly One[]): Promise<One[]> => {
  const matters = [...new Map(those.map((item) => [matterOf(item), item])).entries()]
  const allowed = new Set<Matter>((await Promise.all(matters.map(async ([matter, item]) => ((await allowedFromHome(site, item, 'Show')) ? [matter] : [])))).flat())
  return those.filter((item) => allowed.has(matterOf(item)))
}

/** What on an agenda a notice says it of. */
export const votableAtHome = <One extends Its>(site: Site, items: readonly One[]): Promise<One[]> =>
  allowedOf(site, items.filter(({ state, outcome, kind, motion, filled, title }) => state === 'on' && outcome === null && (kind === 'election' || (kind === 'amendment' ? title !== null : kind === 'motion' && (motion !== null || filled !== null)))))

/** What somebody can vote on from home now, and whether they have. */
export const openAtHome = async (site: Site, { code, noticedAt }: Pick<Meeting, 'code' | 'noticedAt'>, account: string): Promise<{ item: Item; isSent: boolean }[]> => {
  if (noticedAt === null) return []
  const held = await heldAt(site.tenant, code)
  const mine = held?.attendees.find((one) => one.account === account)
  if (!held || !mine?.votes || isThere(mine)) return []
  const open = await allowedOf(site, held.items.filter(({ id }) => isOpenFromHome(held, id) && wordsOn(held, id, 'en') !== undefined))
  return Promise.all(open.map(async (item) => ({ item, isSent: (await sentFromHome(site.tenant, item.id)).includes(mine.id) })))
}
