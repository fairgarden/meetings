'use client'

import { useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ToastProvider } from '@fairgarden/design/feedback/toast'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Window } from '@fairgarden/meetings/lib/ui/Window'
import styles from './pass.module.css'

/** How often it asks whose turn it is. */
const EVERY_MS = 2_000

/** The whole of the device: it goes on by itself once the secretary has given it to somebody, or taken it back. */
export function PassFrame({ children }: { children: ReactNode }) {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh()
    }, EVERY_MS)
    return () => clearInterval(timer)
  }, [router])
  return (
    <ToastProvider label={useText(Locale.Notifications)} closeLabel={<Locale.Close />} statusLabels={{ info: <Locale.StatusInformation />, success: <Locale.StatusSuccess />, warning: <Locale.StatusWarning />, danger: <Locale.StatusError /> }}>
      <Window width="text">
        <div className={styles.pass}>{children}</div>
      </Window>
    </ToastProvider>
  )
}
