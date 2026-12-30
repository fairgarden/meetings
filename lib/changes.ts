import type { ItemKind } from './kinds.ts'

/** What was changed about a meeting, as it is kept: `ui/ChangeWords.tsx` says each in words. */
export interface ChangeDetails {
  scheduled: Record<never, never>
  /** When or where it is, or what it is called: which of these. */
  changed: { which: ('time' | 'place' | 'link' | 'title' | 'purpose' | 'closes')[] }
  /** Somebody else runs it, or keeps its minutes. */
  handed: { part: 'chair' | 'secretary'; to: string }
  /** Somebody can come, or can't. */
  answered: { coming: boolean }
  'person-added': { name: string }
  'person-removed': { name: string }
  'item-added': ItsName
  'item-changed': ItsName
  /** A blank of its motion was filled in, or is open again: which, by their names. */
  'item-filled': ItsName & { which: string[] }
  'item-moved': ItsName
  'item-set-aside': ItsName
  'item-put-back': ItsName
  /** Of a draft: whoever is to approve it has, or has yet to for the words it has now. */
  'item-approved': ItsName
  'item-waits': ItsName
  'item-taken-back': ItsName
  /** The documents have it for this meeting, or have not any more. Nobody did that, so it is by nobody. */
  'year-brought': { titles: string[] }
  'year-gone': { titles: string[] }
  'section-added': { name: string }
  'section-renamed': { name: string }
  'section-moved': { name: string }
  'section-removed': { name: string }
  'file-added': { name: string }
  'file-described': { name: string }
  'file-removed': { name: string }
  /** Whoever books it asked there, and what came of that. */
  'place-asked': { place: string }
  'place-booked': { place: string }
  'place-refused': { place: string }
  'place-lost': { place: string }
  'place-picked': { place: string }
  /** They know there that nobody comes. */
  'place-told': { place: string }
  noticed: { to: number }
  /** The notice was given a time to go at, or another one, as an ISO time; or is not to go then. */
  'notice-scheduled': { at: string; to: number }
  'notice-moved': { at: string }
  'notice-taken-back': Record<never, never>
  /** Somebody who joined since was sent it as well. */
  'notice-besides': { to: number }
  corrected: { to: number }
  cancelled: Record<never, never>
  /** It was held: from when people came in until it was over. What was decided is on the page of each thing. */
  opened: Record<never, never>
  'called-to-order': Record<never, never>
  adjourned: Record<never, never>
  /** What was written down of it was not what happened, and is put right: about what, by its title, and what was wrong. */
  'record-corrected': { about: string | null; why: string }
  /** A draft of its minutes went to everybody. */
  'minutes-sent': { to: number }
}
/** What an item is called: by its title, or by what it is where it has none. */
interface ItsName {
  title: string | null
  kind: ItemKind
  reporter?: string | null
}
export type What = keyof ChangeDetails
export type Did = { [Of in What]: { what: Of; detail: ChangeDetails[Of] } }[What]
