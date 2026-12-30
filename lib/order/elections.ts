/**
 * How somebody is elected, as Robert's Rules has it and in our own words: who
 * has it, who is voted on again, and when nobody has to vote at all. Free of
 * the database and of any page. What an organization's documents say instead is
 * in the `Way` it is given.
 */

/** Where nobody has it: everybody stays on the ballot, the two with the most do, or the most votes win and only a tie is voted on again. */
export const RUNOFFS = ['everyone', 'two-most', 'tied'] as const
export type Runoff = (typeof RUNOFFS)[number]

export interface Way {
  /** Whether a nomination needs a second. */
  seconded: boolean
  runoff: Runoff
  /** Whoever stands alone is elected without a vote. */
  declared: boolean
  method: 'ballot' | 'hands'
  /** They take office as the meeting is over, or as soon as they are elected. */
  begins: 'close' | 'once'
}

/** The way of the book, with what the documents say in its place. A ballot that they ask for is held for one person too, unless they say otherwise. */
export const wayOf = (said: Partial<Way> = {}): Way => ({
  seconded: said.seconded ?? false,
  runoff: said.runoff ?? 'everyone',
  declared: said.declared ?? said.method !== 'ballot',
  method: said.method ?? 'ballot',
  begins: said.begins ?? 'once',
})

/** More than half of the ballots cast. One that is blank isn't cast; one that counts for nobody is. */
export const neededToElect = (cast: number): number => Math.floor(cast / 2) + 1

/** Whether the chair can say who is elected with nobody voting: as many stand as there are seats, or fewer. */
export const canDeclare = (standing: number, seats: number, { declared }: Pick<Way, 'declared'>): boolean => declared && standing > 0 && standing <= seats

export interface Tally {
  id: string
  votes: number
  /** They may not serve: a vote for them counts for nobody, and in how many it takes. */
  isOut?: boolean
}
export interface Result {
  /** How many votes it took. With `tied` that is one more than anybody else has. */
  needed: number
  /** The most votes first. */
  elected: string[]
  /** How many seats nobody has yet. */
  left: number
  /** Who is voted on for those. */
  again: string[]
}

/** Those with the most of them, and whoever has as many as the last of those. */
const most = (ranked: readonly Tally[], many: number): readonly Tally[] => {
  const last = ranked[many - 1]
  return last ? ranked.filter(({ votes }) => votes >= last.votes) : ranked
}

/** What a count comes to. `cast` is how many ballots had something on them; `enough` is what the documents say of somebody having so many, where they do. */
export const comesTo = (tally: readonly Tally[], cast: number, { seats, runoff, enough = {} }: { seats: number; enough?: Readonly<Record<string, boolean>> } & Pick<Way, 'runoff'>): Result => {
  const needed = neededToElect(cast)
  const ranked = tally.filter(({ isOut }) => !isOut).sort((one, other) => other.votes - one.votes)
  const through = ranked.filter(({ id, votes }) => votes > 0 && (enough[id] ?? (runoff === 'tied' || votes >= needed)))
  const last = through[seats - 1]
  // Where the last seat is a tie, nobody of those has it.
  const isTied = last !== undefined && through[seats]?.votes === last.votes
  const elected = (isTied ? through.filter(({ votes }) => votes > last.votes) : through.slice(0, seats)).map(({ id }) => id)
  const left = seats - elected.length
  const rest = ranked.filter(({ id }) => !elected.includes(id))
  const again = left === 0 ? [] : runoff === 'everyone' ? rest : runoff === 'tied' ? (isTied ? rest.filter(({ votes }) => votes === last.votes) : rest) : most(rest, left + 1)
  // In the order they were on the ballot: nobody is before anybody else for having more votes.
  return { needed, elected, left, again: tally.filter(({ id }) => again.some((one) => one.id === id)).map(({ id }) => id) }
}

/** What tellers write down of the ballots in the box. */
export interface Told {
  /** All of them. */
  ballots: number
  blank: number
  /** Those that can't be read, or have too many names on them. */
  notCounted: number
  /** For each name. */
  votes: readonly number[]
  seats: number
}
/** What is wrong with that, if it doesn't add up: more or fewer votes than there were ballots for. */
export const addsUp = ({ ballots, blank, notCounted, votes, seats }: Told): 'too-many' | 'too-few' | undefined => {
  const named = ballots - blank - notCounted
  const all = votes.reduce((sum, one) => sum + one, 0)
  if (named < 0 || all > named * seats || votes.some((one) => one > named)) return 'too-many'
  return all < named ? 'too-few' : undefined
}
