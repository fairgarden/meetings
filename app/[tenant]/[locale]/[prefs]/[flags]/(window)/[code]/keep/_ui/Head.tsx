import type { ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import styles from './keep.module.css'

/** What there is to do now, by its name: where somebody goes on from once a button they pressed is gone. */
export const Head = ({ over, title, children }: { over?: ReactNode; title: ReactNode; children?: ReactNode }) => (
  <header className={styles.head}>
    {over ? <p className={`${type.typeEyebrow} ${styles.muted}`}>{over}</p> : null}
    <h1 className={type.typeH2} tabIndex={-1}>
      {title}
    </h1>
    {children ? <p>{children}</p> : null}
  </header>
)
