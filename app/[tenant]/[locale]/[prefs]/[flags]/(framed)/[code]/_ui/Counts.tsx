import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { asDate } from '@fairgarden/meetings/lib/times'
import type { Counts as Those } from '@fairgarden/meetings/lib/when-it-counts'
import { Locale } from '../../../_locales'
import { Locale as LocaleMeeting } from '../_locales'

const inWords = ({ is, day, days, isDraft }: Those): ReactNode => {
  const its = { day: asDate(day), days }
  if (is === 'from') return <LocaleMeeting.CountsFrom day={its.day} />
  if (is === 'late') return <LocaleMeeting.CountsLate {...its} />
  if (is === 'by') return isDraft ? <LocaleMeeting.CountsBy {...its} /> : <LocaleMeeting.CountsByNotice {...its} />
  if (days === 0) return <LocaleMeeting.CountsOnceTold />
  return is === 'telling' ? <LocaleMeeting.CountsTelling {...its} /> : <LocaleMeeting.CountsTellingLate {...its} />
}
/** From when on a vote on a change to the documents counts, or until when everybody has to have its words. While those are being sent, with the way to where that is seen to. */
export const Counts = (its: Those) => (
  <>
    {inWords(its)}{' '}
    {its.to && its.is.startsWith('telling') ? (
      <TextLink href={its.to} target="_blank" rel="noreferrer">
        <Locale.OpenInProcedure />
      </TextLink>
    ) : null}
  </>
)
