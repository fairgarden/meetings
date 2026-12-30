import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { offeredAt, type Offered as Offer } from '@fairgarden/meetings/lib/ballots/offered'
import { Link } from '@fairgarden/meetings/lib/link'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { asDate, wallAt } from '@fairgarden/meetings/lib/times'
import { Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { LocaleAgenda } from '../agenda/_locales'

/** Whose term ends, and what is empty: a sentence each. */
async function Why({ offer: { ends, empty, position }, names }: { offer: Offer; names: ReadonlyMap<string, string> }) {
  const nameless = await LocaleApp.AMember.text()
  return (
    <p>
      {ends.map(({ account, until }) => (
        <span key={account}>
          <LocaleAgenda.TermEnds name={names.get(account) ?? nameless} until={asDate(until!)} />{' '}
        </span>
      ))}
      {empty === 0 ? null : (position.seats ?? 1) === 1 ? <LocaleAgenda.HeldByNobody /> : <LocaleAgenda.OpenSeats count={empty} />}
    </p>
  )
}

/** The elections that a meeting is due, for whoever puts its agenda together: none is on it by itself. */
export async function OfferedElections({ here: { site, whole, around } }: { here: MeetingHere }) {
  const { meeting, items, timeZone } = whole
  const those = await offeredAt(site, meeting, items, wallAt(meeting.startsAt, timeZone).day)
  if (those.length === 0) return null
  return (
    <Section title={<LocaleAgenda.Offered />}>
      <p>
        <LocaleAgenda.OfferedNote />
      </p>
      {those.map((one) => (
        <Stack tight key={one.position.id}>
          <h3 className={type.typeFieldLabel}>{one.position.title}</h3>
          <Why offer={one} names={around.names} />
          <Stack row>
            <Button render={<Link href={`/${meeting.code}/add/election/${encodeURIComponent(one.position.id)}`} />} nativeButton={false}>
              <LocaleAgenda.PutItOn />
            </Button>
          </Stack>
        </Stack>
      ))}
    </Section>
  )
}
