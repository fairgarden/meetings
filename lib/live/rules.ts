import { z } from 'zod'
import { BOARD, MEMBERSHIP } from '../bodies.ts'
import { MATTERS, type Matter } from '../matters.ts'
import { rulesOf, type MotionKind, type Takes } from '../order/motions.ts'
import { passes, usualQuorum, type Count } from '../order/votes.ts'
import { allows, least, termsIn } from '../planning-rules.ts'
import { askRules, type Answer, type Permission } from '../policy.ts'
import type { Site } from '../site.ts'
import type { Question } from '../standards.ts'
import { BY_THE_BOOK, type About } from './about.ts'
import { SHARES, type ByShare, type Needs } from './kinds.ts'

/**
 * What the organization's documents say of a meeting while it is held: how many
 * have to be there, what a motion takes, and what a count comes to. Where they
 * say nothing it goes by Robert's Rules, and what is answered says which of the
 * two it is. They are asked before anything is changed, since nobody waits for
 * them while holding a meeting's row.
 */

/** Who is there of a body, and who could be. */
export interface Present {
  body: string
  /** How many can vote in it, here or not. */
  voters: number
  /** Of the members: how many there are, with those who have no vote. Not there where nobody could ask the members service, which can leave out whoever is suspended: see `byAllMembers`. */
  members?: number
  /** Of a board: how many seats it has, where the documents say. Some can be empty. */
  seats?: number
  /** How many of those are here; or, of a vote, how many took part in it. */
  present: number
  /** Of a board, an executive committee, and the officers: how many of those here hold an office. Not there where nobody is known to. */
  officers?: number
  /** Of the members: how many of those here are on the executive committee, and how many that has. Not there where nobody is known to be. */
  executive?: { present: number; size: number }
  /** Whether that is enough for the meeting to decide anything. */
  quorum: boolean
  /** Nobody has written down who is here: `present` is then as many as there have to be, and the documents are asked as if those were. */
  isUnsure?: true
}
export type Those = Omit<Present, 'present' | 'quorum' | 'isUnsure'>

const factsOf = ({ body, voters, members, seats = 0, present, officers, executive }: Omit<Present, 'quorum'>) => ({
  body,
  present,
  'entire-body': Math.max(seats, voters),
  ...(seats > voters ? { 'in-office': voters } : {}),
  ...(members === undefined ? {} : { 'all-members': Math.max(members, voters) }),
  ...(officers === undefined || body === MEMBERSHIP ? {} : { 'officers-present': officers }),
  ...(executive === undefined || body !== MEMBERSHIP ? {} : { 'executive-present': executive.present, 'executive-size': executive.size }),
})

/**
 * What an organization's own documents say in one place, for every body and for
 * whatever is decided: whether enough are there, and whether a vote is enough.
 * `silent` is where they say nothing of it, and it goes by the book. `older` is
 * where the policy that a site has doesn't have the question at all, as its
 * procedure is from before that: it is asked what it can say then. Undefined
 * where the documents can't be read.
 */
type Asked<Said> = Said | 'silent' | 'older' | undefined
const inOnePlace = async <Of extends 'enough-there' | 'enough-votes'>(site: Site, question: Of, facts: Parameters<typeof askRules<Of>>[2]): Promise<Asked<Extract<Answer<Of>, { answered: true }>>> => {
  const said = await askRules(site, question, facts, { purpose: 'Show' })
  if (!said) return undefined
  if (said.answered) return said as Extract<Answer<Of>, { answered: true }>
  // Told nothing, one that is there says at the least what is missing.
  const any = await askRules(site, question, {} as typeof facts, { purpose: 'Show' })
  return any && (any.answered ? 'silent' : 'older')
}
const inWords = (said: Record<string, string> | undefined): string[] => Object.values(said ?? {})
/** What they ask for that they weren't told. What they were told, and is missing all the same, can't be so: that is for whoever counted, and nobody is asked for it. */
const untoldOf = ({ missing = [] }: Permission, facts: object): { untold?: string[] } => {
  const those = missing.filter((one) => !(one in facts))
  return those.length > 0 ? { untold: those } : {}
}

export interface QuorumSaid {
  /** How many have to be there. More than there are where the documents ask for more people than the body has. */
  needed: number
  /** Not even everybody is enough, and more of them wouldn't be either: nothing can be decided, whoever comes. */
  never?: true
  /** How many officers have to be among them, or how many of the executive committee. */
  officers?: number
  /** What the documents ask besides, for a quorum, in their words. */
  besides?: string[]
  inDocuments: boolean
  /** They ask something of who is there that nobody here knows. */
  unknown?: true
  untold?: string[]
  /** They could not be read, so there may be a rule that nobody knows of here. */
  unread?: true
}

/** With so many there, and so many of those who are something: never more than there are. */
const withSome = (those: Those, present: number, some = 0): Omit<Present, 'quorum'> => {
  const its = Math.min(some, present)
  return { ...those, present, ...(those.officers === undefined ? {} : { officers: its }), ...(those.executive === undefined ? {} : { executive: { ...those.executive, present: its } }) }
}
const someOf = ({ officers, executive }: Those): number | undefined => executive?.size ?? officers

/**
 * What the documents ask of who is there where not even everybody is enough:
 * most often they ask for more people than there are. How many there would have
 * to be of them in all is found by asking, and where no number would do, they
 * ask for something else.
 */
const outOfReach = async (voters: number, because: string[], isEnoughOf: (all: number) => Promise<boolean | undefined>): Promise<QuorumSaid> => {
  const all = await least(voters * 10 + 100, isEnoughOf)
  return { ...(all !== undefined && all > voters ? { needed: all } : { needed: voters, never: true }), besides: because, inDocuments: true }
}

/** The fewest who have to be there for the meeting to decide anything. */
export const quorumFor = async (site: Site, those: Those): Promise<QuorumSaid> => {
  const { voters } = those
  const some = someOf(those)
  // Whoever comes to be on it as well is a member, and has a seat.
  const its = (present: number, among = some, all = voters) => factsOf(withSome({ ...those, voters: all, ...(those.members === undefined ? {} : { members: those.members + all - voters }) }, present, among))
  const ask = (...as: Parameters<typeof its>) => inOnePlace(site, 'enough-there', its(...as))
  const everybody = await ask(voters)
  if (everybody === 'older') return quorumAsBefore(site, those)
  const byBook = usualQuorum(voters)
  if (everybody === undefined) return { needed: byBook, inDocuments: false, unread: true }
  if (everybody !== 'silent') {
    // A quorum that isn't met by who they are isn't met by more of them being there either.
    const because = [...inWords(everybody.reasons), ...inWords(everybody.also?.unmet)]
    if (because.length > 0) return outOfReach(voters, because, async (all) => {
      const said = await ask(all, some, all)
      return typeof said === 'object' ? said.allow && inWords(said.also?.unmet).length === 0 : undefined
    })
    if (!everybody.allow) return { needed: byBook, inDocuments: false, unknown: true, ...untoldOf(everybody, its(voters)) }
  }
  // Where they have no quorum they can still say that with so few nothing could be decided.
  const isFine = async (present: number, among?: number) => {
    const said = await ask(present, among)
    return said === undefined || said === 'older' ? undefined : said === 'silent' || said.allow
  }
  const needed = Math.max(1, (await least(voters, (present) => isFine(present))) ?? byBook)
  if (everybody === 'silent') return needed > byBook ? { needed, inDocuments: true } : { needed: byBook, inDocuments: false }
  const among = some === undefined ? undefined : await least(some, (one) => isFine(voters, one))
  const besides = inWords(everybody.also?.unsaid)
  // Nobody at all is no meeting, whatever a document leaves open.
  return { needed, inDocuments: true, ...(among ? { officers: among } : {}), ...(besides.length > 0 ? { besides } : {}) }
}

/** The same where the policy has no one place for it: each body has a rule of its own, as far as it has any. */
const quorumAsBefore = async (site: Site, those: Those): Promise<QuorumSaid> => {
  const { body, voters } = those
  const officers = someOf(those) ?? 0
  const ask = (present: number, some: number, all = voters) => {
    if (body === MEMBERSHIP) return askRules(site, 'quorum', { 'members-present': present, 'voting-members': all, 'executive-present': some }, { purpose: 'Show' })
    if (body === BOARD) return askRules(site, 'board-quorum', { present, 'entire-body': all, 'officers-present': some }, { purpose: 'Show' })
    // Of a committee there is only what is said of deciding there: with everybody for it, all it can still want is more people.
    return askRules(site, 'deciding', { 'committee-size': all, 'committee-present': present, 'votes-for': present, 'votes-against': 0, 'votes-cast': present, 'quorum-present': true }, { purpose: 'Show' })
  }
  const needed = await least(voters, async (present) => allows(await ask(present, Math.min(officers, present))))
  if (needed === undefined) {
    const everybody = await ask(voters, officers)
    const because = everybody?.answered && !everybody.missing?.length ? inWords(everybody.reasons) : []
    if (because.length > 0) return outOfReach(voters, because, async (all) => allows(await ask(all, officers, all)))
    return { needed: usualQuorum(voters), inDocuments: false, ...(everybody ? {} : { unread: true as const }) }
  }
  const among = await least(officers, async (some) => allows(await ask(voters, some)))
  return { needed: Math.max(1, needed), inDocuments: true, ...(among ? { officers: among } : {}) }
}

/** Whether the documents have a member's vote hang on something, as on good standing, or on how long they have been one: nobody can say that here of somebody without an account. */
export const hangsVotes = async (site: Site): Promise<boolean> =>
  allows(await askRules(site, 'voting', { present: true, 'at-the-meeting': true, 'through-representative': false, 'by-absentee-ballot': false, 'bylaws-amendment': false }, { purpose: 'Show' })) === false

const OrderTerms = z.object({ small: z.boolean().optional().catch(undefined) })
/** Whether a board or a committee with few people goes by the simpler rules the book has for those: it does, unless the documents say no. */
export const allowsSmall = async (site: Site): Promise<boolean> => termsIn(await askRules(site, 'rules-of-order', {}, { purpose: 'Show' }), OrderTerms)?.small ?? true

/** Whether the chair may vote where that would decide it, at a meeting that is no small board. */
export const mayChairVote = async (site: Site, tied: boolean): Promise<boolean> => allows(await askRules(site, 'chair-votes', { tied }, { purpose: 'Show' })) ?? true

const NextTerms = z.object({ 'at-the-meeting': z.boolean().catch(false) })
/** Whether what the next meeting is about is asked before this one is over. */
export const asksForNext = async (site: Site): Promise<boolean> => termsIn(await askRules(site, 'next-agenda', {}, { purpose: 'Show' }), NextTerms)?.['at-the-meeting'] ?? false

/** A motion, for what a vote on it comes to. */
export interface VotedOn {
  kind: MotionKind
  /** What it takes by the book, or by the documents where those are asked in more than one place. */
  takes: Takes
  told: boolean
  about: About
}

export interface Comes {
  /** Whether enough voted for it. */
  adopted: boolean
  inDocuments: boolean
  /** What stands in its way, in their words. */
  because: string[]
  /** What the documents ask besides, that is not so: enough can have voted for it, and it doesn't count for want of that. */
  unmet?: string[]
  /** What they ask besides, that nobody here has said is so. */
  unsaid?: string[]
  /** They ask something of who took part that nobody here knows, so it is by the book. */
  unknown?: true
  /** What that is, by the names that the documents' standards have for it. */
  untold?: string[]
  /** Nobody has written down who is here, so it is as if there were enough. */
  unsure?: true
  /** They could not be read, so it is by the book. */
  unread?: true
}

/** Every group's documents say one of these at the least, where it has any. */
const ANY = ['bodies', 'notice', 'quorum', 'deciding'] as const satisfies readonly Question[]
/**
 * Whether it is on a group's first bylaws, where the documents have no answer:
 * procedure has one for everybody that has something in force. Those change
 * none, so more for than against is enough, as the rules of order have it. A
 * group whose documents have not come here yet has no answer either: a draft
 * of theirs that takes a notice is none of the first, and one is only taken
 * for that where there is nothing of theirs at all.
 */
const areFirst = async (site: Site, { about: { couldBeFirst, matters } }: VotedOn): Promise<boolean> =>
  couldBeFirst === true && matters.includes('bylaws') && (await Promise.all(ANY.map((question) => askRules(site, question, {}, { purpose: 'Show' })))).every((one) => one?.answered === false)
const asFirst = (motion: VotedOn): VotedOn => ({ ...motion, takes: rulesOf(motion.kind).takes, about: { ...motion.about, matters: motion.about.matters.map((one) => (one === 'bylaws' ? 'decision' : one)) } })

/** By the rules of order, of all that it is about at once, and of what it was said to take before. */
const byTheBook = ({ takes, about, told }: VotedOn, those: readonly Matter[], count: Count, voters: number): boolean => {
  const its = { told: about.matters.length === 0 ? told : about.facts['members-told'] === true, voters }
  return [takes, ...those.map((matter) => BY_THE_BOOK[matter])].every((one) => passes(one, count, its) === true)
}

/** What a count comes to. Undefined where it is not decided by one. */
export const comesOf = async (site: Site, there: Present, motion: VotedOn, count: Count): Promise<Comes | undefined> => {
  const { takes, told, about } = motion
  const { matters, facts } = about
  const { voters } = there
  if (passes(takes, count, { told, voters }) === undefined) return undefined
  // How the meeting is held is for the book: but for what takes two-thirds, where the documents say what those are.
  if (matters.length === 0) return asBefore(site, there, motion, count)
  const book = { adopted: byTheBook(motion, matters, count, voters), inDocuments: false, because: [] }
  const { 'members-told': isTold, ...rest } = facts
  const its = { ...factsOf(there), matters, 'votes-for': count.for, 'votes-against': count.against, ...(there.body === MEMBERSHIP ? { 'members-told': isTold === true } : {}), ...rest }
  const said = await inOnePlace(site, 'enough-votes', its)
  if (said === undefined) return { ...book, unread: true }
  if (typeof said === 'string' && (await areFirst(site, motion))) return { ...book, adopted: byTheBook(asFirst(motion), asFirst(motion).about.matters, count, voters) }
  if (said === 'older') return asBefore(site, there, motion, count)
  if (said === 'silent') return book
  const because = inWords(said.reasons)
  if (!said.allow && said.missing?.length && because.length === 0) return { ...book, unknown: true, ...untoldOf(said, its) }
  const silent = MATTERS.filter((matter) => said.silent?.includes(matter))
  const [unmet, unsaid] = [inWords(said.also?.unmet), inWords(said.also?.unsaid)]
  return {
    adopted: said.allow && (silent.length === 0 || byTheBook(motion, silent, count, voters)),
    // Those that have only a quorum say nothing of how many votes it takes. That more were against it is procedure's own to say, whatever they have.
    inDocuments: Object.keys(said.reasons ?? {}).some((key) => key !== 'not-more-for') || matters.some((matter) => !silent.includes(matter) && !(matter === 'bylaws' && said['first-bylaws'])),
    because,
    ...(unmet.length > 0 ? { unmet } : {}),
    ...(unsaid.length > 0 ? { unsaid } : {}),
    ...(there.isUnsure ? { unsure: true } : {}),
  }
}

/** Whether they have a vote on it go by how many members there are in all: found out by not telling them that, of a vote that everybody there was for. */
export const goesByAll = async (site: Site, there: Present, motion: VotedOn): Promise<boolean> =>
  (await comesOf(site, { ...there, members: undefined }, motion, { for: there.present, against: 0 }))?.untold?.includes('all-members') ?? false

/** What the documents make of a vote where the policy has no one place for it. Undefined where they say nothing of it. */
const saidOf = async (site: Site, { body, voters, present, quorum }: Present, takes: Takes, isMain: boolean, count: Count): Promise<Permission | undefined> => {
  const cast = count.for + count.against
  const votes = { 'votes-for': count.for, 'votes-cast': cast }
  const said = async () => {
    if (takes === 'two-thirds') return askRules(site, 'supermajority', { ...votes, 'quorum-present': quorum, 'quorum-votes': present }, { purpose: 'Show' })
    // How the group decides is about what it decides: a recess is for the book.
    if (takes !== 'majority' || !isMain) return undefined
    if (body === BOARD) return askRules(site, 'board-decisions', { present, 'entire-body': voters, 'votes-for': count.for, 'all-assets': false }, { purpose: 'Show' })
    const those = body === MEMBERSHIP ? { 'members-present': present, 'voting-members': voters } : { 'committee-size': voters, 'committee-present': present }
    return askRules(site, 'deciding', { ...those, ...votes, 'votes-against': count.against, 'quorum-present': quorum }, { purpose: 'Show' })
  }
  const answer = await said()
  // One that asks for something nobody here knows says nothing of the count.
  return answer?.answered && !(answer.missing?.length && !answer.allow) ? answer : undefined
}
const asBefore = async (site: Site, there: Present, motion: VotedOn, count: Count): Promise<Comes> => {
  const { kind, takes, about } = motion
  const said = await saidOf(site, there, takes, rulesOf(kind).rank === 1, count)
  if (!said) return { adopted: byTheBook(motion, about.matters, count, there.voters), inDocuments: false, because: [] }
  // How the group decides is no answer to what else it is about.
  const rest = takes === 'majority' ? about.matters.filter((matter) => matter !== 'decision') : []
  return { adopted: said.allow && (rest.length === 0 || byTheBook(motion, rest, count, there.voters)), inDocuments: true, because: inWords(said.reasons) }
}

/** The ways in which a vote that nobody counted can have gone, where the chair said that it carried: everybody for it, one for it and nobody else voting, and as close as it can be. What holds of all three holds of any other. */
const uncounted = (present: number): Count[] => {
  const less = Math.floor(Math.max(0, present - 1) / 2)
  return [{ for: present, against: 0 }, { for: 1, against: 0 }, { for: less + 1, against: less }]
}
/** What comes of a vote that nobody counted: by consent everybody was for it. Null where that turns on how it went, so that it has to be counted. */
export const comesUncounted = async (site: Site, there: Present, motion: VotedOn, { isConsent }: { isConsent: boolean }): Promise<Comes | null | undefined> => {
  const [all, ...others] = await Promise.all((isConsent ? uncounted(there.present).slice(0, 1) : uncounted(there.present)).map((count) => comesOf(site, there, motion, count)))
  return others.some((one) => one?.adopted !== all?.adopted) ? null : all
}

/** So many that no rounding makes one kind of majority look like another. */
const MANY = 60
/** A meeting with everybody there, for what the documents ask whoever comes. */
export const everybodyOf = (body: string): Present => ({ body, voters: MANY, ...(body === MEMBERSHIP ? { members: MANY } : {}), present: MANY, officers: MANY, executive: { present: MANY, size: MANY }, quorum: true })

const OF_ALL: Record<ByShare['share'], (all: number) => number> = {
  'more-than-half': (all) => Math.floor(all / 2) + 1,
  half: (all) => Math.ceil(all / 2),
  'two-thirds': (all) => Math.ceil((all * 2) / 3),
  'three-quarters': (all) => Math.ceil((all * 3) / 4),
  everybody: (all) => all,
}
/**
 * Whose share it is that so many votes are: found out by there being two more
 * of those, and nobody else more. Then as many votes as before aren't enough,
 * and two more are.
 */
const whoseShare = async (there: Present, votes: number, isEnough: (its: Present, inFavor: number) => Promise<boolean>): Promise<ByShare['whose'] | undefined> => {
  const { voters, members, seats, present } = there
  // Nobody can be for it who isn't there, and nobody is there who has no vote.
  const more = Math.max(present, votes + 2)
  const roomy: Present = { ...there, present: more, voters: Math.max(voters, more) }
  const isBy = async (its: Present, before: Present = roomy) => (await isEnough(before, votes)) && !(await isEnough(its, votes)) && (await isEnough({ ...its, present: Math.max(its.present, more) }, votes + 2))
  if (members !== undefined && (await isBy({ ...roomy, members: Math.max(members, roomy.voters) + 2 }))) return 'members'
  if (seats !== undefined && (await isBy({ ...roomy, seats: Math.max(seats, roomy.voters) + 2 }))) return 'seats'
  if (await isBy({ ...there, voters: voters + 2 }, there)) return 'voters'
  if (await isBy({ ...there, present: present + 2, voters: Math.max(voters, present + 2) }, there)) return 'here'
  return undefined
}
/**
 * Whether it is that many votes however many vote. Most often it goes by the
 * votes that are cast. Where it goes by all the members, "if all 7 of us vote"
 * would have them believe that fewer do where fewer vote.
 */
const alwaysOf = async (site: Site, there: Present, motion: VotedOn, votes: number): Promise<Pick<Needs, 'always' | 'by'>> => {
  const ask = (its: Present, inFavor: number, against = 0) => comesOf(site, its, motion, { for: inFavor, against })
  const fewer = votes - 1
  if (fewer < 1) return {}
  // With nobody against it, and with as many as there can be for it still to have the most.
  const [alone, close] = await Promise.all([ask(there, fewer), ask(there, fewer, Math.min(fewer - 1, there.present - fewer))])
  if (!alone || !close || alone.adopted || close.adopted) return {}
  if (alone.because.length !== 1) return { always: true }
  const { voters, members, seats, present } = there
  const whose = await whoseShare(there, votes, async (its, inFavor) => (await ask(its, inFavor))?.adopted === true)
  const all = { here: present, members: Math.max(members ?? 0, voters), seats, voters }[whose ?? 'voters'] ?? voters
  // Of those who are there it is asked with some who aren't: a share of all of them can be enough by itself.
  const many: Present = whose === 'here' ? { ...everybodyOf(there.body), voters: MANY * 1.5, ...(there.body === MEMBERSHIP ? { members: MANY * 1.5 } : {}) } : everybodyOf(there.body)
  const most = whose && (await least(MANY, async (inFavor) => (await ask(many, inFavor))?.adopted))
  const share = SHARES.find((one) => OF_ALL[one](MANY) === most && OF_ALL[one](all) === votes)
  return { always: true, ...(whose && share ? { by: { whose, share, all } } : {}) }
}

/** What it takes for a motion to be adopted with those who are there. */
export interface WhatItTakes {
  /** How many votes that is, and what is asked besides: as the motion keeps it. */
  needs: Needs
  /** What that is, in the documents' words. */
  says: string[]
  inDocuments: boolean
  /** Only a count shows whether it is enough. */
  mustCount: boolean
  unknown?: true
  untold?: string[]
  unsure?: true
  unread?: true
}
/** Found out by asking what they make of each vote that there could be. Undefined where it is about how the meeting is held. */
export const whatItTakes = async (site: Site, there: Present, motion: VotedOn): Promise<WhatItTakes | undefined> => {
  const { present, isUnsure } = there
  if (motion.about.matters.length === 0) return undefined
  const ask = (inFavor: number) => comesOf(site, there, motion, { for: inFavor, against: present - inFavor })
  const [all, without] = await Promise.all([ask(present), comesUncounted(site, there, motion, { isConsent: false })])
  if (!all) return undefined
  const votes = isUnsure ? null : (await least(present, async (inFavor) => (await ask(inFavor))?.adopted)) ?? null
  const short = votes === null ? all : votes > 0 ? await ask(votes - 1) : undefined
  const { inDocuments, unmet, unsaid, unknown, untold, unread, unsure } = all
  return {
    needs: { votes, of: isUnsure ? null : present, ...(votes === null ? {} : await alwaysOf(site, there, motion, votes)), ...(unmet ? { unmet } : {}), ...(unsaid ? { unsaid } : {}) },
    says: short?.because ?? [],
    inDocuments: inDocuments || (short?.inDocuments ?? false),
    mustCount: without === null,
    ...(unknown ? { unknown } : {}),
    ...(untold ? { untold } : {}),
    ...(unread ? { unread } : {}),
    ...(unsure ? { unsure } : {}),
  }
}

/** One where some aren't there, some of those who are vote neither way, and some of the members have no vote: half of the votes is half of nothing else then. */
const SOME = { voters: 100, present: 80, members: 120 } as const
const notAllOf = (body: string): Present => ({ ...everybodyOf(body), ...SOME, ...(body === MEMBERSHIP ? {} : { members: undefined }) })
/** Votes that are enough by one sentence and may not be by the documents, with so many there: the closest there can be, where everybody votes and where one of them doesn't, and one vote alone. */
const justEnough = (present: number): Count[] => {
  const most = (cast: number, inFavor: number): Count => ({ for: inFavor, against: cast - inFavor })
  return [...[present, present - 1].filter((cast) => cast > 0).flatMap((cast) => [most(cast, Math.floor(cast / 2) + 1), most(cast, Math.ceil((cast * 2) / 3))]), { for: 1, against: 0 }, { for: present, against: 0 }]
}
/**
 * What a motion takes where that is another vote than the one it would usually
 * be, and in what words of the documents: found out by asking them what they
 * make of a vote that is just enough by the book, and then of what is just
 * enough with those who are there. So whoever says that sentence says what
 * comes of the vote. Nothing where the documents say the same, or nothing.
 */
export const asksOf = async (site: Site, there: Present, motion: VotedOn): Promise<{ takes?: Takes; asks?: string }> => {
  const { matters, facts } = motion.about
  if (matters.length === 0 && motion.takes !== 'two-thirds') return {}
  const any = await askRules(site, 'enough-votes', {} as Parameters<typeof askRules<'enough-votes'>>[2], { purpose: 'Show' })
  // Nobody can read them: it goes by the book then, and nothing more is asked.
  if (any === undefined) {
    const strict = matters.map((matter) => BY_THE_BOOK[matter]).find((one) => one !== 'majority')
    return strict && strict !== motion.takes ? { takes: strict } : {}
  }
  // Where so many aren't enough for any vote, it takes everybody.
  const isSome = (await comesOf(site, notAllOf(there.body), { ...motion, about: { ...motion.about, facts: { ...facts, 'members-told': true } } }, { for: SOME.present, against: 0 }))?.adopted
  const some = isSome ? notAllOf(there.body) : everybodyOf(there.body)
  const least = async (isTold: boolean): Promise<{ takes: Takes | undefined; because: string[] }> => {
    const ask = (inFavor: number) => comesOf(site, some, { ...motion, about: { ...motion.about, facts: { ...facts, 'members-told': isTold } } }, { for: inFavor, against: MANY - inFavor })
    const [just, two, less] = await Promise.all([MANY / 2 + 1, (MANY * 2) / 3, (MANY * 2) / 3 - 1].map(ask))
    return just?.adopted ? { takes: 'majority', because: [] } : { takes: two?.adopted && !less?.adopted ? 'two-thirds' : undefined, because: just?.because ?? [] }
  }
  const [told, untold] = await Promise.all([least(true), least(false)])
  const now = facts['members-told'] === true ? told : untold
  const takes = told.takes === untold.takes ? told.takes : told.takes === 'majority' && untold.takes === 'two-thirds' ? 'more-if-untold' : undefined
  const isEnough = (count: Count) => passes(takes ?? motion.takes, count, { told: facts['members-told'] === true, voters: there.voters }) === true
  // It is enough of the votes: but with so few there it can take more of them, or no vote would do. That nobody can decide anything there is said by itself.
  const short = async (): Promise<string[]> => {
    if (now.because.length > 0 || !there.quorum || there.present === 0 || there.isUnsure) return now.because
    const comes = await Promise.all(justEnough(there.present).filter(isEnough).map((count) => comesOf(site, there, motion, count)))
    return comes.find((one) => one && !one.adopted)?.because ?? []
  }
  const because = await short()
  return { ...(takes && takes !== motion.takes ? { takes } : {}), ...(because.length > 0 ? { asks: because.join(' ') } : {}) }
}
