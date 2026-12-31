'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter, useSelectedLayoutSegments } from 'next/navigation'
import { ToastProvider } from '@fairgarden/design/feedback/toast'
import { NavigationBar } from '@fairgarden/design/navigation/navigation-bar'
import { SidebarNav, type SidebarNavItem } from '@fairgarden/design/navigation/sidebar-nav'
import { AppLayout, AppLayoutDrawer } from '@fairgarden/design/page/app-layout'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Brand } from '@fairgarden/meetings/lib/brand'
import { Link, useHref } from '@fairgarden/meetings/lib/link'
import { useThemeOnPage } from '@fairgarden/meetings/lib/theme'
import { AccountMenu, type AccountLinks } from './AccountMenu'
import { BrandMark } from './BrandMark'
import { MovingContext } from './moving'
import { ContentsSkeleton, hasContents, hasSkeleton, PageSkeleton } from './PageSkeleton'
import styles from './bar.module.css'

/** The meetings to come, and under them what is there of the ones that are over, what they go by, and for some what the year has, where they are held, and what a motion can be made from. */
const useNavigation = ({ year, places, templates }: { year: boolean; places: boolean; templates: boolean }): SidebarNavItem[] => {
  const ahead = { title: useText(Locale.YearAhead), href: '/year' }
  const where = { title: useText(Locale.Places), href: '/places' }
  const from = { title: useText(Locale.Templates), href: '/templates' }
  return [
    {
      title: useText(Locale.Meetings),
      href: '/',
      items: [...(year ? [ahead] : []), { title: useText(Locale.PastMeetings), href: '/past' }, { title: useText(Locale.Decisions), href: '/decisions' }, ...(places ? [where] : []), ...(templates ? [from] : []), { title: useText(Locale.OurRules), href: '/policy' }],
    },
  ]
}

/** A page with what is made on it beside the boxes it is made with. */
const isEditor = (page: string): boolean => page.startsWith('/templates/')

const pathOf = (href: string): string => href.split(/[?#]/)[0]

/**
 * The bar over every page, the one at its foot that says something was done,
 * and the sidebar beside it for a member. Anybody else has one thing to do
 * here, and gets it in a column in the middle.
 *
 * Each page is made for whoever asks, so there is a wait for the server
 * between them. It is spent on the page that was asked for, and not on the last
 * one. Not in a `loading.tsx`: with one, a page has answered before it can send
 * somebody to sign in.
 */
export function Frame({
  brand,
  account,
  member,
  year,
  places,
  templates,
  contents,
  children,
}: {
  brand: Brand | undefined
  /** Null when nobody is signed in. */
  account: AccountLinks | null
  /** Whether whoever is signed in is a member, whom the pages are for. */
  member: boolean
  /** Whether the year ahead is for them. */
  year: boolean
  /** Whether the list of places is for them. */
  places: boolean
  /** The same of the templates. */
  templates: boolean
  /** What the page has beside it in the frame: see `@contents`. */
  contents?: ReactNode
  children: ReactNode
}) {
  // From the route, not the address: a rewrite makes those two, and only the
  // browser knows the second.
  const page = `/${(useSelectedLayoutSegments() ?? []).join('/')}`
  const navigation = useNavigation({ year, places, templates })
  const router = useRouter()
  const toHref = useHref()
  const [moving, startMoving] = useTransition()
  const [next, setNext] = useState(page)
  const standsIn = moving && member && next !== page
  const shown = standsIn ? next : page
  // Read by every link on the page, and so the same from one drawing to the next.
  const at = useRef({ page, going: undefined as string | undefined })
  // Next leaves the window where it is when the new page is short enough to be seen from there: what stood in for it was at the top.
  useLayoutEffect(() => {
    if (at.current.going !== undefined) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [page])
  useEffect(() => {
    at.current = { page, going: moving ? next : undefined }
  }, [page, moving, next])
  const goTo = useCallback(
    (href: string) => {
      const { page: here, going } = at.current
      const path = pathOf(href)
      if (!hasSkeleton(path) || (path === here && going === undefined)) return false
      // On the way there already.
      if (going === path) return true
      setNext(path)
      startMoving(() => router.push(toHref(href)))
      return true
    },
    [router, toHref]
  )
  useThemeOnPage()
  const meetings = useText(Locale.Meetings)
  const menu = useText(Locale.Menu)
  const notifications = useText(Locale.Notifications)
  const renderLink = (href: string) => <Link href={href} />
  const beside = !member || !hasContents(shown) ? undefined : standsIn ? <ContentsSkeleton /> : contents
  const name = brand ? `${brand.name} ${meetings}` : meetings
  const home = useText(Locale.SiteHome, { name })

  return (
    <MovingContext value={member ? goTo : undefined}>
      <ToastProvider
        label={notifications}
        closeLabel={<Locale.Close />}
        statusLabels={{
          info: <Locale.StatusInformation />,
          success: <Locale.StatusSuccess />,
          warning: <Locale.StatusWarning />,
          danger: <Locale.StatusError />,
        }}
      >
        <AppLayout
          width={!member ? 'step' : isEditor(shown) ? 'wide' : 'text'}
          skipLabel={<Locale.SkipToContent />}
          header={
            <NavigationBar
              className={styles.bar}
              wide
              skipLabel={null}
              logo={<BrandMark logo={brand?.logo} name={name} />}
              logoLabel={home}
              renderLink={renderLink}
              search={account ? <AccountMenu {...account} /> : undefined}
              drawer={member ? <AppLayoutDrawer label={menu} closeLabel={<Locale.Close />} /> : undefined}
            />
          }
          sidebar={member ? <SidebarNav label={meetings} items={navigation} currentPath={shown} renderLink={renderLink} /> : undefined}
          toc={beside}
          pending={standsIn ? <PageSkeleton page={next} /> : undefined}
        >
          {children}
        </AppLayout>
      </ToastProvider>
    </MovingContext>
  )
}
