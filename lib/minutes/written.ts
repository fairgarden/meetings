import { Locale } from '@fairgarden/meetings/app/_locales'
import { inSentence, inTheirWords, itemInWords, whoInSentence, type Around } from '../in-words.ts'
import type { LanguageTag } from '../languages.ts'
import type { Because } from '../live/kinds.ts'
import { movedInWords } from '../live/screen.ts'
import { capital, ended, withOneEnd, withoutEnd } from '../motion-words.ts'
import { taskStands, workMoved } from '../referrals/in-words.ts'
import { asDate } from '../times.ts'
import type { Called, Cast, Entry, Minutes, Officer, Round, Said, SaidElection, SaidMotion, Somebody } from './kinds.ts'

const WHY = { bylaws: Locale.MinutesWhyBylaws, changed: Locale.MinutesWhyChanged, unsent: Locale.MinutesWhyUnsent, purpose: Locale.MinutesWhyPurpose, 'no-second': Locale.MinutesUnseconded } satisfies Record<Because, unknown>

/**
 * The minutes in sentences, in the reader's language: one and the same on the
 * page, on paper, and in an email. All of it is in the past, as it is about
 * something that is over.
 */

/** How something ended, for the glyph beside it. */
export type EndAs = 'done' | 'not' | 'open'

export interface WrittenRound {
  name: string
  lines: readonly { name: string; votes: number }[]
  /** What the tellers said besides. */
  says: string
}

/** One thing that was done: what it was, and what became of it. The two are never parted by a page. */
export interface Paragraph {
  key: string
  /** Of a motion: which it was. */
  motion: string | null
  says: string
  end: { says: string; as: EndAs } | null
  /** How the vote went, and what else there is to it: each a sentence or two. */
  more: readonly string[]
  /** One under another: each correction. */
  list: readonly string[]
  rounds: readonly WrittenRound[]
}

export interface WrittenEntry {
  id: string
  /** By this number it is found again after the minutes. */
  nth: number
  title: string
  said: readonly Paragraph[]
  summary: string | null
  /** What goes with it and is after the minutes. */
  attached: readonly string[]
  entry: Entry
}

export interface Written {
  /** A paragraph each: what met, when, where, and who chaired; how many there were; and who, where that is said. */
  opening: readonly string[]
  /** What was done before anything on the agenda was up. */
  first: readonly Paragraph[]
  parts: readonly { section: string | null; entries: readonly WrittenEntry[] }[]
  /** What nobody got to. */
  left: { says: string; titles: readonly string[] } | null
  /** When the next one is, and when this one was over. */
  closing: readonly string[]
  chair: { name: string; position: string | null } | null
  secretary: { name: string; position: string | null } | null
}

const tidied = ({ says, end, more, list, rounds, ...one }: Paragraph): Paragraph => ({
  ...one,
  says: withOneEnd(says),
  end: end && { ...end, says: withOneEnd(end.says) },
  more: more.map(withOneEnd),
  list: list.map(withOneEnd),
  rounds: rounds.map((round) => ({ ...round, says: withOneEnd(round.says) })),
})

const yesOrNo = (is: boolean) => (is ? ('yes' as const) : ('no' as const))

/** What is the same for every sentence of one meeting's minutes. */
const wordsFor = (minutes: Pick<Minutes, 'body' | 'timeZone' | 'dates' | 'called'>, locale: LanguageTag) => {
  const words = { locale }
  const { timeZone } = minutes
  const around: Around = { locale, timeZone, body: minutes.body, dates: new Map(Object.entries(minutes.dates).map(([code, date]) => [code, { at: new Date(date), called: minutes.called?.[code] }])), names: new Map() }
  const all = (names: readonly string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(names)
  const at = (instant: string) => ({ value: new Date(instant), timeZone })
  const nameOf = async ({ name }: Somebody) => name ?? (await Locale.AMember.text({}, words))
  const titleOf = async (called: Called) => (await itemInWords(called, around)).title

  const withPosition = async (who: Officer) => {
    const [name, position] = [await nameOf(who), who.positions[0]]
    return position ? Locale.MinutesOfficer.text({ name, position }, words) : name
  }

  const moved = async ({ kind, called, by, committee, until, lasts, on, isMoreTime, work }: SaidMotion): Promise<string> => {
    const name = by && (await nameOf(by))
    if (work) return Locale.MinutesWork.text({ what: withoutEnd(await workMoved(work, (one) => inTheirWords(one, locale), locale, 'went')) }, words)
    if (called) {
      const { motion } = await itemInWords({ ...called, moverName: name }, around, { isMade: true, isPast: true })
      if (motion) return motion
    }
    const its = { named: yesOrNo(name !== null), by: name ?? '' }
    if (kind === 'point-of-order') return Locale.MinutesMovedPointOfOrder.text(its, words)
    if (kind === 'privilege') return Locale.MinutesMovedPrivilege.text(its, words)
    if (kind === 'suspend-rules') return Locale.MinutesMovedSuspendRules.text(its, words)
    if (kind === 'inquiry') return Locale.MinutesMovedInquiry.text(its, words)
    return movedInWords({ kind, committee, until, lasts, ...(isMoreTime ? { recommends: { what: 'more-time' } } : {}) }, { by: name, what: on }, locale)
  }

  const untilWhen = async (until: string) => (until === 'next' ? Locale.UntilNext.text({}, words) : until === 'later' ? Locale.UntilLater.text({}, words) : until)

  const endedAs = async ({ kind, end, work }: SaidMotion): Promise<Paragraph['end']> => {
    const { outcome, isAmended, committee, reportsOn, until, isRefused, unmet = [] } = end
    if (work) return null
    const amended = yesOrNo(isAmended === true)
    const isAgreed = outcome === 'adopted'
    if (kind === 'point-of-order') return { says: await (isAgreed ? Locale.MinutesChairAgreed : Locale.MinutesChairDisagreed).text({}, words), as: isAgreed ? 'done' : 'not' }
    if (kind === 'privilege') return { says: await (isAgreed ? Locale.MinutesGranted : Locale.MinutesNotGranted).text({}, words), as: isAgreed ? 'done' : 'not' }
    if (kind === 'appeal' && (isAgreed || outcome === 'lost')) return { says: await (isAgreed ? Locale.MinutesRulingStood : Locale.MinutesRulingOverturned).text({}, words), as: isAgreed ? 'done' : 'not' }
    if (kind === 'object-to-considering' && isAgreed) return { says: await Locale.MinutesConsidered.text({}, words), as: 'open' }
    // A question has an answer, and nobody votes on it.
    if (kind === 'inquiry') return null
    switch (outcome) {
      case 'adopted':
        return { says: await Locale.MinutesAdopted.text({ amended }, words), as: 'done' }
      case 'lost':
        return { says: await Locale.MinutesLost.text({ amended }, words), as: 'not' }
      case 'referred': {
        const where = committee ? inTheirWords(committee, locale) : await Locale.ACommittee.text({}, words)
        return { says: await (reportsOn ? Locale.MinutesReferredBy.text({ where, date: asDate(reportsOn) }, words) : Locale.MinutesReferred.text({ where }, words)), as: 'open' }
      }
      case 'postponed':
        return { says: await Locale.MinutesPostponed.text({ until: await untilWhen(until ?? 'next') }, words), as: 'open' }
      case 'not-yet':
        return { says: await Locale.MinutesNotYet.text({ why: unmet.join(' ') }, words), as: 'open' }
      case 'tabled':
        return { says: await Locale.MinutesTabled.text({}, words), as: 'open' }
      case 'withdrawn':
        return { says: await Locale.MinutesWithdrawn.text({}, words), as: 'not' }
      case 'unseconded':
        return { says: await Locale.MinutesUnseconded.text({}, words), as: 'not' }
      case 'dropped':
        return { says: await (isRefused ? Locale.MinutesRefused : Locale.MinutesDropped).text({}, words), as: 'not' }
      default:
        return { says: await Locale.MinutesUnreached.text({}, words), as: 'open' }
    }
  }

  /** What there was besides the votes themselves. Of hands there is nothing but those. */
  const tellersSay = async ({ cast, needed, blank, notCounted, whyNotCounted }: Cast, { isHands = false, votes = cast }: { isHands?: boolean; /** What all of them come to, which is more than the ballots where each has several names on it. */ votes?: number } = {}): Promise<string[]> => [
    ...(isHands ? [] : [await (votes > cast ? Locale.MinutesCastBallots : Locale.MinutesCast).text({ cast }, words), ...(needed === null ? [] : [await Locale.MinutesNeeded.text({ needed }, words)])]),
    ...(blank > 0 ? [await Locale.MinutesBlank.text({ count: blank }, words)] : []),
    ...(notCounted > 0 ? [await (whyNotCounted ? Locale.MinutesNotCountedWhy.text({ count: notCounted, why: ended(whyNotCounted) }, words) : Locale.MinutesNotCounted.text({ count: notCounted }, words))] : []),
  ]
  const dropped = (those: readonly string[]) => Promise.all(those.map((why) => Locale.MinutesBallotDropped.text({ why: ended(why) }, words)))

  const votesOf = async ({ method, count, ballot, roll, work }: SaidMotion): Promise<string | null> => {
    if (work) return null
    const counted = count && (await (count.abstained && !ballot ? Locale.MinutesCountAbstained.text({ yes: count.for, no: count.against, abstained: count.abstained }, words) : Locale.MinutesCount.text({ yes: count.for, no: count.against }, words)))
    if (method === 'consent') return Locale.MinutesNoObjection.text({}, words)
    if (ballot) return [await Locale.MinutesByBallot.text({}, words), counted, ...(await tellersSay(ballot))].filter(Boolean).join(' ')
    if (roll) {
      const by = await Promise.all([
        roll.yes.length > 0 ? Locale.MinutesRollYes.text({ names: all(roll.yes) }, words) : null,
        roll.no.length > 0 ? Locale.MinutesRollNo.text({ names: all(roll.no) }, words) : null,
        roll.abstain.length > 0 ? Locale.MinutesRollAbstained.text({ names: all(roll.abstain) }, words) : null,
        roll.nameless > 0 ? Locale.MinutesNameless.text({ count: roll.nameless }, words) : null,
      ])
      return [counted, ...by].filter(Boolean).join(' ')
    }
    return counted
  }

  const ofMotion = async (motion: SaidMotion): Promise<Paragraph> => {
    const { id, words: asSaid, ruling, why, belongs, letThrough } = motion
    const [says, end, votes] = await Promise.all([moved(motion), endedAs(motion), votesOf(motion)])
    const more = await Promise.all([
      asSaid ? Locale.MinutesAsSaid.text({ words: ended(asSaid) }, words) : null,
      votes,
      ...(await dropped(motion.dropped)),
      belongs ? Locale.MinutesBelongs.text({}, words) : null,
      why ? WHY[why].text({}, words) : null,
      ruling ? Locale.MinutesRuling.text({ words: ended(ruling) }, words) : null,
      letThrough ? Locale.MinutesLetThrough.text({ words: ended(letThrough) }, words) : null,
    ])
    return { key: id, motion: id, says, end, more: more.filter((one) => one !== null), list: [], rounds: [] }
  }

  const ofRound = async ({ nth, method, lines, tellers }: Round, many: number): Promise<WrittenRound> => {
    const isHands = method === 'hands'
    return { name: await (!isHands ? Locale.MinutesRound.text({ nth }, words) : many > 1 ? Locale.MinutesRoundHandsNth.text({ nth }, words) : Locale.MinutesRoundHands.text({}, words)), lines, says: (await tellersSay(tellers, { isHands, votes: lines.reduce((sum, one) => sum + one.votes, 0) })).join(' ') }
  }

  const ofElection = async (its: SaidElection): Promise<Paragraph> => {
    const { stood, rounds, declared, elected, refused, from, until, left } = its
    const term = from && until ? ('both' as const) : from ? ('from' as const) : until ? ('until' as const) : ('none' as const)
    const day = (date: string | null) => asDate(date ?? until ?? from ?? '1970-01-01')
    return {
      key: 'election',
      motion: null,
      says: stood.length > 0 ? await Locale.MinutesStood.text({ names: all(stood) }, words) : await Locale.MinutesNobodyStood.text({}, words),
      end: elected.length > 0 ? { says: await Locale.MinutesElected.text({ names: all(elected), count: elected.length, term, from: day(from), until: day(until) }, words), as: 'done' } : { says: await Locale.MinutesNobodyElected.text({}, words), as: 'open' },
      more: [
        ...(its.belongs ? [await Locale.MinutesBelongs.text({}, words)] : []),
        ...(declared.length > 0 ? [await Locale.MinutesElectedAlone.text({}, words)] : []),
        ...(await dropped(its.dropped)),
        ...(refused.length > 0 ? [await Locale.MinutesDidNotTakeIt.text({ names: all(refused) }, words)] : []),
        ...(left > 0 ? [await Locale.MinutesSeatsLeft.text({ count: left }, words)] : []),
      ],
      list: [],
      rounds: await Promise.all(rounds.map((round) => ofRound(round, rounds.length))),
    }
  }

  const inFull = async (said: Said): Promise<Paragraph> => {
    const plain = { motion: null, end: null, more: [], list: [], rounds: [] }
    switch (said.said) {
      case 'motion':
        return ofMotion(said)
      case 'election':
        return ofElection(said)
      case 'report': {
        const attached = yesOrNo(said.isAttached)
        if (said.tasks) return { ...plain, key: 'report', says: await Locale.MinutesWorkStood.text({}, words), list: await Promise.all(said.tasks.map((task) => taskStands(task, locale))), more: said.isAttached ? [await Locale.MinutesReportAttached.text({}, words)] : [] }
        if (said.did) return { ...plain, key: 'report', says: await Locale.MinutesDid.text({}, words), list: await Promise.all(said.did.map(({ title, day }) => Locale.DoneOn.text({ title, date: asDate(day) }, words))) }
        if (said.isTalk) return { ...plain, key: 'report', says: await Locale.MinutesTalked.text({}, words), more: said.isAttached ? [await Locale.MinutesReportAttached.text({}, words)] : [] }
        if (said.committee && said.recommends) {
          const { what, words: other = '' } = said.recommends
          return { ...plain, key: 'report', says: await Locale.MinutesRecommended.text({ committee: capital(inTheirWords(said.committee, locale), locale), what, has: yesOrNo(other !== ''), words: withoutEnd(other) }, words), more: said.isAttached ? [await Locale.MinutesReportAttached.text({}, words)] : [] }
        }
        return { ...plain, key: 'report', says: await (said.committee ? Locale.MinutesReportCommittee.text({ committee: said.committee, attached }, words) : said.by ? Locale.MinutesReportBy.text({ name: said.by, attached }, words) : Locale.MinutesReport.text({ attached }, words)) }
      }
      case 'sent': {
        const { asks } = said.called
        const { motion } = await itemInWords({ ...said.called, moverName: said.by && (await nameOf(said.by)) }, around, { isMade: true, isPast: true })
        return { ...plain, key: 'sent', says: await Locale.MinutesSentHere.text({ who: await whoInSentence(asks!, locale), date: at(asks!.at) }, words), list: motion ? [motion] : [] }
      }
      case 'minutes': {
        const count = said.corrections.length
        const list = await Promise.all(said.corrections.map(({ about, words: right }) => (about ? Locale.MinutesCorrectionAbout.text({ about, words: right }, words) : right)))
        return { ...plain, key: 'minutes', says: await (count > 0 ? Locale.MinutesCorrected.text({ count }, words) : Locale.MinutesApproved.text({}, words)), list }
      }
      case 'resigned':
        return { ...plain, key: 'resigned', says: await Locale.MinutesResigned.text({ names: all(await Promise.all(said.who.map(nameOf))), position: said.position }, words) }
    }
  }

  const paragraph = async (said: Said): Promise<Paragraph> => tidied(await inFull(said))

  return { around, words, all, at, nameOf, titleOf, withPosition, paragraph }
}

/** One motion, or whatever else, by itself: for where it is edited, and in a list of decisions. */
export const saidInWords = (minutes: Pick<Minutes, 'body' | 'timeZone' | 'dates' | 'called'>, said: Said, locale: LanguageTag): Promise<Paragraph> => wordsFor(minutes, locale).paragraph(said)

/** What the documents don't have, where somebody took part from elsewhere. */
const ELSEWHERE = { no: Locale.MinutesElsewhere, call: Locale.MinutesElsewhereJoined } as const

export const writtenMinutes = async (minutes: Minutes, locale: LanguageTag, { attachedOf }: { /** What of an entry is after the minutes, in words. */ attachedOf?: (entry: Entry) => Promise<string[]> } = {}): Promise<Written> => {
  const { words, all, at, nameOf, titleOf, withPosition, paragraph } = wordsFor(minutes, locale)
  const { kind, purpose, startsAt, startedAt, adjournedAt, place, byCall, chair, secretary, there, online, guests, quorum, names, next } = minutes
  const where = place ? (byCall ? ('both' as const) : ('place' as const)) : byCall ? ('call' as const) : ('none' as const)
  const at_ = place ? inSentence(place, { locale }) : ''
  const presides = async () => {
    if (chair && secretary) return Locale.MinutesChairedAndKept.text({ chair: await withPosition(chair), secretary: await withPosition(secretary) }, words)
    if (chair) return Locale.MinutesChaired.text({ chair: await withPosition(chair) }, words)
    return secretary ? Locale.MinutesKept.text({ secretary: await withPosition(secretary) }, words) : null
  }
  const together = async (those: readonly (Promise<string> | string | null | Promise<string | null>)[]) => (await Promise.all(those)).filter((one) => one !== null).join(' ')
  const held = await together([
    Promise.resolve(whoInSentence(minutes, locale)).then((who) => Locale.MinutesHeld.text({ kind, who, date: at(startedAt ?? startsAt), where, place: at_ }, words)),
    purpose ? Locale.MinutesPurpose.text({ purpose }, words) : null,
    startedAt ? Locale.MinutesBegan.text({ time: at(startedAt) }, words) : null,
    presides(),
  ])
  const many = await together([
    Locale.MinutesPresent.text({ count: there, online }, words),
    minutes.elsewhere ? ELSEWHERE[minutes.elsewhere].text({}, words) : null,
    guests > 0 ? Locale.MinutesGuests.text({ count: guests }, words) : null,
    !quorum ? null : quorum.never ? Locale.MinutesNever.text({}, words) : (quorum.isEnough ? Locale.MinutesQuorum : Locale.MinutesNoQuorum).text({ count: quorum.needed }, words),
  ])
  const who = await together([
    names && names.voting.length > 0 ? Locale.MinutesWhoVoted.text({ names: all(names.voting) }, words) : null,
    names && names.guests.length > 0 ? Locale.MinutesWhoGuests.text({ names: all(names.guests) }, words) : null,
    names && names.nameless > 0 ? Locale.MinutesNameless.text({ count: names.nameless }, words) : null,
  ])
  let nth = 0
  const parts = []
  for (const { section, entries } of minutes.parts) {
    const own: WrittenEntry[] = []
    for (const entry of entries) {
      nth += 1
      own.push({ id: entry.id, nth, title: await titleOf(entry.called), said: await Promise.all(entry.said.map(paragraph)), summary: entry.summary, attached: (await attachedOf?.(entry)) ?? [], entry })
    }
    parts.push({ section, entries: own })
  }
  const closing = await Promise.all([
    next ? (next.place ? Locale.MinutesNextAt.text({ date: at(next.startsAt), place: inSentence(next.place, { locale }) }, words) : Locale.MinutesNext.text({ date: at(next.startsAt) }, words)) : null,
    adjournedAt ? Locale.MinutesAdjourned.text({ time: at(adjournedAt) }, words) : null,
  ])
  const signs = async (who: Officer | null) => who && { name: await nameOf(who), position: who.positions[0] ?? null }
  return {
    opening: [held, many, who].filter(Boolean).map(withOneEnd),
    first: await Promise.all(minutes.opening.map(paragraph)),
    parts,
    left: minutes.left.length > 0 ? { says: await Locale.MinutesLeft.text({}, words), titles: await Promise.all(minutes.left.map(titleOf)) } : null,
    closing: closing.filter((one) => one !== null).map(withOneEnd),
    chair: await signs(chair),
    secretary: await signs(secretary),
  }
}
