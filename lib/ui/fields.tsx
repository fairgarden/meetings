'use client'

import { useId, useState, type ReactNode } from 'react'
import { Checkbox } from '@fairgarden/design/forms/checkbox'
import { checkboxGroup } from '@fairgarden/design/forms/checkbox-group'
import { FormRow } from '@fairgarden/design/forms/form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import { Radio } from '@fairgarden/design/forms/radio'
import { RadioGroup } from '@fairgarden/design/forms/radio-group'
import { Select } from '@fairgarden/design/forms/select'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { useScripted } from './scripted'
import { useIsFirst, useTyped, useWrong } from './SendForm'
import styles from './fields.module.css'

/** The fields every form here is made of. Each is posted under its name, and has what was typed where the page is drawn anew with it. */

interface Named {
  name: string
  label: ReactNode
  note?: ReactNode
}

export function TextField({
  name,
  label,
  note,
  defaultValue,
  optional = false,
  lines,
  chars,
  type: kind,
  most,
  numeric = false,
  suffix,
  goesOn = false,
  onType,
}: Named & {
  defaultValue?: string | number | null
  /** Said beside its label. Any other is needed. */
  optional?: boolean
  /** More than one: room for paragraphs. */
  lines?: number
  chars?: number
  type?: 'date' | 'time' | 'url' | 'tel' | 'email' | 'decimal'
  /** How many characters it takes. */
  most?: number
  numeric?: boolean
  suffix?: ReactNode
  /** It goes on from the words before it: a phone begins it with no capital. */
  goesOn?: boolean
  onType?: (value: string) => void
}) {
  const about = useId()
  const typed = useTyped(name)?.[0]
  const isFirst = useIsFirst(name)
  // The design system has the note read out with the box once its JavaScript is there; until then, and where there is none, this does.
  const read = !useScripted() && note ? { 'aria-describedby': about } : {}
  // An address without its https:// is one here, and to a browser it is not: so it only gets the keyboard for one. The same of a phone's, and of an email's: each is looked at here.
  const native = kind === 'url' || kind === 'tel' || kind === 'email' || kind === 'decimal' ? { inputMode: kind } : { type: kind, ...(numeric ? { inputMode: 'numeric' as const } : {}) }
  const same = { ...read, autoFocus: isFirst, ...(goesOn ? { autoCapitalize: 'none' } : {}), maxLength: most, defaultValue: typed ?? defaultValue ?? '', onValueChange: onType && ((value: unknown) => onType(String(value))) }
  return (
    <Field name={name}>
      <FieldLabel marker={optional ? <Locale.Optional /> : undefined}>{label}</FieldLabel>
      {lines ? <Input {...same} multiline rows={lines} /> : <Input {...same} {...native} chars={chars} suffix={suffix} autoComplete="off" />}
      {note ? <FieldDescription id={about}>{note}</FieldDescription> : null}
      <FieldError />
    </Field>
  )
}

export interface Choice {
  value: string
  label: ReactNode
  /** Under it, in smaller words. */
  note?: ReactNode
  /** It can't be picked as things are: its note says why. */
  disabled?: boolean
}

/** One of a few, all in view. */
export function RadioField({
  name,
  label,
  note,
  items,
  defaultValue,
  value,
  beside = false,
  pills = false,
  canBeRefused = false,
  onPick,
}: Named & {
  items: readonly Choice[]
  defaultValue?: string
  /** What is picked, where that is for the page to say: `onPick` is told of another. */
  value?: string
  /** They are a word or two each, so as many go in a row as there is room for. */
  beside?: boolean
  /** Each is a card of its own: for what somebody weighs against the others. */
  pills?: boolean
  /** The server can say no to what is picked, and why is said under them. */
  canBeRefused?: boolean
  onPick?: (value: string) => void
}) {
  const id = useId()
  const typed = useTyped(name)?.[0]
  const isFirst = useIsFirst(name)
  const picked = items.find((item) => item.value === (value ?? typed ?? defaultValue)) ?? items[0]
  return (
    <div className={styles.group}>
      <p id={id} className={type.typeFieldLabel}>
        {label}
      </p>
      <RadioGroup kind={pills ? 'pill' : undefined} className={beside ? styles.beside : undefined} name={name} aria-labelledby={id} aria-describedby={note ? `${id}-note` : undefined} {...(value === undefined ? { defaultValue: typed ?? defaultValue } : { value })} onValueChange={(picked) => onPick?.(String(picked))}>
        {items.map((item) => (
          <Radio key={item.value} value={item.value} description={pills && item.note ? <span className={styles.said}>{item.note}</span> : item.note} disabled={item.disabled} autoFocus={item === picked ? isFirst : undefined}>
            {item.label}
          </Radio>
        ))}
      </RadioGroup>
      {note ? <p id={`${id}-note`} className={`${type.typeCaption} ${styles.note}`}>{note}</p> : null}
      {canBeRefused ? (
        <Field name={name}>
          <FieldError />
        </Field>
      ) : null}
    </div>
  )
}

/** One of many, of which only the one that is picked is in view. */
export function SelectField({ name, label, note, items, defaultValue, inLine = false }: Named & { items: readonly { value: string; label: string }[]; defaultValue: string; /** Next to its name: for many that are looked through one after another. */ inLine?: boolean }) {
  const id = useId()
  const typed = useTyped(name)?.[0] ?? defaultValue
  const isFirst = useIsFirst(name)
  return (
    <Field name={name} className={inLine ? styles.inLine : undefined}>
      <FieldLabel nativeLabel={false} id={id}>
        {label}
      </FieldLabel>
      {/* The design system's list opens by script alone. Without one the browser's own is in its place: both are posted, and this one is read, as it comes first. */}
      <noscript className={styles.plain}>
        <select name={name} aria-labelledby={id} defaultValue={typed} autoFocus={isFirst}>
          {items.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </noscript>
      <Select className={styles.scripted} items={items} defaultValue={typed} />
      {note ? <FieldDescription>{note}</FieldDescription> : null}
      <FieldError />
    </Field>
  )
}

/** Whether somebody means it: there once the server has asked, by saying what is so at this box. Ticked, the form goes. It goes away again where it is another that is asked now, by the name in `orElse`. */
export function Sure({ name, orElse = '', children }: { name: string; orElse?: string; children: ReactNode }) {
  const why = useWrong(name)
  const isOther = useWrong(orElse) !== undefined
  const typed = useTyped(name)
  const isFirst = useIsFirst(name)
  const [isAsked, setIsAsked] = useState(why !== undefined)
  // Whoever listens to the page is at the box, and is asked about what stands beside it.
  const about = useId()
  if (why !== undefined && !isAsked) setIsAsked(true)
  if (why === undefined && (!isAsked || isOther)) return null
  return (
    <div className={styles.group}>
      <Field name={name} id={about}>
        <FieldError />
      </Field>
      <Checkbox name={name} value="yes" defaultChecked={typed?.includes('yes')} autoFocus={isFirst} aria-describedby={about}>
        {children}
      </Checkbox>
    </div>
  )
}

/** The same where what is so goes by what they typed, and the server says it whole: the tick is for that sentence, and there is another to tick once it is another. */
export function SureOf({ name, children }: { name: string; children: ReactNode }) {
  const why = useWrong(name)
  const typed = useTyped(name)
  const [asked, setAsked] = useState(why)
  const isFirst = useIsFirst(name)
  const about = useId()
  if (why !== undefined && why !== asked) setAsked(why)
  if (asked === undefined) return null
  return (
    <div key={asked} className={styles.group}>
      <Field name={name} id={about}>
        <FieldError />
      </Field>
      <Checkbox name={name} value={asked} defaultChecked={typed?.includes(asked)} autoFocus={isFirst} aria-describedby={about}>
        {children}
      </Checkbox>
    </div>
  )
}

/** A box that is there once the server has asked for it. */
export function OnlyAsked({ name, children }: { name: string; children: ReactNode }) {
  const isWrong = useWrong(name) !== undefined
  const isTyped = (useTyped(name)?.length ?? 0) > 0
  const [isAsked, setIsAsked] = useState(isWrong || isTyped)
  if (isWrong && !isAsked) setIsAsked(true)
  return isAsked ? children : null
}

/** One box to tick, which is posted as "yes". */
export function TickField({ name, defaultChecked = false, children }: { name: string; defaultChecked?: boolean; children: ReactNode }) {
  const typed = useTyped(name)
  return (
    <Checkbox name={name} value="yes" defaultChecked={typed ? typed.includes('yes') : defaultChecked} autoFocus={useIsFirst(name)}>
      {children}
    </Checkbox>
  )
}

/** Any of a few, each posted under the same name. Laid out as the design's group, and each a box of its own: in the group itself, one that starts unticked posts nothing to go by until a script has run. */
export function ChecksField({ name, label, note, items, defaultValue = [], beside = false, stacked = false }: Named & { items: readonly Choice[]; defaultValue?: readonly string[]; beside?: boolean; /** One under the other, however wide it is. */ stacked?: boolean }) {
  const id = useId()
  const isWrong = useWrong(name) !== undefined
  const isFirst = useIsFirst(name)
  const ticked = useTyped(name) ?? defaultValue
  return (
    <div className={styles.group}>
      <p id={id} className={type.typeFieldLabel}>
        {label}
      </p>
      {/* Over the boxes, however many there are: they are taken to the first of them, and hear it there. */}
      {isWrong ? (
        <div id={`${id}-wrong`} className={styles.wrong}>
          <Field name={name}>
            <FieldError />
          </Field>
        </div>
      ) : null}
      <div role="group" aria-labelledby={id} aria-describedby={note ? `${id}-note` : undefined} className={checkboxGroup({ className: beside ? styles.beside : stacked ? styles.stacked : undefined })}>
        {items.map((item, nth) => (
          <Checkbox key={item.value} name={name} value={item.value} defaultChecked={ticked.includes(item.value)} description={item.note} autoFocus={nth === 0 ? isFirst : undefined} aria-describedby={isWrong && nth === 0 ? `${id}-wrong` : undefined}>
            {item.label}
          </Checkbox>
        ))}
      </div>
      {note ? <p id={`${id}-note`} className={`${type.typeCaption} ${styles.note}`}>{note}</p> : null}
    </div>
  )
}

/** A day, and a time on it. */
export const DayAndTime = ({ children }: { children: ReactNode }) => <FormRow className={styles.dayTime}>{children}</FormRow>
