import type { Named } from '../kinds.ts'

/**
 * What a meeting decided about who does what, as another service is told of it:
 * the id service of a position, the members service of a committee. Whoever it
 * is about is there with the name the meeting had for them, for a page to say
 * it in words: that goes to nobody. An `account` that is null is somebody who
 * is known here only by name, and has none to give anything to.
 */

export interface Somebody {
  account: string | null
  name: string
}
export interface TakesOffice extends Somebody {
  how: 'elected' | 'filled'
  /** Days, in the organization's own time zone. */
  from: string
  until: string | null
}
export interface LeavesOffice extends Somebody {
  how: 'term-over' | 'resigned' | 'removed'
}

export type ToldSpec =
  | { what: 'position'; position: Named; takesOffice: TakesOffice[]; leavesOffice: LeavesOffice[]; /** Whoever had it as it was told first, where that is not everybody who leaves it: whom it ends for if somebody else has it after all. That service is not told of them. */ hadIt?: LeavesOffice[] }
  | { what: 'committee'; /** Without an `id` where it is a new one. */ committee: { id?: string; name: string }; created: boolean; joined: Somebody[]; left: Somebody[] }

/** Whom nobody can give anything to by an account: they are asked to have one. */
export const withoutAccount = (spec: ToldSpec): Somebody[] => (spec.what === 'position' ? [...spec.takesOffice, ...spec.leavesOffice] : [...spec.joined, ...spec.left]).filter(({ account }) => account === null)
/** Whether there is somebody to give it to by now. Where whoever was elected has no account, whoever had it goes on: nobody follows them there yet. */
export const isReady = (spec: ToldSpec): boolean => withoutAccount(spec).length === 0 || (spec.what === 'position' ? spec.takesOffice : spec.joined).some(({ account }) => account !== null)
/** Whether there is anybody or anything to tell of. */
export const isNothing = (spec: ToldSpec): boolean => (spec.what === 'position' ? spec.takesOffice.length + spec.leavesOffice.length === 0 : !spec.created && spec.joined.length + spec.left.length === 0)
