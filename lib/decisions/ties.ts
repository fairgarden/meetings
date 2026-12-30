import { followed, type Blank, type Filled } from '../blanks.ts'
import type { From, ServiceAction, Setting, Tie } from './kinds.ts'

/** What is to come of a motion once it is adopted, as lists of it are put together. */

/** Of an item, or of a motion: what somebody said of it alone, and else what its template has. */
export const tiesOf = ({ changes, filled }: { changes?: readonly Tie[] | null; filled?: Pick<Filled, 'changes'> | null }): readonly Tie[] => changes ?? filled?.changes ?? []

type Chooses = { what: 'setting'; setting: Pick<Setting, 'name'> } | { what: 'service'; action: Pick<ServiceAction, 'service' | 'id'> } | { what: 'draft'; draft: string } | { what: Exclude<Tie['what'], 'setting' | 'service' | 'draft'> }
/** What tells one from another. */
export const keyOf = (tie: Chooses): string => (tie.what === 'setting' ? `setting/${tie.setting.name}` : tie.what === 'service' ? `service/${tie.action.service}/${tie.action.id}` : tie.what === 'draft' ? `draft/${tie.draft}` : tie.what)
/** The address of the page it is chosen on, after the one it is for. */
export const addressOf = (tie: Chooses): string => (tie.what === 'draft' ? 'draft' : keyOf(tie).split('/').map(encodeURIComponent).join('/'))
/** With one more, or with one in the place of the same with something else in it. */
export const withTie = (ties: readonly Tie[], tie: Tie): Tie[] => (ties.some((one) => keyOf(one) === keyOf(tie)) ? ties.map((one) => (keyOf(one) === keyOf(tie) ? tie : one)) : [...ties, tie])
export const withoutTie = (ties: readonly Tie[], key: string): Tie[] => ties.filter((one) => keyOf(one) !== key)
/** Whether everybody has to have been sent the exact words of what is tied, as of the bylaws. */
export const isOfBylaws = (ties: readonly Tie[] | null | undefined): boolean => (ties ?? []).some((tie) => (tie.what === 'setting' && (tie.setting.bylaws || tie.setting.wordForWord === true)) || (tie.what === 'draft' && tie.bylaws === true))

/** The same ties once the blanks they go by are called something else. What went by one that is gone has to be chosen again: a setting has nothing left then, and what a service does has the rest. Without its day neither is left, as it would begin too early. */
export const withBlanks = (ties: readonly Tie[], was: readonly Pick<Blank, 'name'>[], names: readonly string[]): Tie[] => {
  const by = new Map(followed(names, was).flatMap((one, nth) => (one ? [[one.name.toLowerCase(), names[nth]]] : [])))
  const follow = (from: From): From | undefined => {
    if (!('blank' in from)) return from
    const name = by.get(from.blank.toLowerCase())
    return name === undefined ? undefined : { blank: name }
  }
  return ties.flatMap((tie): Tie[] => {
    if (tie.what !== 'setting' && tie.what !== 'service') return [tie]
    const begins = tie.begins && follow(tie.begins)
    if (tie.begins && !begins) return []
    const beginning = begins ? { begins } : {}
    if (tie.what === 'service') return [{ ...tie, ...beginning, values: Object.fromEntries(Object.entries(tie.values).flatMap(([name, from]) => (follow(from) ? [[name, follow(from)!]] : []))) }]
    const value = follow(tie.value)
    return value ? [{ ...tie, ...beginning, value }] : []
  })
}
