'use client'

import type { ReactNode } from 'react'
import { Field, FieldDescription, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import type from '@fairgarden/design/utils/type.module.css'
import scripted from '@fairgarden/meetings/lib/ui/scripted.module.css'
import { useSaved, type SavedState } from '@fairgarden/meetings/lib/ui/useSaved'
import { LocaleKeep as Locale } from '../_locales'
import { Answers, Do } from '../../../_live/Keeping'

const SAYS: Record<SavedState, ReactNode> = { saved: <Locale.NotesSaved />, saving: <Locale.NotesSaving />, kept: <Locale.NotesKept />, refused: <Locale.NotesRefused /> }

/** Notes about something on the agenda, saved as they are typed. */
export function Notes({ meeting, item, notes, path }: { meeting: string; item: string; notes: string; /** Where they are sent as they are typed. */ path: string }) {
  const { text, state, onType } = useSaved({ name: `meetings-notes-${meeting}-${item}`, text: notes, path })
  return (
    <Do does="notes" about={{ item, from: notes }}>
      <Field name="notes">
        <FieldLabel>
          <Locale.Notes />
        </FieldLabel>
        <Input multiline rows={4} value={text} onValueChange={(value) => onType(String(value))} />
        <FieldDescription>
          <Locale.NotesNote />
        </FieldDescription>
      </Field>
      <p role="status" className={`${type.typeCaption} ${scripted.scripted}`}>
        {/* Of a box with nothing in it there is nothing to say. */}
        {state === 'saved' && !text ? '\u00a0' : SAYS[state]}
      </p>
      <div className={scripted.unscripted}>
        <Answers>
          <Locale.SaveNotes />
        </Answers>
      </div>
    </Do>
  )
}
