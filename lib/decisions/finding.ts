import { nameOfWho } from '../in-words.ts'
import type { LanguageTag } from '../languages.ts'
import { meetingsOver } from '../meetings.ts'
import { plain, wordsOf } from '../minutes/past.ts'
import type { Who } from '../rights.ts'
import type { Site } from '../site.ts'
import type { DecisionKind } from './kinds.ts'
import { decisionsIn, type Decision } from './reading.ts'
import { nameOfDoer } from './words.ts'

/** Everything that was decided at the meetings somebody may see, and one search over all of it. */

export interface Looked {
  /** Each of these words is somewhere in it. */
  find: string
  kind: DecisionKind | null
  /** Who decided it. */
  body: string | null
  /** The year it was decided in. */
  year: number | null
}
export const isLookedFor = ({ find, kind, body, year }: Looked): boolean => find !== '' || kind !== null || body !== null || year !== null

export interface Found {
  current: Decision[]
  archived: Decision[]
  /** How many more are archived than those. */
  more: number
  /** What there is to choose from, whatever was looked for. */
  bodies: { id: string; name: string }[]
  years: number[]
  /** Whether anything was ever decided. */
  isAny: boolean
}
const MOST_ARCHIVED = 100

const wordsIn = ({ title, reads, by, elected, ways }: Decision): string =>
  plain([title, reads, by, ...elected, ...ways.flatMap(({ does }) => (does.what === 'hand' && does.doer ? [nameOfDoer(does.doer)] : does.what === 'setting' ? [does.setting.title, does.setting.label] : does.what === 'service' ? [does.action.title] : does.what === 'draft' ? [does.title] : []))].filter(Boolean).join(' '))

const yearOf = ({ heldOn }: Decision) => Number(heldOn.slice(0, 4))

export const findDecisions = async (site: Site, who: Who, looked: Looked, locale: LanguageTag): Promise<Found> => {
  const over = await meetingsOver(site.tenant, who, 1000)
  const all = await decisionsIn(site, over, locale)
  const words = wordsOf(looked.find)
  const found = all.filter((one) => {
    if (looked.kind && one.kind !== looked.kind) return false
    if (looked.body && one.meeting.body !== looked.body) return false
    if (looked.year && yearOf(one) !== looked.year) return false
    if (words.length === 0) return true
    const its = wordsIn(one)
    return words.every((word) => its.includes(word))
  })
  const archived = found.filter((one) => one.archived !== null)
  const those = new Map(all.map(({ meeting }) => [meeting.body, meeting]))
  return {
    current: found.filter((one) => one.archived === null),
    archived: archived.slice(0, MOST_ARCHIVED),
    more: Math.max(0, archived.length - MOST_ARCHIVED),
    bodies: await Promise.all([...those].map(async ([id, { bodyName }]) => ({ id, name: await nameOfWho(id, bodyName, { locale }) }))),
    years: [...new Set(all.map(yearOf))].sort((one, other) => other - one),
    isAny: all.length > 0,
  }
}
