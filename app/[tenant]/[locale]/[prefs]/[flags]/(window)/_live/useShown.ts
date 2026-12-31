'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { screenAnswered, type Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { hearFromOpener, SILENT_AFTER_MS, speakToScreens, type Seen } from '@fairgarden/meetings/lib/screen-channel'

/** How often what is on the screen is asked for: seldom by a page nobody looks at, and less and less where nothing answers. */
const EVERY_MS = 1_500
const HIDDEN_MS = 15_000
const MOST_MS = 30_000
const PATIENCE_MS = 8_000

const seenNow = (screen: Screen): Seen => ({ screen, ahead: Date.now() - Date.parse(screen.now) })

/** Why nothing more comes to a page: whoever has it open is signed out, or the meeting is not there for them, or not any more. */
export type Gone = 'signed-out' | 'not-theirs'
const GONE: Readonly<Record<number, Gone>> = { 401: 'signed-out', 403: 'not-theirs', 404: 'not-theirs' }
/** Only where this app says so itself: whatever is between here and there can answer with the same number for reasons of its own. */
const goneBy = async (response: Response): Promise<Gone | undefined> => {
  const gone = GONE[response.status]
  if (!gone) return undefined
  const said = (await response.json().catch(() => null)) as { kind?: unknown } | null
  return said?.kind === 'Status' ? gone : undefined
}

export interface Showing {
  screen: Screen
  /** By how much the clock here is ahead of the server's: null before a script has looked at it. */
  ahead: number | null
  /** False once what is here may be old: the last few times nothing answered. */
  isReached: boolean
  /** Nothing is asked for any more then, until somebody looks at the page again: they can have signed in beside it. */
  gone: Gone | null
}

/**
 * What is on the screen now: the newest of what the page came with, what the
 * API says, and, in a window that another page of the meeting opened, what that
 * page says. A page that `speaks` tells the screens that were opened from it.
 */
export function useShown(first: Screen, path: string, { hears = false, speaks = false }: { hears?: boolean; speaks?: boolean } = {}): Showing {
  const { meeting } = first
  const locale = useLocale()
  const [seen, setSeen] = useState<Seen | null>(null)
  const [isReached, setReached] = useState(true)
  const [gone, setGone] = useState<Gone | null>(null)
  const isGone = useRef(false)
  const latest = useRef<Seen | null>(null)
  const heard = useRef(0)
  const speaker = useRef<ReturnType<typeof speakToScreens>>(undefined)

  const setsGone = useCallback((next: Gone | null) => {
    isGone.current = next !== null
    setGone(next)
  }, [])

  const take = useCallback((next: Seen) => {
    if (latest.current && latest.current.screen.revision >= next.screen.revision) return
    latest.current = next
    setSeen(next)
    speaker.current?.say(next)
  }, [])

  // What the page comes with anew, after something was done on it.
  useEffect(() => take(seenNow(first)), [first, take])

  useEffect(() => {
    // Then each screen asks for itself, and is told the same.
    if (!speaks || gone) return
    const speaking = speakToScreens(meeting)
    speaker.current = speaking
    if (latest.current) speaking.say(latest.current)
    return () => {
      speaker.current = undefined
      speaking.stop()
    }
  }, [meeting, speaks, gone])

  useEffect(() => {
    if (!hears) return
    return hearFromOpener(meeting, (next) => {
      heard.current = Date.now()
      setReached(true)
      setsGone(null)
      take(next)
    })
  }, [meeting, hears, take, setsGone])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let missed = 0
    const ask = async ({ isLookedAt = false } = {}) => {
      if (Date.now() - heard.current < SILENT_AFTER_MS || (isGone.current && !isLookedAt)) return
      try {
        const revision = latest.current?.screen.revision
        const response = await fetch(path, {
          headers: { accept: 'application/json', 'accept-language': locale, ...(revision === undefined ? {} : { 'if-none-match': `"${revision}-${locale}"` }) },
          cache: 'no-store',
          signal: AbortSignal.timeout(PATIENCE_MS),
        })
        if (response.status !== 304) {
          const says = await goneBy(response)
          if (says) {
            missed = 0
            if (!stopped) setsGone(says)
            return
          }
          const screen = response.ok ? screenAnswered(await response.json(), meeting) : undefined
          if (!screen) throw new Error(`HTTP ${response.status}`)
          if (!stopped) take(seenNow(screen))
        }
        missed = 0
        if (!stopped && isGone.current) setsGone(null)
      } catch {
        // What is here stays, and says that it may be old.
        missed += 1
      }
      if (!stopped) setReached(missed < 3)
    }
    const again = () => {
      if (stopped) return
      timer = setTimeout(async () => {
        await ask()
        again()
      }, Math.min(MOST_MS, (document.hidden ? HIDDEN_MS : EVERY_MS) * 2 ** missed))
    }
    const back = () => {
      if (document.hidden) return
      clearTimeout(timer)
      void ask({ isLookedAt: true }).then(again)
    }
    const looked = () => {
      if (isGone.current) back()
    }
    again()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    window.addEventListener('focus', looked)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
      window.removeEventListener('focus', looked)
    }
  }, [path, locale, meeting, take, setsGone])

  return { screen: seen?.screen ?? first, ahead: seen?.ahead ?? null, isReached, gone }
}

/** The same once a result has been there for as long as it stays: by the server's clock, whatever this one says. */
export function useWhileItLasts({ screen, ahead }: Pick<Showing, 'screen' | 'ahead'>): Screen {
  const until = screen.over && screen.over.what !== 'recess' ? Date.parse(screen.over.until) : null
  const [gone, setGone] = useState<number | null>(null)
  useEffect(() => {
    if (until === null || ahead === null) return
    const timer = setTimeout(() => setGone(until), Math.max(0, until + ahead - Date.now()))
    return () => clearTimeout(timer)
  }, [until, ahead])
  return until !== null && (gone === until || until <= Date.parse(screen.now)) ? { ...screen, over: null } : screen
}
