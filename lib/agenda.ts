import { randomUUID } from 'node:crypto'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { decidesAmendments } from './amendments.ts'
import { atTheEnd, putAfter, type Placed } from './agenda-order.ts'
import { electionFrom, planElections, replanned } from './ballots/planning.ts'
import { mustBeTheirs } from './ballots/whose.ts'
import type { Filled } from './blanks.ts'
import { endedWith, onTheTable, takenUp } from './carry-over.ts'
import type { Did } from './changes.ts'
import { db, type Transaction } from './db.ts'
import type { Tie } from './decisions/kinds.ts'
import { isOfBylaws, tiesOf } from './decisions/ties.ts'
import { waitFor, writeTo } from './emails.ts'
import { DOCUMENTS, endingOf, LARGEST_FILE, MOST_FILES, PHOTOS, refusedByName } from './file-kinds.ts'
import { fileKey, isLocked, keep, keptAt, letGoOf, photoFrom } from './files.ts'
import { isId } from './ids.ts'
import type { Approval, Effect, ItemKind, Reported, WorkFor } from './kinds.ts'
import type { HeldTo } from './matters.ts'
import { heldIn } from './live/holding.ts'
import { asItMust } from './live/needs.ts'
import { agendaOf, changeMeeting, copyFiles, NotDone, type File, type Item, type Meeting } from './meetings.ts'
import { everFrom } from './origins.ts'
import { isAgendaOpen, isByYear, keeps, may, reportsOn, seesItem, type Who } from './rights.ts'
import { attendees, elections, files, items, meetings, motions, sections } from './schema.ts'
import { placeFor } from './section-names.ts'
import { askApprovals, hasToWait, lookSoon } from './referrals/approving.ts'
import { isAskedAbout } from './referrals/asked.ts'
import { alsoSaid } from './referrals/reporting.ts'
import { isSame } from './same.ts'
import type { Site } from './site.ts'
import { wallAt } from './times.ts'
import { endOf } from './waiting-notice.ts'
import { wasAsked } from './year/asking.ts'
import type { Off } from './year/kinds.ts'

/** What is on a meeting's agenda, and in which order: each a change to the meeting, made through `changeMeeting`. */

/** What somebody writes of an item. */
export interface Written {
  kind: ItemKind
  title: string | null
  /** In their own words; null where it is `filled`. */
  motion: string | null
  /** From a template, with what is in its blanks. */
  filled?: Filled | null
  about: string | null
  /** By name, where it is somebody with no account. */
  moverName: string | null
  mover: string | null
  reporter: string | null
  report: string | null
  draft: string | null
  minutes: number | null
  effect: Effect | null
  /** The meeting whose minutes it is about. */
  minutesOf?: string | null
  /** What is to come of a motion in their own words. */
  changes?: Tie[] | null
  /** What goes to committees by it, for them to do. */
  work?: WorkFor[] | null
  /** Of a draft, as procedure has it: whose approval it takes, whether everybody has to have its words before the meeting, and what a vote on it is held to. */
  approvals?: Approval[] | null
  wordForWord?: boolean | null
  heldTo?: HeldTo | null
}

/** A change to the documents, an election, work for committees, and what else an item changes are for whoever keeps the meeting to put on it. */
const isForKeepers = ({ kind, effect, draft, work }: Partial<Written>): boolean => kind === 'amendment' || kind === 'election' || kind === 'minutes' || Boolean(effect) || Boolean(draft) || Boolean(work)

const itsSections = (tenant: string, code: string) => and(eq(sections.tenant, tenant), eq(sections.meeting, code))
const itsItems = (tenant: string, code: string) => and(eq(items.tenant, tenant), eq(items.meeting, code))

/** All there is on an agenda, by where it is. */
export const lineOf = async (tx: Transaction, tenant: string, code: string) => ({
  sections: await tx.select({ id: sections.id, position: sections.position, name: sections.name }).from(sections).where(itsSections(tenant, code)),
  items: await tx.select({ id: items.id, position: items.position, isLast: sql<boolean>`${items.work} is not null or coalesce(${items.year}->>'as' = 'minutes', false)` }).from(items).where(itsItems(tenant, code)),
})

/** Write down where each of these is now. */
export const place = async (tx: Transaction, tenant: string, moved: readonly Placed[]) => {
  for (const { id, position } of moved) {
    await tx.update(sections).set({ position }).where(and(eq(sections.tenant, tenant), eq(sections.id, id)))
    await tx.update(items).set({ position }).where(and(eq(items.tenant, tenant), eq(items.id, id)))
  }
}

/** What something on it is called where a change is written down. */
export const named = ({ title, kind, reporter }: Pick<Item, 'title' | 'kind' | 'reporter'>) => ({ title, kind, reporter })

/** Whose it is to say who does what is asked before anything is written down. */
const isTheirsAt = async (site: Site, code: string, effect: Effect | null | undefined): Promise<void> => {
  if (!effect) return
  const [meeting] = await (await db()).select({ body: meetings.body }).from(meetings).where(and(eq(meetings.tenant, site.tenant), eq(meetings.code, code)))
  if (meeting) await mustBeTheirs(site, meeting.body, effect)
}

/** Several who ask within minutes are one email to whoever keeps the meeting. */
const GATHERED_MS = 10 * 60 * 1000

const tellKeepers = async (tx: Transaction, tenant: string, { code, chair, secretary }: Meeting, by: string) => {
  const told = await waitFor(tx, tenant, 'items-asked', code)
  const keepers = [...new Set([chair, secretary])].filter((sub) => sub !== null && sub !== by && !told.includes(sub)) as string[]
  const since = new Date().toISOString()
  await writeTo(tx, tenant, keepers.map((sub) => ({ sub, at: new Date(Date.now() + GATHERED_MS), about: { what: 'items-asked', code, since } })))
}

/**
 * Put something on the agenda, or have it wait for the meeting where that is
 * closed: give back its id. Nobody is promised a place on it.
 */
export const addItem = async (site: Site, code: string, who: Who, written: Written): Promise<{ id: string; waits: boolean }> => {
  const { tenant } = site
  const id = randomUUID()
  let waits = false
  let takenBack: string[] = []
  await isTheirsAt(site, code, written.effect)
  await changeMeeting(site, code, who, 'ask', {}, async (tx, { meeting, timeZone }) => {
    if (isForKeepers(written) && !keeps(who, meeting)) throw new NotDone('not-yours')
    const line = await lineOf(tx, tenant, code)
    const whole = [...line.sections, ...line.items]
    const after = placeFor(written.kind, line.sections, line.items)
    const moved = (after !== undefined && putAfter(whole, id, after)) || [{ id, position: atTheEnd(whole) }]
    waits = !isAgendaOpen(meeting, new Date())
    const isToApprove = hasToWait(meeting, written.approvals, new Date())
    await tx.insert(items).values({ tenant, meeting: code, id, position: moved.find((one) => one.id === id)!.position, ...written, bylaws: isOfBylaws(tiesOf(written)), askedBy: who.sub, state: waits ? 'asked' : isToApprove ? 'waits' : 'on' })
    await planElections(tx, [{ tenant, meeting: code, id, ...written }])
    if (moved.length > 1) await place(tx, tenant, moved)
    if (written.approvals && decidesAmendments(meeting.body)) takenBack = await askApprovals(tx, meeting, { id, approvals: written.approvals }, who.sub, timeZone)
    await tellKeepers(tx, tenant, meeting, who.sub)
    return { what: 'item-added', detail: named(written) }
  })
  for (const one of takenBack) await endOf(site, one)
  return { id, waits }
}

/** Change what one says. `off` is what of the year's somebody took off of it. */
export const changeItem = async (site: Site, code: string, who: Who, item: string, written: Partial<Written>, off: readonly Off[] = []): Promise<void> => {
  await isTheirsAt(site, code, written.effect)
  await changeMeeting(site, code, who, 'change-item', { item }, async (tx, { item: was, meeting }) => {
    if (isForKeepers(written) && !keeps(who, meeting)) throw new NotDone('not-yours')
    const now = { ...was!, ...written }
    if (off.length === 0 && (Object.keys(written) as (keyof Written)[]).every((which) => isSame(was![which], now[which]))) return undefined
    const itsYear = off.length > 0 ? { year: { ...(was!.year ?? { routine: '', line: 'work', months: [], as: 'task' as const }), off: [...(was!.year?.off ?? []), ...off] } } : {}
    // What it is tied to can take the notice and the vote of the bylaws, or do so no more.
    const [before, after] = [isOfBylaws(tiesOf(was!)), isOfBylaws(tiesOf(now))]
    await tx.update(items).set({ ...written, ...itsYear, ...(before === after ? {} : { bylaws: after }) }).where(and(eq(items.tenant, site.tenant), eq(items.id, item)))
    const planned = electionFrom(now)
    if (planned) await tx.update(elections).set(replanned(planned)).where(and(eq(elections.tenant, site.tenant), eq(elections.id, item)))
    return { what: 'item-changed', detail: named(now) }
  })
}

/** Fill in what was left open of a motion. `fill` is given it as it is by now, and the committee they speak for where it was sent to one that they head. */
export const fillItem = async (site: Site, code: string, who: Who, item: string, fill: (filled: Filled, says: string | null) => Filled): Promise<void> =>
  changeMeeting(site, code, who, 'fill', { item }, async (tx, { item: was }) => {
    if (!was!.filled) throw new NotDone('wrong')
    const now = fill(was!.filled, reportsOn(who, was!) ? was!.fromCommittee : null)
    const which = now.blanks.filter((blank, nth) => !isSame(blank.is, was!.filled!.blanks[nth].is)).map(({ name }) => name)
    if (which.length === 0) return undefined
    await tx.update(items).set({ filled: now }).where(and(eq(items.tenant, site.tenant), eq(items.id, item)))
    return { what: 'item-filled', detail: { ...named(was!), which } }
  })

/** Write what the committee found out that the last meeting sent it to, and what it would have them do: `report` is Markdown, and null for nothing. */
export const reportOn = async (site: Site, code: string, who: Who, item: string, { report, recommends }: Pick<Reported, 'report' | 'recommends'>): Promise<void> =>
  changeMeeting(site, code, who, 'report', { item }, async (tx, { item: was }) => {
    // One that is a report by itself is written as any other.
    if (was!.kind === 'report') throw new NotDone('wrong')
    if (was!.report === report && isSame(was!.recommends, recommends)) return undefined
    await tx.update(items).set({ report, recommends }).where(and(eq(items.tenant, site.tenant), eq(items.id, item)))
    await alsoSaid(tx, was!, { report, recommends }, who.sub)
    return { what: 'item-changed', detail: named(was!) }
  })

export interface Ordering {
  mayOrder: boolean | null | undefined
}

/** Put a section or an item after another, or first with null. */
export const moveLine = async (site: Site, code: string, who: Who, { id, after }: { id: string; after: string | null }, ordering: Ordering): Promise<void> =>
  changeMeeting(site, code, who, 'order', ordering, async (tx) => {
    const { tenant } = site
    const line = await lineOf(tx, tenant, code)
    const whole = [...line.sections, ...line.items]
    const moved = whole.some((one) => one.id === id) ? putAfter(whole, id, after) : undefined
    if (!moved) throw new NotDone('gone')
    await place(tx, tenant, moved)
    const section = line.sections.find((one) => one.id === id)
    if (section) return { what: 'section-moved', detail: { name: section.name } }
    const [item] = await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.id, id)))
    return { what: 'item-moved', detail: named(item) }
  })

/** Leave something off the agenda, and say why to whoever asked for it. */
export const setAside = async (site: Site, code: string, who: Who, item: string, note: string | null, ordering: Ordering): Promise<void> =>
  changeMeeting(site, code, who, 'order', { item, ...ordering }, async (tx, { item: was }) => {
    if (was!.state !== 'on' && was!.state !== 'asked' && was!.state !== 'waits') return undefined
    await tx.update(items).set({ state: 'aside', asideNote: note, goneByItself: false }).where(and(eq(items.tenant, site.tenant), eq(items.id, item)))
    await lookSoon(tx, was!)
    // One that was carried over was asked for by nobody. Of what the year brings whoever was told to write it hears, and nobody else.
    const askers = was!.fromItem !== null ? [] : isByYear(was!) ? (wasAsked(was!) ? was!.year!.whom! : []) : [was!.askedBy]
    await writeTo(tx, site.tenant, askers.filter((sub) => sub !== who.sub).map((sub) => ({ sub, about: { what: 'item-set-aside', code, item } })))
    return { what: 'item-set-aside', detail: named(was!) }
  })

/** Have it on the agenda after all; or waiting for the meeting, where it came after everybody was told. */
export const putBack = async (site: Site, code: string, who: Who, item: string, ordering: Ordering): Promise<void> => {
  let takenBack: string[] = []
  await changeMeeting(site, code, who, 'order', { item, ...ordering }, async (tx, { item: was, meeting, timeZone }) => {
    if (was!.state !== 'aside') return undefined
    const closed = meeting.agendaClosesAt ?? meeting.noticedAt
    const state = closed !== null && was!.askedAt > closed ? 'asked' : hasToWait(meeting, was!.approvals, new Date()) ? 'waits' : 'on'
    await tx.update(items).set({ state, asideNote: null, goneByItself: false }).where(and(eq(items.tenant, site.tenant), eq(items.id, item)))
    if (was!.approvals) takenBack = await askApprovals(tx, meeting, was!, who.sub, timeZone)
    return { what: 'item-put-back', detail: named(was!) }
  })
  for (const one of takenBack) await endOf(site, one)
}

/** Whoever asked for it would rather not any more. */
export const takeBack = async (site: Site, code: string, who: Who, item: string): Promise<void> =>
  changeMeeting(site, code, who, 'take-back', { item }, async (tx, { item: was }) => {
    await tx.update(items).set({ state: 'withdrawn' }).where(and(eq(items.tenant, site.tenant), eq(items.id, item)))
    await lookSoon(tx, was!)
    return { what: 'item-taken-back', detail: named(was!) }
  })

/** Take up what the last meeting laid on the table; or what it left undone, where that was so long ago that it has to be moved again. */
export const takeUp = async (site: Site, code: string, who: Who, tabled: string, ordering: Ordering): Promise<void> =>
  changeMeeting(site, code, who, 'order', ordering, async (tx, { meeting, timeZone }) => {
    const { tenant } = site
    const [before] = meeting.previous ? await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, meeting.previous))) : []
    const last = before && (await agendaOf(tx, tenant, before))
    const { day } = wallAt(meeting.startsAt, timeZone)
    const was = [...onTheTable(last, [], day), ...endedWith(last, day)].find(({ id }) => id === tabled)
    if (!was) throw new NotDone('gone')
    const there = await tx.select({ fromItem: items.fromItem }).from(items).where(itsItems(tenant, code))
    if ((await everFrom(tx, tenant, there)).includes(tabled)) return undefined
    const line = await lineOf(tx, tenant, code)
    const [{ id }] = await tx
      .insert(items)
      .values({ tenant, meeting: code, position: atTheEnd([...line.sections, ...line.items]), ...takenUp(was), fromItem: tabled, fromOutcome: was.outcome, askedBy: was.mover ?? who.sub })
      .returning({ id: items.id })
    await planElections(tx, [{ tenant, meeting: code, id, ...takenUp(was) }])
    await copyFiles(tx, tenant, tabled, id)
    return { what: 'item-added', detail: named(was) }
  })

export const addSection = async (site: Site, code: string, who: Who, name: string, ordering: Ordering): Promise<void> =>
  changeMeeting(site, code, who, 'order', ordering, async (tx) => {
    const line = await lineOf(tx, site.tenant, code)
    if (line.sections.some((one) => one.name === name)) return undefined
    await tx.insert(sections).values({ tenant: site.tenant, meeting: code, name, position: atTheEnd([...line.sections, ...line.items]) })
    return { what: 'section-added', detail: { name } }
  })

const changeSection = (site: Site, code: string, who: Who, id: string, ordering: Ordering, change: (tx: Transaction, was: string) => Promise<Did | undefined>) =>
  changeMeeting(site, code, who, 'order', ordering, async (tx) => {
    const [was] = await tx.select({ name: sections.name }).from(sections).where(and(itsSections(site.tenant, code), eq(sections.id, id)))
    if (!was) throw new NotDone('gone')
    return change(tx, was.name)
  })
const thisSection = (tenant: string, id: string) => and(eq(sections.tenant, tenant), eq(sections.id, id))

export const renameSection = async (site: Site, code: string, who: Who, id: string, name: string, ordering: Ordering): Promise<void> =>
  changeSection(site, code, who, id, ordering, async (tx, was) => {
    if (was === name) return undefined
    await tx.update(sections).set({ name }).where(thisSection(site.tenant, id))
    return { what: 'section-renamed', detail: { name } }
  })

/** Take its header away: what was under it is under the one before. */
export const removeSection = async (site: Site, code: string, who: Who, id: string, ordering: Ordering): Promise<void> =>
  changeSection(site, code, who, id, ordering, async (tx, name) => {
    await tx.delete(sections).where(thisSection(site.tenant, id))
    return { what: 'section-removed', detail: { name } }
  })

/*
 * What is read beside an item. It is in the store before there is a row for
 * it, and goes from there after the last row that has it is gone: a file with
 * no row is of no harm, and a row with no file would be.
 */

/** Why a file was not taken: `words` and `table` are what only some can open, and anybody who has one can save as a PDF. */
export type NotTaken = 'too-large' | 'words' | 'table' | 'unknown' | 'too-many'
export class FileNotTaken extends Error {
  readonly why: NotTaken
  constructor(why: NotTaken) {
    super(`The file was not taken: ${why}`)
    this.name = 'FileNotTaken'
    this.why = why
  }
}

const startsWith = (bytes: Uint8Array, words: string) => Buffer.from(bytes.subarray(0, words.length)).toString('latin1') === words

type Kept = Pick<File, 'kind' | 'type' | 'locked' | 'width' | 'height'> & { content: Uint8Array }
/** What is kept of it: a photo written anew, and a document as it is, if it is what it is called. */
const keptFrom = async (name: string, bytes: Uint8Array): Promise<Kept> => {
  const why = refusedByName(name)
  if (why) throw new FileNotTaken(why)
  const ending = endingOf(name)
  if (PHOTOS.includes(ending)) {
    const { content, type, width, height } = await photoFrom(bytes).catch(() => {
      throw new FileNotTaken('unknown')
    })
    return { kind: 'photo', type, locked: false, width, height, content }
  }
  if (!startsWith(bytes, '%PDF-')) throw new FileNotTaken('unknown')
  return { kind: 'document', type: DOCUMENTS[ending], locked: isLocked(bytes), width: null, height: null, content: bytes }
}

/** What a file is called, on one line and with no folder in it: it goes into an email by that. */
const calledIn = (name: string) =>
  name
    .normalize('NFC')
    .replace(/[\s\p{Cc}/\\]+/gu, ' ')
    .trim()
    .slice(-200)

const itemWithMeeting = async (tenant: string, item: string) =>
  (
    await (await db())
      .select({ meeting: items.meeting, state: meetings.state })
      .from(items)
      .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
      .where(and(eq(items.tenant, tenant), eq(items.id, item)))
  )[0]

/** Put a file beside an item, or the document that goes with a motion, which is a blank of it that is filled in. Throws `FileNotTaken`, or as `changeMeeting` does. */
export const addFile = async (site: Site, who: Who, item: string, { name: called, bytes, isDocument = false }: { name: string; bytes: Uint8Array; isDocument?: boolean }): Promise<{ code: string }> => {
  const { tenant } = site
  const name = calledIn(called)
  const of = await itemWithMeeting(tenant, item)
  if (!of) throw new NotDone('gone')
  if (bytes.length > LARGEST_FILE) throw new FileNotTaken('too-large')
  const { content, ...kept } = await keptFrom(name, bytes)
  const id = randomUUID()
  const key = fileKey(tenant, item, id)
  await keep(key, content, kept.type)
  try {
    // While it is held it is for whoever keeps it, who was handed it there.
    const action = of.state === 'gathering' || of.state === 'inSession' ? 'keep' : isDocument ? 'fill' : 'add-files'
    await changeMeeting(site, of.meeting, who, action, { item }, async (tx, { item: was, meeting }) => {
      const { filled } = was!
      if (isDocument && !filled?.document) throw new NotDone('wrong')
      if (isDocument) asItMust(await heldIn(tx, meeting), 'add-document', item)
      const [{ many, last }] = await tx
        .select({ many: sql<number>`count(*)::int`, last: sql<number>`coalesce(max(${files.position}), 0)::int` })
        .from(files)
        .where(and(eq(files.tenant, tenant), eq(files.item, item)))
      if (many >= MOST_FILES) throw new FileNotTaken('too-many')
      await tx.insert(files).values({ tenant, id, item, name, size: content.length, position: last + 1, key, addedBy: who.sub, ...kept })
      if (isDocument) await tx.update(items).set({ filled: { ...filled!, document: { ...filled!.document!, file: id } } }).where(and(eq(items.tenant, tenant), eq(items.id, item)))
      // A motion that is before the meeting has blanks of its own by then, and this is one.
      const before = isDocument ? await tx.select({ id: motions.id, filled: motions.filled }).from(motions).where(and(eq(motions.tenant, tenant), eq(motions.item, item), eq(motions.isItems, true), inArray(motions.state, ['pending', 'voting']))) : []
      for (const one of before) if (one.filled?.document) await tx.update(motions).set({ filled: { ...one.filled, document: { ...one.filled.document, file: id } } }).where(and(eq(motions.tenant, tenant), eq(motions.id, one.id)))
      return { what: 'file-added', detail: { name } }
    })
  } catch (error) {
    await letGoOf([key])
    throw error
  }
  return { code: of.meeting }
}

/** What a committee was sent has files that others put there: those stay. */
const isTheirs = (who: Who, { addedBy }: Pick<File, 'addedBy'>, { meeting, item }: { meeting: Meeting; item?: Item }): boolean => addedBy === who.sub || may('change-item', who, meeting, { item })

const thisFile = (tenant: string, id: string) => and(eq(files.tenant, tenant), eq(files.id, id))

/** What is on a photo, and what is under it. */
export const describeFile = async (site: Site, code: string, who: Who, { item, id, caption, alt }: { item: string; id: string; caption: string | null; alt: string | null }): Promise<void> =>
  changeMeeting(site, code, who, 'add-files', { item }, async (tx, its) => {
    const which = and(thisFile(site.tenant, id), eq(files.item, item))
    const [was] = await tx.select().from(files).where(which)
    if (!was) throw new NotDone('gone')
    if (!isTheirs(who, was, its)) throw new NotDone('not-yours')
    if (was.caption === caption && was.alt === alt) return undefined
    await tx.update(files).set({ caption, alt }).where(which)
    return { what: 'file-described', detail: { name: was.name } }
  })

export const removeFile = async (site: Site, code: string, who: Who, { item, id }: { item: string; id: string }): Promise<void> => {
  let key: string | undefined
  await changeMeeting(site, code, who, 'add-files', { item }, async (tx, { item: was, meeting }) => {
    const [gone] = await tx.delete(files).where(and(thisFile(site.tenant, id), eq(files.item, item))).returning({ key: files.key, name: files.name, addedBy: files.addedBy })
    if (!gone) return undefined
    if (!isTheirs(who, gone, { meeting, item: was })) throw new NotDone('not-yours')
    const { filled } = was!
    // The document of a motion is open again without it.
    if (filled?.document?.file === id) await tx.update(items).set({ filled: { ...filled, document: { ...filled.document, file: null } } }).where(and(eq(items.tenant, site.tenant), eq(items.id, item)))
    const others = await tx.select({ id: files.id }).from(files).where(and(eq(files.tenant, site.tenant), eq(files.key, gone.key))).limit(1)
    if (others.length === 0) key = gone.key
    return { what: 'file-removed', detail: { name: gone.name } }
  })
  if (key) await letGoOf([key])
}

/** A file for somebody who may see the meeting it is for; undefined for anybody else, as for one that is not there. */
export const openFile = async (site: Site, who: Who, id: string): Promise<{ file: File; content: Buffer } | undefined> => {
  if (!isId(id)) return undefined
  const [found] = await (await db())
    .select({ file: files, item: items, meeting: meetings, expected: attendees.id })
    .from(files)
    .innerJoin(items, and(eq(items.tenant, files.tenant), eq(items.id, files.item)))
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .leftJoin(attendees, and(eq(attendees.tenant, meetings.tenant), eq(attendees.meeting, meetings.code), eq(attendees.account, who.sub)))
    .where(thisFile(site.tenant, id))
  if (!found || !((may('see', who, found.meeting, { isExpected: found.expected !== null }) && seesItem(who, found.meeting, found.item)) || (await isAskedAbout(site.tenant, who, found.item.id)))) return undefined
  return { file: found.file, content: await keptAt(found.file.key) }
}
