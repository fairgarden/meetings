import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { inSentence } from '@fairgarden/meetings/lib/in-words'
import { Link } from '@fairgarden/meetings/lib/link'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { lettersHere, type LettersHere } from '@fairgarden/meetings/lib/notice-here'
import { isToGoAgain } from '@fairgarden/meetings/lib/notices'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { isWaiting } from '@fairgarden/meetings/lib/waiting-notice'
import { Locale } from '../../../_locales'
import { Locale as LocaleMeeting } from '../_locales'
import { takeItBack } from '../notice/actions'

/** How many letters there are of the notice, and how many of them were mailed. Nothing where there are none. */
export function Letters({ letters }: Pick<LettersHere, 'letters'>) {
  if (!letters) return <LocaleMeeting.LettersNotAsked />
  const { toMail: left, mailed } = letters
  if (left === 0) return mailed === 0 ? null : <LocaleMeeting.LettersAll mailed={mailed} />
  return mailed === 0 ? <LocaleMeeting.LettersLeft left={left} /> : <LocaleMeeting.LettersSome left={left} mailed={mailed} />
}

/** That something takes the notice back, with how many letters there are of it before that, and what becomes of them after. */
export function LettersLost({ letters, children }: Pick<LettersHere, 'letters'> & { children: ReactNode }) {
  return (
    <>
      <Letters letters={letters} /> {children} {letters?.toMail === 0 ? null : <LocaleMeeting.LettersStop />} {letters?.mailed === 0 ? null : <LocaleMeeting.LettersTold />}
    </>
  )
}

/** Take the notice back that waits for its time, once that was asked again. `from` is the page it is on. */
export async function TakeItBack({ here: { place, whole, on }, from, letters }: { here: MeetingHere; from: 'notice' | 'agenda'; letters: LettersHere['letters'] }) {
  return (
    <SendForm
      action={takeItBack.bind(null, place, whole.meeting.code, from)}
      on={on}
      says={{ 'moved-on': await LocaleMeeting.NoticeMovedOn.text() }}
      inline
      submit={<LocaleMeeting.NoticeTakenBack />}
      button={{ variant: 'outline' }}
      saved={await LocaleMeeting.NoticeBackToast.text()}
      ask={{
        title: <LocaleMeeting.NoticeBackSure />,
        description: (
          <LettersLost letters={letters}>
            <LocaleMeeting.NoticeBackNote />
          </LettersLost>
        ),
        keep: <LocaleMeeting.Keep />,
      }}
    />
  )
}

const TAKES_BACK = { change: <LocaleMeeting.TakesBackChange />, item: <LocaleMeeting.TakesBackItem />, agenda: <LocaleMeeting.TakesBackAgenda /> }

/**
 * Over what can be changed about a meeting, for whoever a change of theirs
 * takes the notice back that waits for its time: when that goes, how many
 * letters of it are out by now, and what a change does. And once it was taken
 * back, that it has to be scheduled again.
 */
export async function NoticeStands({ here, of }: { here: MeetingHere; of: 'change' | 'item' | 'agenda' }) {
  const { whole, who, can, around } = here
  const { meeting, at, timeZone } = whole
  const isKept = keeps(who, meeting)
  const isShut = meeting.nobodyOpens !== null
  if (!isKept && !can('order')) return null
  if (isToGoAgain(whole)) {
    return (
      <Alert
        status="warning"
        statusLabel={<Locale.StatusWarning />}
        title={<LocaleMeeting.WasTakenBack />}
        role="note"
        action={
          isKept ? (
            <Button size="sm" render={<Link href={`/${meeting.code}/${isShut ? 'place' : 'notice'}`} />} nativeButton={false}>
              {isShut ? <LocaleApp.SeeThePlace /> : <LocaleMeeting.ScheduleAgain />}
            </Button>
          ) : undefined
        }
      >
        {isShut && at ? <LocaleMeeting.WasTakenBackOpens place={inSentence(at.name, around)} /> : <LocaleMeeting.WasTakenBackNote />}
      </Alert>
    )
  }
  if (!isWaiting(meeting)) return null
  const waits = await lettersHere(here)
  const letters = waits?.letters
  const says = (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleMeeting.GoesOut at={{ value: meeting.noticeGoesAt!, timeZone }} />} role="note">
      {waits ? <LettersLost letters={letters}>{TAKES_BACK[of]}</LettersLost> : TAKES_BACK[of]}
    </Alert>
  )
  return of === 'agenda' ? (
    <Stack>
      {says}
      <TakeItBack here={here} from="agenda" letters={letters} />
    </Stack>
  ) : (
    says
  )
}
