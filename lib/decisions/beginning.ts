import { LocaleTemplates } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/templates/_locales'
import type { LanguageTag } from '../languages.ts'
import { asText } from '../live/rewording.ts'
import { NotDone } from '../not-done.ts'
import type { Who } from '../rights.ts'
import type { Site } from '../site.ts'
import { templateOf, type TemplateSaid } from '../templates.ts'
import { decisionHere } from './carrying.ts'
import { chosenBefore } from './choosing.ts'
import type { Tie } from './kinds.ts'
import { decisionsIn } from './reading.ts'
import { templateFrom } from './templating.ts'

/** What a template of their own begins from: what another has, or a motion that was adopted in somebody's own words, as `decision/{item}`. Undefined where there is no such thing. */
export const beginningFrom = async (site: Site, who: Who, [which, id, ...more]: readonly string[], locale: LanguageTag): Promise<(TemplateSaid & { changes: Tie[] }) | undefined> => {
  if (more.length > 0) return undefined
  // Without what only the app's own has: the words for a project that costs nothing. Those for a committee are nothing without what becomes of its people.
  if (id === undefined) {
    const one = await templateOf(site, which, locale)
    return one?.isForCommittees ? undefined : one
  }
  if (which !== 'decision') return undefined
  const here = await decisionHere(site, who, id).catch((error: unknown) => {
    if (error instanceof NotDone) return undefined
    throw error
  })
  const words = here?.motion ? asText(here.motion, locale) : (here?.item.motion ?? '')
  if (!here || words === '') return undefined
  const [decision] = await decisionsIn(site, [here.held.meeting], locale, { only: id })
  const as = { locale }
  const [money, number, date, person, committee] = await Promise.all([LocaleTemplates.CalledMoney.text({}, as), LocaleTemplates.CalledNumber.text({}, as), LocaleTemplates.CalledDate.text({}, as), LocaleTemplates.CalledPerson.text({}, as), LocaleTemplates.CalledCommittee.text({}, as)])
  const kept = decision.ways.some(({ does }) => does.what === 'kept')
  return templateFrom(decision.title, words, [...chosenBefore(here.item, decision.ways), ...(kept ? [{ what: 'keep' } as const] : [])], { money, number, date, person, committee }, locale)
}
