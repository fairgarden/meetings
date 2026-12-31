import { and, asc, desc, eq, inArray, isNull, ne } from 'drizzle-orm'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { NotTaken } from '../acting.ts'
import { choose } from '../decisions/carrying.ts'
import { db, type Transaction } from '../db.ts'
import { isToCome } from '../kinds.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from '../languages.ts'
import { bring } from '../live/doing.ts'
import type { Held } from '../live/held.ts'
import { asSent, heldAt, heldIn, hold } from '../live/holding.ts'
import { withWhatCame, type Correction, type SaidBy } from '../live/kinds.ts'
import { tellVotes } from '../live/telling.ts'
import type { Item, Meeting } from '../meetings.ts'
import { ended } from '../motion-words.ts'
import { NotDone } from '../not-done.ts'
import { keeps, may, type Who } from '../rights.ts'
import { isSame } from '../same.ts'
import { attendees, items, meetings, minutes, people, suggestions, ways } from '../schema.ts'
import type { Site } from '../site.ts'
import { approvedWhere } from './approved-where.ts'
import { isApproved } from './approving.ts'
import { asFacts, isIn } from './in-record.ts'
import { keptOf } from './keeping.ts'
import { putFactsRight, type ToBeSure } from './putting-right.ts'
import { wayAt } from './saying.ts'
import { correctionsSince } from './since-in-words.ts'
import { ofRight } from './since-sent.ts'
import { comesOfEach } from './worked-out.ts'

/**
 * Everybody who may read the minutes of a meeting can say, before the next one,
 * that something in them is not what was decided, or that what was made of a
 * decision isn't. Whoever keeps the minutes can put it right at once. The rest
 * is for the meeting that approves them: it has every one of these from when it
 * opens, and settles each by itself. Nobody but that meeting turns one down.
 */

export type Suggestion = typeof suggestions.$inferSelect

const isIts = (tenant: string, id: string) => and(eq(suggestions.tenant, tenant), eq(suggestions.id, id))

/**
 * Each as it is by now. One that somebody put right is done for as long as the
 * record really has it: where it was put back since, or is something else
 * again, it is open like any other. What there is no box for is done where
 * whoever put it right says so. Everything that asks whether one is done reads
 * them through this.
 */
const asTheyAre = async (database: Pick<Transaction, 'select'>, those: readonly Suggestion[], recordOf: (code: string) => Promise<Held | undefined>): Promise<Suggestion[]> => {
  /** The record as it is, and as everybody was sent it. */
  const both = async (tenant: string, code: string): Promise<{ is: Held; sent: Held } | undefined> => {
    const is = await recordOf(code)
    const [kept] = is ? await database.select({ sinceSent: minutes.sinceSent }).from(minutes).where(and(eq(minutes.tenant, tenant), eq(minutes.meeting, code))) : []
    return is && { is, sent: asSent(is, kept?.sinceSent) }
  }
  const records = new Map<string, ReturnType<typeof both>>()
  const record = (tenant: string, code: string) => records.get(code) ?? records.set(code, both(tenant, code)).get(code)!
  const isDone = async ({ tenant, meeting, about, right }: Suggestion): Promise<boolean> => {
    if (!right || (right.of === 'way' && !right.does)) return true
    if (right.of === 'way') return (await database.select().from(ways).where(and(eq(ways.tenant, tenant), eq(ways.meeting, meeting)))).some(({ does, state, replaced }) => state !== 'refused' && !replaced && isSame(does, right.does))
    const its = await record(tenant, meeting)
    return its !== undefined && isIn(its.is, asFacts(its.sent, { about, right }, DEFAULT_LANGUAGE), DEFAULT_LANGUAGE)
  }
  const all: Suggestion[] = []
  for (const one of those) all.push(one.takenIn === null || (await isDone(one)) ? one : { ...one, takenIn: null, takenAt: null })
  return all
}

/** Each of these meetings' own, the first first. */
export const suggestionsOf = async (tenant: string, codes: readonly string[]): Promise<Suggestion[]> => {
  if (codes.length === 0) return []
  const database = await db()
  const those = await database
    .select()
    .from(suggestions)
    .where(and(eq(suggestions.tenant, tenant), inArray(suggestions.meeting, [...codes])))
    .orderBy(asc(suggestions.madeAt), asc(suggestions.id))
  return asTheyAre(database, those, (code) => heldAt(tenant, code))
}

/** Until when somebody can suggest one: until the meeting opens that has the minutes on its agenda, if there is one so far. */
export type Until = { is: 'open'; at: Meeting | undefined } | { is: 'opened'; at: Meeting } | { is: 'approved' }
const untilIn = async (database: Pick<Transaction, 'select'>, tenant: string, code: string): Promise<Until> => {
  if (await isApproved(database, tenant, code)) return { is: 'approved' }
  const at = await approvedWhere(tenant, code, database)
  return at && !isToCome(at.state) ? { is: 'opened', at } : { is: 'open', at }
}
export const untilOf = async (tenant: string, code: string): Promise<Until> => untilIn(await db(), tenant, code)

/** The minutes went on the agenda of another meeting as they were looked for. */
class ElsewhereByNow extends Error {}

/**
 * Do something with one of them, for as long as somebody can. The meeting that
 * is to have them can't open meanwhile. Its row is held before that of the one
 * they are of, as it is by whoever approves them: the other way round each of
 * the two would wait for the other.
 */
const whileOpen = async <Done>(site: Pick<Site, 'tenant'>, who: Who, code: string, what: (tx: Transaction, meeting: Meeting) => Promise<Done>, times = 3): Promise<Done> => {
  try {
    return await holdingBoth(site, who, code, (await approvedWhere(site.tenant, code))?.code, what)
  } catch (error) {
    if (error instanceof ElsewhereByNow && times > 1) return whileOpen(site, who, code, what, times - 1)
    throw error
  }
}
const holdingBoth = async <Done>({ tenant }: Pick<Site, 'tenant'>, who: Who, code: string, next: string | undefined, what: (tx: Transaction, meeting: Meeting) => Promise<Done>): Promise<Done> =>
  (await db()).transaction(async (tx) => {
    if (next) await tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, next))).for('update')
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    if (!meeting) throw new NotDone('gone')
    const [mine] = await tx.select({ id: attendees.id }).from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code), eq(attendees.account, who.sub)))
    const isExpected = mine !== undefined
    if (!may('see', who, meeting, { isExpected })) throw new NotDone('gone')
    if (!may('suggest', who, meeting, { isExpected })) throw new NotDone(meeting.state === 'adjourned' ? 'not-yours' : 'too-early')
    const until = await untilIn(tx, tenant, code)
    if (until.is === 'approved') throw new NotDone('minutes-approved')
    if (until.is === 'opened') throw new NotDone('has-opened')
    if (until.at?.code !== next) throw new ElsewhereByNow()
    return what(tx, meeting)
  })

/** The name everybody has for somebody: what they were called there, or are here. */
const nameOf = async (tx: Transaction, tenant: string, code: string, sub: string): Promise<string | null> => {
  const [there] = await tx.select({ name: attendees.name }).from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code), eq(attendees.account, sub)))
  if (there?.name) return there.name
  return (await tx.select({ name: people.name }).from(people).where(and(eq(people.tenant, tenant), eq(people.sub, sub))))[0]?.name ?? null
}

export interface Suggested extends Pick<Correction, 'about' | 'words' | 'right' | 'besides'> {
  why: string | null
}
/** Suggest a correction, as somebody with a name. The same once more is the one that is there, for as long as that is open. */
export const suggest = async (site: Pick<Site, 'tenant'>, who: Who, code: string, { about, words, right, besides, why }: Suggested): Promise<string> =>
  whileOpen(site, who, code, async (tx, meeting) => {
    const { tenant } = site
    const there = await asTheyAre(tx, await tx.select().from(suggestions).where(and(eq(suggestions.tenant, tenant), eq(suggestions.meeting, code))), () => heldIn(tx, meeting))
    const same = there.find((one) => isOpen(one) && one.words === words && one.about === about && one.by.some(({ account }) => account === who.sub))
    if (same) return same.id
    const [{ id }] = await tx
      .insert(suggestions)
      .values({ tenant, meeting: code, about, words, right: right ?? null, besides: besides ?? null, why, by: [{ account: who.sub, name: await nameOf(tx, tenant, code, who.sub) }] })
      .returning({ id: suggestions.id })
    return id
  })

/** The meeting doesn't have it yet, and nobody has put it right: of one as `suggestionsOf` has it. */
export const isOpen = ({ broughtTo, takenIn }: Pick<Suggestion, 'broughtTo' | 'takenIn'>): boolean => broughtTo === null && takenIn === null
/** One of them that is. */
const openAt = async (tx: Transaction, meeting: Meeting, id: string): Promise<Suggestion> => {
  const { tenant, code } = meeting
  const [row] = await tx.select().from(suggestions).where(and(isIts(tenant, id), eq(suggestions.meeting, code))).for('update')
  const [one] = row ? await asTheyAre(tx, [row], () => heldIn(tx, meeting)) : []
  if (!one || !isOpen(one)) throw new NotDone('gone')
  // It was put back, and goes on from here as one that nobody has put right.
  if (row.takenIn) await tx.update(suggestions).set({ takenIn: null, takenAt: null }).where(isIts(tenant, id))
  return one
}

/** The meetings they keep about whose minutes somebody suggested something that is still open, each with how much: until the meeting opens that approves them. */
export const waitingSuggestions = async (tenant: string, who: Who): Promise<{ meeting: Meeting; count: number }[]> => {
  const database = await db()
  const rows = await database.selectDistinct({ meeting: suggestions.meeting }).from(suggestions).where(and(eq(suggestions.tenant, tenant), isNull(suggestions.broughtTo)))
  if (rows.length === 0) return []
  const those = await database.select().from(meetings).where(and(eq(meetings.tenant, tenant), inArray(meetings.code, rows.map(({ meeting }) => meeting)))).orderBy(asc(meetings.startsAt))
  const mine = those.filter((meeting) => keeps(who, meeting))
  const until = await Promise.all(mine.map(({ code }) => untilOf(tenant, code)))
  const waiting = mine.filter((_, nth) => until[nth].is === 'open')
  const open = (await suggestionsOf(tenant, waiting.map(({ code }) => code))).filter(isOpen)
  return waiting.map((meeting) => ({ meeting, count: open.filter((one) => one.meeting === meeting.code).length })).filter(({ count }) => count > 0)
}
export const isBy = ({ by }: Pick<Suggestion, 'by'>, sub: string): boolean => by.some(({ account }) => account === sub)

/** Whoever suggested one takes it back: it stays for as long as somebody else says the same. */
export const takeBack = async (site: Pick<Site, 'tenant'>, who: Who, code: string, id: string): Promise<void> =>
  whileOpen(site, who, code, async (tx, meeting) => {
    const one = await openAt(tx, meeting, id)
    if (!isBy(one, who.sub)) throw new NotDone('not-yours')
    const by = one.by.filter(({ account }) => account !== who.sub)
    if (by.length > 0) await tx.update(suggestions).set({ by }).where(isIts(site.tenant, id))
    else await tx.delete(suggestions).where(isIts(site.tenant, id))
  })

/** The same for whoever keeps the minutes. */
const asKeeper = async <Done>(site: Pick<Site, 'tenant'>, who: Who, code: string, what: (tx: Transaction, meeting: Meeting) => Promise<Done>): Promise<Done> =>
  whileOpen(site, who, code, async (tx, meeting) => {
    if (!may('write-minutes', who, meeting)) throw new NotDone('not-yours')
    return what(tx, meeting)
  })

/** Two say the same: one of them stays, with the names of both. */
export const putTogether = async (site: Pick<Site, 'tenant'>, who: Who, code: string, id: string, into: string): Promise<void> =>
  asKeeper(site, who, code, async (tx, meeting) => {
    if (id === into) throw new NotDone('wrong')
    const [one, other] = [await openAt(tx, meeting, id), await openAt(tx, meeting, into)]
    const by: SaidBy[] = [...other.by, ...one.by.filter(({ account }) => !isBy(other, account))]
    const why = [other.why, one.why === other.why ? null : one.why].filter(Boolean).join('\n') || null
    await tx.update(suggestions).set({ by, why }).where(isIts(site.tenant, into))
    await tx.delete(suggestions).where(isIts(site.tenant, id))
  })

/** Have it say what the meeting votes on, in the very words: who suggested it, and what they said at first, stays with it. */
export const wordFor = async (site: Pick<Site, 'tenant'>, who: Who, code: string, id: string, { words, right }: Pick<Correction, 'words' | 'right'>): Promise<void> =>
  asKeeper(site, who, code, async (tx, meeting) => {
    const one = await openAt(tx, meeting, id)
    await tx
      .update(suggestions)
      .set({ ...(words === one.words ? {} : { words, wordsFirst: one.wordsFirst ?? one.words, besides: null }), ...(right ? { right } : {}) })
      .where(isIts(site.tenant, id))
  })

/**
 * Put it right at once. What was written down is changed in the record, and
 * what should carry something out is there for the two to look at, as after the
 * meeting. What there is only words for, whoever keeps the minutes has put
 * right by hand, and says so. The next meeting hears of it all the same. What
 * comes of it is worked out as it goes in, and whoever does that reads it.
 */
export const takeIn = async (site: Site, who: Who, code: string, id: string, sure?: ToBeSure): Promise<void> => {
  const { tenant } = site
  const { one, name } = await asKeeper(site, who, code, async (tx, meeting) => ({ one: await openAt(tx, meeting, id), name: await nameOf(tx, tenant, code, who.sub) }))
  const { right, about, words } = one
  if (right?.of === 'way') {
    const way = await wayAt(site, code, right.way)
    if (!way) throw new NotDone('gone')
    if (right.does && !isSame(way.does, right.does)) await choose(site, who, way.item, right.does)
  } else if (right) {
    // Whoever wrote it down can have put it right by themselves meanwhile.
    await putFactsRight(site, code, who, { of: ofRight(about, right)!, about: null, why: words }, (_, sent) => asFacts(sent, { about, right }, sure?.locale ?? DEFAULT_LANGUAGE).right, sure).catch((error: unknown) => {
      if (error instanceof NotDone && error.why === 'nothing-other') return
      // There are no boxes where one is taken in: what it says is changed on a page of its own.
      const wrong = error instanceof NotTaken ? Object.entries(error.says.wrong ?? {}) : []
      if (wrong.length > 0 && wrong.every(([box]) => box !== 'comes')) throw new NotDone(wrong.some(([, why]) => why === 'needs-may') ? 'needs-may' : 'came-otherwise')
      throw error
    })
    await tellVotes(site, code)
  }
  await asKeeper(site, who, code, async (tx) => tx.update(suggestions).set({ takenIn: { account: who.sub, name }, takenAt: new Date() }).where(isIts(tenant, id)))
}

/** What the meeting has of one from then on. */
const asCorrection = ({ id, about, words, right, besides, wordsFirst, by, why, takenIn }: Suggestion): Correction => ({
  id,
  about,
  words,
  ...(wordsFirst ? { wordsFirst } : {}),
  ...(right && !takenIn ? { right, ...(besides ? { besides } : {}) } : {}),
  by,
  ...(why ? { why } : {}),
  ...(takenIn ? { isDone: true as const } : {}),
})

type MinutesItem = Pick<Item, 'id' | 'kind' | 'state' | 'outcome' | 'minutesOf'>
const isToApprove = ({ kind, state, outcome, minutesOf }: MinutesItem): boolean => kind === 'minutes' && state === 'on' && outcome === null && minutesOf !== null

/** What was put right in the record of a meeting since everybody was sent the draft of its minutes, each with whoever suggested that, where somebody had. */
const putRightSince = async (tenant: string, code: string, theirs: readonly Suggestion[], locale: LanguageTag): Promise<(Correction & { since: string })[]> => {
  const sinceSent = (await keptOf(tenant, code))?.sinceSent
  const held = sinceSent && (await heldAt(tenant, code))
  if (!held) return []
  return (await correctionsSince(held, sinceSent, locale)).map((one) => {
    const said = theirs.filter((other) => isOfSince(other, one.since))
    const why = said.map((other) => other.why).filter(Boolean).join('\n')
    const { why: _, ...rest } = one
    return said.length === 0 ? one : { ...rest, by: said.flatMap(({ by }) => by), ...(why ? { why } : {}) }
  })
}
/** Whether it was taken in, and is one of those by that. */
const isOfSince = ({ takenIn, about, right }: Suggestion, since: string): boolean => takenIn !== null && ofRight(about, right) === since

/** The same person said the same before, and an earlier meeting had that without settling it: once is enough. */
const isAgain = (one: Pick<Suggestion, 'about' | 'words' | 'by'>, before: readonly Pick<Correction, 'about' | 'words' | 'by'>[]): boolean =>
  before.some(({ about, words, by }) => words === one.words && about === one.about && by?.some(({ account }) => isBy(one, account)))

/** What an earlier meeting said of the same minutes, and what it settled of that: it put them off, and they come up here. What it called a new change is a motion of its own by now. */
const leftBy = async (tenant: string, { id, minutesOf }: MinutesItem): Promise<Correction[]> => {
  const [last] = await (await db())
    .select({ corrections: items.corrections })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), eq(items.minutesOf, minutesOf!), eq(items.kind, 'minutes'), eq(items.state, 'on'), ne(items.id, id), eq(meetings.state, 'adjourned')))
    .orderBy(desc(meetings.startsAt))
    .limit(1)
  // What comes of them is read again at this one.
  return (last?.corrections ?? []).flatMap(({ read: _, ...one }) => (one.end === 'new' ? [] : [one]))
}

/** The meeting that approves the minutes has what was suggested about them, once it is open, with what was put right since they were sent, and what an earlier one left. It can be done as often as somebody likes. */
export const bringSuggestions = async (site: Site, code: string, who: Who, locale: LanguageTag): Promise<void> => {
  const { tenant } = site
  const held = await heldAt(tenant, code)
  if (!held || isToCome(held.meeting.state)) return
  const its = held.items.filter(isToApprove)
  if (its.length === 0) return
  const all = await suggestionsOf(tenant, its.map(({ minutesOf }) => minutesOf!))
  const those = all.filter(({ broughtTo }) => broughtTo === null)
  // What an earlier one had as done, or this one as it opened, can have been put back since.
  const asNow = (one: Correction): Correction => {
    const row = one.isDone && all.find(({ id }) => id === one.id)
    return row && row.takenIn === null ? asCorrection(row) : one
  }
  const lists = new Map(
    await Promise.all(
      its.map(async (item) => {
        const [since, before] = await Promise.all([putRightSince(tenant, item.minutesOf!, all.filter(({ meeting }) => meeting === item.minutesOf), locale), leftBy(tenant, item)])
        // As it is by now: one that was done then can be open again.
        const left = before.map(asNow)
        return [
          item.id,
          [
            ...left.filter((one) => !one.since),
            ...those.filter((one) => one.meeting === item.minutesOf && !isAgain(one, left.filter(({ since: of, end, isDone }) => !of && !end && !isDone)) && !since.some((other) => isOfSince(one, other.since))).map(asCorrection),
            ...item.corrections.filter(({ isDone }) => isDone).map(asNow).filter(({ isDone }) => !isDone),
            // What that settled of them stays so, as long as the record is as it was then.
            ...since.map((one) => left.find((other) => other.since === one.since && other.words === one.words) ?? one),
          ],
        ] as const
      })
    )
  )
  // Of what the draft has by now, as it was sent again, there is nothing left to settle.
  if ([...lists.values()].every((list) => list.length === 0) && !its.some(({ corrections }) => corrections.some(({ since }) => since))) return
  await hold(
    site,
    code,
    who,
    'keep',
    { locale, deed: 'bring-suggestions' },
    (now) => its.reduce((so, { id }) => (isToApprove(so.items.find((one) => one.id === id)!) ? bring(so, id, lists.get(id)!) : so), now),
    async (tx) => void (those.length > 0 && (await tx.update(suggestions).set({ broughtTo: code }).where(and(eq(suggestions.tenant, tenant), inArray(suggestions.id, those.map(({ id }) => id))))))
  )
}

export const namesOf = (by: readonly SaidBy[], locale: LanguageTag): Promise<string[]> => Promise.all(by.map(async ({ name }) => name ?? Locale.AMember.text({}, { locale })))
/** "Dan W. suggests a correction: The motion was seconded by Eva S. Why: I seconded it." */
export const suggestionInWords = async ({ words, by, why, isDone, since }: Pick<Correction, 'words' | 'why' | 'isDone' | 'since'> & { by: readonly SaidBy[] }, locale: LanguageTag): Promise<string> => {
  const names = new Intl.ListFormat(locale, { type: 'conjunction' }).format(await namesOf(by, locale))
  if (isDone) return Locale.CorrectionDone.text({ words, names }, { locale })
  const says = since ? await Locale.CorrectionSinceSaid.text({ words, names }, { locale }) : await Locale.CorrectionSuggested.text({ words, names, count: by.length }, { locale })
  return why ? `${says} ${await Locale.CorrectionWhy.text({ why: ended(why) }, { locale })}` : says
}

/** What would come of each that is open, by its id. */
export const wouldComeOf = async (site: Site, code: string, those: readonly Suggestion[], locale: LanguageTag): Promise<ReadonlyMap<string, string>> => comesOfEach(site, { minutesOf: code, corrections: those.filter(isOpen).map(asCorrection) }, locale)

/** What was suggested about each of the minutes on an agenda, by whose they are, in a sentence or two for each: for whoever has that before them. */
export const suggestedOn = async (site: Site, items: readonly MinutesItem[], locale: LanguageTag): Promise<ReadonlyMap<string, readonly string[]>> => {
  const { tenant } = site
  const codes = [...new Set(items.filter(isToApprove).map(({ minutesOf }) => minutesOf!))]
  const those = await suggestionsOf(tenant, codes)
  const by = new Map<string, string[]>()
  const came = new Map<string, string>()
  const withComes = <One extends Pick<Correction, 'id' | 'words'>>(one: One): One => ({ ...one, words: withWhatCame({ words: one.words, came: came.get(one.id) }) })
  const since = new Map(await Promise.all(codes.map(async (code) => [code, await putRightSince(tenant, code, those.filter(({ meeting }) => meeting === code), locale)] as const)))
  for (const [code, all] of since) {
    // With what came of it since everybody was sent the minutes, and what would come of the rest.
    const comes = await comesOfEach(site, { minutesOf: code, corrections: [...all, ...those.filter((one) => one.meeting === code && isOpen(one)).map(asCorrection)] }, locale)
    for (const [id, says] of comes) came.set(id, says)
    if (all.length > 0) by.set(code, await Promise.all(all.map((one) => suggestionInWords({ ...withComes(one), by: one.by ?? [] }, locale))))
  }
  const isSaidOnce = (one: Suggestion, nth: number) => one.takenIn !== null || !isAgain(one, those.slice(0, nth).filter(({ meeting, takenIn }) => meeting === one.meeting && takenIn === null))
  for (const one of those.filter((other, nth) => isSaidOnce(other, nth) && !since.get(other.meeting)!.some((each) => isOfSince(other, each.since)))) by.set(one.meeting, [...(by.get(one.meeting) ?? []), await suggestionInWords({ ...withComes(asCorrection(one)), by: one.by }, locale)])
  return by
}
