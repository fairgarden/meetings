import { asDate } from '@fairgarden/meetings/lib/times'
import type { Counts as Those } from '@fairgarden/meetings/lib/when-it-counts'
import { Locale as LocaleMeeting } from '../_locales'

/** From when on a vote on a change to the documents counts, or until when everybody has to have its words. */
export const Counts = ({ is, day, days, isDraft }: Those) => {
  const its = { day: asDate(day), days }
  if (is === 'from') return <LocaleMeeting.CountsFrom day={its.day} />
  if (is === 'late') return <LocaleMeeting.CountsLate {...its} />
  return isDraft ? <LocaleMeeting.CountsBy {...its} /> : <LocaleMeeting.CountsByNotice {...its} />
}
