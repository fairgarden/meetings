'use client'

import { useState, type ReactNode } from 'react'
import { Checkbox } from '@fairgarden/design/forms/checkbox'
import { FileUpload } from '@fairgarden/design/forms/file-upload'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { asLabel, boxOf, CURRENCY, DOCUMENT, isToFill, numberTyped, piecesOf, type Blank, type Document, type Filled, type Value } from '@fairgarden/meetings/lib/blanks'
import { ACCEPTED } from '@fairgarden/meetings/lib/file-kinds'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { aroundWhat, type Sentence } from '@fairgarden/meetings/lib/motion-words'
import { RadioField, TextField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { MoneyField } from '@fairgarden/meetings/lib/ui/MoneyField'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { useScripted } from '@fairgarden/meetings/lib/ui/scripted'
import { useTyped } from '@fairgarden/meetings/lib/ui/SendForm'
import { Locale } from '../../_locales'
import { MotionWords, unsaid } from './MotionWords'
import styles from './motion.module.css'

/** What a blank can be filled in from. */
export interface Known {
  /** Everybody on the meeting's list, by their names. */
  people: readonly string[]
  committees: readonly { id: string; name: string }[]
}

/** The whole sentence as it will read, under what it is made of. */
export const Reads = ({ children }: { children: ReactNode }) => (
  <div className={styles.reads}>
    <Note>
      <Locale.MotionReads />
    </Note>
    <p>{children}</p>
  </div>
)

/** Which committee, of those there are; or by its name, where no document has a list. */
function CommitteeField({ name, label, note, committees, was, onPick }: { name: string; label: ReactNode; note?: ReactNode; committees: Known['committees']; was?: string | null; onPick?: (committee: string) => void }) {
  if (committees.length === 0) return <TextField name={name} label={label} note={note} most={120} defaultValue={was} onType={onPick} />
  return <RadioField name={name} label={label} note={note} beside canBeRefused defaultValue={committees.find((one) => one.name === was)?.id ?? (onPick && !was ? undefined : committees[0].id)} items={committees.map((one) => ({ value: one.id, label: one.name }))} onPick={onPick && ((id) => onPick(committees.find((one) => one.id === id)?.name ?? id))} />
}

/**
 * Leave something open, and say who finds it out: `children` is the box it
 * would be in, which is not asked for then. What it is called stands over that
 * box, and in its place once there is none.
 */
export function CanWait({ name, called, committees, waits, isOpen, words, onOpen, children }: { name: string; called: string; committees: Known['committees']; waits: Blank['waits']; /** Nothing is in it, and somebody said so. */ isOpen: boolean; words: { unknown: ReactNode; who: ReactNode; meeting: ReactNode; committee: ReactNode; /** Which of the two is chosen already. */ first: 'meeting' | 'committee' }; onOpen?: (open: boolean) => void; children?: ReactNode }) {
  const box = boxOf(name)
  const typed = useTyped(box.open)
  const [open, setOpen] = useState(typed ? typed.length > 0 : isOpen)
  const scripted = useScripted()
  const who: Choice[] = [
    { value: 'meeting', label: words.meeting },
    { value: 'committee', label: words.committee },
  ]
  return (
    <div className={styles.blank} role="group" aria-label={called}>
      <p className={children ? `${type.typeFieldLabel} ${styles.called}` : type.typeFieldLabel} aria-hidden>
        {called}
      </p>
      {/* A box that can't be seen could still keep the form from being sent. */}
      {!children || (scripted && open) ? null : <div className={styles.box}>{children}</div>}
      <div className={styles.knows}>
        <Checkbox
          name={box.open}
          value="yes"
          defaultChecked={open}
          onCheckedChange={(now) => {
            setOpen(now)
            onOpen?.(now)
          }}
        >
          {words.unknown}
        </Checkbox>
      </div>
      <div className={styles.waits}>
        <RadioField name={box.waits} label={words.who} defaultValue={waits?.for ?? words.first} items={who} note={<Locale.OnlySuggested />} />
        <div className={styles.which}>
          <CommitteeField name={box.committee} label={<Locale.WhichCommittee />} committees={committees} was={waits?.for === 'committee' ? waits.committee : null} />
        </div>
      </div>
    </div>
  )
}

/** Where that document is picked. */
export const DocumentUpload = ({ what, name, onFiles }: { /** What it is called: "the project document". */ what: string; name?: string; onFiles?: (files: File[]) => void }) => (
  <FileUpload label={<Locale.AttachDocument what={what} />} description={<Locale.AttachDocumentNote />} browseLabel={<Locale.ChooseOne />} dropLabel={<Locale.OrDropOne />} accept={ACCEPTED} name={name} onFiles={onFiles} onReject={onFiles} />
)

/** The document that goes with a motion: `children` is what it is added with, or it is said to be still to be written. */
export function DocumentWaits({ document: { name, waits }, committees, onOpen, children }: { document: Document; committees: Known['committees']; onOpen?: (open: boolean) => void; children?: ReactNode }) {
  const locale = useLocale()
  const words = { unknown: <Locale.DocumentUnknown />, who: <Locale.DocumentWho />, meeting: <Locale.DocumentWhoMeeting />, committee: <Locale.DocumentWhoCommittee />, first: 'committee' as const }
  return (
    <CanWait name={DOCUMENT} called={asLabel(name, locale)} committees={committees} waits={waits} isOpen={waits !== null} words={words} onOpen={onOpen}>
      {children}
    </CanWait>
  )
}

/** The box of one, by what goes in it. `onValue` has what is in it so far, and null for nothing that can be read. */
function BlankBox({ blank, known, onValue }: { blank: Blank; known: Known; onValue: (is: Value | null) => void }) {
  const locale = useLocale()
  const words = { clear: useText(Locale.PickClear), show: useText(Locale.PickShow), none: useText(Locale.PickNone) }
  const { name: called, kind, help } = blank
  // What it begins with: from then on it is the box's own.
  const [is] = useState(blank.is)
  const name = boxOf(called).is
  const label = asLabel(called, locale)
  const note = help ?? undefined
  const typed = (value: string, say: (value: string) => Value | null) => onValue(value.trim() ? say(value.trim()) : null)
  if (kind === 'money') return <MoneyField name={name} label={label} note={note} currency={is && 'money' in is ? is.currency : CURRENCY} defaultValue={is && 'money' in is ? is.money : null} onAmount={(money) => onValue(money === null ? null : { money, currency: CURRENCY })} />
  if (kind === 'date') return <TextField name={name} label={label} note={note} type="date" defaultValue={is && 'date' in is ? is.date : null} onType={(value) => typed(value, (date) => ({ date }))} />
  if (kind === 'person') return <NameField name={name} label={label} note={note} names={known.people} words={words} defaultValue={is && 'person' in is ? is.person : ''} onType={(value) => typed(value, (person) => ({ person, account: null }))} />
  if (kind === 'committee') return <CommitteeField name={name} label={label} note={note} committees={known.committees} was={is && 'committee' in is ? is.committee : null} onPick={(value) => typed(value, (committee) => ({ committee, id: null }))} />
  if (kind === 'number')
    return (
      <TextField
        name={name}
        label={label}
        note={note}
        type="decimal"
        chars={10}
        defaultValue={is && 'number' in is ? is.number : null}
        onType={(value) =>
          typed(value, (one) => {
            const number = numberTyped(one, locale)
            return number === undefined ? null : { number }
          })
        }
      />
    )
  return <TextField name={name} label={label} note={note} most={240} goesOn defaultValue={is && 'words' in is ? is.words : null} onType={(value) => typed(value, (one) => ({ words: one }))} />
}

export interface BlanksProps {
  /** The motion, with what is in its blanks so far. */
  filled: Filled
  /** Only those that were left open are asked for, and any of them can stay so. */
  openOnly?: boolean
  known: Known
  /** How a motion reads, and whose this is. */
  sentence: Sentence
  by: string
  /** For whoever keeps the meeting: the box for the name of whose it is. */
  mover?: { label: ReactNode; note?: ReactNode; was?: string; most: number }
  /** With the whole sentence under them, but where the page has that somewhere else. */
  reads?: boolean
  /** Told what is in them, by their names, as it is typed. Nothing is in one that is left open. */
  onValues?: (values: Readonly<Record<string, Value | null>>) => void
}

/** The blanks of a motion in the order they come in, and under them the whole of it as it will read. */
export function BlankFields({ filled, openOnly = false, known, sentence, by, mover, reads = true, onValues }: BlanksProps) {
  const locale = useLocale()
  const [name, setName] = useState(useTyped('mover')?.[0] ?? mover?.was ?? '')
  const [values, setValues] = useState<Readonly<Record<string, Value | null>>>(() => Object.fromEntries(filled.blanks.map((blank) => [blank.name, blank.is])))
  const [open, setOpen] = useState<readonly string[]>([])
  const asked = filled.blanks.filter((blank) => !openOnly || isToFill(blank))
  const closed = (all: typeof values, but: readonly string[]) => Object.fromEntries(Object.entries(all).map(([name, is]) => [name, but.includes(name) ? null : is]))
  const say = (which: string, is: Value | null) => {
    const now = { ...values, [which]: is }
    setValues(now)
    onValues?.(closed(now, open))
  }
  const leave = (which: string, isOpen: boolean) => {
    const now = isOpen ? [...open, which] : open.filter((one) => one !== which)
    setOpen(now)
    onValues?.(closed(values, now))
  }
  const there = closed(values, open)
  const pieces = piecesOf({ ...filled, blanks: filled.blanks.map((blank) => ({ ...blank, is: there[blank.name] ?? null })) }, locale)
  const [before, after] = aroundWhat(sentence, name.trim() || by, typeof pieces[0] === 'string' ? pieces[0] : '')
  const words = { unknown: <Locale.BlankUnknown />, who: <Locale.BlankWho />, meeting: <Locale.BlankWhoMeeting />, committee: <Locale.BlankWhoCommittee />, first: 'meeting' as const }
  return (
    <>
      {asked.map((blank) => {
        const box = <BlankBox blank={{ ...blank, is: values[blank.name] ?? null }} known={known} onValue={(is) => say(blank.name, is)} />
        return blank.canWait && !openOnly ? (
          <CanWait key={blank.name} name={blank.name} called={asLabel(blank.name, locale)} committees={known.committees} waits={blank.waits} isOpen={blank.is === null && blank.waits !== null} words={words} onOpen={(now) => leave(blank.name, now)}>
            {box}
          </CanWait>
        ) : (
          <div key={blank.name}>{box}</div>
        )
      })}
      {mover ? <TextField name="mover" label={mover.label} note={mover.note} optional most={mover.most} defaultValue={mover.was} onType={setName} /> : null}
      {reads ? (
        <Reads>
          {before}
          <MotionWords pieces={unsaid(pieces)} />
          {after}
        </Reads>
      ) : null}
    </>
  )
}
