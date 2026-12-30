'use client'

import type { ReactNode } from 'react'
import { Ground } from '@fairgarden/design/foundations/ground'
import type from '@fairgarden/design/utils/type.module.css'
import { begunFrom, type AtNoCost, type BlankAsked, type DocumentAsked } from '@fairgarden/meetings/lib/blanks'
import type { Sentence } from '@fairgarden/meetings/lib/motion-words'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { BlankFields, DocumentUpload, DocumentWaits, type Known } from '../../_motion/Blanks'
import { LocaleTemplates } from '../_locales'
import styles from './templates.module.css'

/** What a template asks for, as far as it is made. */
export interface Asked {
  motion: string
  blanks: readonly BlankAsked[]
  document: DocumentAsked | null
  atNoCost?: AtNoCost | null
}

export interface PreviewProps {
  asked: Asked
  known: Known
  /** How a motion reads, and whose this one is. */
  sentence: Sentence
  by: string
  /** With the whole sentence under the boxes, where it is nowhere else on the page. */
  reads?: boolean
}

/** What a member is asked for by a template, to look at: nothing in it can be pressed. */
export function Preview({ asked, known, sentence, by, reads = false }: PreviewProps) {
  const { document } = asked
  return (
    <Ground kind="face" preset="white" className={styles.preview}>
      <h2 className={type.typeSubhead}>
        <LocaleTemplates.Preview />
      </h2>
      <div inert className={styles.member}>
        {/* Afresh with each change: what a box begins with is all there is to see of it here. */}
        <BlankFields key={JSON.stringify(asked)} filled={begunFrom({ id: '', ...asked })} known={known} sentence={sentence} by={by} reads={reads} />
        {document ? (
          <DocumentWaits document={{ ...document, file: null, waits: null }} committees={known.committees}>
            <DocumentUpload what={document.name || '…'} />
          </DocumentWaits>
        ) : null}
      </div>
      <Note>
        <LocaleTemplates.PreviewMore />
      </Note>
    </Ground>
  )
}

/** The boxes, and beside them what they make. */
export const Beside = ({ children, preview }: { children: ReactNode; preview: ReactNode }) => (
  <div className={styles.apart}>
    <div className={styles.beside}>
      {children}
      {preview}
    </div>
  </div>
)
