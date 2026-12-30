const DAY_MS = 24 * 60 * 60 * 1000
const GARDEN = 'America/New_York'

/** A day that many from today by the calendar, where the garden is: not so many times 24 hours, which is another one where the clocks change in between. */
export const inDays = (days: number) => new Date(Date.parse(`${new Date().toLocaleDateString('en-CA', { timeZone: GARDEN })}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)

/** For how long a test that goes by today has to have the day to itself, at the most. */
const LASTS_MS = 3 * 60 * 1000
/** How long it is until such a test can begin: right before midnight there, until that is over. */
export const untilItsDay = (now = new Date()): number => {
  const [hours, minutes, seconds] = now.toLocaleTimeString('en-GB', { timeZone: GARDEN }).split(':').map(Number)
  const left = DAY_MS - ((hours * 60 + minutes) * 60 + seconds) * 1000
  return left < LASTS_MS ? left + 1000 : 0
}
