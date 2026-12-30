import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { valueInWords, type Filled } from '@fairgarden/meetings/lib/blanks'
import { valueFrom } from '@fairgarden/meetings/lib/decisions/decided'
import type { Ahead } from '@fairgarden/meetings/lib/decisions/ahead'
import type { From, Tie } from '@fairgarden/meetings/lib/decisions/kinds'
import { daysIn, otherAmounts } from '@fairgarden/meetings/lib/decisions/noticing'
import { addressOf, keyOf } from '@fairgarden/meetings/lib/decisions/ties'
import { valueOfSetting } from '@fairgarden/meetings/lib/decisions/words'
import type { Answer, OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { Locale } from '../../_locales'
import { MotionSays, Texts, WhenItBegins } from './Texts'

/** What is to come of a motion, or of every motion that is made from a template, once it is adopted. */

interface Its {
  tie: Tie
  filled: Pick<Filled, 'blanks'> | null
  locale: LanguageTag
  /** The motion in its own words, for whoever can say otherwise. */
  said?: string | null
  /** What it does to the documents, where that is asked for: null where it could not be had. */
  ahead?: Ahead | null
}

/** One value: what it is, or which blank it goes by as long as that is open. */
const valueOf = (from: From | undefined, { filled, locale }: Pick<Its, 'filled' | 'locale'>): ReactNode => {
  if (!from) return <Locale.TieNotSaid />
  return valueFrom(from, filled as Filled | null, (is) => valueInWords(is, locale))?.says ?? ('blank' in from ? <Locale.TieOpen name={from.blank} /> : null)
}
const beginsOf = (begins: From | undefined, its: Pick<Its, 'filled' | 'locale'>): ReactNode => {
  if (!begins) return <Locale.BeginsAtOnce />
  const day = valueFrom(begins, its.filled as Filled | null, (is) => valueInWords(is, its.locale))
  return day ? <Locale.BeginsOn date={asDate(String(day.is))} /> : 'blank' in begins ? <Locale.TieOpen name={begins.blank} /> : null
}

const nameOf = (tie: Tie): ReactNode => {
  if (tie.what === 'setting') return <Locale.TieSetting title={tie.setting.title} />
  if (tie.what === 'service') return tie.action.title
  return tie.what === 'draft' ? <Locale.TieDraft title={tie.title} /> : tie.what === 'write' ? <Locale.TieWrite /> : <Locale.TieKeep />
}

/** What one of them does, in full. */
async function What({ tie, filled, said, locale, ahead }: Its) {
  if (tie.what === 'keep' || tie.what === 'write') return <Note>{tie.what === 'keep' ? <Locale.TieKeepNote /> : <Locale.TieWriteNote />}</Note>
  if (tie.what === 'draft') {
    if (!ahead) return ahead === null ? <Texts texts={null} /> : null
    return (
      <>
        <WhenItBegins day={ahead.effectiveOn} />
        <Texts texts={ahead.texts} />
      </>
    )
  }
  const begins = <Fact label={<Locale.BeginsLabel />}>{beginsOf(tie.begins, { filled, locale })}</Fact>
  const days = tie.begins ? null : <MotionSays those={daysIn(said ?? '', locale)} />
  if (tie.what === 'service') {
    return (
      <>
        <Facts>
          {tie.action.asks
            .filter(({ name, optional }) => !optional || tie.values[name])
            .map(({ name, title }) => (
              <Fact key={name} label={title}>
                {valueOf(tie.values[name], { filled, locale })}
              </Fact>
            ))}
          {begins}
        </Facts>
        {days}
        <Note>
          <Locale.TieBothAgree />
        </Note>
      </>
    )
  }
  const { setting, value } = tie
  const from = await valueOfSetting(setting.value, setting, locale)
  const to = valueFrom(value, filled as Filled | null, (is) => valueInWords(is, locale))
  return (
    <>
      <Facts>
        <Fact label={setting.label}>{to ? <Locale.TieFromTo from={from} to={to.says} /> : 'blank' in value ? <Locale.TieFromToOpen from={from} name={value.blank} /> : null}</Fact>
        {begins}
      </Facts>
      {days}
      {to && setting.type === 'money' ? <MotionSays those={otherAmounts(said ?? '', Number(to.is), locale)} /> : null}
      {ahead ? <Texts texts={ahead.texts} /> : null}
    </>
  )
}

export interface Changing {
  /** The page they are chosen on. */
  base: string
  on: OnPage
  /** What takes one away again, by its key. */
  remove: (key: string) => (before: Answer, form: FormData) => Promise<Answer>
}

export const Ties = ({ ties, filled, said, locale, ahead, changing, level: Heading = 'h3' }: { ties: readonly Tie[]; ahead?: ReadonlyMap<string, Ahead | null>; /** For whoever may say otherwise. */ changing?: Changing; level?: 'h2' | 'h3' } & Pick<Its, 'filled' | 'said' | 'locale'>) =>
  ties.map((tie) => {
    const key = keyOf(tie)
    return (
      <Stack key={key}>
        <Stack tight>
          <Heading className={type.typeItemhead}>{nameOf(tie)}</Heading>
          <What tie={tie} filled={filled} said={said} locale={locale} ahead={ahead?.get(key)} />
        </Stack>
        {changing ? (
          <SendForm
            action={changing.remove(key)}
            on={changing.on}
            inline="row"
            submit={<Locale.TieRemove />}
            button={{ variant: 'outline' }}
            besides={
              tie.what === 'keep' || tie.what === 'write' ? null : (
                <Button variant="outline" nativeButton={false} render={<Link href={`${changing.base}/${addressOf(tie)}`} />}>
                  <Locale.TieChange />
                </Button>
              )
            }
          />
        ) : null}
      </Stack>
    )
  })
