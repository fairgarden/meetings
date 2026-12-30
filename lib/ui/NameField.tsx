'use client'

import type { ReactNode } from 'react'
import { Autocomplete } from '@fairgarden/design/forms/autocomplete'
import { Field, FieldDescription, FieldError, FieldLabel } from '@fairgarden/design/forms/field'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { GoneTo, useTyped } from './SendForm'

/** Somebody on a list, by their name: picked, or typed whole where nothing can be picked. */
export function NameField({ name, label, note, optional = false, names, defaultValue = '', words, onType }: { name: string; label: ReactNode; note?: ReactNode; /** Said beside its label. */ optional?: boolean; names: readonly string[]; defaultValue?: string; words: { clear: string; show: string; none: string }; onType?: (value: string) => void }) {
  const typed = useTyped(name)?.[0]
  return (
    <GoneTo name={name}>
      <Field name={name}>
        <FieldLabel marker={optional ? <Locale.Optional /> : undefined}>{label}</FieldLabel>
        <Autocomplete items={names.map((value) => ({ value }))} defaultValue={typed ?? defaultValue} openOnInputClick showTrigger triggerLabel={words.show} clearLabel={words.clear} emptyText={words.none} onValueChange={onType && ((value: string) => onType(value))} />
        {note ? <FieldDescription>{note}</FieldDescription> : null}
        <FieldError />
      </Field>
    </GoneTo>
  )
}
