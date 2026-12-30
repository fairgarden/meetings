'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@fairgarden/design/actions/button'
import { useText } from '@fairgarden/localization/locale'
import { useTakesLong } from '@fairgarden/meetings/lib/ui/in-the-room'
import { Pressed, Why } from '@fairgarden/meetings/lib/ui/SendForm'
import { LocalePass as Locale } from './_locales'
import styles from './pass.module.css'

/** The buttons of a form that is nothing else: the one that was pressed says so, and after a while that nothing answers. */
export function Tells({ page, buttons }: { page: string; buttons: readonly { is?: string; solid?: boolean; label: ReactNode }[] }) {
  const { pending, data } = useFormStatus()
  const isLong = useTakesLong(pending)
  const says = useText(Locale.TakesLong)
  return (
    <div className={styles.buttons}>
      {isLong ? <Why error="long" page={page} says={{ long: says }} /> : null}
      {buttons.map(({ is, solid = false, label }) => {
        const isPressed = pending && (data?.get('is') ?? undefined) === is
        return (
          <Button key={is ?? ''} type="submit" name={is && 'is'} value={is} variant={solid ? 'solid' : 'outline'} size="lg" aria-busy={isPressed || undefined}>
            {isPressed ? <Pressed>{label}</Pressed> : label}
          </Button>
        )
      })}
    </div>
  )
}
