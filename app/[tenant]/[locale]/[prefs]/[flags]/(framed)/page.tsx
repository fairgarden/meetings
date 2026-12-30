import { redirect } from 'next/navigation'
import { afterwards } from '@fairgarden/meetings/lib/afterwards'
import { signInHref, withQuery, type Place } from '@fairgarden/meetings/lib/href'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { MembersOnly } from '@fairgarden/meetings/lib/ui/MembersOnly'
import { Page } from '@fairgarden/meetings/lib/ui/Page'
import { NotSignedIn, SignInFailed } from '@fairgarden/meetings/lib/ui/SignInFailed'
import { viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../_locales'
import { ToCome } from './_home/Home'

/** The meetings there are to come; or, for somebody who is no member, whom it is for; or, for one who could not sign in, why. */
export default async function Home({ params, searchParams }: PageProps & { searchParams: Promise<{ error?: string }> }) {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const { site, session, outsider } = await viewerOf(tenant)
  const { error, ...query } = await searchParams
  const failed = <SignInFailed error={error} />

  if (outsider) {
    return (
      <MembersOnly site={site} place={place} sub={outsider.sub} who={outsider.email ?? outsider.name ?? null}>
        {failed}
      </MembersOnly>
    )
  }
  if (!session) {
    // Only where it did not work are they here for longer: this never sends anybody on by itself.
    if (!error) redirect(signInHref(place, withQuery('/', query)))
    return <NotSignedIn site={site} place={place} error={error} />
  }
  // What is still to be sent goes as somebody comes by, too.
  afterwards(site)
  return (
    <Page title={<Locale.Meetings />} lede={<Locale.MeetingsLede />}>
      {failed}
      <ToCome site={site} place={place} standing={await standingOf(site.tenant, session.sub)} locale={locale as LanguageTag} />
    </Page>
  )
}
