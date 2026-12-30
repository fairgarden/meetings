'use client'

import { useText } from '@fairgarden/localization/locale'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import { Order, type Line } from '@fairgarden/meetings/lib/ui/Order'
import type { Action } from '@fairgarden/meetings/lib/ui/SendForm'
import { LocaleTemplates } from '../_locales'

/** The templates, to be put in the order they are offered in. */
export function TemplatesOrder(those: { lines: readonly Line[]; action: Action; on: OnPage }) {
  return (
    <Order
      {...those}
      label={useText(LocaleTemplates.Label)}
      moveUpLabel={(name) => <LocaleTemplates.MoveNameUp name={name} />}
      moveDownLabel={(name) => <LocaleTemplates.MoveNameDown name={name} />}
      movedText={(name, place, count) => <LocaleTemplates.MovedName name={name} place={place} count={count} />}
    />
  )
}
