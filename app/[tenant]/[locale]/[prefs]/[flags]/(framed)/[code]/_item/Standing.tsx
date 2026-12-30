import type { ReactNode } from 'react'
import { Badge } from '@fairgarden/design/feedback/badge'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { holdersOf, type Holder } from '@fairgarden/meetings/lib/holders'
import type { Around } from '@fairgarden/meetings/lib/in-words'
import { becameOf, type Effect, type ItemState } from '@fairgarden/meetings/lib/kinds'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { positionsOf, type Position } from '@fairgarden/meetings/lib/planning-rules'
import type { Site } from '@fairgarden/meetings/lib/site'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { glyphOf, outcomeOf } from '../../../_outcome/outcomes'
import { Locale as LocaleMeeting } from '../_locales'

/** Whether it is on the agenda, where that is worth saying. */
export const ItemStanding = ({ state }: { state: ItemState }): ReactNode => ({ on: <LocaleMeeting.IsOn />, asked: <LocaleMeeting.IsAsked />, waits: <LocaleMeeting.IsWaiting />, aside: <LocaleMeeting.IsAside />, withdrawn: <LocaleMeeting.IsWithdrawn /> })[state]
/** The same as a badge, and what became of it at its meeting where no motion under it says so. */
export const ItemBadge = ({ item }: { item: Pick<Item, 'state' | 'kind' | 'outcome' | 'work' | 'tasks' | 'fromCommittee'> }) => {
  const { state, kind, outcome, work } = item
  if (state === 'on') return outcome && (work || (kind !== 'motion' && kind !== 'amendment')) ? <Badge status={glyphOf(becameOf(item))}>{outcomeOf(becameOf(item))}</Badge> : null
  return state === 'asked' || state === 'waits' ? (
    <Badge status="warning">
      <ItemStanding state={state} />
    </Badge>
  ) : (
    <Badge>
      <ItemStanding state={state} />
    </Badge>
  )
}

/** Names in a row, as a sentence has them. */
export const namesIn = async (accounts: readonly string[], { locale, names }: Around): Promise<string> => {
  const nobodys = await LocaleApp.AMember.text()
  return new Intl.ListFormat(locale).format(accounts.map((account) => names.get(account) ?? nobodys))
}

/** Who has a position now, and until when: in one line, under its name. */
export async function HeldBy({ position, holders, around }: { position: string; /** Undefined where it could not be asked. */ holders: readonly Holder[] | undefined; around: Around }) {
  if (!holders) return <LocaleMeeting.HeldNotAsked />
  const those = holders.filter(({ position: { id } }) => id === position)
  if (those.length === 0) return <LocaleMeeting.HeldByNobody />
  const name = await namesIn(those.map(({ account }) => account), around)
  const until = those.length === 1 ? those[0].until : null
  return until ? <LocaleMeeting.HeldUntil name={name} until={asDate(until)} /> : <LocaleMeeting.HeldBy name={name} />
}

/** The same for the page of an election, with how long a term of it is and how many are elected. */
export async function Office({ site, effect, around }: { site: Site; effect: Extract<Effect, { what: 'office' }>; around: Around }) {
  const [positions, holders] = await Promise.all([positionsOf(site), ifAtAll(holdersOf(site))])
  const { term }: Partial<Position> = positions.find(({ id }) => id === effect.position.id) ?? {}
  const { seats = 1, kind = 'term', from, until } = effect
  const those = holders?.filter(({ position: { id } }) => id === effect.position.id)
  const untils = [...new Set(those?.flatMap(({ until }) => until ?? []))].sort()
  return (
    <Facts>
      <Fact label={<LocaleMeeting.HeldLabel />}>{!those ? <LocaleMeeting.HeldNotAsked /> : those.length === 0 ? <LocaleMeeting.Nobody /> : await namesIn(those.map(({ account }) => account), around)}</Fact>
      {untils.length > 0 ? (
        <Fact label={<LocaleMeeting.Until />}>
          <LocaleMeeting.DayLong date={asDate(untils[0])} />
        </Fact>
      ) : null}
      {seats > 1 ? <Fact label={<LocaleMeeting.Seats />}>{seats}</Fact> : null}
      {kind === 'vacancy' ? (
        <Fact label={<LocaleMeeting.ElectedFor />}>
          <LocaleMeeting.ElectedForRest />
        </Fact>
      ) : term && !until ? (
        <Fact label={<LocaleMeeting.Term />}>
          <LocaleMeeting.TermYears years={term} />
        </Fact>
      ) : null}
      {from ? (
        <Fact label={<LocaleMeeting.TermBegins />}>
          <LocaleMeeting.DayLong date={asDate(from)} />
        </Fact>
      ) : null}
      {until ? (
        <Fact label={<LocaleMeeting.TermEnds />}>
          <LocaleMeeting.DayLong date={asDate(until)} />
        </Fact>
      ) : null}
    </Facts>
  )
}
