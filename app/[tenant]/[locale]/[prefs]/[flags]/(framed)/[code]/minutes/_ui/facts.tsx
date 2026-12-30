import type { ReactNode } from 'react'
import { Badge } from '@fairgarden/design/feedback/badge'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { approvedWhere } from '@fairgarden/meetings/lib/minutes/approved-where'
import type { Edition } from '@fairgarden/meetings/lib/minutes/keeping'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { LocaleMinutes as Locale } from '../_locales'

/** Whether they are a draft or approved, in a word and a glyph. */
export const StateOf = ({ is }: { is: Edition['kind'] | 'writing' }) =>
  is === 'approved' ? (
    <Badge status="success">
      <Locale.StateApproved />
    </Badge>
  ) : (
    <Badge status="info">{is === 'draft' ? <Locale.StateDraft /> : <Locale.StateWriting />}</Badge>
  )

/** The same in a sentence: under the title, and first of all on paper. `edition` is left out for what nobody was sent. */
export async function WhatItIs({ here: { site, whole }, edition }: { here: Pick<MeetingHere, 'site' | 'whole'>; edition?: Pick<Edition, 'kind' | 'approved'> }): Promise<ReactNode> {
  const { meeting, timeZone } = whole
  if (edition?.kind === 'approved' && edition.approved) {
    const { on, corrections } = edition.approved
    const date = asDate(on)
    return corrections.length > 0 ? <Locale.IsApprovedCorrected date={date} /> : <Locale.IsApproved date={date} />
  }
  if (!edition) return <Locale.IsNotSent />
  const at = await approvedWhere(site.tenant, meeting.code)
  return at ? <LocaleApp.MinutesDraftUntil date={{ value: at.startsAt, timeZone }} /> : <LocaleApp.MinutesDraft />
}

/** Who said that they are right, by the name everybody knows. */
export async function RightBy({ chair, secretary }: Pick<Edition, 'chair' | 'secretary'>) {
  const [first, second] = await Promise.all([chair, secretary].map(async (one) => one && (one.name ?? (await LocaleApp.AMember.text()))))
  return first && second ? <Locale.BothNames chair={first} secretary={second} /> : (first ?? second)
}
