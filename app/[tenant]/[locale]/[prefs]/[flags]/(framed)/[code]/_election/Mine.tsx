import { isFilledAlready } from '@fairgarden/meetings/lib/ballots/filled'
import { candidatesOf, undeclared } from '@fairgarden/meetings/lib/live/electing'
import type { Candidate, Election, Held } from '@fairgarden/meetings/lib/live/held'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Section } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { wordsOfPicking } from '../../../_ballot/words'
import { Locale } from '../../../_locales'
import { Locale as LocaleMeeting } from '../_locales'
import { Asked, saysOfElections, type Saying } from './Asked'
import { nominate, say, write } from './actions'
import { headedBy } from './headed'
import { MOST_WORDS } from './said-on'

/** Their name on the list: a few words of their own beside it, and the way off it. */
async function Stands({ own, saying }: { own: Candidate; saying: Saying }) {
  const { place, on, code, election, at } = saying
  const says = await saysOfElections()
  return (
    <>
      <WithGlyph status="success">
        <LocaleMeeting.ElectionYouStand />
      </WithGlyph>
      {own.mayServe === false ? (
        <WithGlyph status="warning">
          <LocaleMeeting.ElectionYouMayNot />
        </WithGlyph>
      ) : null}
      <SendForm action={write.bind(null, place, code, election, own.id)} on={on} says={says} saved={await LocaleMeeting.ElectionSaved.text()} inline submit={<LocaleMeeting.ElectionSaveWords />} button={{ variant: 'outline' }}>
        <TextField name="words" label={<LocaleMeeting.ElectionOwnWords />} note={<LocaleMeeting.ElectionOwnWordsNote />} optional lines={4} most={MOST_WORDS} defaultValue={own.words} />
      </SendForm>
      <SendForm action={say.bind(null, place, code, election, at)} on={on} says={says} inline submit={<LocaleMeeting.ElectionStandDown />} button={{ variant: 'text', name: 'says', value: 'no' }}>
        <input type="hidden" name="do" value="answer" />
        <input type="hidden" name="candidate" value={own.id} />
      </SendForm>
    </>
  )
}

interface AtElection {
  here: MeetingHere
  held: Held
  election: Election
}

const sayingOf = ({ here: { place, on, whole }, election: { id } }: AtElection): Saying => ({ place, on, code: whole.meeting.code, election: id, at: 'item' })
const ownOf = ({ here: { who }, held, election: { id } }: AtElection) => candidatesOf(held, id).find(({ account }) => account === who.sub)

/** Whether they have something to say to it: they were nominated, or elected while they were not there. */
const waitsForThem = (all: AtElection): Candidate | undefined => {
  const own = ownOf(all)
  if (!own) return undefined
  const { here, held, election } = all
  if (own.round !== null) return own.takes === null && here.can('take-office') ? own : undefined
  return here.can('nominate') && election.state !== 'decided' && !undeclared(held) && !isFilledAlready(election, here.whole.filled) && !own.withdrawn && own.accepts === null && own.mayServe !== false ? own : undefined
}

/** The question to them, before all there is to read. */
export function AskedHere(all: AtElection) {
  const own = waitsForThem(all)
  if (!own) return null
  const by = own.fromCommittee ?? own.byName ?? (own.by === null ? null : (all.here.around.names.get(own.by) ?? null))
  return (
    <Section title={<Locale.ElectionAskedTitle />} plain>
      <Asked {...sayingOf(all)} asked={{ position: all.election.title, isElected: own.round !== null, candidate: own.id }} by={by} />
    </Section>
  )
}

/** What there is to do with an election for somebody who may vote: stand, write a few words of their own, or nominate somebody else. */
export async function Yours(all: AtElection) {
  const { here, held, election } = all
  const { place, on, mine, who, can } = here
  const { id, state } = election
  const own = ownOf(all)
  if (own && own.round !== null) {
    return own.takes === 'yes' ? (
      <WithGlyph status="success">
        <LocaleMeeting.ElectionYouWereElected />
      </WithGlyph>
    ) : null
  }
  if (!can('nominate') || state === 'decided' || undeclared(held) || isFilledAlready(election, here.whole.filled)) return null
  const saying = sayingOf(all)
  const isOpen = state === 'planned' || state === 'nominating'
  const isAsked = waitsForThem(all) !== undefined
  const stands = own !== undefined && !own.withdrawn && own.accepts === 'yes'
  const committees = headedBy(who)
  const says = await saysOfElections()
  return (
    <>
      {stands ? <Stands own={own} saying={saying} /> : null}
      {!isAsked && !stands && isOpen && mine?.votes ? (
        <SendForm action={say.bind(null, place, saying.code, id, 'item')} on={on} says={says} inline submit={<Locale.ElectionIllStand />} button={{ variant: 'outline', name: 'do', value: 'stand' }} />
      ) : null}
      {isOpen && mine?.votes ? (
        <Folded name={<LocaleMeeting.ElectionNominateSomebody />}>
          <SendForm key={held.candidates.length} action={nominate.bind(null, place, saying.code, id)} on={on} says={says} saved={await LocaleMeeting.ElectionNominated.text()} inline submit={<LocaleMeeting.ElectionNominate />} button={{ variant: 'outline' }}>
            <p>
              <LocaleMeeting.ElectionNominateLede />
            </p>
            <NameField name="candidate" label={<LocaleMeeting.ElectionWhoToNominate />} names={held.attendees.flatMap(({ name, account }) => (name && account !== who.sub ? [name] : []))} words={await wordsOfPicking()} />
            {committees.length > 0 ? <RadioField name="for" label={<LocaleMeeting.ElectionInWhoseName />} defaultValue="" items={[{ value: '', label: <LocaleMeeting.ElectionMyOwn /> }, ...committees.map((name) => ({ value: name, label: name }))]} beside /> : null}
          </SendForm>
        </Folded>
      ) : null}
    </>
  )
}
