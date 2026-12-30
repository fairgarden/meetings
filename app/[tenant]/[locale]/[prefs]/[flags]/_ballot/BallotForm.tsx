'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Form } from '@fairgarden/design/forms/form'
import type from '@fairgarden/design/utils/type.module.css'
import { NONE, nameBox, OTHER, picksIn, type Casting } from '@fairgarden/meetings/lib/ballots/ballot-form'
import { whoCanTell } from '@fairgarden/meetings/lib/ballots/kinds'
import { ChecksField, RadioField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { inTime, orLate, useInTheRoom, type Late } from '@fairgarden/meetings/lib/ui/in-the-room'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { orUnsent } from '@fairgarden/meetings/lib/ui/or-unsent'
import { useScripted } from '@fairgarden/meetings/lib/ui/scripted'
import { Why } from '@fairgarden/meetings/lib/ui/SendForm'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '../_locales'
import styles from './ballot.module.css'

export type Cast = (before: Casting, form: FormData) => Promise<Casting>

/** As many names as are written without unfolding more. */
const NAMES_IN_VIEW = 2

/**
 * A ballot: what is picked, then once more to look over, then it is cast.
 * What somebody picked is in this page and in what it sends, and nowhere else:
 * not in the address, and not in what the browser keeps to fill in later.
 */
export function BallotForm({
  cast,
  about = {},
  what,
  isElection,
  seats,
  choices,
  names,
  words,
  page,
  isFromHome = false,
  voters,
  was,
  children,
}: {
  cast: Cast
  /** Sent along: whose it is. */
  about?: Readonly<Record<string, string>>
  /** What is voted on. */
  what: ReactNode
  isElection: boolean
  seats: number
  choices: readonly { id: string; name: string }[]
  /** Whom a name can be picked from as it is typed. */
  names: readonly string[]
  words: { clear: string; show: string; none: string }
  /** Where this is, for whoever has to sign in again. */
  page: string
  /** It is sent before the meeting, and can be changed until it is counted. */
  isFromHome?: boolean
  /** How many vote on it in all, where that is known: of so few that the count tells on them, it says so. */
  voters?: number
  was?: Casting['picks']
  /** Read before it: all there is of what is voted on. */
  children?: ReactNode
}) {
  const scripted = useScripted()
  const isInRoom = useInTheRoom()
  const [late, setLate] = useState<Late<Casting>>()
  const send = async (before: Casting, form: FormData): Promise<Casting> => {
    // Without an answer what they just picked is on the page as they had it.
    const read = form.get('do') === 'look' ? picksIn(form, { seats }) : undefined
    const there = read && 'picks' in read ? { ...before, picks: read.picks } : before
    const asked = orUnsent<Casting>(cast, (error, at) => ({ ...there, error, at }))(before, form)
    if (!isInRoom) return asked
    // Nothing of a ballot is kept for the page that is loaded again: whoever sees that votes anew, or reads there that they have.
    const at = Date.now()
    const isLate = (answer: Casting): Casting => {
      setLate({ of: at, before, answer })
      return answer
    }
    return inTime(asked, () => isLate({ ...there, error: 'long', at }), isLate)
  }
  const [answered, dispatch, pending] = useActionState<Casting, FormData>(scripted ? send : cast, was ? { picks: was } : {})
  const state = orLate(answered, late)
  const [came] = useState(state)
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (state !== came) head.current?.focus()
  }, [state, came])
  const { picks, isLook = false, error } = state
  const says = {
    'needs-pick': useText(Locale.BallotNeedsPick),
    'needs-name': useText(Locale.BallotNeedsName),
    'too-many': useText(Locale.BallotTooMany),
    'same-twice': useText(Locale.BallotSameTwice),
    'already-voted': useText(Locale.BallotAlreadyVoted),
    'ballot-closed': useText(Locale.BallotClosed),
    'no-vote': useText(Locale.BallotNoVote),
    'on-the-device': useText(Locale.BallotOnTheDevice),
    'on-their-own': useText(Locale.BallotOnTheirOwn),
    'moved-on': useText(Locale.BallotMovedOn),
    'not-from-home': useText(Locale.BallotClosed),
    'not-sent': useText(Locale.BallotNotSent),
    long: useText(Locale.BallotLong),
  }
  const nameOf = (id: string): ReactNode => (isElection ? choices.find((one) => one.id === id)?.name : id === 'yes' ? <Locale.BallotYes /> : <Locale.BallotNo />)
  const items = isElection ? choices.map(({ id, name }) => ({ value: id, label: name })) : [{ value: 'yes', label: <Locale.BallotYes /> }, { value: 'no', label: <Locale.BallotNo /> }]
  const field = (nth: number, label: ReactNode) => <NameField key={nth} name={nameBox(nth)} label={label} optional={seats > 1} names={names} defaultValue={picks?.written[nth - 1]} words={words} />
  const isBlank = picks !== undefined && picks.choices.length + picks.written.length === 0
  const secret = { nobody: <Locale.BallotSecret />, count: <Locale.BallotSecretFew count={voters ?? 0} />, counters: <Locale.BallotSecretHome /> }[whoCanTell({ isFromHome, voters })]
  const why = error ? <Why error={error} says={says} page={page} /> : null

  return (
    <Form action={dispatch} busy={pending && error !== 'long'} noValidate autoComplete="off">
      {Object.entries(about).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className={styles.ballot}>
        <h1 ref={head} tabIndex={-1} className={`${type.typeH2} ${styles.head}`}>
          {isLook ? <Locale.BallotIsThisRight /> : what}
        </h1>
        {isLook && picks ? (
          <>
            <input type="hidden" name="picks" value={JSON.stringify(picks)} />
            <div>
              <p className={type.typeFieldLabel}>{what}</p>
              {isBlank ? (
                <p className={type.typeLead}>
                  <Locale.BallotBlank />
                </p>
              ) : (
                <>
                  <p>{isElection ? <Locale.BallotYouVote /> : <Locale.BallotYouVoteOn />}</p>
                  <ul className={`${type.typeH2} ${styles.picked}`}>
                    {picks.choices.map((id) => (
                      <li key={id}>{nameOf(id)}</li>
                    ))}
                    {picks.written.map((name, nth) => (
                      <li key={nth}>{name}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <Note>
              {isFromHome ? <Locale.BallotUntilOpened /> : <Locale.BallotForGood />} {secret}
            </Note>
            {why}
            <div className={styles.buttons}>
              <Button type="submit" name="do" value="cast" variant="solid" size="lg" disabled={pending}>
                {pending ? <Locale.BallotSending /> : isFromHome ? <Locale.BallotSendIt /> : <Locale.BallotCastIt />}
              </Button>
              <Button type="submit" name="do" value="change" size="lg" disabled={pending}>
                <Locale.BallotChangeIt />
              </Button>
            </div>
          </>
        ) : (
          // Drawn anew with what they had, once they go back to it.
          <div key={state.at ?? 0} className={styles.ballot}>
            {children}
            {seats > 1 ? (
              <div className={styles.picks}>
                <ChecksField stacked name="pick" label={<Locale.BallotPickUpTo seats={seats} />} note={secret} items={items} defaultValue={picks?.choices} />
                <div className={styles.names}>
                  <p className={type.typeFieldLabel}>
                    <Locale.BallotOtherNames />
                  </p>
                  <Note>
                    <Locale.BallotOtherNamesNote />
                  </Note>
                  {Array.from({ length: Math.min(seats, NAMES_IN_VIEW) }, (_, nth) => field(nth + 1, <Locale.BallotNameNth nth={nth + 1} />))}
                  {seats > NAMES_IN_VIEW ? <Folded name={<Locale.BallotOtherNames />}>{Array.from({ length: seats - NAMES_IN_VIEW }, (_, nth) => field(nth + 1 + NAMES_IN_VIEW, <Locale.BallotNameNth nth={nth + 1 + NAMES_IN_VIEW} />))}</Folded> : null}
                </div>
              </div>
            ) : (
              <div className={styles.picks}>
                <RadioField
                  name="pick"
                  label={<Locale.BallotPickOne />}
                  note={secret}
                  pills
                  defaultValue={picks && (isBlank ? NONE : (picks.choices[0] ?? OTHER))}
                  items={[...items, ...(isElection ? [{ value: OTHER, label: <Locale.BallotSomebodyElse />, note: <Locale.BallotSomebodyElseNote /> }] : []), { value: NONE, label: <Locale.BallotNoneOfThese />, note: <Locale.BallotNoneNote /> }]}
                />
                {isElection ? <div className={styles.other}>{field(1, <Locale.BallotTheirName />)}</div> : null}
              </div>
            )}
            {why}
            <div className={styles.buttons}>
              <Button type="submit" name="do" value="look" variant="solid" size="lg" disabled={pending}>
                {pending ? <Locale.BallotSending /> : <Locale.BallotLookOver />}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Form>
  )
}
