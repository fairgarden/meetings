import { TemplateWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/TemplateWords'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { IndexRow, IndexRowDek, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { LATER } from '@fairgarden/meetings/lib/live/doing'
import { farAwayNext } from '@fairgarden/meetings/lib/live/gap'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { isMain, topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import type { Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { tableAt } from '@fairgarden/meetings/lib/live/table'
import { startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import type { MotionKind } from '@fairgarden/meetings/lib/order/motions'
import { readyFor } from '@fairgarden/meetings/lib/referrals/days'
import type { Site } from '@fairgarden/meetings/lib/site'
import { templatesAt, type Template } from '@fairgarden/meetings/lib/templates'
import { asDate } from '@fairgarden/meetings/lib/times'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import type { Known } from '../../(framed)/_motion/Blanks'
import { MotionBox, type MotionBoxProps } from '../../(framed)/_motion/MotionBox'
import { Locale } from '../_locales'

/** What a motion of each kind is asked for with: the same for whoever keeps the meeting and for a member on their own page. */

/** What one can be made from, with an empty box for anything else last. */
export async function ToPick({ site, body, locale, to }: { site: Site; body: string; locale: LanguageTag; to: (made: string) => string }) {
  const templates = await templatesAt(site, body, locale)
  return (
    <IndexRows kind="article">
      <RowsList>
        {templates.map((one: Template) => (
          <IndexRow key={one.id}>
            <IndexRowTitle render={<h2 />}>
              <RowLink href={to(one.id)}>{one.name}</RowLink>
            </IndexRowTitle>
            <IndexRowDek>
              <TemplateWords template={one} locale={locale} />
            </IndexRowDek>
          </IndexRow>
        ))}
        <IndexRow>
          <IndexRowTitle render={<h2 />}>
            <RowLink href={to('main')}>
              <Locale.SomethingElse />
            </RowLink>
          </IndexRowTitle>
          <IndexRowDek>
            <Locale.SomethingElseNote />
          </IndexRowDek>
        </IndexRow>
      </RowsList>
    </IndexRows>
  )
}

/** To which of the next meetings a committee reports, where there is more than one to choose from. */
export const ReportsTo = ({ ours, chosen }: { ours: readonly string[]; /** The day that is there already. */ chosen?: string }) =>
  ours.length < 2 ? null : <RadioField name="until" label={<Locale.ReportsTo />} beside defaultValue={chosen && ours.indexOf(chosen) > 0 ? chosen : 'next'} items={ours.map((day, nth) => ({ value: nth === 0 ? 'next' : day, label: <Locale.OnDay date={asDate(day)} /> }))} />

/** The one box, or two, that each kind has. */
export async function KindFields({ kind, site, held, screen, known, locale, timeZone, own }: { kind: MotionKind; site: Site; held: Held; timeZone: string; screen: Screen; known: Known; locale: LanguageTag; /** Of a motion in somebody's own words: how it reads, and whose it is. */ own: Pick<MotionBoxProps, 'note' | 'sentence' | 'by' | 'movers'> }) {
  if (isMain(kind)) return <MotionBox label={<Locale.OwnMotion />} starts={await startsIn(locale)} most={MOST.motion} {...own} />
  const top = topOf(held.motions)
  switch (kind) {
    case 'amend':
      return <TextField name="words" label={<Locale.NewWords />} note={<Locale.NewWordsNote />} lines={4} goesOn defaultValue={top ? asText(top, locale) : ''} most={MOST.motion} />
    case 'refer': {
      const waits = top?.filled ? [...top.filled.blanks.map((blank) => blank.waits), top.filled.document?.waits].find((one) => one?.for === 'committee') : undefined
      const suggested = waits?.for === 'committee' ? known.committees.find(({ name, id }) => name === waits.committee || id === waits.committee) : undefined
      const refOf = (id: string): BodyRef => `committee:${id}`
      const when = await readyFor(site, held.meeting, known.committees.map(({ id }) => refOf(id)), timeZone)
      const ours = when.values().next().value?.ours ?? []
      return (
        <>
          {known.committees.length > 0 ? (
            <RadioField
              name="committee"
              label={<Locale.WhichCommittee />}
              canBeRefused
              defaultValue={(suggested ?? known.committees[0]).id}
              items={known.committees.map(({ id, name }) => {
                const { theirs } = when.get(refOf(id))!
                return { value: id, label: name, note: theirs ? <Locale.CommitteeMeets date={asDate(theirs)} /> : <Locale.CommitteeMeetsNever /> }
              })}
            />
          ) : (
            <TextField name="committee" label={<Locale.WhichCommittee />} most={MOST.name} />
          )}
          <TextField name="words" label={<Locale.CommitteeWords />} note={(await farAwayNext(site, held.meeting)) ? <Locale.CommitteePowerNote /> : undefined} optional lines={2} most={MOST.motion} />
          <ReportsTo ours={ours} />
        </>
      )
    }
    case 'postpone': {
      const isFar = (await farAwayNext(site, held.meeting)) !== undefined
      return (
        <RadioField
          name="until"
          label={<Locale.Until />}
          note={isFar ? <Locale.NextTooFar /> : undefined}
          defaultValue={isFar ? LATER : 'next'}
          items={[...(isFar ? [] : [{ value: 'next', label: <Locale.AtNext /> }]), { value: LATER, label: <Locale.AtLater /> }]}
        />
      )
    }
    case 'recess':
      return <TextField name="lasts" label={<Locale.BreakMinutes />} numeric chars={6} most={3} defaultValue={10} />
    case 'reconsider': {
      const decided = held.motions.filter(({ state, outcome }) => state === 'decided' && (outcome === 'adopted' || outcome === 'lost'))
      const items = decided.map((one) => ({ value: one.id, label: screen.items.find(({ id }) => one.isItems && id === one.item)?.title ?? one.title ?? asText(one, locale) })).filter(({ label }) => label)
      return items.length > 0 ? <RadioField name="on" label={<Locale.WhichDecided />} canBeRefused defaultValue={items.at(-1)!.value} items={items} /> : null
    }
    case 'take-from-table': {
      const here = held.items.filter(({ outcome }) => outcome === 'tabled').map(({ id }) => ({ value: id, label: screen.items.find((one) => one.id === id)?.title ?? '' }))
      const items = [...here, ...(await tableAt(site, held)).map(({ id, title }) => ({ value: id, label: title }))]
      return items.length > 0 ? <RadioField name="item" label={<Locale.WhichTabled />} canBeRefused defaultValue={items[0].value} items={items} /> : <Empty title={<Locale.NothingSetAside />} />
    }
    case 'close-debate':
    case 'table':
    case 'postpone-indefinitely':
    case 'adjourn':
      return null
    default:
      return <TextField name="words" label={<Locale.OtherWords />} optional lines={2} most={MOST.motion} />
  }
}
