import type { ReactNode } from 'react'
import { CURRENCY, type Blank } from '@fairgarden/meetings/lib/blanks'
import { ALWAYS, AT_ONCE, BEGINS, blanksFor, boxesOf, fromMotion, givenIn, OF_BLANK, typedOf, type AskedValue } from '@fairgarden/meetings/lib/decisions/choosing'
import type { From, GivenAs } from '@fairgarden/meetings/lib/decisions/kinds'
import { daysIn, otherAmounts } from '@fairgarden/meetings/lib/decisions/noticing'
import type { Changeable } from '@fairgarden/meetings/lib/item-forms'
import type { Filled } from '@fairgarden/meetings/lib/blanks'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { namesOfThose, type Named } from '@fairgarden/meetings/lib/naming'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { MoneyField } from '@fairgarden/meetings/lib/ui/MoneyField'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { RadioField, TextField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { wordsOfPicking } from '../../_ballot/words'
import { Locale } from '../../_locales'
import styles from './choosing.module.css'
import { MotionSays } from './Texts'

/** What there is to fill the boxes in from, and what they begin with. */
export interface Filling extends Changeable {
  /** The blanks of a motion that nobody has filled in for good: a value can come from one. */
  blanks: readonly Pick<Blank, 'name' | 'kind'>[]
  /** Everybody who can be named: nobody where each motion says who it is. */
  people: readonly Named[]
  /** One that is filled in for good: what it has is in the boxes. */
  filled: Pick<Filled, 'blanks'> | null
  /** The motion in its own words: a day or an amount in them is said beside the boxes. */
  said?: string | null
  locale: LanguageTag
}

const MOST_WORDS = 300

/** The box for one, by what goes in it. */
async function Box({ asked: { name, title, help, unit, kind, options, isOptional }, label, given, filling: { people, positions, committees, said, locale } }: { asked: AskedValue; /** Where its title is over it already. */ label?: ReactNode; given: GivenAs | undefined; filling: Filling }) {
  const box = boxesOf(name).is
  const typed = given && typedOf({ kind }, given)
  const same = { name: box, label: label ?? title, note: label ? undefined : help }
  if (kind === 'one-of') {
    const items: Choice[] = (options ?? []).map(({ value, title }) => ({ value, label: title }))
    if (items.length === 0) {
      return (
        <div>
          <p>{title}</p>
          <p>
            <Locale.ChooseNobodyWaits />
          </p>
        </div>
      )
    }
    return <RadioField {...same} canBeRefused defaultValue={typed ?? (isOptional ? '' : undefined)} items={isOptional ? [...items, { value: '', label: <Locale.ChooseNotSaid /> }] : items} />
  }
  // Who it is, is for each motion to say.
  if (kind === 'person' && people.length === 0) {
    return (
      <div>
        <p>{title}</p>
        <p>
          <Locale.ChooseEachMotion />
        </p>
      </div>
    )
  }
  if (kind === 'yes-no') return <RadioField {...same} beside canBeRefused defaultValue={typed} items={[{ value: 'yes', label: <Locale.ChooseYes /> }, { value: 'no', label: <Locale.ChooseNo /> }]} />
  if (kind === 'person' || kind === 'position' || kind === 'committee') {
    const names = kind === 'person' ? namesOfThose(people, locale) : kind === 'position' ? positions.map(({ title: one }) => one) : committees.map(({ name: one }) => one)
    return <NameField {...same} optional={isOptional} names={names} words={await wordsOfPicking()} defaultValue={typed} />
  }
  if (kind === 'money') {
    return (
      <>
        <MoneyField name={box} label={title} note={same.note} currency={CURRENCY} defaultValue={given ? Number(given.is) : null} />
        <MotionSays those={otherAmounts(said ?? '', given ? Number(given.is) : null, locale)} />
      </>
    )
  }
  if (kind === 'date' || kind === 'time') return <TextField {...same} type={kind} optional={isOptional} defaultValue={typed} />
  if (kind === 'words') return <TextField {...same} lines={2} most={MOST_WORDS} optional={isOptional} defaultValue={typed} />
  return <TextField {...same} type="decimal" chars={10} suffix={unit} optional={isOptional} defaultValue={typed} />
}

/** One value that is asked for: from a blank of the motion, where one can be it, or the same every time. */
function ValueField({ asked, was, given, filling }: { asked: AskedValue; was: From | undefined; given: GivenAs | undefined; filling: Filling }) {
  const those = blanksFor(asked, filling.blanks)
  if (those.length === 0) return <Box asked={asked} given={given} filling={filling} />
  const picked = was && 'blank' in was ? `${OF_BLANK}${was.blank}` : was ? ALWAYS : `${OF_BLANK}${those[0].name}`
  return (
    <div className={styles.value}>
      <RadioField name={boxesOf(asked.name).from} label={asked.title} note={asked.help} defaultValue={picked} items={[...those.map(({ name }) => ({ value: `${OF_BLANK}${name}`, label: <Locale.ChooseBlank name={name} /> })), { value: ALWAYS, label: <Locale.ChooseAlways /> }]} />
      <div className={styles.own}>
        <Box asked={asked} label={<Locale.ChooseWhich />} given={given} filling={filling} />
      </div>
    </div>
  )
}

/** Everything that is asked for, with what can stay open folded away. `was` is what somebody chose before. */
export function ValueFields({ asked, was, filling }: { asked: readonly AskedValue[]; was?: Readonly<Record<string, From>>; filling: Filling }) {
  const found = was ? {} : fromMotion(asked, filling.filled, filling.locale)
  const field = (one: AskedValue) => <ValueField key={one.name} asked={one} was={was?.[one.name]} given={givenIn(was?.[one.name]) ?? found[one.name]} filling={filling} />
  const besides = asked.filter(({ isOptional }) => isOptional)
  return (
    <>
      {asked.filter(({ isOptional }) => !isOptional).map(field)}
      {besides.length > 0 ? (
        <Folded name={<Locale.ChooseBesides />} isOpen={besides.some(({ name }) => was?.[name] !== undefined || found[name] !== undefined)}>
          <div className={styles.values}>{besides.map(field)}</div>
        </Folded>
      ) : null}
    </>
  )
}

/**
 * From which day it holds. Somebody has to say so: one that the motion has is
 * filled in, and nothing is picked where there is none, so that nobody passes
 * over a day that is only in its words.
 */
export function BeginsField({ was, isChosen, filling: { blanks, filled, said, locale } }: { was: From | undefined; /** Somebody has said so before. */ isChosen: boolean; filling: Filling }) {
  const dates = blanks.filter(({ kind }) => kind === 'date')
  const [day] = (filled?.blanks ?? []).flatMap(({ is }) => (is && 'date' in is ? [is.date] : []))
  const on = was && 'is' in was ? String(was.is) : isChosen ? undefined : day
  const days = on ? [] : daysIn(said ?? '', locale)
  const picked = was && 'blank' in was ? `${OF_BLANK}${was.blank}` : on ? ALWAYS : isChosen ? AT_ONCE : dates.length > 0 ? `${OF_BLANK}${dates[0].name}` : undefined
  return (
    <div className={styles.value}>
      <RadioField
        name={BEGINS.from}
        label={<Locale.ChooseBegins />}
        note={days.length > 0 ? undefined : <Locale.ChooseBeginsNote />}
        canBeRefused
        defaultValue={picked}
        items={[{ value: AT_ONCE, label: <Locale.BeginsAtOnce /> }, ...dates.map(({ name }) => ({ value: `${OF_BLANK}${name}`, label: <Locale.ChooseBlankDay name={name} /> })), { value: ALWAYS, label: <Locale.ChooseOnADay /> }]}
      />
      <MotionSays those={days} />
      <div className={styles.own}>
        <TextField name={BEGINS.on} type="date" label={<Locale.ChooseWhichDay />} defaultValue={on} />
      </div>
    </div>
  )
}
