import { useId, type ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import type { Outcome } from '@fairgarden/meetings/lib/kinds'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { candidatesOf, elected } from '@fairgarden/meetings/lib/live/electing'
import { byAllMembers } from '@fairgarden/meetings/lib/live/comes'
import { answersTo, isMain, type Held, type HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { countAt } from '@fairgarden/meetings/lib/minutes/came-of-it'
import { ballotsOf, CAME_OF_IT, hasNumbers, isDoneThere, lacksMethod, onBallot, onRollOf, SAID_HOW, votesOn } from '@fairgarden/meetings/lib/minutes/correcting'
import { wasThere } from '@fairgarden/meetings/lib/minutes/drafting'
import { moverOf } from '@fairgarden/meetings/lib/minutes/in-record'
import { answerBox, mayBox, NO_ANSWER, votesBox } from '@fairgarden/meetings/lib/minutes/right-forms'
import { writtenIn } from '@fairgarden/meetings/lib/minutes/who-was-elected'
import { changedSince } from '@fairgarden/meetings/lib/policy-deliveries'
import { ChecksField, OnlyAsked, RadioField, SelectField, Sure, SureOf, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import type { Site } from '@fairgarden/meetings/lib/site'
import { Locale } from '../_locales'
import styles from './record.module.css'

/** The boxes to put right what was written down at a meeting, with what is there in them: before its minutes are approved, and at the meeting that approves them. */

const OUTCOME: Record<Outcome, ReactNode> = {
  adopted: <Locale.RecordAdopted />,
  lost: <Locale.RecordLost />,
  'not-yet': <Locale.RecordNotYet />,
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
  'came-adopted': await Locale.CameAdopted.text(),
  'came-lost': await Locale.CameLost.text(),
  'came-not-yet': await Locale.CameNotYet.text(),
  'came-must-count': await Locale.CameMustCount.text(),
  'came-too-few': await Locale.CameTooFew.text(),
  'came-elected': await Locale.CameElected.text(),
  'came-earlier': await Locale.CameEarlier.text(),
  'done-there': await Locale.RecordDoneThere.text(),
  'not-on-roll': await Locale.RecordNotOnRoll.text(),
  'needs-may': await Locale.RecordNeedsMay.text(),
  'not-theirs': await Locale.ChooseNotTheirs.text(),
  'nothing-other': await Locale.RecordNothingOther.text(),
  'same-name': await Locale.SameName.text(),
})

/** What can be wrong with what somebody put right, by the time it goes into the record. */
export const wordsOfApproving = async (): Promise<Record<string, string>> => ({
  'came-otherwise': await Locale.CameOtherwise.text(),
  'corrections-clash': await Locale.CorrectionsClash.text(),
  'too-many-together': await Locale.TooManyTogether.text(),
  'way-is-gone': await Locale.WayIsGone.text(),
  'came-earlier': await Locale.CameEarlier.text(),
  'done-there': await Locale.RecordDoneThere.text(),
  'not-on-roll': await Locale.RecordNotOnRoll.text(),
  'needs-may': await Locale.RecordNeedsMay.text(),
})

/** What the documents ask of a vote is asked as they are today: that is said where they were others at the meeting. */
async function ByToday({ held: { meeting } }: { held: Held }) {
  return (await changedSince(meeting.tenant, meeting.startedAt ?? meeting.startsAt)) ? <Locale.RecordByToday /> : null
}

/** What somebody can have answered as the roll was called. */
const answersToPick = async () => [
  { value: 'yes', label: await Locale.RecordAnsweredYes.text() },
  { value: 'no', label: await Locale.RecordAnsweredNo.text() },
  { value: 'abstain', label: await Locale.RecordAbstained.text() },
  { value: NO_ANSWER, label: await Locale.RecordNoAnswer.text() },
]
function Answers({ those, label, note, items }: { those: readonly { id: string; name: string; answer: string }[]; label: ReactNode; note: ReactNode; items: Awaited<ReturnType<typeof answersToPick>> }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} aria-describedby={`${id}-note`} className={styles.group}>
      <p id={id} className={type.typeFieldLabel}>
        {label}
      </p>
      <p id={`${id}-note`} className={`${type.typeCaption} ${styles.note}`}>
        {note}
      </p>
      <div className={styles.roll}>
        {those.map((one) => (
          <SelectField key={one.id} name={answerBox(one.id)} label={one.name} items={items} defaultValue={one.answer} inLine />
        ))}
      </div>
    </div>
  )
}
/** A roll call: each who answered, with what they said, and whoever else was there and could vote. That is in the minutes by name; who marked what on a ballot is nowhere, and nobody is asked it. */
async function RollOf({ held, motion }: { held: Held; motion: HeldMotion }) {
  const [items, someone] = await Promise.all([answersToPick(), LocaleApp.AMember.text()])
  const answers = answersTo(held, motion.id)
  const all = onRollOf(held, motion.id).map(({ id, name }) => ({ id, name: name ?? someone, answer: answers.get(id) ?? NO_ANSWER }))
  const [those, others] = [all.filter(({ id }) => answers.has(id)), all.filter(({ id }) => !answers.has(id))]
  return (
    <>
      <Answers those={those} label={<Locale.RecordAnswers />} note={<Locale.RecordAnswersNote />} items={items} />
      {others.length > 0 ? (
        <Folded name={<Locale.RecordMoreAnswers />}>
          <Answers those={others} label={<Locale.RecordMoreAnswers />} note={<Locale.RecordMoreAnswersNote />} items={items} />
        </Folded>
      ) : null}
    </>
  )
}

export async function RecordOfMotion({ site, held, motion, locale }: { site: Site; held: Held; motion: HeldMotion; locale: string }) {
  const words = isMain(motion.kind) ? asText(motion, locale) : ''
  const outcome = motion.outcome!
  const isUnsaid = lacksMethod(motion, 'adopted')
  const isDone = isDoneThere(held, motion)
  const byVotes = countAt(held, motion) !== undefined
  const all = byVotes && !isDone ? await byAllMembers(site, held, motion) : null
  const isRollCall = motion.method === 'roll-call'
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
      {isRollCall ? <RollOf held={held} motion={motion} /> : null}
      {all ? <TextField name="suspended" label={<Locale.RecordSuspended />} note={<Locale.RecordSuspendedNote />} numeric most={4} chars={6} optional={all.suspended === null} defaultValue={all.suspended} /> : null}
      <SureOf name="comes">
        <Locale.RecordComesSure />
      </SureOf>
      {isDone || byVotes ? (
        <Note>
          {isDone ? (
            <Locale.RecordDoneThere />
          ) : (
            <>
              {isRollCall ? <Locale.RecordByAnswers /> : <Locale.RecordByVotes />} <ByToday held={held} />
            </>
          )}
        </Note>
      ) : (
        <RadioField name="outcome" label={<Locale.RecordOutcome />} items={canBe.map((value) => ({ value, label: OUTCOME[value] }))} defaultValue={outcome} canBeRefused />
      )}
    </>
  )
}

/** Whether somebody who was written in may serve. */
const MayServe = ({ choice, name }: ReturnType<typeof writtenIn>[number]) => (
  <RadioField
    name={mayBox(choice)}
    label={<Locale.RecordMay name={name} />}
    note={<Locale.RecordMayNote />}
    items={[
      { value: 'yes', label: <Locale.RecordYes /> },
      { value: 'no', label: <Locale.RecordNo /> },
    ]}
    beside
    canBeRefused
  />
)
/** The same as the minutes are approved, where by all that was agreed to they are elected, and nobody has said it yet. */
export const MayServeAsked = ({ held, elections }: { held: Held; elections: readonly string[] }) =>
  elections.flatMap((id) => writtenIn(held, id)).map((one) => (
    <OnlyAsked key={one.choice} name={mayBox(one.choice)}>
      <MayServe {...one} />
    </OnlyAsked>
  ))

/** Who was elected, where nobody voted on it; and else the votes, which that follows from. */
export function RecordOfElection({ held, election: { id, seats } }: { held: Held; election: Held['elections'][number] }) {
  const all = candidatesOf(held, id)
  const rounds = ballotsOf(held, id)
  if (rounds.length === 0) return <ChecksField name="elected" label={<Locale.RecordElected />} note={<Locale.RecordElectedNote count={seats} />} items={all.map((one) => ({ value: one.id, label: one.name }))} defaultValue={elected(held, id).map((one) => one.id)} />
  const lines = rounds.map((ballot) => ({ ballot, its: votesOn(held, ballot).map((one) => ({ ...one, called: onBallot(held, ballot, one.choice)! })) }))
  return (
    <>
      {lines.map(({ ballot, its }) => (
        <Stack key={ballot.id}>
          <h2>
            <LocaleApp.MinutesRound nth={ballot.round} />
          </h2>
          <Stack row>
            {its.map(({ called, ...one }) => (
              <TextField key={one.choice} name={votesBox(one)} label={called.name} defaultValue={one.votes} numeric chars={4} />
            ))}
          </Stack>
        </Stack>
      ))}
      {writtenIn(held, id).map((one) => (
        <MayServe key={one.choice} {...one} />
      ))}
      <SureOf name="comes">
        <Locale.RecordComesSure />
      </SureOf>
      <Note>
        <Locale.RecordElectedByVotes /> <ByToday held={held} />
      </Note>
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
