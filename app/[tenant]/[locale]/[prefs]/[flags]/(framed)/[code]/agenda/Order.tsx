'use client'

import { useText } from '@fairgarden/localization/locale'
import { Order, type Line } from '@fairgarden/meetings/lib/ui/Order'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { Action } from '@fairgarden/meetings/lib/ui/SendForm'
import { LocaleAgenda } from './_locales'

/** The agenda, to be put in order. */
export function AgendaOrder(those: { lines: readonly Line[]; action: Action; on: OnPage }) {
  return (
    <Order
      {...those}
      label={useText(LocaleAgenda.Label)}
      moveUpLabel={(name) => <LocaleAgenda.MoveUp name={name} />}
      moveDownLabel={(name) => <LocaleAgenda.MoveDown name={name} />}
      movedText={(name, place, count) => <LocaleAgenda.Moved name={name} place={place} count={count} />}
    />
  )
}
