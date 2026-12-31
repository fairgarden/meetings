import { describe, expect, it } from 'vitest'
import { countingFor } from '@fairgarden/meetings/lib/ballots/casting'
import { BLANK, NOT_COUNTED } from '@fairgarden/meetings/lib/ballots/kinds'
import { holdersBy } from '@fairgarden/meetings/lib/ballots/nominating'
import { offeredFor, seatsToElect } from '@fairgarden/meetings/lib/ballots/offered'
import { electionIn } from '@fairgarden/meetings/lib/ballots/planned-form'
import { howManyToPrint } from '@fairgarden/meetings/lib/ballots/printed'
import { mayFrom, termEnds } from '@fairgarden/meetings/lib/ballots/serving'
import { picksIn } from '@fairgarden/meetings/lib/ballots/ballot-form'
import { close, countOfMotion, drop, openOnElection, takeCount, votesOn, whyNotBy, wrongWith, type Opening } from '@fairgarden/meetings/lib/live/balloting'
import type { Doing } from '@fairgarden/meetings/lib/live/doing'
import { answer, askForNames, candidatesOf, closeNominations, countOfElection, declareAlone, declareElected, elected, electionAt, judge, judgeAnew, leftOver, nominate, personNamed, seatsLeft, secondFor, standDown, standing, stillIn, takesIt } from '@fairgarden/meetings/lib/live/electing'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import { wayOf } from '@fairgarden/meetings/lib/order/elections'
import { electing, NOW, person } from './helpers/held'

/** An election from who is nominated to who has it, and what an agenda offers: with no database, no clock, and nobody to ask. */

const doing: Doing = { by: 'ben', now: NOW, locale: 'en-US' }
const book = wayOf()
const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const names = (those: readonly { name: string }[]) => those.map(({ name }) => name)
const its = (held: Held, name: string) => candidatesOf(held, 'vote').find((one) => one.name === name)!
/** The chair has asked, these were named, and nobody has another. */
const named = (those: readonly string[], from = electing()): Held =>
  closeNominations(
    those.reduce((held, account) => nominate(held, 'vote', { account, name: held.attendees.find((one) => one.account === account)!.name!, by: 'ben', accepts: 'yes' }), askForNames(from, 'vote', book)),
    'vote'
  )
const HOW: Opening = { method: 'own-devices', words: 'Secretary', digest: 'digest' }
/** A ballot on whoever stands, closed, with so many votes for each: by their names, or `blank`. */
const voted = (held: Held, votes: Record<string, number>, seats?: number): Held => {
  const choices = standing(held, 'vote').map(({ id, name }) => ({ id, name }))
  const open = openOnElection(held, 'vote', { ...HOW, choices }, doing)
  const { id } = open.ballots.at(-1)!
  const counts = Object.entries(votes).map(([name, many]) => {
    const choice = choices.find((one) => one.name === name)
    const there = held.attendees.find((one) => one.name === name)
    return { ballot: id, choice: name === BLANK || name === NOT_COUNTED ? name : (choice?.id ?? (there ? `person:${there.id}` : `written:${name.toLowerCase()}`)), name: choice ? null : name, votes: many }
  })
  // Of several seats each ballot has more than one name.
  const cast = Object.entries(votes).reduce((sum, [name, many]) => (name === BLANK ? sum : sum + many), 0) / (seats ?? 1)
  const closed = close(open, id, doing)
  return { ...closed, counts: [...closed.counts, ...counts], ballots: closed.ballots.map((one) => (one.id === id ? { ...one, cast } : one)) }
}
const declared = (held: Held, may: Record<string, boolean> = {}, way = book): Held => {
  const ballot = held.ballots.at(-1)!
  return declareElected(held, ballot.id, countOfElection(held, ballot, held.counts, way, { may }), doing)
}

describe('who is nominated', () => {
  it('is on the list once, however often they are named, and stands once they say so', () => {
    let held = nominate(electing(), 'vote', { account: 'dan', name: 'Dan W.', by: 'eva' })
    expect(nominate(held, 'vote', { account: 'dan', name: 'Dan W.', by: 'finn' })).toBe(held)
    held = nominate(held, 'vote', { account: 'dan', name: 'Dan W.', by: 'dan', accepts: 'yes' })
    expect(candidatesOf(held, 'vote')).toEqual([expect.objectContaining({ account: 'dan', by: 'eva', accepts: 'yes', nth: 1 })])
    // Somebody nobody has an account for, by name.
    held = nominate(held, 'vote', { account: null, name: 'Hugo B.', byName: 'Eva S.' })
    expect(nominate(held, 'vote', { account: null, name: ' hugo b.'.trim() })).toBe(held)
    held = answer(held, its(held, 'Hugo B.').id, 'no')
    expect(names(standing(held, 'vote'))).toEqual(['Dan W.'])
    // Named again they are asked again.
    expect(its(nominate(held, 'vote', { account: null, name: 'Hugo B.' }), 'Hugo B.')).toMatchObject({ accepts: null, withdrawn: false })
  })

  it('may stand down and be back, and is off where the documents don’t let them serve', () => {
    let held = named(['ana', 'dan', 'eva'])
    held = standDown(held, its(held, 'Dan W.').id, true)
    held = judge(held, its(held, 'Eva S.').id, false, 'She has another office.')
    expect(names(stillIn(held, 'vote'))).toEqual(['Ana R.'])
    held = answer(held, its(held, 'Dan W.').id, 'yes')
    held = judge(held, its(held, 'Eva S.').id, null, null)
    expect(names(stillIn(held, 'vote'))).toEqual(['Ana R.', 'Dan W.', 'Eva S.'])
  })

  it('is asked about anew as the meeting comes to it, but for what only somebody could say', () => {
    let held = named(['ana', 'dan', 'eva'])
    held = judge(held, its(held, 'Eva S.').id, true, null)
    held = judgeAnew(held, new Map([[its(held, 'Dan W.').id, { mayServe: false, whyNot: 'He was elected president.' }], [its(held, 'Eva S.').id, { mayServe: null, whyNot: null }]]))
    expect([names(stillIn(held, 'vote')), its(held, 'Dan W.').whyNot, its(held, 'Eva S.').mayServe]).toEqual([['Ana R.', 'Eva S.'], 'He was elected president.', true])
    // What they ask of somebody that nobody has said yet is there as they have it now.
    held = judge(held, its(held, 'Ana R.').id, null, null)
    held = judgeAnew(held, new Map([[its(held, 'Ana R.').id, { mayServe: null, whyNot: 'Nobody serves twice.' }]]))
    expect(its(held, 'Ana R.')).toMatchObject({ mayServe: null, whyNot: 'Nobody serves twice.' })
  })

  it('has what they were elected to at this meeting beside it, and not what is up for election here', () => {
    const holds = (id: string, account: string, until?: string) => ({ account, position: { id, title: id }, from: null, until: until ?? null })
    const held = declareAlone(named(['dan']), 'vote', book, doing)
    const position = held.elections[0].position
    const others = (seats: number) => holdersBy({ ...held, elections: [{ ...held.elections[0], seats }] }, [holds(position, 'ana', '2027-01-20'), holds(position, 'eva', '2028-01-01'), holds('treasurer', 'cleo')], '2027-01-12').map(({ account, position: { id } }) => [account, id])
    expect(others(1)).toEqual([['cleo', 'treasurer'], ['dan', position]])
    expect(others(2)).toEqual([['eva', position], ['cleo', 'treasurer'], ['dan', position]])
  })

  it('waits for a second only where the documents ask for one, and not where a committee names them', () => {
    let held = askForNames(electing(), 'vote', { seconded: true })
    held = nominate(held, 'vote', { account: 'dan', name: 'Dan W.', accepts: 'yes' })
    held = nominate(held, 'vote', { account: 'eva', name: 'Eva S.', fromCommittee: 'Tool Committee', accepts: 'yes' })
    expect([names(stillIn(held, 'vote')), names(standing(held, 'vote'))]).toEqual([['Dan W.', 'Eva S.'], ['Eva S.']])
    expect(names(standing(secondFor(held, its(held, 'Dan W.').id), 'vote'))).toEqual(['Dan W.', 'Eva S.'])
  })

  it('is taken until the chair has closed that, and again once it is asked for again', () => {
    const held = named(['dan'])
    expect(() => nominate(held, 'vote', { account: 'eva', name: 'Eva S.' })).toThrow(why('nominations-closed'))
    expect(names(standing(nominate(askForNames(held, 'vote', book), 'vote', { account: 'eva', name: 'Eva S.' }), 'vote'))).toEqual(['Dan W.', 'Eva S.'])
    expect(() => askForNames({ ...held, meeting: { ...held.meeting, step: 'item:benches' } }, 'vote', book)).toThrow(why('not-pending'))
    expect(() => askForNames({ ...held, meeting: { ...held.meeting, state: 'gathering' } }, 'vote', book)).toThrow(why('too-early'))
    expect(() => nominate(held, 'nothing', { account: 'eva', name: 'Eva S.' })).toThrow(why('gone'))
  })

  it('is whoever is called that, and nobody where two are', () => {
    const { attendees } = electing()
    expect(personNamed(attendees, ' dan w. ')?.account).toBe('dan')
    expect(personNamed([...attendees, person('dan-2', 'Dan W.')], 'Dan W.')).toBeUndefined()
  })
})

describe('one who stands alone', () => {
  it('is elected as the chair says so, with nobody voting', () => {
    const held = declareAlone(named(['dan']), 'vote', book, doing)
    expect([electionAt(held, 'vote').state, its(held, 'Dan W.'), held.items[0].outcome, held.meeting.over]).toEqual(['decided', expect.objectContaining({ round: 1, how: 'declared', takes: 'yes' }), 'done', { what: 'elected', election: 'vote', ballot: null, until: new Date(NOW.getTime() + 20_000).toISOString() }])
  })
  it('is voted on where the documents have a ballot for one too, and so are two for one seat', () => {
    expect(() => declareAlone(named(['dan']), 'vote', wayOf({ method: 'ballot' }), doing)).toThrow(why('needs-ballot'))
    expect(() => declareAlone(named(['dan', 'eva']), 'vote', book, doing)).toThrow(why('needs-ballot'))
    expect(() => declareAlone(askForNames(electing(), 'vote', book), 'vote', book, doing)).toThrow(why('not-pending'))
  })
  it('leaves a seat open where two are elected', () => {
    const held = declareAlone(named(['dan'], electing({ seats: 2 })), 'vote', book, doing)
    expect([electionAt(held, 'vote').state, seatsLeft(held, electionAt(held, 'vote')), held.items[0].outcome]).toEqual(['closed', 1, null])
    // What is left of it goes to the next meeting.
    expect(leftOver(held)[0].effect).toMatchObject({ seats: 1 })
    expect(leftOver(named(['dan']))[0].effect).toMatchObject({ seats: 1 })
  })
})

describe('a ballot', () => {
  it('is opened once nominations are closed, with enough of us there, and one at a time', () => {
    const held = named(['dan', 'eva'])
    expect(() => openOnElection(askForNames(electing(), 'vote', book), 'vote', HOW, doing)).toThrow(why('nominations-open'))
    expect(() => openOnElection({ ...held, meeting: { ...held.meeting, quorum: 6 } }, 'vote', HOW, doing)).toThrow(why('no-quorum'))
    const open = openOnElection(held, 'vote', HOW, doing)
    expect([electionAt(open, 'vote').state, open.ballots[0]]).toMatchObject(['voting', { round: 1, seats: 1, voters: 5, state: 'open' }])
    expect(() => openOnElection(open, 'vote', HOW, doing)).toThrow()
    expect(() => nominate(open, 'vote', { account: 'finn', name: 'Finn L.' })).toThrow(why('nominations-closed'))
    expect(() => standDown(open, its(open, 'Dan W.').id, true)).toThrow(why('ballot-open'))
  })
  it('elects whoever has more than half, and is held again with everybody where nobody has', () => {
    let held = declared(voted(named(['dan', 'eva', 'finn']), { 'Dan W.': 2, 'Eva S.': 2, 'Finn L.': 1 }))
    expect([electionAt(held, 'vote').state, held.ballots[0].needed, names(standing(held, 'vote'))]).toEqual(['closed', 3, ['Dan W.', 'Eva S.', 'Finn L.']])
    held = declared(voted(held, { 'Dan W.': 3, 'Eva S.': 2 }))
    expect([electionAt(held, 'vote').state, held.ballots[1].round, its(held, 'Dan W.')]).toMatchObject(['decided', 2, { round: 2, how: 'ballot', takes: 'yes' }])
    expect(() => askForNames(held, 'vote', book)).toThrow(why('not-pending'))
  })
  it('leaves off whoever has the fewest where the documents have a runoff', () => {
    const held = declared(voted(named(['dan', 'eva', 'finn']), { 'Dan W.': 2, 'Eva S.': 2, 'Finn L.': 1 }), {}, wayOf({ runoff: 'two-most' }))
    expect(names(standing(held, 'vote'))).toEqual(['Dan W.', 'Eva S.'])
  })
  it('elects somebody whom others wrote in, and has them on the list from then on', () => {
    const from = voted(named(['dan']), { 'Dan W.': 1, 'Finn L.': 3, 'the scarecrow': 1 })
    const held = declared(from, { 'person:person-finn': true })
    expect([names(elected(held, 'vote')), its(held, 'Finn L.')]).toEqual([['Finn L.'], expect.objectContaining({ account: 'finn', by: null, round: 1, takes: 'yes' })])
    // The same where they may not serve: a vote for them is for nobody, and in how many it takes.
    const none = declared(from, { 'person:person-finn': false })
    expect([names(elected(none, 'vote')), none.ballots[0].needed]).toEqual([[], 3])
  })
  it('asks whoever was elected and is not there, and has a seat to vote on again where they say no', () => {
    const from = named(['cleo', 'dan'])
    const cleo = { ...from, candidates: from.candidates.map((one) => (one.account === 'cleo' ? { ...one, accepts: null } : one)) }
    let held = declared(voted(cleo, { 'Cleo M.': 4, 'Dan W.': 1 }))
    expect([its(held, 'Cleo M.').takes, electionAt(held, 'vote').state]).toEqual([null, 'decided'])
    held = takesIt(held, its(held, 'Cleo M.').id, 'no')
    expect([electionAt(held, 'vote').state, held.items[0].outcome, names(standing(held, 'vote'))]).toEqual(['closed', null, ['Dan W.']])
    held = takesIt(held, its(held, 'Cleo M.').id, 'yes')
    expect([electionAt(held, 'vote').state, held.items[0].outcome]).toEqual(['decided', 'done'])
    expect(() => takesIt(held, its(held, 'Dan W.').id, 'yes')).toThrow(why('not-pending'))
  })
  it('fills two seats at once, and only one of them where only one has enough', () => {
    const from = named(['ana', 'dan', 'eva'], electing({ seats: 2 }))
    const both = declared(voted(from, { 'Ana R.': 4, 'Dan W.': 4, 'Eva S.': 2 }, 2))
    expect([names(elected(both, 'vote')), electionAt(both, 'vote').state]).toEqual([['Ana R.', 'Dan W.'], 'decided'])
    const one = declared(voted(from, { 'Ana R.': 5, 'Dan W.': 2, 'Eva S.': 2 }, 2))
    expect([names(elected(one, 'vote')), names(standing(one, 'vote')), openOnElection(one, 'vote', HOW, doing).ballots.at(-1)]).toMatchObject([['Ana R.'], ['Dan W.', 'Eva S.'], { round: 2, seats: 1 }])
  })
  it('that was dropped was none', () => {
    const open = openOnElection(named(['dan', 'eva']), 'vote', HOW, doing)
    const dropped = drop(open, open.ballots[0].id, 'The network was gone.')
    expect([electionAt(dropped, 'vote').state, openOnElection(dropped, 'vote', HOW, doing).ballots.at(-1)!.round]).toEqual(['closed', 1])
    expect(() => drop(dropped, open.ballots[0].id, 'Again')).toThrow(why('ballot-closed'))
  })
  it('counted by hands has a number for each name, and none for how many voted', () => {
    const from = named(['dan', 'eva'])
    const open = openOnElection(from, 'vote', { ...HOW, method: 'hands', choices: standing(from, 'vote').map(({ id, name }) => ({ id, name })) }, doing)
    const ballot = open.ballots[0]
    const [dan, eva] = ballot.choices.map(({ id }) => id)
    const count = (votes: Record<string, number>) => ({ ballots: 0, blank: 0, notCounted: 0, whyNotCounted: null, votes, written: [] })
    expect(wrongWith(open, ballot, count({ [dan]: 4, [eva]: 2 }))).toEqual({ ballots: 'more-than-voters' })
    expect(wrongWith(open, ballot, count({ [dan]: 3, [eva]: 1 }))).toEqual({})
    expect(takeCount(open, ballot.id, count({ [dan]: 3, [eva]: 1 }), doing).ballots[0]).toMatchObject({ state: 'closed', cast: 4, blank: 0 })
    expect(() => close(open, ballot.id, doing)).toThrow(why('needs-count'))
    expect(() => openOnElection(from, 'vote', { ...HOW, method: 'hands', choices: [] }, doing)).toThrow(why('nobody-stands'))
  })
})

describe('where somebody votes', () => {
  it('is their own device, the one that goes round, or a slip: by how it is held and where they are', () => {
    const where = (method: 'own-devices' | 'passed' | 'paper', status: 'here' | 'online' | 'absent', votes = true) => votesOn({ method }, { status, votes })
    expect([where('own-devices', 'here'), where('own-devices', 'online'), where('passed', 'here'), where('passed', 'online'), where('paper', 'here'), where('paper', 'online'), where('own-devices', 'absent'), where('own-devices', 'here', false)]).toEqual(['own', 'own', 'passed', 'own', undefined, undefined, undefined, undefined])
    const { attendees } = electing()
    expect([whyNotBy({ attendees }, 'paper'), whyNotBy({ attendees: attendees.map((one) => ({ ...one, status: 'online' })) }, 'paper'), whyNotBy({ attendees: attendees.map((one) => ({ ...one, status: 'online' })) }, 'passed')]).toEqual([undefined, 'somebody-online', 'nobody-here'])
  })
  it('is one vote for each name there, for whoever is called that, and blank where there is none', () => {
    const { attendees } = electing()
    const on = { seats: 2, motion: null, choices: [{ id: 'c1', name: 'Dan W.' }, { id: 'c2', name: 'Eva S.' }] }
    const of = (choices: string[], ...written: string[]) => countingFor(on, { choices, written }, attendees, (id) => ({ c1: 'dan', c2: 'eva' })[id])
    expect(of(['c1'], 'finn l.')).toEqual([{ choice: 'c1', name: null }, { choice: 'person:person-finn', name: 'Finn L.' }])
    expect(of([], '  Dan   W. ', 'The  Scarecrow')).toEqual([{ choice: 'c1', name: null }, { choice: 'written:the scarecrow', name: 'The  Scarecrow' }])
    expect(of(['c1'], 'Dan W.')).toEqual({ wrong: 'same-twice' })
    expect(of(['c1', 'c2'], 'Finn L.')).toEqual({ wrong: 'too-many' })
    expect(of([], ' ')).toEqual([{ choice: 'blank', name: null }])
    expect(() => of(['c3'])).toThrow(why('moved-on'))
    expect(countOfMotion({ id: 'b', blank: 2 }, [{ ballot: 'b', choice: 'yes', name: null, votes: 7 }, { ballot: 'other', choice: 'no', name: null, votes: 3 }])).toEqual({ for: 7, against: 0, abstained: 2 })
  })
  it('is read off the page, where nothing picked is asked about and “none” is blank', () => {
    const form = (...those: [string, string][]) => {
      const all = new FormData()
      for (const [name, value] of those) all.append(name, value)
      return all
    }
    expect(picksIn(form(), { seats: 1 })).toEqual({ wrong: 'needs-pick' })
    expect(picksIn(form(['pick', 'none']), { seats: 1 })).toEqual({ picks: { choices: [], written: [] } })
    expect(picksIn(form(['pick', 'other'], ['name-1', ' ']), { seats: 1 })).toEqual({ wrong: 'needs-name' })
    expect(picksIn(form(['pick', 'other'], ['name-1', 'Finn L.']), { seats: 1 })).toEqual({ picks: { choices: [], written: ['Finn L.'] } })
    // A name in the box of somebody who picked another is not theirs to count.
    expect(picksIn(form(['pick', 'c1'], ['name-1', 'Finn L.']), { seats: 1 })).toEqual({ picks: { choices: ['c1'], written: [] } })
    expect(picksIn(form(['pick', 'c1'], ['name-2', 'Finn L.']), { seats: 2 })).toEqual({ picks: { choices: ['c1'], written: ['Finn L.'] } })
  })
})

describe('what an agenda offers', () => {
  const position = (id: string, more: object = {}) => ({ id, title: id, elected: true, on: ['officers'], seats: 1, ...more })
  const all = [position('president'), position('secretary'), position('compost', { elected: false }), position('director', { on: ['board'], seats: 3 }), position('head', { on: ['committee:tool'] })]
  const holds = (id: string, account: string, until?: string) => ({ account, position: { id, title: id }, from: null, until: until ?? null })
  const holders = [holds('president', 'ana', '2027-01-12'), holds('secretary', 'ben', '2027-06-30'), holds('director', 'cleo', '2027-02-01'), holds('director', 'dan', '2028-01-01'), holds('head', 'dan', '2027-01-01')]
  const bodies = [{ ref: 'membership' as const }, { ref: 'board' as const }]
  const offered = (more: object = {}) => offeredFor({ body: 'membership', day: '2027-01-12', positions: all, holders, bodies, planned: new Set(), ...more }).map(({ position: { id }, ends, empty }) => [id, ends.map(({ account }) => account), empty])

  it('is every position whose term is over by then or soon after, and that is short of people', () => {
    expect(offered()).toEqual([['president', ['ana'], 0], ['director', ['cleo'], 1], ['head', ['dan'], 0]])
    expect(offered({ planned: new Set(['president']) }).map(([id]) => id)).toEqual(['director', 'head'])
    expect(offered({ day: '2027-06-01', planned: new Set(['president', 'director', 'head']) })).toEqual([['secretary', ['ben'], 0]])
  })
  it('is a committee’s own at its meeting, and everybody’s at the board’s only where the members don’t meet', () => {
    expect(offered({ body: 'committee:tool' }).map(([id]) => id)).toEqual(['head'])
    expect(offered({ body: 'board' })).toEqual([])
    expect(offered({ body: 'board', bodies: [{ ref: 'board' }] }).map(([id]) => id)).toEqual(['president', 'director', 'head'])
  })
  it('says how many are elected: whoever goes, and whoever is missing', () => {
    expect([seatsToElect(all[3], holders, '2027-01-12'), seatsToElect(all[0], holders, '2027-01-12'), seatsToElect(all[1], holders, '2027-01-12'), seatsToElect(all[3], undefined, '2027-01-12')]).toEqual([2, 1, 1, 1])
  })
  it('is planned by a form that says what is wrong with it', () => {
    const read = (says: Record<string, string>) => {
      const form = new FormData()
      for (const [name, value] of Object.entries(says)) form.set(name, value)
      return electionIn(form, { id: 'director', title: 'Director' }, { sits: ['board'], day: '2027-01-12' })
    }
    expect(read({ seats: '2', kind: 'vacancy', from: '', until: '2028-01-11' })).toEqual({ effect: { what: 'office', position: { id: 'director', title: 'Director' }, how: 'elected', who: [], sits: ['board'], seats: 2, kind: 'vacancy', from: null, until: '2028-01-11' } })
    expect(read({ seats: '0' })).toEqual({ wrong: { seats: 'needs-seats' } })
    expect(read({ seats: '1', from: 'soon' })).toEqual({ wrong: { from: 'needs-day' } })
    for (const [from, until] of [['', '2027-01-12'], ['2027-03-01', '2027-02-01']]) expect(read({ seats: '1', from, until })).toEqual({ wrong: { until: 'needs-later' } })
  })
})

describe('what else there is to it', () => {
  it('has a term be over the day before the next begins', () => {
    expect([termEnds('2027-01-12', 1), termEnds('2027-01-12', 2), termEnds('2027-01-12', 0.5), termEnds('2028-02-29', 1), termEnds('2027-01-01', 1)]).toEqual(['2028-01-11', '2029-01-11', '2027-07-11', '2029-02-27', '2027-12-31'])
  })
  it('says nothing of whether somebody may serve where the documents would have to know more', () => {
    expect(mayFrom(undefined)).toEqual({ mayServe: null, whyNot: null })
    expect(mayFrom({ answered: false })).toEqual({ mayServe: true, whyNot: null })
    expect(mayFrom({ answered: true, allow: true, reasons: {}, missing: [] })).toEqual({ mayServe: true, whyNot: null })
    expect(mayFrom({ answered: true, allow: false, reasons: { two: 'Nobody has two offices.' }, missing: [] })).toEqual({ mayServe: false, whyNot: 'Nobody has two offices.' })
    expect(mayFrom({ answered: true, allow: false, reasons: {}, missing: ['in-good-standing'] })).toEqual({ mayServe: null, whyNot: null })
  })
  it('prints a few more slips than there are people', () => {
    expect([howManyToPrint({ voters: 6 }), howManyToPrint({ voters: 41 })]).toEqual([9, 46])
  })
})
