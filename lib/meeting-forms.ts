import { MEMBERSHIP } from './bodies.ts'
import { lineIn, linkIn, numberIn } from './form-fields.ts'
import { MEETING_KINDS, type MeetingKind } from './kinds.ts'
import type { Attendee } from './meetings.ts'
import { LONGEST, SHORTEST } from './scheduling.ts'

/** What somebody writes of a meeting, as the form for it posts it: when it is scheduled, and when it is changed. */

/** How many characters each box takes. */
export const MOST = { title: 120, purpose: 500, link: 2_000, name: 120, because: 500 }
const USUAL = 120

/** What kinds of meeting a body has. The annual one is the members'. */
export const kindsOf = (body: string): MeetingKind[] => MEETING_KINDS.filter((kind) => kind !== 'annual' || body === MEMBERSHIP)

export interface Said {
  title: string | null
  /** The address of a call; undefined where what was typed is none. */
  joinUrl: string | null | undefined
  lasts: number
}
export const saidIn = (form: FormData): Said => ({
  title: lineIn(form, 'title', MOST.title),
  joinUrl: linkIn(form, 'link'),
  lasts: Math.min(LONGEST, Math.max(SHORTEST, numberIn(form, 'lasts', LONGEST) || USUAL)),
})

const same = (one: string, other: string) => one.localeCompare(other, undefined, { sensitivity: 'base' }) === 0
/**
 * Whoever a name on the meeting's list is: null where the box was left empty.
 * `now` is who it is so far, who stays where nothing else was typed, and where
 * somebody else has the same name. Undefined where nobody there with an account
 * has that name, or several do.
 */
export const accountIn = (form: FormData, box: string, attendees: readonly Pick<Attendee, 'account' | 'name'>[], now: string | null): string | null | undefined => {
  const typed = lineIn(form, box, MOST.name)
  if (!typed) return null
  const found = attendees.filter(({ account, name }) => account !== null && name !== null && same(name, typed)).map(({ account }) => account!)
  if (now !== null && found.includes(now)) return now
  return found.length === 1 ? found[0] : undefined
}
