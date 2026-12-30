import { Link as TextLink } from '@fairgarden/design/actions/link'
import type from '@fairgarden/design/utils/type.module.css'
import type { Part } from '@fairgarden/meetings/lib/in-words'
import { Link } from '@fairgarden/meetings/lib/link'
import type { PolicyOf } from '@fairgarden/meetings/lib/year/kinds'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import styles from './meeting.module.css'

/** "From “The garden’s year”": each of the documents that has it, where they can be read. */
export const FromPolicies = ({ policies, documents }: { policies: readonly PolicyOf[]; /** The address of the service that has them; without it, or on paper, there are only their names. */ documents: string | undefined }) =>
  policies.map(({ title, path }, nth) => {
    const named = <LocaleApp.FromPolicy policy={title} />
    return (
      <span key={path}>
        {nth > 0 ? ' ' : null}
        {documents ? <TextLink href={`${documents}${path}`}>{named}</TextLink> : named}
      </span>
    )
  })

/** The lines of one part. What was done at a meeting leads to its minutes, for whoever may read them. */
export const PartLines = ({ lines, minutes }: Pick<Part, 'lines'> & { minutes?: ReadonlyMap<string, string> }) => (
  <ul className={styles.lines}>
    {lines.map(({ id, says, meeting }) => {
      const to = meeting && minutes?.get(meeting)
      return <li key={id}>{to ? <TextLink render={<Link href={to} />}>{says}</TextLink> : says}</li>
    })}
  </ul>
)

/** One part with whose it is over its lines: a heading under that of what it is a part of. */
export const NamedPart = ({ part: { name, lines }, minutes, level: Level = 'h4' }: { part: Pick<Part, 'name' | 'lines'>; minutes?: ReadonlyMap<string, string>; level?: 'h4' | 'h5' | 'p' }) => (
  <div className={styles.part}>
    {name ? <Level className={`${type.typeLabel} ${styles.whose}`}>{name}</Level> : null}
    <PartLines lines={lines} minutes={minutes} />
  </div>
)
