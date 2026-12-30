import type { ReactNode } from 'react'
import { MotionTally, MotionTallyRow } from '@fairgarden/design/content/motion'
import type { Status } from '@fairgarden/design/utils/StatusGlyph'
import type from '@fairgarden/design/utils/type.module.css'
import type { EndAs, Paragraph } from '@fairgarden/meetings/lib/minutes/written'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import styles from './said.module.css'

const GLYPH: Record<EndAs, Status> = { done: 'success', not: 'danger', open: 'info' }

/** One thing that was done at a meeting, and what became of it: as the minutes have it. */
export function Said({ said: { says, end, more, list, rounds }, children }: { said: Paragraph; children?: ReactNode }) {
  const rest = more.join(' ')
  return (
    <div className={styles.said}>
      <p>{says}</p>
      {end ? (
        <WithGlyph status={GLYPH[end.as]}>
          {end.says} {rest}
        </WithGlyph>
      ) : rest ? (
        <p>{rest}</p>
      ) : null}
      {list.length > 0 ? (
        <ul className={styles.list}>
          {list.map((one, nth) => (
            <li key={nth}>{one}</li>
          ))}
        </ul>
      ) : null}
      {rounds.map(({ name, lines, says: tellers }, nth) => (
        <div key={nth} className={styles.said}>
          <p className={type.typeFieldLabel}>{name}</p>
          <MotionTally threshold={tellers || undefined}>
            {lines.map((line) => (
              <MotionTallyRow key={line.name} label={line.name} count={line.votes} />
            ))}
          </MotionTally>
        </div>
      ))}
      {children}
    </div>
  )
}
