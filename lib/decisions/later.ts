import { NotTaken } from '../acting.ts'
import type { LanguageTag } from '../languages.ts'
import { meetingsOver, type Meeting } from '../meetings.ts'
import type { Who } from '../rights.ts'
import type { Site } from '../site.ts'
import { NotDone } from '../not-done.ts'
import { decisionHere, isAbout, takeItsPlace } from './carrying.ts'
import { LATER_FIRST } from './kinds.ts'
import { decisionsIn, type Way } from './reading.ts'

/** What a later meeting decided, by the item it was decided at. */
export interface Later {
  id: string
  title: string
  /** The day it was decided. */
  heldOn: string
}

/** Somebody picks from as many as can be looked over. */
const MOST_TO_PICK = 8
const LOOKS_BACK = 200

/** What was decided after a meeting, as far as somebody may see it, in the order it was decided in. */
const after = async (site: Site, who: Who, { code, startedAt, startsAt }: Meeting, locale: LanguageTag) => {
  const began = startedAt ?? startsAt
  const since = (await meetingsOver(site.tenant, who, LOOKS_BACK)).filter((one) => one.code !== code && (one.startedAt ?? one.startsAt) > began)
  const all = await decisionsIn(site, since, locale)
  return since.reverse().flatMap((meeting) => all.filter((one) => one.meeting.code === meeting.code && (one.nature === 'ways' || one.nature === 'documents')))
}
const asLater = ({ id, title, heldOn }: Later): Later => ({ id, title, heldOn })

/** What somebody can say took the place of it: the last few that were decided since, the newest first, and the one of them that is about the same thing. */
export const canTakeItsPlace = async (site: Site, who: Who, meeting: Meeting, way: Way, locale: LanguageTag): Promise<{ those: Later[]; same: string | undefined }> => {
  const all = await after(site, who, meeting, locale)
  const same = all.find(({ ways }) => ways.some((one) => isAbout(one.does, way.does)))
  const last = all.slice(-MOST_TO_PICK).reverse()
  return { those: (same && !last.includes(same) ? [...last, same] : last).map(asLater), same: same?.id }
}

/** What somebody picks where it is none of those. */
export const NONE_OF_THEM = 'none'
/** *It Took Its Place*, and which one did, where there are any to pick from. */
export const replaceWith = async (site: Site, who: Who, id: string, wayId: string, picked: string | null, locale: LanguageTag): Promise<void> => {
  const { held } = await decisionHere(site, who, id)
  const [its] = await decisionsIn(site, [held.meeting], locale, { only: id })
  const way = its?.ways.find((one) => one.id === wayId)
  if (!way) throw new NotDone('gone')
  // Which one went first is known.
  if (way.problem === LATER_FIRST) return takeItsPlace(site, who, id, wayId, way.says?.later)
  const { those } = await canTakeItsPlace(site, who, held.meeting, way, locale)
  const later = those.find((one) => one.id === picked)?.id
  if (those.length > 0 && !later && picked !== NONE_OF_THEM) throw new NotTaken({ later: 'needs-later' })
  await takeItsPlace(site, who, id, wayId, later ?? (picked === NONE_OF_THEM ? null : undefined))
}

/** What took the place of it, or went first: as whoever keeps the meeting said, or else the first since then that is about the same thing. Undefined where nobody knows, or they may not see it. */
export const tookItsPlace = async (site: Site, who: Who, meeting: Meeting, way: Way, locale: LanguageTag): Promise<Later | undefined> => {
  const all = await after(site, who, meeting, locale)
  const said = way.replaced ? way.replaced.later : way.says?.later
  // One of the same meeting can have, where that was told first.
  const it = said === undefined ? all.find(({ ways }) => ways.some((one) => isAbout(one.does, way.does))) : (all.find(({ id }) => id === said) ?? (said ? (await decisionsIn(site, [meeting], locale, { only: said }))[0] : undefined))
  return it && asLater(it)
}
