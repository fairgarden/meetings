import type { ComponentProps, ReactNode } from 'react'
import { IndexRowsList, IndexRowTitleLink } from '@fairgarden/design/content/index-rows'
import { Link } from '@fairgarden/meetings/lib/link'
import styles from './rows.module.css'

/** The rows of a list, with a rule between two and none under the last: what comes after it has one of its own. */
export function RowsList({ children }: { children: ReactNode }) {
  return <IndexRowsList className={styles.rows}>{children}</IndexRowsList>
}

/** The title of a row that opens something, wherever on the row it is pressed. `away` is a page of another service, by its whole address. */
export function RowLink({ children, ...to }: { children: ReactNode } & ({ href: ComponentProps<typeof Link>['href']; away?: never } | { away: string; href?: never })) {
  return (
    <IndexRowTitleLink className={styles.opens} render={to.away === undefined ? <Link href={to.href} /> : <a href={to.away} />}>
      {children}
    </IndexRowTitleLink>
  )
}
