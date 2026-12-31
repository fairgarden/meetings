'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ToastProvider } from '@fairgarden/design/feedback/toast'
import { Alert } from '@fairgarden/design/feedback/alert'
import { useText } from '@fairgarden/localization/locale'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { isOnlyAVote, type Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { Window } from '@fairgarden/meetings/lib/ui/Window'
import { useAnewOnceBack, WhileTheirs, WhyGone } from '../../../_live/Gone'
import { News } from '../../../_live/News'
import { Shown } from '../../../_live/Shown'
import { useShown, useWhileItLasts } from '../../../_live/useShown'
import { Locale } from '../../../_locales'
import styles from './live.module.css'

/** However many are there, they don't all ask for the page in the same moment. */
const SPREAD_MS = 1_200

/**
 * A page of somebody at a meeting: what is on the screen goes on by itself,
 * and the rest of the page is asked for anew once something was done. `over`
 * is what there is for them to do, always over it. Whoever has yet to vote on the
 * device that goes round `awaits` a vote: any that comes in can be theirs.
 */
export function LiveFrame({ first, path, page, over, awaits = false, isShown = true, children }: { first: Screen; path: string; /** This one, to come back to. */ page: string; over?: ReactNode; awaits?: boolean; /** With what is on the screen. */ isShown?: boolean; children?: ReactNode }) {
  const router = useRouter()
  const showing = useShown(first, path, { speaks: true })
  const { gone } = showing
  useAnewOnceBack(gone)
  const screen = useWhileItLasts(showing)
  const { revision } = showing.screen
  const drawn = useRef(first.revision)
  const seen = useRef(first)
  const isDue = useRef(false)
  useEffect(() => {
    const was = seen.current
    seen.current = showing.screen
    if (revision <= Math.max(first.revision, drawn.current)) return
    // While everybody votes there is nothing new here with each that comes in, unless it is their own.
    isDue.current ||= awaits || !isOnlyAVote(was, showing.screen)
    if (!isDue.current) return
    const timer = setTimeout(() => {
      drawn.current = revision
      isDue.current = false
      router.refresh()
    }, Math.random() * SPREAD_MS)
    return () => clearTimeout(timer)
  }, [awaits, revision, first.revision, router, showing.screen])
  return (
    <ToastProvider label={useText(LocalePages.Notifications)} closeLabel={<LocalePages.Close />} statusLabels={{ info: <LocalePages.StatusInformation />, success: <LocalePages.StatusSuccess />, warning: <LocalePages.StatusWarning />, danger: <LocalePages.StatusError /> }}>
      <Window width="text">
        <div className={styles.live}>
          {gone ? <WhyGone gone={gone} page={page} isTypedOn={!isShown} /> : null}
          <WhileTheirs gone={gone}>
            {over}
            {showing.isReached ? null : <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<Locale.NotReached />} />}
            {isShown ? (
              <section className={styles.now}>
                <News screen={screen} />
                <Shown screen={screen} listed />
              </section>
            ) : null}
            {children}
          </WhileTheirs>
        </div>
      </Window>
    </ToastProvider>
  )
}
