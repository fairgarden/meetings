/**
 * How many seconds a test file takes on GitHub, for those that take long: by
 * these they are dealt out to the parts that run at the same time (`dealt.ts`).
 * With a Postgres server some take longer. What is here is between the two then.
 * One that isn't here runs all the same, and counts as a short one. Where a file
 * takes longer on one of its days, that has a line of its own. The job that
 * comes after the parts (`check.ts`) says which of these has changed.
 */
export const SECONDS: Readonly<Record<string, number>> = {
  'after-meeting': 43,
  again: 16,
  anything: 60,
  approvals: 10,
  asked: 16,
  ballots: 17,
  'came-of-it': 21,
  'cant-wait': 13,
  'corrected-records': 16,
  'corrections-together': 87,
  'counts-or-not': 17,
  decisions: 65,
  'decisions, an afternoon in May': 110,
  deeds: 20,
  'delivered-policy': 18,
  emails: 11,
  'joined-since': 14,
  'live-rules': 97,
  meetings: 13,
  minutes: 24,
  needs: 23,
  notices: 19,
  'own-words': 10,
  places: 13,
  referrals: 33,
  'roll-call': 33,
  'says-what-it-takes': 10,
  'scheduled-notice': 17,
  'since-sent': 11,
  suggesting: 30,
  telling: 21,
  'told-again': 26,
  'what-is-seen': 21,
  'which-place': 14,
  'who-was-elected': 32,
  'worked-out': 37,
  'year-agenda': 10,
  'year-called-off': 64,
  'year-live': 12,
}
/** What any other file counts as. */
export const SHORT = 4

export const secondsOf = (file: string, day: string, seconds = SECONDS): number => seconds[`${file}, ${day}`] ?? seconds[file] ?? SHORT

/** Deal these out so that each part has about as much to do: the longest first, each to whoever has least by then. Every part comes to the same. */
export const deal = <T>(those: readonly T[], parts: number, { called, takes }: { called: (one: T) => string; takes: (one: T) => number }): T[][] => {
  const dealt = Array.from({ length: parts }, () => ({ takes: 0, has: [] as T[] }))
  const inOrder = [...those].sort((one, other) => takes(other) - takes(one) || (called(one) < called(other) ? -1 : 1))
  for (const one of inOrder) {
    const least = dealt.reduce((so, part) => (part.takes < so.takes ? part : so))
    least.has.push(one)
    least.takes += takes(one)
  }
  return dealt.map(({ has }) => has)
}
