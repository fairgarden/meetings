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

export interface Showing {
  screen: Screen
  /** By how much the clock here is ahead of the server's: null before a script has looked at it. */
  ahead: number | null
  /** False once what is here may be old: the last few times nothing answered. */
  isReached: boolean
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
  const latest = useRef<Seen | null>(null)
  const heard = useRef(0)
  const speaker = useRef<ReturnType<typeof speakToScreens>>(undefined)

  const take = useCallback((next: Seen) => {
    if (latest.current && latest.current.screen.revision >= next.screen.revision) return
    latest.current = next
    setSeen(next)
    speaker.current?.say(next)
  }, [])

  // What the page comes with anew, after something was done on it.
  useEffect(() => take(seenNow(first)), [first, take])

  useEffect(() => {
    if (!speaks) return
    const speaking = speakToScreens(meeting)
    speaker.current = speaking
    if (latest.current) speaking.say(latest.current)
    return () => {
      speaker.current = undefined
      speaking.stop()
    }
  }, [meeting, speaks])

  useEffect(() => {
    if (!hears) return
    return hearFromOpener(meeting, (next) => {
      heard.current = Date.now()
      setReached(true)
      take(next)
    })
  }, [meeting, hears, take])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let missed = 0
    const ask = async () => {
      if (Date.now() - heard.current < SILENT_AFTER_MS) return
      try {
        const revision = latest.current?.screen.revision
        const response = await fetch(path, {
          headers: { accept: 'application/json', 'accept-language': locale, ...(revision === undefined ? {} : { 'if-none-match': `"${revision}-${locale}"` }) },
          cache: 'no-store',
          signal: AbortSignal.timeout(PATIENCE_MS),
        })
        if (response.status !== 304) {
          const screen = response.ok ? screenAnswered(await response.json(), meeting) : undefined
          if (!screen) throw new Error(`HTTP ${response.status}`)
          if (!stopped) take(seenNow(screen))
        }
        missed = 0
      } catch {
        // Also where it is no longer for them to see. What is here stays, and says that it may be old.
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
      void ask().then(again)
    }
    again()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
    }
  }, [path, locale, meeting, take])

  return { screen: seen?.screen ?? first, ahead: seen?.ahead ?? null, isReached }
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
