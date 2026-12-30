import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { asTyped, href } from '@fairgarden/meetings/lib/href'
import { nameOfWho } from '@fairgarden/meetings/lib/in-words'
import { meetingHere, titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { changesIn, draftOf, editionCalled, readsDraft, type Edition } from '@fairgarden/meetings/lib/minutes/keeping'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { Note, Page } from '@fairgarden/meetings/lib/ui/Page'
import { PrintButton } from '@fairgarden/meetings/lib/ui/PrintButton'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale as LocaleBase } from '../../../../_locales'
import { LocaleMinutes as Locale } from '../_locales'
import { MinutesBody, type Shown } from '../_ui/Body'
import { WhatItIs } from '../_ui/facts'
import { Sheets } from '../_ui/Sheets'
import print from '../../print/print.module.css'

type Props = PageProps<{ code: string; edition: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => Locale.Minutes.text())

/** The minutes on paper: as they were sent, as they were approved, or, for whoever writes them, as they would be sent now. This page is what the PDF is made of. */
export default async function PrintMinutesPage(props: Props) {
  const { edition: which } = await props.params
  const here = await meetingHere(props, `/minutes/${encodeURIComponent(which)}`)
  const { site, place, who, whole, name, around } = here
  const { meeting } = whole
  const { code } = meeting
  let edition: Edition | undefined
  let shown: Shown | undefined
  if (which === 'now') {
    const draft = await draftOf(site, code)
    if (draft && readsDraft(who, draft.held)) shown = { minutes: draft.minutes, changes: await changesIn(site, draft.minutes, { atAll: true }) }
  } else shown = edition = await editionCalled(site, code, which)
  if (!shown) notFound()
  const own = (await brandOf(site, place))?.name
  const whose = await nameOfWho(meeting.body, meeting.bodyName, around)
  const pdf = `/print/${code}/minutes/${which}`
  return (
    <Page
      signed
      trail={[
        { label: <LocaleBase.Meetings />, href: '/' },
        { label: name, href: `/${code}` },
        { label: <Locale.Minutes />, href: `/${code}/minutes` },
      ]}
      here={<Locale.Print />}
      eyebrow={own ? `${own} · ${whose}` : whose}
      title={<LocaleApp.MinutesOf name={name} />}
      lede={<WhatItIs here={here} edition={edition} />}
    >
      <div className={print.controls}>
        <span className={print.button}>
          <PrintButton>
            <Locale.Print />
          </PrintButton>
        </span>
        <Button nativeButton={false} render={<a href={href(`${pdf}/minutes.pdf`, place)} />}>
          <Locale.Download />
        </Button>
        <div className={print.button}>
          <Sheets at={href(`${pdf}/pages`, place)} />
        </div>
        <Note>
          <Locale.PrintNote />
        </Note>
      </div>
      <MinutesBody shown={shown} showing={{ code, place, locale: around.locale, onPaper: true, address: asTyped(`${site.url}/${code}/minutes`) }} />
    </Page>
  )
}
