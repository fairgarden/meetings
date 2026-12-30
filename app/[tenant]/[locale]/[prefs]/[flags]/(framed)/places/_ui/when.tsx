import type { ReactElement, ReactNode } from 'react'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { bodiesOf, isBodyRef, nameOfBody } from '@fairgarden/meetings/lib/bodies'
import type { Opener, PlaceUse } from '@fairgarden/meetings/lib/kinds'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import type { KnownPlace } from '@fairgarden/meetings/lib/placing'
import type { Site } from '@fairgarden/meetings/lib/site'
import { whyNotComing, type Invited, type Usable } from '@fairgarden/meetings/lib/usable'
import { Locale } from '../../../_locales'

/**
 * Which meetings a place is for, and who can open it, in a few words. Only for
 * whoever books places, chairs, or keeps the minutes: it says who has a key.
 */

const USES = { general: Locale.UseGeneral, annual: Locale.UseAnnual, special: Locale.UseSpecial, board: Locale.UseBoard, executive: Locale.UseExecutive, committees: Locale.UseCommittees }

const WHY = ['not-invited', 'cannot', 'left'] as const

type One = Pick<KnownPlace, 'name' | 'usedFor' | 'openers'>

export interface WhenUsed {
  locale: LanguageTag
  /** "Only for the annual meeting" and "Only Dan W. can open it": nothing of a place that is like any other. */
  under: (one: One) => ReactNode[]
  /** "Dan W." */
  who: (openers: readonly Opener[]) => string
  /** Why a meeting can't be there: "The tool shed: only Dan W. can open it, and Dan W. isn't invited." */
  whyNot: (one: One, why: Usable, invited: Invited) => Promise<ReactElement>
}

/** The words for these places, whose committees are called what the documents call them. */
export const whenUsed = async (site: Site, those: readonly One[], locale: LanguageTag): Promise<WhenUsed> => {
  const words = { locale }
  const list = new Intl.ListFormat(locale)
  const uses = new Set(those.flatMap(({ usedFor }) => usedFor))
  const bodies = [...uses].some((use) => use.startsWith('committee:')) ? await bodiesOf(site) : []
  const called = async (use: PlaceUse) => (use in USES ? USES[use as keyof typeof USES].text({}, words) : Locale.UseCommittee.text({ name: (isBodyRef(use) && nameOfBody(use, bodies)) || use }, words))
  const named = new Map(await Promise.all([...uses].map(async (use) => [use, await called(use)] as const)))
  const somebody = await LocaleApp.AMember.text({}, words)
  const nameOf = ({ name }: Opener) => name ?? somebody
  const who = (openers: readonly Opener[]) => list.format(openers.map(nameOf))
  const whichOf = ({ usedFor }: One) => list.format(usedFor.map((use) => named.get(use) ?? use))
  /** Each reason once, for everybody it holds for. */
  const reasonsOf = async (openers: readonly Opener[], invited: Invited): Promise<string> => {
    const reasons = await Promise.all(
      WHY.flatMap((why) => {
        const its = openers.filter((opener) => whyNotComing(opener, invited) === why)
        const [names, count] = [who(its), its.length]
        return count === 0 ? [] : [why === 'cannot' ? Locale.WhyCannot.text({ names }, words) : (why === 'left' ? Locale.WhyLeft : Locale.WhyNotInvited).text({ names, count }, words)]
      })
    )
    const [one, other] = reasons
    return reasons.length === 2 ? Locale.WhyBoth.text({ one, other }, words) : list.format(reasons)
  }
  return {
    locale,
    under: (one) => [one.usedFor.length > 0 ? <Locale.PlaceOnlyFor uses={whichOf(one)} /> : null, one.openers.length > 0 ? <Locale.PlaceOpenedBy names={who(one.openers)} /> : null],
    who,
    whyNot: async (one, why, invited) => {
      const { name, openers } = one
      if (why === 'not-for-this') return <Locale.CannotFor place={name} uses={whichOf(one)} />
      return <Locale.CannotOpen place={name} names={who(openers)} count={openers.length} reasons={await reasonsOf(openers, invited)} />
    },
  }
}
