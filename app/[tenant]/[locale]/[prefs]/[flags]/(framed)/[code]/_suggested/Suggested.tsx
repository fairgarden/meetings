import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { languageOf } from '@fairgarden/meetings/lib/href'
import { nameOfMeeting } from '@fairgarden/meetings/lib/in-words'
import { Link } from '@fairgarden/meetings/lib/link'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { ELSE, ofCorrection, PEOPLE } from '@fairgarden/meetings/lib/minutes/saying'
import { isBy, isOpen, namesOf, suggestionsOf, untilOf, wouldComeOf, type Suggestion, type Until } from '@fairgarden/meetings/lib/minutes/suggesting'
import type { AllToCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { RadioField, SureOf } from '@fairgarden/meetings/lib/ui/fields'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale as LocaleAll } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { wordsOfApproving } from '../../../_record/Record'
import { Locale } from '../_locales'
import { putItRight, takeItBack, together } from './actions'
import { pageOf, type From } from './pages'

/** What somebody suggested should be other in the minutes of a meeting, for everybody who can read them; and what whoever is looking can do about it. */

/** What can be in the way of any of it. */
export const wordsOfSuggesting = async (): Promise<Record<string, string>> => ({
  'has-opened': await Locale.SuggestedHasOpened.text(),
  'too-early': await Locale.SuggestedTooEarly.text(),
  'is-carried-out': await Locale.SuggestedCarriedOut.text(),
  'needs-which': await Locale.SuggestedNeedsWhich.text(),
  'needs-correction': await LocaleAll.NeedsCorrection.text(),
  ...(await wordsOfApproving()),
  'came-otherwise': await Locale.SuggestedCameOtherwise.text(),
  'needs-may': await Locale.SuggestedNeedsMay.text(),
})

/** Until when anything can be suggested. */
export async function UntilWhen({ until, here: { whole, around } }: { until: Until; here: MeetingHere }) {
  if (until.is === 'approved') return <Locale.ChangeUntilApproved />
  if (!until.at) return <Locale.ChangeUntilNone />
  const name = await nameOfMeeting(until.at, around)
  return until.is === 'opened' ? <Locale.ChangeUntilOpened name={name} /> : <Locale.ChangeUntil name={name} date={{ value: until.at.startsAt, timeZone: whole.timeZone }} />
}

interface One {
  here: MeetingHere
  from: From
  one: Suggestion
  /** What would come of it. */
  comes: string | undefined
  title: ReactNode
  /** The others that are open, for whoever keeps the minutes. */
  others: readonly Suggestion[]
  /** Whether anything can still be done about it before the meeting. */
  isStill: boolean
}

async function Row({ here: { place, who, whole, can, on: pageOn }, from, one, comes, title, others, isStill }: One) {
  const { id, words, wordsFirst, why, by, madeAt, takenIn, takenAt, broughtTo, right } = one
  const { code } = whole.meeting
  const { timeZone } = whole
  const on = { ...pageOn, page: pageOf(code, from) }
  const names = new Intl.ListFormat(place.locale, { type: 'conjunction' }).format(await namesOf(by, languageOf(place)))
  const canDo = isStill && isOpen(one)
  const says = await wordsOfSuggesting()
  const isKept = canDo && can('write-minutes')
  // What there is no value for, nobody can put into the record from here.
  const isByHand = !right || (right.of === 'way' && !right.does)
  return (
    <IndexRow>
      <IndexRowTitle render={<h3 />}>{title}</IndexRowTitle>
      <IndexRowMeta>
        <Locale.SuggestedBy names={names} date={{ value: madeAt, timeZone }} />
      </IndexRowMeta>
      <IndexRowDek>{words}</IndexRowDek>
      {wordsFirst ? (
        <IndexRowDek>
          <Locale.SuggestedFirst words={ended(wordsFirst)} />
        </IndexRowDek>
      ) : null}
      {why ? (
        <IndexRowDek>
          <Locale.SuggestedWhy why={ended(why)} />
        </IndexRowDek>
      ) : null}
      {comes ? (
        <IndexRowDek>
          <Locale.SuggestedComes says={comes} />
        </IndexRowDek>
      ) : null}
      <Stack>
        <WithGlyph status={takenIn ? 'success' : 'info'}>{takenIn ? <Locale.SuggestedTakenIn name={takenIn.name ?? ''} date={{ value: takenAt!, timeZone }} /> : broughtTo ? <Locale.SuggestedBrought /> : <Locale.SuggestedWaits />}</WithGlyph>
        {canDo && isBy(one, who.sub) ? <SendForm action={takeItBack.bind(null, place, code, from, id)} on={on} says={says} inline submit={<Locale.SuggestedTakeBack />} button={{ variant: 'outline' }} /> : null}
        {isKept ? (
          <>
            <Note>{isByHand ? <Locale.SuggestedIsRightNote /> : <Locale.SuggestedTakeInNote />}</Note>
            <SendForm
              action={putItRight.bind(null, place, code, from, id)}
              on={on}
              says={says}
              inline
              submit={isByHand ? <Locale.SuggestedIsRight /> : <Locale.SuggestedTakeIn />}
              button={{ variant: 'outline' }}
              besides={
                <Button variant="outline" nativeButton={false} render={<Link href={`/${code}/minutes/suggest/${ofCorrection(one)}/right/${id}`} />}>
                  <Locale.SuggestedWords />
                </Button>
              }
            >
              <SureOf name="comes">
                <LocaleAll.RecordComesSure />
              </SureOf>
            </SendForm>
            {others.length > 0 ? (
              <Folded name={<Locale.SuggestedSame />}>
                <SendForm action={together.bind(null, place, code, from, id)} on={on} says={says} submit={<Locale.SuggestedTogether />} button={{ variant: 'outline' }}>
                  <RadioField name="into" label={<Locale.SuggestedSameWhich />} note={<Locale.SuggestedSameNote />} items={others.map(({ id: value, words: label }) => ({ value, label }))} />
                </SendForm>
              </Folded>
            ) : null}
          </>
        ) : null}
      </Stack>
    </IndexRow>
  )
}

/** All of them, or those about one decision, and the way to suggest another. */
export async function Suggested({ here, those, from, title, children }: { here: MeetingHere; /** What there is in the minutes. */ those: Pick<AllToCorrect, 'all'>; from: From; title?: ReactNode; /** Over all of it. */ children?: ReactNode }) {
  const { site, whole, can } = here
  const { code } = whole.meeting
  const [all, until] = await Promise.all([suggestionsOf(site.tenant, [code]), untilOf(site.tenant, code)])
  const comes = until.is === 'approved' ? undefined : await wouldComeOf(site, code, all, here.around.locale)
  const item = typeof from === 'object' ? from.item : undefined
  const its = item === undefined ? undefined : new Set(those.all.flatMap((one) => (one.item === item ? [one.of] : [])))
  const shown = its ? all.filter((one) => its.has(ofCorrection(one))) : all
  const isStill = until.is === 'open'
  const canSuggest = isStill && can('suggest')
  const titleFor = (one: Suggestion): ReactNode => {
    const of = ofCorrection(one)
    if (of === PEOPLE) return <LocaleAll.CorrectPeople />
    const found = those.all.find((other) => other.of === of)
    return of === ELSE || !found ? <LocaleAll.CorrectElse /> : found.way ? <LocaleAll.CorrectWay title={found.title} /> : found.title
  }
  return (
    <Section title={title ?? <Locale.Suggested />} id="suggested">
      {children}
      <p>
        <UntilWhen until={until} here={here} />
      </p>
      {shown.length > 0 ? (
        <IndexRows kind="article">
          <RowsList>
            {shown.map((one) => (
              <Row key={one.id} here={here} from={from} one={one} comes={comes?.get(one.id)} title={titleFor(one)} others={shown.filter((other) => other.id !== one.id && isOpen(other))} isStill={isStill} />
            ))}
          </RowsList>
        </IndexRows>
      ) : null}
      {canSuggest ? (
        <Stack row>
          <Button variant="outline" nativeButton={false} render={<Link href={`/${code}/minutes/suggest${item === undefined ? '' : `/of/${encodeURIComponent(item)}`}`} />}>
            <Locale.Suggest />
          </Button>
        </Stack>
      ) : null}
    </Section>
  )
}
