import { z } from 'zod'
import { Matters, type MeetingToldOf } from '../amendments.ts'
import { ask } from '../asking.ts'
import type { Method } from '../order/votes.ts'
import type { Site } from '../site.ts'
import type { Against, Given, Setting, TextOf, WaySays } from './kinds.ts'

/**
 * Procedure keeps the organization's documents: what in them a motion can
 * change by a value alone, what that would change, and what was adopted. This
 * service tells it what a meeting decided about them, and an officer puts it
 * into force there. What was decided once, a purchase or an event, is never
 * told: only what it would go against is asked.
 */

const VERSION = 'procedure.fairgarden.org/v1alpha1'
const TOKEN_TYPE = 'fg-decision+jwt'
const Url = z.url({ protocol: /^https?$/ })
const Words = z.string().trim().min(1)
const IsGiven = z.union([z.string(), z.number(), z.boolean()])

const Listed = z.object({
  metadata: z.object({ name: z.string().min(1).max(300) }),
  status: z.object({
    title: Words,
    label: Words,
    type: z.enum(['number', 'money', 'choice', 'yes-no', 'time']),
    value: IsGiven,
    unit: Words.nullish(),
    choices: z.array(z.object({ id: z.string().min(1), label: Words })).nullish(),
    bylaws: z.boolean().default(false),
    wordForWord: z.boolean().default(false),
    heldTo: Matters,
    least: z.number().nullish().catch(null),
    most: z.number().nullish().catch(null),
    whole: z.boolean().nullish().catch(null),
    url: Url.nullish().catch(null),
  }),
})
// One of a kind that is new since is left out, and the others are there.
const SettingList = z.object({ apiVersion: z.literal(VERSION), kind: z.literal('SettingList'), items: z.array(z.unknown()).max(5000) })

/** Everything a motion can change by a value alone, in the order of the documents. Throws as `ask` does. */
export const settingsOf = async (site: Site): Promise<Setting[]> =>
  (await ask(site, 'procedure', { path: 'settings', type: TOKEN_TYPE, answer: SettingList })).items.flatMap((one): Setting[] => {
    const read = Listed.safeParse(one)
    if (!read.success) return []
    const { metadata, status } = read.data
    const { title, label, type, value, unit, choices, bylaws, wordForWord, heldTo, least, most, whole, url } = status
    const takes = { ...(wordForWord ? { wordForWord } : {}), ...(heldTo ? { heldTo } : {}), ...(typeof least === 'number' ? { least } : {}), ...(typeof most === 'number' ? { most } : {}), ...(whole ? { whole } : {}) }
    return [{ name: metadata.name, title, label, type, value, bylaws, ...takes, ...(unit ? { unit } : {}), ...(choices ? { choices } : {}), ...(url ? { url } : {}) }]
  })

export interface MotionToldOf {
  title: string
  text: string
  movedBy?: string
}
/** What a motion does to the documents; or, only to ask what that would go against, what it decides once. */
export type Applies =
  | { kind: 'setting'; setting: string; value: Given }
  | { kind: 'draft'; name?: string; version?: string }
  | { kind: 'purchase' | 'project' | 'event'; name: string; budget?: number; date?: string }
  | { kind: 'words' }
export interface VoteToldOf {
  method: Method
  adopted: boolean
  present: number
  entitled: number
  inFavor?: number
  against?: number
  abstained?: number
}
export interface DecisionSpec {
  uid: string
  revision: number
  body: string
  heldOn: string
  meeting: MeetingToldOf
  /** The day everybody was sent these words, where they were. */
  noticedOn?: string
  motion: MotionToldOf
  minutes: string
  vote: VoteToldOf
  applies: Extract<Applies, { kind: 'setting' | 'draft' }>
  /** The day a value takes effect, where that isn't as soon as it is adopted. A draft has its own. */
  effectiveOn?: string
  /** The meeting that put it right with the minutes, and how that was voted on: only so does what is in force change. */
  corrected?: { heldOn: string; meeting: MeetingToldOf; minutes: string; vote: VoteToldOf }
}

const Day = z.string().regex(/^\d{4}-\d\d-\d\d$/).nullish().catch(null)
const Draft = z.object({ name: z.string().min(1), title: Words, version: z.string().min(1), editUrl: Url })
const Status = z.object({
  // Whatever is new since is something that it waits for: what that is, is in `missing`.
  state: z.enum(['to-write', 'waiting', 'ready', 'in-force', 'something-else', 'given-up']).catch('waiting'),
  effectiveOn: Day,
  missing: z.array(Words).max(100).nullish(),
  draft: Draft.nullish(),
  since: z.string().nullish(),
  /** It was in force, and something later took its place, or that of a part of it. */
  replaced: z.object({ since: z.iso.datetime({ offset: true }), title: Words.nullish().catch(null), partly: z.boolean().nullish() }).nullish().catch(null),
  url: Url.nullish(),
  differs: z.array(z.object({ title: Words, decided: z.string().nullable(), says: z.string().nullable() })).nullish(),
  corrections: z.array(z.object({ state: z.string() })).nullish(),
})
const Decision = z.object({ apiVersion: z.literal(VERSION), kind: z.literal('Decision'), status: Status })
/** What the minutes put right about something in force, and nobody has put into force so far. */
const ON_ITS_WAY: ReadonlySet<string | undefined> = new Set(['to-write', 'waiting', 'ready'])
const saysOf = ({ state, missing, draft, since, replaced, url, differs, corrections, effectiveOn }: z.infer<typeof Status>): WaySays => ({
  state,
  ...(missing?.length ? { missing } : {}),
  ...(draft ? { draft } : {}),
  ...(since ? { since } : {}),
  ...(replaced ? { replaced: { since: replaced.since, ...(replaced.title ? { title: replaced.title } : {}), ...(replaced.partly ? { partly: true as const } : {}) } } : {}),
  ...(effectiveOn ? { effectiveOn } : {}),
  ...(url ? { url } : {}),
  ...(differs?.length ? { differs } : {}),
  ...(ON_ITS_WAY.has(corrections?.at(-1)?.state) ? { isBeingCorrected: true } : {}),
})

/** For whatever is told or asked about one: as somebody waits for it, and what is written there takes a while. */
const PATIENCE_MS = 15_000

/** Tell procedure what was decided, and read what comes of it. Throws as `ask` does: `SaidNo` with 422 where it can't be so. */
export const tellDecision = async (site: Site, spec: DecisionSpec): Promise<WaySays> =>
  saysOf((await ask(site, 'procedure', { path: 'decisions', type: TOKEN_TYPE, body: { apiVersion: VERSION, kind: 'Decision', spec }, answer: Decision, patienceMs: PATIENCE_MS })).status)

const pathOf = (uid: string) => `decisions/${encodeURIComponent(uid)}`

/** How one stands that was told. */
export const decisionAt = async (site: Site, uid: string, { patienceMs }: { patienceMs?: number } = {}): Promise<WaySays> =>
  saysOf((await ask(site, 'procedure', { path: pathOf(uid), type: TOKEN_TYPE, answer: Decision, ...(patienceMs ? { patienceMs } : {}) })).status)

/** The minutes that have it were approved: from then on it stands as they have it. */
export const tellApproval = async (site: Site, uid: string, spec: { revision: number; heldOn: string; meeting: MeetingToldOf; minutes: string }): Promise<WaySays> =>
  saysOf((await ask(site, 'procedure', { path: `${pathOf(uid)}/approval`, type: TOKEN_TYPE, body: { apiVersion: VERSION, kind: 'DecisionApproval', spec }, answer: Decision, patienceMs: PATIENCE_MS })).status)

const Texts = z.array(z.object({ title: Words, before: z.string().nullable(), after: z.string().nullable() })).max(1000)
const DecisionChange = z.object({ apiVersion: z.literal(VERSION), kind: z.literal('DecisionChange'), status: z.object({ texts: Texts, effectiveOn: Day }) })
/** Everything one changes, to be read as a whole: nothing where nobody has written it yet. */
export const changeAt = async (site: Site, uid: string): Promise<{ texts: TextOf[]; effectiveOn: string | null }> => {
  const { texts, effectiveOn = null } = (await ask(site, 'procedure', { path: `${pathOf(uid)}/change`, type: TOKEN_TYPE, answer: DecisionChange })).status
  return { texts, effectiveOn }
}

const Preview = z.object({
  kind: z.literal('Decision'),
  status: z.object({
    texts: Texts.nullish(),
    bylaws: z.boolean().nullish(),
    against: z.array(z.object({ title: Words, says: z.string() })).max(1000).nullish(),
  }),
})
export interface Would {
  texts: TextOf[]
  bylaws: boolean
  /** What in force it would go against. */
  against: Against[]
}
/** What a motion would change, and what it would go against, before anybody has voted on it. Nothing of that is kept there. */
export const wouldChange = async (site: Site, spec: { body: string; motion: MotionToldOf; applies: Applies; /** Of a value: the day it would take effect. */ effectiveOn?: string }, { patienceMs = PATIENCE_MS }: { patienceMs?: number } = {}): Promise<Would> => {
  const { texts, bylaws, against } = (await ask(site, 'procedure', { path: 'decisions', type: TOKEN_TYPE, body: { apiVersion: VERSION, kind: 'Decision', spec }, answer: Preview, patienceMs })).status
  return { texts: texts ?? [], bylaws: bylaws === true, against: against ?? [] }
}
