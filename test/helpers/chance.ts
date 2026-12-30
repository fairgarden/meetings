/** What is left to chance, the same for the same number: what goes wrong once goes wrong again. */
export const chanceOf = (seed: number) => {
  let state = seed * 2654435761
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  const below = (many: number) => Math.floor(next() * many)
  const one = <Of>(those: readonly Of[]): Of | undefined => those[below(those.length)]
  /** As many of them as that, in an order of their own. */
  const some = <Of>(those: readonly Of[], many = those.length): Of[] => {
    const left = [...those]
    return Array.from({ length: Math.min(many, left.length) }, () => left.splice(below(left.length), 1)[0])
  }
  return { below, is: (part: number) => next() < part, one, some }
}
export type Chance = ReturnType<typeof chanceOf>
