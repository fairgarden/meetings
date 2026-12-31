'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import type { Counted } from '@fairgarden/meetings/lib/live/comes'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { LocaleKeep as Locale } from '../_locales'
import { Untold } from './Untold'
import { Answers, Do } from '../../../_live/Keeping'
import styles from './keep.module.css'

const PAUSE_MS = 250
const PATIENCE_MS = 8_000
const numberOf = (typed: string): number | undefined => (/^\d+$/.test(typed.trim()) ? Number(typed) : undefined)

/** Asked beside the buttons, which wait for each other: this has a time limit of its own. */
const comesAt = async (path: string, inFavor: number, against: number): Promise<Counted | 'too-many' | null> => {
  const response = await fetch(`${path}?${new URLSearchParams({ for: String(inFavor), against: String(against) })}`, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(PATIENCE_MS) })
  if (!response.ok) return null
  const { tooMany, comes } = ((await response.json()) as { status: { tooMany: boolean; comes: Counted | null } }).status
  return tooMany ? 'too-many' : comes
}

/** What a count comes to, and by whose rule. */
export function Comes({ count, comes: { adopted, inDocuments, because, unmet, unsaid, unknown, untold, unread, unsure, chair } }: { count: { for: number; against: number }; comes: Counted }) {
  const locale = useLocale()
  return (
    <>
      <p className={type.typeSubhead}>{!adopted ? <Locale.ComesLost for={count.for} against={count.against} /> : unmet ? <Locale.ComesNotYet for={count.for} against={count.against} /> : <Locale.ComesAdopted for={count.for} against={count.against} />}</p>
      <Note>
        {unread ? <Locale.VotesUnread /> : unknown ? <><Locale.VotesUnknown /> <Untold those={untold} locale={locale} /></> : inDocuments ? <Locale.ComesDocuments /> : <Locale.ComesBook />} {because.join(' ')} {unsure ? <Locale.VotesUnsure /> : null} {adopted ? unmet?.join(' ') : null} {chair ? <Locale.ChairMayVote /> : null}
      </Note>
      {adopted && unsaid ? (
        <Note>
          <Locale.MakeSure /> {unsaid.join(' ')}
        </Note>
      ) : null}
    </>
  )
}

/** A vote that is counted: the two numbers, and what comes of them before that is written down. */
export function CountedVote({ motion, path, asOf, yes, no }: { motion: string; /** Where it is asked what a count comes to. */ path: string; /** What else that turns on, and can be put right beside it: it is asked again then. */ asOf: number | null; /** What the two buttons say. */ yes: ReactNode; no: ReactNode }) {
  const [typed, setTyped] = useState({ for: '', against: '' })
  const [said, setSaid] = useState<{ of: typeof typed; asOf: number | null; count: { for: number; against: number }; its: Counted | 'too-many' }>()
  // What was said of other numbers is said of none of these.
  const comes = said?.of === typed && said.asOf === asOf ? said : undefined
  const its = comes?.its === 'too-many' ? undefined : comes?.its
  useEffect(() => {
    const [inFavor, against] = [numberOf(typed.for), numberOf(typed.against)]
    if (inFavor === undefined || against === undefined) return
    const timer = setTimeout(() => {
      // Not knowing it is no reason to stop: it is worked out once more as it is sent.
      comesAt(path, inFavor, against).then(
        (its) => its && setSaid({ of: typed, asOf, count: { for: inFavor, against }, its }),
        () => {}
      )
    }, PAUSE_MS)
    return () => clearTimeout(timer)
  }, [typed, asOf, path])
  const onType = (which: 'for' | 'against', value: string) => setTyped((was) => ({ ...was, [which]: value }))
  return (
    <Do does="decide" about={{ motion }}>
      <div className={styles.count}>
        <TextField name="for" label={<Locale.CountFor />} numeric most={4} chars={6} onType={(value) => onType('for', value)} />
        <TextField name="against" label={<Locale.CountAgainst />} numeric most={4} chars={6} onType={(value) => onType('against', value)} />
      </div>
      <div role="status">{comes?.its === 'too-many' ? <WithGlyph status="warning"><Locale.TooManyVotes /></WithGlyph> : comes && its ? <Comes count={comes.count} comes={its} /> : null}</div>
      <div className={styles.answers}>
        <Answers name="adopted" value="yes" size="lg" solid={its?.adopted === true} disabled={its?.adopted === false}>
          {its?.adopted && its.unmet ? <Locale.HasTheVotes /> : yes}
        </Answers>
        <Answers name="adopted" value="no" size="lg" solid={its?.adopted === false} disabled={its?.adopted === true}>
          {no}
        </Answers>
      </div>
    </Do>
  )
}
