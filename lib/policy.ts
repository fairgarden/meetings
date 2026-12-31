import { lt, sql } from 'drizzle-orm'
import {
  createPolicy,
  forAnyone,
  jsonLinesLogger,
  pagesIn,
  PolicyUnavailableError,
  type DecisionLogger,
  type Disclosure,
  type DocumentPage,
  type EngineName,
  type Policy,
  type PolicyOptions,
  type PolicySource,
} from '@fairgarden/policy'
import { drizzleRevisions, toRow } from '@fairgarden/policy/drizzle'
import { getConfig } from './config.ts'
import { db } from './db.ts'
import { logError, withoutValuesFrom } from './log.ts'
import type { Matter } from './matters.ts'
import { policies, receivingAt } from './policy-deliveries.ts'
import { policyDecisions, policyRevisions } from './schema.ts'
import type { Site } from './site.ts'
import { packageOf, STANDARDS, type Question } from './standards.ts'

/** What pages are made of, for one that a monolith mounts, which has no `@fairgarden/policy` of its own. */
export type { DisclosedPackage, DocumentPage, Layer } from '@fairgarden/policy'

/**
 * What an organization's own documents say of its meetings.
 *
 * Every question has a name that is the same in every organization, a
 * standard (`standards.ts`): whichever of its policies answers it is asked, as
 * they are now, where procedure has delivered them, or else as this service
 * was deployed with them. No rule of any organization's is in this app. So
 * each answer says whether there was one, and where no document has it the
 * caller goes by Robert's Rules, and says that it does.
 *
 * What somebody does by such an answer is recorded in
 * `meetings_policy_decisions`, and what a page only shows is not.
 */

/** May they, or does it: with what is missing for it, in the organization's words, and which facts it was not told. */
export interface Permission {
  allow: boolean
  reasons?: Record<string, string>
  missing?: string[]
}
/** One of several: who presides, say. Null where nothing said so far settles it. */
export interface Choice {
  outcome: string | null
  label?: string
  missing?: string[]
}
/** Words, and what a program can go by in them. */
export interface Statement {
  statement?: string
  terms?: Record<string, unknown>
}

/** Who of a body is there, and who could be. */
interface WhoIsThere {
  body: string
  present: number
  'entire-body': number
  /** Of a board with empty seats: how many are on it now. */
  'in-office': number
  /** Of the members: how many there are, with those who have no vote. */
  'all-members': number
  /** Of the board and the executive committee: how many of those there hold an office. */
  'officers-present': number
  /** Of the members: how many of those there are on the executive committee, and how many it has. */
  'executive-present': number
  'executive-size': number
}
/** What a vote is about, and what came of it. */
interface VoteFacts {
  matters: readonly Matter[]
  'votes-for': number
  'votes-against': number
  'members-told': boolean
  /** Whose office it is, by the id of the position. */
  position: string
  'change-notice': number
  'voted-as-sent': boolean
}
/** What else they ask, that no number of votes can mend: what is not so, and what nobody has said. Each a sentence. */
export interface Also {
  unmet: Record<string, string>
  unsaid: Record<string, string>
}

/** What each may be told, and what kind of answer it has. A fact that is not known is left out, and the answer says that it is missing. */
interface Asked {
  'when-the-members-meet': [facts: Record<never, never>, answer: Statement]
  'when-the-board-meets': [facts: Record<never, never>, answer: Statement]
  notice: [facts: { 'notice-days': number; 'annual-meeting': boolean; 'nominees-listed': boolean; 'special-meeting': boolean; 'purpose-stated': boolean }, answer: Permission]
  'board-notice': [facts: { 'fixed-by-the-board': boolean; 'regular-meeting': boolean; 'must-be-held-sooner': boolean; 'notice-hours': number; 'agenda-sent': boolean; waived: boolean }, answer: Permission]
  agenda: [facts: { 'days-before-meeting': number; urgent: boolean; 'members-agreed': boolean }, answer: Permission]
  'order-of-business': [facts: Record<never, never>, answer: Statement]
  'enough-there': [facts: WhoIsThere, answer: Permission & { also?: Also }]
  /** Anything else that is known goes by the name that the standard for it has. */
  'enough-votes': [facts: WhoIsThere & VoteFacts & Record<string, boolean | number | string | readonly string[]>, answer: Permission & { also?: Also; silent?: string[]; /** They are the group's first, which no rule of its own is for. */ 'first-bylaws'?: boolean }]
  quorum: [facts: { 'members-present': number; 'voting-members': number; 'executive-present': number }, answer: Permission]
  'board-quorum': [facts: { present: number; 'entire-body': number; 'officers-present': number }, answer: Permission]
  deciding: [
    facts: { 'members-present': number; 'voting-members': number; 'votes-for': number; 'votes-against': number; 'votes-cast': number; 'committee-size': number; 'committee-present': number; 'quorum-present': boolean },
    answer: Permission,
  ]
  'board-decisions': [facts: { present: number; 'entire-body': number; 'votes-for': number; 'all-assets': boolean }, answer: Permission]
  supermajority: [facts: { 'quorum-present': boolean; 'votes-for': number; 'votes-cast': number; 'quorum-votes': number }, answer: Permission]
  elections: [
    facts: { 'candidate-may-serve': boolean; nominated: boolean; 'quorum-present': boolean; 'secret-ballot': boolean; 'candidate-votes': number; 'votes-cast': number; 'most-votes': boolean; 'candidate-membership': number },
    answer: Permission,
  ]
  'holding-elections': [facts: { position: string }, answer: Statement]
  'holding-office': [facts: { 'in-good-standing': boolean; 'holds-another-office': boolean; 'is-director': boolean; 'served-two-terms': boolean }, answer: Permission]
  directorship: [facts: { 'served-two-terms': boolean }, answer: Permission]
  'filling-an-office': [facts: { position: string }, answer: Choice & { /** Who it is, by the name a program goes by: `executive`, `board`, `membership`, or `position:<id>`. */ authority?: string }]
  'remote-participation': [facts: { 'all-can-hear': boolean }, answer: Permission]
  'meeting-from-elsewhere': [facts: Record<never, never>, answer: Statement]
  'rules-of-order': [facts: Record<never, never>, answer: Statement]
  'chair-votes': [facts: { tied: boolean }, answer: Permission]
  voting: [
    facts: { 'in-good-standing': boolean; 'time-since-joined': number; 'voting-member': boolean; present: boolean; 'through-representative': boolean; 'by-absentee-ballot': boolean; 'bylaws-amendment': boolean; 'at-the-meeting': boolean },
    answer: Permission,
  ]
  minutes: [facts: Record<never, never>, answer: Statement]
  'next-agenda': [facts: Record<never, never>, answer: Statement]
  /** Without a month, all of the year. */
  'recurring-business': [facts: { body: string; month: string }, answer: Statement]
  'absentee-voting': [facts: { matter: 'bylaws-amendment' | 'election' | 'other' }, answer: Permission]
  'ordering-the-agenda': [facts: { roles: readonly string[]; body: string }, answer: Permission]
  'place-keepers': [facts: Record<never, never>, answer: Statement]
  'booking-the-place': [facts: { roles: readonly string[]; body: string }, answer: Permission]
  seats: [facts: { roles: readonly string[] }, answer: Statement]
  bodies: [facts: Record<never, never>, answer: Statement]
  positions: [facts: Record<never, never>, answer: Statement]
  'spending-approval': [facts: { 'expense-cost': number; 'in-budget': boolean; routine: boolean; emergency: boolean }, answer: Choice]
  /** `answers-description`, and one such fact for each other part of a proposal. */
  proposals: [facts: Record<`answers-${string}`, boolean>, answer: Permission]
  'project-approval': [facts: { 'regular-upkeep': boolean; 'proposal-complete': boolean; 'steward-named': boolean; funded: boolean; 'project-approved': boolean }, answer: Permission]
  'event-approval': [
    facts: {
      'event-endorsed': boolean
      'days-until-event': number
      'person-in-charge': boolean
      'costs-approved': boolean
      'invited-guests': number
      'regular-activity': boolean
      'charges-entry': boolean
      alcohol: boolean
      'amplified-sound': boolean
      'sound-permit': boolean
      'joint-effort': boolean
      'discussed-at-meeting': boolean
    },
    answer: Permission,
  ]
}
export type FactsFor<Of extends Question> = Partial<Asked[Of][0]>

/** What the documents say; or that they say nothing of it, and it is for Robert's Rules. */
export type Answer<Of extends Question> = ({ answered: true } & Asked[Of][1]) | { answered: false }

/** What it is asked for: a page to show, of which nothing is written down, or something somebody does by the answer. */
export type Purpose = 'Show' | 'Act'

const NOTHING_SAID = { answered: false } as const

type Decisions = {
  [Of in Question]: {
    input: { tenant: string; user?: { name: string }; purpose: Purpose; facts: FactsFor<Of> }
    result: Asked[Of][1] | typeof NOTHING_SAID
  }
}

/** Where the documents say nothing, that is the answer. */
const builtIn = Object.fromEntries(Object.keys(STANDARDS).map((question) => [question, () => NOTHING_SAID])) as unknown as PolicyOptions<Decisions>['builtIn']

const DAY_MS = 24 * 60 * 60 * 1000
let sweptAt = 0

/** With the first decision here and then once a day, forget what was decided longer ago than it is kept. */
const sweeping: DecisionLogger = async () => {
  if (Date.now() - sweptAt < DAY_MS) return
  sweptAt = Date.now()
  const { retentionDays } = getConfig().policyLog
  await (await db()).delete(policyDecisions).where(lt(policyDecisions.decidedAt, sql`now() - ${retentionDays} * interval '1 day'`))
}

const decisionLog: DecisionLogger = async (entry) => {
  const { tenant, purpose } = (entry.input ?? {}) as { tenant?: unknown; purpose?: unknown }
  if (purpose === 'Show' && entry.error === undefined) return
  if (typeof tenant !== 'string') throw new Error(`The ${entry.path} decision names no tenant`)
  await (await db()).insert(policyDecisions).values({ ...toRow(entry), tenant })
}

const revisions = drizzleRevisions(db, policyRevisions)

const policyFrom = (source: PolicySource | undefined): Policy<Decisions> =>
  createPolicy<Decisions>({
    name: 'fairgarden/meetings',
    standards: STANDARDS,
    source,
    builtIn,
    loggers: [withoutValuesFrom(decisionLog), withoutValuesFrom(sweeping), ...(getConfig().policyLog.stdout ? [jsonLinesLogger()] : [])],
    labels: { service: 'meetings' },
    onRevision: withoutValuesFrom(revisions.record),
  })

let deployed: Policy<Decisions> | undefined
/** What this service was deployed with. */
const asDeployed = (): Policy<Decisions> => (deployed ??= policyFrom(getConfig().policy.source))

const delivered = new WeakMap<PolicySource, Policy<Decisions>>()

/** What a site goes by: the organization's documents as they are now, where procedure has delivered them since this service was deployed. */
const policyAt = async (site: Site): Promise<Policy<Decisions>> => {
  const source = await policies.sourceFor(receivingAt(site))
  if (!source) return asDeployed()
  const policy = delivered.get(source) ?? policyFrom(source)
  delivered.set(source, policy)
  return policy
}

/**
 * Ask the organization's documents something. Undefined where they could not be
 * read, which is logged here: that is not the same as saying nothing, and
 * nobody goes by the book in place of a rule that may be there.
 */
export const askRules = async <Of extends Question>(
  site: Site,
  question: Of,
  facts: FactsFor<Of>,
  { purpose, by }: { purpose: Purpose; /** Whose doing it is, by their account. */ by?: string }
): Promise<Answer<Of> | undefined> => {
  try {
    const input = { tenant: site.tenant, ...(by === undefined ? {} : { user: { name: by } }), purpose, facts }
    const result = await (await policyAt(site)).decide(question, input as Decisions[Of]['input'])
    return (result as { answered?: boolean }).answered === false ? NOTHING_SAID : { answered: true, ...(result as Asked[Of][1]) }
  } catch (error) {
    if (!(error instanceof PolicyUnavailableError)) throw error
    logError(`[meetings] what the documents say of ${question} could not be read`, error.cause)
    return undefined
  }
}

/** What is asked for a motion alone. An organization's rules on money, projects, and events are on the pages of others. */
const FOR_A_MOTION: readonly Question[] = ['spending-approval', 'proposals', 'project-approval', 'event-approval']
const OF_MEETINGS = (Object.keys(STANDARDS) as Question[]).flatMap((question) => (FOR_A_MOTION.includes(question) ? [] : [STANDARDS[question]]))
/** The packages the page of an organization's rules is about: every one that answers a question about its meetings. */
const OURS = OF_MEETINGS.map(packageOf)
/** And whichever of the organization's documents answer one of those, or say that they are about a meeting, whether or not this service asks them. */
const ABOUT = ['meetings.fairgarden.org/policies/', ...OF_MEETINGS]

export interface ShownPolicy {
  engine: EngineName
  /** What is there to read; undefined where the engine cannot say. */
  disclosure?: Disclosure
  /** The organization's own documents, in the order they are in there. */
  pages: DocumentPage[]
  /** It could not be read just now. */
  unavailable?: boolean
}

/** What the organization has decided about its meetings, in its own words, but for what it keeps to itself. */
export const rulesToRead = async (site: Site): Promise<ShownPolicy> => {
  const running = await policyAt(site)
  try {
    const whole = await running.disclose()
    if (!whole) return { engine: running.engine, pages: [] }
    const disclosure = forAnyone(whole, OURS, { standards: ABOUT, tenant: site.tenant })
    return { engine: running.engine, disclosure, pages: pagesIn(disclosure) }
  } catch (error) {
    logError('[meetings] the policy could not be read', error)
    return { engine: running.engine, pages: [], unavailable: true }
  }
}
