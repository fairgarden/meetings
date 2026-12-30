import type { ReactNode } from 'react'
import { Fieldset, FieldsetLegend } from '@fairgarden/design/forms/fieldset'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { bodiesOf, isBodyRef, isSameBody, MEMBERSHIP, nameOfBody, type BodyRef } from '@fairgarden/meetings/lib/bodies'
import { askForRoster } from '@fairgarden/meetings/lib/meetings'
import { COMMITTEES, MOST, ONLY, OPENER_BOXES } from '@fairgarden/meetings/lib/place-forms'
import type { KnownPlace } from '@fairgarden/meetings/lib/placing'
import type { Site } from '@fairgarden/meetings/lib/site'
import { ChecksField, RadioField, TextField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { LocalePlaces } from '../_locales'
import styles from './places.module.css'
import { RestroomFields, WheelchairField } from './questions'

const Part = ({ title, note, children }: { title: ReactNode; note: ReactNode; children: ReactNode }) => (
  <Fieldset>
    <FieldsetLegend>{title}</FieldsetLegend>
    <Note>{note}</Note>
    {children}
  </Fieldset>
)

/** Which meetings it is for: each kind there is, and each committee by what the documents call it. */
async function UsedFor({ site, was }: { site: Site; was: KnownPlace['usedFor'] }) {
  const bodies = await bodiesOf(site)
  const own = was.flatMap((use): BodyRef[] => (use.startsWith('committee:') && isBodyRef(use) ? [use] : []))
  // As it was written down, also where the documents have it by another id now.
  const committees = [...own, ...bodies.map(({ ref }) => ref).filter((ref) => ref.startsWith('committee:') && !own.some((one) => isSameBody(one, ref)))]
  const items: Choice[] = [
    { value: 'general', label: <LocalePlaces.UseGeneral /> },
    { value: 'annual', label: <LocalePlaces.UseAnnual /> },
    { value: 'special', label: <LocalePlaces.UseSpecial /> },
    { value: 'board', label: <LocalePlaces.UseBoard /> },
    { value: 'executive', label: <LocalePlaces.UseExecutive /> },
    { value: COMMITTEES, label: <LocalePlaces.UseCommittees /> },
    ...committees.map((ref) => ({ value: ref, label: nameOfBody(ref, bodies) ?? ref })),
  ]
  return (
    <>
      <RadioField
        name="for"
        label={<LocalePlaces.For />}
        defaultValue={was.length > 0 ? ONLY : 'any'}
        items={[
          { value: 'any', label: <LocalePlaces.ForAny /> },
          { value: ONLY, label: <LocalePlaces.ForOnly /> },
        ]}
      />
      <div className={styles.uses}>
        <ChecksField name="use" label={<LocalePlaces.ForWhich />} defaultValue={was} items={items} />
      </div>
    </>
  )
}

/** Who can open it: by their name in the members' list, as somebody has a key and not an office. */
async function Openers({ site, was }: { site: Site; was: KnownPlace['openers'] }) {
  const roster = await askForRoster(site, MEMBERSHIP)
  const names = (roster?.people ?? []).flatMap(({ account, name }) => (name && !was.some((one) => one.account === account) ? [name] : [])).sort((one, other) => one.localeCompare(other))
  const words = { clear: await LocalePlaces.Clear.text(), show: await LocalePlaces.ShowNames.text(), none: await LocalePlaces.NoSuchName.text() }
  return (
    <>
      <RadioField
        name="opens"
        label={<LocalePlaces.Opens />}
        defaultValue={was.length > 0 ? ONLY : 'anybody'}
        items={[
          { value: 'anybody', label: <LocalePlaces.OpensAnybody /> },
          { value: ONLY, label: <LocalePlaces.OpensOnly />, note: <LocalePlaces.OpensNote /> },
        ]}
      />
      <div className={styles.openers}>
        {was.length > 0 ? <ChecksField name="opener" label={<LocalePlaces.OpenersNow />} defaultValue={was.map(({ account }) => account)} items={was.map(({ account, name }) => ({ value: account, label: name ?? <LocaleApp.AMember /> }))} /> : null}
        {/* Once somebody is there, another is one more. */}
        {OPENER_BOXES.slice(Math.min(was.length, 1)).map((box, nth) => {
          const isMore = was.length > 0 || nth > 0
          return <NameField key={box} name={box} label={isMore ? <LocalePlaces.OpenerOther /> : <LocalePlaces.Opener />} optional={isMore} note={nth > 0 ? undefined : roster ? <LocalePlaces.OpenerNote /> : <LocalePlaces.OpenerNotAsked />} names={names} words={words} />
        })}
      </div>
    </>
  )
}

/** All there is to say of a place: what everybody is told who is to go there, and what is for whoever books it. Only its name has to be there. */
export function PlaceFields({ site, was }: { site: Site; was?: KnownPlace }) {
  return (
    <>
      <TextField name="name" label={<LocalePlaces.Name />} note={<LocalePlaces.NameNote />} most={MOST.name} defaultValue={was?.name} />
      <TextField name="address" label={<LocalePlaces.Address />} optional most={MOST.address} defaultValue={was?.address} />
      <TextField name="door" label={<LocalePlaces.Door />} note={<LocalePlaces.DoorNote />} optional lines={2} most={MOST.door} defaultValue={was?.door} />
      <WheelchairField was={was?.wheelchair} />
      <RestroomFields was={was?.restroom} note={was?.restroomNote} />
      <Note>
        <LocalePlaces.Everybody />
      </Note>
      <Part title={<LocalePlaces.When />} note={<LocalePlaces.WhenNote />}>
        <UsedFor site={site} was={was?.usedFor ?? []} />
        <Openers site={site} was={was?.openers ?? []} />
      </Part>
      <Part title={<LocalePlaces.Booking />} note={<LocalePlaces.Bookers />}>
        <ChecksField name="ours" label={<LocalePlaces.OursLabel />} defaultValue={was?.ours ? ['yes'] : []} items={[{ value: 'yes', label: <LocalePlaces.Ours />, note: <LocalePlaces.OursNote /> }]} />
        <TextField name="contact-name" label={<LocalePlaces.Contact />} optional most={MOST.contact} defaultValue={was?.contactName} />
        <TextField name="contact-phone" label={<LocalePlaces.ContactPhone />} optional type="tel" most={MOST.phone} defaultValue={was?.contactPhone} />
        <TextField name="contact-email" label={<LocalePlaces.ContactEmail />} optional type="email" most={MOST.email} defaultValue={was?.contactEmail} />
        <TextField name="holds" label={<LocalePlaces.Holds />} optional numeric chars={6} defaultValue={was?.holds} />
        <TextField name="note" label={<LocalePlaces.Note />} note={<LocalePlaces.NoteExample />} optional lines={3} most={MOST.note} defaultValue={was?.note} />
      </Part>
    </>
  )
}
