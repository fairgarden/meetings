import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowDek, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { notMembersOf, type AllDecided, type Decided } from '@fairgarden/meetings/lib/ballots/telling'
import { isNothing, withoutAccount, type ToldSpec } from '@fairgarden/meetings/lib/ballots/told'
import type { Around } from '@fairgarden/meetings/lib/in-words'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale } from '../_locales'
import { OnPreview } from './OnPreview'

/** What a meeting decided about who holds a position or is on a committee, in words; and how far telling the apps that keep that has come. */

const called = (names: readonly string[], locale: string) => ({ names: new Intl.ListFormat(locale).format(names), count: names.length })

/** Each a sentence of its own. */
const inWords = (spec: ToldSpec, { locale }: Around, nameless: string): ReactNode[] => {
  const nameOf = ({ name }: { name: string }) => name || nameless
  if (isNothing(spec)) return [<Locale.ToldIsNothing key="nothing" />]
  if (spec.what === 'committee') {
    const { created, joined, left } = spec
    return [
      ...(created ? [<Locale.ToldIsNew key="new" />] : []),
      ...(joined.length > 0 ? [<Locale.ToldJoin key="join" {...called(joined.map(nameOf), locale)} />] : []),
      ...(left.length > 0 ? [<Locale.ToldLeave key="leave" {...called(left.map(nameOf), locale)} />] : []),
    ]
  }
  const ends = { 'term-over': Locale.ToldTermOver, resigned: Locale.ToldHasResigned, removed: Locale.ToldIsRemoved }
  return [
    ...spec.takesOffice.map((one, nth) => (one.until ? <Locale.ToldTakesOfficeUntil key={`takes ${nth}`} name={nameOf(one)} from={asDate(one.from)} until={asDate(one.until)} /> : <Locale.ToldTakesOffice key={`takes ${nth}`} name={nameOf(one)} from={asDate(one.from)} />)),
    ...spec.leavesOffice.map((one, nth) => {
      const Ends = ends[one.how]
      return <Ends key={`leaves ${nth}`} name={nameOf(one)} />
    }),
  ]
}

const Invite = ({ members }: { members: string | undefined }) =>
  members ? (
    <Stack row>
      <Button nativeButton={false} render={<a href={`${members}/roll`} target="_blank" rel="noreferrer" />}>
        <Locale.ToldInviteThem />
      </Button>
    </Stack>
  ) : null

/** Why something was not taken, by what the app that keeps it calls that. */
const WHY: Partial<Record<string, typeof Locale.ToldNoAccount>> = { AccountNotHere: Locale.ToldNoAccount, NotTheirsToDecide: Locale.ToldNotTheirs, NamedAsOffice: Locale.ToldNamedAsOffice, CommitteeOver: Locale.ToldCommitteeOver }

/** Where one stands, for whoever keeps the meeting. */
function Stands({ one: { spec, telling, isOther, isKept, isTheirs }, around: { locale, names, timeZone }, members, nameless }: { one: Decided; around: Around; members: string | undefined; nameless: string }) {
  if (!isKept) return <Note>{spec.what === 'position' ? <Locale.ToldByHandPosition /> : <Locale.ToldByHandCommittee />}</Note>
  if (!isTheirs) {
    return <WithGlyph status="warning">{isTheirs === undefined ? <Locale.ToldWhoseUnknown /> : <Locale.ToldNotTheirs />}</WithGlyph>
  }
  const without = withoutAccount(spec)
  const unknown = without.length > 0 && (
    <>
      <WithGlyph status="warning">
        <Locale.ToldNameless {...called(without.map(({ name }) => name || nameless), locale)} />
      </WithGlyph>
      <Invite members={members} />
    </>
  )
  if (telling?.state === 'refused' && !isOther) {
    const isUnknown = telling.problem === 'AccountNotHere'
    const Why = WHY[telling.problem ?? ''] ?? Locale.ToldNotTakenOtherwise
    return (
      <>
        <WithGlyph status="danger">
          <Locale.ToldNotTaken /> <Why />
        </WithGlyph>
        {isUnknown ? <Invite members={members} /> : null}
      </>
    )
  }
  const not = telling ? notMembersOf(telling) : []
  return (
    <>
      <WithGlyph status={telling?.state === 'told' && !isOther ? 'success' : 'info'}>
        {!telling ? <Locale.ToldNotTold /> : isOther ? <Locale.ToldChangedSince /> : telling.state === 'told' && telling.toldAt ? <Locale.ToldWasTold at={{ value: telling.toldAt, timeZone }} /> : <Locale.ToldOnItsWay />}
      </WithGlyph>
      {not.length > 0 && !isOther ? (
        <WithGlyph status="warning">
          <Locale.ToldNotMembers {...called(not.map((account) => names.get(account) ?? nameless), locale)} />
        </WithGlyph>
      ) : null}
      {telling?.message && !isOther ? <WithGlyph status="warning">{telling.message}</WithGlyph> : null}
      {unknown}
    </>
  )
}

export async function DecidedAbout({ decided: { all, isUnread, isApproved }, around, members, isKept = false }: { decided: AllDecided; around: Around; /** Where the members app is, for whoever has to be invited there. */ members?: string; /** For whoever keeps the meeting: how far telling it has come. */ isKept?: boolean }) {
  const nameless = await LocaleApp.AMember.text()
  return (
    <>
      {isKept ? <OnPreview /> : null}
      <IndexRows kind="article">
        <RowsList>
          {all.map((one) => (
            <IndexRow key={one.id}>
              <IndexRowTitle render={<h3 />}>{one.spec.what === 'position' ? one.spec.position.title : one.spec.committee.name}</IndexRowTitle>
              <IndexRowDek>
                {inWords(one.spec, around, nameless).map((says, nth) => (
                  <span key={nth}>{says} </span>
                ))}
              </IndexRowDek>
              {isKept ? (
                <Stack tight>
                  <Stands one={one} around={around} members={members} nameless={nameless} />
                </Stack>
              ) : null}
            </IndexRow>
          ))}
        </RowsList>
      </IndexRows>
      {isKept && isUnread ? (
        <WithGlyph status="warning">
          <Locale.ToldHoldersUnknown />
        </WithGlyph>
      ) : null}
      {isKept && isApproved ? (
        <Note>
          <Locale.ToldIsApproved />
        </Note>
      ) : null}
    </>
  )
}
