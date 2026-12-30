import { Alert } from '@fairgarden/design/feedback/alert'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { OUTCOME } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_outcome/outcomes'
import { comesByItself } from '@fairgarden/meetings/lib/carry-over'
import { endingOf, type LeftTo } from '@fairgarden/meetings/lib/live/ending'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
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

/** What becomes of it, unless somebody does something about it now. */
function Becomes({ to, isWork, next }: { to: LeftTo; isWork: boolean; next: ReturnType<typeof asDate> | undefined }) {
  if (to === 'next') return <Locale.OnNext />
  if (to === 'minutes') return next ? <Locale.NextApprovesOn date={next} /> : <Locale.NextApproves />
  return isWork ? <Locale.EndsHereWork /> : <Locale.EndsHere />
}

/** What is on the agenda and nothing was decided about, before the meeting ends: it goes on the next one, or whoever keeps the meeting lets it go. Where the next is too far away it ends here, and that is said while something can still be done about it. */
export async function Undecided({ kept: { here, held, screen }, isNow }: { kept: Kept; isNow: boolean }) {
  const { code } = held.meeting
  const { left: those, farNext } = await endingOf(here.site, held)
  const left = screen.items.flatMap(({ id, title }) => {
    const one = those.find(({ item }) => item.id === id)
    return one ? [{ id, title, isFilled: here.whole.filled.has(id), isLetGo: one.isLetGo, to: one.to, isWork: one.item.work !== null, canGo: isNow && one.to === 'next' && !comesByItself(one.item) }] : []
  })
  if (left.length === 0) return null
  const next = farNext === undefined ? undefined : asDate(farNext)
  const name = async (does: { text: () => Promise<string> }, what: string) => `${await does.text()}${await Locale.OfItem.text({ what })}`
  const lines = await Promise.all(left.map(async (one) => ({ ...one, label: await name(one.isLetGo ? Locale.KeepOn : Locale.LetGo, one.title) })))
  return (
    <Section title={<Locale.Undecided />}>
      <Note>
        {next && left.some(({ to }) => to === 'ends') ? <Locale.UndecidedFar date={next} /> : <Locale.UndecidedNote />}
      </Note>
      <IndexRows kind="article">
        <RowsList>
          {lines.map(({ id, title, isFilled, isLetGo, to, isWork, canGo, label }) => (
            <IndexRow key={id}>
              <div className={styles.entry}>
                <div>
                  <IndexRowTitle render={<h3 />}>
                    <RowLink href={pageOf(code, `item:${id}`)}>{title}</RowLink>
                  </IndexRowTitle>
                  <IndexRowMeta>
                    <Dotted parts={[isFilled ? <Locale.SeatFilledNow /> : null, isLetGo ? OUTCOME['let-go'] : <Becomes to={to} isWork={isWork} next={next} />]} />
                  </IndexRowMeta>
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
