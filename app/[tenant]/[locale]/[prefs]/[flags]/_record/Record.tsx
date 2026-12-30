import type { ReactNode } from 'react'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import type { Outcome } from '@fairgarden/meetings/lib/kinds'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { candidatesOf, elected } from '@fairgarden/meetings/lib/live/electing'
import { isMain, type Held, type HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { CAME_OF_IT, hasNumbers, isForSomebody, lacksMethod, SAID_HOW } from '@fairgarden/meetings/lib/minutes/correcting'
import { wasThere } from '@fairgarden/meetings/lib/minutes/drafting'
import { moverOf } from '@fairgarden/meetings/lib/minutes/in-record'
import { votesBox } from '@fairgarden/meetings/lib/minutes/right-forms'
import { ChecksField, RadioField, Sure, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Locale } from '../_locales'

/** The boxes to put right what was written down at a meeting, with what is there in them: before its minutes are approved, and at the meeting that approves them. */

const OUTCOME: Record<Outcome, ReactNode> = {
  adopted: <Locale.RecordAdopted />,
  lost: <Locale.RecordLost />,
  withdrawn: <Locale.RecordWithdrawn />,
  unseconded: <Locale.RecordUnseconded />,
  postponed: <Locale.RecordPostponed />,
  referred: <Locale.RecordReferred />,
  tabled: <Locale.RecordTabled />,
  dropped: <Locale.RecordDropped />,
  done: null,
  passed: null,
  unreached: null,
  'let-go': null,
}

/** The ways to vote. */
export const HOW: Record<(typeof SAID_HOW)[number], ReactNode> = {
  consent: <Locale.RecordByConsent />,
  voice: <Locale.RecordByVoice />,
  hands: <Locale.RecordByHands />,
  standing: <Locale.RecordByStanding />,
  counted: <Locale.RecordByCount />,
  ballot: <Locale.RecordByBallot />,
}

/** What can be wrong with what is in them. */
export const wordsOfRecord = async (): Promise<Record<string, string>> => ({
  'needs-words': await Locale.RecordNeedsWords.text(),
  'needs-count': await Locale.RecordNeedsCount.text(),
  'needs-how': await Locale.RecordNeedsMethod.text(),
  'needs-number': await Locale.RecordNeedsNumber.text(),
  'too-many-votes': await Locale.RecordTooManyVotes.text(),
  'too-many-elected': await Locale.RecordTooManyElected.text(),
  'nothing-other': await Locale.RecordNothingOther.text(),
  'same-name': await Locale.SameName.text(),
})

export async function RecordOfMotion({ held, motion, locale }: { held: Held; motion: HeldMotion; locale: string }) {
  const words = isMain(motion.kind) ? asText(motion, locale) : ''
  const outcome = motion.outcome!
  const isUnsaid = lacksMethod(motion, 'adopted')
  const canBe: Outcome[] = [...new Set<Outcome>([...CAME_OF_IT, outcome])]
  return (
    <>
      <NameField name="mover" label={<Locale.RecordMover />} names={held.attendees.flatMap(({ name }) => name ?? [])} defaultValue={moverOf(held, motion)} words={{ clear: await Locale.PickClear.text(), show: await Locale.PickShow.text(), none: await Locale.RecordNoSuchName.text() }} />
      {words ? <TextField name="words" label={<Locale.RecordWords />} note={<Locale.RecordWordsNote />} lines={3} defaultValue={words} most={MOST.motion} goesOn /> : null}
      {isUnsaid ? <RadioField name="method" label={<Locale.RecordMethod />} note={<Locale.RecordMethodNote />} items={SAID_HOW.map((value) => ({ value, label: HOW[value] }))} beside canBeRefused /> : null}
      {hasNumbers(motion) || isUnsaid ? (
        <Stack row>
          <TextField name="for" label={<Locale.RecordFor />} defaultValue={motion.for} numeric chars={4} />
          <TextField name="against" label={<Locale.RecordAgainst />} defaultValue={motion.against} numeric chars={4} />
        </Stack>
      ) : null}
      <RadioField name="outcome" label={<Locale.RecordOutcome />} items={canBe.map((value) => ({ value, label: OUTCOME[value] }))} defaultValue={outcome} />
    </>
  )
}

export function RecordOfElection({ held, election: { id, seats } }: { held: Held; election: Held['elections'][number] }) {
  const all = candidatesOf(held, id)
  const rounds = held.ballots.filter(({ election, state }) => election === id && state === 'declared').sort((one, other) => one.round - other.round)
  return (
    <>
      <ChecksField name="elected" label={<Locale.RecordElected />} note={<Locale.RecordElectedNote count={seats} />} items={all.map((one) => ({ value: one.id, label: one.name }))} defaultValue={elected(held, id).map((one) => one.id)} />
      {rounds.map((ballot) => (
        <Stack key={ballot.id}>
          <h2>
            <LocaleApp.MinutesRound nth={ballot.round} />
          </h2>
          <Stack row>
            {held.counts
              .filter((one) => one.ballot === ballot.id && isForSomebody(one))
              .map((one) => (
                <TextField key={one.choice} name={votesBox(one)} label={all.find((other) => other.id === one.choice)?.name ?? one.name ?? one.choice} defaultValue={one.votes} numeric chars={4} />
              ))}
          </Stack>
        </Stack>
      ))}
    </>
  )
}

export async function RecordOfPeople({ held }: { held: Held }) {
  const someone = await LocaleApp.AMember.text()
  const all = held.attendees.toSorted((one, other) => (one.name ?? '').localeCompare(other.name ?? ''))
  return (
    <>
      <ChecksField name="there" label={<Locale.RecordPeople />} note={<Locale.RecordPeopleNote />} items={all.map(({ id, name }) => ({ value: id, label: name ?? someone }))} defaultValue={all.filter(wasThere).map(({ id }) => id)} />
      <TextField name="besides" label={<Locale.RecordBesides />} note={<Locale.RecordBesidesNote />} optional most={MOST.name} />
      <Sure name="besides-another">
        <Locale.SameNameAnother />
      </Sure>
      <RadioField
        name="besides-votes"
        label={<Locale.RecordBesidesVotes />}
        items={[
          { value: 'yes', label: <Locale.RecordYes /> },
          { value: 'no', label: <Locale.RecordNo /> },
        ]}
        defaultValue="no"
        beside
      />
    </>
  )
}
