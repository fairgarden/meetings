import { Locale } from '@fairgarden/meetings/app/_locales'
import { CURRENCY, moneyInWords, valueInWords, type Filled } from '../blanks.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from '../languages.ts'
import type { HeldMotion } from '../live/held.ts'
import { asText } from '../live/rewording.ts'
import { thatIs } from '../motion-sentences.ts'
import { asDate, isTime } from '../times.ts'
import { valueFrom } from './decided.ts'
import type { Doer, From, Given, Setting, Tie } from './kinds.ts'

/** What there is of a decision, in words: the same on a page, in an email, and on paper. */

/** "1 month", "2 months", and as the documents have it for what no language has a rule for: "3 plots". */
const withUnit = (is: number, unit: string, locale: LanguageTag): string => {
  const one = unit.toLowerCase().replace(/s$/, '')
  return Intl.supportedValuesOf('unit').includes(one) ? new Intl.NumberFormat(locale, { style: 'unit', unit: one, unitDisplay: 'long' }).format(is) : `${new Intl.NumberFormat(locale).format(is)} ${unit}`
}

/** "$30", "10 days", "Every month", "Yes", "6:30 PM" */
export const valueOfSetting = (is: Given, { type, unit, choices }: Pick<Setting, 'type' | 'unit' | 'choices'>, locale: LanguageTag): string | Promise<string> => {
  if (typeof is === 'boolean') return (is ? Locale.SettingYes : Locale.SettingNo).text({}, { locale })
  if (type === 'choice') return choices?.find(({ id }) => id === is)?.label ?? String(is)
  if (typeof is === 'string') return type === 'time' && isTime(is) ? new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`2000-01-01T${is}:00Z`)) : is
  if (type === 'money') return [moneyInWords(is, CURRENCY, locale), unit].filter(Boolean).join(' ')
  return unit ? withUnit(is, unit, locale) : new Intl.NumberFormat(locale).format(is)
}

export const nameOfDoer = (doer: Doer): string => ('position' in doer ? doer.position : 'person' in doer ? doer.name : doer.committee.title)

/** What a motion says, as a sentence of its own, for whoever is told of it: "That the dues be $30 a year." Null where it has no words. */
export const thatWords = async (motion: Pick<HeldMotion, 'words' | 'filled'>): Promise<string | null> => {
  const words = asText(motion, DEFAULT_LANGUAGE)
  return words ? thatIs(words, DEFAULT_LANGUAGE) : null
}

/** "It takes effect on March 1, 2027." */
export const takesEffectOn = (day: string, locale: LanguageTag): Promise<string> => Locale.TakesEffect.text({ date: asDate(day) }, { locale })

/**
 * What is to come of a motion, in a sentence or two for each, for whoever has
 * the agenda before them: as much as is known of it so far. `days` has when each
 * draft takes effect.
 */
export const tiesInWords = async (ties: readonly Tie[], { filled, days, locale }: { filled: Filled | null; days?: ReadonlyMap<string, string>; locale: LanguageTag }): Promise<string[]> => {
  const words = { locale }
  const known = (from: From) => valueFrom(from, filled, (is) => valueInWords(is, locale))
  const beginning = async (begins: From | undefined): Promise<string[]> => {
    if (!begins) return []
    const day = known(begins)
    return [day ? await takesEffectOn(String(day.is), locale) : await Locale.TakesEffectOpen.text({ name: 'blank' in begins ? begins.blank : '' }, words)]
  }
  const said = await Promise.all(
    ties.map(async (tie): Promise<string[]> => {
      if (tie.what === 'keep') return []
      if (tie.what === 'write') return [await Locale.TieSaysWrite.text({}, words)]
      if (tie.what === 'draft') {
        const day = days?.get(tie.draft)
        return [await Locale.TieSaysDraft.text({ title: tie.title }, words), ...(day ? [await takesEffectOn(day, locale)] : [])]
      }
      if (tie.what === 'service') {
        const { action, values, begins } = tie
        const given = action.asks.flatMap(({ name, title }) => {
          const value = values[name] && known(values[name])
          return value ? [`${title}: ${value.says}`] : []
        })
        return [await Locale.TieSaysService.text({ what: given.length > 0 ? `${action.title} (${given.join('; ')})` : action.title }, words), ...(await beginning(begins))]
      }
      const { setting, value, begins } = tie
      const its = { what: `${setting.title}: ${setting.label}`, from: await valueOfSetting(setting.value, setting, locale) }
      const to = known(value)
      return [to ? await Locale.TieSaysSetting.text({ ...its, to: to.says }, words) : await Locale.TieSaysSettingOpen.text({ ...its, name: 'blank' in value ? value.blank : '' }, words), ...(await beginning(begins))]
    })
  )
  return said.flat()
}
