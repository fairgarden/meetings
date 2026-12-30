'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * A page of a meeting that is being held, where a room waits for whatever is
 * pressed. An action whose answer never comes holds up every one after it, as
 * they are sent one after another: so after a while the page says that this is
 * taking long, and that it helps to load it again.
 */

const RoomContext = createContext(false)
export const InTheRoom = ({ children }: { children: ReactNode }) => <RoomContext value>{children}</RoomContext>
export const useInTheRoom = (): boolean => useContext(RoomContext)

/** As long as anybody waits for one answer. */
const PATIENCE_MS = 12_000

/**
 * What was asked for, or `late` where that takes too long: then `after` has it
 * once it does come. One that goes on to another page never does. What the
 * page is to say of it is set in `late` itself: what an action answers isn't
 * drawn for as long as the router waits for another.
 */
export const inTime = async <Answer,>(asked: Promise<Answer>, late: () => Answer, after: (answer: Answer) => void): Promise<Answer> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const isLate = new Promise<'late'>((is) => {
    timer = setTimeout(() => is('late'), PATIENCE_MS)
  })
  const first = await Promise.race([asked, isLate])
  clearTimeout(timer)
  if (first !== 'late') return first
  asked.then(after, () => {})
  return late()
}

/** What nothing answered in time, `of` which press: it says so until its answer comes. */
export interface Late<Answer> {
  of: number
  before: Answer
  answer: Answer
}
/** What there is to say of a form: what was `answered`, or what came late of the press after that. */
export const orLate = <Answer extends { at?: number }>(answered: Answer, late: Late<Answer> | undefined): Answer => (late && (answered === late.before || answered.at === late.of) ? late.answer : answered)

/** Whether a form that isn't one of `SendForm`'s has been on its way for that long. */
export const useTakesLong = (isOnItsWay: boolean): boolean => {
  const [isLong, setIsLong] = useState(false)
  useEffect(() => {
    if (!isOnItsWay) return
    const timer = setTimeout(() => setIsLong(true), PATIENCE_MS)
    return () => {
      clearTimeout(timer)
      setIsLong(false)
    }
  }, [isOnItsWay])
  return isLong
}
