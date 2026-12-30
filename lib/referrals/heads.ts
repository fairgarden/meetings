import { setTimeout as wait } from 'node:timers/promises'
import { and, eq, ne } from 'drizzle-orm'
import { bodiesOf, bodyCalled, isBodyRef, isSameBody, type Body, type BodyRef } from '../bodies.ts'
import { db } from '../db.ts'
import { forCommittees, type Approval } from '../kinds.ts'
import { askForRoster, type Item, type Meeting } from '../meetings.ts'
import { remembering } from '../remembering.ts'
import type { Roster } from '../rosters.ts'
import { referrals } from '../schema.ts'
import type { Site } from '../site.ts'
import { isOpen } from './linking.ts'

/** Whether anybody is there to hear what a committee is asked: it is told once somebody heads it. */

export type Nobody = 'no-head' | 'no-committee'
/** Why nobody is; null where somebody heads it. */
export const nobodyOn = (body: string, { people }: Roster, bodies: readonly Body[]): Nobody | null =>
  people.some(({ chairs }) => chairs) ? null : people.length > 0 || bodies.some(({ ref }) => isSameBody(ref, body)) ? 'no-head' : 'no-committee'

interface Heads {
  why: Nobody | null
  /** What to call each who heads it, of those who gave a name. */
  names: string[]
}
/** Everybody at a meeting looks at the same page. */
const kept = remembering<Heads | null>(60_000, 200)
/** Who heads one, for a page: null where nobody can say just now. */
const headsNow = (site: Site, body: BodyRef, patienceMs: number): Promise<Heads | null> =>
  Promise.race([
    kept(`${site.tenant} ${body}`, async () => {
      const [roster, bodies] = await Promise.all([askForRoster(site, body), bodiesOf(site)])
      return roster ? { why: nobodyOn(body, roster, bodies), names: roster.people.flatMap(({ chairs, name }) => (chairs && name ? [name] : [])) } : null
    }),
    wait(patienceMs, null, { ref: false }),
  ])

export interface NobodyThere {
  /** As whoever sends it there calls it. */
  name: string
  why: Nobody
}
/** How long a page waits to hear of it: the next one has the answer. */
const PATIENCE_MS = 2500
/** Those of some committees, by their names or what `bodies.ts` has for them, where nobody is there to hear of it. */
export const nobodyThere = async (site: Site, those: readonly { name: string; body?: string }[]): Promise<NobodyThere[]> => {
  if (those.length === 0) return []
  const bodies = await bodiesOf(site)
  const each = those.map(async ({ name, body = bodyCalled(name, bodies) }) => {
    const its = isBodyRef(body) ? await headsNow(site, body, PATIENCE_MS) : null
    return its?.why ? [{ name, why: its.why }] : []
  })
  return (await Promise.all(each)).flat()
}
/** The same for what an item sends to committees, or sent: work that is asked for or adopted, and what was referred. Once somebody there was told, or it is over, there is nothing to say. */
export const sentToNobody = async (site: Site, { state }: Pick<Meeting, 'state'>, { id, work, asks, outcome, fromCommittee }: Pick<Item, 'id' | 'work' | 'asks' | 'outcome' | 'fromCommittee'>): Promise<NobodyThere[]> => {
  const names = asks ? [] : outcome === 'referred' ? [fromCommittee ?? ''] : outcome === null || outcome === 'adopted' ? forCommittees(work ?? []).map(({ committee }) => committee) : []
  if (names.every((name) => name === '')) return []
  const there = outcome === null ? [] : await (await db()).select({ body: referrals.body, name: referrals.name, toldAt: referrals.toldAt, endedAt: referrals.endedAt }).from(referrals).where(and(eq(referrals.tenant, site.tenant), eq(referrals.item, id), ne(referrals.what, 'approval')))
  // As a meeting ends, all that it sent is written down.
  if (state === 'adjourned' || state === 'cancelled') return nobodyThere(site, there.filter(({ toldAt, endedAt }) => !toldAt && !endedAt))
  return nobodyThere(site, [...new Set(names)].filter((name) => !there.some((one) => one.name === name && one.toldAt && !one.endedAt)).map((name) => ({ name })))
}

/** How far asking somebody for their approval has come. */
export type AskedThere = 'told' | 'not-told' | Nobody
const EACH: readonly AskedThere[] = ['told', 'not-told', 'no-head', 'no-committee']
/** Who is yet to approve a draft, by whether they know of it. Whom nobody could be told for yet are asked after now: nobody has looked where it was added a moment ago. */
export const approversOf = async (site: Site, { id, approvals }: Pick<Item, 'id' | 'approvals'>): Promise<{ is: AskedThere; names: string[] }[]> => {
  const missing = (approvals ?? []).filter(({ met }) => !met)
  if (missing.length === 0) return []
  const there = await (await db()).select({ body: referrals.body, toldAt: referrals.toldAt }).from(referrals).where(and(eq(referrals.tenant, site.tenant), eq(referrals.item, id), eq(referrals.what, 'approval'), isOpen))
  const known = ({ from }: Approval) => there.some(({ body, toldAt }) => body === from && toldAt !== null)
  const nobody = await nobodyThere(site, missing.filter((one) => !known(one)).map(({ name, from }) => ({ name, body: from })))
  const isAt = (one: Approval): AskedThere => (known(one) ? 'told' : (nobody.find(({ name }) => name === one.name)?.why ?? 'not-told'))
  return EACH.flatMap((is) => {
    const names = missing.filter((one) => isAt(one) === is).map(({ name }) => name)
    return names.length > 0 ? [{ is, names }] : []
  })
}

const PATIENCE_ON_SCREEN_MS = 1000
/** Who gives the reports of committees: by the committee's name whoever heads it, or null where that is nobody, or several. What isn't a committee by the documents, or by where it came from, is not in it. */
export const giversOf = async (site: Site, those: readonly Pick<Item, 'kind' | 'reporter' | 'fromCommittee' | 'year'>[]): Promise<ReadonlyMap<string, string | null>> => {
  const reports = those.filter(({ kind, reporter }) => kind === 'report' && reporter !== null)
  if (reports.length === 0) return new Map()
  const bodies = await bodiesOf(site)
  const its = new Map(
    reports.flatMap(({ reporter, fromCommittee, year }) => {
      const body = bodyCalled(reporter!, bodies)
      return fromCommittee === reporter || year?.from?.ref === body || bodies.some(({ ref }) => ref === body && ref.startsWith('committee:')) ? [[reporter!, body] as const] : []
    })
  )
  return new Map(
    await Promise.all(
      [...its].map(async ([name, body]) => {
        const names = (await headsNow(site, body, PATIENCE_ON_SCREEN_MS))?.names ?? []
        return [name, names.length === 1 ? names[0] : null] as const
      })
    )
  )
}
