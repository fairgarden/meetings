import type { ReactNode } from 'react'

/** Several things of one, with a dot between them. */
export const Dotted = ({ parts }: { parts: readonly ReactNode[] }) =>
  parts
    .filter((part) => part !== null && part !== undefined && part !== false)
    .map((part, place) => (
      <span key={place}>
        {place > 0 ? ' · ' : null}
        {part}
      </span>
    ))
