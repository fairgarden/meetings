import { BOARD, EXECUTIVE, isSameBody, MEMBERSHIP } from './bodies.ts'
import type { Attendance, MeetingKind, Opener, PlaceUse, Said } from './kinds.ts'

/**
 * Whether a meeting can be at a place: some are only for the annual meeting,
 * and some can only be opened by one member, who then has to be coming. Every
 * list of places goes by this, and so does whatever is done with one.
 */

export type Usable =
  | 'yes'
  /** Nobody could be asked who is invited: that rules nothing out, and is looked at again before it is booked. */
  | 'not-checked'
  | 'not-for-this'
  | 'nobody-to-open-it'
export type WhyNot = Exclude<Usable, 'yes' | 'not-checked'>
export const canBe = (is: Usable): is is 'yes' | 'not-checked' => is === 'yes' || is === 'not-checked'

/** Somebody on the list of a meeting. */
export interface Invitee {
  account: string | null
  status: Attendance
  said: Said | null
  onBody: boolean | null
}
export interface Invited {
  people: readonly Invitee[]
  /** Whether the members service has said who that is: without that there are others. */
  isKnown: boolean
}

/** Who will be invited to a meeting that is not scheduled yet: whoever is on the body, and until that could be asked, whoever schedules it alone. */
export const toInvite = (roster: { people: readonly { account: string }[] } | undefined, sub: string): Invited => ({
  people: (roster?.people ?? [{ account: sub }]).map(({ account }) => ({ account, status: 'expected', said: null, onBody: true })),
  isKnown: roster !== undefined,
})

/** What of a place it goes by. */
export interface Its {
  usedFor: readonly PlaceUse[]
  openers: readonly Opener[]
}
type Meets = { kind: MeetingKind; body: string }

/** What a place has to be for, to be for a meeting: any one of these will do. */
const usesOf = ({ kind, body }: Meets): PlaceUse[] => [
  ...(kind === 'special' ? (['special'] as const) : []),
  ...(body === BOARD ? (['board'] as const) : body === EXECUTIVE ? (['executive'] as const) : body !== MEMBERSHIP ? (['committees'] as const) : kind === 'annual' ? (['annual'] as const) : kind === 'regular' ? (['general'] as const) : []),
]
export const isFor = ({ usedFor }: Pick<Its, 'usedFor'>, meeting: Meets): boolean => {
  const uses = usesOf(meeting)
  return usedFor.length === 0 || usedFor.some((use) => uses.includes(use) || isSameBody(use, meeting.body))
}

/** Whoever has not answered may well come. Somebody who is on the body no more doesn't, though what they said stays on the list. */
const isComing = ({ status, said, onBody }: Invitee): boolean => said !== 'cannot' && status !== 'excused' && onBody !== false

const found = ({ account }: Opener, { people }: Invited) => people.find((one) => one.account === account)

/** Whether somebody who can open it is coming. */
export const canOpen = ({ openers }: Pick<Its, 'openers'>, invited: Invited): Exclude<Usable, 'not-for-this'> => {
  if (openers.length === 0) return 'yes'
  const those = openers.map((one) => found(one, invited))
  if (those.some((one) => one !== undefined && isComing(one))) return 'yes'
  return invited.isKnown || those.every((one) => one !== undefined) ? 'nobody-to-open-it' : 'not-checked'
}

export const usable = (place: Its, meeting: Meets, invited: Invited): Usable => (isFor(place, meeting) ? canOpen(place, invited) : 'not-for-this')

/** Why somebody who can open it isn't coming, for whoever may know who that is. */
export const whyNotComing = (opener: Opener, invited: Invited): 'not-invited' | 'cannot' | 'left' => {
  const one = found(opener, invited)
  return one === undefined ? 'not-invited' : one.onBody === false ? 'left' : 'cannot'
}

/** Whether somebody can open it who is coming, or may; and whether nobody else can. */
export const opensIt = ({ openers }: Pick<Its, 'openers'>, sub: string, invited: Invited): { alone: boolean } | undefined => {
  const own = openers.find(({ account }) => account === sub)
  const mine = own && found(own, invited)
  return mine && isComing(mine) ? { alone: openers.length === 1 } : undefined
}
