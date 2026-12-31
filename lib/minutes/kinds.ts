import type { BallotMethod } from '../ballots/kinds.ts'
import type { Filled } from '../blanks.ts'
import type { NotHad } from '../elsewhere.ts'
import type { Called as CalledMeeting } from '../in-words.ts'
import type { AskedOf, Effect, ItemKind, MeetingKind, Outcome, Recommends, Task, WorkFor } from '../kinds.ts'
import type { Because, RecordBefore, Taken } from '../live/kinds.ts'
import type { MotionKind } from '../order/motions.ts'
import type { Method } from '../order/votes.ts'
import type { Done } from '../year/kinds.ts'

/**
 * What the minutes of a meeting have in them, in no words but those that were
 * said and written there: `written.ts` makes sentences of it. It is kept as it
 * was sent and as it was approved, so nothing in it leads anywhere else for
 * what it says, and nobody's account is in it.
 *
 * Free of imports but types: a page has it too.
 */

/** Somebody by the name everybody knows. Null for one who gave none, whom a page calls a member. */
export interface Somebody {
  name: string | null
}
export interface Officer extends Somebody {
  /** What they are, as the organization calls it. */
  positions: readonly string[]
}

/** What something on the agenda is called and asks, as `itemInWords` takes it. Whoever moved it is with what they moved. */
export interface Called {
  kind: ItemKind
  title: string | null
  motion: string | null
  filled: Filled | null
  mover: null
  moverName: null
  reporter: string | null
  minutesOf: string | null
  fromOutcome: Outcome | null
  fromCommittee: string | null
  effect: Effect | null
  /** What another body asked of this one by it; and what there is to do, where it is work. */
  asks?: AskedOf
  tasks?: Task[]
}

/** What became of a motion. */
export interface End {
  outcome: Outcome
  /** It read otherwise as it was made. */
  isAmended?: true
  /** The committee it was sent to, and the day of the meeting that has its report, where somebody said which. */
  committee?: string
  reportsOn?: string
  /** Until when it was put off: `next`, `later` in the meeting, or a day in somebody's words. */
  until?: string
  /** The meeting would not take it up at all. */
  isRefused?: true
  /** Enough voted for it, and it doesn't count: what the documents ask besides, in their words. */
  unmet?: string[]
}

export interface Counts {
  for: number
  against: number
  abstained: number | null
}
/** The tellers' report, of ballots or of hands that were counted: what there was besides the votes. */
export interface Cast {
  cast: number
  /** To be elected; null of a motion, where the votes for it and against it say that. */
  needed: number | null
  blank: number
  notCounted: number
  whyNotCounted: string | null
}

export interface SaidMotion {
  said: 'motion'
  id: string
  kind: MotionKind
  by: Somebody | null
  /** Of one that is up by itself: what it reads as, in the last words it had. */
  called: Called | null
  /** What else its mover said. */
  words: string | null
  committee: string | null
  until: string | null
  lasts: number | null
  /** What is taken up again, by its title. */
  on: string | null
  end: End
  method: Method | null
  count: Counts | null
  ballot: Cast | null
  /** Why each ballot on it that was held did not count, and was held again. */
  dropped: readonly string[]
  /** Only of a vote by name: who answered what. */
  roll: { yes: string[]; no: string[]; abstain: string[]; nameless: number } | null
  /** What the chair said, and why. */
  ruling: string | null
  /** Why it came to nothing there, where nobody said that in words. */
  why?: Because
  /** The notice of a special meeting did not have it, and somebody said that it belongs to that. */
  belongs?: true
  /** A committee was given longer for what it has. */
  isMoreTime?: true
  /** What went to committees by it, which nobody objected to. */
  work?: readonly WorkFor[]
  /** Not everybody had these words beforehand, and the chair let it be voted on. */
  letThrough: string | null
}

export interface SaidReport {
  said: 'report'
  /** Who gave it, where one person holds the position that it is of. */
  by: string | null
  /** The committee that gave it, on something that an earlier meeting sent it to. */
  committee?: string
  /** What it recommended. */
  recommends?: Recommends
  /** Of what it is to do: how each thing stood. */
  tasks?: readonly Task[]
  /** It was no report of anybody's: they talked about it. */
  isTalk?: true
  /** What another body dealt with while this one did not meet. */
  did?: readonly Done[]
  /** It is written down, or something to read goes with it. */
  isAttached: boolean
}

/** What another body had sent here, as it was then: nothing else in these minutes says what is recommended by it. */
export interface SaidSent {
  said: 'sent'
  called: Called
  /** Who moved it there. */
  by: Somebody | null
}

/** Something that was not right in minutes, and is by what a meeting agreed to or voted. */
export interface PutRight {
  words: string
  /** What it was about, by its title; null where that was no motion. */
  about: string | null
  end: Taken
}

export interface SaidMinutes {
  said: 'minutes'
  of: string | null
  corrections: readonly PutRight[]
}

export interface Round {
  nth: number
  method: BallotMethod
  lines: readonly { name: string; votes: number }[]
  tellers: Cast
  elected: readonly string[]
}
export interface SaidElection {
  said: 'election'
  /** As of a motion. */
  belongs?: true
  position: string
  seats: number
  stood: readonly string[]
  rounds: readonly Round[]
  /** Why each ballot that was held did not count, and was held again. */
  dropped: readonly string[]
  /** Elected with nobody voting, as no more stood than there are seats. */
  declared: readonly string[]
  elected: readonly string[]
  /** They were elected, and did not take it. */
  refused: readonly string[]
  /** Days. */
  from: string | null
  until: string | null
  left: number
}

/** Somebody gave up what they were: that is heard, and nobody votes on it. */
export interface SaidResigned {
  said: 'resigned'
  who: Somebody[]
  position: string
}

export type Said = SaidMotion | SaidReport | SaidSent | SaidMinutes | SaidElection | SaidResigned

/** Something to read, or to look at, that goes with it: by its row, and what is in it by its digest. */
export interface Attached {
  id: string
  name: string
}
export interface Photo extends Attached {
  alt: string | null
  caption: string | null
  width: number
  height: number
}

export interface Entry {
  /** The item it is of. */
  id: string
  called: Called
  said: readonly Said[]
  summary: string | null
  /** The report itself, in Markdown. */
  report: string | null
  documents: readonly Attached[]
  photos: readonly Photo[]
  /** The change to the documents that was voted on: its texts are beside the minutes, by this. */
  change: { draft: string; version: string | null } | null
}

export interface Minutes {
  body: string
  bodyName: string | null
  kind: MeetingKind
  title: string | null
  purpose: string | null
  timeZone: string
  startsAt: string
  startedAt: string | null
  adjournedAt: string | null
  place: string | null
  /** Somebody took part from elsewhere. */
  byCall: boolean
  chair: Officer | null
  secretary: Officer | null
  /** How many who have a vote were there, and how many of those on the call. */
  there: number
  online: number
  /** Somebody was on the call, and the documents don't have that, or not at a meeting that is at a place. */
  elsewhere?: NotHad
  guests: number
  /** How many it takes, and whether there were ever as many; null where nobody worked that out. */
  quorum: { needed: number; isEnough: boolean; /** Not even everybody would have been enough, and that isn't for want of people. */ never?: true } | null
  /** Everybody who was there, only where the documents have the minutes say so. */
  names: { voting: string[]; guests: string[]; nameless: number } | null
  /** What was moved with nothing on the agenda up. */
  opening: readonly Said[]
  parts: readonly { section: string | null; entries: readonly Entry[] }[]
  /** What nobody got to: it is for the next meeting. */
  left: readonly Called[]
  next: { startsAt: string; place: string | null } | null
  /** When each meeting was that something here is about, by its code. */
  dates: Readonly<Record<string, string>>
  /** What it was called, where another of those was on the same day. */
  called?: Readonly<Record<string, CalledMeeting>>
}

/** One text that a change goes about, before it and after. */
export interface ChangedText {
  title: string
  before: string | null
  after: string | null
}
/** What each change says, by the draft it is in procedure. Null for one that could not be read. */
export type Changes = Readonly<Record<string, readonly ChangedText[] | null>>

/** Who says that the minutes are right: each of the two is another person. */
export const RIGHTS = ['chair', 'secretary'] as const
export type RightAs = (typeof RIGHTS)[number]
export interface Right {
  account: string
  name: string | null
  /** What the minutes were as they looked at them. */
  digest: string
  at: string
}

/** One thing in the record that was put right after everybody was sent a draft: how it was in that, who put it right, and why. */
export interface PutRightSince {
  before: RecordBefore
  by: string
  why: string | null
  /** When that was first. */
  at: string
  /** The motions and elections of which something else came by it while nobody could read the documents: that is by the book, and gives way once somebody can. */
  byBook?: readonly string[]
}
/** Each by what it is about: see `since-sent.ts`. */
export type SinceSent = Readonly<Record<string, PutRightSince>>

/** One is sent to everybody as a `draft`, as often as it takes, and is `approved` once. */
export type EditionKind = 'draft' | 'approved'

/** What was put right as they were approved, and at which meeting. */
export interface Approved {
  /** The meeting that did, by its code, and when that was. */
  by: string
  on: string
  corrections: readonly (PutRight & { /** The motion it was about. */ motion: string | null })[]
}
