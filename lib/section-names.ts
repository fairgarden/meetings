import { inLine, inSections, type Placed } from './agenda-order.ts'
import type { ItemKind } from './kinds.ts'

/**
 * What a section of an agenda is for, by its name, as an organization's
 * documents call them in English: "Approval of the minutes", "Committee
 * reports", "Unfinished business", "New business". What has no section by its
 * name goes to the end, or stays where it was.
 */
export const SECTION = {
  minutes: /\bminutes\b/i,
  reports: /\breports?\b/i,
  unfinished: /\b(?:unfinished|old|existing|continuing|postponed)\b/i,
  new: /\bnew\b/i,
} as const

/** The section for what was not finished at the last one, if there is one. */
export const unfinishedOf = <Section extends { name: string }>(sections: readonly Section[]): Section | undefined => sections.find(({ name }) => SECTION.unfinished.test(name))

const WHERE: Record<ItemKind, keyof typeof SECTION> = { minutes: 'minutes', report: 'reports', motion: 'new', amendment: 'new', election: 'new' }

/** What takes a minute is for the end: what goes to committees, and who approves the minutes. */
export interface OnLine extends Placed {
  isLast?: boolean
}
/** After which one something new goes in a section, which is before whatever is there for the end. */
export const endIn = (section: string, sections: readonly Placed[], items: readonly OnLine[]): string => inSections(sections, items).find((part) => part.section?.id === section)?.items.findLast(({ isLast }) => !isLast)?.id ?? section
/** After what something new goes, by its kind: the last there is in the section for it. Undefined where that is the end. */
export const placeFor = (kind: ItemKind, sections: readonly (Placed & { name: string })[], items: readonly OnLine[]): string | undefined => {
  const its = inLine(sections).find(({ name }) => SECTION[WHERE[kind]].test(name))
  return its && endIn(its.id, sections, items)
}
