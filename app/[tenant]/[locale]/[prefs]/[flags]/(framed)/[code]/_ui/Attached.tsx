import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Icon } from '@fairgarden/design/foundations/icon'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import type { Attached } from '@fairgarden/meetings/lib/attached'
import { href, type Place } from '@fairgarden/meetings/lib/href'
import { Link } from '@fairgarden/meetings/lib/link'
import styles from './meeting.module.css'

/** What an item has with it, each by its name, and a link that opens it: "Attached: Budget 2027.pdf, 3 photos". */
export function AttachedList({ attached: { list }, place, onPaper = false }: { attached: Attached; place: Place; /** With nothing to press. */ onPaper?: boolean }) {
  return (
    <>
      <span className={styles.together}>
        <Icon name="attach_file" /> <LocaleApp.LabelAttached />:
      </span>{' '}
      {list.map(({ name, after, to, isFile }) => (
        <span key={to + name}>
          {after}
          {onPaper ? name : <TextLink {...(isFile ? { href: href(to, place) } : { render: <Link href={to} /> })}>{name}</TextLink>}
        </span>
      ))}
    </>
  )
}

/** How many there are, where there is only room for that. */
export const AttachedCount = ({ attached: { counts: [first, ...others] } }: { attached: Attached }) => (
  <>
    <span className={styles.together}>
      <Icon name="attach_file" /> {first}
    </span>
    {others.map((count) => `, ${count}`)}
  </>
)
