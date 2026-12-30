import { notFound, redirect } from 'next/navigation'
import { allowedFromHome, digestOn, isOpenFromHome } from '@fairgarden/meetings/lib/ballots/absentee'
import { href } from '@fairgarden/meetings/lib/href'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import { WHOSE } from '@fairgarden/meetings/lib/kept-form'
import { candidatesOf, standing } from '@fairgarden/meetings/lib/live/electing'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { meetingHere, titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { versionAt } from '@fairgarden/meetings/lib/sent'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page } from '@fairgarden/meetings/lib/ui/Page'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../../../_locales'
import { BallotForm } from '../../../../../_ballot/BallotForm'
import { wordsOfPicking } from '../../../../../_ballot/words'
import { MotionWords } from '../../../../_motion/MotionWords'
import { Locale as LocaleMeeting } from '../../../_locales'
import { send } from '../../../_election/actions'
import { Draft } from '../../../_item/Draft'

type Props = PageProps<{ code: string; item: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => LocaleMeeting.ElectionVoteFromHome.text())

/** A ballot from home. It is empty whoever comes back to it: what they sent before is sealed, and this one goes in its place. */
export default async function FromHomePage(props: Props) {
  const { item: id } = await props.params
  const below = `/items/${encodeURIComponent(id)}`
  const here = await meetingHere(props, `${below}/ballot`)
  const { site, place, who, whole, name, mine, around, on, can } = here
  const { code } = whole.meeting
  const item = whole.items.find((one) => one.id === id && one.state === 'on')
  const held = item && (await heldAt(site.tenant, code))
  if (!item || !held || !mine?.votes || !can('nominate') || !(await allowedFromHome(site, item, 'Show'))) notFound()
  // It can have closed since they pressed the link: the item's own page says so.
  if (!isOpenFromHome(held, id)) redirect(href(`/${code}${below}`, place))
  const version = await versionAt(site, item.draft)
  const [words, digest] = [await itemInWords(item, around), digestOn(held, id, version)]
  if (digest === undefined) notFound()
  const election = held.elections.find((one) => one.id === id)
  const stands = election ? standing(held, id) : []
  const said = stands.filter((one) => one.words)
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${code}` }, { label: words.title, href: `/${code}${below}` }]} here={<LocaleMeeting.ElectionVoteFromHome />}>
      <BallotForm
        // Another list of names is another ballot.
        key={`${digest} ${candidatesOf(held, id).length}`}
        cast={send.bind(null, place, code, id, election?.seats ?? 1)}
        about={{ [WHOSE]: who.sub, digest }}
        what={election ? words.title : words.pieces ? <MotionWords pieces={words.pieces} /> : words.title}
        isElection={election !== undefined}
        seats={election?.seats ?? 1}
        choices={stands.map(({ id: one, name: called }) => ({ id: one, name: called }))}
        names={held.attendees.flatMap(({ name: called }) => (called ? [called] : []))}
        words={await wordsOfPicking()}
        page={on.page}
        isFromHome
      >
        {item.draft || item.about || said.length > 0 ? (
          <Folded name={<LocaleMeeting.ElectionReadIt />} isOpen={item.draft !== null}>
            {item.about ? <Words>{item.about}</Words> : null}
            {item.draft ? <Draft site={site} draft={item.draft} body={around.body} /> : null}
            {said.map((one) => (
              <div key={one.id}>
                <h3>{one.name}</h3>
                <Words deeper>{one.words!}</Words>
              </div>
            ))}
          </Folded>
        ) : null}
        {election ? null : (
          <Note>
            <LocaleMeeting.ElectionFromHomeWords />
          </Note>
        )}
      </BallotForm>
    </Page>
  )
}
