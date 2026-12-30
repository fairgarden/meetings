import { notFound } from 'next/navigation'
import { href } from '@fairgarden/meetings/lib/href'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { meetingHere, titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { qrOf } from '@fairgarden/meetings/lib/qr'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { BrandMark } from '@fairgarden/meetings/lib/ui/BrandMark'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { AnewWithoutScript } from '../../_live/Anew'
import { Locale } from '../../_locales'
import { RoomScreen } from './RoomScreen'

export const generateMetadata = (props: PageProps<{ code: string }>) => titleOf(props, ({ around: { locale } }) => Locale.TheScreen.text({}, { locale }))

/** The meeting as the room sees it, for a television or a projector: whoever may see the meeting can open it. */
export default async function ScreenPage(props: PageProps<{ code: string }>) {
  const { site, place, whole, around } = await meetingHere(props, '/screen')
  const { code, revision } = whole.meeting
  const [screen, brand] = await Promise.all([screenAt(site, code, revision, around.locale), brandOf(site, place)])
  if (!screen) notFound()
  const live = `${site.url}/${code}/live`
  return (
    <>
      <AnewWithoutScript />
      <RoomScreen first={screen} path={href(`/api/v1alpha1/meetings/${code}/screen`, place)} organization={brand ? <BrandMark logo={brand.logo} name={brand.name} /> : null} follow={{ ...qrOf(live), address: live.replace(/^\w+:\/\//, '') }} />
    </>
  )
}
