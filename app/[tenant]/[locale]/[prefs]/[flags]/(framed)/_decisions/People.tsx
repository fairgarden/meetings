import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { PEOPLE } from '@fairgarden/meetings/lib/decisions/people'
import { peopleOf } from '@fairgarden/meetings/lib/effects'
import { isOfOffice, MOST, theirsOf, type Changeable, type EffectHow } from '@fairgarden/meetings/lib/item-forms'
import type { Effect } from '@fairgarden/meetings/lib/kinds'
import { Link } from '@fairgarden/meetings/lib/link'
import { namesOfThose, type Named } from '@fairgarden/meetings/lib/naming'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { wordsOfPicking } from '../../_ballot/words'
import { Locale } from '../../_locales'
import type { Changing } from './Ties'

/** Who joins a committee or leaves it, and who holds a position, once a motion is adopted. */

export const PEOPLE_TITLE: Record<EffectHow, ReactNode> = {
  joined: <Locale.PeopleJoined />,
  left: <Locale.PeopleLeft />,
  created: <Locale.PeopleCreated />,
  filled: <Locale.PeopleFilled />,
  resigned: <Locale.PeopleResigned />,
  removed: <Locale.PeopleRemoved />,
}

/** What is asked of one of them. */
export async function PeopleFields({ body, how, was, there, locale }: { body: string; how: EffectHow; /** What somebody said before. */ was: Effect | null; there: Changeable & { people: readonly Named[] }; locale: string }) {
  const { positions, committees } = theirsOf(body, there, how)
  const [names, words] = [namesOfThose(there.people, locale), await wordsOfPicking()]
  const same = was?.how === how ? was : null
  const position = same?.what === 'office' ? same.position : undefined
  const committee = same?.what === 'committee' ? same.committee : undefined
  const [first, ...others] = same ? peopleOf(same).flatMap(({ name }) => name ?? []) : []
  const isPicked = how !== 'created' && committees.length > 1
  return (
    <>
      {isOfOffice(how) ? (
        positions.length > 0 ? (
          <RadioField name="position" label={<Locale.PeoplePosition />} beside canBeRefused defaultValue={position?.id} items={positions.map(({ id, title }) => ({ value: id, label: title }))} />
        ) : (
          <TextField name="position" label={<Locale.PeoplePosition />} note={<>{there.isUnread ? <Locale.PositionsUnread /> : null} <Locale.PeoplePositionNote /></>} most={MOST.name} defaultValue={position?.title} />
        )
      ) : how === 'created' ? (
        <TextField name="committee" label={<Locale.PeopleCommitteeName />} most={MOST.name} defaultValue={committee?.name} />
      ) : isPicked ? (
        <RadioField name="committee" label={<Locale.PeopleCommittee />} beside canBeRefused defaultValue={committee?.id} items={committees.map(({ id, name }) => ({ value: id, label: name }))} />
      ) : committees.length === 1 ? null : (
        <TextField name="committee" label={<Locale.PeopleCommittee />} most={MOST.name} defaultValue={committee?.name} />
      )}
      <NameField name="who" label={<Locale.PeopleWho />} note={<Locale.PeopleWhoNote />} optional={how === 'created'} names={names} words={words} defaultValue={first} />
      <TextField name="others" label={<Locale.PeopleOthers />} note={<Locale.PeopleOthersNote />} optional lines={3} most={MOST.about} defaultValue={others.join('\n')} />
    </>
  )
}

/** The names of whoever it is about, as somebody says them one after the other. */
export const namesOf = async (effect: Pick<Effect, 'who' | 'names' | 'others'>, names: ReadonlyMap<string, string>, locale: string): Promise<string> => {
  const nobodys = await LocaleApp.AMember.text()
  return new Intl.ListFormat(locale).format(peopleOf(effect).map(({ account, name }) => (account && names.get(account)) ?? name ?? nobodys))
}

/** What it changes, in a sentence. An election says it by itself. */
export async function PeopleSaid({ effect, names, locale }: { effect: Effect; names: ReadonlyMap<string, string>; locale: string }) {
  const those = await namesOf(effect, names, locale)
  if (effect.what === 'office') {
    const position = effect.position.title
    if (effect.how === 'elected') return null
    return effect.how === 'filled' ? <Locale.WillFilled names={those} position={position} /> : effect.how === 'resigned' ? <Locale.WillResigned names={those} position={position} /> : <Locale.WillRemoved names={those} position={position} />
  }
  const committee = effect.committee.name
  if (effect.how === 'created') return those ? <Locale.WillCreated names={those} committee={committee} /> : <Locale.WillCreatedEmpty committee={committee} />
  return effect.how === 'joined' ? <Locale.WillJoined names={those} committee={committee} /> : <Locale.WillLeft names={those} committee={committee} />
}

/** The same, for whoever may say something else, or nothing. */
export const PeopleTie = ({ effect, names, locale, changing: { base, on, remove } }: { effect: Effect; names: ReadonlyMap<string, string>; locale: string; changing: Changing }) => (
  <Stack>
    <p>
      <PeopleSaid effect={effect} names={names} locale={locale} />
    </p>
    <SendForm
      action={remove(PEOPLE)}
      on={on}
      inline="row"
      submit={<Locale.TieRemove />}
      button={{ variant: 'outline' }}
      besides={
        <Button variant="outline" nativeButton={false} render={<Link href={`${base}/${PEOPLE}/${effect.how}`} />}>
          <Locale.TieChange />
        </Button>
      }
    />
  </Stack>
)
