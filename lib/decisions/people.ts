import { effectIn, EFFECTS, theirsOf, changeableAt, type EffectHow } from '../item-forms.ts'
import { NotTaken } from '../acting.ts'
import type { Effect } from '../kinds.ts'
import type { Named } from '../naming.ts'
import { NotDone } from '../not-done.ts'
import type { Site } from '../site.ts'

/** What a motion changes about who does what, chosen where everything else that it can change is: `people/joined`. */

export const PEOPLE = 'people'
export const howIn = (segment: string | undefined): EffectHow | undefined => EFFECTS.find((one) => one === segment)

/** What somebody chose at such an address. Undefined where that is of something else. */
export const peopleChosen = async (site: Site, form: FormData, { body, path, people }: { body: string; path: string; people: readonly Named[] }): Promise<Effect | undefined> => {
  const [what, segment, ...more] = path.split('/')
  if (what !== PEOPLE) return undefined
  const how = howIn(segment)
  const theirs = theirsOf(body, await changeableAt(site), how)
  if (!how || more.length > 0 || !theirs.hows.includes(how)) throw new NotDone('gone')
  const read = effectIn(form, how, { ...theirs, people })
  if ('wrong' in read) throw new NotTaken(read.wrong)
  return read.effect
}
