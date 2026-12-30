'use client'

import { useState, type ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import { aroundWhat, ended, motionFrom, type Sentence, type Starts } from '@fairgarden/meetings/lib/motion-words'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { useTyped } from '@fairgarden/meetings/lib/ui/SendForm'
import { Locale } from '../../_locales'
import { Reads } from './Blanks'
import styles from './motion.module.css'

export interface MotionBoxProps {
  name?: string
  label: ReactNode
  /** The words that it goes on from: "I move that", where nothing else is given. */
  lead?: ReactNode
  note?: ReactNode
  /** How a motion reads, for whose it is and what it asks for. */
  sentence: Sentence
  /** Whose it is where no other name is typed. */
  by: string
  starts: Starts
  most: number
  was?: string | null
  /** For whoever keeps the meeting: the box for the name of whose it is, over this one; or under it with everybody there to pick from. */
  mover?: { label: ReactNode; note?: ReactNode; was?: string; most: number }
  movers?: { label: ReactNode; names: readonly string[]; was?: string; words: { clear: string; show: string; none: string } }
}

/** A motion in somebody's own words, which go on from "I move that"; and under it the whole sentence as it will read, whatever they typed before them. What was written down of one goes on from "moved that". */
export function MotionBox({ name = 'motion', label, lead = <Locale.IMoveThat />, note, sentence, by, starts, most, was, mover, movers }: MotionBoxProps) {
  const [wasTyped, wasNamed] = [useTyped(name)?.[0], useTyped('mover')?.[0]]
  const [motion, setMotion] = useState(wasTyped ?? was ?? '')
  const [whose, setWhose] = useState(wasNamed ?? mover?.was ?? movers?.was ?? '')
  const what = motionFrom(motion, starts)
  const [before, after] = aroundWhat(sentence, whose.trim() || by, what)
  return (
    <>
      {mover ? <TextField name="mover" label={mover.label} note={mover.note} optional most={mover.most} defaultValue={mover.was} onType={setWhose} /> : null}
      <TextField
        name={name}
        label={
          <>
            {label}{' '}
            <span className={`${styles.lead} ${type.typeBodyUi}`}>
              {lead}
            </span>
          </>
        }
        note={note}
        lines={3}
        most={most}
        defaultValue={was ?? `${starts.begins} `}
        goesOn
        onType={setMotion}
      />
      {movers ? <NameField name="mover" label={movers.label} optional names={movers.names} defaultValue={movers.was} words={movers.words} onType={setWhose} /> : null}
      <Reads>
        {before}
        {what ? ended(what) : `${starts.begins} …`}
        {after}
      </Reads>
    </>
  )
}
