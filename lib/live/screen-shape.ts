import * as z from 'zod/mini'
import { BALLOT_METHODS, ELECTION_STATES } from '../ballots/kinds.ts'
import { ITEM_KINDS } from '../kinds.ts'
import { MOTION_KINDS, type MotionKind, type Takes } from '../order/motions.ts'
import { METHODS } from '../order/votes.ts'
import { BECAUSE, CORRECTED, NOT_SENT, SHARES, WHOSE, type Step } from './kinds.ts'

/**
 * What the screen in the room shows, as it goes from one place to another: from
 * the API, and from window to window. Whatever comes from either is looked at
 * by this before anything is drawn from it. `screen.ts` makes it.
 *
 * The browser has this too.
 */

const text = z.string()
const maybe = <Its extends z.ZodMiniType>(its: Its) => z.nullable(its)
const count = z.int().check(z.minimum(0))
const time = z.iso.datetime()

const OUTCOMES = ['adopted', 'lost', 'not-yet', 'withdrawn', 'unseconded', 'postponed', 'dropped', 'referred', 'tabled', 'unreached', 'passed', 'let-go', 'done'] as const
const TAKES = ['majority', 'two-thirds', 'more-if-untold', 'ruling-stands', 'considered', 'unless-set-aside', 'demand', 'chair'] as const satisfies readonly Takes[]
const STATES = ['planned', 'noticed', 'gathering', 'inSession', 'adjourned', 'cancelled'] as const
const ROLL = ['waiting', 'here', 'online', 'excused', 'absent', 'left', 'expected'] as const
const outcome = maybe(z.enum(OUTCOMES))

/** Words, and a line to write on for each blank that is open. */
const Pieces = z.array(z.union([text, z.object({ name: text, says: text })]))

const ShownItem = z.object({
  id: text,
  /** Where it is on the agenda, counted through. Null while the meeting has yet to say whether it takes it on. */
  number: maybe(count),
  section: maybe(text),
  kind: z.enum(ITEM_KINDS),
  title: text,
  /** Whose it is, where that is somebody's. */
  by: maybe(text),
  /** What there is to read beside it, by how many there are. */
  documents: count,
  photos: count,
  outcome,
  /** As `Became` has them. */
  isLeft: z.boolean(),
  sentTo: maybe(text),
  /** The meeting went on past it, and nothing was decided about it so far. */
  isPassed: z.boolean(),
})

const ShownPhoto = z.object({ id: text, alt: maybe(text), caption: maybe(text), width: count, height: count })
const Segment = z.object({ type: z.enum(['equal', 'deleted', 'inserted']), text })
/** A change to a text: its paragraphs with what goes and what comes in each, as `diffText` of the design system has them. */
const ShownText = z.object({ title: text, rows: z.array(z.union([Segment, z.object({ type: z.literal('changed'), segments: z.array(Segment) })])) })
/** Something that was adopted at the last meeting. */
const ShownDecision = z.object({ id: text, reads: text })

const ShownMotion = z.object({
  id: text,
  kind: z.enum(MOTION_KINDS as [MotionKind, ...MotionKind[]]),
  /** It is to adopt the change to the documents that is up. */
  isChange: z.boolean(),
  title: maybe(text),
  /** The whole sentence: "Dan W. moved that the organization buy two hoses." */
  reads: Pieces,
  state: z.enum(['pending', 'voting', 'over']),
  /** Whether it waits for somebody to second it, and whether somebody did. */
  second: z.enum(['waits', 'seconded', 'none']),
  takes: z.enum(TAKES),
  /** What the documents ask for, in their words. */
  asks: maybe(text),
  told: z.boolean(),
  /** While it is voted on, and nobody has come or gone since: how many votes for it that is, with everybody voting. Null for `votes` where no number of them would do. Null altogether by ballot, as somebody can have voted from home, unless it is a share of all there are. */
  needs: maybe(z.object({ votes: maybe(count), of: count, /** However many vote. */ always: z.optional(z.literal(true)), by: z.optional(z.object({ whose: z.enum(WHOSE), share: z.enum(SHARES), all: count })) })),
  /** What the documents ask besides, that is not so yet: a vote on it doesn't count without that, however many are for it. */
  unmet: z.array(text),
  /** What the committee that it was sent to says of it. */
  advised: maybe(text),
  /** Why it can't be voted on today: everybody has to have had these very words. */
  notSent: maybe(z.enum(NOT_SENT)),
  /** It would change the bylaws, and everybody was sent it as it reads. */
  isAsSent: z.boolean(),
  /** Why the chair let it be voted on all the same. */
  letThrough: maybe(text),
  /** It was voted to stop discussing it. */
  isClosed: z.boolean(),
  /** For one that amends, or that a committee recommends with other words: how it reads now, and how it would. For any other that was amended: how it was made, and how it reads now. */
  words: maybe(z.object({ before: text, after: text })),
  /** What was said for the first blank in it, in the order it is voted on. */
  blank: maybe(z.object({ name: text, said: z.array(z.object({ says: text, by: maybe(text), isLost: z.boolean() })) })),
  /** What it says besides, for one that is no main motion. */
  says: maybe(text),
  method: maybe(z.enum(METHODS)),
  outcome,
  ruling: maybe(text),
  /** Why it came to nothing here, where nobody said that in words. */
  why: maybe(z.enum(BECAUSE)),
  committee: maybe(text),
  count: maybe(z.object({ for: count, against: count, abstained: maybe(count) })),
  /** A vote by name, in the order they are called. */
  roll: maybe(z.object({ calling: maybe(text), left: count, answers: z.array(z.object({ name: text, answer: maybe(z.enum(['yes', 'no', 'abstain'])) })) })),
})

/** The election the meeting is at: who stands so far, and who was elected already. */
const ShownElection = z.object({
  title: text,
  state: z.enum(ELECTION_STATES),
  /** How many are elected in all, and how many of those are still to be. */
  seats: count,
  left: count,
  /** Nobody votes from here on, or yet: which vote it would be. */
  round: count,
  /** That an earlier meeting elected somebody to it after all, where its record was put right. */
  filled: maybe(text),
  standing: z.array(z.object({ name: text, /** Whom they are there from. */ by: maybe(text), /** It waits for a second. */ waits: z.boolean() })),
  /** Those who were not there have yet to say whether they take it. */
  elected: z.array(z.object({ name: text, isAsked: z.boolean() })),
})

/** A ballot that is open, or closed and not declared: how many have voted, and never who, or for what. */
const ShownBallot = z.object({
  method: z.enum(BALLOT_METHODS),
  isOpen: z.boolean(),
  round: count,
  /** What is voted on: the position, or the motion as it reads. */
  what: text,
  isElection: z.boolean(),
  seats: count,
  names: z.array(text),
  voted: count,
  of: count,
})

/** What came of an election, once the chair has said it. */
const ShownResult = z.object({
  what: z.literal('elected'),
  title: text,
  elected: z.array(z.object({ name: text, isAsked: z.boolean() })),
  /** Without one nobody had to vote. */
  count: maybe(z.object({ lines: z.array(z.object({ name: text, votes: count })), cast: count, needed: count, blank: count, notCounted: count, byHands: z.boolean() })),
  /** How many are still to be elected, and who is on the next ballot. */
  left: count,
  again: z.array(text),
  until: time,
})

export const ScreenStatus = z.object({
  /** One more with each thing that is done. */
  revision: count,
  /** Where the page of the meeting is, as somebody would type it. */
  address: text,
  /** The time here as this was made, for a clock that is wrong. */
  now: time,
  state: z.enum(STATES),
  step: maybe(z.custom<Step>((value) => typeof value === 'string')),
  name: text,
  who: text,
  purpose: maybe(text),
  startsAt: time,
  adjournedAt: maybe(time),
  timeZone: text,
  chair: maybe(text),
  secretary: maybe(text),
  section: maybe(text),
  quorum: maybe(z.object({ present: count, needed: count, enough: maybe(z.boolean()), officers: maybe(count), /** Those are of the executive committee, and not of the officers. */ isExecutive: z.boolean(), inDocuments: z.boolean(), unread: z.boolean(), /** Nothing can be decided, whoever comes. */ outOfReach: maybe(z.object({ needed: maybe(count), voters: count, because: z.array(text) })) })),
  items: z.array(ShownItem),
  /** Asked for after the agenda closed. */
  asked: z.array(ShownItem),
  isAgendaApproved: z.boolean(),
  roll: z.array(z.object({ name: text, status: z.enum(ROLL), votes: z.boolean(), isCalled: z.boolean() })),
  /** What the step is about, where that is something on the agenda. */
  up: maybe(
    z.object({
      item: ShownItem,
      /** How it reads before anybody has made it. */
      reads: maybe(Pieces),
      /** What it has to do with the last meeting. */
      since: maybe(text),
      /** How it reads, and how it would in the other words that a committee recommends, before anybody has made it. */
      words: maybe(z.object({ before: text, after: text })),
      /** What a committee is to do, and how that stands; or what goes to each of several. */
      work: z.array(z.object({ committee: maybe(text), tasks: z.array(text) })),
      /** All of it is adopted at once, unless somebody objects. */
      isAtOnce: z.boolean(),
      /** What somebody took out of that, to be voted on by itself right after it: in a sentence. */
      apart: maybe(text),
      photos: z.array(ShownPhoto),
      /** Of a change to the documents: one that is voted on as such, or what a motion does to them. */
      isChange: z.boolean(),
      /** What is other in each of its texts: null where that could not be had. */
      change: maybe(z.array(ShownText)),
      /** From when on, in a sentence, where that isn't as soon as it is adopted. */
      takesEffect: maybe(text),
      /** Whether those are the words that everybody was sent, or others by now: neither where nobody can say. */
      isAsSent: z.boolean(),
      isOtherwise: z.boolean(),
      /** Of the minutes: what was decided, and what was put right since, each with what it is about there. */
      decided: maybe(z.array(ShownDecision)),
      corrections: z.array(z.object({ id: text, about: maybe(text), words: text, /** What comes of it, or of all of them. */ comes: maybe(text), wordsFirst: maybe(text), end: maybe(z.enum(CORRECTED)) })),
      /** Which photo the secretary has turned to: null while they turn by themselves. */
      photo: maybe(count),
      /** The page they have turned to: see `pagesOf`. */
      page: count,
    })
  ),
  /** What is before the meeting, the first of it first: the last is what it is at. */
  pile: z.array(ShownMotion),
  election: maybe(ShownElection),
  ballot: maybe(ShownBallot),
  over: maybe(z.union([z.object({ what: z.literal('result'), motion: ShownMotion, until: time }), ShownResult, z.object({ what: z.literal('recess'), until: maybe(time) })])),
  /** Who has raised a hand, in that order: a motion they have is no more than that here. */
  hands: z.array(z.object({ name: text, kind: z.enum(['speak', 'motion']) })),
  next: maybe(z.object({ startsAt: time, place: maybe(text) })),
})
/** With which meeting it is of, by its code. */
export const Screen = z.extend(ScreenStatus, { meeting: text })

export type Screen = z.infer<typeof Screen>
export type ShownItem = z.infer<typeof ShownItem>
export type ShownPhoto = z.infer<typeof ShownPhoto>
export type ShownText = z.infer<typeof ShownText>
export type ShownDecision = z.infer<typeof ShownDecision>
export type ShownMotion = z.infer<typeof ShownMotion>
export type Pieces = z.infer<typeof Pieces>
export type ShownElection = z.infer<typeof ShownElection>
export type ShownBallot = z.infer<typeof ShownBallot>
export type ShownResult = z.infer<typeof ShownResult>

/** What the API answers with. */
export const ScreenAnswer = z.object({ kind: z.literal('Screen'), metadata: z.object({ name: text }), status: ScreenStatus })

/** What came from somewhere, if it is a screen of this meeting. */
export const screenIn = (value: unknown, meeting: string): Screen | undefined => {
  const read = Screen.safeParse(value)
  return read.success && read.data.meeting === meeting ? read.data : undefined
}
/** The same of an answer of the API. */
export const screenAnswered = (value: unknown, meeting: string): Screen | undefined => {
  const read = ScreenAnswer.safeParse(value)
  return read.success && read.data.metadata.name === meeting ? { ...read.data.status, meeting } : undefined
}

/** Whether nothing is other between two of them but how many have voted: a page need not be drawn anew for that. */
export const isOnlyAVote = (was: Screen, is: Screen): boolean => {
  if (!was.ballot || !is.ballot || was.ballot.voted === is.ballot.voted) return false
  const rest = ({ revision: _, now: __, ballot, ...others }: Screen) => JSON.stringify([others, { ...ballot, voted: 0 }])
  return rest(was) === rest(is)
}
