import type { Screen, ShownElection, ShownItem, ShownMotion } from '../lib/live/screen-shape.ts'

/** What can be on the screen in the room at once, with every line there is beside it: all of it is to be there. */

type Up = NonNullable<Screen['up']>
type Its = Partial<Omit<Screen, 'up'>> & { up?: Partial<Omit<Up, 'item'>> & { item?: Partial<ShownItem> } }

const NAMES = ['Ana Ruiz-Delgado', 'Ben O.', 'Cleo M.', 'Dan W.', 'Eva Sorensen', 'Finn L.', 'Gus P.', 'Hal T.', 'Ida Benítez Castillo', 'Joy K.', 'Kit N.', 'Lou V.']
export const named = (count: number) => Array.from({ length: count }, (_, nth) => `${NAMES[nth % NAMES.length]}${nth < NAMES.length ? '' : ` ${Math.floor(nth / NAMES.length) + 1}`}`)

const item = (nth: number, more: Partial<ShownItem> = {}): ShownItem => ({ id: `i${nth}`, number: nth, section: null, kind: 'motion', title: 'Two benches by the gate', by: null, documents: 0, photos: 0, outcome: null, isLeft: false, sentTo: null, isPassed: false, ...more })
const TITLES = ['The minutes of September 14', 'What the treasurer has to say', 'Two benches by the gate', 'Work for the committees', 'A lock for the tool shed, and who has a key to it', 'The election of the officers', 'The group photo', 'Compost']
const SECTIONS = ['Minutes', 'Reports', 'Unfinished business', 'New business']
/** An agenda as it is in the middle of a meeting: what came of the first of it, and what there is to read. */
export const agendaOf = (count: number): ShownItem[] =>
  Array.from({ length: count }, (_, nth) => item(nth + 1, { title: TITLES[nth % TITLES.length], section: SECTIONS[Math.floor((nth * SECTIONS.length) / count)], documents: nth % 3, ...(nth < count / 2 ? { outcome: nth % 2 ? 'adopted' : 'done' } : {}) }))

const TASKS = ['Bringing the potted plants in, in November', 'Putting up the decorations, in November', 'Cleaning the shed roof, in December', 'Raking the leaves, in November, December, and January', 'Keeping the front path clear of snow, in January and February', 'Trimming back the grapevines, in February', 'Ordering the plants, in March', 'Mending the pump']
const [OPERATIONS, OUTREACH, TOOLS] = ['Operations and Maintenance Committee', 'Outreach Committee', 'Tool Committee']
const APART = ['Trimming back the grapevines, in February', 'Raking the leaves, in November, December, and January', 'Keeping the front path clear of snow, in January and February', 'Ordering the plants, in March']
export const apart = (count: number) => (count === 0 ? null : `Voted on by itself, right after this: ${APART.slice(0, count).join('; ')}.`)
const WORK: Record<string, Up['work']> = {
  'for one committee': [{ committee: OPERATIONS, tasks: TASKS }],
  'for two committees': [{ committee: OPERATIONS, tasks: TASKS.slice(0, 5) }, { committee: OUTREACH, tasks: TASKS.slice(5) }],
  'for three committees': [{ committee: OPERATIONS, tasks: TASKS.slice(0, 4) }, { committee: OUTREACH, tasks: TASKS.slice(4, 6) }, { committee: TOOLS, tasks: TASKS.slice(6) }],
}
const less = (work: Up['work'], count: number): Up['work'] => work.map(({ committee, tasks }) => ({ committee, tasks: tasks.filter((task) => !APART.slice(0, count).includes(task)) })).filter(({ tasks }) => tasks.length > 0)
const ITS_WORK = { title: 'Work for the committees', number: 7, section: 'New business' } as const

export const motion = (more: Partial<ShownMotion> = {}): ShownMotion => ({
  id: 'm', kind: 'main', isChange: false, title: null, reads: ['Dan W. moved that the organization buy two benches.'], state: 'pending', second: 'waits', takes: 'majority', asks: null, told: false, needs: null, unmet: [], advised: null, notSent: null, isAsSent: false,
  letThrough: null, isClosed: false, words: null, blank: null, says: null, method: null, outcome: null, ruling: null, why: null, committee: null, count: null, roll: null, ...more,
})
const LONG = 'the organization buy two benches of cedar for the lawn by the gate, have them set in concrete by the Tool Committee before the end of April, and pay for them, up to $240 in all, from what is left of the grant for the paths'
const UNMET = 'Everybody has to have had it 14 days before a vote on it counts: that is on January 26.'
const ADVISED = 'The Tool Committee recommends that it be adopted, by 4 to 1.'

const standing = (count: number, more: Partial<ShownElection['standing'][number]> = {}) => named(count).map((name) => ({ name, by: 'Cleo M.', waits: false, ...more }))
const election = (more: Partial<ShownElection> = {}): ShownElection => ({ title: 'Three directors, for two years', state: 'nominating', seats: 3, left: 3, round: 1, filled: null, standing: [], elected: [], ...more })
const ballot = (more: Partial<NonNullable<Screen['ballot']>> = {}): NonNullable<Screen['ballot']> => ({ method: 'own-devices', isOpen: true, round: 1, what: 'Three directors, for two years', isElection: true, seats: 3, names: [], voted: 4, of: 14, ...more })
const AN_ELECTION = { item: item(6, { kind: 'election', title: 'Three directors, for two years', section: 'New business' }) }

const quorum = (more: Partial<NonNullable<Screen['quorum']>> = {}): NonNullable<Screen['quorum']> => ({ present: 9, needed: 12, enough: false, officers: 3, isExecutive: true, inDocuments: true, unread: false, outOfReach: null, ...more })
const rollOf = (count: number): Screen['roll'] => named(count).map((name, nth) => ({ name, votes: nth % 7 !== 6, isCalled: nth === Math.floor(count / 2), status: nth >= count / 2 ? 'waiting' : nth % 5 === 4 ? 'online' : nth % 5 === 3 ? 'absent' : 'here' }))
const lines = (count: number) => named(count).map((name, nth) => ({ name, votes: count - nth }))

export const CROWDED: Record<string, Its> = {
  ...Object.fromEntries(Object.entries(WORK).flatMap(([what, work]) => [0, 1, 2, 3, 4].map((count) => [`work ${what} with ${count} of it taken out`, { up: { item: ITS_WORK, isAtOnce: true, apart: apart(count), work: less(work, count) } }]))),
  ...Object.fromEntries(Object.entries(WORK).map(([what, work]) => [`work ${what} that was adopted`, { up: { item: { ...ITS_WORK, outcome: 'adopted' as const, documents: 1 }, isAtOnce: true, apart: apart(2), work: less(work, 2) } }])),
  'work that is what the last meeting sent': { up: { item: { ...ITS_WORK, title: 'Work from the members', documents: 2 }, since: 'Sent by the members on October 12, for a report by March 8.', work: [{ committee: null, tasks: TASKS.map((task) => `${task}: done`) }] } },
  ...Object.fromEntries([3, 6, 7, 9, 12, 16, 20, 28].map((count) => [`an agenda of ${count}`, { step: 'agenda' as const, isAgendaApproved: true, items: agendaOf(count) }])),
  ...Object.fromEntries([[4, 1], [6, 3], [10, 4], [16, 3], [24, 6]].map(([count, more]) => [`an agenda of ${count}, and ${more} asked for since`, { step: 'agenda' as const, items: agendaOf(count), asked: agendaOf(more).map((one) => ({ ...one, number: null, section: null, outcome: null })) }])),
  ...Object.fromEntries([3, 7, 12].map((count) => [`a section of ${count}`, { step: 'section:s' as const, section: 'New business', items: agendaOf(count).map((one) => ({ ...one, section: 'New business' })) }])),
  ...Object.fromEntries([4, 7, 10, 16, 24, 34, 45, 60].map((count) => [`a roll of ${count}`, { step: 'roll' as const, roll: rollOf(count), quorum: quorum() }])),
  'a roll of 16 that can’t be enough': { step: 'roll', roll: rollOf(16), quorum: quorum({ outOfReach: { needed: 20, voters: 16, because: ['At least twenty members have to be there.'] } }) },
  ...Object.fromEntries([1, 3, 4, 5, 6, 8, 10, 14].map((count) => [`${count} who stand`, { up: AN_ELECTION, election: election({ standing: standing(count, count % 2 ? { waits: true } : {}), ...(count > 3 ? { elected: [{ name: 'Lou V.', isAsked: false }], left: 2 } : {}) }) }])),
  // What the minutes of an earlier meeting say by now, over those who stand.
  ...Object.fromEntries([1, 6, 14].map((count) => [`${count} who stand for what is filled by now`, { up: AN_ELECTION, election: election({ filled: 'These are filled by now: Lou V., Mia T., and Bartholomew Montgomery-Featherstone were elected on September 14, as the minutes of that meeting say.', standing: standing(count) }) }])),
  'what is filled by now, and nobody stands for': { up: AN_ELECTION, election: election({ state: 'planned', left: 0, filled: 'These are filled by now: Lou V., Mia T., and Bartholomew Montgomery-Featherstone were elected on September 14, as the minutes of that meeting say.' }) },
  ...Object.fromEntries([2, 4, 5, 6, 9, 14].map((count) => [`a ballot with ${count} names`, { up: AN_ELECTION, election: election({ state: 'closed' }), ballot: ballot({ names: named(count), round: 2 }) }])),
  ...Object.fromEntries([2, 4, 6, 8, 10].map((count) => [`who was elected, of ${count}`, { up: AN_ELECTION, over: { what: 'elected' as const, title: 'Three directors, for two years', elected: named(2).map((name) => ({ name, isAsked: true })), count: { lines: lines(count), cast: 14, needed: 8, blank: 1, notCounted: 1, byHands: false }, left: 1, again: named(3), until: '2030-01-01T00:00:00.000Z' } }])),
  ...Object.fromEntries(
    [60, 160, LONG.length].map((letters) => {
      const reads = [`Dan W. moved that ${LONG.slice(0, letters)}.`]
      return [
        [`a motion of ${letters} letters`, { pile: [motion({ reads, second: 'seconded', advised: ADVISED, letThrough: 'Everybody had it by mail.', isClosed: true, isAsSent: true })] }],
        [`a vote on one of ${letters} letters`, { pile: [motion({ reads, state: 'voting', method: 'hands', needs: { votes: 8, of: 14 }, asks: 'By our documents it takes more than half of the members who are there.', unmet: [UNMET], advised: ADVISED, isAsSent: true })] }],
        [`a ballot on one of ${letters} letters`, { pile: [motion({ reads, state: 'voting', method: 'ballot', asks: 'By our documents it takes more than half of the members who are there.', unmet: [UNMET] })], ballot: ballot({ isElection: false, what: 'It', seats: 1 }) }],
        [`a blank in one of ${letters} letters`, { pile: [motion({ reads, second: 'seconded', blank: { name: 'amount', said: ['$240', '$200', '$180', '$120'].map((says, nth) => ({ says, by: named(4)[nth], isLost: nth === 0 })) } })] }],
        [`what came of one of ${letters} letters`, { over: { what: 'result' as const, until: '2030-01-01T00:00:00.000Z', motion: motion({ reads, state: 'over', method: 'counted', outcome: 'not-yet', unmet: [UNMET], ruling: 'The chair ruled that it is in order.', count: { for: 9, against: 4, abstained: 1 } }) } }],
      ] as const
    }).flat()
  ),
}
/** One of them in place of what is up at a meeting. `called` is over all of it, or in it where one thing is there alone. */
export const asCrowded = (screen: Screen, its: Its, called: string): Screen => {
  const base: Screen = { ...screen, name: called, state: 'inSession', step: 'item:x', section: null, asked: [], up: null, pile: [], election: null, ballot: null, over: null, hands: named(3).map((name, nth) => ({ name, kind: nth ? 'speak' : 'motion' })) }
  const { up, over = null, ...rest } = its
  const all: Up = { item: item(7), reads: null, since: null, words: null, work: [], isAtOnce: false, apart: null, photos: [], isChange: false, change: null, takesEffect: null, isAsSent: false, isOtherwise: false, decided: null, corrections: [], photo: null, page: 0 }
  const alone = over?.what === 'elected' ? { ...over, title: called } : over?.what === 'result' ? { ...over, motion: { ...over.motion, ruling: called } } : over
  return { ...base, ...rest, over: alone, up: up ? { ...all, ...up, item: { ...all.item, ...up.item } } : null }
}
