import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { hasMembers } from '@fairgarden/meetings/lib/auth'
import { idHref, signInHref, type Place } from '@fairgarden/meetings/lib/href'
import { servicesOf } from '@fairgarden/meetings/lib/services'
import { justChecked, wantedPage } from '@fairgarden/meetings/lib/session'
import type { Site } from '@fairgarden/meetings/lib/site'
import { Page, Stack } from './Page'

/**
 * For somebody who signed in and is no member, as far as the id service said:
 * with which account that was, how to become one, and how to have it looked at
 * again. That asks what they share again too, for an id service that was not
 * told that this one is no use without the membership.
 */
export async function MembersOnly({ site, place, sub, who, children }: { site: Site; place: Place; /** Whose account it is: what they came for is kept for them alone. */ sub: string; who: string | null; children?: ReactNode }) {
  const [listed, wanted] = await Promise.all([hasMembers(site), wantedPage(site, sub)])
  const join = servicesOf(site).find(({ name }) => name === 'members')?.url
  return (
    <Page title={<Locale.MembersOnly />} lede={<Locale.MembersOnlyLede />}>
      {children}
      <p>{who ? <Locale.MembersOnlyWho who={who} /> : <Locale.MembersOnlySomebody />}</p>
      {listed && justChecked(wanted) ? (
        <p>
          <Locale.MembersOnlyStill />
        </p>
      ) : null}
      <p>
        {listed ? <Locale.MembersOnlyAlready /> : <Locale.MembersOnlyNone />} {listed && wanted && wanted.page !== '/' ? <Locale.MembersOnlyWanted /> : null}
      </p>
      {listed ? (
        <Stack row>
          {join ? (
            <Button variant="solid" size="lg" render={<a href={idHref(join, '', place.locale)} />} nativeButton={false}>
              <Locale.BecomeAMember />
            </Button>
          ) : null}
          <Button variant={join ? undefined : 'solid'} size="lg" render={<a href={signInHref(place, wanted?.page ?? '/', true)} />} nativeButton={false}>
            <Locale.CheckAgain />
          </Button>
        </Stack>
      ) : null}
    </Page>
  )
}
