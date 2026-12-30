import { languageOf } from '../href.ts'
import type { Acting } from '../acting.ts'
import type { Holder } from '../holders.ts'
import { answer, candidateAt, candidatesOf, electionAt, nominate, personNamed, takesIt, type Nominated } from '../live/electing.ts'
import type { Candidate, Held } from '../live/held.ts'
import { heldAt, hold } from '../live/holding.ts'
import { timeZoneOf, type Attendee } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { positionsOf } from '../planning-rules.ts'
import type { Site } from '../site.ts'
import { addDays, wallAt } from '../times.ts'
import { askWhoIsNew } from './asked.ts'
import { SOON_DAYS } from './offered.ts'
import { holdersNow, mayServe, type May } from './serving.ts'
import { tellByItself } from './telling.ts'

/**
 * Who stands in an election: whoever may vote can nominate somebody, or stand
 * themselves, from when it is on the agenda until the chair has closed that at
 * the meeting; and whoever was nominated says whether they would. What the
 * documents say of their serving is asked as they are nominated.
 */

type Somebody = Pick<Attendee, 'account' | 'name' | 'votes'> | { account: null; name: string; votes?: undefined }

/**
 * Who has which position once the meeting is over: whoever has it now and
 * keeps it, and whoever was elected to it at this meeting. A position that is
 * up for election here is not kept by whoever's term ends by that.
 */
export const holdersBy = ({ items, elections, candidates }: Pick<Held, 'items' | 'elections' | 'candidates'>, holders: readonly Holder[], day: string): Pick<Holder, 'account' | 'position'>[] => {
  const planned = elections.filter(({ id }) => items.some((item) => item.id === id && item.state === 'on'))
  return [
    ...holders.filter(({ position, until }) => !planned.some((one) => one.position === position.id && (one.seats === 1 || (until != null && until <= addDays(day, SOON_DAYS))))),
    ...candidates.flatMap(({ election, account, round, takes }) => {
      const its = elections.find(({ id }) => id === election)
      return its && account !== null && round !== null && takes !== 'no' ? [{ account, position: { id: its.position, title: its.title } }] : []
    }),
  ]
}

/** What the documents say of whoever is asked about, for one election. */
const servingIn = async (site: Site, held: Held, election: string): Promise<(who: Somebody) => Promise<May>> => {
  const its = electionAt(held, election)
  const [holders, positions, timeZone] = await Promise.all([holdersNow(site), positionsOf(site), timeZoneOf(site.tenant)])
  const officers = new Set(positions.filter(({ on }) => on.includes('officers')).map(({ id }) => id))
  const theirs = holders && holdersBy(held, holders, wallAt(held.meeting.startedAt ?? held.meeting.startsAt, timeZone ?? 'UTC').day)
  return ({ account, votes }) => mayServe(site, its, { account, votes }, theirs, officers, 'Act')
}

/** Somebody as they would be on the list, with what the documents say of their serving. */
export const nomineeFor = async (site: Site, held: Held, election: string, who: Somebody): Promise<Pick<Nominated, 'account' | 'name' | 'mayServe' | 'whyNot'>> => ({
  account: who.account,
  name: who.name ?? '',
  ...(await (await servingIn(site, held, election))(who)),
})
/** The same of everybody who is on it, as the meeting comes to it: somebody can have been elected to something else since they were nominated. */
export const mayServeNow = async (site: Site, held: Held, election: string): Promise<Map<string, May>> => {
  const those = candidatesOf(held, election)
  if (those.length === 0) return new Map()
  const may = await servingIn(site, held, election)
  return new Map(await Promise.all(those.map(async ({ id, account, name }) => [id, await may({ account, name, votes: held.attendees.find((one) => account !== null && one.account === account)?.votes } as Somebody)] as const)))
}
/** The same by what somebody wrote: whoever on the meeting's list is called that, or a name and no more. */
export const nomineeCalled = (site: Site, held: Held, election: string, name: string) => nomineeFor(site, held, election, personNamed(held.attendees, name) ?? { account: null, name })

const voterIn = (held: Pick<Held, 'attendees'>, account: string): Attendee => {
  const mine = held.attendees.find((one) => one.account === account)
  if (!mine?.votes) throw new NotDone('no-vote')
  return mine
}
const heldNow = async ({ tenant }: Site, code: string): Promise<Held> => {
  const held = await heldAt(tenant, code)
  if (!held) throw new NotDone('gone')
  return held
}

/** Nominate somebody by their name, or, without one, stand for it: `fromCommittee` is whose nomination it is where they speak for one. Whoever is nominated by somebody else is asked by email. */
export const nominateFrom = async ({ site, who, place, pressed }: Acting, code: string, election: string, name?: string, fromCommittee: string | null = null): Promise<void> => {
  const held = await heldNow(site, code)
  const mine = voterIn(held, who.sub)
  const person = name === undefined ? mine : (personNamed(held.attendees, name) ?? { account: null, name })
  const isThem = person.account === who.sub
  const one = await nomineeFor(site, held, election, person)
  await hold(
    site,
    code,
    who,
    'nominate',
    { locale: languageOf(place), deed: 'stand', pressed },
    (now) => {
      voterIn(now, who.sub)
      return nominate(now, election, { ...one, by: who.sub, fromCommittee: isThem ? null : fromCommittee, accepts: isThem ? 'yes' : null })
    },
    (tx, is) => askWhoIsNew(tx, held, is)
  )
}

const theirs = (held: Pick<Held, 'candidates'>, candidate: string, account: string): Candidate => {
  const one = candidateAt(held, candidate)
  if (one.account !== account) throw new NotDone('not-yours')
  return one
}
/** Whoever was nominated says whether they stand: also later, as long as nobody has voted. */
export const answerFrom = async ({ site, who, place, pressed }: Acting, code: string, candidate: string, says: 'yes' | 'no'): Promise<void> =>
  void (await hold(site, code, who, 'nominate', { locale: languageOf(place), deed: 'stands', pressed }, (held) => answer(held, theirs(held, candidate, who.sub).id, says)))

/** Whoever was elected and was not there says whether they take it: also after the meeting. */
export const takeFrom = async ({ site, who, place }: Acting, code: string, candidate: string, says: 'yes' | 'no'): Promise<void> => {
  const held = await hold(site, code, who, 'take-office', { locale: languageOf(place), deed: 'takes-it' }, (was) => {
    const one = theirs(was, candidate, who.sub)
    if (one.takes !== null) throw new NotDone('not-pending')
    return takesIt(was, one.id, says)
  })
  // The first time, whoever keeps the meeting looks it over.
  if (held.meeting.state === 'adjourned') await tellByItself(site, code)
}

/** What somebody who stands says of themselves: words, and nothing else. */
export const sayFrom = async ({ site, who, place }: Acting, code: string, candidate: string, words: string | null): Promise<void> =>
  void (await hold(site, code, who, 'nominate', { locale: languageOf(place), deed: 'say-of-oneself' }, (held) => {
    const one = theirs(held, candidate, who.sub)
    if (one.round !== null) throw new NotDone('not-pending')
    return { ...held, candidates: held.candidates.map((row) => (row.id === one.id ? { ...row, words } : row)) }
  }))
