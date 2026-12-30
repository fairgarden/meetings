import type { ReactNode } from 'react'
import { StatusGlyph, type Status } from '@fairgarden/design/utils/StatusGlyph'
import styles from './glyph.module.css'

/** How something is, in words, with its glyph before them. */
export const WithGlyph = ({ status, as: As = 'p', children }: { status: Status; as?: 'p' | 'span'; children: ReactNode }) => (
  <As className={styles.with}>
    <StatusGlyph status={status} />
    <span>{children}</span>
  </As>
)
