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
import { policies, receivingAt } from './policy-deliveries.ts'
import { policyDecisions, policyRevisions } from './schema.ts'
import type { Site } from './site.ts'

/** What pages are made of, for one that a monolith mounts, which has no `@fairgarden/policy` of its own. */
export type { DisclosedPackage, DocumentPage, Layer } from '@fairgarden/policy'

/**
 * What an organization's own documents say of its meetings.
 *
 * Every question has a name that is the same in every organization, a
 * standard: whichever of its policies answers it is asked, as they are now,
 * where procedure has delivered them, or else as this service was deployed
 * with them. No rule of any organization's is in this app. So each answer says
 * whether there was one, and where no document has it the caller goes by
 * Robert's Rules, and says that it does.
 *
 * What somebody does by such an answer is recorded in
 * `meetings_policy_decisions`, and what a page only shows is not.
 */

const meetings = <Name extends string>(name: Name) => `meetings.fairgarden.org/policies/${name}` as const
const authorities = <Name extends string>(name: Name) => `authorities.fairgarden.org/policies/${name}` as const

/** Everything this service may ask, by the name it goes by here. */
export const STANDARDS = {
  'when-the-members-meet': meetings('when-the-members-meet'),
  'when-the-board-meets': meetings('when-the-board-meets'),
  notice: meetings('notice'),
  'board-notice': meetings('board-notice'),
  materials: meetings('materials'),
  agenda: meetings('agenda'),
  'order-of-business': meetings('order-of-business'),
  quorum: meetings('quorum'),
  'board-quorum': meetings('board-quorum'),
  deciding: meetings('deciding'),
  'board-decisions': meetings('board-decisions'),
  supermajority: meetings('supermajority'),
  elections: meetings('elections'),
  'holding-elections': meetings('holding-elections'),
  'remote-participation': meetings('remote-participation'),
  'meeting-from-elsewhere': meetings('meeting-from-elsewhere'),
  // Which book a group goes by is a matter for all it does, so procedure has it.
  'rules-of-order': 'procedure.fairgarden.org/policies/parliamentary-authority',
  presiding: meetings('presiding'),
  'chair-votes': meetings('chair-votes'),
  voting: 'membership.fairgarden.org/policies/voting',
  'holding-office': 'membership.fairgarden.org/policies/holding-office',
  directorship: 'membership.fairgarden.org/policies/directorship',
  minutes: meetings('minutes'),
  'next-agenda': meetings('next-agenda'),
  'recurring-business': meetings('recurring-business'),
  'absentee-voting': meetings('absentee-voting'),
  'ordering-the-agenda': meetings('ordering-the-agenda'),
  'place-keepers': meetings('place-keepers'),
  'booking-the-place': meetings('booking-the-place'),
  seats: authorities('seats'),
  bodies: authorities('bodies'),
  positions: authorities('positions'),
  // What a motion is about: money, a project, an event. Which of them the group decides itself is in the domain each is of.
  'spending-approval': 'finances.fairgarden.org/policies/spending-approval',
  proposals: 'projects.fairgarden.org/policies/proposals',
  'project-approval': 'projects.fairgarden.org/policies/project-approval',
  'event-approval': 'events.fairgarden.org/policies/event-approval',
} as const
export type Question = keyof typeof STANDARDS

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

/** What each may be told, and what kind of answer it has. A fact that is not known is left out, and the answer says that it is missing. */
interface Asked {
  'when-the-members-meet': [facts: Record<never, never>, answer: Statement]
  'when-the-board-meets': [facts: Record<never, never>, answer: Statement]
  notice: [facts: { 'notice-days': number; 'annual-meeting': boolean; 'nominees-listed': boolean; 'special-meeting': boolean; 'purpose-stated': boolean }, answer: Permission]
  'board-notice': [facts: { 'fixed-by-the-board': boolean; 'regular-meeting': boolean; 'must-be-held-sooner': boolean; 'notice-hours': number; 'agenda-sent': boolean; waived: boolean }, answer: Permission]
  materials: [facts: { 'business-days-ahead': number; 'voter-list-ready': boolean }, answer: Permission]
  agenda: [facts: { 'days-before-meeting': number; urgent: boolean; 'members-agreed': boolean }, answer: Permission]
  'order-of-business': [facts: Record<never, never>, answer: Statement]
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
  'remote-participation': [facts: { 'all-can-hear': boolean }, answer: Permission]
  'meeting-from-elsewhere': [facts: Record<never, never>, answer: Statement]
  'rules-of-order': [facts: Record<never, never>, answer: Statement]
  presiding: [facts: { 'president-present': boolean; 'vice-president-present': boolean; 'treasurer-present': boolean; 'secretary-present': boolean }, answer: Choice]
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
const OURS = OF_MEETINGS.map((standard) => {
  const [domain, , name] = standard.split('/')
  return `org/fairgarden/${domain.split('.')[0]}/policies/${name}`
})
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
