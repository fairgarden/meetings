'use client'

import { useText } from '@fairgarden/localization/locale'
import { Order, type Line } from '@fairgarden/meetings/lib/ui/Order'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { Action } from '@fairgarden/meetings/lib/ui/SendForm'
import { LocalePlaces } from '../_locales'

/** The places, to be put in the order they are asked in. */
export function PlacesOrder(those: { lines: readonly Line[]; action: Action; on: OnPage }) {
  return (
    <Order
      {...those}
      label={useText(LocalePlaces.Label)}
      moveUpLabel={(name) => <LocalePlaces.MoveNameUp name={name} />}
      moveDownLabel={(name) => <LocalePlaces.MoveNameDown name={name} />}
      movedText={(name, place, count) => <LocalePlaces.MovedName name={name} place={place} count={count} />}
    />
  )
}
