import { decidesAmendments } from '../amendments.ts'
import { effectOf } from '../effects.ts'
import type { Blank, Filled, Value } from '../blanks.ts'
import type { HeldMotion } from '../live/held.ts'
import type { Item, Meeting } from '../meetings.ts'
import { isCounted, type Method } from '../order/votes.ts'
import type { DecisionKind, From, Given, GivenAs } from './kinds.ts'

/**
 * What was decided at a meeting, by what the agenda and the motions have of it:
 * which of it is a decision, of what kind, and what is to come of it. It reads
 * and writes nothing by itself.
 */

/** Whether something was decided that somebody has to do with afterwards. That minutes were approved is with those. */
export const isDecision = ({ state, kind, outcome }: Pick<Item, 'state' | 'kind' | 'outcome'>): boolean => state === 'on' && (kind === 'election' ? outcome === 'done' : kind !== 'minutes' && outcome === 'adopted')

const OF_TEMPLATE: Partial<Record<string, DecisionKind>> = { buy: 'purchase', project: 'project', event: 'event' }

type Its = { item: Pick<Item, 'kind' | 'filled' | 'effect' | 'minutesOf' | 'draft' | 'changes'> & Partial<Pick<Item, 'work' | 'asks' | 'year'>>; motion: Pick<HeldMotion, 'kind' | 'template'> | null }

/** What it is looked for by. One from a template stays that where the meeting put its words otherwise. */
export const kindOf = ({ item, motion }: { item: Pick<Item, 'filled'>; motion: Pick<HeldMotion, 'template'> | null }): DecisionKind => OF_TEMPLATE[item.filled?.from ?? motion?.template ?? ''] ?? 'other'

/**
 * What there is to it afterwards.
 *
 * - `documents`: a change to the documents, voted on as one: procedure is told of the vote as it is taken.
 * - `advice`: the same at a meeting that doesn't decide about them. It is written down, and nothing comes of it by itself.
 * - `people`: who holds a position, or is on a committee: the services that keep that are told.
 * - `nothing`: it was done as it was adopted.
 * - `work`: committees do it. It is on their agendas, and they say how it stands there.
 * - `minutes`: others approve the minutes of this meeting. They are on the agenda of those by themselves.
 * - `ways`: somebody, or something, carries it out: see `Way`.
 */
export type Nature = 'documents' | 'advice' | 'people' | 'nothing' | 'work' | 'minutes' | 'ways'
export const natureOf = ({ item, motion }: Its, { body }: Pick<Meeting, 'body'>): Nature => {
  if (item.kind === 'amendment') return decidesAmendments(body) ? 'documents' : 'advice'
  // What another body asked about is that body's to decide.
  if (item.asks) return 'advice'
  if (item.kind === 'election' || effectOf(item)) return 'people'
  if (item.work) return 'work'
  if (item.year?.as === 'minutes') return 'minutes'
  if (item.minutesOf || motion?.kind === 'discharge-committee') return 'nothing'
  return 'ways'
}

/**
 * How it was voted on, with the numbers where it was counted. Null where nobody
 * wrote that down, or a count has no numbers: then no other app can be told of
 * it, and whoever keeps the minutes is asked.
 */
export const votedOn = (motion: Pick<HeldMotion, 'method' | 'for' | 'against' | 'abstained'> | null): { method: Method; inFavor?: number; against?: number; abstained?: number } | null => {
  if (!motion?.method) return null
  const { method, for: inFavor, against, abstained } = motion
  if (inFavor !== null && against !== null) return { method, inFavor, against, ...(abstained === null ? {} : { abstained }) }
  return isCounted(method) ? null : { method }
}

const sameName = (one: string, other: string) => one.toLowerCase() === other.toLowerCase()
export const blankCalled = ({ blanks }: Pick<Filled, 'blanks'>, name: string): Blank | undefined => blanks.find((one) => sameName(one.name, name))

/** What a blank is filled in with, as a service or a setting is given it. A person or a committee by what the other knows them by: null where nobody here knows that. */
export const givenBy = (is: Value): Given | null => {
  if ('words' in is) return is.words
  if ('money' in is) return is.money
  if ('date' in is) return is.date
  if ('number' in is) return is.number
  return 'person' in is ? is.account : (is.id ?? is.committee)
}
/** One value as it is by now: null while its blank is open. */
export const valueFrom = (from: From, filled: Filled | null, inWords: (is: Value) => string): GivenAs | null => {
  if (!('blank' in from)) return { is: from.is, says: from.says }
  const is = filled && blankCalled(filled, from.blank)?.is
  const given = is ? givenBy(is) : null
  return is && given !== null ? { is: given, says: inWords(is) } : null
}

/** What a decision has of its own to be found and shown by, and not only in words. */
export interface Worth {
  /** What it is about: the first thing in it that was said in words. */
  what: string | null
  amount: { money: number; currency: string } | null
  /** The day an event is on. */
  day: string | null
  /** The file that goes with it, by its id. */
  document: string | null
}
export const worthOf = (filled: Filled | null): Worth => {
  const all = filled?.blanks.flatMap(({ is }) => (is ? [is] : [])) ?? []
  const words = all.find((is) => 'words' in is)
  const money = all.find((is) => 'money' in is)
  const date = all.find((is) => 'date' in is)
  return { what: words?.words ?? null, amount: money ? { money: money.money, currency: money.currency } : null, day: date?.date ?? null, document: filled?.document?.file ?? null }
}

/**
 * Whether what was tied to it before the vote is still what was voted on. Another
 * amount in the same words is; `for-two` to say where the words around it are
 * others too; and words of the meeting's own can say anything else.
 */
export const isAsTied = ({ words, wordsFirst, wordsAdopted }: Pick<HeldMotion, 'words' | 'wordsFirst' | 'wordsAdopted'>, { filled }: Pick<Item, 'filled'>): boolean | 'for-two' =>
  filled ? (filled.isReworded ? 'for-two' : true) : wordsFirst === null || (wordsAdopted ?? words) === wordsFirst
