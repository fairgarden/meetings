import type { ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import type { Large } from '@fairgarden/meetings/lib/live/screen-pages'
import styles from './shown.module.css'

/** The words on the screen, at the sizes that the design system has for one thing said by itself. */

const SIZE: Record<Large | 'text', string> = { xl: type.typeDisplayXl, l: type.typeDisplay, m: type.typeH2, s: type.typeItemhead, text: type.typeLead }

/** The one thing that is said now. */
export function Say({ size, as: As = 'h1', isLine = false, children }: { size: Large | 'text'; as?: 'h1' | 'p'; /** Over something larger, and no higher than it has to be. */ isLine?: boolean; children: ReactNode }) {
  return <As className={`${SIZE[size]} ${size === 'text' || isLine ? styles.text : styles.say}`}>{children}</As>
}
export const Over = ({ as: As = 'p', children }: { /** A heading, where nothing larger is under it. */ as?: 'h1' | 'p'; children: ReactNode }) => <As className={`${type.typeKicker} ${styles.muted}`}>{children}</As>
export const Lead = ({ children, muted = false }: { children: ReactNode; muted?: boolean }) => <p className={muted ? `${type.typeLead} ${styles.muted}` : type.typeLead}>{children}</p>
