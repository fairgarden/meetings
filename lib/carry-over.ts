import { inLine, inSections } from './agenda-order.ts'
import type { Filled } from './blanks.ts'
import type { Tie } from './decisions/kinds.ts'
import { forCommittees, isAllDone, type Approval, type AskedOf, type Effect, type ItemKind, type ItemState, type MeetingState, type Outcome, type Recommends, type Task, type WorkFor } from './kinds.ts'
import type { Correction } from './live/kinds.ts'
import type { HeldTo } from './matters.ts'
import { SECTION } from './section-names.ts'
import { addDays, isLongUntil } from './times.ts'
import type { FromYear } from './year/kinds.ts'

/**
 * A new meeting's agenda, begun from the last one of the same body: its minutes
 * to approve, the reports it had by whoever gives them, what it did not get
 * to, passed over, or put off to this one, and what it sent to a committee: the
 * motion itself, once, under the reports, for that committee to say on it what
 * it found out. What was dealt with, or let go, is not carried over.
 *
 * It reads and writes nothing by itself: `meetings.ts` gives it the last
 * meeting, and keeps what comes of it.
 */

/** What an item says, wherever it goes. */
export interface Says {
  kind: ItemKind
  title: string | null
  motion: string | null
  filled?: Filled | null
  about: string | null
  mover: string | null
  moverName: string | null
  reporter: string | null
  report: string | null
  draft: string | null
  minutesOf: string | null
  fromCommittee: string | null
  minutes: number | null
  /** What is to come of a motion in somebody's own words. */
  changes?: Tie[] | null
  effect: Effect | null
  /** It would change the bylaws, as somebody said at a meeting. */
  bylaws?: boolean
  /** Between a meeting and a committee: what of it was sent there, what the committee is asked, and what it said. See `referrals/`. */
  referral?: string | null
  asks?: AskedOf | null
  recommends?: Recommends | null
  /** Of a draft: whose approval it takes, whether everybody has to have its words before, and what a vote on it is held to. */
  approvals?: Approval[] | null
  wordForWord?: boolean | null
  heldTo?: HeldTo | null
  /** What goes to committees by it, for them to do; and of what one was sent, how each thing stands. */
  work?: WorkFor[] | null
  tasks?: Task[] | null
  /** The year brought it. */
  year?: FromYear | null
}
export interface LastItem extends Says {
  id: string
  position: number
  state: ItemState
  outcome: Outcome | null
  fromOutcome: Outcome | null
  /** The day of the meeting that is to have it back from a committee, where that is not the next one. */
  backOn?: string | null
  /** Of minutes: what was said to be not right in them. */
  corrections?: readonly Correction[]
  askedBy?: string | null
  /** Why it was set aside, and that nobody did that. */
  asideNote?: string | null
  goneByItself?: boolean
}
export interface LastSection {
  id: string
  position: number
  name: string
}
export interface LastMeeting {
  code: string
  state: MeetingState
  /** Its day: what is left of one is not the next one's where that is a long time after. */
  day?: string
  sections: readonly LastSection[]
  items: readonly LastItem[]
}

/** One line of the new agenda: a section, or an item. */
export type Line = { section: string } | { item: Carried }
export interface Carried extends Says {
  fromItem: string | null
  fromOutcome: Outcome | null
  /** Of what was on the agenda of a meeting that was called off, or was on none yet: whoever asked for it there, and that it was asked for alone, or waits for a committee. */
  askedBy?: string | null
  state?: 'asked' | 'waits'
}

const BLANK: Omit<Says, 'kind'> = { title: null, motion: null, filled: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutesOf: null, fromCommittee: null, minutes: null, effect: null }
const says = ({ kind, title, motion, filled = null, about, mover, moverName, reporter, report, draft, minutesOf, fromCommittee, minutes, changes = null, effect, bylaws = false, referral, asks, recommends, approvals, wordForWord, heldTo, work, tasks, year }: LastItem): Says => ({ kind, title, motion, filled, about, mover, moverName, reporter, report: asks ? null : report, draft, minutesOf, fromCommittee, minutes, ...(changes ? { changes } : {}), effect, ...(bylaws ? { bylaws } : {}), ...(referral ? { referral } : {}), ...(approvals ? { approvals } : {}), ...(wordForWord == null ? {} : { wordForWord }), ...(heldTo ? { heldTo } : {}), ...(asks ? { asks } : recommends ? { recommends } : {}), ...(work ? { work } : {}), ...(tasks ? { tasks } : {}), ...(year ? { year } : {}) })

/** What was said to be a correction of the minutes, and is a change that nobody has decided on: whoever said it can move it at the next meeting. */
const newChanges = ({ kind, corrections = [] }: Pick<LastItem, 'kind' | 'corrections'>): { id: string; item: Says }[] =>
  kind !== 'minutes'
    ? []
    : corrections
        .filter(({ end, since }) => end === 'new' && !since)
        .map(({ id, words, by, why }) => ({ id, item: { ...BLANK, kind: 'motion', title: asTitle(words), about: [words, why].filter(Boolean).join('\n\n'), mover: by?.[0]?.account ?? null, moverName: null } }))
const TITLE_LETTERS = 80
/** What something is called that has only words: the first of them. */
const asTitle = (words: string): string => {
  const bare = words.split('\n')[0].replace(/[.;,:]+$/, '')
  return bare.length <= TITLE_LETTERS ? bare : `${bare.slice(0, Math.max(bare.lastIndexOf(' ', TITLE_LETTERS), TITLE_LETTERS / 2)).replace(/[\s.,;:–—-]+$/, '')}…`
}

/** Not reached, passed over, or put off to the next one; or voted for before that could count, so that it is voted on again. */
export const isLeft = (outcome: Outcome | null) => outcome === 'unreached' || outcome === 'passed' || outcome === 'postponed' || outcome === 'not-yet'

/** What is there of the last meeting: one that was called off left everything undone. */
const outcomeOf = ({ outcome }: LastItem, { state }: Pick<LastMeeting, 'state'>): Outcome | null => outcome ?? (state === 'cancelled' ? 'unreached' : null)

/** Whether what a meeting left ends with it: the next one is more than a quarter later, and it falls to the ground until somebody moves it again (Robert's Rules, 21:7). Nobody held one that was called off, so nothing of it was before anybody. */
const isEnd = ({ day: was, state }: Pick<LastMeeting, 'day' | 'state'>, day: string | undefined): boolean => was !== undefined && day !== undefined && state !== 'cancelled' && isLongUntil(was, day)
/** Whether that is so of the last meeting, by the day of the next one. */
export const isLongAgo = (last: LastMeeting, day: string): boolean => isEnd(last, day)
/** What a meeting left that long ago, for whoever keeps the agenda to put there again: what it did not reach, passed over, or put off, and what lay on the table. Nothing goes on by itself from there, whoever is waiting for it. */
export const endedWith = (last: LastMeeting | undefined, day: string, taken: readonly (string | null)[] = []): LastItem[] =>
  last && isEnd(last, day) ? inLine(last.items).filter((item) => item.state === 'on' && (item.outcome === 'tabled' || (isLeft(item.outcome) && !goesOn(item, last.day!, day))) && item.year?.as !== 'minutes' && !item.asks?.isBack && !taken.includes(item.id)) : []

/** What a committee was to find out, and hasn't, is for the meeting to fill in. */
const forMeeting = (filled: Filled): Filled => ({ ...filled, blanks: filled.blanks.map((blank) => (blank.is === null ? { ...blank, waits: { for: 'meeting' } } : blank)) })

/** A report that somebody gives at every meeting, and not one on something that was sent to a committee, nor one that the year has for some of them. */
const isGivenEachTime = ({ kind, fromCommittee, year }: Pick<LastItem, 'kind' | 'fromCommittee' | 'year'>) => kind === 'report' && fromCommittee === null && !year?.said
/** What a committee is doing for whoever sent it that: they hear how it stands at each meeting until all of it is done, and they were told so. */
const isUnderWay = ({ kind, fromCommittee, tasks = null, asks }: LastItem, outcome: Outcome | null) => kind === 'report' && fromCommittee !== null && !asks && tasks !== null && outcome !== 'let-go' && !(isAllDone(tasks) && outcome === 'done')
/** What is on the next agenda whatever became of it at this meeting: such a report, and minutes as long as nobody approved them. */
export const comesByItself = (item: Pick<LastItem, 'kind' | 'fromCommittee' | 'year'>): boolean => item.kind === 'minutes' || isGivenEachTime(item)

/** Whether a meeting on a day is the one that something is to be back at: a meeting is moved by some days, and is that one all the same. */
export const isBackBy = (backOn: string, day: string): boolean => addDays(day, 6) >= backOn

/** What was sent to a committee, as it is before the meeting again: with nothing of what somebody said on it before, and of a report that was sent there only what it is about, as that is theirs to give. */
export const backFrom = (item: LastItem): Says => {
  if (item.kind === 'report') return { ...BLANK, kind: item.kind, title: item.title, about: item.about, reporter: item.fromCommittee, fromCommittee: item.fromCommittee }
  const { referral: _, recommends: __, ...its } = says(item)
  return { ...its, report: null, filled: item.filled ? forMeeting(item.filled) : null }
}

export interface Besides {
  /** The day of the new one: what a committee has for longer than that is not on it. */
  day?: string
  /** The sections the documents have for a meeting: gone by where there was none before, or that had none. */
  order?: readonly string[]
  /** The special meetings there were since, by their codes: they were about one thing alone, and their minutes are to be approved here. */
  special?: readonly string[]
}

/** The lines of a new agenda, in order. */
export const carriedOver = (last: LastMeeting | undefined, { day, order = [], special = [] }: Besides = {}): Line[] => {
  const before = last && last.sections.length > 0 ? inLine(last.sections).map(({ name }) => name) : []
  const names = before.length > 0 ? before : [...order]
  // What goes before the first section, and then what goes into each.
  const first: Line[] = []
  const into = names.map((): Line[] => [])
  const sectionFor = (what: RegExp) => {
    const at = names.findIndex((name) => what.test(name))
    return at < 0 ? undefined : into[at]
  }

  if (last) {
    // Nobody held one that was called off: whatever was to come up there is as it was, also what was only asked for.
    const isOff = last.state === 'cancelled'
    const isOver = isEnd(last, day)
    const on = last.items.filter(({ state, outcome }) => state === 'on' || (isOff && state === 'asked') || (state === 'waits' && outcome === null))
    const parts = inSections(last.sections, on)
    const itsOwn = (item: LastItem): Line[] => {
      const { section } = parts.find(({ items }) => items.includes(item)) ?? {}
      return (section && into[names.indexOf(section.name)]) || first
    }
    const add = (where: Line[], item: Says, from?: LastItem, fromOutcome: Outcome | null = null) =>
      where.push({ item: { ...item, fromItem: from?.id ?? null, fromOutcome, ...((isOff || from?.state === 'waits') && from ? { askedBy: from.askedBy ?? null, ...(from.state === 'asked' || from.state === 'waits' ? { state: from.state } : {}) } : {}) } })

    for (const item of inLine(on)) {
      const outcome = outcomeOf(item, last)
      // It was about the minutes of that meeting alone, or nobody asks it of them any more.
      if (item.year?.as === 'minutes' || item.asks?.isBack) continue
      if (item.state === 'waits') add(itsOwn(item), says(item), item)
      else if (item.kind === 'minutes') {
        if (isLeft(outcome)) add(sectionFor(SECTION.minutes) ?? first, says(item), item, outcome)
        for (const { id, item: its } of newChanges(item)) (sectionFor(SECTION.unfinished) ?? itsOwn(item)).push({ item: { ...its, fromItem: id, fromOutcome: null } })
      } else if (item.work && outcome === 'adopted') {
        for (const { committee, tasks } of forCommittees(item.work)) add(sectionFor(SECTION.reports) ?? itsOwn(item), { ...BLANK, kind: 'report', reporter: committee, fromCommittee: committee, tasks }, item, 'referred')
      } else if (isUnderWay(item, outcome)) {
        add(sectionFor(SECTION.reports) ?? itsOwn(item), { ...says(item), report: null }, item, 'referred')
      } else if (outcome === 'referred') {
        if (!item.backOn || day === undefined || isBackBy(item.backOn, day)) add(sectionFor(SECTION.reports) ?? itsOwn(item), backFrom(item), item, outcome)
      } else if (isGivenEachTime(item) && isOff) {
        add(itsOwn(item), says(item), item)
      } else if (isGivenEachTime(item)) {
        // By whoever gives it, and without what they said last time.
        const { year: _, ...its } = says(item)
        add(itsOwn(item), { ...its, about: null, report: null, motion: null })
      } else if (isLeft(outcome) && (!isOver || item.asks)) {
        // Whoever asked a committee for something waits for that, however seldom it meets.
        add(sectionFor(SECTION.unfinished) ?? itsOwn(item), says(item), item, outcome)
      }
    }
  }
  // The newest minutes come after any that are still to be approved.
  const where = sectionFor(SECTION.minutes) ?? first
  const older = where.filter((line) => 'item' in line && line.item.kind === 'minutes').length
  const newer = [...(last && last.state !== 'cancelled' ? [last.code] : []), ...special]
  where.splice(older, 0, ...newer.map((minutesOf): Line => ({ item: { ...BLANK, kind: 'minutes', minutesOf, fromItem: null, fromOutcome: null } })))
  return [...first, ...names.flatMap((name, at): Line[] => [{ section: name }, ...into[at]])]
}

/** Whether something that a meeting on one day doesn't get to is on the agenda of the next one, or ends with it. The day of that is only of use where it is a long time after. */
export const goesOn = (item: LastItem, day: string, next: string | undefined): boolean =>
  carriedOver({ code: '', state: 'adjourned', day, sections: [], items: [{ ...item, outcome: 'unreached' }] }, { day: next }).some((line) => 'item' in line && line.item.kind === item.kind && line.item.minutesOf !== '')

/** What lies on the table since the last meeting: nothing brings it back but somebody who takes it up. It does for a quarter, and no longer. */
export const onTheTable = (last: LastMeeting | undefined, taken: readonly (string | null)[] = [], day?: string): LastItem[] =>
  last && !isEnd(last, day) ? inLine(last.items).filter(({ id, state, outcome }) => state === 'on' && outcome === 'tabled' && !taken.includes(id)) : []

/** The same item, as it is put on the agenda again. */
export const takenUp = (item: LastItem): Says => says(item)
