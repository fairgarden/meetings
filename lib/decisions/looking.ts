import { and, asc, eq } from 'drizzle-orm'
import { amendmentAt } from '../amendments.ts'
import { ifAtAll } from '../asking.ts'
import { db } from '../db.ts'
import type { LanguageTag } from '../languages.ts'
import { approvedOf, draftOf } from '../minutes/keeping.ts'
import { writtenMinutes, type Paragraph } from '../minutes/written.ts'
import { NotDone } from '../not-done.ts'
import type { Who } from '../rights.ts'
import { ways } from '../schema.ts'
import type { Site } from '../site.ts'
import { decisionHere, type Here } from './carrying.ts'
import type { TextOf } from './kinds.ts'
import { decisionsIn, type Decision, type Way } from './reading.ts'
import { changeAt, wouldChange } from './settings.ts'
import { itsOf, lookAgain, toldOf } from './telling.ts'

/** One decision as a page shows it, with what the services say of it by now. */
export interface Looking extends Here {
  decision: Decision
  /** How it was moved, voted on, and decided: in the words the minutes have. */
  said: readonly Paragraph[]
  /** What was put right about it as the minutes were approved. */
  corrections: readonly string[]
}

/** Somebody waits for the page this long, and no longer: after that it has what was known before. */
const PATIENCE_MS = 2500

/** Undefined where there is none, or none that they may see. */
export const lookAt = async (site: Site, who: Who, id: string, locale: LanguageTag): Promise<Looking | undefined> => {
  let here: Here
  try {
    here = await decisionHere(site, who, id)
  } catch (error) {
    if (error instanceof NotDone) return undefined
    throw error
  }
  const { code } = here.held.meeting
  const those = await (await db()).select().from(ways).where(and(eq(ways.tenant, site.tenant), eq(ways.item, id))).orderBy(asc(ways.madeAt))
  await lookAgain(site, those, { patienceMs: PATIENCE_MS })
  const [[decision], draft, approved] = await Promise.all([decisionsIn(site, [here.held.meeting], locale, { only: id }), draftOf(site, code), approvedOf(site, code)])
  if (!decision) return undefined
  const written = draft && (await writtenMinutes(draft.minutes, locale))
  return {
    ...here,
    decision,
    said: written?.parts.flatMap(({ entries }) => entries).find((one) => one.id === id)?.said ?? [],
    corrections: (approved?.approved?.corrections ?? []).flatMap(({ motion, words }) => (motion !== null && motion === here.motion?.id ? [words] : [])),
  }
}

export interface ChangeOf {
  texts: TextOf[]
  /** The day it takes effect, where that isn't as soon as it is adopted. */
  effectiveOn: string | null
}
/** What one of them changes in the documents, each text as it is and as it would be: null where that can't be had just now, and nothing where nobody has written it. */
export const changeOf = async (site: Site, way: Way): Promise<ChangeOf | null> => {
  const { does, says, toldAt } = way
  const nothing: ChangeOf = { texts: [], effectiveOn: null }
  const drafted = async (draft: string): Promise<ChangeOf> => {
    const { texts, effectiveOn = null } = await amendmentAt(site, draft)
    return { texts, effectiveOn }
  }
  const change = async (): Promise<ChangeOf> => {
    if (does.what === 'amendment') return drafted(does.draft)
    if (does.what !== 'setting' && does.what !== 'draft') return nothing
    if (toldAt) return changeAt(site, way.id)
    if (does.what === 'draft') {
      const draft = says?.draft?.name ?? does.draft
      return draft ? drafted(draft) : nothing
    }
    const its = await itsOf(site, way)
    if (!its) return nothing
    const { texts } = await wouldChange(site, { body: its.held.meeting.body, motion: toldOf(its), applies: { kind: 'setting', setting: does.setting.name, value: does.value.is }, ...(does.begins ? { effectiveOn: does.begins } : {}) })
    return { texts, effectiveOn: does.begins ?? null }
  }
  return (await ifAtAll(change())) ?? null
}
