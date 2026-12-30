import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import type { Decision } from '@fairgarden/meetings/lib/decisions/reading'
import { nameOfMeeting } from '@fairgarden/meetings/lib/in-words'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { Locale } from '../../_locales'
import { whyArchived } from './Archived'
import { kindOf, WhereItStands } from './Stands'

/** Decisions, each a link to its own page: with their day and their meeting, but where all of them are of one, for whoever kept that. */
export const DecisionRows = ({ those, locale, isOfOne = false }: { those: readonly Decision[]; locale: LanguageTag; isOfOne?: boolean }) => (
  <IndexRows kind={isOfOne ? 'article' : 'event'}>
    <RowsList>
      {those.map((one) => (
        <Row key={one.id} decision={one} locale={locale} isOfOne={isOfOne} />
      ))}
    </RowsList>
  </IndexRows>
)

async function Row({ decision, locale, isOfOne }: { decision: Decision; locale: LanguageTag; isOfOne: boolean }) {
  const { id, heldOn, title, reads, elected, meeting, archived, changed } = decision
  return (
    <IndexRow
      date={
        isOfOne ? undefined : (
          <time dateTime={heldOn}>
            <Locale.DecisionOn date={asDate(heldOn)} />
          </time>
        )
      }
    >
      <IndexRowTitle render={<h3 />}>
        <RowLink href={`/decisions/${id}`}>{title}</RowLink>
      </IndexRowTitle>
      <IndexRowMeta>
        {kindOf(decision)}
        {isOfOne ? null : <> · {await nameOfMeeting(meeting, { locale })}</>}
      </IndexRowMeta>
      {reads || elected.length > 0 ? <IndexRowDek>{reads ?? <Locale.DecisionElected names={new Intl.ListFormat(locale).format(elected)} />}</IndexRowDek> : null}
      <Stack tight>
        {/* Why it is archived says where it stands, but where somebody put it there, or a part of it says something else by now. */}
        {archived && archived.because !== 'by-hand' && !changed ? null : <WhereItStands decision={decision} locale={locale} isKept={isOfOne} />}
        {archived ? <Note>{whyArchived(decision)}</Note> : null}
      </Stack>
    </IndexRow>
  )
}
