import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { amendmentAt, amendmentsOf, decidesAmendments, heldToOf } from './amendments.ts'
import { CouldNotAsk, ifAtAll, SaidNo } from './asking.ts'
import type { Filled } from './blanks.ts'
import { db, type Transaction } from './db.ts'
import type { Tie } from './decisions/kinds.ts'
import { TO_COME } from './kinds.ts'
import type { HeldTo } from './matters.ts'
import { wholeMeeting, type Item, type Meeting } from './meetings.ts'
import { lookingFor } from './outbox.ts'
import { isSame } from './same.ts'
import { items, meetings } from './schema.ts'
import type { Site } from './site.ts'

/**
 * What of an item went to everybody with the notice, word for word: of a change
 * to the documents by the number procedure has for its words, null where it
 * could not say; and of a motion its own words. Some things are voted on only
 * as they were sent: see `notSentOf` in `live/held.ts`.
 */
export type Sent = (Words & { /** Those that everybody was told of since, where that was too late for them to be the ones that were sent. */ told?: Words }) | { motion: string | null; filled: Filled | null; /** What was to come of it, where somebody said so for it alone. */ changes?: Tie[] | null }

interface Words {
  version: string | null
  /** The day it was to take effect, where that isn't as soon as it is adopted. */
  effectiveOn?: string
}
type OfDraft = Extract<Sent, { version: string | null }>
/** Which words of a draft are the ones procedure has now, whether everybody has to have had them before the meeting, and what a vote on them is held to. Null where it can't say. */
export const draftNow = async (site: Site, draft: string | null, { patienceMs }: { patienceMs?: number } = {}): Promise<{ sent: OfDraft; wordForWord: boolean | null; heldTo: HeldTo | null }> => {
  const unknown = { sent: { version: null }, wordForWord: null, heldTo: null }
  if (!draft) return unknown
  try {
    const now = await amendmentAt(site, draft, { patienceMs })
    const { version, effectiveOn, wordForWord = null } = now
    return { sent: { version, ...(effectiveOn ? { effectiveOn } : {}) }, wordForWord, heldTo: heldToOf(now) }
  } catch (error) {
    if (error instanceof SaidNo || error instanceof CouldNotAsk) return unknown
    throw error
  }
}
/** Which words of a draft those are that procedure has now, or null. */
export const versionAt = async (site: Site, draft: string | null): Promise<string | null> => (await draftNow(site, draft)).sent.version

/**
 * What there is to be done about a draft that reads otherwise than what was
 * sent: the documents have it voted on as it was sent, or have it changed at
 * the meeting as long as that goes no further. Where they say neither, or
 * can't be asked, it is for the chair to rule on.
 */
export const canStillChange = async (site: Site, draft: string): Promise<'as-sent' | 'no-further' | 'ruled'> => {
  const amendment = await ifAtAll(amendmentAt(site, draft))
  if (!amendment?.wordForWord) return 'ruled'
  return amendment.within ? 'no-further' : 'as-sent'
}

/** The words of each draft on an agenda as they are now, by its item: read before the notice goes, as nobody waits for another service while holding the meeting. */
export type Versions = ReadonlyMap<string, OfDraft>
export const versionsAt = async (site: Site, code: string): Promise<Versions> => {
  const drafts = (await wholeMeeting(site.tenant, code))?.items.filter(({ kind, state }) => kind === 'amendment' && state === 'on') ?? []
  return new Map(await Promise.all(drafts.map(async ({ id, draft }) => [id, (await draftNow(site, draft)).sent] as const)))
}

/** Write down with each item what of it the notice has that goes now, or is handed in to go. */
export const keepSent = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>, versions: Versions): Promise<void> => {
  const its = and(eq(items.tenant, tenant), eq(items.meeting, code))
  await tx.update(items).set({ sent: null }).where(its)
  await tx
    .update(items)
    .set({ sent: sql`jsonb_build_object('motion', ${items.motion}, 'filled', ${items.filled}, 'changes', ${items.changes})` })
    .where(and(its, eq(items.kind, 'motion'), eq(items.state, 'on')))
  for (const [id, sent] of versions) await tx.update(items).set({ sent, version: sent.version }).where(and(its, eq(items.id, id), eq(items.state, 'on')))
}

type OnAgenda = Pick<Item, 'id' | 'state' | 'outcome' | 'sent' | 'version'>
/** The drafts on an agenda that read otherwise by now than everybody has them, as far as procedure said. */
export const inOtherWords = <Its extends OnAgenda>(those: readonly Its[]): Its[] =>
  those.filter(({ state, outcome, sent, version }) => {
    const had = sent && 'version' in sent ? (sent.told ?? sent).version : null
    return state === 'on' && outcome === null && version !== null && had !== null && version !== had
  })
/** The same as procedure has them at this moment, for whoever is about to tell everybody. */
export const inOtherWordsNow = async (site: Site, code: string, those: readonly Item[]): Promise<Item[]> => {
  if (!those.some(({ kind, sent }) => kind === 'amendment' && sent)) return []
  const versions = await versionsAt(site, code)
  return inOtherWords(those.map((one) => ({ ...one, version: versions.get(one.id)?.version ?? one.version })))
}
/** Which of these meetings have one. */
export const inOtherWordsAt = async (tenant: string, codes: readonly string[]): Promise<ReadonlySet<string>> => {
  if (codes.length === 0) return new Set()
  const those = await (await db())
    .select({ id: items.id, meeting: items.meeting, state: items.state, outcome: items.outcome, sent: items.sent, version: items.version })
    .from(items)
    .where(and(eq(items.tenant, tenant), inArray(items.meeting, [...codes]), eq(items.kind, 'amendment'), isNotNull(items.sent)))
  return new Set(inOtherWords(those).map(({ meeting }) => meeting))
}

/**
 * Everybody is told of the words that these have now. In time, those are the
 * ones that were sent from then on. Too late for that by the documents, the ones
 * from before still are, unless nobody has to have had them.
 */
export const keepTold = async (tx: Transaction, { tenant, body }: Pick<Meeting, 'tenant' | 'body'>, those: readonly Item[], versions: Versions, { isLate }: { isLate: boolean }): Promise<void> => {
  for (const { id, sent, wordForWord } of those) {
    const now = versions.get(id)
    if (!now || !sent || !('version' in sent)) continue
    const isOnlyTold = isLate && wordForWord !== false && decidesAmendments(body)
    await tx.update(items).set({ sent: isOnlyTold ? { ...sent, told: now } : now }).where(and(eq(items.tenant, tenant), eq(items.id, id)))
  }
}

const looking = lookingFor('drafts')
/** The drafts on the agendas of meetings to come that nothing was decided about yet. */
const TO_DECIDE = and(inArray(meetings.state, [...TO_COME]), eq(items.kind, 'amendment'), isNotNull(items.draft), inArray(items.state, ['on', 'asked', 'waits']), isNull(items.outcome))
const itsMeeting = and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting))
/**
 * What the drafts on the agendas of these meetings are by now, for whoever looks
 * next: which words they have, where everybody was sent some, and what a vote on
 * them is held to. That changes for days after one is up for review, until
 * everybody has been told of it. Nobody waits for it, but where it `isNow` that
 * it has to be right. Where procedure doesn't answer it is as it was.
 */
export const lookAtDrafts = async (site: Site, codes: readonly string[], { isNow = false, patienceMs }: { isNow?: boolean; patienceMs?: number } = {}): Promise<void> => {
  const { tenant } = site
  const those = isNow ? codes : codes.filter((code) => looking.isTime(`${tenant} ${code}`))
  if (those.length === 0) return
  const database = await db()
  const drafts = await database
    .select({ id: items.id, draft: items.draft, version: items.version, wordForWord: items.wordForWord, heldTo: items.heldTo, sent: items.sent })
    .from(items)
    .innerJoin(meetings, itsMeeting)
    .where(and(eq(items.tenant, tenant), inArray(items.meeting, [...those]), TO_DECIDE))
  if (drafts.length === 0) return
  const there = new Map((await ifAtAll(amendmentsOf(site, { patienceMs })))?.map((one) => [one.draft, one]))
  for (const { id, draft, sent, ...was } of drafts) {
    const now = there.get(draft!)
    if (!now) continue
    const is = { version: (sent && now.version) || was.version, wordForWord: now.wordForWord ?? was.wordForWord, heldTo: heldToOf(now) ?? was.heldTo }
    if (!isSame(is, was)) await database.update(items).set(is).where(and(eq(items.tenant, tenant), eq(items.id, id)))
  }
}
/** The meetings to come that have one, by whose they are: for the schedule, as nobody may come by before one of them is opened. */
export const withDrafts = async (): Promise<ReadonlyMap<string, string[]>> => {
  const all = await (await db()).selectDistinct({ tenant: items.tenant, code: items.meeting }).from(items).innerJoin(meetings, itsMeeting).where(TO_DECIDE)
  const those = new Map<string, string[]>()
  for (const { tenant, code } of all) those.set(tenant, [...(those.get(tenant) ?? []), code])
  return those
}
