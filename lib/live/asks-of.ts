import { isOfBylaws, tiesOf } from '../decisions/ties.ts'
import { timeZoneOf, type Item } from '../meetings.ts'
import type { Takes } from '../order/motions.ts'
import { draftNow } from '../sent.ts'
import type { Site } from '../site.ts'
import type { OfMotion } from './about.ts'
import { presentAt, votedOnOf } from './comes.ts'
import type { Asks } from './doing.ts'
import { takesOf, type Held, type HeldMotion } from './held.ts'
import type { Made } from './moving.ts'
import { asksOf } from './rules.ts'

const BLANK = { isItems: false, item: null, recommends: null, bylaws: false, filled: null, template: null, told: false, words: null, version: null } satisfies Omit<OfMotion, 'kind'>
/** What the documents ask of a motion like this, where that is another vote than the book does. */
export const asksOfMotion = async (site: Site, held: Held, motion: Pick<OfMotion, 'kind'> & Partial<OfMotion & Pick<HeldMotion, 'id' | 'state'>>): Promise<Pick<Asks, 'takes' | 'asks'>> =>
  asksOf(site, presentAt(held, motion.state === 'voting' ? motion.id : undefined), votedOnOf(held, { ...BLANK, ...motion, takes: null }, (await timeZoneOf(site.tenant)) ?? 'UTC'))

/** What one takes that somebody is about to move, for the page that says so: nothing is known of it yet but what kind it is, or which template it is from. */
export const takesOfMade = async (site: Site, held: Held, made: Made): Promise<Pick<HeldMotion, 'kind' | 'asks' | 'told'> & { takes: Takes }> => {
  const kind = 'kind' in made ? made.kind : 'main'
  const filled = 'kind' in made ? null : { from: made.template.id, words: made.template.motion, blanks: made.template.blanks.map((one) => ({ ...one, is: null, waits: null })), changes: made.template.changes }
  const motion = { ...BLANK, kind, filled, template: filled?.from ?? null, bylaws: isOfBylaws(tiesOf({ filled })) }
  const { takes, asks } = await asksOfMotion(site, held, motion)
  return { kind, takes: takes ?? takesOf(held, { ...motion, takes: null }), asks: asks ?? null, told: false }
}

/** What they ask of the motion that an item is, each time it is before the meeting anew. */
export const asksOfItem = async (site: Site, held: Held, item: Item): Promise<Asks> => {
  const isDraft = item.kind === 'amendment'
  const { sent: { version }, ...said } = await draftNow(site, item.draft)
  const now = { ...item, wordForWord: said.wordForWord ?? item.wordForWord, heldTo: said.heldTo ?? item.heldTo }
  const asks = await asksOfMotion(site, { ...held, items: held.items.map((one) => (one.id === item.id ? now : one)) }, { kind: 'main', isItems: true, item: item.id, bylaws: item.bylaws || isOfBylaws(tiesOf(item)), filled: item.filled, template: item.filled?.from ?? null, words: item.motion, version })
  return { ...(isDraft ? { version, wordForWord: now.wordForWord, heldTo: now.heldTo } : {}), ...asks }
}
