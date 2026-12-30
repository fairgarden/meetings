'use client'

import { useState, type ReactNode } from 'react'
import { begunFrom } from '@fairgarden/meetings/lib/blanks'
import type { Sentence } from '@fairgarden/meetings/lib/motion-words'
import type { Template } from '@fairgarden/meetings/lib/templates'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { BlankFields, type Known } from '../../(framed)/_motion/Blanks'

/**
 * A motion as it is written down while a room waits: only what is in its
 * blanks, one box under the other, and any of them can stay empty. The whole of
 * it is read out under them as it is filled in.
 */
export function TemplateFields({ template, known, sentence, by, mover }: { template: Template; known: Known; /** How a motion reads. */ sentence: Sentence; /** Whose it is, or what stands for that. */ by: string; /** For whoever keeps the meeting: whose it is, of whoever is there. */ mover?: { label: ReactNode; names: readonly string[]; words: { clear: string; show: string; none: string } } }) {
  const [name, setName] = useState('')
  const filled = begunFrom(template)
  return (
    <>
      <BlankFields filled={{ ...filled, blanks: filled.blanks.map((blank) => ({ ...blank, waits: { for: 'meeting' } })) }} openOnly known={known} sentence={sentence} by={name.trim() || by} />
      {mover ? <NameField name="mover" label={mover.label} optional names={mover.names} words={mover.words} onType={setName} /> : null}
    </>
  )
}
