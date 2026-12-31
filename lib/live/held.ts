import { decidesAmendments } from '../amendments.ts'
import { MEMBERSHIP } from '../bodies.ts'
import { isOfBylaws, tiesOf } from '../decisions/ties.ts'
import { effectOf } from '../effects.ts'
import { isReported, type Effect } from '../kinds.ts'
import type { Attendee, File, Item, Meeting, Section } from '../meetings.ts'
import { isSmallBoard, needsSecond, rulesOf, type MotionKind, type Takes } from '../order/motions.ts'
import { notNow, type NotNow, type Now } from '../order/pending.ts'
import { isSame } from '../same.ts'
import type { ballotCounts, ballots, ballotTurns, candidates, elections, hands, motions, votes } from '../schema.ts'
import type { NotSent, RollAnswer } from './kinds.ts'
import { stepsOf } from './steps.ts'

/**
 * A meeting that is being held, as its rows have it: who is there, what is
 * before it, and what can be done now. It reads and writes nothing by itself.
 */

export type HeldMotion = typeof motions.$inferSelect
export type Hand = typeof hands.$inferSelect
export type RollVote = Pick<typeof votes.$inferSelect, 'motion' | 'person' | 'answer'>
export type Election = typeof elections.$inferSelect
export type Candidate = typeof candidates.$inferSelect
export type Ballot = typeof ballots.$inferSelect
export type BallotTurn = Pick<typeof ballotTurns.$inferSelect, 'ballot' | 'person' | 'how'>
export type BallotCount = Pick<typeof ballotCounts.$inferSelect, 'ballot' | 'choice' | 'name' | 'votes'>

export interface Held {
  meeting: Meeting
  sections: Section[]
  items: Item[]
  attendees: Attendee[]
  motions: HeldMotion[]
  votes: RollVote[]
  hands: Hand[]
  elections: Election[]
  candidates: Candidate[]
  ballots: Ballot[]
  /** Who has voted, for whoever keeps the meeting alone. */
  turns: BallotTurn[]
  /** Only of ballots that are closed: of one that is open nobody has any. */
  counts: BallotCount[]
  /** What is read beside its items: nothing that is done at a meeting changes it. */
  files: readonly Pick<File, 'id' | 'item'>[]
}

/** In the room, or on the call. */
export const isThere = ({ status }: Pick<Attendee, 'status'>): boolean => status === 'here' || status === 'online'

/** Whether somebody is one of those whom the documents ask for some of: an officer, or of the members' meetings somebody on the executive committee, by the positions that sit on that. Of a meeting from before those were written down, it is whoever has any position. */
export const countsAs = ({ quorumSeen }: Pick<Meeting, 'quorumSeen'>, { positions }: Pick<Attendee, 'positions'>): boolean => positions.some((one) => quorumSeen?.sits?.includes(one) ?? true)

/** Who waits to be called on, each once and in the order they raised their hand, and whether they have a motion to make. */
export const inLine = ({ hands }: Pick<Held, 'hands'>): { account: string; hasMotion: boolean }[] =>
  [...new Set(hands.map(({ account }) => account))].map((account) => ({ account, hasMotion: hands.some((one) => one.account === account && one.kind === 'motion') }))

/** What came from somebody's phone and waits for the chair: motions that were written there, and hands. A hand for a motion is that motion, once. */
export const fromPhones = ({ motions, hands }: Pick<Held, 'motions' | 'hands'>) => ({ written: motions.filter(({ state }) => state === 'written'), speaking: hands.filter(({ kind }) => kind === 'speak') })

/** What is before the meeting, the first of it first. */
export const pileOf = (motions: readonly HeldMotion[]): HeldMotion[] => motions.filter(({ state }) => state === 'pending' || state === 'voting').sort((one, other) => one.nth - other.nth)
export const topOf = (motions: readonly HeldMotion[]): HeldMotion | undefined => pileOf(motions).at(-1)

/** The last that something became of. */
export const lastDecided = (motions: readonly HeldMotion[]): HeldMotion | undefined =>
  motions.filter(({ state, decidedAt }) => state === 'decided' && decidedAt !== null).sort((one, other) => other.decidedAt!.getTime() - one.decidedAt!.getTime() || other.nth - one.nth)[0]

/** What is up by itself, as the main motion is, and is an item on the agenda. */
export const isMain = (kind: MotionKind): boolean => rulesOf(kind).rank === 1
/** What a motion changes about who does what, should it be adopted. */
export const wouldChange = ({ items }: Pick<Held, 'items'>, { isItems, item, kind, recommends }: Pick<HeldMotion, 'isItems' | 'item' | 'kind' | 'recommends'>): Effect | null => {
  const its = isItems && isMain(kind) && !recommends ? items.find(({ id }) => id === item) : undefined
  return its ? effectOf(its) : null
}

/** Whether those are of the executive committee, and not of the officers. */
export const isOfExecutive = ({ meeting: { body, quorumSeen } }: Pick<Held, 'meeting'>): boolean => body === MEMBERSHIP && quorumSeen?.sits !== undefined

/** How many of the members made no account yet, and aren't written down here by their name either: nobody can say here who they are. */
export const withoutAccounts = ({ meeting: { withoutAccount }, attendees }: Pick<Held, 'meeting' | 'attendees'>): number => Math.max(0, withoutAccount - attendees.filter(({ votes, account }) => votes && account === null).length)
/** How many could vote, here or not. Those are members as anybody is, for what the documents ask of how many there are. */
export const couldVote = (held: Pick<Held, 'meeting' | 'attendees'>): number => held.attendees.filter(({ votes }) => votes).length + withoutAccounts(held)

/** How many members there are, with those who have no vote, and with whoever is suspended, as far as anybody has said how many those are. Whoever has left is none any more, and a name that was written down by hand is one where they vote. */
export const allOf = (held: Pick<Held, 'meeting' | 'attendees'>): number => held.attendees.filter(({ onBody, votes }) => onBody === true || (onBody === null && votes)).length + withoutAccounts(held) + (held.meeting.suspended ?? 0)

/** Why nothing can be decided at a meeting, whoever comes to it. */
export interface OutOfReach {
  /** How many there would have to be. Null where it isn't that there are too few of them. */
  needed: number | null
  /** How many there are who could vote. */
  voters: number
  /** What the documents say of it, in their words. */
  because: string[]
}
/** The same by how many it takes, and what was said of that. Null where enough can come. */
export const reachOfQuorum = ({ needed, never, besides = [] }: { needed: number; never?: true; besides?: string[] }, voters: number): OutOfReach | null => (never || needed > voters ? { needed: never ? null : needed, voters, because: besides } : null)

export interface Quorum {
  /** Not even everybody is enough. */
  outOfReach: OutOfReach | null
  present: number
  needed: number
  /** Null until the roll is called: nobody knows yet who is there. */
  enough: boolean | null
}

/** Whether enough are there. Undefined where nobody has worked out how many that is. */
export const quorumOf = ({ meeting, attendees, sections, items }: Pick<Held, 'meeting' | 'attendees' | 'sections' | 'items'>): Quorum | undefined => {
  if (meeting.quorum === null) return undefined
  const there = attendees.filter((one) => one.votes && isThere(one))
  const steps = stepsOf({ sections, items })
  const at = steps.indexOf(meeting.step as never)
  const isCalled = attendees.every(({ markedAt }) => markedAt !== null) || at > steps.indexOf('roll') || meeting.step === 'next' || meeting.step === 'closed'
  const officers = meeting.quorumSeen?.officers ?? 0
  const its = { present: there.length, needed: meeting.quorum }
  const outOfReach = reachOfQuorum({ ...meeting.quorumSeen, needed: meeting.quorum }, couldVote({ meeting, attendees }))
  if (outOfReach) return { ...its, enough: false, outOfReach }
  const enough = there.length >= meeting.quorum && (officers === 0 || there.filter((one) => countsAs(meeting, one)).length >= officers)
  return { ...its, enough: isCalled || enough ? enough : null, outOfReach }
}

/** Who a vote is of: whoever is there and has one. */
export const votersOf = ({ attendees }: Pick<Held, 'attendees'>): Attendee[] => attendees.filter((one) => one.votes && isThere(one))

/** Whether it goes by the rules for small boards, which the documents can say no to. */
export const isSmall = (held: Pick<Held, 'meeting' | 'attendees'>): boolean => {
  const there = votersOf(held).length
  return isSmallBoard({ body: held.meeting.body, present: there || held.attendees.filter(({ votes }) => votes).length, allowed: !held.meeting.quorumSeen?.notSmall })
}

/** Whether somebody still has to second it. */
export const wantsSecond = (motion: Pick<HeldMotion, 'kind' | 'seconded' | 'fromCommittee'>, small: boolean): boolean => !motion.seconded && needsSecond(motion.kind, { small, fromCommittee: motion.fromCommittee !== null })

/** The change to the documents that a motion is about. */
const changeOf = ({ items }: Pick<Held, 'items'>, { isItems, item }: Pick<HeldMotion, 'isItems' | 'item'>): Item | undefined =>
  isItems ? items.find(({ id, kind }) => id === item && kind === 'amendment') : undefined

/**
 * Why it can't be put to a vote today: a change to the documents is voted on in
 * the words that everybody was sent, and so is a motion that would change the
 * bylaws. The chair can let one through all the same, and says why. A change that
 * the documents say needs nobody to have its words before is voted on as it is by
 * now. What a board or a committee thinks of one is asked of nobody beforehand.
 */
export const notSentOf = (held: Pick<Held, 'meeting' | 'items'>, motion: Pick<HeldMotion, 'kind' | 'isItems' | 'item' | 'version' | 'bylaws' | 'words' | 'filled' | 'letThrough' | 'recommends'>): NotSent | undefined => {
  if (!isMain(motion.kind) || motion.letThrough !== null || motion.recommends || !decidesAmendments(held.meeting.body)) return undefined
  const wasSent = held.meeting.noticedAt !== null
  const change = changeOf(held, motion)
  if (change) {
    const { sent, wordForWord } = change
    if (wordForWord === false) return undefined
    if (!wasSent || !sent || !('version' in sent) || sent.version === null) return 'unsent'
    // Where procedure can't say which it is by now, it is the one that was sent, and procedure says no to any other.
    return motion.version === null || motion.version === sent.version ? undefined : 'changed'
  }
  if (!motion.bylaws) return undefined
  const item = motion.isItems ? held.items.find(({ id }) => id === motion.item) : undefined
  const sent = item?.sent
  return wasSent && sent && 'motion' in sent && isSame([sent.motion, sent.filled, sent.changes ?? null], [motion.words, motion.filled, item!.changes ?? null]) ? undefined : 'bylaws'
}
/** Whether nobody can move that it read otherwise: a change to the documents has its words in procedure, and one to the bylaws those that were sent. */
export const wordsStand = (held: Pick<Held, 'items'> & { meeting: Pick<Meeting, 'body'> }, motion: Pick<HeldMotion, 'isItems' | 'item' | 'bylaws' | 'letThrough'>): boolean =>
  (motion.bylaws && motion.letThrough === null && decidesAmendments(held.meeting.body)) || (motion.isItems && held.items.some(({ id, kind }) => id === motion.item && kind === 'amendment'))

/** Whether it would change the organization's own documents: a draft that is in procedure, or what is in the bylaws, by what it changes, or as whoever keeps a meeting said of it, here or at the one before. */
export const isOfDocuments = ({ items }: Pick<Held, 'items'>, { kind, bylaws, isItems, item, recommends }: Pick<HeldMotion, 'kind' | 'bylaws' | 'isItems' | 'item'> & Partial<Pick<HeldMotion, 'recommends'>>): boolean =>
  isMain(kind) && !recommends && (bylaws || (isItems && items.some((one) => one.id === item && (one.kind === 'amendment' || one.bylaws || isOfBylaws(tiesOf(one))))))
/** Whether the vote here is the one that changes them. What a board or a committee thinks of a change is a motion like any other. */
export const isToChangeThem = (held: Pick<Held, 'items'> & { meeting: Pick<Meeting, 'body'> }, motion: Parameters<typeof isOfDocuments>[1]): boolean => decidesAmendments(held.meeting.body) && isOfDocuments(held, motion)
/** What vote it takes, by the documents where they ask for another one than the book. By the book, one that changes them takes two-thirds. */
export const takesOf = (held: Parameters<typeof isToChangeThem>[0], motion: Pick<HeldMotion, 'kind' | 'takes' | 'bylaws' | 'isItems' | 'item'> & Partial<Pick<HeldMotion, 'recommends'>>): Takes => motion.takes ?? (isToChangeThem(held, motion) ? 'two-thirds' : rulesOf(motion.kind).takes)
/** Whether it is only voted on in a way that says how many there were for it, whatever it takes: procedure is told the numbers of a vote on a draft. */
export const isTold = (held: Pick<Held, 'items'> & { meeting: Pick<Meeting, 'body'> }, motion: Pick<HeldMotion, 'kind' | 'isItems' | 'item'> & Partial<Pick<HeldMotion, 'recommends'>>): boolean =>
  decidesAmendments(held.meeting.body) && isMain(motion.kind) && !motion.recommends && changeOf(held, motion) !== undefined

/** Whether it was voted on here, and can be once more: also what has the votes, and doesn't count yet. */
export const canReconsider = ({ state, outcome }: Pick<HeldMotion, 'state' | 'outcome'>): boolean => state === 'decided' && (outcome === 'adopted' || outcome === 'lost' || outcome === 'not-yet')

/** What can be moved now depends on. `onTable` is whether something was laid on the table at the last meeting. */
export const nowOf = (held: Held, { quorum, onTable = false }: { quorum?: Quorum; onTable?: boolean } = {}): Now => {
  const pile = pileOf(held.motions)
  const last = lastDecided(held.motions)
  // Nothing was moved since, and the meeting has not gone on.
  const isJustNow = last !== undefined && pile.every(({ nth }) => nth < last.nth) && last.item === (held.meeting.step?.startsWith('item:') ? held.meeting.step.slice(5) : null)
  return {
    pending: pile.map(({ kind }) => kind),
    closed: pile.at(-1)?.isClosed === true,
    ruled: isJustNow && last.kind === 'point-of-order',
    voted: isJustNow && rulesOf(last.kind).takes !== 'chair',
    tabled: onTable || held.items.some(({ outcome }) => outcome === 'tabled'),
    decided: held.motions.some(canReconsider),
    quorum: quorum?.enough !== false,
  }
}

/** What a motion is what for, on the agenda. */
const itsItem = ({ items }: Pick<Held, 'items'>, { isItems, item }: Pick<HeldMotion, 'isItems' | 'item'>): Item | undefined => (isItems ? items.find(({ id }) => id === item) : undefined)

/** Why something can't be moved: by the book, as nobody can have the words before the meeting read otherwise, or as it is for this body to say something of, and not to change or send on. What is sent to committees is a list, and not a sentence to change. */
export type WhyNotNow = NotNow | 'never-enough' | 'words-stand' | 'was-asked' | 'is-work'
export const whyNotNow = (held: Held, kind: MotionKind, now: Now): WhyNotNow | undefined => {
  const why = notNow(kind, now)
  // Too few would be there though everybody came, so nobody is to wait for more.
  if (why === 'no-quorum' && quorumOf(held)?.outOfReach) return 'never-enough'
  if (why || (kind !== 'amend' && kind !== 'refer')) return why
  const top = topOf(held.motions)
  const its = top && itsItem(held, top)
  if (its?.asks) return 'was-asked'
  if (its?.work) return 'is-work'
  return kind === 'amend' && top && wordsStand(held, top) ? 'words-stand' : undefined
}

/** Something that a committee was to report on, and hasn't: it is before the meeting once that takes it back from them. */
export const isAwaited = (item: Pick<Item, 'kind' | 'fromCommittee' | 'referral' | 'asks' | 'report' | 'recommends'>): boolean => item.kind !== 'report' && item.fromCommittee !== null && item.referral !== null && item.asks === null && !isReported(item)

/** Those who are called for a vote by name, in the order they are: the chair last. */
export const rollOf = (held: Pick<Held, 'attendees' | 'meeting'>): Attendee[] => {
  const all = votersOf(held)
  const isChair = ({ account }: Attendee) => account !== null && account === held.meeting.chair
  return [...all.filter((one) => !isChair(one)), ...all.filter(isChair)]
}
export const answersTo = ({ votes }: Pick<Held, 'votes'>, motion: string): Map<string, RollAnswer> => new Map(votes.filter((one) => one.motion === motion).map(({ person, answer }) => [person, answer]))
export const countOf = (answers: Iterable<RollAnswer>): { for: number; against: number; abstained: number } => {
  const all = [...answers]
  const many = (which: RollAnswer) => all.filter((one) => one === which).length
  return { for: many('yes'), against: many('no'), abstained: many('abstain') }
}

/** Whoever is called next as the roll is, or was called by name. */
export const calledOf = ({ meeting, attendees }: Pick<Held, 'meeting' | 'attendees'>): Attendee | undefined => attendees.find(({ id }) => id === meeting.calling) ?? attendees.find(({ markedAt }) => markedAt === null)
