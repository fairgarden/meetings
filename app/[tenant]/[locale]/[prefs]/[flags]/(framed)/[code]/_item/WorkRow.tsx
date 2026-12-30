'use client'

import { useState } from 'react'
import type { Due } from '@fairgarden/meetings/lib/kinds'
import { boxesOf, chosenIn } from '@fairgarden/meetings/lib/referrals/work-boxes'
import { asMonth } from '@fairgarden/meetings/lib/times'
import { SelectField, Sure, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { isCalledLike } from '@fairgarden/meetings/lib/year/called'
import { Locale as LocaleMeeting } from '../_locales'

export interface Option {
  value: string
  label: string
}
/** Something that the year has for a committee, and the next month it does. */
export interface KnownWork {
  title: string
  month: string
  policy: string
}
interface Props {
  id: string
  /** How many letters what is to be done has at most. */
  most: number
  months: readonly Option[]
  isFirst?: boolean
  was?: { title: string; due: Due | null; /** What the documents call the year, where it is from that. */ policy: string | null }
  /** What comes by itself, to say so as somebody types the same. */
  known?: readonly KnownWork[]
}

/** One thing to do, with the month it is done in, or a day. */
export function WorkRow({ id, most, months, isFirst = false, was, known = [] }: Props) {
  const { what, month, when } = boxesOf(id)
  const [typed, setTyped] = useState('')
  const same = typed.trim().length > 3 ? known.find(({ title }) => isCalledLike(title, typed)) : undefined
  const due = was?.due ?? null
  return (
    <Stack>
      <Stack tight>
        <TextField name={what} label={<LocaleMeeting.WorkWhat />} note={isFirst ? <LocaleMeeting.WorkWhatNote /> : was?.policy ? <LocaleMeeting.WorkByYear policy={was.policy} /> : undefined} optional={!isFirst && !was} most={most} defaultValue={was?.title} onType={known.length > 0 ? setTyped : undefined} />
        <div aria-live="polite">
          {same ? (
            <Note>
              <LocaleMeeting.WorkKnown policy={same.policy} task={same.title} date={asMonth(same.month)} />
            </Note>
          ) : null}
        </div>
        {isFirst ? (
          <Sure name="again">
            <LocaleMeeting.WorkKnownSure />
          </Sure>
        ) : null}
      </Stack>
      <SelectField name={month} label={<LocaleMeeting.WorkWhen />} items={months} defaultValue={chosenIn(due)} />
      <Folded name={<LocaleMeeting.WorkOnADay />} isOpen={due !== null && 'day' in due}>
        <TextField name={when} type="date" label={<LocaleMeeting.WorkDay />} note={<LocaleMeeting.WorkDayNote />} optional defaultValue={due && 'day' in due ? due.day : undefined} />
      </Folded>
    </Stack>
  )
}
