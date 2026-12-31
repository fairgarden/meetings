import { languageOf } from '../href.ts'
import { NotDone } from '../not-done.ts'
import { isSame } from '../same.ts'
import { asksOfMotion } from './asks-of.ts'
import { presentAt, takesNow } from './comes.ts'
import type { Press } from './deeds.ts'
import { pileOf, type Held, type HeldMotion } from './held.ts'
import { heldAt, hold } from './holding.ts'
import * as doing from './doing.ts'

/**
 * What each motion that is before the meeting takes, once something was done:
 * that can go by how many are there, and by whether everybody was sent the
 * words that it has. So whoever reads what a vote takes reads what will come
 * of it, also after somebody came in or went home.
 */

/** What it goes by. Whoever changes any of it while the documents are asked says it anew after that. */
const goesBy = (held: Held) => [presentAt(held), held.meeting.state, pileOf(held.motions), held.items]

export const sayAnew = async ({ site, code, who, place }: Pick<Press, 'site' | 'code' | 'who' | 'place'>): Promise<void> => {
  const held = await heldAt(site.tenant, code)
  if (held?.meeting.state !== 'inSession') return
  const anew: Pick<HeldMotion, 'id' | 'takes' | 'asks' | 'needs'>[] = []
  for (const motion of pileOf(held.motions)) {
    const { takes = null, asks = null } = await asksOfMotion(site, held, motion)
    const its = { ...motion, takes, asks }
    const needs = motion.state === 'voting' ? ((await takesNow(site, held, its))?.needs ?? null) : motion.needs
    if (!isSame([takes, asks, needs], [motion.takes, motion.asks, motion.needs])) anew.push({ id: motion.id, takes, asks, needs })
  }
  if (anew.length === 0) return
  try {
    await hold(site, code, who, 'keep', { locale: languageOf(place), deed: 'say-anew' }, (now) => (isSame(goesBy(now), goesBy(held)) ? anew.reduce((is, { id, needs, ...asks }) => doing.takesNow(is, id, asks, needs), now) : now))
  } catch (error) {
    // Somebody else keeps it by now, or it is over: nobody votes on it here then.
    if (!(error instanceof NotDone)) throw error
  }
}
