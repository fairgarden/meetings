import type { ComponentProps } from 'react'
import { SpecList } from '@fairgarden/design/data/spec-list'
import styles from './facts.module.css'

export { SpecListItem as Fact } from '@fairgarden/design/data/spec-list'

/** What there is to know, each by its label. What takes a sentence is said under it. */
export const Facts = (props: Omit<ComponentProps<typeof SpecList>, 'className'>) => <SpecList {...props} className={styles.facts} />
