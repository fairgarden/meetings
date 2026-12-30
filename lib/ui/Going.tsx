'use client'

import { useEffect, useRef, type FocusEvent, type FormEvent, type ReactNode } from 'react'
import styles from './page.module.css'

/**
 * Entries that each go from the page once their button is pressed. Whoever
 * pressed one goes on at the one that is in its place by then, or at the
 * title of the page where none is left: a browser would have them nowhere.
 */
export function Going({ children }: { children?: ReactNode }) {
  const inside = useRef<HTMLDivElement>(null)
  const sent = useRef<number>(undefined)
  const buttons = () => [...(inside.current?.querySelectorAll<HTMLButtonElement>('button[type="submit"]') ?? [])]
  useEffect(() => {
    if (sent.current === undefined || document.activeElement !== document.body) return
    const left = buttons()
    const title = inside.current?.closest('main')?.querySelector<HTMLElement>('h1')
    const next = left[Math.min(sent.current, left.length - 1)]
    sent.current = undefined
    if (next) return next.focus()
    title?.setAttribute('tabindex', '-1')
    title?.focus()
  })
  const onSubmit = (event: FormEvent) => void (sent.current = buttons().indexOf((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement))
  const onFocus = (_: FocusEvent) => void (sent.current = undefined)
  return (
    <div ref={inside} className={styles.going} onSubmit={onSubmit} onFocus={onFocus}>
      {children}
    </div>
  )
}
