'use client'

import { useEffect, useOptimistic, useState, useTransition, type ReactNode } from 'react'
import { SortableList } from '@fairgarden/design/data/sortable-list'
import { whatMoved } from '@fairgarden/meetings/lib/agenda-order'
import { STAYS, WHOSE, type Answer, type OnPage } from '@fairgarden/meetings/lib/kept-form'
import { orUnsent } from './or-unsent'
import { Why, type Action } from './SendForm'
import styles from './order.module.css'

/** A row by what it is called, which its buttons say. */
export interface Line {
  id: string
  name: string
  row: ReactNode
}

/**
 * A list to be put in order by its buttons or by dragging. Each move is saved
 * by itself, and shows before it is: one that was not taken goes back to where
 * it was. They are saved one after the other, so of two quick ones the second
 * has yet to be sent for a moment. Whoever leaves the site by then is asked by
 * the browser whether they mean it; on another page of it the second is sent
 * all the same.
 */
export function Order({
  lines,
  action,
  on,
  ...words
}: {
  lines: readonly Line[]
  /** It is given which row as `line`, and which it comes after now as `after`: empty where it is the first. */
  action: Action
  on: OnPage
  label: string
  moveUpLabel: (name: string) => ReactNode
  moveDownLabel: (name: string) => ReactNode
  movedText: (name: string, place: number, count: number) => ReactNode
}) {
  const [shown, show] = useOptimistic(lines)
  const [error, setError] = useState<string>()
  const [isSaving, start] = useTransition()
  useEffect(() => {
    if (!isSaving) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [isSaving])
  const reorder = (now: Line[]) => {
    const moved = whatMoved(
      shown.map(({ id }) => id),
      now.map(({ id }) => id)
    )
    if (!moved) return
    start(async () => {
      show(now)
      const form = new FormData()
      form.set(WHOSE, on.whose)
      form.set(STAYS, '')
      form.set('line', moved.id)
      form.set('after', moved.after ?? '')
      const answer = await orUnsent(action, (unsent) => ({ error: unsent }) as Answer)({}, form)
      setError(answer.error)
    })
  }
  return (
    <>
      <SortableList
        {...words}
        className={styles.order}
        items={shown}
        getKey={({ id }) => id}
        getLabel={({ name }) => name}
        renderItem={({ row }) => row}
        onReorder={reorder}
      />
      {error ? <Why error={error} page={on.page} /> : null}
    </>
  )
}
