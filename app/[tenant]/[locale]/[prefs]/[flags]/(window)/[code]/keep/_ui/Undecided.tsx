import { Alert } from '@fairgarden/design/feedback/alert'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { OUTCOME } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_outcome/outcomes'
import { comesByItself } from '@fairgarden/meetings/lib/carry-over'
import { Note, Section } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { Locale as LocalePages } from '../../../../_locales'
import { Press } from '../../../_live/Keeping'
import { LocaleKeep as Locale } from '../_locales'
import { pageOf, type Kept } from './kept'
import styles from './keep.module.css'

/** Before the meeting ends: what somebody voted on from home, and nobody has opened. */
export async function Unopened({ kept: { unopened, screen, here } }: { kept: Kept }) {
  if (unopened.length === 0) return null
  const what = new Intl.ListFormat(here.around.locale).format(screen.items.flatMap(({ id, title }) => (unopened.includes(id) ? [title] : [])))
  return (
    <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<Locale.HomeUnopened what={what} />} role="note">
      <Locale.HomeUnopenedNote />
    </Alert>
  )
}

/** What is on the agenda and nothing was decided about, before the meeting ends: it goes on the next one, or whoever keeps the meeting lets it go. */
export async function Undecided({ kept: { held, screen }, isNow }: { kept: Kept; isNow: boolean }) {
  const { code } = held.meeting
  const left = screen.items.flatMap((shown) => {
    const item = held.items.find(({ id }) => id === shown.id)
    return item && (item.outcome === null || item.outcome === 'let-go') ? [{ ...shown, isLetGo: item.outcome === 'let-go', canGo: isNow && !comesByItself(item) }] : []
  })
  if (left.length === 0) return null
  const name = async (does: { text: () => Promise<string> }, what: string) => `${await does.text()}${await Locale.OfItem.text({ what })}`
  const lines = await Promise.all(left.map(async (one) => ({ ...one, label: await name(one.isLetGo ? Locale.KeepOn : Locale.LetGo, one.title) })))
  return (
    <Section title={<Locale.Undecided />}>
      <Note>
        <Locale.UndecidedNote />
      </Note>
      <IndexRows kind="article">
        <RowsList>
          {lines.map(({ id, title, isLetGo, canGo, label }) => (
            <IndexRow key={id}>
              <div className={styles.entry}>
                <div>
                  <IndexRowTitle render={<h3 />}>
                    <RowLink href={pageOf(code, `item:${id}`)}>{title}</RowLink>
                  </IndexRowTitle>
                  <IndexRowMeta>{isLetGo ? OUTCOME['let-go'] : <Locale.OnNext />}</IndexRowMeta>
                </div>
                {canGo ? (
                  <Press does="let-go" about={{ item: id, is: isLetGo ? 'no' : 'yes' }} size="sm" label={label}>
                    {isLetGo ? <Locale.KeepOn /> : <Locale.LetGo />}
                  </Press>
                ) : null}
              </div>
            </IndexRow>
          ))}
        </RowsList>
      </IndexRows>
    </Section>
  )
}
