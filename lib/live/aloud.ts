/**
 * What somebody says to change the words of a motion: only the words that go
 * and those that come, where that is short enough to say and to follow.
 */
export type SaidChange = { was: string; now: string; after: string } | null

/** That many words of either can be said in one go. */
const MOST_WORDS = 14
/** Enough of what stands before a place to find it by. */
const BEFORE = 4

const bare = (words: readonly string[]): string => words.join(' ').replace(/[.,;:]+$/, '')

/** Null where all of it is said better as it would be. */
export const saidChange = (was: string, now: string): SaidChange => {
  const [first, then] = [was, now].map((words) => words.trim().split(/\s+/).filter(Boolean))
  let start = 0
  while (start < first.length && start < then.length && first[start] === then[start]) start += 1
  let end = 0
  while (end < first.length - start && end < then.length - start && first[first.length - 1 - end] === then[then.length - 1 - end]) end += 1
  // Of "for the front bed, for up to" either "for" could be the one that goes: it is what belongs together that is said.
  const longer = first.length > then.length ? first : then
  while (Math.min(first.length, then.length) === start + end && start > 0 && !/[.,;:]$/.test(longer[longer.length - end - 1] ?? '.') && longer[start - 1] === longer[longer.length - end - 1]) [start, end] = [start - 1, end + 1]
  // The end of the sentence is no word of it: "in March." and "in March" are one.
  const [goes, comes] = [first.slice(start, first.length - end), then.slice(start, then.length - end)]
  if (goes.length > MOST_WORDS || comes.length > MOST_WORDS) return null
  const said = { was: bare(goes), now: bare(comes), after: bare(first.slice(Math.max(0, start - BEFORE), start)) }
  // "two" to "three" is said with what there are three of.
  if (said.was && said.now && goes.length === 1 && comes.length === 1 && end > 0) {
    const next = first[first.length - end]
    return { ...said, was: bare([...goes, next]), now: bare([...comes, next]) }
  }
  return (said.was || said.now) && (said.was || said.after) ? said : null
}
