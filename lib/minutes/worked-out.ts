import { NotTaken } from '../acting.ts'
import type { Outcome } from '../kinds.ts'
import type { LanguageTag } from '../languages.ts'
import { stillSo } from '../live/comes.ts'
import type { Doing } from '../live/doing.ts'
import { electionAt } from '../live/electing.ts'
import type { Held } from '../live/held.ts'
import { asSent, heldAt, takenBack, withoutTurnedDown } from '../live/holding.ts'
import { isTaken, type Correction, type InRecord } from '../live/kinds.ts'
import { NotDone } from '../not-done.ts'
import { isSame } from '../same.ts'
import type { Site } from '../site.ts'
import { heldToVotes } from './came-of-it.ts'
import { ballotsOf } from './correcting.ts'
import { allSaid, areOnList, asFacts, factsOnly, isIn, putIn, saidOfElection, saidOfMotion, settledRights, withPeople, type CameOf, type SaidRight, type WorkedOut } from './in-record.ts'
import { keptOf, titlesAt } from './keeping.ts'
import type { SinceSent } from './kinds.ts'
import { aboutOf, byBookOf } from './since-sent.ts'
import { otherThan } from './since-in-words.ts'
import { toBeSure, whatComes, type Comes } from './to-be-sure.ts'
import { heldToBallots } from './who-was-elected.ts'

/**
 * What follows from everything that is right about a meeting: the numbers of a
 * roll call, whether something was adopted, who was elected. A correction keeps
 * only what somebody saw, and what comes of that is worked out here and nowhere
 * else, from the record with all of it in: so it is the same whoever said what
 * first, and whether it was put right before the minutes were sent, since then,
 * or by the meeting that approves them.
 *
 * It asks the documents, so it is done before a record is held. `putIn` puts it
 * there.
 */

type By = Pick<Doing, 'by' | 'now'> & { locale: LanguageTag }

/** How the record was at another time: with the votes it had then, the same came of them. */
export interface AsItWas {
  /** As everybody was sent it. */
  sent?: Held
  /** What came by the book in the record since, as nobody could read the documents: that is worked out anew. */
  byBook?: ReadonlySet<string>
}
/** The record of a meeting, and the same as everybody was sent it. */
export interface TheRecord extends Required<AsItWas> {
  record: Held
  sinceSent: SinceSent | null | undefined
}
export const recordOf = async (tenant: string, code: string): Promise<TheRecord | undefined> => {
  const [record, kept] = [await heldAt(tenant, code), await keptOf(tenant, code)]
  const sinceSent = kept?.sinceSent
  return record && { record, sent: asSent(record, sinceSent), byBook: byBookOf(sinceSent), sinceSent }
}

/** What of it is so far as it goes together: what can't be in the record is left out, for boxes that have to begin with something. */
const orNone = async <Done>(asFar: boolean, work: () => Promise<Done>): Promise<Done | undefined> => {
  try {
    return await work()
  } catch (error) {
    if (asFar && (error instanceof NotDone || error instanceof NotTaken)) return undefined
    throw error
  }
}

/**
 * `record` with `those` in it, and what comes of all of them together. Where
 * the votes are what they are in it already, or were in what everybody was
 * `sent`, the same comes of them: the documents can be others by now. Refused
 * where two of them contradict each other, and where one of them can't be; or,
 * `asFar`, without that. `meant` is what whoever is saying one says came of it
 * beside a count, to see whether they mean the same.
 */
export const workOut = async (site: Site, record: Held, those: readonly SaidRight[], { by, now: at, locale, sent = record, byBook = new Set(), asFar = false, meant }: By & AsItWas & { asFar?: boolean; meant?: Outcome }): Promise<WorkedOut> => {
  const asBefore = (id: string): readonly Held[] => (byBook.has(id) ? [sent] : [record, sent])
  const doing = { by, now: at, locale }
  const all = allSaid(record, those, { asFar })
  const { people, suspended } = all
  const first = { people, ...(suspended === undefined ? {} : { suspended }) }
  let now = withPeople(record, first, doing)
  const things: CameOf[] = []
  const isOtherInAll = [record, sent].some(({ meeting }) => (meeting.suspended ?? 0) !== (now.meeting.suspended ?? 0))
  for (const { id, outcome, unmet } of [...record.motions].sort((one, other) => one.nth - other.nth)) {
    const facts = all.motions.get(id)
    const says = facts && (facts.outcome ?? meant)
    // With another number of members something else can have come of any of them.
    if (outcome === null || (!facts && !isOtherInAll)) continue
    const is = await orNone(asFar, async () => {
      const right = await heldToVotes(site, now, id, { ...saidOfMotion(now, id, facts ?? {}, locale), ...(says ? { outcome: says } : {}) }, { locale, asBefore: asBefore(id) })
      return !facts && isSame([right.outcome, right.unmet ?? null], [outcome, unmet]) ? undefined : { right, held: putIn(now, { people: { of: 'people', here: [], gone: [], besides: [] }, things: [{ about: id, of: 'motion', right }] }, doing) }
    })
    if (!is) continue
    now = is.held
    things.push({ about: id, of: 'motion', right: is.right, ...(says === is.right.outcome ? { isSaid: true } : {}) })
  }
  for (const [id, facts] of all.elections) {
    const is = await orNone(asFar, async () => {
      const { seats } = electionAt(now, id)
      const said = saidOfElection(now, id, facts)
      // Each of two said that somebody else has the one seat.
      if (ballotsOf(now, id).length === 0 && said.who && said.who.length > seats) throw new NotDone('corrections-clash')
      const right = await heldToBallots(site, now, id, said, { asBefore: asBefore(id) })
      return { right, held: putIn(now, { people: { of: 'people', here: [], gone: [], besides: [] }, things: [{ about: id, of: 'election', right }] }, doing) }
    })
    if (!is) continue
    now = is.held
    things.push({ about: id, of: 'election', right: is.right, ...(facts.elected ? { isSaid: true } : {}) })
  }
  return { ...first, things }
}

/** What somebody puts right about one thing, looked at beside the record as they have it before them. */
export interface LookedAt {
  /** Its facts. */
  right: InRecord | null
  worked: WorkedOut
  /** What they tick before it is saved: what comes of it that they did not say. */
  sure: string
  /** The same beside what everybody was sent, one by one: what a meeting that hears of it has read. What came of anything else before is no part of it, as nobody read that here. */
  read: readonly string[]
}
export const lookAt = async (site: Site, record: Held, { about, right }: SaidRight, { sent = record, byBook, ...doing }: By & AsItWas): Promise<LookedAt> => {
  const worked = await workOut(site, record, [{ about, right }], { ...doing, sent, byBook, ...(right.of === 'motion' && right.outcome ? { meant: right.outcome } : {}) })
  const is = putIn(record, worked, doing)
  const their = { locale: doing.locale, titles: () => titlesAt(site.tenant, record.meeting.code) }
  const [comes, read] = [await whatComes(record, is, worked, their), await whatComes(sent, is, worked, their)]
  return { right: factsOnly(record, about, right), worked, sure: await toBeSure(record, { about, right }, comes, doing.locale), read: read.filter(({ about: its }) => comes.some((one) => one.about === its)).map(({ named }) => named) }
}

/** What was worked out is of the record as it was then, and by now it can be another: whoever puts it right looks again. With another number of members suspended it is of every motion. */
export const stillAsLooked = (record: Held, { things, suspended }: WorkedOut): ((held: Held) => void) => {
  if (things.length === 0 && suspended === undefined) return () => undefined
  const its = new Set([...things.map(({ about }) => about), ...(suspended === undefined ? [] : record.motions.map(({ id }) => id))])
  return stillSo(({ meeting, attendees, motions, votes, elections, candidates, ballots, counts }) => {
    const own = ballots.filter(({ motion, election }) => its.has(motion ?? election ?? ''))
    return [
      meeting.suspended,
      attendees.map((one) => [one.id, one.status, one.votes]),
      motions.filter(({ id }) => its.has(id)),
      votes.filter(({ motion }) => its.has(motion)),
      elections.filter(({ id }) => its.has(id)),
      candidates.filter(({ election }) => its.has(election)),
      own,
      counts.filter(({ ballot }) => own.some(({ id }) => id === ballot)),
    ]
  }, record)
}

/** The record of a meeting as the one that approves its minutes has it by now. */
export interface SoFar extends Required<AsItWas> {
  /** With all that was agreed to, as far as that goes together. */
  now: Held
  /** What came of that, other than everybody was sent. */
  comes: readonly Comes[]
}
/** What somebody there says is not right is looked at beside what was agreed to already, as "4 to 3" is beside one more who was there. */
export const agreedSoFar = async (site: Site, code: string, corrections: readonly Correction[], doing: By): Promise<SoFar | undefined> => {
  const its = await recordOf(site.tenant, code)
  if (!its) return undefined
  const { record, sent, byBook, sinceSent } = its
  const base = withoutTurnedDown(record, corrections, sinceSent)
  const worked = await workOut(site, base, settledRights(corrections).map((one) => asFacts(sent, one, doing.locale)), { ...doing, sent, byBook, asFar: true })
  const now = putIn(base, worked, doing)
  return { sent, byBook, now, comes: await whatComes(sent, now, worked, { locale: doing.locale, titles: () => titlesAt(site.tenant, code) }) }
}

/** Beside which of the corrections each of what comes of them is said: the last that is about the same thing. Of anything else it is the last by which more or fewer were suspended, as something else came of several votes then. */
export const besideThem = (comes: readonly Comes[], corrections: readonly Correction[]): Map<string, string> => {
  const those = corrections.filter(({ since, end }) => (since ? !end || isTaken(end) : isTaken(end)))
  const beside = new Map<string, string>()
  for (const { about, says, named } of comes) {
    const its = those.findLast((one) => one.about === about)
    const at = its ?? those.findLast(({ right }) => right?.of === 'motion' && right.suspended !== undefined) ?? those.at(-1)
    if (at) beside.set(at.id, [beside.get(at.id), its ? says : named].filter(Boolean).join(' '))
  }
  return beside
}

/** What comes of each as the meeting has them before it: of all that it agreed to together, and of one that is open beside that. */
export const comesOfEach = async (site: Site, { minutesOf, corrections }: Pick<Held['items'][number], 'minutesOf' | 'corrections'>, locale: LanguageTag): Promise<ReadonlyMap<string, string>> => {
  const isOpen = ({ end, right, isDone }: Correction) => !end && !isDone && right !== undefined && right.of !== 'way'
  if (!minutesOf || !corrections.some((one) => one.since || isOpen(one) || isTaken(one.end))) return new Map()
  const doing = { by: '', now: new Date(), locale }
  const so = await agreedSoFar(site, minutesOf, corrections, doing)
  if (!so) return new Map()
  const all = besideThem(so.comes, corrections)
  for (const { id, about, right } of corrections.filter(isOpen)) if (right && right.of !== 'way') all.set(id, await wouldCome(site, so.now, asFacts(so.sent, { about, right }, locale), locale, so))
  return all
}

/** What would come of one that is not in the record, beside what is there. */
export const wouldCome = async (site: Site, record: Held, one: SaidRight, locale: LanguageTag, { sent = record, byBook }: AsItWas = {}): Promise<string> => {
  const doing = { by: '', now: new Date(), locale }
  const worked = await workOut(site, record, [one], { ...doing, sent, byBook, asFar: true })
  const comes = await whatComes(record, putIn(record, worked, doing), worked, { locale, titles: () => titlesAt(site.tenant, record.meeting.code) })
  return comes.map(({ about, says, named }) => (about === one.about ? says : named)).join(' ')
}

/** All that a meeting agreed to about the minutes of another. */
export interface AllTogether {
  /** The record that it was worked out from. */
  record: Held
  worked: WorkedOut
  /** What comes of all of it that is other than everybody was sent, one by one. */
  comes: readonly Comes[]
}
/** The same as that is about to approve them: what comes of it all, once. `may` is who of those who were written in may serve, as somebody says there. */
export const allTogether = async (site: Site, code: string, corrections: readonly Correction[], { may = {}, ...doing }: By & { may?: Readonly<Record<string, boolean>> }): Promise<AllTogether> => {
  const its = await recordOf(site.tenant, code)
  if (!its) throw new NotDone('gone')
  const { record, sent, byBook, sinceSent } = its
  const base = withoutTurnedDown(record, corrections, sinceSent)
  // What was put right since everybody was sent them is in the record already, and is agreed to as anything else is.
  const since = corrections.flatMap(({ since: of, end }): SaidRight[] => {
    const before = of && isTaken(end) ? sinceSent?.[of]?.before : undefined
    const right = before && otherThan(takenBack(record, before), record, of!, doing.locale)
    return right ? [{ about: aboutOf(of!), right }] : []
  })
  const those: SaidRight[] = [...since, ...settledRights(corrections).map((one) => asFacts(sent, one, doing.locale))]
  const elections = new Set(those.flatMap(({ about, right }) => (right.of === 'election' && about !== null ? [about] : [])))
  const told = Object.keys(may).length > 0 ? [...elections].map((about): SaidRight => ({ about, right: { of: 'election', may } })) : []
  try {
    const worked = await workOut(site, base, [...those, ...told], { ...doing, sent, byBook })
    const is = putIn(base, worked, doing)
    // Whoever was taken off the list again can't have answered.
    if (!areOnList(is)) throw new NotDone('not-on-roll')
    if (!those.every((one) => isIn(is, one, doing.locale))) throw new NotDone('corrections-clash')
    return { record, worked, comes: await whatComes(sent, is, worked, { locale: doing.locale, titles: () => titlesAt(site.tenant, code) }) }
  } catch (error) {
    // There is a box for whether somebody may serve. That something else came of it than one of them says is said of all of them.
    if (error instanceof NotTaken && error.says.wrong && !Object.values(error.says.wrong).includes('needs-may')) throw new NotDone('came-otherwise')
    if (error instanceof NotDone && error.why === 'too-many-votes') throw new NotDone('too-many-together')
    throw error
  }
}
