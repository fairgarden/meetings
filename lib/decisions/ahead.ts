import { amendmentAt, heldToOf } from '../amendments.ts'
import { ifAtAll } from '../asking.ts'
import type { Filled } from '../blanks.ts'
import type { HeldTo } from '../matters.ts'
import type { Item } from '../meetings.ts'
import { remembering } from '../remembering.ts'
import type { Site } from '../site.ts'
import { valueFrom } from './decided.ts'
import type { TextOf, Tie } from './kinds.ts'
import { wouldChange } from './settings.ts'
import { keyOf, tiesOf } from './ties.ts'

/** What a motion would change in the documents, for everybody to read before they vote on it. */
export interface Ahead {
  /** Each text, as it is and as it would be. */
  texts: TextOf[]
  /** Which words of a draft these are. */
  version: string | null
  /** The day it takes effect, where that isn't as soon as it is adopted. */
  effectiveOn: string | null
  /** Of a draft: what a vote on it is held to, as far as procedure says that. */
  heldTo?: HeldTo | null
  /** Where it is in procedure. */
  editUrl?: string
}

const MINUTE_MS = 60_000
/** Everybody at a meeting looks at the same one at once. */
const kept = remembering<Ahead | null>(MINUTE_MS, 200)
/** Somebody waits for the page this long, and no longer: after that it says that this could not be had. */
const PATIENCE_MS = 2500

/** What a draft of procedure's changes: null where it can't say just now. Once it is voted on by other words than a moment ago, `version`, those are read. */
export const draftAhead = (site: Site, draft: string, version: string | null = null): Promise<Ahead | null> =>
  kept(`${site.tenant} draft ${draft} ${version ?? ''}`, async () => {
    const its = await ifAtAll(amendmentAt(site, draft, { patienceMs: PATIENCE_MS }))
    return its ? { texts: its.texts, version: its.version, effectiveOn: its.effectiveOn ?? null, heldTo: heldToOf(its), editUrl: its.editUrl } : null
  })

/** The motion something is tied to, as it reads now. */
export interface Tied {
  body: string
  title: string
  text: string
  filled: Filled | null
}

/** What one thing that is tied to a motion changes. Undefined where that is nothing in the documents, or nobody can say yet, as the blank it goes by is open. */
export const aheadOf = (site: Site, tie: Tie, { body, title, text, filled }: Tied): Promise<Ahead | null> | undefined => {
  if (tie.what === 'draft') return draftAhead(site, tie.draft)
  if (tie.what !== 'setting') return undefined
  const { setting, begins } = tie
  const says = () => ''
  const value = valueFrom(tie.value, filled, says)
  if (!value) return undefined
  const day = begins && valueFrom(begins, filled, says)
  const its = kept(`${site.tenant} setting ${body} ${setting.name} ${JSON.stringify([value.is, day?.is])}`, async () => {
    const would = await ifAtAll(wouldChange(site, { body, motion: { title: title || setting.title, text: text || title || setting.label }, applies: { kind: 'setting', setting: setting.name, value: value.is }, ...(day ? { effectiveOn: String(day.is) } : {}) }, { patienceMs: PATIENCE_MS }))
    return would ? { texts: would.texts, version: null, effectiveOn: day ? String(day.is) : null } : null
  })
  return its
}

/** The same of all that is tied to one, each by its key: see `keyOf`. */
export const allAhead = async (site: Site, ties: readonly Tie[], its: Tied): Promise<ReadonlyMap<string, Ahead | null>> =>
  new Map(
    await Promise.all(
      ties.flatMap((tie) => {
        const ahead = aheadOf(site, tie, its)
        return ahead ? [ahead.then((one) => [keyOf(tie), one] as const)] : []
      })
    )
  )

type OnAgenda = Pick<Item, 'state' | 'outcome' | 'draft' | 'changes' | 'filled' | 'sent'>
const draftsOf = (item: OnAgenda): string[] => [...(item.draft ? [item.draft] : []), ...tiesOf(item).flatMap((tie) => (tie.what === 'draft' ? [tie.draft] : []))]
/**
 * The day each draft on an agenda takes effect, by the draft, as that is a part
 * of what is voted on: none for one that does as soon as it is adopted, or
 * where procedure can't say. `asSent` for the notice, which has what it was
 * handed in with.
 */
export const daysOf = async (site: Site, items: readonly OnAgenda[], { asSent = false }: { asSent?: boolean } = {}): Promise<ReadonlyMap<string, string>> => {
  const days = await Promise.all(
    items
      .filter(({ state, outcome }) => state === 'on' && outcome === null)
      .flatMap((item) => draftsOf(item).map(async (draft) => [draft, asSent && draft === item.draft && item.sent && 'version' in item.sent ? (item.sent.told ?? item.sent).effectiveOn : (await draftAhead(site, draft))?.effectiveOn] as const))
  )
  return new Map(days.flatMap(([draft, on]) => (on ? [[draft, on]] : [])))
}
