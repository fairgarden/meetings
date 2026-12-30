import { rulesToRead } from '@fairgarden/meetings/lib/policy'
import { Contents } from '@fairgarden/meetings/lib/ui/Contents'
import { viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'

/** With fewer than these, whoever reads them sees where each is. */
const NEEDS_CONTENTS = 3

/** The organization's policies about its meetings by their titles, beside them. Who may read them is the page's to say: nobody else is given the titles. */
export default async function PolicyContents({ params }: PageProps) {
  const { site, session } = await viewerOf((await params).tenant)
  if (!session) return null
  const { pages } = await rulesToRead(site)
  if (pages.length < NEEDS_CONTENTS) return null
  return <Contents items={pages.map(({ id, title }) => ({ id, title, level: 2 }))} label={await Locale.Contents.text()} />
}
