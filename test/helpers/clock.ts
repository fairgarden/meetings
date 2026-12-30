/**
 * The day that a test is on, and where the computer is that it runs on. A
 * meeting is on a day in the garden's own time zone, and a test that goes by
 * today's would be another one each day it runs: those have days of their own,
 * and are on computers that have another day than the garden by then. The clock
 * runs on from there.
 */

export interface Moment {
  at: string
  /** Where the computer is: the garden is in New York. */
  zone: string
}

export const MOMENTS: Record<string, Moment> = {
  'an afternoon in May': { at: '2027-05-19T15:00:00Z', zone: 'America/New_York' },
  // Two days on it is another month and another year.
  'the night of December 30, on UTC': { at: '2026-12-30T05:05:00Z', zone: 'UTC' },
  // The next day by UTC, and the clocks go forward that night.
  'the evening of March 13, on UTC': { at: '2027-03-14T01:30:00Z', zone: 'UTC' },
  // November there, and the clocks go back a week later.
  'the last of October, in Auckland': { at: '2027-10-31T15:00:00Z', zone: 'Pacific/Auckland' },
}

const nth = Object.values(MOMENTS).findIndex(({ at }) => at === process.env.TEST_NOW)
/** For what doesn't go by the day, in a file that does: on the first of them, and on any day of your own. */
export const isOnce = nth <= 0
/** For what goes by a number: each number has one of those days, and all of them are on a day of your own. */
export const isOnThisDay = (number: number): boolean => nth < 0 || number % Object.keys(MOMENTS).length === nth

let ahead = 0
/** How many milliseconds ahead of its own clock this process is. */
export const aheadBy = (): number => ahead

/** Set the clock ahead, once. */
export const setAhead = (by: number): void => {
  if (!by || ahead) return
  ahead = by
  const Real = Date
  const now = () => Real.now() + by
  globalThis.Date = new Proxy(Real, {
    construct: (target, args, as) => Reflect.construct(target, args.length === 0 ? [now()] : args, as === globalThis.Date ? target : as),
    apply: () => new Real(now()).toString(),
    get: (target, key) => (key === 'now' ? now : Reflect.get(target, key)),
  })
}
