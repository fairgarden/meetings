import { z } from 'zod'
import { ifAtAll } from '../asking.ts'
import { holdersOf, type Holder } from '../holders.ts'
import { countOfElection, type Counted } from '../live/electing.ts'
import { quorumOf, type Ballot, type Held } from '../live/held.ts'
import { wayOf, type Way } from '../order/elections.ts'
import { allows, termsIn } from '../planning-rules.ts'
import { askRules, type Answer, type FactsFor, type Permission, type Purpose } from '../policy.ts'
import type { Site } from '../site.ts'
import { addDays } from '../times.ts'
import type { Election } from './planning.ts'

/**
 * What the organization's documents say of an election: how it is held, for how
 * long somebody has a position, whether somebody may serve in it, and whether
 * they have enough votes. Where they say nothing it goes by Robert's Rules, and
 * whatever is answered says which of the two it is.
 */

const HeldTerms = z.object({
  seconded: z.boolean().optional().catch(undefined),
  runoff: z.enum(['everyone', 'two-most', 'tied']).optional().catch(undefined),
  declared: z.boolean().optional().catch(undefined),
  method: z.enum(['ballot', 'hands']).optional().catch(undefined),
  begins: z.enum(['close', 'once']).optional().catch(undefined),
  'candidates-days': z.number().positive().max(1000).optional().catch(undefined),
  term: z.number().positive().max(100).optional().catch(undefined),
  'in-a-row': z.number().positive().max(100).optional().catch(undefined),
})

export interface HeldWay extends Way {
  /** In years. */
  term: number | null
  /** How many terms anybody has in a row. */
  inARow: number | null
  /** Which of it the documents say: the rest is the book's. */
  inDocuments: ReadonlySet<string>
  /** They could not be read, so there may be a rule that nobody knows of here. */
  unread: boolean
}

export const wayFor = async (site: Site, position: string): Promise<HeldWay> => {
  const answer = await askRules(site, 'holding-elections', { position }, { purpose: 'Show' })
  const said = termsIn(answer, HeldTerms) ?? {}
  const { term = null, 'in-a-row': inARow = null, 'candidates-days': _, ...way } = said
  return { ...wayOf(way), term, inARow, inDocuments: new Set(Object.entries(said).flatMap(([name, value]) => (value === undefined ? [] : [name]))), unread: answer === undefined }
}

/** The last day of a term that begins on another: a year from January 12 is over on January 11. Half a year is six months. */
export const termEnds = (from: string, years: number): string => {
  const [year, month, day] = from.split('-').map(Number)
  const at = new Date(Date.UTC(year, month - 1 + Math.round(years * 12), 1))
  // February 29 a year on is the last of February.
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()
  at.setUTCDate(Math.min(day, last))
  return addDays(at.toISOString().slice(0, 10), -1)
}

/** What is known of somebody's serving. */
export interface May {
  /** Null where nobody can tell from what is known here, and somebody has to say. */
  mayServe: boolean | null
  /** Why not, in the documents' words; and where nobody can tell, what they ask that nobody here knows of them. */
  whyNot: string | null
}

/** What an answer makes of it: one that asks for something nobody here knows says neither yes nor no. */
export const mayFrom = (answer: ({ answered: boolean } & Partial<Permission>) | undefined): May => {
  if (!answer?.answered) return { mayServe: answer ? true : null, whyNot: null }
  if (answer.allow) return { mayServe: true, whyNot: null }
  const because = Object.values(answer.reasons ?? {}).join(' ') || null
  return { mayServe: answer.missing?.length ? null : false, whyNot: because }
}

/** More of anything than a document asks for. */
const MANY = 1_000_000
/**
 * The same with what the documents ask that nobody here knows, in their words,
 * for whoever has to say: how long somebody has been a member, or how many
 * terms they had. They give reasons only once nothing is missing, and nobody
 * here knows which way each of it is wrong, or whether it is a number: it is
 * asked about somebody of each kind.
 */
const withWhatTheyAsk = async <Of extends 'holding-office' | 'directorship'>(site: Site, question: Of, facts: FactsFor<Of>, answer: Answer<Of> | undefined): Promise<May> => {
  const its = mayFrom(answer)
  const missing = answer?.answered ? (answer as Permission).missing : undefined
  if (its.mayServe !== null || its.whyNot !== null || !missing?.length) return its
  const all = (is: boolean | number) => Object.fromEntries(missing.map((fact) => [fact, is]))
  const somebody = [...[false, true, 0, MANY].map(all), ...missing.flatMap((fact) => [false, true].map((is) => ({ ...all(!is), [fact]: is })))]
  const said = await Promise.all(somebody.map((one) => askRules(site, question, { ...facts, ...one } as FactsFor<Of>, { purpose: 'Show' })))
  return { mayServe: null, whyNot: [...new Set(said.flatMap((one) => (one?.answered ? Object.values((one as Permission).reasons ?? {}) : [])))].join(' ') || null }
}

/** Who holds what now. Once for several people, and undefined where it can't be asked. */
export const holdersNow = (site: Site): Promise<Holder[] | undefined> => ifAtAll(holdersOf(site))

/** Whether somebody may serve in a position, by what is known here: whether they have another one, and whether they are a member who votes. */
export const mayServe = async (
  site: Site,
  { position, sits }: Pick<Election, 'position' | 'sits'>,
  { account, votes }: { account: string | null; /** Whether they have a vote at a meeting of the members; undefined where nobody knows. */ votes?: boolean },
  holders: readonly Pick<Holder, 'account' | 'position'>[] | undefined,
  officers: ReadonlySet<string>,
  purpose: Purpose
): Promise<May> => {
  const isOffice = sits.includes('officers')
  if (!isOffice && !sits.includes('board')) return { mayServe: true, whyNot: null }
  if (!isOffice) return withWhatTheyAsk(site, 'directorship', {}, await askRules(site, 'directorship', {}, { purpose }))
  const theirs = account === null || !holders ? undefined : holders.filter((one) => one.account === account && one.position.id !== position)
  const facts = { ...(theirs ? { 'holds-another-office': theirs.some((one) => officers.has(one.position.id)) } : {}), ...(votes === true ? { 'in-good-standing': true } : {}) }
  return withWhatTheyAsk(site, 'holding-office', facts, await askRules(site, 'holding-office', facts, { purpose }))
}

/** What a ballot of an election comes to: by the documents, where they say who has enough, and else by the book. */
export interface Came extends Counted {
  /** What the documents say of somebody not having enough, or of what they would have to know. */
  because: string[]
  inDocuments: boolean
  /** They could not be read, so it is by the book. */
  unread?: true
}
export const comesOfElection = async (site: Site, held: Held, ballot: Ballot, way: Pick<Way, 'runoff'>, may: Readonly<Record<string, boolean>> = {}, quorum = quorumOf(held)?.enough !== false): Promise<Came> => {
  const byBook = countOfElection(held, ballot, held.counts, way, { may })
  const most = Math.max(0, ...byBook.tally.map(({ votes }) => votes))
  const enough: Record<string, boolean> = {}
  const because = new Set<string>()
  let isUnread = false
  for (const { id, votes, isOut, candidate } of byBook.tally) {
    if (isOut || votes === 0) continue
    const isMost = votes === most && byBook.tally.filter((one) => one.votes === most).length === 1
    const answer = await askRules(
      site,
      'elections',
      { 'candidate-may-serve': true, nominated: candidate !== undefined, 'quorum-present': quorum, 'secret-ballot': ballot.method !== 'hands', 'candidate-votes': votes, 'votes-cast': ballot.cast ?? 0, 'most-votes': isMost },
      { purpose: 'Show' }
    )
    if (answer === undefined) isUnread = true
    if (!answer?.answered) continue
    const reasons = Object.values(answer.reasons ?? {})
    // For several seats at once "more than anybody else" says nothing of the second: there the book is gone by.
    if (allows(answer)) enough[id] = true
    else if (!answer.missing?.length && ballot.seats === 1) enough[id] = false
    if (!answer.allow && votes >= byBook.needed) for (const reason of reasons) because.add(reason)
  }
  const isSaid = Object.keys(enough).length > 0
  return { ...(isSaid ? countOfElection(held, ballot, held.counts, way, { may, enough }) : byBook), because: [...because], inDocuments: isSaid, ...(isUnread ? { unread: true as const } : {}) }
}
