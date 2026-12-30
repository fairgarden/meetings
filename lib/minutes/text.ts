import type { Written, WrittenEntry } from './written.ts'

/** What was decided, in the order it was: each motion that stood by itself, and each election. */
export interface Decided {
  entry: WrittenEntry
  /** What was moved, or who stood. */
  says: string
  /** What became of it, where the words before don't say so. */
  end: string | null
}
export const decidedIn = ({ parts }: Pick<Written, 'parts'>): Decided[] =>
  parts.flatMap(({ entries }) =>
    entries.flatMap((entry) =>
      entry.said.flatMap(({ says, end }, nth) => {
        const said = entry.entry.said[nth]
        // One about another is part of what became of that.
        const isDecision = said.said === 'election' || (said.said === 'motion' && said.called !== null)
        const isWork = said.said === 'motion' && said.work !== undefined
        return isDecision && (end || isWork) ? [{ entry, says, end: end?.says ?? null }] : []
      })
    )
  )

/** All of them as text, a paragraph for each thing: what two drafts are compared by. No numbers, as one more of anything would change every one after it. */
export const asText = ({ opening, first, parts, left, closing }: Written): string => {
  const said = ({ says, end, more, list, rounds }: WrittenEntry['said'][number]) => [[says, end?.says, ...more].filter(Boolean).join(' '), ...list, ...rounds.map(({ name, lines, says: tellers }) => [`${name}:`, ...lines.map(({ name: who, votes }) => `${who} ${votes}.`), tellers].filter(Boolean).join(' '))]
  return [
    ...opening,
    ...first.flatMap(said),
    ...parts.flatMap(({ entries }) => entries.flatMap((entry) => [entry.title, ...entry.said.flatMap(said), ...(entry.summary?.split(/\n+/) ?? []), ...(entry.entry.report ? [entry.entry.report] : [])])),
    ...(left ? [left.says, ...left.titles] : []),
    ...closing,
  ]
    .map((one) => one.trim())
    .filter(Boolean)
    .join('\n\n')
}
