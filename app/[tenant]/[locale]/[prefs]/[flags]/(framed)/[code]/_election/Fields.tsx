import type { ReactNode } from 'react'
import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { MOST_SEATS } from '@fairgarden/meetings/lib/ballots/kinds'
import type { Holder } from '@fairgarden/meetings/lib/holders'
import type { Around } from '@fairgarden/meetings/lib/in-words'
import type { Effect } from '@fairgarden/meetings/lib/kinds'
import type { Position } from '@fairgarden/meetings/lib/planning-rules'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { HeldBy } from '../_item/Standing'
import { Locale as LocaleMeeting } from '../_locales'
import { OTHER_POSITION } from './planned'

/** What is wrong with a box of these. */
export const wordsOfPlanning = async (): Promise<Record<string, string>> => ({
  'needs-seats': await LocaleMeeting.ElectionNeedsSeats.text({ most: MOST_SEATS }),
  'needs-day': await LocaleMeeting.ElectionNeedsDay.text(),
  'needs-later': await LocaleMeeting.ElectionNeedsLater.text(),
})

/** Every position that somebody is elected to, with who has it: each leads to the form for it. */
export function WhichPosition({ code, positions, holders, around }: { code: string; positions: readonly Position[]; /** Undefined where it could not be asked. */ holders: readonly Holder[] | undefined; around: Around }) {
  const row = (id: string, title: ReactNode, note: ReactNode, isOther = false) => (
    <IndexRow key={id}>
      <IndexRowTitle render={<h2 />}>
        <RowLink href={`/${code}/add/election/${encodeURIComponent(id)}`}>{title}</RowLink>
      </IndexRowTitle>
      {isOther ? <IndexRowDek>{note}</IndexRowDek> : <IndexRowMeta>{note}</IndexRowMeta>}
    </IndexRow>
  )
  return (
    <IndexRows kind="article">
      <RowsList>
        {positions.map(({ id, title }) => row(id, title, <HeldBy position={id} holders={holders} around={around} />))}
        {row(OTHER_POSITION, <LocaleMeeting.ElectionOtherPosition />, <LocaleMeeting.ElectionOtherPositionNote />, true)}
      </RowsList>
    </IndexRows>
  )
}

/** How many are elected, what for, and from when until when: the same as it is planned, and as that is changed. */
export function ElectionFields({ was, seats = 1, years }: { was?: Extract<Effect, { what: 'office' }>; /** What to begin with. */ seats?: number; /** How long a term is, by the documents. */ years: number | null | undefined }) {
  return (
    <>
      <TextField name="seats" label={<LocaleMeeting.ElectionSeats />} numeric chars={4} most={2} defaultValue={was?.seats ?? seats} />
      <RadioField
        name="kind"
        label={<LocaleMeeting.ElectionKind />}
        defaultValue={was?.kind ?? 'term'}
        items={[
          { value: 'term', label: <LocaleMeeting.ElectionKindTerm /> },
          { value: 'vacancy', label: <LocaleMeeting.ElectionKindVacancy />, note: <LocaleMeeting.ElectionKindVacancyNote /> },
        ]}
      />
      <TextField name="from" type="date" label={<LocaleMeeting.ElectionFrom />} note={<LocaleMeeting.ElectionFromNote />} optional defaultValue={was?.from} />
      <TextField name="until" type="date" label={<LocaleMeeting.ElectionUntil />} note={years ? <LocaleMeeting.ElectionUntilNoteTerm years={years} /> : <LocaleMeeting.ElectionUntilNote />} optional defaultValue={was?.until} />
    </>
  )
}
