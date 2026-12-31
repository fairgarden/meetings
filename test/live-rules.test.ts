import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Matter } from '@fairgarden/meetings/lib/matters'
import type { About } from '@fairgarden/meetings/lib/live/about'
import { allowsSmall, asksForNext, asksOf, comesOf, comesUncounted, hangsVotes, mayChairVote, quorumFor, whatItTakes, type Present, type Those, type VotedOn } from '@fairgarden/meetings/lib/live/rules'
import { passes, usualQuorum } from '@fairgarden/meetings/lib/order/votes'
import type { askRules } from '@fairgarden/meetings/lib/policy'
import type { Question } from '@fairgarden/meetings/lib/standards'
import type { Site } from '@fairgarden/meetings/lib/site'
import { BEFORE_BYLAWS, ENTIRE, ORGANIZATIONS, theyAnswer, THEY_MAKE } from './helpers/organizations'

/**
 * What is asked of the documents while a meeting is held, and that it is what
 * procedure makes of the same: the documents are what procedure writes from
 * the answers to its own questions. See `test/organizations`.
 */

/** Whose documents they are; `older` where their procedure is from before a vote was asked about in one place; nobody has any where it is undefined, and `unread` where they can't be read. */
let its: { name: string; older?: true } | 'unread' | undefined
/** Which other questions something is said of, where nobody has any. */
let says: (question: Question) => boolean
/** A rule of nobody's here, for what a vote takes: that many of them have to be for it, however many vote. Of two, each is a rule of its own. */
let takes: ((facts: Record<string, number>) => number | [number, number]) | undefined
const asked: Question[] = []
const told: Record<string, unknown>[] = []
vi.mock('@fairgarden/meetings/lib/policy', () => ({
  askRules: (async (_, question, facts) => {
    asked.push(question)
    told.push(facts)
    if (its === 'unread') return undefined
    if (takes && question === 'enough-votes' && Object.keys(facts).length > 0) {
      const those = facts as unknown as Record<string, number>
      const [share, besides = 0] = [takes(those)].flat()
      const reasons = { ...(those['votes-for'] >= share ? {} : { share: 'So many of them have to vote for it.' }), ...(those['votes-for'] >= besides ? {} : { besides: 'So many of the others do too.' }), ...(those['votes-for'] > those['votes-against'] ? {} : { 'not-more-for': 'More have to be for it than against it.' }) }
      return { answered: true, allow: Object.keys(reasons).length === 0, reasons, missing: [] }
    }
    if (its === undefined && says(question)) return { answered: true, terms: {} }
    if (its === undefined || (its.older && (question === 'enough-there' || question === 'enough-votes'))) return { answered: false }
    return theyAnswer(its.name, question, facts)
  }) as typeof askRules,
}))

const site = { tenant: '11th.garden' } as Site
beforeEach(() => {
  its = undefined
  takes = undefined
  says = () => false
  asked.length = 0
  told.length = 0
})

const MEMBERS: Those = { body: 'membership', voters: ENTIRE.membership, executive: { present: ENTIRE.executive, size: ENTIRE.executive } }
const BODIES = {
  membership: MEMBERS,
  board: { body: 'board', voters: ENTIRE.board, officers: 4 },
  executive: { body: 'executive', voters: ENTIRE.executive, officers: 4 },
  committee: { body: 'committee:grounds-committee', voters: ENTIRE.committee },
} as const satisfies Record<string, Those>
/** So many of the members, with everybody of the executive committee among them who can be. */
const members = (present: number, more: Partial<Present> = {}): Present => ({ ...MEMBERS, present, executive: { present: Math.min(present, ENTIRE.executive), size: ENTIRE.executive }, quorum: true, ...more })

const vote = (matters: Matter[] = ['decision'], facts: About['facts'] = {}, more: Partial<VotedOn> = {}): VotedOn => ({ kind: 'main', takes: 'majority', told: false, about: { matters, facts: { 'all-assets': false, 'members-told': true, ...facts } }, ...more })
const recess: VotedOn = { kind: 'recess', takes: 'majority', told: false, about: { matters: [], facts: {} } }

describe('a quorum', () => {
  /** What each of them asks for of each body; and where it isn't here, they say nothing of it. */
  const QUORUM: Record<string, Partial<Record<keyof typeof BODIES, number>>> = {
    ...Object.fromEntries(ORGANIZATIONS.map((name) => [name, { membership: 8, executive: 3 }])),
    third: { membership: 5, executive: 3 },
    committee: { membership: 5, executive: 3 },
    'three-quarters': { membership: 5, executive: 3 },
    'no-quorum': { membership: 1, executive: 3 },
    elect: { membership: 8, board: 3 },
    // A board that the members elect has a quorum of its own: more than half of its seats.
    removing: { membership: 8, board: 5 },
    committees: { membership: 8, executive: 2, committee: 2 },
    executive: { membership: 8, executive: 5 },
  }

  it.each(ORGANIZATIONS)('is what the documents of “%s” say, for each body, and the book’s where they don’t', async (name) => {
    its = { name }
    for (const [body, those] of Object.entries(BODIES)) {
      const said = QUORUM[name][body as keyof typeof BODIES]
      const { needed, inDocuments } = await quorumFor(site, those)
      expect({ body, needed, inDocuments }).toEqual({ body, needed: said ?? usualQuorum(those.voters), inDocuments: said !== undefined })
    }
  })

  it('is more than half where there are no documents, and says so where they can’t be read', async () => {
    expect(await quorumFor(site, MEMBERS)).toEqual({ needed: 8, inDocuments: false })
    its = 'unread'
    expect(await quorumFor(site, MEMBERS)).toEqual({ needed: 8, inDocuments: false, unread: true })
  })

  it('can ask for some of the executive committee among the members, whom an officer of a committee isn’t one of', async () => {
    its = { name: 'committee' }
    expect(await quorumFor(site, MEMBERS)).toMatchObject({ needed: 5, officers: expect.any(Number) as number })
    its = { name: 'usual' }
    expect(await quorumFor(site, MEMBERS)).not.toHaveProperty('officers')
  })

  it('can be more than it takes only where a vote hangs on something that nobody here knows', async () => {
    const not = []
    for (const name of ORGANIZATIONS) {
      its = { name }
      if (!(await hangsVotes(site))) not.push(name)
    }
    // Everywhere else a member has to be in good standing. Here a board votes for them all.
    expect(not).toEqual(['board'])
    for (const one of [undefined, 'unread' as const]) {
      its = one
      expect(await hangsVotes(site)).toBe(false)
    }
  })

  it.each([{ name: 'committees' }, { name: 'usual', older: true as const }, { name: 'elect', older: true as const }])('is never asked about more officers than there are people, of %o', async (one) => {
    its = one
    for (const those of [BODIES.board, BODIES.executive, MEMBERS]) await quorumFor(site, those)
    const there = told.flatMap((facts) => {
      const present = Number(facts.present ?? facts['members-present'])
      return ['officers-present', 'executive-present'].flatMap((name) => (facts[name] === undefined || Number.isNaN(present) ? [] : [[Number(facts[name]) <= present, facts]]))
    })
    expect(there.length).toBeGreaterThan(0)
    expect(there.filter(([isSo]) => !isSo)).toEqual([])
  })

  it('that asks for more people than the body has says how many there would have to be, and is no quorum of one', async () => {
    its = { name: 'executive' }
    expect(await quorumFor(site, { ...BODIES.executive, voters: 4 })).toEqual({ needed: 5, besides: [expect.stringMatching(/five|5/)], inDocuments: true })
    // With one more there it is a quorum like any other.
    expect(await quorumFor(site, BODIES.executive)).toEqual({ needed: 5, inDocuments: true, officers: 2 })
    its = { name: 'usual' }
    for (const voters of [1, 2]) expect(await quorumFor(site, { ...BODIES.executive, voters, officers: voters })).toMatchObject({ inDocuments: true, needed: Math.floor(voters / 2) + 1 })
  })

  it('of an older procedure is the book’s, where no body has a rule of its own that can be asked', async () => {
    its = { name: 'usual', older: true }
    expect(await quorumFor(site, BODIES.committee)).toMatchObject({ needed: 4, inDocuments: false })
    expect(await quorumFor(site, MEMBERS)).toEqual({ needed: 8, inDocuments: false })
  })
})

describe('what a count comes to', () => {
  /** The fewest for it that are enough, with everybody else abstaining and with everybody else against it, as procedure had it worked out. */
  const least = async (there: Present, motion: VotedOn): Promise<[number | null, number | null]> => {
    const fewest = async (isAgainst: boolean) => {
      for (let inFavor = 1; inFavor <= there.present; inFavor += 1) if ((await comesOf(site, there, motion, { for: inFavor, against: isAgainst ? there.present - inFavor : 0 }))?.adopted) return inFavor
      return null
    }
    return [await fewest(false), await fewest(true)]
  }
  const everyNumber = (motion: VotedOn) => Promise.all(Array.from({ length: ENTIRE.membership }, (_, one) => least(members(one + 1), motion)))

  it.each(ORGANIZATIONS)('is what procedure makes of it by the documents of “%s”, with every number there', async (name) => {
    its = { name }
    const { first, again, untold } = THEY_MAKE[name]
    expect(await everyNumber(vote())).toEqual(first)
    expect(await everyNumber(vote(['decision', 'again'], {}, { told: true }))).toEqual(again)
    expect(await everyNumber(vote(['decision', 'again'], { 'members-told': false }))).toEqual(untold)
  })

  it('is by the book where nothing is said, or nobody can read it, and says which', async () => {
    expect(await comesOf(site, members(9), vote(), { for: 5, against: 4 })).toEqual({ adopted: true, inDocuments: false, because: [] })
    expect(await comesOf(site, members(9), vote(), { for: 4, against: 4 })).toEqual({ adopted: false, inDocuments: false, because: [] })
    its = 'unread'
    expect(await comesOf(site, members(9), vote(), { for: 5, against: 4 })).toEqual({ adopted: true, inDocuments: false, because: [], unread: true })
  })

  it('is by the book where it is about how the meeting is held, whatever the documents ask of a decision', async () => {
    its = { name: 'three-quarters' }
    expect(await comesOf(site, members(9), recess, { for: 5, against: 4 })).toMatchObject({ adopted: true, inDocuments: false })
    expect(await comesOf(site, members(9), vote(), { for: 5, against: 4 })).toMatchObject({ adopted: false, inDocuments: true, because: [expect.stringMatching(/quarters|75/)] })
    // Nobody votes on what the chair decides.
    expect(await comesOf(site, members(9), { ...recess, kind: 'point-of-order', takes: 'chair' }, { for: 5, against: 4 })).toBeUndefined()
  })

  it('is by the documents where nobody has written down who is there, as if there were enough, and says so', async () => {
    its = { name: 'three-quarters' }
    const unsure = members(9, { isUnsure: true })
    expect(await comesOf(site, unsure, vote(), { for: 5, against: 4 })).toMatchObject({ adopted: false, inDocuments: true, unsure: true })
    expect(await comesOf(site, unsure, vote(), { for: 7, against: 2 })).toMatchObject({ adopted: true, inDocuments: true, unsure: true })
  })

  it('counts whoever is there and doesn’t vote, where the documents ask for so many of those', async () => {
    its = { name: 'usual' }
    // Of a vote to take back what was decided, that nobody was told of: more than half of everybody there is.
    const again = vote(['decision', 'again'], { 'members-told': false })
    const [ten, all] = await Promise.all([10, 14].map((present) => comesOf(site, members(present), again, { for: 7, against: 1 })))
    expect([ten?.adopted, all?.adopted]).toEqual([true, THEY_MAKE.usual.untold[13][0]! <= 7])
  })

  it('has votes enough and doesn’t count, where a change to the bylaws was sent too late, or not in these words', async () => {
    its = { name: 'usual' }
    const bylaws = (facts: About['facts']) => comesOf(site, members(10), vote(['bylaws'], facts, { takes: 'two-thirds' }), { for: 9, against: 1 })
    expect(await bylaws({ 'change-notice': 14, 'voted-as-sent': true })).toEqual({ adopted: true, inDocuments: true, because: [] })
    expect(await bylaws({ 'change-notice': 10, 'voted-as-sent': true })).toEqual({ adopted: true, inDocuments: true, because: [], unmet: [expect.stringContaining('14')] })
    // Too few for it is no more than that.
    expect(await comesOf(site, members(10), vote(['bylaws'], { 'change-notice': 14, 'voted-as-sent': true }, { takes: 'two-thirds' }), { for: 6, against: 4 })).toMatchObject({ adopted: false, inDocuments: true })
  })

  it('says what somebody has to make sure of, where the documents ask for more than a count', async () => {
    its = { name: 'cause' }
    const removed = await comesOf(site, members(10), vote(['removing-an-officer'], { position: 'treasurer' }), { for: 10, against: 0 })
    expect(removed).toMatchObject({ adopted: true, inDocuments: true, unsaid: expect.any(Array) as string[] })
  })

  it('is asked of a committee’s own rule, and by the book where only the members have one', async () => {
    const three: Present = { ...BODIES.committee, present: 3, quorum: true }
    its = { name: 'three-quarters' }
    expect(await comesOf(site, three, vote(), { for: 2, against: 1 })).toMatchObject({ adopted: true, inDocuments: false })
    its = { name: 'committees' }
    // They say how many have to be there, and nothing of the vote.
    expect(await comesOf(site, three, vote(), { for: 2, against: 1 })).toMatchObject({ adopted: true, inDocuments: false })
    expect(await comesOf(site, { ...three, present: 1 }, vote(), { for: 1, against: 0 })).toMatchObject({ adopted: false, inDocuments: true })
  })

  it('is not “by our documents” where those have only a quorum, whether it is won or lost', async () => {
    its = { name: 'committees' }
    const all: Present = { ...BODIES.committee, present: 6, quorum: true }
    expect(await comesOf(site, all, vote(), { for: 4, against: 2 })).toMatchObject({ adopted: true, inDocuments: false })
    // That more were against it than for it is what procedure says of any vote, and no rule of theirs.
    expect(await comesOf(site, all, vote(), { for: 2, against: 4 })).toMatchObject({ adopted: false, inDocuments: false, because: [expect.any(String)] })
  })

  it('is held to the book too, for as much of it as the documents say nothing of', async () => {
    its = { name: 'usual' }
    const ending = (inFavor: number) => comesOf(site, members(10), vote(['ending-a-membership'], {}, { takes: 'two-thirds' }), { for: inFavor, against: 10 - inFavor })
    // Enough of a vote on anything else, and the book asks for two-thirds.
    expect(await comesOf(site, members(10), vote(), { for: 6, against: 4 })).toMatchObject({ adopted: true })
    expect(await ending(6)).toMatchObject({ adopted: false })
    expect(await ending(7)).toMatchObject({ adopted: true })
  })

  it('goes by the book where they ask something of who voted that nobody here knows, and isn’t lost for that', async () => {
    its = { name: 'committee' }
    const { executive, ...nobodyKnows } = members(10)
    expect(executive).toBeDefined()
    expect(await comesOf(site, nobodyKnows, vote(), { for: 6, against: 4 })).toEqual({ adopted: true, inDocuments: false, because: [], unknown: true, untold: ['executive-present', 'executive-size'] })
    expect(await comesOf(site, nobodyKnows, vote(), { for: 4, against: 6 })).toMatchObject({ adopted: false })
  })

  it('of an older procedure is what deciding there takes, and the book’s of what it has no rule for', async () => {
    its = { name: 'three-quarters', older: true }
    expect(await comesOf(site, members(9), vote(), { for: 5, against: 4 })).toMatchObject({ adopted: false, inDocuments: true })
    expect(await comesOf(site, members(9), vote(), { for: 7, against: 2 })).toMatchObject({ adopted: true, inDocuments: true })
    expect(await comesOf(site, members(9), vote([], {}, { kind: 'close-debate', takes: 'two-thirds' }), { for: 5, against: 4 })).toMatchObject({ adopted: false })
  })
})

describe('the first bylaws of a group', () => {
  /** A draft of procedure's, which takes two-thirds by the book for anybody who has bylaws. */
  const ADOPTING = vote(['bylaws'], { 'change-notice': 0, 'voted-as-sent': true }, { takes: 'two-thirds', about: { matters: ['bylaws'], facts: { 'change-notice': 0, 'voted-as-sent': true, 'members-told': false }, couldBeFirst: true } })
  /** With no documents at all, and with a policy that has nothing in it but what procedure asks. */
  const THOSE = [undefined, ...BEFORE_BYLAWS.flatMap((name) => [{ name }, { name, older: true as const }])]

  it('are adopted by more for than against, without notice, and by the book', async () => {
    // One that has something in force already, and a procedure from before that could be told, says too little.
    for (const one of THOSE) {
      its = one
      expect([one, await comesOf(site, members(11), ADOPTING, { for: 6, against: 5 })]).toEqual([one, { adopted: true, inDocuments: false, because: [] }])
      expect([one, await comesOf(site, members(11), ADOPTING, { for: 5, against: 5 })]).toMatchObject([one, { adopted: false, inDocuments: false }])
      expect([one, await whatItTakes(site, members(11), ADOPTING)]).toMatchObject([one, { needs: { votes: 6, of: 11 }, inDocuments: false }])
      expect([one, await asksOf(site, members(11), ADOPTING)]).toEqual([one, { takes: 'majority' }])
    }
  })

  it('are nothing that anybody takes a change for, where the documents say something, or nobody can read them', async () => {
    const TEN = { for: 6, against: 5 }
    for (const one of [{ name: 'usual' }, { name: 'usual', older: true as const }, { name: 'third', older: true as const }, 'unread' as const]) {
      its = one
      expect([one, await comesOf(site, members(11), ADOPTING, TEN)]).toMatchObject([one, { adopted: false }])
      expect([one, await asksOf(site, members(11), ADOPTING)]).not.toMatchObject([one, { takes: 'majority' }])
    }
    // Of a motion in somebody's own words, and of a draft that takes a notice, nobody knows that they are the first. None of the group's documents may have come yet.
    for (const one of [undefined, { name: 'nothing-yet', older: true as const }]) {
      its = one
      const change = { ...ADOPTING, about: { matters: ADOPTING.about.matters, facts: ADOPTING.about.facts } }
      expect([one, await comesOf(site, members(11), change, TEN)]).toMatchObject([one, { adopted: false }])
      expect([one, await whatItTakes(site, members(11), change)]).toMatchObject([one, { needs: { votes: 8, of: 11 } }])
    }
    // And neither where they say anything at all of how the group decides, though nothing of votes in one place.
    its = undefined
    says = (question) => question === 'bodies'
    expect(await comesOf(site, members(11), ADOPTING, TEN)).toMatchObject({ adopted: false })
  })
})

describe('what it takes, before anybody votes', () => {
  it.each(ORGANIZATIONS)('is the number that is enough by the documents of “%s”, with every number there', async (name) => {
    its = { name }
    for (let present = 1; present <= ENTIRE.membership; present += 1) {
      const takes = await whatItTakes(site, members(present), vote())
      expect({ present, votes: takes?.needs.votes, of: takes?.needs.of }).toEqual({ present, votes: THEY_MAKE[name].first[present - 1][1], of: present })
    }
  })

  it('has to be counted wherever how it went could matter, and by voice what is said stands whatever it was', async () => {
    for (const name of ORGANIZATIONS) {
      its = { name }
      for (const motion of [vote(), vote(['decision', 'again'], { 'members-told': false }), vote(['decision', 'again'])]) {
        for (let present = 1; present <= ENTIRE.membership; present += 1) {
          const there = members(present)
          // All that somebody can have heard as "the ayes have it": more for it than against it.
          const heard = await Promise.all(Array.from({ length: present }, (_, one) => one + 1).flatMap((inFavor) => [0, Math.max(0, Math.min(inFavor - 1, present - inFavor))].map(async (against) => (await comesOf(site, there, motion, { for: inFavor, against }))!.adopted)))
          const comes = await comesUncounted(site, there, motion, { isConsent: false })
          const isTheSame = new Set(heard).size === 1
          expect({ name, present, is: comes === null ? 'counted' : comes?.adopted }).toEqual({ name, present, is: isTheSame ? heard[0] : 'counted' })
          expect((await whatItTakes(site, there, motion))?.mustCount).toBe(!isTheSame)
        }
      }
    }
  })

  it('by consent is what comes of everybody being for it', async () => {
    its = { name: 'three-quarters' }
    expect(await comesUncounted(site, members(9), vote(), { isConsent: true })).toMatchObject({ adopted: true })
    expect(await comesUncounted(site, members(9), vote(), { isConsent: false })).toBeNull()
    // With too few there nobody can decide anything.
    expect(await comesUncounted(site, members(3), vote(), { isConsent: true })).toMatchObject({ adopted: false })
  })

  it('says what stands in the way besides the votes, and that none would do', async () => {
    its = { name: 'usual' }
    expect(await whatItTakes(site, members(10), vote(['bylaws'], { 'change-notice': 3 }, { takes: 'two-thirds' }))).toMatchObject({ needs: { votes: 7, of: 10, unmet: [expect.stringContaining('14')] } })
    expect(await whatItTakes(site, members(4), vote())).toMatchObject({ needs: { votes: null, of: 4 }, mustCount: false })
    expect(await whatItTakes(site, members(9), recess)).toBeUndefined()
    // How many of whom, nobody knows: but not that a voice vote does.
    its = { name: 'three-quarters' }
    expect(await whatItTakes(site, members(5, { isUnsure: true }), vote())).toMatchObject({ needs: { votes: null, of: null }, mustCount: true, unsure: true })
  })
})

describe('a number of votes that doesn’t go by how many vote', () => {
  it.each(ORGANIZATIONS)('is said to be one by the documents of “%s” wherever it is, and nowhere else', async (name) => {
    its = { name }
    const removing = vote(['removing-an-officer'], { position: 'director' })
    for (const motion of [vote(), vote(['bylaws'], { 'change-notice': 30, 'voted-as-sent': true }, { takes: 'two-thirds' }), removing]) {
      for (const present of [2, 5, 8, 11, ENTIRE.membership]) {
        const there = members(present, { members: ENTIRE.membership + 3 })
        const { votes, always, by } = (await whatItTakes(site, there, motion))!.needs
        if (votes === null || votes < 2) continue
        // With one vote fewer, however many are against it.
        const fewer = await Promise.all(Array.from({ length: present - votes + 2 }, async (_, against) => (await comesOf(site, there, motion, { for: votes - 1, against }))!.adopted))
        expect({ present, always: always === true }).toEqual({ present, always: !fewer.includes(true) })
        if (by) expect(by).toEqual({ whose: 'members', share: 'more-than-half', all: ENTIRE.membership + 3 })
      }
    }
  })

  /** Eleven members, of whom nine have a vote; and a board with nine seats, of which two are empty. */
  const OF_MEMBERS = members(7, { voters: 9, members: 11 })
  const OF_BOARD: Present = { body: 'board', voters: 7, seats: 9, present: 7, officers: 4, quorum: true }
  const FACT = { members: 'all-members', voters: 'entire-body', seats: 'entire-body', here: 'present' } as const
  const OF = { 'more-than-half': (all: number) => Math.floor(all / 2) + 1, half: (all: number) => Math.ceil(all / 2), 'two-thirds': (all: number) => Math.ceil((2 * all) / 3), 'three-quarters': (all: number) => Math.ceil((3 * all) / 4), everybody: (all: number) => all }

  it('is said with whose share that is, of how many, in one sentence', async () => {
    for (const [there, whose, all] of [[OF_MEMBERS, 'members', 11], [OF_MEMBERS, 'voters', 9], [OF_MEMBERS, 'here', 7], [OF_BOARD, 'seats', 9], [OF_BOARD, 'here', 7]] as const) {
      for (const [share, of] of Object.entries(OF)) {
        takes = (facts) => of(facts[FACT[whose]])
        const votes = of(all)
        const said = (await whatItTakes(site, there, vote()))!.needs
        // With more than there are here nobody can adopt it: that is said in its place.
        expect([whose, share, said]).toEqual([whose, share, votes > there.present ? { votes: null, of: there.present } : { votes, of: there.present, always: true, by: { whose, share, all } }])
      }
    }
    // Of a board with nobody missing, by those who are on it.
    takes = (facts) => OF.half(facts['in-office'] ?? facts['entire-body'])
    expect((await whatItTakes(site, OF_BOARD, vote()))!.needs).toEqual({ votes: 4, of: 7, always: true, by: { whose: 'voters', share: 'half', all: 7 } })
  })

  it('is the share of those who are there, also where a share of all of them is enough by itself', async () => {
    // Three quarters of the four who are there, unless more than half of all the members are for it.
    const few = members(4, { voters: 9, members: 11 })
    takes = (facts) => Math.min(OF['three-quarters'](facts.present), OF['more-than-half'](facts['all-members']))
    expect((await whatItTakes(site, few, vote()))!.needs).toEqual({ votes: 3, of: 4, always: true, by: { whose: 'here', share: 'three-quarters', all: 4 } })
  })

  it('is said without that where it is no share that has a sentence', async () => {
    takes = () => 5
    expect((await whatItTakes(site, OF_MEMBERS, vote()))!.needs).toEqual({ votes: 5, of: 7, always: true })
    takes = (facts) => Math.ceil(facts['all-members'] * 0.6)
    expect((await whatItTakes(site, OF_MEMBERS, vote()))!.needs).toEqual({ votes: 7, of: 7, always: true })
    // Of two rules it is the share of either, and one sentence would leave out the other.
    const both = members(7, { voters: 10, members: 11 })
    takes = (facts) => [OF['more-than-half'](facts['all-members']), OF['more-than-half'](facts['entire-body'])]
    expect((await whatItTakes(site, both, vote()))!.needs).toEqual({ votes: 6, of: 7, always: true })
  })

  it('is not said to be that many where fewer are enough once enough others vote as well', async () => {
    // Five of them have to vote, for it or against it: three for it are enough with two against it, and not alone.
    takes = (facts) => (facts['votes-for'] + facts['votes-against'] >= 5 ? 0 : 99)
    expect((await whatItTakes(site, OF_MEMBERS, vote()))!.needs).toEqual({ votes: 4, of: 7 })
  })
})

describe('what a motion takes, on an agenda', () => {
  it('is only said where the documents ask for something else than the book', async () => {
    expect(await asksOf(site, members(9), vote())).toEqual({})
    its = { name: 'usual' }
    expect(await asksOf(site, members(9), vote())).toEqual({})
    its = { name: 'three-quarters' }
    expect(await asksOf(site, members(9), vote())).toEqual({ asks: expect.stringMatching(/quarters|75/) as string })
    // With so few there, nobody could adopt anything.
    expect(await asksOf(site, members(3), vote())).toMatchObject({ asks: expect.any(String) as string })
    its = { name: 'no-quorum' }
    expect(await asksOf(site, members(9), vote())).toMatchObject({ takes: 'two-thirds' })
    asked.length = 0
    expect([await asksOf(site, members(9), recess), asked]).toEqual([{}, []])
    // More than half of all the members is more than half of the votes only where everybody has one.
    its = { name: 'removing' }
    expect(await asksOf(site, members(9, { members: 16 }), vote(['removing-an-officer'], { position: 'director' }))).toEqual({ asks: 'More than half of all members have to vote for it.' })
  })

  it('is what the book asks for where nobody can read the documents, and nothing of theirs', async () => {
    its = 'unread'
    expect(await asksOf(site, members(9), vote())).toEqual({})
    expect(await asksOf(site, members(9), vote(['bylaws']))).toEqual({ takes: 'two-thirds' })
    expect(await asksOf(site, members(9), vote(['decision', 'ending-a-membership']))).toEqual({ takes: 'two-thirds' })
    // An agenda says it already.
    expect(await asksOf(site, members(9), vote(['bylaws'], {}, { takes: 'two-thirds' }))).toEqual({})
  })

  it('is the same of an older procedure', async () => {
    its = { name: 'usual', older: true }
    expect(await asksOf(site, members(9), vote())).toEqual({})
    its = { name: 'three-quarters', older: true }
    expect(await asksOf(site, members(9), vote())).toEqual({ asks: expect.stringMatching(/quarters|75/) as string })
    expect(await asksOf(site, members(9), vote(['bylaws']))).toEqual({ asks: expect.stringMatching(/quarters|75/) as string })
    its = { name: 'usual', older: true }
    expect(await asksOf(site, members(9), vote(['bylaws']))).toEqual({ takes: 'two-thirds' })
  })
})

describe('the sentence that says what a vote takes, and what comes of the vote', () => {
  const MATTERS_OF: Record<keyof typeof BODIES, Matter[][]> = {
    membership: [['decision'], ['decision', 'again'], ['bylaws'], ['removing-an-officer'], ['ending-a-membership']],
    board: [['decision'], ['decision', 'again'], ['removing-an-officer']],
    executive: [['decision']],
    committee: [['decision']],
  }
  const FACTS: About['facts'] = { 'all-assets': false, position: 'director', 'notice-given': true, 'offered-hearing': true, 'change-notice': 60, 'voted-as-sent': true, 'officer-notice': 60, 'officer-heard': true, 'found-so': true }
  /** Members with no vote, and a board with two empty seats. */
  const THERE: Record<keyof typeof BODIES, Those> = { ...BODIES, membership: { ...MEMBERS, members: 18 }, board: { body: 'board', voters: 7, seats: ENTIRE.board, officers: 4 } }

  it.each(ORGANIZATIONS.flatMap((name) => [{ name }, { name, older: true as const }]))('are the same by the documents of “$name”, of every body, for whatever they vote on, and however they do (older: $older)', async (whose) => {
    its = whose
    for (const [body, those] of Object.entries(THERE)) {
      const { needed } = await quorumFor(site, those)
      for (const matters of MATTERS_OF[body as keyof typeof BODIES]) {
        for (const isTold of [true, false]) {
          const motion = vote(matters, { ...FACTS, 'members-told': isTold })
          const at = (present: number): Present => ({ ...those, present, quorum: true, ...(those.executive ? { executive: { present: Math.min(present, ENTIRE.executive), size: ENTIRE.executive } } : {}), ...(those.officers === undefined ? {} : { officers: Math.min(present, those.officers) }) })
          for (let present = Math.min(needed, those.voters); present <= those.voters; present += 1) {
            const said = await asksOf(site, at(present), motion)
            for (let inFavor = 0; inFavor <= present; inFavor += 1) {
              for (let against = 0; against + inFavor <= present; against += 1) {
                const comes = (await comesOf(site, at(present), { ...motion, takes: said.takes ?? motion.takes }, { for: inFavor, against }))!
                const its = { body, matters, isTold, present, inFavor, against, said }
                const isEnough = passes(said.takes ?? motion.takes, { for: inFavor, against }, { told: isTold, voters: those.voters })
                // In the documents' words it is what they say to whoever has more votes for it than against it, and too few.
                if (said.asks) expect({ ...its, is: comes.adopted || inFavor <= against || comes.because.some((one) => said.asks!.includes(one)) || (said.takes !== undefined && !isEnough) }).toEqual({ ...its, is: true })
                else expect({ ...its, is: comes.adopted }).toEqual({ ...its, is: isEnough })
              }
            }
          }
        }
      }
    }
  })
})

it('is what passes by the book, where the documents have nothing', async () => {
  for (const matters of [['decision'], ['decision', 'again'], ['bylaws'], ['removing-an-officer'], ['ending-a-membership']] as Matter[][])
    for (const isTold of [true, false])
      for (let inFavor = 0; inFavor <= 14; inFavor += 1) {
        const count = { for: inFavor, against: 14 - inFavor }
        const comes = await comesOf(site, members(14), vote(matters, { 'members-told': isTold }), count)
        const takes = matters.includes('bylaws') || matters.includes('ending-a-membership') ? 'two-thirds' : matters.length > 1 || matters.includes('removing-an-officer') ? 'more-if-untold' : 'majority'
        expect({ matters, isTold, inFavor, adopted: comes?.adopted }).toEqual({ matters, isTold, inFavor, adopted: passes(takes, count, { told: isTold, voters: 14 }) })
      }
})

it('has what else is asked of a meeting: small boards, the chair’s vote, and what comes next', async () => {
  expect([await allowsSmall(site), await mayChairVote(site, true), await asksForNext(site)]).toEqual([true, true, false])
})
