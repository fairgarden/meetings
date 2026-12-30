'use client'

import { Activity, useEffect, useRef, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Link, useHref } from '@fairgarden/meetings/lib/link'
import { Locale } from '../_locales'
import type { Gone } from './useShown'

/** The way to sign in again, and back to this page. `isBeside` where something may be typed on it: then it opens beside it, and this goes on once somebody is back. */
export function SignInAgain({ page, isBeside = false }: { page: string; isBeside?: boolean }) {
  const toHref = useHref()
  return (
    <Button variant="solid" nativeButton={false} render={<a href={toHref(`/auth/login?${new URLSearchParams({ returnTo: page })}`)} {...(isBeside ? { target: '_blank' } : {})} />}>
      {isBeside ? <LocalePages.SignInNewTab /> : <LocalePages.SignIn />}
    </Button>
  )
}

/** The page's own heading is put away with the rest of it. */
const Title = ({ children }: { children: ReactNode }) => (
  <span role="heading" aria-level={1}>
    {children}
  </span>
)

/** Why there is nothing on a page any more, and what there is to do about it. */
export function WhyGone({ gone, page, isTypedOn = false }: { gone: Gone; page: string; isTypedOn?: boolean }) {
  if (gone === 'signed-out')
    return (
      <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<Title><Locale.SignedOut /></Title>} action={<SignInAgain page={page} isBeside={isTypedOn} />}>
        {isTypedOn ? <Locale.SignedOutTyped /> : <Locale.SignedOutNote />}
      </Alert>
    )
  return (
    <Alert
      status="warning"
      statusLabel={<LocalePages.StatusWarning />}
      title={<Title><Locale.NotTheirs /></Title>}
      action={
        <Button nativeButton={false} render={<Link href="/" />}>
          <LocalePages.GoToMeetings />
        </Button>
      }
    >
      <Locale.NotTheirsNote />
    </Alert>
  )
}

/** What is on a page for as long as it is for whoever has it open. It is only put away after that: what was typed is there again once they are back. */
export const WhileTheirs = ({ gone, children }: { gone: Gone | null; children: ReactNode }) => <Activity mode={gone ? 'hidden' : 'visible'}>{children}</Activity>

/** Whoever is back can be somebody else, and what there is for them to do is asked for anew. */
export const useAnewOnceBack = (gone: Gone | null): void => {
  const router = useRouter()
  const wasGone = useRef(false)
  useEffect(() => {
    if (!gone && wasGone.current) router.refresh()
    wasGone.current = gone !== null
  }, [gone, router])
}
