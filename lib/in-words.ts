import { eventTime, type CalendarEntry } from '@fairgarden/design/data/event-calendar/calendar'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { decidesAmendments } from './amendments.ts'
import { openBlanks, piecesOf, valueInWords, type Filled } from './blanks.ts'
import type { FilledBy } from './ballots/filled.ts'
import { BOARD, EXECUTIVE, MEMBERSHIP } from './bodies.ts'
import { tiesOf } from './decisions/ties.ts'
import { takesEffectOn, tiesInWords } from './decisions/words.ts'
import type { LanguageTag } from './languages.ts'
import { isAtOnce, isTalk, isToCome, type Approval, type Outcome, type Told } from './kinds.ts'
import type { Attendee, Item, Meeting } from './meetings.ts'
import { sentenceOf, thatIs } from './motion-sentences.ts'
import { aroundWhat, capital, ended } from './motion-words.ts'
import type { PlaceForAll } from './placing.ts'
import { askedInWords, recommendationInWords, sentInWords, taskInWords, taskStands } from './referrals/in-words.ts'
import { asDate, asMonth } from './times.ts'
import type { FromYear, PolicyOf } from './year/kinds.ts'

/**
 * What a meeting, whoever meets, and what is on an agenda are called: the same
 * in an email and on a page, by their own names or else by the words there are
 * for what they are. Every time is the one on a clock where the organization
 * is, and says so.
 */

export interface Reading {
  locale: LanguageTag
  timeZone: string
}

/** What there is to know of a meeting for what it is called. */
export type Called = Pick<Meeting, 'title' | 'body' | 'bodyName' | 'kind'>

/** When a meeting was; and what it is called, where another whose minutes are on the same list was on that day too. */
export interface Dated {
  at: Date
  called?: Called
}

/** "General meeting", "Special meeting of the Tool Committee", or what somebody called it. */
export const nameOfMeeting = ({ title, body, bodyName, kind }: Called, { locale }: Pick<Reading, 'locale'>): string | Promise<string> => {
  const words = { locale }
  const isSpecial = kind === 'special'
  if (title) return title
  if (body === MEMBERSHIP) return (isSpecial ? Locale.SpecialMeeting : kind === 'annual' ? Locale.AnnualMeeting : Locale.GeneralMeeting).text({}, words)
  if (body === BOARD) return (isSpecial ? Locale.SpecialBoardMeeting : Locale.BoardMeeting).text({}, words)
  if (body === EXECUTIVE && !bodyName) return (isSpecial ? Locale.SpecialExecutiveMeeting : Locale.ExecutiveMeeting).text({}, words)
  return (isSpecial ? Locale.SpecialBodyMeeting : Locale.BodyMeeting).text({ body: bodyName ?? body }, words)
}

export const nameOfWho = (body: string, name: string | null, { locale }: Pick<Reading, 'locale'>): string | Promise<string> => {
  if (name) return name
  return (body === BOARD ? Locale.TheBoard : body === EXECUTIVE ? Locale.TheExecutive : Locale.TheMembers).text({}, { locale })
}

/** "the Tool Committee": only where its name does not say that itself. */
export const inTheirWords = (committee: string, locale: LanguageTag): string => (/^the\s/i.test(committee) || !locale.startsWith('en') ? committee : `the ${committee}`)

/** Whoever meets, within a sentence: "the members", "the Tool Committee". */
export const whoInSentence = ({ body, bodyName }: Pick<Meeting, 'body' | 'bodyName'>, locale: LanguageTag): string | Promise<string> => {
  const words = { locale }
  if (body === MEMBERSHIP) return Locale.MinutesMembers.text({}, words)
  if (bodyName) return inTheirWords(bodyName, locale)
  return body === BOARD ? Locale.MinutesBoard.text({}, words) : body === EXECUTIVE ? Locale.MinutesExecutive.text({}, words) : inTheirWords(body, locale)
}

/** "Tuesday, January 12, 2027, 6:30 – 8:30 PM ET" */
export const whenOf = ({ startsAt, endsAt }: Pick<Meeting, 'startsAt' | 'endsAt'> | Told, { locale, timeZone }: Reading): string =>
  eventTime({ start: new Date(startsAt).toISOString(), end: new Date(endsAt).toISOString(), timeZone }, { locale })

/**
 * "The library, 5 Elm Street", and that nobody there has said yes yet, as long
 * as that is so. Null for one that is only a call.
 */
export const whereOf = ({ place, placeIs, state }: Pick<Meeting, 'place' | 'placeIs' | 'state'>, { locale }: Pick<Reading, 'locale'>): string | null | Promise<string> => {
  const words = { locale }
  if (!isToCome(state)) return place
  if (placeIs === 'sought') return Locale.PlaceNotKnown.text({}, words)
  return placeIs === 'proposed' && place ? Locale.PlaceNotBooked.text({ place }, words) : place
}

/** What a place is called within a sentence: "Only Dan W. can open the tool shed." Only in English does its name begin with a word that is written small there. */
export const inSentence = (place: string, { locale }: Pick<Reading, 'locale'>): string => (locale.startsWith('en') ? place.replace(/^The(?=\s)/, 'the') : place)

/** What a position is called within a sentence, as the minutes write it: "the treasurer", and "the chair of the Tool Committee", whose name stays as it is. */
export const positionInSentence = (position: string, { locale }: Pick<Reading, 'locale'>): string => {
  const [office, ...whose] = position.split(/(?=\s(?:of|for)\s)/)
  return /\bcommittee\b/i.test(office) ? position : office.toLocaleLowerCase(locale) + whose.join('')
}

/** What there is to know of a place before somebody goes there. What nobody has asked is said to be that, and is no no. */
export const placeInWords = async ({ door, wheelchair, restroom, restroomNote }: Pick<PlaceForAll, 'door' | 'wheelchair' | 'restroom' | 'restroomNote'>, { locale }: Pick<Reading, 'locale'>): Promise<{ label: string; value: string; /** Somebody wrote it, and it can be a sentence or two. */ isText?: true }[]> => {
  const words = { locale }
  const getsIn = { unknown: Locale.UnknownYet, yes: Locale.WheelchairYes, no: Locale.WheelchairNo }[wheelchair]
  const has = { unknown: Locale.UnknownYet, yes: Locale.RestroomYes, accessible: Locale.RestroomAccessible, no: Locale.RestroomNo }[restroom]
  const [doorLabel, chairLabel, chair, restroomLabel, there, noteLabel] = await Promise.all([Locale.LabelDoor.text({}, words), Locale.LabelWheelchair.text({}, words), getsIn.text({}, words), Locale.LabelRestroom.text({}, words), has.text({}, words), Locale.LabelRestroomNote.text({}, words)])
  return [
    ...(door ? [{ label: doorLabel, value: door, isText: true as const }] : []),
    { label: chairLabel, value: chair },
    { label: restroomLabel, value: there },
    ...(restroomNote ? [{ label: noteLabel, value: restroomNote, isText: true as const }] : []),
  ]
}

/** What a calendar has of a meeting: `at` is its page. */
export const calendarEntry = async (meeting: Called & Pick<Meeting, 'code' | 'state' | 'startsAt' | 'endsAt' | 'place' | 'placeIs' | 'joinUrl'>, { locale, timeZone }: Reading, at: string): Promise<CalendarEntry> => {
  const { code, startsAt, endsAt, joinUrl } = meeting
  const where = (await whereOf(meeting, { locale })) ?? joinUrl
  // By its code, so that one that was moved takes the place of what the calendar has.
  return { title: await nameOfMeeting(meeting, { locale }), start: startsAt.toISOString(), end: endsAt.toISOString(), timeZone, ...(where ? { location: where } : {}), description: at, uid: `${code}@${new URL(at).hostname}` }
}

/** A blank that nothing is in yet, and what stands there in words: "______ (how much: to be filled in at the meeting)" */
export interface OpenInWords {
  name: string
  says: string
}

/** Several things of one item, each in a line of its own: what a committee is to do, by its name, or what was done while the members did not meet. */
export interface Part {
  id: string
  name: string | null
  lines: readonly { id: string; says: string; /** The meeting it was done at. */ meeting?: string }[]
}

export interface ItemInWords {
  title: string
  /** What the group is asked to do, by whose motion it is: "Dan W. moves that the organization buy two hoses." Null for a report, which is only heard, and for what is decided by a ballot. */
  motion: string | null
  /** The same in pieces, for a page that draws a line to write on for each blank. */
  pieces: readonly (string | OpenInWords)[] | null
  /** What is to be filled in there: "To be filled in at the meeting: how much." The motion says that already where it is words alone. */
  atMeeting: string | null
  /** What else there is to say of its blanks: who might find out, or what a committee found out. */
  notes: readonly string[]
  /** What it changes, or has done, once it is adopted, as far as somebody has said so; of minutes, what was suggested to put right in them. Nothing once the meeting is done with it. */
  changes: readonly string[]
  /** Whose it is, by their name; null where it is nobody's in particular. */
  by: string | null
  /** The motion says that already. */
  isNamed: boolean
  /** The same in a line of its own, where the title does not say it: "From Dan W.", "Report from Tool Committee" */
  from: string | null
  /** What it has to do with the last meeting, or with whoever sent it here; null where it is new. */
  since: string | null
  /** How it reads, and how it would in the other words that a committee recommends: each a sentence of its own. */
  otherWords: { before: string; after: string } | null
  /** Of work for a committee: each thing, when it is to be done, and how it stands. */
  tasks: readonly string[]
  /** What is read line by line, and not as one sentence for all of it. */
  parts: readonly Part[]
  /** The documents that have it, or some of it, every year. */
  policies: readonly PolicyOf[]
}

export interface Around extends Reading {
  /** When each meeting was whose minutes are on it: see `datesOf`. */
  dates: ReadonlyMap<string, Dated>
  /** What to call each account. */
  names: ReadonlyMap<string, string>
  /** Whose meeting it is: a change to the documents is put to another vote where that is not the members. */
  body: string
  /** What they are called, where it is a committee. */
  bodyName?: string | null
  /** Who stands in each election, by its item: before the meeting, where a page or a notice says so. */
  stands?: ReadonlyMap<string, readonly string[]>
  /** Who was elected before it after all, by its item: see `ballots/filled.ts`. */
  filled?: ReadonlyMap<string, FilledBy>
  /** The day each draft of the documents on it takes effect: see `daysOf`. */
  days?: ReadonlyMap<string, string>
  /** What was suggested about the minutes on it, by whose they are: see `minutes/suggesting.ts`. */
  suggested?: ReadonlyMap<string, readonly string[]>
}

/** What the people at a meeting are called, by their accounts. Whoever gave no name is in it no more than whoever is not there. */
export const namesAt = (attendees: readonly Pick<Attendee, 'account' | 'name'>[]): Map<string, string> => new Map(attendees.flatMap(({ account, name }) => (account && name ? [[account, name]] : [])))

export type Shown = Pick<Item, 'kind' | 'title' | 'motion' | 'mover' | 'moverName' | 'reporter' | 'minutesOf' | 'fromOutcome' | 'fromCommittee' | 'effect'> & Partial<Pick<Item, 'id' | 'filled' | 'outcome' | 'changes' | 'draft' | 'state' | 'report' | 'recommends' | 'asks' | 'approvals' | 'tasks' | 'work' | 'year'>>

/** What there is to say of the blanks of a motion, and of its document, after it: `by` is whose it is. */
const saysOfBlanks = async (filled: Filled, by: string | null, locale: LanguageTag): Promise<Pick<ItemInWords, 'atMeeting' | 'notes'>> => {
  const words = { locale }
  const { blanks, document } = filled
  const all = new Intl.ListFormat(locale, { type: 'conjunction' })
  const there = openBlanks(filled).filter(({ waits }) => waits?.for !== 'committee')
  const what = document?.name ?? ''
  // One sentence for each committee, with all that it is to find out or to write.
  const isToWrite = document && !document.file && document.waits?.for === 'committee' ? document.waits.committee : null
  const asked = new Map<string, string[]>()
  for (const { name, is, waits } of blanks) if (is === null && waits?.for === 'committee') asked.set(waits.committee, [...(asked.get(waits.committee) ?? []), name])
  if (isToWrite && !asked.has(isToWrite)) asked.set(isToWrite, [])
  const suggested = [...asked].map(([committee, names]) => {
    const facts = { committee, what: all.format(names) }
    if (committee !== isToWrite) return by ? Locale.BlankSuggested.text({ ...facts, name: by }, words) : Locale.BlankSuggestedByNobody.text(facts, words)
    if (names.length > 0) return by ? Locale.BothSuggested.text({ ...facts, name: by, document: what }, words) : Locale.BothSuggestedByNobody.text({ ...facts, document: what }, words)
    return by ? Locale.DocumentSuggested.text({ name: by, committee, what }, words) : Locale.DocumentSuggestedByNobody.text({ committee, what }, words)
  })
  const said = blanks.map(({ is, says }) => (is && says ? Locale.BlankSays.text({ committee: says, what: valueInWords(is, locale) }, words) : null))
  const paper = () => {
    if (!document || document.file || isToWrite) return null
    return (document.waits ? Locale.DocumentAtMeeting : Locale.DocumentMissing).text({ what }, words)
  }
  const [atMeeting, ...notes] = await Promise.all([there.length > 0 ? Locale.BlanksAtMeeting.text({ what: all.format(there.map(({ name }) => name)) }, words) : null, ...said, ...suggested, paper()])
  return { atMeeting, notes: notes.filter((note) => note !== null) }
}

/** Whoever has yet to approve a draft, as the one or the several that a sentence is about. */
export const yetToApprove = ({ approvals }: Pick<Shown, 'approvals'>, locale: LanguageTag): { who: string; count: number } => {
  const names = (approvals ?? []).flatMap(({ met, name }) => (met ? [] : [name]))
  return { who: new Intl.ListFormat(locale, { type: 'conjunction' }).format(names), count: names.length }
}
/** Whose approval a draft waits for, has, or had for other words. What a meeting took up without one says nothing of it. */
const approvedInWords = async ({ state = 'on', approvals }: Pick<Shown, 'state' | 'approvals'>, locale: LanguageTag): Promise<string[]> => {
  if (!approvals || approvals.length === 0) return []
  const all = (those: readonly Approval[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(those.map(({ name }) => name))
  const [met, missing] = [approvals.filter((one) => one.met), approvals.filter((one) => !one.met)]
  const words = { locale }
  const had = missing.filter(({ was }) => was)
  return Promise.all([
    ...(had.length > 0 ? [Locale.ApprovalChanged.text({ who: all(had) }, words)] : []),
    ...(state === 'waits' && missing.length > 0 ? [Locale.ApprovalWaits.text({ who: capital(all(missing), locale), count: missing.length }, words)] : []),
    ...(met.length > 0 ? [Locale.ApprovalMet.text({ who: all(met) }, words)] : []),
  ])
}

/** Who brings something by the documents, within a sentence: "the treasurer", "the Tool Committee". */
export const bringerInSentence = ({ ref, name }: NonNullable<FromYear['from']>, locale: LanguageTag): string => (ref.startsWith('position:') ? `the ${positionInSentence(name, { locale })}` : ref.startsWith('committee:') ? inTheirWords(name, locale) : inSentence(name, { locale }))

/** What the year has to do with it: what is still missing of it, and why it is not put to a vote like anything else. */
const byTheYear = async ({ kind, motion, filled, work, asks, year, outcome = null }: Shown, { locale }: Pick<Around, 'locale'>): Promise<string[]> => {
  const words = { locale }
  if (work && outcome === null) {
    return [await Locale.WorkGoesOn.text({ by: isAtOnce({ work, asks, year: year ?? null }) ? 'consent' : 'vote', count: work.length }, words)]
  }
  if (!year || outcome !== null) return []
  if (year.as === 'motion' && !motion && !filled) return [await (kind === 'motion' ? Locale.WordsToCome : Locale.WordsNeverCame).text({}, words)]
  if (year.as !== 'task') return []
  const named = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'long' })
  const months = year.months.map((month) => named.format(asMonth(month).value))
  return [await Locale.WorkDoneIn.text({ months: new Intl.ListFormat(locale, { type: 'conjunction' }).format(months) }, words)]
}
const partsOf = async ({ work, year }: Pick<Shown, 'work' | 'year'>, locale: LanguageTag): Promise<Part[]> => {
  if (work) return Promise.all(work.map(async ({ committee, tasks }) => ({ id: committee, name: committee || (await Locale.WorkOfNobody.text({}, { locale })), lines: await Promise.all(tasks.map(async (task) => ({ id: task.id, says: await taskInWords(task, locale) }))) })))
  return year?.did ? [{ id: 'did', name: null, lines: await Promise.all(year.did.map(async ({ title, day, meeting }) => ({ id: `${meeting} ${title}`, says: await Locale.DoneOn.text({ title, date: asDate(day) }, { locale }), meeting }))) }] : []
}
const policiesOf = ({ work, year }: Pick<Shown, 'work' | 'year'>): PolicyOf[] => {
  const all = [year?.policy, ...(work ?? []).flatMap(({ tasks }) => tasks.map((task) => task.year?.policy))].filter((one) => one !== undefined)
  return all.filter(({ path }, nth) => all.findIndex((one) => one.path === path) === nth)
}

/** Whether somebody moved it at its meeting, by what came of it; or at the one that sent it here. */
const NOT_MADE: ReadonlySet<Shown['outcome']> = new Set([null, 'unreached', 'passed', 'let-go'])
const hasBeenMade = ({ outcome = null, asks }: Pick<Shown, 'outcome' | 'asks'>): boolean => asks?.what === 'report' || !NOT_MADE.has(outcome)

/** That nobody has to be elected any more. */
export const filledInWords = ({ names, at }: FilledBy, { locale, timeZone }: Reading): Promise<string> => Locale.SeatFilled.text({ names: new Intl.ListFormat(locale).format(names), count: names.length, date: { value: at, timeZone } }, { locale })

/** An item as it is called, and as it reads: before its meeting somebody moves it, and from when it is made there they moved it. In the minutes all of that is over: a blank that is open there stayed so. */
export const itemInWords = async (item: Shown, around: Around, { isMade = hasBeenMade(item), isPast = false }: { isMade?: boolean; isPast?: boolean } = {}): Promise<ItemInWords> => {
  const { locale, timeZone, dates, names, body, stands, filled: elected, days, suggested } = around
  const words = { locale }
  const { kind, title, motion, filled, mover, moverName, reporter, minutesOf, fromOutcome, fromCommittee, effect } = item
  const held = minutesOf ? dates.get(minutesOf) : undefined
  const date = held && { value: held.at, timeZone }
  const theirs = held?.called && (await nameOfMeeting(held.called, words))
  const position = effect?.what === 'office' ? effect.position.title : null
  const isByMember = reporter !== null && [...names.values()].includes(reporter)

  const titled = async () => {
    if (title) return title
    // What a committee is to do: by whose word on its own agenda, and by whose name on that of whoever hears of it.
    if (item.tasks) return asks ? Locale.WorkTitleFrom.text({ who: await whoInSentence(asks, locale) }, words) : Locale.WorkDoneTitle.text({ committee: inTheirWords(fromCommittee ?? '', locale) }, words)
    if (kind === 'minutes') return date ? (theirs ? Locale.ItemMinutesNamed.text({ date, name: theirs }, words) : Locale.ItemMinutes.text({ date }, words)) : Locale.ItemMinutesLast.text({}, words)
    if (kind === 'report') return !reporter ? Locale.ItemReportPlain.text({}, words) : isByMember ? Locale.ReportFrom.text({ name: reporter }, words) : Locale.ItemReport.text({ who: reporter }, words)
    if (kind === 'election' && position) return Locale.ItemElection.text({ position }, words)
    return Locale.ItemUntitled.text({}, words)
  }
  /** What comes after "that". */
  const asked = async (): Promise<(string | OpenInWords)[] | null> => {
    if (filled) {
      return Promise.all(piecesOf(filled, locale).map(async (piece) => (typeof piece === 'string' ? piece : { name: piece.name, says: await (isPast || piece.waits?.for === 'committee' ? Locale.BlankOpenElsewhere : Locale.BlankOpen).text({ what: piece.name }, words) })))
    }
    if (motion) return [ended(motion)]
    if (kind === 'minutes') return [await (date ? (theirs ? Locale.MotionMinutesNamed.text({ date, name: theirs }, words) : Locale.MotionMinutes.text({ date }, words)) : Locale.MotionMinutesLast.text({}, words))]
    if (kind === 'amendment' && title) return [await (decidesAmendments(body) ? Locale.MotionAmendment : Locale.MotionAmendmentAdvice).text({ what: title }, words)]
    return null
  }
  const by = kind === 'minutes' ? null : kind === 'report' ? reporter : (moverName ?? (mover ? (names.get(mover) ?? (await Locale.AMember.text({}, words))) : null))
  const reads = async () => {
    const what = await asked()
    if (what === null) return null
    const [before, after] = aroundWhat(await sentenceOf((its, words) => (by ? (isMade ? Locale.Moved : Locale.Moves) : isPast ? Locale.MovedByNobody : Locale.MotionOfNobody).text(its, words), locale), by ?? '', typeof what[0] === 'string' ? what[0] : '')
    const pieces = [before, ...what, after].filter((piece) => piece !== '')
    // Words that come together are one piece.
    return pieces.reduce<(string | OpenInWords)[]>((all, piece) => (typeof piece === 'string' && typeof all.at(-1) === 'string' ? [...all.slice(0, -1), `${all.at(-1) as string}${piece}`] : [...all, piece]), [])
  }
  const from = () => {
    const brings = item.year?.from && Locale.BroughtBy.text({ who: bringerInSentence(item.year.from, locale) }, words)
    if (kind !== 'report') return by ? Locale.From.text({ name: by }, words) : (brings ?? null)
    if (item.year?.as === 'between' || isTalk({ kind, year: item.year })) return brings ?? null
    return !title ? null : by ? Locale.ReportFrom.text({ name: by }, words) : Locale.ItemReportPlain.text({}, words)
  }
  const { asks, recommends } = item
  const since = async () => {
    if (asks) return askedInWords(asks, await whoInSentence(asks, locale), locale)
    if (!fromOutcome) return null
    if (item.tasks) return Locale.FromLastMeetingWork.text({ committee: inTheirWords(fromCommittee ?? '', locale) }, words)
    if (fromOutcome === 'referred') return fromCommittee ? sentInWords(inTheirWords(fromCommittee, locale), item, locale) : (kind === 'report' ? Locale.FromLastMeetingReferred : Locale.FromLastMeetingSent).text({}, words)
    return ({ postponed: Locale.FromLastMeetingPostponed, 'not-yet': Locale.FromLastMeetingNotYet, tabled: Locale.FromLastMeetingTabled, passed: Locale.FromLastMeetingPassed } as Partial<Record<Outcome, typeof Locale.FromLastMeeting>>)[fromOutcome]?.text({}, words) ?? Locale.FromLastMeeting.text({}, words)
  }
  /** Of an election nobody has decided yet, whoever stands in it. */
  const standing = async () => {
    const isOpen = kind === 'election' && item.id && !item.outcome
    const [those, before] = isOpen ? [stands?.get(item.id!), elected?.get(item.id!)] : []
    return { atMeeting: null, notes: [...(before ? [await filledInWords(before, { locale, timeZone })] : []), ...(those ? [await Locale.WhoStands.text({ names: new Intl.ListFormat(locale).format(those), count: those.length }, words)] : [])] }
  }
  const changing = async (): Promise<string[]> => {
    if (isPast || item.outcome) return []
    if (kind === 'minutes') return [...(suggested?.get(minutesOf ?? '') ?? [])]
    const day = kind === 'amendment' && item.draft ? days?.get(item.draft) : undefined
    return day ? [await takesEffectOn(day, locale)] : kind === 'motion' ? tiesInWords(tiesOf(item), { filled: filled ?? null, days, locale }) : []
  }
  /** What a committee was asked in words, and what it said of that; and whose approval a draft waits for. */
  const between = async (): Promise<string[]> => {
    if (isPast) return []
    // On an agenda of their own that is whoever meets.
    const theirs = asks && recommends ? await recommendationInWords(recommends, fromCommittee ? inTheirWords(fromCommittee, locale) : await whoInSentence({ body, bodyName: around.bodyName ?? null }, locale), locale) : null
    const words_ = asks?.words ? await Locale.TheyAsked.text({ words: ended(asks.words) }, words) : null
    return [words_, theirs, ...(asks ? [] : await approvedInWords(item, locale))].filter((one) => one !== null)
  }
  const other = async (): Promise<ItemInWords['otherWords']> => {
    const after = recommends?.what === 'other-words' && !isPast && (asks || !item.outcome) ? recommends.words : undefined
    const before = after && (await asked())?.map((piece) => (typeof piece === 'string' ? piece : piece.says)).join('')
    if (!after || !before) return null
    const [first, then] = await Promise.all([before, after].map((one) => thatIs(ended(one), locale)))
    return { before: first, after: then }
  }
  const [called, pieces, whose, before, blanks, changes, said, otherWords, tasks, parts, itsYear] = await Promise.all([titled(), reads(), from(), since(), filled ? saysOfBlanks(filled, by, locale) : standing(), changing(), between(), other(), Promise.all((item.tasks ?? []).map((task) => taskStands(task, locale))), partsOf(item, locale), isPast ? [] : byTheYear(item, around)])
  const read = pieces && pieces.map((piece) => (typeof piece === 'string' ? piece : piece.says)).join('')
  return { title: called, motion: read, pieces, ...blanks, notes: [...itsYear, ...blanks.notes, ...said], changes, by, isNamed: read !== null && by !== null, from: whose, since: before, otherWords, tasks, parts, policies: policiesOf(item) }
}
