import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { askedOf } from '@fairgarden/meetings/lib/decisions/choosing'
import type { From } from '@fairgarden/meetings/lib/decisions/kinds'
import { valueInWords } from '@fairgarden/meetings/lib/blanks'
import { meaningOf } from '@fairgarden/meetings/lib/decisions/meaning'
import type { Way } from '@fairgarden/meetings/lib/decisions/reading'
import type { Changeable } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import { hasValue } from '@fairgarden/meetings/lib/minutes/saying'
import { BeginsField, ValueFields, type Filling } from '../(framed)/_decisions/Fields'
import { Locale } from '../_locales'

/** What should carry a decision out: in the boxes that what does was filled in with, as it is now. Where it has none, somebody says it in words. */
export async function RecordOfWay({ way: { does, says }, held, changeable, locale, isShown = false }: { way: Pick<Way, 'does' | 'says'>; held: Held; changeable: Changeable; locale: LanguageTag; /** What it is now is on the page already. */ isShown?: boolean }) {
  const now = isShown ? null : <p>{await meaningOf({ does, says }, locale)}</p>
  if (!hasValue(does)) {
    return (
      <>
        {now}
        {does.what === 'draft' ? (
          <Note>
            <Locale.RecordWayWords />
          </Note>
        ) : null}
      </>
    )
  }
  const filling: Filling = { ...changeable, blanks: [], people: held.attendees, filled: null, locale }
  const begins: From | undefined = does.begins ? { is: does.begins, says: valueInWords({ date: does.begins }, locale) } : undefined
  const asked = askedOf(does.what === 'setting' ? { setting: does.setting } : { action: does.action })
  return (
    <>
      {now}
      <ValueFields asked={asked} was={does.what === 'setting' ? { [asked[0].name]: does.value } : does.values} filling={filling} />
      <BeginsField was={begins} isChosen filling={filling} />
    </>
  )
}
