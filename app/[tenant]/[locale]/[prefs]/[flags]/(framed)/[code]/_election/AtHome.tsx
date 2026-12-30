import { Link as TextLink } from '@fairgarden/design/actions/link'
import { askedOf } from '@fairgarden/meetings/lib/ballots/asked'
import type { Place } from '@fairgarden/meetings/lib/href'
import { nameOfMeeting, type Reading } from '@fairgarden/meetings/lib/in-words'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingAt } from '@fairgarden/meetings/lib/meetings'
import { namesOf } from '@fairgarden/meetings/lib/people'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Locale } from '../../../_locales'
import { Asked } from './Asked'

/** On somebody's first page: every election they were nominated in, or elected at, and have yet to say anything to. */
export async function AskedAtHome({ tenant, sub, place, reading }: { tenant: string; sub: string; place: Place; reading: Reading }) {
  const those = await askedOf(tenant, sub)
  if (those.length === 0) return null
  const names = await namesOf(tenant, those.flatMap(({ by }) => by ?? []))
  const meetings = await Promise.all(those.map(({ code }) => meetingAt(tenant, code)))
  return (
    <Section title={<Locale.ElectionAskedTitle />} plain>
      {await Promise.all(
        those.map(async (one, nth) => {
          const meeting = meetings[nth]
          return meeting ? (
            <Stack tight key={one.candidate}>
              <Note>
                <TextLink render={<Link href={`/${one.code}/items/${one.election}`} />}>
                  <Locale.ElectionAskedFor name={await nameOfMeeting(meeting, reading)} date={{ value: meeting.startsAt, timeZone: reading.timeZone }} />
                </TextLink>
              </Note>
              <Asked place={place} on={{ page: '/', whose: sub }} code={one.code} election={one.election} at="home" asked={one} by={one.byName ?? (one.by === null ? null : (names.get(one.by) ?? null))} />
            </Stack>
          ) : null
        })
      )}
    </Section>
  )
}
