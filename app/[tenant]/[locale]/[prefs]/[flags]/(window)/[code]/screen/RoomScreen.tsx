'use client'

import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { StatusGlyph } from '@fairgarden/design/utils/StatusGlyph'
import type { Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { useHref } from '@fairgarden/meetings/lib/link'
import { SCREEN_COOKIE, SCREEN_SECONDS } from '@fairgarden/meetings/lib/screen-channel'
import { useThemeOnPage } from '@fairgarden/meetings/lib/theme'
import { SignInAgain } from '../../_live/Gone'
import { News } from '../../_live/News'
import { Shown, type FollowAt } from '../../_live/Shown'
import { useShown, useWhileItLasts } from '../../_live/useShown'
import { Locale } from '../../_locales'
import { useFits } from './useFits'
import styles from './screen.module.css'

/** Keeps the device from going to sleep for as long as somebody looks at this. Where a browser can't, the device does as it is set to. */
const useAwake = () => {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let stopped = false
    const stay = async () => {
      if (document.hidden || (lock && !lock.released)) return
      const got = await navigator.wakeLock.request('screen').catch(() => undefined)
      if (stopped) void got?.release()
      else lock = got
    }
    void stay()
    document.addEventListener('visibilitychange', stay)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', stay)
      void lock?.release()
    }
  }, [])
}

const onFullScreen = (change: () => void) => {
  document.addEventListener('fullscreenchange', change)
  return () => document.removeEventListener('fullscreenchange', change)
}

/** For an hour after the room has looked at it, a device is none that goes round for a ballot: `/pass` says so by this. */
const useRemembered = (meeting: string) => {
  const path = useHref()(`/${meeting}`)
  useEffect(() => {
    const remember = () => {
      document.cookie = `${SCREEN_COOKIE}=1; path=${path}; max-age=${SCREEN_SECONDS}; samesite=lax`
    }
    remember()
    const timer = setInterval(remember, (SCREEN_SECONDS * 1000) / 4)
    return () => clearInterval(timer)
  }, [path])
}

/** The one button there is in the room, gone once it was pressed. */
function FullScreen() {
  const canBe = useSyncExternalStore(
    onFullScreen,
    () => document.fullscreenEnabled && !document.fullscreenElement,
    () => false
  )
  const fill = useCallback(() => void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}), [])
  if (!canBe) return null
  return (
    <div className={styles.button}>
      <Button size="sm" onClick={fill}>
        <Locale.FullScreen />
      </Button>
    </div>
  )
}

/** What everybody in the room looks at: nothing on it to press but what makes it as large as the wall, and, once nobody is signed in on it any more, the way back. */
export function RoomScreen({ first, path, organization, follow }: { first: Screen; /** Where the API says what is on it. */ path: string; organization: ReactNode; follow: FollowAt }) {
  useThemeOnPage()
  useAwake()
  useRemembered(first.meeting)
  const room = useRef<HTMLElement>(null)
  const showing = useShown(first, path, { hears: true })
  const screen = useWhileItLasts(showing)
  useFits(room, screen)
  if (showing.gone)
    return (
      <main className={styles.room}>
        <div className={styles.stopped} role="alert">
          <h1 className={type.typeDisplay}>
            <Locale.ScreenStopped />
          </h1>
          <p className={type.typeLead}>{showing.gone === 'signed-out' ? <Locale.ScreenSignedOut /> : <Locale.ScreenNotTheirs />}</p>
          {showing.gone === 'signed-out' ? <SignInAgain page={`/${first.meeting}/screen`} /> : null}
        </div>
      </main>
    )
  return (
    <main ref={room} className={styles.room}>
      <News screen={screen} />
      <Shown screen={screen} organization={organization} follow={follow} inRoom />
      {showing.isReached ? null : (
        <p className={`${type.typeCaption} ${styles.lost}`}>
          <StatusGlyph status="warning" /> <Locale.NotReached />
        </p>
      )}
      <FullScreen />
    </main>
  )
}
