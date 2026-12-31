/**
 * How many seconds a test file takes on GitHub, for those that take long: by
 * these they are dealt out to the parts that run at the same time (`dealt.ts`).
 * One that isn't here runs all the same, and counts as a short one. Where a file
 * takes longer on one of its days, that has a line of its own. The job that
 * comes after the parts (`check.ts`) says which of these has changed.
 */
export const SECONDS: Readonly<Record<string, number>> = {
  'after-meeting': 46,
  again: 19,
  anything: 32,
  approvals: 15,
  asked: 16,
  ballots: 24,
  'came-of-it': 27,
  'cant-wait': 14,
  'corrected-records': 21,
  'corrections-together': 117,
  'counts-or-not': 18,
  decisions: 74,
  'decisions, an afternoon in May': 135,
  deeds: 28,
  'delivered-policy': 27,
  emails: 12,
  'joined-since': 16,
  'live-rules': 92,
  meetings: 15,
  minutes: 36,
  needs: 25,
  notices: 24,
  'own-words': 13,
  places: 16,
  'planning-rules': 11,
  referrals: 32,
  'roll-call': 34,
  'says-what-it-takes': 14,
  'scheduled-notice': 17,
  'since-sent': 21,
  suggesting: 41,
  telling: 23,
  'there-and-back': 10,
  'told-again': 32,
  'what-is-seen': 26,
  'what-it-takes': 14,
  'which-place': 16,
  'who-was-elected': 44,
  'worked-out': 42,
  'year-agenda': 10,
  'year-called-off': 45,
  'year-live': 11,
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
