import { notFound } from 'next/navigation'
import { tiesOf } from '@fairgarden/meetings/lib/decisions/ties'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import { meetingHere, titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { peopleToName } from '@fairgarden/meetings/lib/naming'
import { Note, Page } from '@fairgarden/meetings/lib/ui/Page'
import { keeps } from '@fairgarden/meetings/lib/rights'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../../../../_locales'
import { stepOf } from '../../../../../_decisions/Choosing'
import { MotionWords } from '../../../../../_motion/MotionWords'
import { tieItem } from '../../../../_item/actions'

type Props = PageProps<{ code: string; item: string; how?: string[] }>

export const generateMetadata = (props: Props) => titleOf(props, () => Locale.ChooseWhatChanges.text())

/** Say what a motion changes once it is adopted, so that everybody has that before them as they vote. */
export default async function ChangesPage(props: Props) {
  const { item: id, how = [] } = await props.params
  const path = how.map(decodeURIComponent)
  const below = `/items/${encodeURIComponent(id)}`
  const here = await meetingHere(props, [below, 'changes', ...path.map(encodeURIComponent)].join('/'))
  const { site, place, whole, around, can, name, who } = here
  const { code, body } = whole.meeting
  const item = whole.items.find((one) => one.id === id)
  const isKept = keeps(who, whole.meeting)
  if (!item || item.kind !== 'motion' || item.filled?.people || (item.effect && !isKept) || item.outcome !== null || !can('change-item', item)) notFound()
  const page = `/${code}${below}`
  const base = `${page}/changes`
  const words = await itemInWords(item, around)
  const step = await stepOf({
    site,
    where: 'motion',
    body,
    base,
    path,
    on: { page: base, whose: who.sub },
    send: (which) => tieItem.bind(null, place, code, id, which),
    filling: { ...(await changeableAt(site)), blanks: item.filled?.blanks ?? [], people: await peopleToName(site, whole.attendees), filled: item.filled, said: words.motion, locale: around.locale },
    had: tiesOf(item),
    ...(isKept ? { effect: item.effect } : {}),
  })
  if (!step) notFound()
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${code}` }, { label: words.title, href: page }, ...(path.length > 0 ? [{ label: <Locale.ChooseWhatChanges />, href: base }] : []), ...step.above]} title={step.title}>
      {words.pieces ? (
        <p>
          <MotionWords pieces={words.pieces} />
        </p>
      ) : null}
      {path.length === 0 ? (
        <Note>
          <Locale.MotionThenDone />
        </Note>
      ) : null}
      {step.body}
    </Page>
  )
}
