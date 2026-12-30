'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { Button, type ButtonProps } from '@fairgarden/design/actions/button'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import { Pressed, SendForm, useIsPressed, type Action } from '@fairgarden/meetings/lib/ui/SendForm'

interface Kept {
  press: Action
  on: OnPage
  says: Readonly<Record<string, string>>
}
const KeepingContext = createContext<Kept | undefined>(undefined)

/** What every button here is sent with, so that each says only what it does. */
export const Keeping = ({ press, on, says, children }: Kept & { children: ReactNode }) => <KeepingContext value={{ press, on, says }}>{children}</KeepingContext>

const useKeeping = (): Kept => {
  const kept = useContext(KeepingContext)
  if (!kept) throw new Error('This is only for a page of a meeting that is being held')
  return kept
}

type With = Readonly<Record<string, string | number | undefined>>
const Said = ({ does, about = {} }: { does: string; about?: With }) => (
  <>
    <input type="hidden" name="do" value={does} />
    {Object.entries(about).map(([name, value]) => (value === undefined ? null : <input key={name} type="hidden" name={name} value={value} />))}
  </>
)

/** Something to fill in, or several buttons of which each is another answer to the same. */
export function Do({ does, about, submit, inline, children }: { does: string; about?: With; /** On the one button at its end, where the buttons aren't among what is in it. */ submit?: ReactNode; inline?: boolean; children?: ReactNode }) {
  const { press, on, says } = useKeeping()
  return (
    <SendForm action={press} on={on} says={says} submit={submit} button={{ variant: 'outline' }} as={[does, about?.item, about?.motion].filter(Boolean).join(' ')} inline={inline}>
      <Said does={does} about={about} />
      {children}
    </SendForm>
  )
}

/** A button inside a `Do`: one answer of several, by its name and value, or the only one there is. */
export const Answers = ({ name = '', value = '', solid = false, size, icon, label, children, disabled }: { name?: string; value?: string; solid?: boolean; size?: ButtonProps['size']; icon?: ButtonProps['icon']; /** For somebody who hears the page, where what is on it is not enough to know. */ label?: string; children: ReactNode; disabled?: boolean }) => {
  const isPressed = useIsPressed(name, value)
  return (
    <Button type="submit" name={name || undefined} value={name ? value : undefined} variant={solid ? 'solid' : 'outline'} size={size} icon={icon} aria-label={label} disabled={disabled} aria-busy={isPressed || undefined}>
      {isPressed ? <Pressed>{children}</Pressed> : children}
    </Button>
  )
}

/** One thing to do, on a button. */
export function Press({ does, about, variant = 'outline', size, icon, label, disabled, children }: { does: string; about?: With; variant?: 'solid' | 'outline' | 'text'; size?: ButtonProps['size']; icon?: ButtonProps['icon']; /** For somebody who hears the page, where what is on it is not enough to know. */ label?: string; disabled?: boolean; children: ReactNode }) {
  const { press, on, says } = useKeeping()
  return (
    <SendForm action={press} on={on} says={says} submit={children} button={{ variant, size, icon, disabled, ...(label ? { 'aria-label': label } : {}) }} inline="row">
      <Said does={does} about={about} />
    </SendForm>
  )
}
