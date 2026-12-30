'use client'

import { useState, type ComponentProps } from 'react'
import { Checkbox } from '@fairgarden/design/forms/checkbox'
import { Fieldset, FieldsetLegend } from '@fairgarden/design/forms/fieldset'
import type from '@fairgarden/design/utils/type.module.css'
import { asLabel, BLANK_KINDS, followed, piecesOf, readBlanks, type BlankAsked, type BlankKind } from '@fairgarden/meetings/lib/blanks'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { aroundWhat, motionFrom, type Starts } from '@fairgarden/meetings/lib/motion-words'
import { askedBox, MOST_OF_TEMPLATE } from '@fairgarden/meetings/lib/template-forms'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm, useTyped } from '@fairgarden/meetings/lib/ui/SendForm'
import { Reads } from '../../_motion/Blanks'
import motions from '../../_motion/motion.module.css'
import { MotionWords, unsaid } from '../../_motion/MotionWords'
import { Locale } from '../../../_locales'
import { LocaleTemplates } from '../_locales'
import { Beside, Preview, type Asked, type PreviewProps } from './Preview'
import styles from './templates.module.css'

/** What each kind of blank is called. */
const KINDS: Record<BlankKind, React.ReactNode> = {
  words: <LocaleTemplates.KindWords />,
  money: <LocaleTemplates.KindMoney />,
  date: <LocaleTemplates.KindDate />,
  number: <LocaleTemplates.KindNumber />,
  person: <LocaleTemplates.KindPerson />,
  committee: <LocaleTemplates.KindCommittee />,
}

/** One of them, which keeps what was said of it as its name is typed anew. */
type Row = BlankAsked & { key: number }
const rowsFor = (names: readonly string[], was: readonly Row[]): Row[] => {
  const next = Math.max(-1, ...was.map(({ key }) => key)) + 1
  return followed(names, was).map((one, nth) => (one ? { ...one, name: names[nth] } : { key: next + nth, name: names[nth], kind: 'words', canWait: false }))
}

/** What there is to say of one blank. */
function BlankRow({ row, onChange }: { row: Row; onChange: (now: Partial<BlankAsked>) => void }) {
  const box = askedBox(row.name)
  const typed = [useTyped(box.kind), useTyped(box.waits)]
  // As it was sent, where the page is drawn anew with that.
  const waits = typed[0]?.length ? Boolean(typed[1]?.length) : row.canWait
  return (
    <Fieldset>
      <FieldsetLegend>{asLabel(row.name, useLocale())}</FieldsetLegend>
      <RadioField name={box.kind} label={<LocaleTemplates.Kind />} beside defaultValue={row.kind} items={BLANK_KINDS.map((value) => ({ value, label: KINDS[value] }))} onPick={(kind) => onChange({ kind: kind as BlankKind })} />
      <TextField name={box.help} label={<LocaleTemplates.Help />} note={<LocaleTemplates.HelpNote />} optional most={MOST_OF_TEMPLATE.help} defaultValue={row.help} onType={(help) => onChange({ help: help.trim() || null })} />
      <Checkbox name={box.waits} value="yes" defaultChecked={waits} onCheckedChange={(canWait) => onChange({ canWait })}>
        <LocaleTemplates.CanWait />
      </Checkbox>
    </Fieldset>
  )
}

interface FieldsProps extends Pick<EditorProps, 'was' | 'sentence' | 'by' | 'starts' | 'isNew'> {
  onChange: (asked: Asked) => void
}

/** What it is called and its words; and then what each blank in them asks for, with a row for each as soon as it is there. */
function Fields({ was, sentence, by, starts, isNew, onChange }: FieldsProps) {
  const locale = useLocale()
  const [wasMotion, wasDocument] = [useTyped('motion')?.[0], useTyped('document')]
  const hadDocument = wasDocument ? wasDocument.length > 0 : was.document !== null
  const [motion, setMotion] = useState(wasMotion ?? was.motion)
  const [rows, setRows] = useState(() => rowsFor(readBlanks(motion).pieces.flatMap((piece) => (typeof piece === 'object' ? [piece.blank] : [])), was.blanks.map((blank, key) => ({ ...blank, key }))))
  const [document, setDocument] = useState({ is: hadDocument, name: was.document?.name ?? '' })
  const say = (now: { motion?: string; rows?: Row[]; document?: typeof document }) => {
    const { motion: words, rows: those, document: its } = { motion, rows, document, ...now }
    onChange({ motion: motionFrom(words, starts), blanks: those, document: its.is ? { name: its.name.trim() } : null })
  }
  const onMotion = (typed: string) => {
    setMotion(typed)
    const { pieces, wrong } = readBlanks(typed)
    // Until the bracket is closed its name is still being typed.
    const now = wrong === 'not-closed' ? rows : rowsFor(pieces.flatMap((piece) => (typeof piece === 'object' ? [piece.blank] : [])), rows)
    setRows(now)
    say({ motion: typed, rows: now })
  }
  const change = (key: number, said: Partial<BlankAsked>) => {
    const now = rows.map((row) => (row.key === key ? { ...row, ...said } : row))
    setRows(now)
    say({ rows: now })
  }
  const onDocument = (said: Partial<typeof document>) => {
    const now = { ...document, ...said }
    setDocument(now)
    say({ document: now })
  }
  const what = motionFrom(motion, starts)
  const [before] = aroundWhat(sentence, by, what)
  return (
    <>
      <TextField name="name" label={<LocaleTemplates.Name />} note={<LocaleTemplates.NameNote />} most={MOST_OF_TEMPLATE.name} defaultValue={was.name} />
      <TextField
        name="motion"
        label={
          <>
            <LocaleTemplates.Motion />{' '}
            <span className={`${motions.lead} ${type.typeBodyUi}`}>
              <Locale.IMoveThat />
            </span>
          </>
        }
        note={<LocaleTemplates.MotionNote />}
        lines={3}
        most={MOST_OF_TEMPLATE.motion}
        defaultValue={was.motion || `${starts.begins} `}
        goesOn
        onType={onMotion}
      />
      <Reads>
        {before}
        <MotionWords pieces={unsaid(piecesOf({ words: what || starts.begins, blanks: [] }, locale))} />
      </Reads>
      {isNew ? null : (
        <>
          {rows.length === 0 ? (
            <Note>
              <LocaleTemplates.NoBlanks />
            </Note>
          ) : null}
          {rows.map((row) => (
            <BlankRow key={row.key} row={row} onChange={(now) => change(row.key, now)} />
          ))}
          <div className={styles.document}>
            <Checkbox name="document" value="yes" defaultChecked={hadDocument} onCheckedChange={(is) => onDocument({ is })}>
              <LocaleTemplates.Document />
            </Checkbox>
            <div className={styles.called}>
              <TextField name="document-name" label={<LocaleTemplates.DocumentName />} note={<LocaleTemplates.DocumentNameNote />} most={MOST_OF_TEMPLATE.document} defaultValue={was.document?.name} onType={(name) => onDocument({ name })} />
            </div>
          </div>
        </>
      )}
    </>
  )
}

export interface EditorProps extends Pick<PreviewProps, 'known' | 'sentence' | 'by'>, Pick<ComponentProps<typeof SendForm>, 'action' | 'on' | 'submit' | 'saved' | 'over'> {
  was: Asked & { name: string }
  /** What some type before a motion all the same, and what the box begins with. */
  starts: Starts
  /** Only its name and its words so far: what its blanks ask for comes next. */
  isNew?: boolean
}

/** A template as it is made or changed, and beside it what a member will be asked for. */
export function Editor({ was, known, sentence, by, starts, isNew = false, ...form }: EditorProps) {
  const [asked, setAsked] = useState<Asked>(was)
  return (
    <Beside preview={<Preview asked={asked} known={known} sentence={sentence} by={by} />}>
      <SendForm {...form}>
        <Fields was={was} sentence={sentence} by={by} starts={starts} isNew={isNew} onChange={setAsked} />
      </SendForm>
    </Beside>
  )
}
