'use client'

import { useContext, type ReactNode } from 'react'
import { Skeleton, SkeletonGroup } from '@fairgarden/design/feedback/skeleton'
import { TableOfContentsContext } from '@fairgarden/design/navigation/table-of-contents'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Page, Stack } from './Page'

/** The pages the sidebar lists, by what is the same on each whatever there is on it. */
const TITLES: Record<string, { title: ReactNode; lede?: ReactNode }> = {
  '/': { title: <Locale.Meetings />, lede: <Locale.MeetingsLede /> },
  '/year': { title: <Locale.YearAhead />, lede: <Locale.YearAheadLede /> },
  '/past': { title: <Locale.PastMeetings />, lede: <Locale.PastMeetingsLede /> },
  '/decisions': { title: <Locale.Decisions />, lede: <Locale.DecisionsLede /> },
  '/places': { title: <Locale.Places /> },
  '/templates': { title: <Locale.Templates /> },
  '/policy': { title: <Locale.OurRules />, lede: <Locale.OurRulesLede /> },
}

export const hasSkeleton = (page: string): boolean => Object.hasOwn(TITLES, page)

/** Which of them is read like a document, with its contents beside it. */
export const hasContents = (page: string): boolean => page === '/policy'

/** A page as it will be, while the server makes it: what is known of it already, and something in place of the rest. */
export function PageSkeleton({ page }: { page: string }) {
  const { title, lede } = TITLES[page] ?? {}
  return (
    <Page title={title} lede={lede}>
      <SkeletonGroup label={<Locale.Loading />}>
        <Skeleton width="26ch" />
        <Skeleton />
        <Skeleton width="72%" />
      </SkeletonGroup>
    </Page>
  )
}

/** A document's contents: the column of them, or the line over it, whichever there is room for. */
export function ContentsSkeleton() {
  const { kind } = useContext(TableOfContentsContext)
  if (kind === 'bar') return <Skeleton shape="box" height="var(--fgd-size-control-md)" />
  return (
    <Stack>
      {['16ch', '20ch', '8ch', '14ch'].map((width) => (
        <Skeleton key={width} width={width} />
      ))}
    </Stack>
  )
}
