import { inLine, inSections, type Placed } from '../agenda-order.ts'
import type { ItemKind, ItemState, Outcome } from '../kinds.ts'
import type { Step } from './kinds.ts'

/** The steps of a meeting, worked out from its agenda. Free of what only a server has. */

type ItsItem = Placed & { kind: ItemKind; state: ItemState; outcome?: Outcome | null }

/** Every step there is, in order. A section is one by itself, but for one with nothing in it, or with nothing but minutes, which say themselves what they are. */
export const stepsOf = ({ sections, items, hasNext = false }: { sections: readonly Placed[]; items: readonly ItsItem[]; /** The next meeting is on the screen as well, before this one is over. */ hasNext?: boolean }): Step[] => [
  'welcome',
  'order',
  'agenda',
  'roll',
  ...inSections(
    sections,
    items.filter(({ state }) => state === 'on')
  ).flatMap(({ section, items: own }): Step[] => [
    ...(section && own.some(({ kind }) => kind !== 'minutes') ? [`section:${section.id}` as const] : []),
    ...own.map(({ id }) => `item:${id}` as const),
  ]),
  ...(hasNext ? (['next'] as const) : []),
  'adjourn',
]

/** Which item, or which section, a step is about. */
export const itemOf = (step: string | null): string | null => (step?.startsWith('item:') ? step.slice(5) : null)
export const sectionOf = (step: string | null): string | null => (step?.startsWith('section:') ? step.slice(8) : null)

/** The one after a step, and the one before it: undefined at either end. */
export const besideIn = (steps: readonly Step[], step: string | null): { before?: Step; after?: Step } => {
  const at = steps.indexOf(step as Step)
  return at < 0 ? {} : { before: steps[at - 1], after: steps[at + 1] }
}

/** What the meeting has gone on past with nothing decided about it, by its ids. */
export const passedOver = ({ meeting: { step }, sections, items }: { meeting: { step: string | null }; sections: readonly Placed[]; items: readonly ItsItem[] }): ReadonlySet<string> => {
  const steps = stepsOf({ sections, items, hasNext: true })
  const before = new Set<string | null>(steps.slice(0, Math.max(0, steps.indexOf(step as Step))).map(itemOf))
  return new Set(items.filter(({ id, state, outcome }) => state === 'on' && outcome === null && before.has(id)).map(({ id }) => id))
}

/** The section that something on the agenda is in, or that has just begun. */
export const sectionAt = <Section extends Placed>(sections: readonly Section[], items: readonly Placed[], step: string | null): Section | undefined => {
  const own = sectionOf(step)
  if (own) return sections.find(({ id }) => id === own)
  const item = items.find(({ id }) => id === itemOf(step))
  return item && inLine(sections).findLast(({ position }) => position <= item.position)
}
