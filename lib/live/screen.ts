import { filledInWords, inTheirWords, itemInWords, namesAt, nameOfMeeting, nameOfWho, type Around } from '../in-words.ts'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { valueInWords, openBlanks } from '../blanks.ts'
import { inSections } from '../agenda-order.ts'
import type { LanguageTag } from '../languages.ts'
import { isFilledAlready } from '../ballots/filled.ts'
import { BLANK, NOT_COUNTED } from '../ballots/kinds.ts'
import { becameOf, isAtOnce, purposeOf } from '../kinds.ts'
import type { Ahead } from '../decisions/ahead.ts'
import { takesEffectOn } from '../decisions/words.ts'
import { thatIs } from '../motion-sentences.ts'
import { capital, ended } from '../motion-words.ts'
import { recommendationInWords } from '../referrals/in-words.ts'
import { asDate, isDay } from '../times.ts'
import { saidChange } from './aloud.ts'
import type { File, Item, Meeting } from '../meetings.ts'
import { howMany } from './balloting.ts'
import { countOfElection, elected, roundOf, seatsLeft, standing, stillIn, undeclared, wantsSecond as isUnseconded } from './electing.ts'
import { answersTo, calledOf, countOf, inLine, isMain, isOfExecutive, isSmall, notSentOf, pileOf, quorumOf, rollOf, takesOf, topOf, votersOf, wantsSecond, type Held, type HeldMotion } from './held.ts'
import { isBecause, type Step } from './kinds.ts'
import { asText, inTurn } from './rewording.ts'
import { changeOf, oneByOne } from './screen-pages.ts'
import type { Screen, ShownBallot, ShownDecision, ShownElection, ShownItem, ShownMotion, ShownResult } from './screen-shape.ts'
import { itemOf, passedOver, sectionAt } from './steps.ts'

/**
 * What the screen in the room shows (`screen-shape.ts`), worked out from the rows of a meeting: the
 * one thing that the API answers, that goes from window to window, and that
 * every page of a meeting is drawn from.
 *
 * Whoever is in the room can read all of it, so there is nothing in it that
 * they may not: not a word of a motion that the secretary has not read, only
 * that somebody has one; nobody's account, and no reason why somebody is not
 * there; not what somebody said of themselves before their name was called; and
 * nothing of the secretary's notes.
 */

/** What it takes to say it, that the rows of the meeting itself don't have. */
export interface AroundScreen {
  locale: LanguageTag
  timeZone: string
  dates: Around['dates']
  files: readonly File[]
  /** What was decided at the meeting whose minutes are up. */
  decided: readonly ShownDecision[] | null
  /** Who gives the report of each committee that has one: see `referrals/heads.ts`. */
  givers?: ReadonlyMap<string, string | null>
  /** Who was elected before after all, by the item of an election: see `ballots/filled.ts`. */
  filled?: Around['filled']
  /** What each thing there was about, for a correction of something that is not among those. */
  titles?: ReadonlyMap<string, string>
  /** What comes of each correction, by its id: see `minutes/worked-out.ts`. */
  comes?: ReadonlyMap<string, string>
  /** The change to the documents that is up. Null where it could not be had, and undefined where what is up is none. */
  change?: Ahead | null
  /** Where the page of the meeting is, as somebody would type it. */
  address: string
  next: Pick<Meeting, 'startsAt' | 'place'> | null
  now: Date
}

const NAMED = { yes: 'yes', no: 'no', me: 'me' } as const

/** How one that is no main motion reads, or what whoever makes it says. */
export const movedInWords = async (motion: Pick<HeldMotion, 'kind' | 'committee' | 'until' | 'lasts'> & Partial<Pick<HeldMotion, 'recommends'>>, { by, what, about, isAloud = false }: { by: string | null; what?: string | null; /** What it is about is called, where nothing over it says that. */ about?: string | null; isAloud?: boolean }, locale: LanguageTag): Promise<string> => {
  const words = { locale }
  const its = { named: isAloud ? NAMED.me : by ? NAMED.yes : NAMED.no, by: by ?? '', it: about ? await Locale.ThatOneNamed.text({ title: about }, words) : await Locale.ThatOne.text({}, words) }
  const { committee, until, lasts } = motion
  switch (motion.kind) {
    case 'amend':
      return Locale.MovedAmend.text(its, words)
    case 'refer':
      return (motion.recommends?.what === 'more-time' ? Locale.MovedMoreTime : Locale.MovedRefer).text({ ...its, where: committee ? inTheirWords(committee, locale) : await Locale.ACommittee.text({}, words), has: isDay(until) ? NAMED.yes : NAMED.no, date: asDate(isDay(until) ? until : '1970-01-01') }, words)
    case 'postpone':
      return Locale.MovedPostpone.text({ ...its, until: until && until !== 'later' && until !== 'next' ? until : await (until === 'later' ? Locale.UntilLater : Locale.UntilNext).text({}, words) }, words)
    case 'postpone-indefinitely':
      return Locale.MovedPostponeIndefinitely.text(its, words)
    case 'limit-debate':
      return Locale.MovedLimitDebate.text(its, words)
    case 'close-debate':
      return Locale.MovedCloseDebate.text(its, words)
    case 'table':
      return Locale.MovedTable.text(its, words)
    case 'orders-of-the-day':
      return Locale.MovedOrdersOfTheDay.text(its, words)
    case 'privilege':
      return Locale.MovedPrivilege.text(its, words)
    case 'recess':
      return lasts ? Locale.MovedRecessFor.text({ ...its, minutes: lasts }, words) : Locale.MovedRecess.text(its, words)
    case 'adjourn':
      return Locale.MovedAdjourn.text(its, words)
    case 'fix-time':
      return Locale.MovedFixTime.text(its, words)
    case 'point-of-order':
      return Locale.MovedPointOfOrder.text(its, words)
    case 'appeal':
      return Locale.MovedAppeal.text(its, words)
    case 'suspend-rules':
      return Locale.MovedSuspendRules.text(its, words)
    case 'object-to-considering':
      return Locale.MovedObjectToConsidering.text(its, words)
    case 'divide-question':
      return Locale.MovedDivideQuestion.text(its, words)
    case 'by-paragraph':
      return Locale.MovedByParagraph.text(its, words)
    case 'divide-assembly':
      return Locale.MovedDivideAssembly.text(its, words)
    case 'how-to-vote':
      return Locale.MovedHowToVote.text(its, words)
    case 'close-nominations':
      return Locale.MovedCloseNominations.text(its, words)
    case 'withdraw':
      return Locale.MovedWithdraw.text(its, words)
    case 'inquiry':
      return Locale.MovedInquiry.text(its, words)
    case 'take-from-table':
      return Locale.MovedTakeFromTable.text(its, words)
    case 'rescind':
      return Locale.MovedRescind.text(its, words)
    case 'change-adopted':
      return Locale.MovedChangeAdopted.text(its, words)
    case 'discharge-committee':
      return Locale.MovedDischargeCommittee.text(its, words)
    case 'reconsider':
      return Locale.MovedReconsider.text({ ...its, what: what ?? '' }, words)
    case 'main':
      return Locale.MotionOfNobody.text({ what: '', as: 'that' }, words)
  }
}
/** Whose motion it is, by name. The other words that a committee recommends are its own; the motion itself stays whoever's it was. */
export const moverOf = async ({ mover, moverName, ...motion }: Pick<HeldMotion, 'mover' | 'moverName'> & Partial<Pick<HeldMotion, 'kind' | 'fromCommittee'>>, names: ReadonlyMap<string, string>, locale: LanguageTag): Promise<string | null> =>
  motion.kind === 'amend' && motion.fromCommittee && !mover && !moverName ? capital(inTheirWords(motion.fromCommittee, locale), locale) : moverName ?? (mover ? (names.get(mover) ?? (await Locale.AMember.text({}, { locale }))) : null)

/** The item that a motion is what for, or that the words of one are read as those of. */
const itemWith = (motion: HeldMotion, item: Item | undefined): Parameters<typeof itemInWords>[0] => ({
  ...(item ?? { kind: 'motion', title: motion.title, motion: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null, reporter: null }),
  // One about a change to the documents, or an election, has words of its own as long as nobody gave it others.
  ...(motion.words || motion.filled ? { motion: motion.words, filled: motion.filled } : {}),
  mover: motion.mover,
  moverName: motion.moverName,
})

/** What was moved, before and after, each as a sentence of its own: it stands under who moved it, and doesn't go on from that. */
const inBoth = async ({ before, after }: { before: string; after: string }, locale: LanguageTag) => {
  const [first, then] = await Promise.all([before, after].map((words) => thatIs(words, locale)))
  return { before: first, after: then }
}

/** `changing` is the item whose motion changes the documents. */
const shownMotion = async (held: Held, motion: HeldMotion, around: Around, { changing }: { changing?: string } = {}): Promise<ShownMotion> => {
  const { locale, names } = around
  const { id, kind, title, state, committee } = motion
  const item = held.items.find((one) => one.id === motion.item)
  const by = await moverOf(motion, names, locale)
  // One that waits is about whatever is before the meeting.
  const about = motion.on === null ? (state === 'written' && !isMain(kind) ? topOf(held.motions) : undefined) : held.motions.find((one) => one.id === motion.on)
  const own = isMain(kind) && (motion.words || motion.filled || motion.isItems) ? await itemInWords(itemWith(motion, motion.isItems ? item : undefined), around, { isMade: motion.state !== 'written' }) : undefined
  const aboutItem = about?.isItems ? held.items.find((one) => one.id === about.item) : undefined
  const inBrief = async () => {
    const what = aboutItem ?? (about ? undefined : item)
    const called = what ? (await itemInWords(what, around)).title : (about?.title ?? null)
    return movedInWords(motion, { by, what: called, about: called }, locale)
  }
  const reads = own?.pieces ? [...own.pieces] : [await inBrief()]
  const small = isSmall(held)
  const open = motion.filled ? openBlanks(motion.filled)[0] : undefined
  const after = asText(motion, locale)
  // Of what a committee recommends with other words, those are what it votes on.
  const instead = motion.recommends?.what === 'other-words' ? motion.recommends.words : undefined
  const first = instead ? item && asText({ words: item.motion, filled: item.filled }, locale) : kind === 'amend' ? about && asText(about, locale) : motion.wordsFirst !== after ? motion.wordsFirst : null
  const then = instead ?? after
  const words = first && then ? await inBoth({ before: first, after: then }, locale) : null
  const answers = answersTo(held, id)
  const onRoll = state === 'voting' && motion.method === 'roll-call' ? rollOf(held) : []
  const waiting = onRoll.filter((one) => !answers.has(one.id))
  const calling = waiting.find((one) => one.id === held.meeting.calling) ?? waiting[0]
  const nameless = onRoll.length > 0 ? await Locale.AMember.text({}, { locale }) : ''
  const notSent = state === 'pending' || state === 'voting' ? (notSentOf(held, motion) ?? null) : null
  const count = state === 'voting' && motion.method === 'roll-call' ? countOf(answers.values()) : motion.for !== null && motion.against !== null ? { for: motion.for, against: motion.against, abstained: motion.abstained } : null
  return {
    id,
    kind,
    isChange: motion.isItems && item !== undefined && (item.kind === 'amendment' || item.id === changing),
    title: own?.title ?? title,
    reads,
    state: state === 'pending' || state === 'voting' ? state : 'over',
    second: motion.seconded ? 'seconded' : wantsSecond(motion, small) ? 'waits' : 'none',
    takes: takesOf(held, motion),
    asks: motion.asks,
    told: motion.told,
    needs: state === 'voting' ? needsShown(held, motion) : null,
    unmet: motion.unmet ?? (state === 'voting' ? (motion.needs?.unmet ?? []) : []),
    // For the committee itself that is what it is about to say.
    advised: motion.isItems && item?.recommends && item.fromCommittee && !item.asks ? await recommendationInWords(item.recommends, inTheirWords(item.fromCommittee, locale), locale) : null,
    notSent,
    isAsSent: motion.bylaws && isMain(kind) && notSent === null && motion.letThrough === null,
    letThrough: motion.letThrough,
    isClosed: motion.isClosed,
    words,
    blank: open
      ? { name: open.name, said: inTurn(motion.suggested, open.name, motion.turned.includes(open.name)).map(({ is, by: whose, isLost }) => ({ says: valueInWords(is, locale), by: whose, isLost: isLost === true })) }
      : null,
    says: isMain(kind) || kind === 'amend' || !motion.words ? null : ended(capital(motion.words, locale)),
    method: motion.method,
    outcome: motion.outcome,
    ruling: motion.ruling,
    why: isBecause(motion.why) ? motion.why : null,
    committee,
    count,
    roll: onRoll.length > 0 ? { calling: calling ? (calling.name ?? nameless) : null, left: waiting.length, answers: onRoll.map((one) => ({ name: one.name ?? nameless, answer: answers.get(one.id) ?? null })) } : null,
  }
}

/** What somebody wrote on their own page, as it will be on the screen: only for them, and for whoever keeps the meeting. */
export const writtenInWords = async (held: Held, motion: HeldMotion, around: Around): Promise<Pick<ShownMotion, 'reads' | 'says'>> => {
  const { reads, says } = await shownMotion(held, motion, around)
  return { reads, says }
}

/** What somebody says to make one that is about another: "I move to change “two benches” to “three benches”." */
export const aloudInWords = async (held: Held, motion: HeldMotion, around: Around): Promise<string> => {
  const { locale } = around
  const words = { locale }
  // One that waits is about whatever is before the meeting as it is made.
  const about = held.motions.find(({ id }) => id === motion.on) ?? topOf(held.motions)
  if (motion.kind === 'amend') {
    const now = asText(motion, locale)
    const said = saidChange(about ? asText(about, locale) : '', now)
    if (!said) return Locale.SayReads.text({ now }, words)
    if (!said.now) return Locale.SayTakeOut.text({ was: said.was }, words)
    return said.was ? Locale.SayChange.text({ was: said.was, now: said.now }, words) : Locale.SayAdd.text({ now: said.now, after: said.after }, words)
  }
  const item = about?.isItems ? held.items.find(({ id }) => id === about.item) : undefined
  const what = item ? (await itemInWords(item, around)).title : (about?.title ?? null)
  const says = await movedInWords(motion, { by: null, what, isAloud: true }, locale)
  return motion.words ? `${says} ${ended(capital(motion.words, locale))}` : says
}

/** How many votes it takes, where that is still so with those who are here. By ballot somebody can have voted from home: it is only said where that makes no difference. */
const needsShown = (held: Held, { needs, method }: HeldMotion): ShownMotion['needs'] => {
  if (!needs?.of) return null
  const { votes, of, always, by } = needs
  const isOfAll = by !== undefined && by.whose !== 'here'
  return isOfAll || (method !== 'ballot' && of === votersOf(held).length) ? { votes, of, ...(always ? { always } : {}), ...(by ? { by } : {}) } : null
}

/** The election that is up: who stands, by the names everybody knows. Who may not serve, and why, is the secretary's alone. */
const electionOn = async (held: Held, nameOf: (account: string | null) => string | null, { filled, locale, timeZone }: Pick<AroundScreen, 'filled' | 'locale' | 'timeZone'>): Promise<ShownElection | null> => {
  const its = held.elections.find(({ id }) => id === itemOf(held.meeting.step))
  if (!its) return null
  const before = filled?.get(its.id)
  // Nobody is asked to stand then: what is left to say is who has it.
  const isFilled = isFilledAlready(its, filled)
  return {
    title: its.title,
    state: its.state,
    seats: its.seats,
    left: isFilled ? 0 : seatsLeft(held, its),
    round: roundOf(held, its.id),
    filled: before && its.state !== 'decided' ? await filledInWords(before, { locale, timeZone }) : null,
    standing: (isFilled ? [] : stillIn(held, its.id)).map((one) => ({ name: one.name, by: one.fromCommittee ?? one.byName ?? (one.by !== null && one.by !== one.account ? nameOf(one.by) : null), waits: isUnseconded(one, its) })),
    elected: elected(held, its.id).map(({ name, takes }) => ({ name, isAsked: takes === null })),
  }
}

/** The ballot that is open: how many have voted, of how many. */
const ballotOn = (held: Held, up: ShownMotion | undefined): ShownBallot | null => {
  const ballot = undeclared(held)
  if (!ballot) return null
  const { method, state, round, election, words, seats, choices } = ballot
  const isElection = election !== null
  return { method, isOpen: state === 'open', round, what: isElection || !up ? words : (up.title ?? words), isElection, seats, names: isElection ? choices.map(({ name }) => name) : [], ...many(held, ballot) }
}
const many = (held: Held, ballot: Parameters<typeof howMany>[1]) => {
  const { voted, of } = howMany(held, ballot)
  return { voted, of }
}

/** What came of an election, or of one vote in it: the count is for the room from when the chair has said it. */
const resultOfElection = (held: Held, { election, ballot: which, until }: { election: string; ballot: string | null; until: string }): ShownResult | null => {
  const its = held.elections.find(({ id }) => id === election)
  if (!its) return null
  const ballot = held.ballots.find(({ id, state }) => id === which && state === 'declared')
  const round = ballot?.round
  const those = elected(held, election).filter((one) => ballot === undefined || one.round === round)
  const left = seatsLeft(held, its)
  const own = ballot ? countOfElection(held, ballot, held.counts, { runoff: 'everyone' }).tally.filter(({ votes, candidate }) => votes > 0 || candidate) : []
  return {
    what: 'elected',
    title: its.title,
    elected: those.map(({ name, takes }) => ({ name, isAsked: takes === null })),
    count: ballot
      ? {
          lines: own.map(({ name, votes }) => ({ name, votes })).sort((one, other) => other.votes - one.votes),
          cast: ballot.cast ?? 0,
          needed: ballot.needed ?? 0,
          blank: held.counts.find((one) => one.ballot === ballot.id && one.choice === BLANK)?.votes ?? 0,
          notCounted: held.counts.find((one) => one.ballot === ballot.id && one.choice === NOT_COUNTED)?.votes ?? 0,
          byHands: ballot.method === 'hands',
        }
      : null,
    left,
    again: left > 0 ? standing(held, election).map(({ name }) => name) : [],
    until,
  }
}

export const screenOf = async (held: Held, { locale, timeZone, dates, files, decided, givers, filled, titles, comes, change, address, next, now }: AroundScreen): Promise<Screen> => {
  const { meeting, sections, items, attendees, motions } = held
  const names = namesAt(attendees)
  const around: Around = { locale, timeZone, dates, names, body: meeting.body, bodyName: meeting.bodyName }
  const nameless = await Locale.AMember.text({}, { locale })
  const nameOf = (account: string | null) => (account ? (names.get(account) ?? nameless) : null)

  /** Who gives a report is said by name where one person heads the committee or holds the position it is of, and not at all where what it is called says it. */
  const giverOf = ({ reporter, title }: Item): string | null => {
    const otherwise = title ? reporter : null
    if (reporter === null) return otherwise
    // Some positions are called like a committee, and are held by somebody else.
    if (givers?.has(reporter)) return givers.get(reporter) ?? otherwise
    const holders = attendees.filter(({ positions }) => positions.includes(reporter))
    return holders.length === 1 && holders[0].name ? holders[0].name : otherwise
  }
  const passed = passedOver(held)
  const shown = async (item: Item, number: number | null, section: string | null): Promise<ShownItem> => {
    const own = files.filter((file) => file.item === item.id)
    const said = await itemInWords(item, around)
    const photos = own.filter(({ kind }) => kind === 'photo').length
    const written = item.report || (item.kind === 'amendment' && item.draft) ? 1 : 0
    return { id: item.id, number, section, title: said.title, by: item.kind === 'report' ? giverOf(item) : said.by, documents: own.length - photos + written, photos, ...becameOf(item), isPassed: passed.has(item.id) }
  }
  const parts = inSections(sections, items.filter(({ state }) => state === 'on'))
  const line = parts.flatMap(({ section, items: own }) => own.map((item) => ({ item, section: section?.name ?? null })))
  const agenda = await Promise.all(line.map(({ item, section }, nth) => shown(item, nth + 1, section)))
  const asked = await Promise.all(items.filter(({ state }) => state === 'asked').map((item) => shown(item, null, null)))

  const upId = itemOf(meeting.step)
  const upItem = items.find(({ id }) => id === upId)
  const isChanging = upItem?.kind === 'amendment' || change !== undefined
  const its = isChanging ? { changing: upItem?.id } : {}
  const up = async (): Promise<Screen['up']> => {
    if (!upItem) return null
    const item = agenda.find(({ id }) => id === upId) ?? (await shown(upItem, null, null))
    const wasMade = motions.some(({ item: its, isItems }) => isItems && its === upId)
    const said = await itemInWords(upItem, around, wasMade ? { isMade: true } : {})
    const isMinutes = upItem.kind === 'minutes'
    // Until that is decided nobody can say of the others that they are right after it.
    const apart = isAtOnce(upItem) && upItem.outcome === null ? line.flatMap(({ item: one }, nth) => (one.under === upId && one.work && one.outcome === null ? [agenda[nth].title] : [])) : []
    const sentAs = meeting.noticedAt !== null && upItem.sent !== null && 'version' in upItem.sent ? upItem.sent.version : null
    // What was read before it was up says nothing of what it reads now.
    const reads = change?.version != null && change.version === upItem.version ? change.version : null
    return {
      item,
      // The minutes are approved with nobody moving that, and what is a report is only heard.
      reads: isMinutes || upItem.kind === 'report' || !said.pieces ? null : [...said.pieces],
      since: said.since,
      words: wasMade ? null : said.otherWords,
      // One that somebody took out of the others is voted on as it reads.
      work: upItem.work && !isAtOnce(upItem) ? [] : said.parts.length > 0 ? said.parts.map(({ name, lines }) => ({ committee: name, tasks: lines.map(({ says }) => says) })) : said.tasks.length > 0 ? [{ committee: null, tasks: [...said.tasks] }] : [],
      isAtOnce: isAtOnce(upItem),
      apart: apart.length > 0 ? await Locale.VotedOnApart.text({ what: oneByOne(apart, locale), count: apart.length }, { locale }) : null,
      photos: files.filter((file) => file.item === upId && file.kind === 'photo').map(({ id, alt, caption, width, height }) => ({ id, alt, caption, width: width ?? 4, height: height ?? 3 })),
      isChange: isChanging,
      change: change ? changeOf(change.texts.map(({ title, before, after }) => ({ title, before: before ?? '', after: after ?? '' }))) : null,
      takesEffect: change?.effectiveOn ? await takesEffectOn(change.effectiveOn, locale) : null,
      isAsSent: reads !== null && reads === sentAs,
      isOtherwise: reads !== null && sentAs !== null && reads !== sentAs,
      decided: isMinutes && decided ? [...decided] : null,
      corrections: await Promise.all(
        upItem.corrections.map(async ({ id, about, words, wordsFirst = null, end = null, isDone = false, came = comes?.get(id) }) => {
          const title = about === null || decided?.some((one) => one.id === about) ? undefined : titles?.get(about)
          const says = title ? await Locale.MinutesCorrectionAbout.text({ about: title, words }, { locale }) : words
          return { id, about, words: isDone ? await Locale.CorrectionDoneBefore.text({ words: says }, { locale }) : says, comes: came || null, wordsFirst, end }
        })
      ),
      photo: meeting.shown?.photo ?? null,
      page: meeting.shown?.page ?? 0,
    }
  }

  const over = async (): Promise<Screen['over']> => {
    if (!meeting.over) return null
    if (meeting.over.what === 'recess') return meeting.over
    if (meeting.over.what === 'elected') return resultOfElection(held, meeting.over)
    const { motion: which, until } = meeting.over
    const motion = motions.find(({ id }) => id === which)
    return motion ? { what: 'result', motion: await shownMotion(held, motion, around, its), until } : null
  }

  const quorum = quorumOf(held)
  const called = meeting.step === 'roll' ? calledOf(held) : undefined
  const [pile, upNow, overNow, name, who] = await Promise.all([
    Promise.all(pileOf(motions).map((motion) => shownMotion(held, motion, around, its))),
    up(),
    over(),
    nameOfMeeting(meeting, { locale }),
    nameOfWho(meeting.body, meeting.bodyName, { locale }),
  ])
  return {
    meeting: meeting.code,
    revision: meeting.revision,
    address,
    now: now.toISOString(),
    state: meeting.state,
    step: meeting.step as Step | null,
    name,
    who,
    purpose: purposeOf(meeting),
    startsAt: meeting.startsAt.toISOString(),
    adjournedAt: meeting.adjournedAt?.toISOString() ?? null,
    timeZone,
    chair: nameOf(meeting.chair),
    secretary: nameOf(meeting.secretary),
    section: sectionAt(sections, items, meeting.step)?.name ?? null,
    quorum: quorum ? { ...quorum, officers: meeting.quorumSeen?.officers ?? null, isExecutive: isOfExecutive(held), inDocuments: meeting.quorumSeen?.inDocuments ?? false, unread: meeting.quorumSeen?.unread ?? false } : null,
    items: agenda,
    asked,
    isAgendaApproved: meeting.agendaApprovedAt !== null,
    roll: attendees.map((one) => ({ name: one.name ?? nameless, status: one.status === 'expected' ? 'waiting' : one.status, votes: one.votes, isCalled: one.id === called?.id })),
    up: upNow,
    pile,
    election: await electionOn(held, nameOf, { filled, locale, timeZone }),
    ballot: ballotOn(held, pile.at(-1)),
    over: overNow,
    hands: inLine(held).map(({ account, hasMotion }) => ({ name: nameOf(account)!, kind: hasMotion ? 'motion' : 'speak' })),
    next: next ? { startsAt: next.startsAt.toISOString(), place: next.place } : null,
  }
}

/** How many have a vote and are there: what a count can come to at most. */
export const mostVotes = (held: Held): number => votersOf(held).length
