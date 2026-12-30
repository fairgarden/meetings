/**
 * What a meeting, somebody at it and an item on its agenda can be. Free of
 * imports but types: the database's tables, the pages and the browser all have
 * these.
 */
import type { FromYear, TaskOfYear } from './year/kinds.ts'

export const MEETING_KINDS = ['regular', 'special', 'annual'] as const
export type MeetingKind = (typeof MEETING_KINDS)[number]

/** How far it is. While it is `inSession` it can be in recess, which is nothing of its own. */
export type MeetingState = 'planned' | 'noticed' | 'gathering' | 'inSession' | 'adjourned' | 'cancelled'
/** Still to be held, so that there is something to plan. */
export const TO_COME = ['planned', 'noticed'] as const satisfies readonly MeetingState[]
export const isToCome = (state: MeetingState): boolean => (TO_COME as readonly string[]).includes(state)

/** What somebody is to a meeting, as whoever keeps it has it. */
export type Attendance = 'expected' | 'excused' | 'here' | 'online' | 'absent' | 'left'
/** What they said themselves. */
export type Said = 'coming' | 'cannot' | 'here' | 'online'

/** What has nothing to decide is a `report`, an announcement too: it is heard, and nobody votes on it. One that the year brings to be talked about is called a discussion: see `isTalk`. */
export const ITEM_KINDS = ['minutes', 'report', 'motion', 'amendment', 'election'] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

/**
 * - `on`: it is on the agenda.
 * - `asked`: the agenda was closed by then, so the meeting itself is to say.
 * - `waits`: a draft that a committee approves first. It is on it as soon as they have.
 * - `aside`: whoever keeps the meeting set it aside.
 * - `withdrawn`: whoever asked for it took it back.
 */
export type ItemState = 'on' | 'asked' | 'waits' | 'aside' | 'withdrawn'

/** What became of one at its meeting. */
export type Outcome =
  | 'adopted'
  | 'lost'
  /** Enough voted for it, and it doesn't count: the documents ask something besides that is not so yet. */
  | 'not-yet'
  | 'withdrawn'
  /** Moved, and nobody seconded it. */
  | 'unseconded'
  /** Put off to the next meeting. */
  | 'postponed'
  /** Put off for good. */
  | 'dropped'
  /** Sent to a committee, which is to report on it. */
  | 'referred'
  /** Laid on the table, for somebody to take up again. */
  | 'tabled'
  /** The meeting was over before it came up. */
  | 'unreached'
  /** The meeting went on past it with nothing decided. */
  | 'passed'
  /** Nothing was decided about it, and it is not to come up again by itself. */
  | 'let-go'
  /** Dealt with, with nothing to decide. */
  | 'done'

/** A position, by the name the documents have for it and by what it is called. */
export interface Named {
  id: string
  title: string
}

/** How many are elected, and for how long: what is said of an election as it is planned. */
export interface Term {
  /** What the position sits on, in the documents' own words: `officers`, `board`, or a committee. */
  sits: string[]
  seats: number
  kind: 'term' | 'vacancy'
  /** Days. Without them it is from the meeting on, and until somebody else has it. */
  from: string | null
  until: string | null
}

/** Who an item is about, by their accounts: anybody who is a member, invited or not. */
interface About {
  who: string[]
  /** What each of them is called, by the account: a page has no other name for whoever was not invited. */
  names?: Record<string, string>
  /** Whoever is known only by name. */
  others?: string[]
}
/**
 * What an item changes besides what it says, once it is adopted: who holds a
 * position, or who is on a committee.
 */
export type Effect =
  | ({ what: 'office'; position: Named; how: 'elected' | 'filled' | 'resigned' | 'removed' } & About & Partial<Term>)
  | ({ what: 'committee'; /** Without an `id` where it is a new one. */ committee: { id?: string; name: string }; how: 'created' | 'joined' | 'left' } & About)

/** What a committee can say of something it was sent: to adopt it, to adopt it with other words, not to adopt it; or that it needs more time. */
export const RECOMMENDATIONS = ['adopt', 'other-words', 'not', 'more-time'] as const
export type Recommendation = (typeof RECOMMENDATIONS)[number]
export interface Recommends {
  what: Recommendation
  /** How it would read, where that is `other-words`: what comes after "that". */
  words?: string
}
/** The same as it is moved there, with what they would say besides. */
export interface Recommending extends Recommends {
  report?: string
}
/** What is done once a meeting is over, each by itself and in this order: see `after-meeting.ts`. */
export const AFTER_STEPS = ['next-agenda', 'committees', 'reports', 'elected', 'decided', 'approved', 'minutes', 'left'] as const
export type AfterStep = (typeof AFTER_STEPS)[number]

/** What a committee said of something, and at which item of its own where that was at a meeting. */
export interface Reported {
  recommends: Recommends | null
  report: string | null
  at?: string
  /** When they said it, as an ISO time: whoever says something later has the word. */
  on?: string
}
/** When something is to be done: by a day, or sometime in a month, as `2027-01`. Where that is in several, `also` has those before it, and it is one thing to do all the same. */
export type Due = { day: string } | { month: string; also?: string[] }
/** Something a committee is to do, and what became of that: the day it was done on, or what is in the way. */
export interface Task {
  id: string
  title: string
  due: Due | null
  done?: string | null
  says?: string | null
  /** When somebody said how it stands, as an ISO time, and at which item, where that was at a meeting. */
  said?: { on: string; at?: string }
  /** The year has it. */
  year?: TaskOfYear
}
/** What goes to one committee, by one motion with what goes to others. */
export interface WorkFor {
  /** By its name; empty for as long as nobody has said whose it is. */
  committee: string
  tasks: Task[]
}
/** Those that somebody is to do, by what is known. */
export const forCommittees = (work: readonly WorkFor[]): WorkFor[] => work.filter(({ committee }) => committee !== '')
/** Whether something is there to be talked about: what the year brings that is no report of anybody's. */
export const isTalk = ({ kind, year }: { kind: ItemKind; year?: FromYear | null }): boolean => kind === 'report' && year != null && year.as !== 'report' && year.as !== 'between'
/** Whether what goes to committees by one item is asked for all at once, as something that nobody is likely to object to. What the documents have words of their own for is a motion like any other, and so is what somebody objected to. */
export const isAtOnce = ({ work, asks, year }: { work: readonly WorkFor[] | null; asks?: AskedOf | null; year: FromYear | null }): boolean => work !== null && !asks && year?.as !== 'motion'
/** In which boxes the words of one are written: those of a motion where it is to be one, or of a report; or what it is about alone, where it is there to be talked about. Null for what has no words of its own. */
export const writtenAs = ({ kind, year }: { kind: ItemKind; year?: FromYear | null }): 'motion' | 'report' | 'talk' | null => {
  if (kind === 'motion' || (kind === 'report' && year?.as === 'motion')) return 'motion'
  if (kind !== 'report') return null
  return year?.as === 'between' || isTalk({ kind, year }) ? 'talk' : 'report'
}
/** Whether they have done all of it. */
export const isAllDone = (tasks: readonly Task[] | null): boolean => (tasks ?? []).every(({ done }) => Boolean(done))
/** What there is to say of what became of something on an agenda, beside its outcome. */
export interface Became {
  kind: ItemKind
  outcome: Outcome | null
  /** Something in it is yet to be done by a committee: the meeting only heard how that stands. */
  isLeft: boolean
  /** Which committee it was sent to, by its name. */
  sentTo: string | null
}
export const becameOf = ({ kind, outcome, tasks, fromCommittee }: { kind: ItemKind; outcome: Outcome | null; tasks: readonly Task[] | null; fromCommittee: string | null }): Became => ({
  kind,
  outcome,
  isLeft: kind === 'report' && outcome === 'done' && !isAllDone(tasks),
  sentTo: outcome === 'referred' ? fromCommittee : null,
})
/** Whether they said what they think of it. */
export const isReported = ({ report, recommends }: Pick<Reported, 'recommends' | 'report'>): boolean => (recommends ? recommends.what !== 'more-time' : Boolean(report))

/** What a meeting of another body asks a committee about something on its agenda: see `referrals/`. */
export interface AskedOf {
  /** To report on it, to approve a draft before that goes on their agenda, or to do something. */
  what: 'report' | 'approval' | 'work'
  /** Whose meeting asks, by what `bodies.ts` has, and by the name they had then; and when that is, or was. */
  body: string
  bodyName: string | null
  at: string
  /** What exactly is asked, in the words of whoever moved that. */
  words: string | null
  /** The day it is wanted by; null as long as nobody knows that. */
  by: string | null
  /** They took it back since. */
  isBack?: true
}
/** Whose approval a draft takes before it goes on the members' agenda, by a name that can be read out in a sentence, and whether that is there. */
export interface Approval {
  from: string
  name: string
  met: boolean
  /** They approved it as it read before. */
  was?: true
}

/** Somebody who keeps a special meeting said that this belongs to what it was called for: who, and when. The app can't know. */
export interface Belongs {
  by: string
  name: string | null
  at: string
}

/** Whether somebody in a wheelchair gets into a place. That nobody has asked is not a no. */
export const WHEELCHAIR = ['unknown', 'yes', 'no'] as const
export type Wheelchair = (typeof WHEELCHAIR)[number]
/** Whether there is a restroom, and whether a wheelchair fits in it. */
export const RESTROOMS = ['unknown', 'yes', 'accessible', 'no'] as const
export type Restroom = (typeof RESTROOMS)[number]

/**
 * How far the place of a meeting is; nothing for one that is only a call.
 *
 * - `sought`: it is to be held somewhere, and nobody knows where yet.
 * - `proposed`: somebody has to ask there first, or was asked and has yet to answer.
 * - `booked`: they said yes.
 * - `ours`: it needs no booking.
 */
export type PlaceIs = 'sought' | 'proposed' | 'booked' | 'ours'
/** What became of asking for a place, for the time it was asked for. */
export type BookingState =
  /** They have yet to answer. */
  | 'asked'
  | 'booked'
  | 'refused'
  /** They said yes, and it fell through. */
  | 'lost'

/**
 * What a place can be for, where that is not any meeting: those of the members
 * by their kind, a special meeting of anybody, and those of a body. The annual
 * meeting is no general one, so a place that does for both has both.
 */
export const PLACE_USES = ['general', 'annual', 'special', 'board', 'executive', 'committees'] as const
/** Of the last, all of them, or one by the name it goes by in `bodies.ts`. */
export type PlaceUse = (typeof PLACE_USES)[number] | `committee:${string}`

/** Somebody who can open a place that not everybody can: by their account, as it is their key, or their home. */
export interface Opener {
  account: string
  /** As the members service last had it; null for one who gave none. */
  name: string | null
}
/** That nobody of those is coming to a meeting there: where that is, and who was told so. */
export interface NobodyOpens {
  place: string
  told: string[]
}

/** Somebody whose job it is to book a place, and what they are, as the organization calls it. */
export interface Booker {
  account: string
  title: string | null
}

/** What was said of a meeting, as everybody last had it by email. */
export interface Told {
  startsAt: string
  endsAt: string
  place: string | null
  joinUrl: string | null
  /** What it is called, and what a special one was called for. Left out where that was not kept with it. */
  title?: string | null
  purpose?: string | null
  /** Which drafts on its agenda everybody has in other words than they have now, by their items: only as they are to be told so. */
  drafts?: readonly string[]
}
/** What a special meeting is called for: what everybody was told, until they are told something else. */
export const purposeOf = ({ told, purpose }: { told: Told | null; purpose: string | null }): string | null => (told?.purpose === undefined ? purpose : told.purpose)

/** What a notice says that waits for its time. Once some of it is another, that one is taken back, as its letters say what is not so. */
export interface NoticeSaid extends Told {
  title: string | null
  purpose: string | null
  /** What is on the agenda and is read beside it: one word for all of it, which is another where any of it is. */
  agenda: string
}

export const MAILINGS = ['notice', 'notice-besides', 'correction', 'cancellation', 'reminder', 'minutes'] as const
/** What everybody a meeting is of is sent: its minutes too, each time that a draft of them goes; and the notice once more, for whoever joined the body since it was handed in. */
export type MailingKind = (typeof MAILINGS)[number]
