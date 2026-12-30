import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import type { AskedOf } from '@fairgarden/meetings/lib/ballots/asked'
import type { Place } from '@fairgarden/meetings/lib/href'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { Locale } from '../../../_locales'
import { say } from './actions'
import type { SaidOn } from './said-on'

/** What it says where something was too late, or is not theirs to do. */
export const saysOfElections = async () => ({
  'needs-name': await Locale.ElectionNeedsName.text(),
  'nominations-closed': await Locale.ElectionNominationsClosed.text(),
  'no-vote': await Locale.ElectionNoVote.text(),
  'ballot-open': await Locale.ElectionVoteTooLate.text(),
  'not-pending': await Locale.ElectionVoteTooLate.text(),
})

export interface Saying {
  place: Place
  on: OnPage
  code: string
  election: string
  /** Where they are asked. */
  at: SaidOn
}

/** One question with two answers: whether they would serve, or whether they take it. */
async function Question({ place, on, code, election, at, candidate, does, yes, no, children }: Saying & { candidate: string; does: 'answer' | 'take'; yes: ReactNode; no: ReactNode; children: ReactNode }) {
  return (
    <SendForm
      action={say.bind(null, place, code, election, at)}
      on={on}
      says={await saysOfElections()}
      inline
      submit={no}
      button={{ variant: 'outline', name: 'says', value: 'no' }}
      besides={
        <Button type="submit" variant="solid" name="says" value="yes">
          {yes}
        </Button>
      }
    >
      <input type="hidden" name="do" value={does} />
      <input type="hidden" name="candidate" value={candidate} />
      <p>{children}</p>
    </SendForm>
  )
}

/** What somebody is asked who was nominated by somebody else, or elected while they were not there. */
export function Asked({ asked: { position, isElected, candidate }, by, ...saying }: Saying & { asked: Pick<AskedOf, 'position' | 'isElected' | 'candidate'>; /** Who nominated them, by their name. */ by: string | null }) {
  if (isElected) {
    return (
      <Question {...saying} candidate={candidate} does="take" yes={<Locale.ElectionTakeIt />} no={<Locale.ElectionNoThankYou />}>
        <Locale.ElectionElectedAsked position={position} />
      </Question>
    )
  }
  return (
    <Question {...saying} candidate={candidate} does="answer" yes={<Locale.ElectionIllStand />} no={<Locale.ElectionNoThankYou />}>
      {by ? <Locale.ElectionAsked name={by} position={position} /> : <Locale.ElectionAskedByNobody position={position} />}
    </Question>
  )
}
