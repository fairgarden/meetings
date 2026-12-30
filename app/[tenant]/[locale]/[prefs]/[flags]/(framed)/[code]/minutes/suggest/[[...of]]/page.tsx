import { notFound, redirect } from 'next/navigation'
import { IndexRow, IndexRowDek, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { amendmentsOf } from '@fairgarden/meetings/lib/amendments'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { href } from '@fairgarden/meetings/lib/href'
import { nameOfMeeting, nameOfWho } from '@fairgarden/meetings/lib/in-words'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { nextToAsk } from '@fairgarden/meetings/lib/minutes/approved-where'
import { draftsSent } from '@fairgarden/meetings/lib/minutes/keeping'
import { ELSE, ofCorrection, PEOPLE } from '@fairgarden/meetings/lib/minutes/saying'
import { isOpen, suggestionsOf, untilOf, type Suggestion } from '@fairgarden/meetings/lib/minutes/suggesting'
import { toCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note, Page, Section } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale as LocaleBase } from '../../../../../_locales'
import { BoxesToCorrect, oneToCorrect, RowsToCorrect, type OneToCorrect } from '../../../../../_record/Correcting'
import { wordsOfRecord } from '../../../../../_record/Record'
import { wordsOfChoosing } from '../../../../_decisions/Choosing'
import { Said } from '../../../../_said/Said'
import { LocaleMinutes } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/minutes/_locales'
import { Locale } from '../../../_locales'
import { suggestOne } from '../../../_suggested/actions'
import { NONE } from '../../../_suggested/none'
import { wordsOfSuggesting } from '../../../_suggested/Suggested'

type Props = PageProps<{ code: string; of?: string[] }>
export const generateMetadata = (props: Props) => titleOf(props, () => Locale.Suggest.text())

const RIGHT = 'right'
/** Of one thing on the agenda alone. */
const OF = 'of'

/** It isn't what they decided, or it is and somebody would have it otherwise: that is asked first, as the second is for a motion. */
async function IsIt({ here: { site, who, whole, around }, what, of }: { here: MeetingHere; what: OneToCorrect; of: string }) {
  const { meeting, timeZone } = whole
  const next = await nextToAsk(site.tenant, who, meeting)
  return (
    <>
      {what.its ? (
        <Section title={<LocaleMinutes.SuggestAsItIs />}>
          {what.its.said ? <Said said={what.its.said} /> : <p>{what.its.says}</p>}
        </Section>
      ) : null}
      <Section title={<LocaleMinutes.SuggestIsIt />}>
        <IndexRows kind="article">
          <RowsList>
            <IndexRow>
              <IndexRowTitle render={<h3 />}>
                <RowLink href={`/${meeting.code}/minutes/suggest/${encodeURIComponent(of)}/${RIGHT}`}>
                  <LocaleMinutes.SuggestYes />
                </RowLink>
              </IndexRowTitle>
              <IndexRowDek>
                <LocaleMinutes.SuggestYesNote />
              </IndexRowDek>
            </IndexRow>
            <IndexRow>
              <IndexRowTitle render={<h3 />}>
                {next ? (
                  <RowLink href={`/${next.code}/add/motion`}>
                    <LocaleMinutes.SuggestNo />
                  </RowLink>
                ) : (
                  <LocaleMinutes.SuggestNo />
                )}
              </IndexRowTitle>
              <IndexRowDek>{next ? <LocaleMinutes.SuggestNoNote name={await nameOfMeeting(next, around)} date={{ value: next.startsAt, timeZone }} /> : <LocaleMinutes.SuggestNoNoteNone />}</IndexRowDek>
            </IndexRow>
          </RowsList>
        </IndexRows>
      </Section>
    </>
  )
}

/** What it should say; or the very words for one that is there, by whoever keeps the minutes. */
async function WhatItShouldSay({ here: { site, place, whole, around, on }, what, of, one }: { here: MeetingHere; what: OneToCorrect; of: string; one?: Suggestion }) {
  const { code } = whole.meeting
  const { way, its } = what
  const said = one && { about: one.about, words: one.words, ...(one.right ? { right: one.right } : {}), ...(one.besides ? { besides: one.besides } : {}) }
  // Words of a policy are written in procedure, and one draft there can have them by now.
  const drafts = one && way && (way.does.what === 'draft' || way.does.what === 'kept') ? await ifAtAll(amendmentsOf(site)) : undefined
  return (
    <>
      {its ? (
        <Section title={<LocaleMinutes.SuggestAsItIs />}>
          {its.said ? <Said said={its.said} /> : <p>{its.says}</p>}
        </Section>
      ) : null}
      <Section title={<LocaleMinutes.SuggestAsItWas />}>
        <SendForm action={suggestOne.bind(null, place, code, of, one?.id ?? null)} on={on} says={{ ...(way ? await wordsOfChoosing() : {}), ...(await wordsOfSuggesting()), ...(await wordsOfRecord()) }} submit={one ? <LocaleMinutes.SuggestSave /> : <LocaleMinutes.SuggestThis />}>
          <BoxesToCorrect site={site} what={what} of={of} locale={around.locale} one={said} isShown={its !== undefined} />
          {drafts && drafts.length > 0 ? (
            <RadioField
              name="draft"
              label={<LocaleMinutes.SuggestDraft />}
              defaultValue={one?.right?.of === 'way' && one.right.draft ? one.right.draft.name : NONE}
              items={[...drafts.map(({ draft, title }) => ({ value: draft, label: title })), { value: NONE, label: <LocaleMinutes.SuggestDraftNone /> }]}
            />
          ) : null}
          {one ? (
            <Note>
              <LocaleMinutes.SuggestInWordsNote />
            </Note>
          ) : (
            <TextField name="why" label={<LocaleMinutes.SuggestWhy />} note={<LocaleMinutes.SuggestWhyNote />} optional lines={2} most={MOST.note} />
          )}
        </SendForm>
      </Section>
    </>
  )
}

/** Somebody says, before the meeting that approves the minutes, that something in them is not what was decided. */
export default async function SuggestPage(props: Props) {
  const path = ((await props.params).of ?? []).map(decodeURIComponent)
  const here = await meetingHere(props, ['/minutes/suggest', ...path.map(encodeURIComponent)].join('/'))
  const { site, place, whole, name, can, around } = here
  const { meeting } = whole
  const { code } = meeting
  const { locale } = around
  if (!can('suggest')) notFound()
  const [until, drafts] = await Promise.all([untilOf(site.tenant, code), draftsSent(site.tenant, code)])
  // The minutes say until when, and what there is to do after that.
  const minutes = href(`/${code}/minutes`, place)
  if (until.is !== 'open') redirect(minutes)
  const isOfOne = path[0] === OF
  const [of, right, id, ...more] = isOfOne ? [] : path
  if (more.length > 0 || (right !== undefined && right !== RIGHT)) notFound()
  // Who was there, and all else in them, is for everybody once a draft of them was sent.
  if ((of === undefined || of === PEOPLE) && !isOfOne && drafts.length === 0 && !can('write-minutes')) redirect(minutes)
  const header = {
    trail: [
      { label: <LocaleBase.Meetings />, href: '/' },
      { label: name, href: `/${code}` },
      { label: <Locale.TheMinutes />, href: `/${code}/minutes` },
      ...(of === undefined ? [] : [{ label: <Locale.Suggest />, href: `/${code}/minutes/suggest` }]),
    ],
    eyebrow: nameOfWho(meeting.body, meeting.bodyName, { locale }),
  }
  const to = (what: string) => `/${code}/minutes/suggest/${encodeURIComponent(what)}`
  if (of === undefined) {
    const those = await toCorrect(site, code, locale)
    if (!those) notFound()
    const its = those.all.filter(({ item }) => !isOfOne || item === path[1])
    if (isOfOne && its.length === 0) notFound()
    if (isOfOne && its.length === 1) redirect(href(to(its[0].of), place))
    return (
      <Page {...header} title={<Locale.Suggest />} lede={<LocaleMinutes.SuggestLede />}>
        <RowsToCorrect those={{ all: its, people: isOfOne ? null : those.people }} to={to} />
      </Page>
    )
  }
  const one = id === undefined ? undefined : (await suggestionsOf(site.tenant, [code])).find((other) => other.id === id)
  // Only whoever keeps the minutes puts what somebody else said into other words.
  if (id !== undefined && (!one || !isOpen(one) || ofCorrection(one) !== of || !can('write-minutes'))) notFound()
  const what = await oneToCorrect(site, code, of, locale, one && { about: one.about, words: one.words, ...(one.right ? { right: one.right } : {}) })
  if (!what) notFound()
  const isDecided = of !== PEOPLE && of !== ELSE
  return (
    <Page {...header} title={what.title}>
      {right === undefined && isDecided ? <IsIt here={here} what={what} of={of} /> : <WhatItShouldSay here={here} what={what} of={of} one={one} />}
    </Page>
  )
}
