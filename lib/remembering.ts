interface Kept<Its> {
  at: number
  its: Its
}
/** What was worked out a moment ago, for everybody else who asks for the same. */
export const remembering = <Its>(forMs: number, most: number) => {
  const kept = new Map<string, Kept<Promise<Its>>>()
  return (name: string, make: () => Promise<Its>): Promise<Its> => {
    const now = Date.now()
    const found = kept.get(name)
    if (found && now - found.at < forMs) return found.its
    const its = make()
    kept.delete(name)
    kept.set(name, { at: now, its })
    if (kept.size > most) kept.delete(kept.keys().next().value!)
    // What went wrong is tried again by the next one.
    its.catch(() => kept.get(name)?.its === its && kept.delete(name))
    return its
  }
}
