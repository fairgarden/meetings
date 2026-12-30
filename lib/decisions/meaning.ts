import { Locale as LocaleAll } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { LanguageTag } from '../languages.ts'
import { withOneEnd } from '../motion-words.ts'
import type { WaySays } from './kinds.ts'
import type { Way } from './reading.ts'
import { nameOfDoer, takesEffectOn, valueOfSetting } from './words.ts'

/** Whether what was decided is so by now, is still to come, or isn't to be: what is not in force yet is never told as if it were. */
export type Time = 'done' | 'to-come' | 'not'
const TIMES: Partial<Record<WaySays['state'], Time>> = { 'in-force': 'done', done: 'done', 'something-else': 'not', 'given-up': 'not', refused: 'not' }
export const timeOf = ({ says }: Pick<Way, 'says'>): Time => (says ? (TIMES[says.state] ?? 'to-come') : 'to-come')

const meant = async ({ does, says }: Pick<Way, 'does' | 'says'>, locale: LanguageTag): Promise<string> => {
  const words = { locale }
  const when = timeOf({ says })
  const day = when !== 'done' && 'begins' in does && does.begins ? [await takesEffectOn(does.begins, locale)] : []
  if (does.what === 'setting') {
    const { setting, value } = does
    return [await LocaleAll.MeansSetting.text({ when, what: `${setting.title}: ${setting.label}`, from: await valueOfSetting(setting.value, setting, locale), to: value.says }, words), ...day].join(' ')
  }
  if (does.what === 'service') {
    const { action, values } = does
    const given = action.asks.flatMap(({ name, title }) => (values[name] ? [`${title}: ${values[name].says}`] : []))
    return [await LocaleAll.MeansService.text({ when, what: given.length > 0 ? `${action.title} (${given.join('; ')})` : action.title }, words), ...day].join(' ')
  }
  if (does.what === 'draft') {
    const title = says?.draft?.title ?? does.title
    return title ? LocaleAll.MeansDraft.text({ when, title }, words) : LocaleAll.MeansWritten.text({}, words)
  }
  if (does.what === 'hand') return does.doer ? LocaleAll.MeansHand.text({ who: nameOfDoer(does.doer) }, words) : LocaleAll.MeansSomebody.text({}, words)
  return does.what === 'kept' ? LocaleAll.MeansNothing.text({}, words) : LocaleAll.MeansVoted.text({ when }, words)
}
/** What a decision was taken to mean, a sentence or two for each thing that comes of it: for everybody to read beside the words that were adopted. */
export const meaningOf = async (way: Pick<Way, 'does' | 'says'>, locale: LanguageTag): Promise<string> => withOneEnd(await meant(way, locale))
