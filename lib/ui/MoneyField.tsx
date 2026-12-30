'use client'

import type { ReactNode } from 'react'
import { CurrencyField, readAmount } from '@fairgarden/design/forms/currency-field'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { GoneTo, useTyped, useWrong } from './SendForm'

/** An amount of money. What is posted is read with `readAmount`. */
export function MoneyField({ name, label, note, currency, defaultValue = null, onAmount }: { name: string; label: string; note?: ReactNode; currency: string; defaultValue?: number | null; onAmount?: (amount: number | null) => void }) {
  const wrong = useWrong(name)
  const locale = useLocale()
  const typed = useTyped(name)?.[0]
  const was = typed === undefined ? defaultValue : readAmount(typed, locale, currency)
  return (
    <GoneTo name={name}>
      <CurrencyField name={name} label={label} description={note} error={wrong} limitError={<Locale.MoneyLimit />} currency={currency} min={0} defaultValue={Number.isNaN(was) ? null : was} onValueChange={onAmount} />
    </GoneTo>
  )
}
