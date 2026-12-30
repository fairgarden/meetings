import { lookOver, toBeTold } from '@fairgarden/meetings/lib/ballots/telling'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { serviceUrl } from '@fairgarden/meetings/lib/services'
import { DecidedAbout } from '../../../../_told/DecidedAbout'
import { Press } from '../../../_live/Keeping'
import { LocaleKeep as Locale } from '../_locales'
import { AskElected } from './Election'
import type { Kept } from './kept'

/** Once the meeting is over: what it decided about who does what, to look over and to have told to the apps that keep it. Nothing goes before that. */
export async function Telling({ kept: { here, held } }: { kept: Kept }) {
  const { site, around, whole } = here
  const decided = await lookOver(site, whole.meeting.code)
  const waiting = held.candidates.filter(({ round, takes }) => round !== null && takes === null)
  if (decided.all.length === 0 && waiting.length === 0) return null
  const goes = toBeTold(decided)
  return (
    <Section title={<Locale.ToTell />}>
      {waiting.map((one) => (
        <AskElected key={one.id} one={one} />
      ))}
      {decided.all.length > 0 ? <DecidedAbout decided={decided} around={around} members={serviceUrl(site, 'members')} isKept /> : null}
      {goes.length > 0 ? (
        <>
          <Note>
            <Locale.ToTellNote />
          </Note>
          <Stack row>
            <Press does="tell" about={{ seen: decided.digest }} variant="solid" size="lg">
              <Locale.Tell />
            </Press>
          </Stack>
        </>
      ) : null}
    </Section>
  )
}
