import type { ReactNode } from 'react'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { candidatesOf, elected, stillIn } from '@fairgarden/meetings/lib/live/electing'
import type { Candidate, Election, Held } from '@fairgarden/meetings/lib/live/held'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import { Locale as LocaleMeeting } from '../_locales'

/** Whom somebody was nominated by, as everybody sees it. */
export const nominatedBy = ({ by, byName, fromCommittee, account }: Pick<Candidate, 'by' | 'byName' | 'fromCommittee' | 'account'>, names: ReadonlyMap<string, string>): ReactNode => {
  if (fromCommittee === null && by !== null && by === account) return <LocaleMeeting.ElectionStandsThemselves />
  const name = fromCommittee ?? byName ?? (by === null ? undefined : names.get(by))
  return name ? <LocaleMeeting.ElectionNominatedBy name={name} /> : null
}

/** How somebody stands: whoever can't, or would rather not, is only there for whoever keeps the meeting. */
const standingOf = ({ round, takes, withdrawn, accepts, mayServe }: Candidate): ReactNode => {
  if (round !== null) return takes === null ? <LocaleMeeting.ElectionElectedNotSaid /> : <LocaleMeeting.ElectionWasElected />
  if (withdrawn) return <LocaleMeeting.ElectionStoodDown />
  if (accepts === 'no') return <LocaleMeeting.ElectionSaidNo />
  return accepts === null && mayServe !== false ? <LocaleMeeting.ElectionNotAsked /> : null
}

/** Everybody who was nominated and stands, in the order they were, each with their own words. */
export function WhoStands({ here: { who, whole, around }, held, election: { id } }: { here: MeetingHere; held: Held; election: Election }) {
  const isKept = keeps(who, whole.meeting)
  const others = isKept ? candidatesOf(held, id).filter(({ round }) => round === null) : stillIn(held, id)
  const those = [...elected(held, id), ...others]
  if (those.length === 0) {
    return (
      <p>
        <LocaleMeeting.ElectionNobodyStands />
      </p>
    )
  }
  return (
    <IndexRows kind="article">
      <RowsList>
        {those.map((one) => (
          <IndexRow key={one.id}>
            <IndexRowTitle render={<h3 />}>{one.name}</IndexRowTitle>
            <IndexRowMeta>
              <Dotted parts={[nominatedBy(one, around.names), standingOf(one)]} />
            </IndexRowMeta>
            {one.words ? <Words>{one.words}</Words> : null}
            {!isKept || one.round !== null ? null : one.mayServe === false ? (
              <div>
                <WithGlyph status="warning">
                  <LocaleMeeting.ElectionMayNotServe /> {one.whyNot}
                </WithGlyph>
                <Note>
                  <LocaleMeeting.ElectionMayNotSeen />
                </Note>
              </div>
            ) : one.mayServe === null && !one.withdrawn && one.accepts !== 'no' ? (
              <WithGlyph status="info">
                {one.whyNot ? <LocaleMeeting.ElectionMayServeAsks why={one.whyNot} /> : <LocaleMeeting.ElectionMayServeUnknown />}
              </WithGlyph>
            ) : null}
          </IndexRow>
        ))}
      </RowsList>
    </IndexRows>
  )
}
