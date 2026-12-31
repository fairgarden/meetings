import { createHash, randomUUID } from 'node:crypto'
import { and, asc, eq, exists, gt, inArray, isNotNull, isNull, lte, ne, not, sql, type SQL } from 'drizzle-orm'
import { amendmentAt } from '../amendments.ts'
import { CouldNotAsk, SaidNo } from '../asking.ts'
import { isAmong, isSameBody, MEMBERSHIP } from '../bodies.ts'
import type { ChangeDetails } from '../changes.ts'
import { db, type Transaction } from '../db.ts'
import { takeBackEmails } from '../emails.ts'
import { fileKey, keep, keptAt } from '../files.ts'
import { itemInWords, namesAt, type Around } from '../in-words.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import type { Held } from '../live/held.ts'
import { withWhatCame, type Correction } from '../live/kinds.ts'
import { heldAt, heldIn, hold } from '../live/holding.ts'
import { logError } from '../log.ts'
import { callOff, isReady, mailLater, sendMailings } from '../mailings.ts'
import { datesOf, timeZoneOf, wholeMeeting, type Meeting, type WholeMeeting } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { NoPrinterError } from '../pdf.ts'
import { keeps, may, type Who } from '../rights.ts'
import { changes as changesMade, editions, files, items, meetings, minutes } from '../schema.ts'
import { serviceUrl } from '../services.ts'
import type { Site } from '../site.ts'
import { wallAt } from '../times.ts'
import { isApproved } from './approving.ts'
import { digestOf, minutesOf, piecesOf, wasThere, type AroundMinutes } from './drafting.ts'
import { minutesRules } from './due.ts'
import { settledRights } from './in-record.ts'
import type { Approved, Changes, ChangedText, Minutes, Right, RightAs } from './kinds.ts'
import { aboutOf, notBeingApproved, noteSince, takenSince } from './since-sent.ts'

/**
 * The minutes of a meeting from when it is over until they are approved, and
 * after that for good. There is a draft at once, made from what was written
 * down; two people say that it is right; everybody is sent it, as an edition
 * that never changes; and the next meeting approves it, which is the last.
 */

export type Edition = typeof editions.$inferSelect
export type Kept = typeof minutes.$inferSelect

/** The minutes as they would be if they were sent now, with all they are made from. */
export interface DraftNow {
  held: Held
  whole: WholeMeeting
  minutes: Minutes
  digest: string
  /** Everything that was on the agenda, also what the minutes have nothing of. */
  pieces: Minutes['parts']
}

const ofMeeting = (table: typeof editions | typeof minutes, tenant: string, meeting: string) => and(eq(table.tenant, tenant), eq(table.meeting, meeting))

/** What each motion of a meeting was about, and each thing on its agenda, by its title: for what was put right about it at another. */
export const titlesAt = async (tenant: string, code: string): Promise<[string, string][]> => {
  const [held, whole] = await Promise.all([heldAt(tenant, code), wholeMeeting(tenant, code)])
  if (!held || !whole) return []
  const around: Around = { locale: DEFAULT_LANGUAGE, timeZone: whole.timeZone, dates: await datesOf(tenant, held.items.map(({ minutesOf: of }) => of)), names: namesAt(held.attendees), body: held.meeting.body }
  const titleOf = async (on: Held['items'][number]) => (await itemInWords(on, around)).title
  return Promise.all([
    ...held.motions.flatMap(({ id, item, title }) => {
      const on = held.items.find((one) => one.id === item)
      return on || title ? [(async (): Promise<[string, string]> => [id, on ? await titleOf(on) : title!])()] : []
    }),
    ...held.items.map(async (on): Promise<[string, string]> => [on.id, await titleOf(on)]),
  ])
}
/** The same for everything that was put right at one. */
export const titlesFor = async (tenant: string, corrected: readonly Pick<Held['items'][number], 'minutesOf' | 'corrections'>[]): Promise<Map<string, string>> => {
  const codes = new Set(corrected.flatMap(({ minutesOf: of, corrections }) => (of && corrections.some(({ about }) => about !== null) ? [of] : [])))
  return new Map((await Promise.all([...codes].map((code) => titlesAt(tenant, code)))).flat())
}

/** The next one of the same body that is still to be held: it approves them. One that is about its purpose alone doesn't. `by` is until when it was on the calendar. */
export const nextAfter = async (tenant: string, { body, startsAt }: Pick<Meeting, 'body' | 'startsAt'>, by?: Date): Promise<Meeting | undefined> => {
  const later = await (await db())
    .select()
    .from(meetings)
    .where(and(eq(meetings.tenant, tenant), gt(meetings.startsAt, startsAt), ne(meetings.state, 'cancelled'), ne(meetings.kind, 'special'), ...(by ? [lte(meetings.createdAt, by)] : [])))
    .orderBy(asc(meetings.startsAt))
    .limit(300)
  return later.find((one) => isSameBody(one.body, body))
}

const aroundIt = async (site: Site, held: Held, { files: all, timeZone }: Pick<WholeMeeting, 'files' | 'timeZone'>): Promise<AroundMinutes> => {
  const { tenant } = site
  const { meeting, items: its } = held
  const [{ listNames }, dates, next, titles] = await Promise.all([
    minutesRules(site),
    datesOf(tenant, its.map(({ minutesOf: of }) => of)),
    // One that was scheduled since was not said there.
    meeting.adjournedAt ? nextAfter(tenant, meeting, meeting.adjournedAt) : undefined,
    titlesFor(tenant, its),
  ])
  return { timeZone, dates, files: all, listNames, next: next ? { startsAt: next.startsAt, place: next.place } : null, titles }
}

/** Undefined where the meeting is not over, or there is none. */
export const draftOf = async (site: Site, code: string): Promise<DraftNow | undefined> => {
  const [held, whole] = await Promise.all([heldAt(site.tenant, code), wholeMeeting(site.tenant, code)])
  if (!held || !whole || held.meeting.state !== 'adjourned') return undefined
  const around = await aroundIt(site, held, whole)
  const made = minutesOf(held, around)
  return { held, whole, minutes: made, digest: digestOf(made), pieces: piecesOf(held, around) }
}

/** What each change to the documents in them says. One that procedure doesn't have, or not for us, is null; and where it could not be asked, so is each `atAll`. */
export const changesIn = async (site: Site, { parts }: Pick<Minutes, 'parts'>, { atAll = false }: { /** Go on without what can't be had just now. */ atAll?: boolean } = {}): Promise<Changes> =>
  Object.fromEntries(
    await Promise.all(
      parts.flatMap(({ entries }) =>
        entries.flatMap(({ change }) =>
          change
            ? [
                (async (): Promise<[string, readonly ChangedText[] | null]> => {
                  try {
                    return [change.draft, (await amendmentAt(site, change.draft)).texts.map(({ title, before, after }) => ({ title, before, after }))]
                  } catch (error) {
                    if (error instanceof SaidNo || (atAll && error instanceof CouldNotAsk)) return [change.draft, null]
                    throw error
                  }
                })(),
              ]
            : []
        )
      )
    )
  )

/** What there is besides: who said that they are right, and whether they are approved. */
export const keptOf = async (tenant: string, code: string): Promise<Kept | undefined> => (await (await db()).select().from(minutes).where(ofMeeting(minutes, tenant, code)))[0]
/** Each as it was sent, the first first. */
export const draftsSent = async (tenant: string, code: string): Promise<Edition[]> =>
  (await db()).select().from(editions).where(and(ofMeeting(editions, tenant, code), eq(editions.kind, 'draft'))).orderBy(asc(editions.nth))

/** Whether everybody has the minutes as they are written down by now: `other` where something was changed since, `never` where no draft went. Undefined where there is nothing to say of that. */
export const wasSentAsItIs = async (site: Site, code: string): Promise<'same' | 'other' | 'never' | undefined> => {
  const [draft, drafts, kept] = await Promise.all([draftOf(site, code), draftsSent(site.tenant, code), keptOf(site.tenant, code)])
  if (!draft || kept?.approvedAt) return undefined
  const last = drafts.at(-1)
  // That the next meeting is on another day by now is nothing that this one had wrong.
  const bare = (minutes: Minutes) => digestOf({ ...minutes, next: null })
  return !last ? 'never' : bare(last.minutes) === bare(draft.minutes) ? 'same' : 'other'
}

/** The meetings whose minutes somebody writes and nobody was sent, the oldest first. One that nobody held has none. */
export const withoutMinutes = async (tenant: string, who: Who): Promise<Meeting[]> => {
  const database = await db()
  const isThere = (table: typeof editions | typeof minutes, more?: SQL) => exists(database.select({ one: sql`1` }).from(table).where(and(eq(table.tenant, meetings.tenant), eq(table.meeting, meetings.code), more)))
  const those = await database
    .select()
    .from(meetings)
    .where(and(eq(meetings.tenant, tenant), eq(meetings.state, 'adjourned'), not(isThere(editions)), not(isThere(minutes, isNotNull(minutes.approvedAt)))))
    .orderBy(asc(meetings.startsAt))
  return those.filter((one) => keeps(who, one))
}

/*
 * Two people say that they are right, each for themselves.
 */

/** For which of the two somebody can say it: whoever ran the meeting or kept its minutes, for that; else whoever does so for the body; else an officer who was there, for one who can't. On a board or a committee anybody who was there can. */
export const rightsOf = (who: Who, { meeting, attendees }: Pick<Held, 'meeting' | 'attendees'>): RightAs[] => {
  const { sub, seats } = who
  const own: RightAs[] = [...(sub === meeting.chair ? (['chair'] as const) : []), ...(sub === meeting.secretary ? (['secretary'] as const) : [])]
  if (own.length > 0) return own
  const seated: RightAs[] = [...(isAmong(seats.chairs, meeting.body) ? (['chair'] as const) : []), ...(isAmong(seats.keepsMinutes, meeting.body) ? (['secretary'] as const) : [])]
  if (seated.length > 0) return seated
  const mine = attendees.find(({ account }) => account === sub)
  return mine && wasThere(mine) && (seats.officer || (meeting.body !== MEMBERSHIP && mine.votes)) ? ['chair', 'secretary'] : []
}

/** Whether the draft is for them before it is sent. */
export const readsDraft = (who: Who, held: Pick<Held, 'meeting' | 'attendees'>): boolean => keeps(who, held.meeting) || rightsOf(who, held).length > 0

/** Who has said it of the minutes as they are now. */
export type RightNow = Record<RightAs, Right | null>
export const rightNow = (kept: Pick<Kept, 'chair' | 'secretary'> | undefined, digest: string): RightNow => {
  const of = (as: RightAs) => (kept?.[as]?.digest === digest ? kept[as] : null)
  return { chair: of('chair'), secretary: of('secretary') }
}
/** Which of them somebody can say now: one that nobody has, and never both. */
export const canSay = (who: Who, held: Pick<Held, 'meeting' | 'attendees'>, right: RightNow): RightAs[] => {
  const has = [right.chair, right.secretary].some((one) => one?.account === who.sub)
  return has ? [] : rightsOf(who, held).filter((as) => right[as] === null)
}

/** Whether the other of the two has said it, and only theirs is missing. */
export const waitsForTheirs = async (site: Site, code: string, who: Who): Promise<boolean> => {
  const kept = await keptOf(site.tenant, code)
  if (!kept?.chair && !kept?.secretary) return false
  const draft = await draftOf(site, code)
  if (!draft) return false
  const right = rightNow(kept, draft.digest)
  return (right.chair !== null) !== (right.secretary !== null) && canSay(who, draft.held, right).length > 0
}

/** The meeting's own row and that of its minutes, held for as long as something is done with them. */
const locked = async (tx: Transaction, tenant: string, code: string): Promise<{ meeting: Meeting; kept: Kept }> => {
  const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
  if (!meeting) throw new NotDone('gone')
  if (meeting.state !== 'adjourned') throw new NotDone('too-early')
  if (await isApproved(tx, tenant, code)) throw new NotDone('minutes-approved')
  await tx.insert(minutes).values({ tenant, meeting: code }).onConflictDoNothing()
  const [kept] = await tx.select().from(minutes).where(ofMeeting(minutes, tenant, code)).for('update')
  return { meeting, kept }
}

/** The draft as they looked at it: another by now is not what they say something of. */
const asLookedAt = async (site: Site, code: string, who: Who, digest: string): Promise<DraftNow> => {
  const draft = await draftOf(site, code)
  if (!draft) throw new NotDone((await wholeMeeting(site.tenant, code)) ? 'too-early' : 'gone')
  if (!may('see', who, draft.held.meeting, { isExpected: draft.held.attendees.some(({ account }) => account === who.sub) })) throw new NotDone('gone')
  if (!readsDraft(who, draft.held)) throw new NotDone('not-yours')
  if (draft.digest !== digest) throw new NotDone('changed-since')
  return draft
}

/** *This Is Right*, as one of the two. It is good for the minutes as they looked at them: any other word takes it again. */
export const sayRight = async (site: Site, code: string, who: Who, as: RightAs, digest: string): Promise<void> => {
  const { held } = await asLookedAt(site, code, who, digest)
  if (!rightsOf(who, held).includes(as)) throw new NotDone('not-yours')
  const { tenant } = site
  await (await db()).transaction(async (tx) => {
    const { kept } = await locked(tx, tenant, code)
    const right = rightNow(kept, digest)
    if (right[as === 'chair' ? 'secretary' : 'chair']?.account === who.sub) throw new NotDone('same-person')
    if (right[as]) return
    const name = held.attendees.find(({ account }) => account === who.sub)?.name ?? null
    await tx.update(minutes).set({ [as]: { account: who.sub, name, digest, at: new Date().toISOString() } satisfies Right }).where(ofMeeting(minutes, tenant, code))
  })
}

/** Whether a motion is in them, other than the book has it: null for as the book does. */
export const putIn = async (site: Site, code: string, who: Who, motion: string, is: boolean | null): Promise<void> => {
  let was: Held | undefined
  await hold(
    site,
    code,
    who,
    'write-minutes',
    { locale: DEFAULT_LANGUAGE, deed: 'put-in' },
    (held) => {
      was = held
      if (!held.motions.some(({ id }) => id === motion)) throw new NotDone('gone')
      return { ...held, motions: held.motions.map((one) => (one.id === motion ? { ...one, inMinutes: is } : one)) }
    },
    async (tx, now) => {
      await notBeingApproved(tx, now.meeting)
      const isIn = ({ motions }: Pick<Held, 'motions'>) => motions.find(({ id }) => id === motion)!.inMinutes
      if (isIn(was!) !== is) await noteSince(tx, now.meeting, `in:${motion}`, { motions: { [motion]: { inMinutes: isIn(was!) } } }, ({ motions }) => (motions?.[motion]?.inMinutes ?? null) !== is, { by: who.sub, why: null, now: new Date() })
    }
  )
}

/*
 * Everybody is sent them.
 */

/** As long as printing them can take: they go without after that. */
const PRINTED_WITHIN_MS = 90_000
/** How long it is tried for: they are of use for as long as the next meeting has not begun. */
const TRIED_FOR_MS = 30 * 24 * 60 * 60 * 1000

export interface Sent {
  edition: string
  /** What everybody is sent it by, where something here delivers. */
  mailing?: string
}

/**
 * Send the draft to everybody the meeting was of. It is made an edition by
 * that, which nothing changes any more. Undefined where those very minutes were
 * sent already, so that it goes once however often the button is pressed.
 */
export const sendDraft = async (site: Site, code: string, who: Who, digest: string): Promise<Sent | undefined> => {
  const draft = await asLookedAt(site, code, who, digest)
  const { tenant } = site
  // Read before anything is held: another service has to answer.
  const [changes, around] = [await changesIn(site, draft.minutes).catch(asNotReached), await aroundIt(site, draft.held, draft.whole)]
  return (await db()).transaction(async (tx) => {
    const { meeting, kept } = await locked(tx, tenant, code)
    await notBeingApproved(tx, meeting)
    const right = rightNow(kept, digest)
    if (!right.chair || !right.secretary) throw new NotDone('not-right-yet')
    if (right.chair.account === right.secretary.account) throw new NotDone('same-person')
    const now = minutesOf(await heldIn(tx, meeting), { ...around, files: await filesOf(tx, tenant, code) })
    if (digestOf(now) !== digest) throw new NotDone('changed-since')
    const before = await tx.select({ nth: editions.nth, digest: editions.digest }).from(editions).where(and(ofMeeting(editions, tenant, code), eq(editions.kind, 'draft'))).orderBy(asc(editions.nth))
    const last = before.at(-1)
    if (last?.digest === digest) return undefined
    // One that has not gone yet is not what anybody needs any more.
    await callOff(tx, tenant, code, 'minutes')
    const at = new Date()
    const mailing = serviceUrl(site, 'delivery') ? await mailLater(tx, { tenant, meeting: code, what: 'minutes', at: new Date(at.getTime() + PRINTED_WITHIN_MS), expiresAt: new Date(at.getTime() + TRIED_FOR_MS) }) : undefined
    // What everybody is sent goes by the same name as the edition, so that the one leads to the other.
    const edition = mailing ?? randomUUID()
    const { revision } = meeting
    await tx.update(meetings).set({ revision: revision + 1 }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
    const to = draft.held.attendees.filter(({ account }) => account !== null).length
    await tx.insert(changesMade).values({ tenant, meeting: code, revision: revision + 1, by: who.sub, what: 'minutes-sent', detail: { to } satisfies ChangeDetails['minutes-sent'] })
    await tx.insert(editions).values({ tenant, id: edition, meeting: code, kind: 'draft', nth: (last?.nth ?? 0) + 1, minutes: now, changes, digest, chair: right.chair, secretary: right.secretary })
    // Everybody has them as they are now.
    if (kept.sinceSent) await tx.update(minutes).set({ sinceSent: null }).where(ofMeeting(minutes, tenant, code))
    await takeBackEmails(tx, tenant, 'minutes-due', code)
    return { edition, ...(mailing ? { mailing } : {}) }
  })
}
const asNotReached = (error: unknown): never => {
  throw error instanceof CouldNotAsk ? new NotDone('not-reached') : error
}
const filesOf = async (tx: Transaction, tenant: string, code: string): Promise<WholeMeeting['files']> =>
  tx
    .select()
    .from(files)
    .where(and(eq(files.tenant, tenant), inArray(files.item, tx.select({ id: items.id }).from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code))))))
    .orderBy(asc(files.position))

/*
 * What was sent, and what was approved, as a page and as a PDF.
 */

/** The minutes as they were sent, with what was put right in the record as it is there by now: at the meeting, or before it with the meeting's word for it. */
const asCorrected = (sent: Minutes, now: Minutes, held: Pick<Held, 'motions'>, corrections: readonly Correction[]): Minutes => {
  const [those, since] = [settledRights(corrections), takenSince(corrections)]
  if (those.length + since.length === 0) return sent
  const about = new Set([...those.flatMap(({ about: which }) => which ?? []), ...since.flatMap((of) => aboutOf(of) ?? [])])
  const entriesOf = new Set([...about].flatMap((id) => held.motions.find((one) => one.id === id)?.item ?? id))
  const summaries = new Set(since.flatMap((of) => (of.startsWith('summary:') ? [aboutOf(of)] : [])))
  const right = new Map(now.parts.flatMap(({ entries }) => entries.filter(({ id }) => entriesOf.has(id)).map((entry) => [entry.id, entry] as const)))
  const isThere = new Set(sent.parts.flatMap(({ entries }) => entries.map(({ id }) => id)))
  const { there, online, elsewhere, guests, quorum, names, byCall } = now
  return {
    ...sent,
    ...(since.includes('people') || those.some((one) => one.right.of === 'people') ? { there, online, elsewhere, guests, quorum, names, byCall } : {}),
    opening: sent.opening.map((one) => (one.said === 'motion' && about.has(one.id) ? (now.opening.find((other) => other.said === 'motion' && other.id === one.id) ?? one) : one)),
    parts: [...sent.parts, ...now.parts.filter(({ section, entries }) => entries.some(({ id }) => right.has(id) && !isThere.has(id)) && !sent.parts.some((one) => one.section === section)).map(({ section }) => ({ section, entries: [] }))].map(({ section, entries }) => ({
      section,
      entries: [
        ...entries.flatMap((entry) => {
          const is = right.get(entry.id)
          // What nothing came of after all, or was left out, has nothing in them any more.
          if (!is) return entriesOf.has(entry.id) ? [] : [entry]
          return [{ ...entry, called: is.called, said: is.said, ...(summaries.has(entry.id) ? { summary: is.summary } : {}) }]
        }),
        // What came of it is in the minutes by now, and was not.
        ...(now.parts.find((one) => one.section === section)?.entries.filter(({ id }) => right.has(id) && !isThere.has(id)) ?? []),
      ],
    })),
  }
}

/** Once they are approved: the draft that everybody was sent, or what was written down where none was, with what was put right. It is made as they are; and by the first who asks for it, where the service that has the changes to the documents could not be asked then. */
export const approvedOf = async (site: Site, code: string, { atAll = true }: { /** Without what can't be had just now. */ atAll?: boolean } = {}): Promise<Edition | undefined> => {
  const { tenant } = site
  const kept = await keptOf(tenant, code)
  if (!kept?.approvedAt || !kept.approvedBy) return undefined
  const database = await db()
  const which = and(ofMeeting(editions, tenant, code), eq(editions.kind, 'approved'))
  const [there] = await database.select().from(editions).where(which)
  if (there) return there
  const [sent, by, timeZone] = await Promise.all([draftsSent(tenant, code), heldAt(tenant, kept.approvedBy), timeZoneOf(tenant)])
  const item = by?.items.find(({ kind, minutesOf: of }) => kind === 'minutes' && of === code)
  if (!by || !item) return undefined
  const last = sent.at(-1)
  const isRight = settledRights(item.corrections).length + takenSince(item.corrections).length > 0
  const draft = last && !isRight ? undefined : await draftOf(site, code)
  const from = last ?? (draft && { minutes: draft.minutes, changes: await changesIn(site, draft.minutes, { atAll }), chair: null, secretary: null })
  if (!from) return undefined
  const corrected = draft && last ? asCorrected(last.minutes, draft.minutes, draft.held, item.corrections) : from.minutes
  const titles = await titlesFor(tenant, [item])
  const approved: Approved = {
    by: kept.approvedBy,
    on: wallAt(by.meeting.startedAt ?? by.meeting.startsAt, timeZone ?? 'UTC').day,
    corrections: item.corrections.flatMap(({ about, end, ...one }) => (end === 'agreed' || end === 'voted' ? [{ words: withWhatCame(one), about: about === null ? null : (titles.get(about) ?? null), motion: about, end }] : [])),
  }
  await database.transaction(async (tx) => {
    // It can have been taken back since.
    const [row] = await tx.select().from(minutes).where(and(ofMeeting(minutes, tenant, code), isNotNull(minutes.approvedAt))).for('share')
    if (row?.approvedBy !== kept.approvedBy) return
    await tx
      .insert(editions)
      .values({ tenant, meeting: code, kind: 'approved', nth: 1, minutes: corrected, changes: from.changes, digest: digestOf(corrected), chair: from.chair, secretary: from.secretary, approved })
      .onConflictDoNothing()
  })
  return (await database.select().from(editions).where(which))[0]
}

/** Keep them as they are, as they are approved. */
export const keepApproved = async (site: Site, code: string): Promise<void> => {
  try {
    await approvedOf(site, code, { atAll: false })
  } catch (error) {
    if (!(error instanceof CouldNotAsk)) throw error
    logError('[meetings] the minutes that were approved are kept by the first who reads them, as what a change says could not be asked', error)
  }
}

/** What everybody reads: the approved ones, or the last that was sent. */
export const editionToRead = async (site: Site, code: string): Promise<Edition | undefined> => (await approvedOf(site, code)) ?? (await draftsSent(site.tenant, code)).at(-1)

/** Which of them an address is about: `approved`, or a draft by its number. */
export const editionCalled = async (site: Site, code: string, which: string): Promise<Edition | undefined> =>
  which === 'approved' ? approvedOf(site, code) : /^[1-9]\d{0,3}$/.test(which) ? (await draftsSent(site.tenant, code)).find(({ nth }) => nth === Number(which)) : undefined
export const nameOfEdition = ({ kind, nth }: Pick<Edition, 'kind' | 'nth'>): string => (kind === 'approved' ? 'approved' : String(nth))

/** The PDF of one: printed once, and the same from then on. */
export const pdfOf = async ({ tenant }: Pick<Site, 'tenant'>, edition: Edition, print: () => Promise<Uint8Array>): Promise<Uint8Array> => {
  if (edition.printed) return keptAt(edition.printed)
  const content = await print()
  // Two can have printed it at once: each has a place of its own, and the first is the one that stays.
  const key = fileKey(tenant, 'minutes', `${edition.id}-${randomUUID()}`)
  await keep(key, content, 'application/pdf')
  const database = await db()
  const own = and(eq(editions.tenant, tenant), eq(editions.id, edition.id))
  await database.update(editions).set({ printed: key, printedDigest: createHash('sha256').update(content).digest('base64url') }).where(and(own, isNull(editions.printed)))
  const [now] = await database.select({ printed: editions.printed }).from(editions).where(own)
  return now?.printed && now.printed !== key ? keptAt(now.printed) : content
}

/** Print a draft that was just sent, and have it go. What can't be printed is a link away. */
export const printAndSendMinutes = async (site: Site, { edition: id, mailing }: Sent, print: (edition: Edition) => Promise<Uint8Array>): Promise<void> => {
  try {
    const [edition] = await (await db()).select().from(editions).where(and(eq(editions.tenant, site.tenant), eq(editions.id, id)))
    if (edition) await pdfOf(site, edition, () => print(edition))
  } catch (error) {
    if (error instanceof NoPrinterError) console.warn('[meetings] the minutes go without their PDF, since there is nothing to print it with')
    else logError('[meetings] the minutes could not be printed, and go without their PDF', error)
  }
  if (!mailing) return
  await isReady(site.tenant, mailing)
  await sendMailings(site).catch((error: unknown) => logError('[meetings] the minutes could not be sent', error))
}
