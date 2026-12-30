'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { RadioField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { useScripted } from '@fairgarden/meetings/lib/ui/scripted'
import { useTyped } from '@fairgarden/meetings/lib/ui/SendForm'

/**
 * What kind of meeting is picked on the form, for the question further down
 * that goes by it: some places are only for the annual meeting. Without
 * JavaScript every place can be picked, and the server says which can't be.
 */

const FIRST = 'regular'
const Kind = createContext<{ kind: string; pick: (kind: string) => void }>({ kind: FIRST, pick: () => {} })

export function ByKind({ children }: { children: ReactNode }) {
  const typed = useTyped('kind')?.[0]
  const [kind, pick] = useState(typed ?? FIRST)
  return <Kind value={useMemo(() => ({ kind, pick }), [kind])}>{children}</Kind>
}

export function KindField({ label, items }: { label: ReactNode; items: readonly Choice[] }) {
  const { kind, pick } = useContext(Kind)
  return <RadioField name="kind" label={label} beside items={items} value={kind} onPick={pick} />
}

/** Where it is. A place that isn't for the kind that is picked stays where it is on the list, and can't be picked: nothing on the page moves, and what was picked comes back with the kind it is for. */
export function PlaceField({ label, note, items, defaultValue, cannot }: { label: ReactNode; note?: ReactNode; items: readonly Choice[]; defaultValue: string; /** For each kind, the places that a meeting of it can't be at. */ cannot: Readonly<Record<string, readonly string[]>> }) {
  const { kind } = useContext(Kind)
  const typed = useTyped('where')?.[0]
  const [picked, pick] = useState(typed ?? defaultValue)
  const isScripted = useScripted()
  const isOff = (value: string) => isScripted && cannot[kind]?.includes(value) === true
  const value = isOff(picked) ? items.find((one) => !isOff(one.value))?.value : picked
  return <RadioField name="where" label={label} note={note} items={items.map((one) => ({ ...one, disabled: isOff(one.value) }))} value={value} canBeRefused onPick={pick} />
}
