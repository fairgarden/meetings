import type { ReactNode } from 'react'
import { Alert } from '@fairgarden/design/feedback/alert'
import type { Meeting } from '@fairgarden/meetings/lib/meetings'
import { noticeDueIs, noticeDueOn } from '@fairgarden/meetings/lib/planned-ahead'
import { asDate } from '@fairgarden/meetings/lib/times'
import type { Unsent } from '@fairgarden/meetings/lib/unsent'
import { Locale } from '../../../_locales'
import { Locale as LocaleMeeting } from '../_locales'

/** What everybody is to be told, and nobody has yet: since when it waits, whether it is tried again, and what somebody can do meanwhile. */

type Its = { unsent: Unsent; meeting: Meeting; timeZone: string }

export function AboutUnsent({ unsent: { what, since, is }, meeting, timeZone }: Its) {
  if (is === 'printing') return <LocaleMeeting.UnsentPrinting what={what} />
  // The day everybody is to have it by, where a document names one and it has not passed.
  const by = what === 'notice' && meeting.noticeInDocuments && noticeDueIs(meeting, timeZone) === 'ahead' ? asDate(noticeDueOn(meeting, timeZone)) : undefined
  return (
    <>
      {is === 'over' ? <LocaleMeeting.UnsentOver /> : <LocaleMeeting.UnsentWaits since={{ value: since, timeZone }} />} {by ? <LocaleMeeting.UnsentBy by={by} /> : <LocaleMeeting.UnsentMeanwhile what={what} />}
    </>
  )
}

export function UnsentAlert({ action, triesAgain = false, ...its }: Its & { action?: ReactNode; /** The button there does, and not only goes to where one is. */ triesAgain?: boolean }) {
  const { what, is } = its.unsent
  const isFine = is === 'printing'
  return (
    <Alert status={isFine ? 'info' : 'warning'} statusLabel={isFine ? <Locale.StatusInformation /> : <Locale.StatusWarning />} title={isFine ? <LocaleMeeting.UnsentGoing what={what} /> : is === 'over' ? <LocaleMeeting.UnsentNot what={what} /> : <LocaleMeeting.UnsentTitle what={what} />} role="note" action={isFine ? undefined : action}>
      <AboutUnsent {...its} /> {triesAgain && is === 'waiting' ? <LocaleMeeting.UnsentAgain /> : null}
    </Alert>
  )
}
