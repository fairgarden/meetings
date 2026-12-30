'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import { Alert } from '@fairgarden/design/feedback/alert'
import { ToastProvider } from '@fairgarden/design/feedback/toast'
import { NavigationBar } from '@fairgarden/design/navigation/navigation-bar'
import { SidebarNav, type SidebarNavItem } from '@fairgarden/design/navigation/sidebar-nav'
import { AppLayout, AppLayoutDrawer } from '@fairgarden/design/page/app-layout'
import { useText } from '@fairgarden/localization/locale'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Brand } from '@fairgarden/meetings/lib/brand'
import { Link } from '@fairgarden/meetings/lib/link'
import type { Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { useThemeOnPage } from '@fairgarden/meetings/lib/theme'
import bar from '@fairgarden/meetings/lib/ui/bar.module.css'
import { BrandMark } from '@fairgarden/meetings/lib/ui/BrandMark'
import { useAnewOnceBack, WhileTheirs, WhyGone } from '../../../_live/Gone'
import { whatIsOn } from '../../../_live/News'
import { OpenScreen } from '../../../_live/OpenScreen'
import { Shown } from '../../../_live/Shown'
import { useShown, useWhileItLasts, type Showing } from '../../../_live/useShown'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import styles from './keep.module.css'

const renderLink = (href: string) => <Link href={href} />

/** What the room sees, always said, and to look at in small. */
function OnTheScreen({ showing, code, beside }: { showing: Showing; code: string; beside?: ReactNode }) {
  const screen = useWhileItLasts(showing)
  return (
    <Collapsible className={styles.on}>
      <div className={styles.line}>
        <CollapsibleTrigger>
          <span className={styles.briefly}>
            <Locale.OnTheScreen /> {whatIsOn(screen)}
          </span>
        </CollapsibleTrigger>
        <div className={styles['small-row']}>
          {beside}
          <OpenScreen code={code}>
            <LocaleLive.OpenScreen />
          </OpenScreen>
        </div>
      </div>
      <CollapsiblePanel>
        {/* The words over it say what is there: this is only how it looks. */}
        <div className={styles.picture} aria-hidden inert>
          <div className={styles.small}>
            <Shown screen={screen} inRoom />
          </div>
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}

/**
 * The page a meeting is held from: its steps beside it, or behind the menu on
 * a phone; what the room sees over it; and at its foot, always in the same
 * place, the way on. What somebody else does on another device is here a
 * moment later, and nothing that was typed is lost by that.
 */
export function KeepFrame({ brand, first, path, steps, page, returnTo, beside, foot, children }: { brand: Brand | undefined; first: Screen; path: string; steps: readonly SidebarNavItem[]; /** Of the step that is looked at. */ page: string; /** This page, to come back to. */ returnTo: string; /** At what the room sees: who is in it. */ beside?: ReactNode; foot: ReactNode; children: ReactNode }) {
  useThemeOnPage()
  const router = useRouter()
  const showing = useShown(first, path, { speaks: true })
  const { gone } = showing
  useAnewOnceBack(gone)
  const { revision } = showing.screen
  const drawn = useRef(first.revision)
  useEffect(() => {
    if (revision <= Math.max(first.revision, drawn.current)) return
    drawn.current = revision
    router.refresh()
  }, [revision, first.revision, router])
  // A button that is gone once it was pressed leaves nobody at the top of the page: they go on from what came of it, or from what is there now, and see it from its heading on where that is above what they see. The screen in small has a heading of its own, and nobody can be there.
  const main = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (document.activeElement !== document.body) return
    const [came, head] = ['[data-came]', 'h1[tabindex="-1"]'].map((one) => main.current?.querySelector<HTMLElement>(one))
    if (came) return came.focus()
    head?.focus({ preventScroll: true })
    if (head && head.getBoundingClientRect().top < 0) head.scrollIntoView({ block: 'start' })
  }, [first.revision])

  const meetings = useText(LocalePages.Meetings)
  const menu = useText(Locale.MenuSteps)
  const name = brand ? `${brand.name} ${meetings}` : meetings
  return (
    <ToastProvider
      label={useText(LocalePages.Notifications)}
      closeLabel={<LocalePages.Close />}
      statusLabels={{ info: <LocalePages.StatusInformation />, success: <LocalePages.StatusSuccess />, warning: <LocalePages.StatusWarning />, danger: <LocalePages.StatusError /> }}
    >
      <AppLayout
        width="text"
        skipLabel={<LocalePages.SkipToContent />}
        header={<NavigationBar wide className={bar.bar} skipLabel={null} logo={<BrandMark logo={brand?.logo} name={name} />} logoLabel={useText(LocalePages.SiteHome, { name })} renderLink={renderLink} drawer={<AppLayoutDrawer label={menu} closeLabel={<LocalePages.Close />} />} />}
        sidebar={<SidebarNav label={menu} items={steps} currentPath={page} renderLink={renderLink} />}
      >
        <div ref={main} className={styles.keep}>
          {gone ? <WhyGone gone={gone} page={returnTo} isTypedOn /> : null}
          <WhileTheirs gone={gone}>
            <OnTheScreen showing={showing} code={first.meeting} beside={beside} />
            {showing.isReached ? null : <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<Locale.Lost />} />}
            {children}
          </WhileTheirs>
        </div>
        <WhileTheirs gone={gone}>{foot}</WhileTheirs>
      </AppLayout>
    </ToastProvider>
  )
}
