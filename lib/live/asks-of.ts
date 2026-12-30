import type { Item } from '../meetings.ts'
import { draftNow } from '../sent.ts'
import type { Site } from '../site.ts'
import { presentAt } from './comes.ts'
import type { Asks } from './doing.ts'
import { isToChangeThem, type Held } from './held.ts'
import { asksOf } from './rules.ts'

/** What the documents ask of the motion that an item is, each time it is before the meeting anew. */
export const asksOfItem = async (site: Site, held: Held, item: Item): Promise<Asks> => {
  const motion = { kind: 'main' as const, bylaws: item.bylaws, isItems: true, item: item.id }
  const [asks, { sent: { version }, wordForWord }] = await Promise.all([asksOf(site, presentAt(held), 'main', { isOfDocuments: isToChangeThem({ meeting: held.meeting, items: [item] }, motion) }), draftNow(site, item.draft)])
  return { ...(item.kind === 'amendment' ? { version, wordForWord: wordForWord ?? item.wordForWord } : {}), ...asks }
}
