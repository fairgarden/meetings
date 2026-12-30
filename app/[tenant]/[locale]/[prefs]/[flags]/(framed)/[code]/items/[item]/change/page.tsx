import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { amendmentAt } from '@fairgarden/meetings/lib/amendments'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { tiesOf } from '@fairgarden/meetings/lib/decisions/ties'
import { wholeOfDraft } from '@fairgarden/meetings/lib/decisions/whole'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import { meetingHere, titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { seesItem } from '@fairgarden/meetings/lib/rights'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale as LocaleBase } from '../../../../../_locales'
import { MotionWords } from '../../../../_motion/MotionWords'
import { wentThrough } from '../../../../../_outcome/outcomes'
import { WhenItBegins } from '../../../../_decisions/Texts'
import { Locale } from '../../../_locales'
import { WholeChange } from '../../../_whole/WholeChange'

type Props = PageProps<{ code: string; item: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => Locale.WhatItChanges.text())

/** All of what a motion would change in the documents, for everybody to read before they vote on it: also the words that stay, and what the apps would go by. */
export default async function WholeChangePage(props: Props) {
  const { item: id } = await props.params
  const here = await meetingHere(props, `/items/${encodeURIComponent(id)}/change`)
  const { site, who, whole, name, around } = here
  const { code } = whole.meeting
  const item = whole.items.find((one) => one.id === id)
  if (!item || !seesItem(who, whole.meeting, item)) notFound()
  const drafts = [...new Set([...(item.draft ? [item.draft] : []), ...tiesOf(item).flatMap((tie) => (tie.what === 'draft' ? [tie.draft] : []))])]
  if (drafts.length === 0) notFound()
  const [words, all] = await Promise.all([itemInWords(item, around), Promise.all(drafts.map(async (draft) => ({ draft, amendment: await ifAtAll(amendmentAt(site, draft)), change: (await ifAtAll(wholeOfDraft(site, draft))) ?? null })))])
  return (
    <Page
      trail={[
        { label: <LocaleBase.Meetings />, href: '/' },
        { label: name, href: `/${code}` },
        { label: words.title, href: `/${code}/items/${id}` },
      ]}
      title={<Locale.WhatItChanges />}
      lede={words.pieces ? <MotionWords pieces={words.pieces} /> : words.title}
    >
      {all.map(({ draft, amendment, change }) => (
        <Section key={draft} title={amendment?.title}>
          {change ? <WhenItBegins day={change.effectiveOn} /> : null}
          <WholeChange whole={change} time={item.outcome === null ? 'asked' : amendment?.state === 'adopted' ? 'done' : wentThrough(item.outcome) ? 'to-come' : 'not'} />
          {amendment && item.outcome === null ? (
            <Stack>
              <Note>
                <Locale.WholeSayThere />
              </Note>
              <Stack row>
                <Button variant="outline" nativeButton={false} render={<a href={amendment.editUrl} target="_blank" rel="noreferrer" />}>
                  <LocaleBase.OpenInProcedure />
                </Button>
              </Stack>
            </Stack>
          ) : null}
        </Section>
      ))}
    </Page>
  )
}
