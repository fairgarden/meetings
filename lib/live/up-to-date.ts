import type { Acting } from '../acting.ts'
import { languageOf } from '../href.ts'
import { NotDone } from '../not-done.ts'
import { isSame } from '../same.ts'
import { draftNow } from '../sent.ts'
import type { Held } from './held.ts'
import { hold } from './holding.ts'

/**
 * Have a motion be about the words of a change to the documents that there are
 * now, before anybody votes on it in whichever way: somebody can have changed
 * the draft since it was moved, or since it was sent. Where procedure can't say
 * which, those that were sent are voted on, and procedure says no to any other.
 */
export const upToDate = async ({ site, code, who, place }: Acting & { code: string }, held: Held, id: string): Promise<Held> => {
  const motion = held.motions.find((one) => one.id === id)
  if (!motion) throw new NotDone('gone')
  const item = motion.isItems ? held.items.find((one) => one.id === motion.item) : undefined
  if (item?.kind !== 'amendment' || motion.state !== 'pending') return held
  const sent = item.sent && 'version' in item.sent ? item.sent.version : null
  const now = await draftNow(site, item.draft)
  const version = now.sent.version ?? motion.version ?? sent
  const wordForWord = now.wordForWord ?? item.wordForWord
  const heldTo = now.heldTo ?? item.heldTo
  const reads = now.sent.version
  if (version === motion.version && wordForWord === item.wordForWord && isSame(heldTo, item.heldTo) && reads === item.version) return held
  return hold(site, code, who, 'keep', { locale: languageOf(place), deed: 'bring-up-to-date' }, (room) => ({ ...room, motions: room.motions.map((one) => (one.id === id ? { ...one, version } : one)), items: room.items.map((one) => (one.id === item.id ? { ...one, wordForWord, heldTo, version: reads } : one)) }))
}
