'use client'

import { useMemo, useState } from 'react'
import { Autocomplete } from '@fairgarden/design/forms/autocomplete'
import { Field, FieldDescription, FieldError, FieldLabel } from '@fairgarden/design/forms/field'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { nameOfZone } from '@fairgarden/meetings/lib/times'
import { useScripted } from '@fairgarden/meetings/lib/ui/scripted'
import { GoneTo, useTyped } from '@fairgarden/meetings/lib/ui/SendForm'
import { LocaleNew } from '../_locales'

const MOST = 60

/** The time zone the organization is in, asked once: the browser's own to begin with, and any other can be typed. Without JavaScript it is a box to type in. */
export function TimeZoneField({ name }: { name: string }) {
  const typed = useTyped(name)?.[0]
  const locale = useLocale()
  const own = useScripted() ? nameOfZone(Intl.DateTimeFormat().resolvedOptions().timeZone, locale) : ''
  const [sought, setSought] = useState('')
  const words = sought.toLowerCase().split(/\s+/).filter(Boolean)
  const zones = useMemo(() => Intl.supportedValuesOf('timeZone').map((zone) => nameOfZone(zone, locale)).sort((one, other) => one.localeCompare(other, locale)), [locale])
  // By the city, or by what the time there is called.
  const found = zones.filter((zone) => words.every((word) => zone.toLowerCase().includes(word))).slice(0, MOST)
  return (
    <GoneTo name={name}>
      <Field name={name}>
        <FieldLabel>
          <LocaleNew.Zone />
        </FieldLabel>
        <Autocomplete
          // Afresh once the browser has said where it is.
          key={own}
          items={found.map((zone) => ({ value: zone }))}
          filter={null}
          defaultValue={typed ?? own}
          onValueChange={(value, { reason }) => setSought(reason === 'input-change' ? value : '')}
          openOnInputClick
          clearLabel={<LocaleNew.ZoneClear />}
          emptyText={<LocaleNew.ZoneNone />}
        />
        <FieldDescription>
          <LocaleNew.ZoneNote />
        </FieldDescription>
        <FieldError />
      </Field>
    </GoneTo>
  )
}
