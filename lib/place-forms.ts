import { isBodyRef } from './bodies.ts'
import { lineIn, numberIn, oneOf, wordsIn } from './form-fields.ts'
import type { Wrong } from './item-forms.ts'
import { PLACE_USES, RESTROOMS, WHEELCHAIR, type Opener, type PlaceUse } from './kinds.ts'
import type { Learned } from './booking.ts'
import { accountIn, MOST as MOST_OF_MEETING } from './meeting-forms.ts'
import type { PlaceSaid, Where } from './placing.ts'

/** What somebody writes of a place, as a form posts it: on the list, where a meeting is scheduled, and as it is booked. */

/** How many characters each box takes. */
export const MOST = { name: 120, address: 200, door: 500, restroomNote: 200, contact: 120, phone: 60, email: 254, note: 2_000, toKnow: 500 }
/** More than any place holds. */
const FULLEST = 100_000

/** Nothing said of it, for the boxes a form leaves out. */
export const UNSAID: PlaceSaid = { name: '', address: null, door: null, wheelchair: 'unknown', restroom: 'unknown', restroomNote: null, ours: false, holds: null, usedFor: [], openers: [], contactName: null, contactPhone: null, contactEmail: null, note: null }

/** As an address on a sign is, in one line: what comes on lines of their own is told apart by commas. */
const inOneLine = (form: FormData, name: string, most: number) => wordsIn(form, name, most)?.replace(/,?\s*\n+\s*/g, ', ') ?? null
/** Enough to know that it can be written to. Undefined where it can't. */
const emailIn = (form: FormData, name: string): string | null | undefined => {
  const line = lineIn(form, name, MOST.email)
  return line === null ? null : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line) ? line : undefined
}

/** The answer to what a place is for, and to who opens it, that has boxes of its own: only some, and only these. */
export const ONLY = 'only'
export const COMMITTEES = 'committees' satisfies PlaceUse
const isUse = (value: unknown): value is PlaceUse => PLACE_USES.some((use) => use === value) || (typeof value === 'string' && value.startsWith('committee:') && isBodyRef(value))
/** Which meetings it is for. Undefined where it is only for some, and none is ticked. */
const usedForIn = (form: FormData): PlaceUse[] | undefined => {
  if (form.get('for') !== ONLY) return []
  const uses = [...new Set(form.getAll('use').filter(isUse))]
  if (uses.length === 0) return undefined
  return uses.includes(COMMITTEES) ? uses.filter((use) => !use.startsWith('committee:')) : uses
}

/** The boxes for somebody who can open it and isn't ticked: as many as there are. */
export const OPENER_BOXES = ['opener-1', 'opener-2'] as const
/** Who can open it: those who are ticked, and those whose name is typed in. `members` is everybody it could be, and undefined where that could not be asked. */
const openersIn = (form: FormData, now: readonly Opener[], members: readonly Opener[] | undefined): { openers: Opener[] } | { wrong: Wrong } => {
  if (form.get('opens') !== ONLY) return { openers: [] }
  const ticked = form.getAll('opener')
  const openers = now.filter(({ account }) => ticked.includes(account)).map((one) => members?.find(({ account }) => account === one.account) ?? one)
  const wrong: Wrong = {}
  for (const box of OPENER_BOXES) {
    if (lineIn(form, box, MOST_OF_MEETING.name) === null) continue
    const account = accountIn(form, box, members ?? now, null)
    const found = [...(members ?? []), ...now].find((one) => one.account === account)
    if (!found) wrong[box] = members ? 'not-a-member' : 'members-not-asked'
    else if (!openers.some((one) => one.account === account)) openers.push(found)
  }
  if (Object.keys(wrong).length > 0) return { wrong }
  return openers.length > 0 ? { openers: openers.map(({ account, name }) => ({ account, name })) } : { wrong: { [OPENER_BOXES[0]]: 'needs-opener' } }
}

/** All there is to say of one, from the form that has a box for each. `now` is who can open it so far. */
export const placeSaidIn = (form: FormData, now: readonly Opener[], members: readonly Opener[] | undefined): { said: PlaceSaid } | { wrong: Wrong } => {
  const [name, holds, contactEmail] = [lineIn(form, 'name', MOST.name), numberIn(form, 'holds', FULLEST), emailIn(form, 'contact-email')]
  const [usedFor, opens] = [usedForIn(form), openersIn(form, now, members)]
  if (!name || holds === undefined || contactEmail === undefined || usedFor === undefined || 'wrong' in opens) {
    return {
      wrong: {
        ...(name ? {} : { name: 'needs-name' }),
        ...(usedFor === undefined ? { use: 'needs-use' } : {}),
        ...('wrong' in opens ? opens.wrong : {}),
        ...(holds === undefined ? { holds: 'not-a-number' } : {}),
        ...(contactEmail === undefined ? { 'contact-email': 'not-an-email' } : {}),
      },
    }
  }
  return {
    said: {
      name,
      address: inOneLine(form, 'address', MOST.address),
      door: wordsIn(form, 'door', MOST.door),
      wheelchair: oneOf(form, 'wheelchair', WHEELCHAIR) ?? 'unknown',
      restroom: oneOf(form, 'restroom', RESTROOMS) ?? 'unknown',
      restroomNote: lineIn(form, 'restroom-note', MOST.restroomNote),
      ours: form.has('ours'),
      holds,
      usedFor,
      openers: opens.openers,
      contactName: lineIn(form, 'contact-name', MOST.contact),
      contactPhone: lineIn(form, 'contact-phone', MOST.phone),
      contactEmail,
      note: wordsIn(form, 'note', MOST.note),
    },
  }
}

/** The answers there are besides the places themselves. */
export const SOMEWHERE_ELSE = 'other'
export const ONLY_A_CALL = 'call'

/** One typed in where the list doesn't have it: nothing but what everybody needs to come there. Undefined where nothing was typed. */
export const anotherIn = (form: FormData): { said: PlaceSaid; isListed: boolean } | undefined => {
  const [name, address] = [lineIn(form, 'place-name', MOST.name), inOneLine(form, 'place-address', MOST.address)]
  if (!name && !address) return undefined
  const is = form.getAll('place-is')
  // Somebody's porch may have nothing but an address.
  return { said: { ...UNSAID, name: name ?? address!, address: name ? address : null, ours: is.includes('ours') }, isListed: is.includes('listed') }
}

/** Where a meeting is, as it is scheduled or changed. *Somewhere else* with nothing typed is that nobody knows yet. */
export const whereIn = (form: FormData): Where => {
  const where = lineIn(form, 'where', 40) ?? SOMEWHERE_ELSE
  if (where === ONLY_A_CALL) return { at: 'call' }
  if (where !== SOMEWHERE_ELSE) return { at: 'place', id: where }
  const another = anotherIn(form)
  return another ? { at: 'new', ...another } : { at: 'sought' }
}

/** What somebody found out on the phone, of what was not known. A question that was left as it was changes nothing. */
export const learnedIn = (form: FormData): Learned => {
  const [wheelchair, restroom, restroomNote] = [oneOf(form, 'wheelchair', WHEELCHAIR), oneOf(form, 'restroom', RESTROOMS), lineIn(form, 'restroom-note', MOST.restroomNote)]
  return { ...(wheelchair && wheelchair !== 'unknown' ? { wheelchair } : {}), ...(restroom && restroom !== 'unknown' ? { restroom } : {}), ...(restroomNote ? { restroomNote } : {}) }
}
