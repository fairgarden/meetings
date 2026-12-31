'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { useDocumentTitle } from './document-title'
import { Note, Page, Stack } from './Page'

/**
 * In place of a page that could not be made: what is there all the same, and
 * how to go on without it. Its button is a link to where they are, for where
 * the browser has none for that: an app on a phone. Whoever listens to the page
 * had just pressed something that is gone by now, so they are taken to its title.
 */
export function Trouble({ other, children }: { /** Another page to go to: a button. */ other?: ReactNode; /** What helps where that doesn't. */ children: ReactNode }) {
  useDocumentTitle(useText(Locale.Trouble))
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  return (
    <Page title={<Locale.Trouble />} titleRef={title} lede={<Locale.TroubleLede />}>
      <Stack row>
        <Button variant="solid" size="lg" render={<a href="" />} nativeButton={false}>
          <Locale.LoadAgain />
        </Button>
        {other}
      </Stack>
      <Note>{children}</Note>
    </Page>
  )
}
