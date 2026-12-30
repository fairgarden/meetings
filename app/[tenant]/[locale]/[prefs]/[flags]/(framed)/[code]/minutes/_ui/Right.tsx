import type { ReactNode } from 'react'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { Link } from '@fairgarden/meetings/lib/link'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { toGiveByHand } from '@fairgarden/meetings/lib/minutes/drafting'
import { canSay, rightNow, type DraftNow, type Edition, type Kept } from '@fairgarden/meetings/lib/minutes/keeping'
import { RIGHTS, type RightAs } from '@fairgarden/meetings/lib/minutes/kinds'
import { isDelivered } from '@fairgarden/meetings/lib/notices'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale as LocaleBase } from '../../../../_locales'
import { LocaleMinutes as Locale } from '../_locales'
import { right as say, send } from '../actions'

const AS: Record<RightAs, ReactNode> = { chair: <Locale.AsChair />, secretary: <Locale.AsSecretary /> }

/** Why something was not done, for each of the forms here. */
export const why = async (): Promise<Record<string, string>> => {
  const [changed, same, notRight, approved, notReached, early, opened] = await Promise.all([Locale.WhyChanged.text(), Locale.WhySamePerson.text(), Locale.WhyNotRight.text(), Locale.WhyApproved.text(), Locale.WhyNotReached.text(), Locale.NotOver.text(), Locale.WhyHasOpened.text()])
  return { 'changed-since': changed, 'same-person': same, 'not-right-yet': notRight, 'minutes-approved': approved, 'not-reached': notReached, 'too-early': early, 'has-opened': opened }
}

/** Two people say that the minutes are right, and either sends them. `named` is what the summaries are about that name somebody. */
export async function RightAndSend({ here, draft, kept, last, named, from }: { here: MeetingHere; draft: DraftNow; kept: Kept | undefined; /** The last draft that was sent. */ last: Edition | undefined; named: readonly string[]; from: 'edit' | 'read' }) {
  const { site, place, who, whole, around, on } = here
  const { meeting, timeZone, attendees } = whole
  const { code } = meeting
  const { digest, held } = draft
  const right = rightNow(kept, digest)
  const [says, someone] = await Promise.all([why(), LocaleApp.AMember.text()])
  const theirs = canSay(who, held, right)
  const [mine, other] = [right.chair, right.secretary].map((one) => one?.account === who.sub)
  const nameOf = (as: RightAs) => (meeting[as] === null ? undefined : around.names.get(meeting[as]))
  const looked = <input type="hidden" name="digest" value={digest} />
  const isSent = last?.digest === digest
  const isRight = right.chair !== null && right.secretary !== null
  const invited = attendees.filter(({ account }) => account !== null).length
  const byHand = toGiveByHand(held.attendees)
  return (
    <>
      <Section title={<Locale.Right />} id="right">
        <Note>
          <Locale.RightNote />
        </Note>
        {named.length > 0 ? (
          <Alert status="warning" statusLabel={<LocaleBase.StatusWarning />} title={<Locale.RightNamesTitle />} role="note">
            <Locale.RightNames where={new Intl.ListFormat(around.locale).format(named)} />
          </Alert>
        ) : null}
        {RIGHTS.map((as) => {
          const said = right[as]
          const name = nameOf(as)
          return (
            <Stack tight key={as}>
              <h3>{AS[as]}</h3>
              {said ? (
                <WithGlyph status="success">
                  <Locale.RightSaid name={said.name ?? someone} date={{ value: new Date(said.at), timeZone }} />
                </WithGlyph>
              ) : theirs.includes(as) ? (
                <SendForm action={say.bind(null, place, code, as, from)} on={on} says={says} inline submit={theirs.length > 1 ? as === 'chair' ? <Locale.ThisIsRightChair /> : <Locale.ThisIsRightSecretary /> : <Locale.ThisIsRight />}>
                  {looked}
                </SendForm>
              ) : (
                <WithGlyph status="info">{name && meeting[as] !== who.sub ? <Locale.RightMissingBy name={name} /> : mine || other ? <Locale.RightOther /> : <Locale.RightMissing />}</WithGlyph>
              )}
            </Stack>
          )
        })}
      </Section>
      <Section title={<Locale.SendTitle />}>
        {isSent ? (
          <WithGlyph status="success">
            <Locale.SendSame />{' '}
            <TextLink render={<Link href={`/${code}/minutes`} />}>
              <LocaleApp.MinutesOpen />
            </TextLink>
          </WithGlyph>
        ) : (
          <>
            {last ? (
              <p>
                <Locale.SendAgain />
              </p>
            ) : null}
            {isRight ? (
              <SendForm
                action={send.bind(null, place, code, from)}
                on={on}
                says={says}
                inline
                submit={<Locale.Send />}
                ask={{ title: <Locale.SendSure />, description: <Locale.SendSureNote />, keep: <Locale.SendNotYet /> }}
                over={<Note>{isDelivered(site) ? <Locale.SendTo count={invited} /> : <Locale.SendByHand />}</Note>}
              >
                {looked}
              </SendForm>
            ) : (
              <p>
                <Locale.SendWaits />
              </p>
            )}
            {byHand > 0 ? (
              <Note>
                <Locale.ByHand count={byHand} />
              </Note>
            ) : null}
          </>
        )}
      </Section>
    </>
  )
}
