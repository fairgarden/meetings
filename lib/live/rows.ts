import { isSame } from '../same.ts'

/** What is other between two rows, and between two who write in one box at once. */

/** The columns that are other in the second. */
export const changedIn = <Row extends object>(was: Row, is: Row): (keyof Row & string)[] => (Object.keys(is) as (keyof Row & string)[]).filter((name) => !isSame(was[name], is[name]))

/** The longest that two lists have in common, as pairs of where each is. */
const inCommon = (one: readonly string[], other: readonly string[]): [number, number][] => {
  const longest = Array.from({ length: one.length + 1 }, () => new Uint32Array(other.length + 1))
  for (let a = one.length - 1; a >= 0; a -= 1) for (let b = other.length - 1; b >= 0; b -= 1) longest[a][b] = one[a] === other[b] ? longest[a + 1][b + 1] + 1 : Math.max(longest[a + 1][b], longest[a][b + 1])
  const pairs: [number, number][] = []
  for (let a = 0, b = 0; a < one.length && b < other.length; ) {
    if (one[a] === other[b]) pairs.push([a++, b++])
    else if (longest[a + 1][b] >= longest[a][b + 1]) a += 1
    else b += 1
  }
  return pairs
}

/** Longer than anybody writes at a meeting: from then on the whole of both is kept, one after the other. */
const MOST_LINES = 2000

/**
 * A text that two people changed at once, from what both had: every line that
 * either of them wrote is in it, and only what one of them took out, and the
 * other left as it was, is not.
 */
export const merged = (from: string, mine: string, theirs: string): string => {
  if (mine === theirs || theirs === from) return mine
  if (mine === from) return theirs
  const [base, one, other] = [from, mine, theirs].map((text) => text.split('\n'))
  if (Math.max(base.length, one.length, other.length) > MOST_LINES) return `${theirs}\n${mine}`
  const [inOne, inOther] = [new Map(inCommon(base, one)), new Map(inCommon(base, other))]
  const lines: string[] = []
  let [at, a, b] = [0, 0, 0]
  while (at <= base.length) {
    // The next line that all three have: what is before that, somebody changed.
    let next = at
    while (next < base.length && !(inOne.has(next) && inOther.has(next))) next += 1
    const [toA, toB] = [inOne.get(next) ?? one.length, inOther.get(next) ?? other.length]
    const [was, ones, others] = [base.slice(at, next), one.slice(a, toA), other.slice(b, toB)]
    const [isMine, isTheirs] = [ones.join('\n') !== was.join('\n') || ones.length !== was.length, others.join('\n') !== was.join('\n') || others.length !== was.length]
    if (isMine && isTheirs && ones.join('\n') !== others.join('\n')) lines.push(...together(was, ones, others))
    else lines.push(...(isMine ? ones : others))
    if (next < base.length) lines.push(base[next])
    ;[at, a, b] = [next + 1, toA + 1, toB + 1]
  }
  return lines.join('\n')
}

/** Both of what two made of the same lines. Where one only went on writing in the line the other did too, that is there twice, and nothing is lost. */
const together = (was: readonly string[], ones: readonly string[], others: readonly string[]): string[] => {
  const added = others.filter((line) => !was.includes(line) && !ones.includes(line))
  return [...ones, ...added]
}
