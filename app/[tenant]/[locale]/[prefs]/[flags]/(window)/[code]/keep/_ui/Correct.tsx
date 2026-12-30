import { notFound } from 'next/navigation'
import { BoxesToCorrect, oneToCorrect, RowsToCorrect } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_record/Correcting'
import { wordsOfRecord } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_record/Record'
import { wordsOfChoosing } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_decisions/Choosing'
import { Said } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_said/Said'
import type { Correction } from '@fairgarden/meetings/lib/live/kinds'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { toCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import { agreedSoFar } from '@fairgarden/meetings/lib/minutes/worked-out'
import { Section } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { Locale as LocaleAll } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleKeep as Locale } from '../_locales'
import { correct } from '../actions'
import { Head } from './Head'
import type { Kept } from './kept'
import { saysHere } from './words'

/** Something in them is not right: what? */
export async function PickWrong({ kept, item, of }: { kept: Kept; item: Item; /** The meeting they are of. */ of: string }) {
  const { site, around } = kept.here
  const those = (await toCorrect(site, of, around.locale)) ?? notFound()
  return (
    <>
      <Head over={kept.screen.items.find(({ id }) => id === item.id)?.title} title={<Locale.Correct />}>
        <Locale.CorrectLede />
      </Head>
      <RowsToCorrect those={those} to={(what) => `/${kept.held.meeting.code}/keep/correct/${item.id}/${what}`} />
    </>
  )
}

/** What happened, in the boxes of whatever it is about, and in words for the rest. */
export async function SayWhatIsRight({ kept, item, of, one }: { kept: Kept; item: Item; of: string; /** One that was said already. */ one?: Correction }) {
  const { here, held } = kept
  const { site, place, around } = here
  const { code } = held.meeting
  // What the boxes begin with is what they are read against.
  const so = item.minutesOf ? await agreedSoFar(site, item.minutesOf, item.corrections.filter((other) => other.id !== one?.id), { by: '', now: new Date(), locale: around.locale }) : undefined
  const what = await oneToCorrect(site, item.minutesOf, of, around.locale, one, so?.now)
  if (!what) notFound()
  const page = `/${code}/keep/correct/${[item.id, of, ...(one ? [one.id] : [])].map(encodeURIComponent).join('/')}`
  const form = (
    <SendForm action={correct.bind(null, place, code, page, item.id, of, one?.id ?? null)} on={{ ...here.on, page }} says={{ ...(what.way ? await wordsOfChoosing() : {}), ...(await saysHere()), ...(await wordsOfRecord()) }} submit={one ? <Locale.SaveCorrection /> : <Locale.AddCorrection />}>
      <BoxesToCorrect site={site} what={what} of={of} locale={around.locale} one={one} />
    </SendForm>
  )
  return (
    <>
      <Head over={<Locale.Correct />} title={what.title} />
      {what.its?.said ? (
        <>
          <Section title={<Locale.CorrectAsItIs />}>
            <Said said={what.its.said} />
          </Section>
          <Section title={<LocaleAll.CorrectAsItWas />}>{form}</Section>
        </>
      ) : (
        form
      )}
    </>
  )
}
