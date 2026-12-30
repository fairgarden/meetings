'use client'

import type { ReactNode } from 'react'
import { AppLayout, type AppLayoutWidth } from '@fairgarden/design/page/app-layout'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { useThemeOnPage } from '@fairgarden/meetings/lib/theme'
import styles from './window.module.css'

/** A page with no bar and no sidebar: the whole of the window is its own. */
export function Window({ width, children }: { /** As the design system's App Layout has it. */ width?: AppLayoutWidth; children: ReactNode }) {
  useThemeOnPage()
  return (
    <AppLayout width={width} skipLabel={<Locale.SkipToContent />} className={styles.window}>
      {children}
    </AppLayout>
  )
}
