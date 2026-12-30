import type { LanguageTag } from '../languages.ts'
import { remembering } from '../remembering.ts'
import { keeps, type Who } from '../rights.ts'
import type { Site } from '../site.ts'
import { actionsOf } from './actions.ts'
import type { ServiceAction } from './kinds.ts'
import type { Decision } from './reading.ts'

/**
 * What was only recorded, as no service did it then, and one does by now: each
 * is there to be looked over by whoever kept its meeting. Nothing goes by
 * itself, as it may have been done long ago.
 */

export interface CanDoNow {
  action: ServiceAction
  those: Decision[]
}

const FIVE_MINUTES = 5 * 60 * 1000
const remembered = remembering<ServiceAction[]>(FIVE_MINUTES, 500)

/** By hand, and nobody has done it. */
const isRecorded = ({ kind, nature, ways, each, archived }: Decision): boolean => kind !== 'other' && nature === 'ways' && archived === null && ways.length > 0 && ways.every(({ does, ended }, nth) => does.what === 'hand' && !ended && (each[nth] === 'recorded' || each[nth] === 'needs'))

export const canDoNow = async (site: Site, who: Who, decisions: readonly Decision[], locale: LanguageTag): Promise<CanDoNow[]> => {
  const waits = decisions.filter((one) => keeps(who, one.meeting) && isRecorded(one))
  const bodies = [...new Set(waits.map(({ meeting }) => meeting.body))]
  const offered = await Promise.all(bodies.map(async (body) => ({ body, actions: await remembered(`${site.tenant} ${body} ${locale}`, async () => (await actionsOf(site, body, locale)).actions.filter((one) => one.for)) })))
  const found = new Map<string, CanDoNow>()
  for (const { body, actions } of offered) {
    for (const action of actions) {
      const those = waits.filter(({ kind, meeting }) => meeting.body === body && kind === action.for)
      if (those.length === 0) continue
      const key = `${action.service} ${action.id}`
      found.set(key, { action, those: [...(found.get(key)?.those ?? []), ...those] })
    }
  }
  return [...found.values()]
}
