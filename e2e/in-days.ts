const DAY_MS = 24 * 60 * 60 * 1000

/** A day that many from now, where the garden is. */
export const inDays = (days: number) => new Date(Date.now() + days * DAY_MS).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
