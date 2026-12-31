import type { ReactNode } from 'react'
import { asLabel, moneyInWords } from '@fairgarden/meetings/lib/blanks'
import type { TheySay } from '@fairgarden/meetings/lib/motion-rules'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import words from '@fairgarden/meetings/lib/ui/words.module.css'
import { Locale as LocaleMeeting } from '../_locales'

const Asks = ({ title, asks }: { title: ReactNode; asks: readonly string[] }) =>
  asks.length === 0 ? null : (
    <>
      <p>{title}</p>
      <ul>
        {asks.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ul>
    </>
  )

/** What the organization's documents have about a motion, in their own words as far as they have any for it. */
export function Said({ said: { spending, proposal, project, event, isUnread }, locale, isMade = false }: { said: TheySay; locale: string; /** The motion is on an agenda already. */ isMade?: boolean }) {
  const amount = spending && moneyInWords(spending.amount, spending.currency, locale)
  return (
    <Stack tight>
      {isUnread ? (
        <p>
          <LocaleMeeting.TheySayUnread />
        </p>
      ) : null}
      {spending ? (
        <p>
          {spending.inBudget === spending.other ? (
            <LocaleMeeting.Spending who={asLabel(spending.other, locale)} amount={amount!} />
          ) : (
            <>
              <LocaleMeeting.SpendingInBudget who={spending.inBudget} amount={amount!} /> <LocaleMeeting.SpendingNotInBudget who={spending.other} amount={amount!} />
            </>
          )}{' '}
          {spending.besides ? <LocaleMeeting.SpendingBesides /> : null} {isMade ? null : <LocaleMeeting.SpendingStill />}
        </p>
      ) : null}
      <div className={words.words}>
        <Asks title={<LocaleMeeting.ProposalAsks />} asks={proposal} />
        <Asks title={<LocaleMeeting.ProjectAsks />} asks={project} />
        <Asks title={<LocaleMeeting.EventAsks />} asks={event?.asks ?? []} />
      </div>
      {event ? (
        <Note>
          {event.days !== null && event.days >= 0 ? <LocaleMeeting.EventDays days={event.days} /> : null} {event.more ? <LocaleMeeting.EventMore /> : null}
        </Note>
      ) : null}
    </Stack>
  )
}
