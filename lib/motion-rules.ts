import type { Filled } from './blanks.ts'
import { MEMBERSHIP } from './bodies.ts'
import type { Meeting } from './meetings.ts'
import { askRules, type Answer, type FactsFor } from './policy.ts'
import type { Site } from './site.ts'
import type { Question } from './standards.ts'
import { daysBetween, wallAt } from './times.ts'

/**
 * What the organization's documents say about a motion that is made from a
 * template: who approves an amount, what a project's document has to say, and
 * what an event needs. They are asked with what is known, and what is not is
 * asked both ways or not at all, and never guessed. Where they don't answer,
 * nothing is said. It is only shown: the motion can be made whatever they say.
 */

/** Who approves an amount: `inBudget` and `other` are the same where the budget makes no difference. */
export interface SpendingSaid {
  amount: number
  currency: string
  inBudget: string
  other: string
  /** A routine bill, or an emergency, is for somebody else. */
  besides: boolean
}

/** Ask the documents, only to say what they do. Undefined where they can't be read. */
type Asking = <Of extends Question>(question: Of, facts: FactsFor<Of>) => Promise<Answer<Of> | undefined>

const spendingOf = async (asking: Asking, amount: number, currency: string): Promise<SpendingSaid | undefined> => {
  const ask = async (more: FactsFor<'spending-approval'>) => {
    const said = await asking('spending-approval', { 'expense-cost': amount, ...more })
    return said?.answered ? said : undefined
  }
  const first = await ask({})
  if (!first) return undefined
  if (first.outcome !== null) return first.label ? { amount, currency, inBudget: first.label, other: first.label, besides: false } : undefined
  // What is neither is what most are, and that there are others is said with it.
  const kinds = Object.fromEntries((['routine', 'emergency'] as const).flatMap((kind) => (first.missing?.includes(kind) ? [[kind, false]] : [])))
  const [inBudget, other] = await Promise.all([true, false].map((is) => ask({ ...kinds, 'in-budget': is })))
  return inBudget?.label && other?.label ? { amount, currency, inBudget: inBudget.label, other: other.label, besides: Object.keys(kinds).length > 0 } : undefined
}

/** What each requirement that isn't met yet says, once: in the order of the facts they go by, as far as they are called what those are. */
const reasonsIn = (said: { answered: boolean; reasons?: Record<string, string> } | undefined, facts: readonly string[]): string[] => {
  const nth = (one: string) => (facts.includes(one) ? facts.indexOf(one) : facts.length)
  return said?.answered ? [...new Set(Object.entries(said.reasons ?? {}).sort(([one], [other]) => nth(one) - nth(other)).map(([, reason]) => reason))] : []
}

/** What an answer still wants to know, of a kind of fact. */
const wanted = (said: { answered: boolean; missing?: string[] } | undefined): string[] => (said?.answered ? (said.missing ?? []) : [])

/** What the document of a project has to say: what one that says nothing yet leaves out. */
const proposalAsks = async (ask: Asking): Promise<string[]> => {
  const parts = wanted(await ask('proposals', {})).filter((fact): fact is `answers-${string}` => fact.startsWith('answers-'))
  return parts.length === 0 ? [] : reasonsIn(await ask('proposals', Object.fromEntries(parts.map((part) => [part, false]))), parts)
}

/** What a project needs besides, that nothing was done for yet. */
const projectAsks = async (ask: Asking): Promise<string[]> => {
  const missing = wanted(await ask('project-approval', {}))
  // Its proposal is the document, which is asked for by itself.
  const facts = Object.fromEntries(missing.map((fact) => [fact, fact === 'proposal-complete']))
  return missing.length === 0 ? [] : reasonsIn(await ask('project-approval', facts), missing)
}

export interface EventSaid {
  /** What it needs that nothing was done for yet; and more time, where it is too soon. */
  asks: string[]
  /** From the meeting to the event; null while nobody knows when it is. */
  days: number | null
  /** What there is at some events asks for more. */
  more: boolean
}
/** What only some events have. */
const AT_SOME = ['charges-entry', 'alcohol', 'amplified-sound', 'invited-guests']

const eventOf = async (ask: Asking, days: number | null, isMembers: boolean): Promise<EventSaid | undefined> => {
  const known: FactsFor<'event-approval'> = { ...(days === null ? {} : { 'days-until-event': days }), ...(isMembers ? { 'discussed-at-meeting': true } : {}) }
  const missing = wanted(await ask('event-approval', known))
  const facts = Object.fromEntries(missing.map((fact) => [fact, fact === 'invited-guests' ? 0 : fact === 'days-until-event' ? 365 : false]))
  const asks = reasonsIn(await ask('event-approval', { ...facts, ...known }), missing)
  return asks.length > 0 ? { asks, days, more: missing.some((fact) => AT_SOME.includes(fact)) } : undefined
}

export interface TheySay {
  spending?: SpendingSaid
  /** What a project's document has to say, and what else a project needs. */
  proposal: string[]
  project: string[]
  event?: EventSaid
  /** They can't be read just now, so there may be more. */
  isUnread?: true
}

/** What they say of one from the three templates that come with the app: what another is about, nothing here knows. An event is so many days from the meeting that decides on it: nobody is told of it before. */
export const whatTheySay = async (site: Site, { from, blanks }: Pick<Filled, 'from' | 'blanks'>, { body, startsAt }: Pick<Meeting, 'body' | 'startsAt'>, timeZone: string): Promise<TheySay | undefined> => {
  const { day } = wallAt(startsAt, timeZone)
  const amount = blanks.flatMap(({ is }) => (is && 'money' in is && is.money > 0 ? [is] : []))[0]
  const date = blanks.flatMap(({ is }) => (is && 'date' in is ? [is.date] : []))[0]
  let isUnread = false
  const ask: Asking = async (question, facts) => {
    const said = await askRules(site, question, facts, { purpose: 'Show' })
    isUnread ||= said === undefined
    return said
  }
  const [spending, proposal, project, event] = await Promise.all([
    (from === 'buy' || from === 'project') && amount ? spendingOf(ask, amount.money, amount.currency) : undefined,
    from === 'project' ? proposalAsks(ask) : [],
    from === 'project' ? projectAsks(ask) : [],
    from === 'event' ? eventOf(ask, date ? daysBetween(day, date) : null, body === MEMBERSHIP) : undefined,
  ])
  return spending || proposal.length > 0 || project.length > 0 || event || isUnread ? { ...(spending ? { spending } : {}), proposal, project, ...(event ? { event } : {}), ...(isUnread ? { isUnread } : {}) } : undefined
}
