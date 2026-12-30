'use client'

import { useState, type ComponentProps, type ReactNode } from 'react'
import { Field, FieldError } from '@fairgarden/design/forms/field'
import { FileList, FileListItem, FileUpload } from '@fairgarden/design/forms/file-upload'
import { useText } from '@fairgarden/localization/locale'
import { boxOf, DOCUMENT, DOCUMENT_FOLLOWS, type Document } from '@fairgarden/meetings/lib/blanks'
import { ACCEPTED, MOST_FILES, refusedByName } from '@fairgarden/meetings/lib/file-kinds'
import { FOLLOWS, type Answer } from '@fairgarden/meetings/lib/kept-form'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { Locale } from '../../../_locales'
import { DocumentUpload, DocumentWaits, type Known } from '../../_motion/Blanks'
import { Locale as LocaleMeeting } from '../_locales'
import { Refused } from './Refused'
import { destinationOf, isTooLarge, sendFile, type Refusal } from './send'
import styles from './files.module.css'

interface Chosen {
  key: number
  file: File
  /** It is not sent. */
  why?: Refusal
}

/** The document that goes with a motion: picked here and sent after it, or said to be still to be written. */
function DocumentField({ asked, committees, chosen, onChoose }: { asked: Document; committees: Known['committees']; chosen?: Chosen; onChoose: (chosen: Chosen | undefined) => void }) {
  const [label, error] = [useText(Locale.Chosen), useText(Locale.StatusError)]
  const { name } = asked
  const add = ([file]: File[]) => {
    if (file) onChoose({ key: 0, file, why: refusedByName(file.name) ?? (isTooLarge(file) ? 'too-large' : undefined) })
  }
  return (
    <DocumentWaits document={asked} committees={committees} onOpen={(open) => open && onChoose(undefined)}>
      <div className={styles.scripted}>
        <DocumentUpload what={name} onFiles={add} />
        {chosen ? (
          <FileList aria-label={label}>
            <FileListItem name={chosen.file.name} size={chosen.file.size} error={chosen.why && <Refused why={chosen.why} />} errorLabel={error} onRemove={() => onChoose(undefined)} removeLabel={<Locale.RemoveFile name={chosen.file.name} />} />
          </FileList>
        ) : null}
        {chosen && !chosen.why ? <input type="hidden" name={DOCUMENT_FOLLOWS} value="yes" /> : null}
        <Field name={boxOf(DOCUMENT).is}>
          <FieldError />
        </Field>
      </div>
      <noscript>
        <p>
          <Locale.AttachDocument what={name} />: <LocaleMeeting.DocumentNext />
        </p>
      </noscript>
    </DocumentWaits>
  )
}

/**
 * A form for something new on the agenda, with the files that go with it. They
 * are sent one by one once there is an item for them. Without JavaScript there
 * is nothing here to pick one with: the page it leads to has that.
 */
export function AddForm({
  files,
  code,
  first,
  document,
  children,
  ...form
}: Omit<ComponentProps<typeof SendForm>, 'then'> & {
  /** The address of `/files`. */
  files: string
  code: string
  /** What is asked before the document. */
  first?: ReactNode
  /** The one that goes with a motion, by what its template calls it, or who writes it. */
  document?: { asked: Document; committees: Known['committees'] }
}) {
  const [chosen, setChosen] = useState<Chosen[]>([])
  const [its, setIts] = useState<Chosen>()
  const [next, setNext] = useState(0)
  const [label, error] = [useText(Locale.Chosen), useText(Locale.StatusError)]
  const add = (those: File[]) => {
    setNext(next + those.length)
    setChosen((was) => [...was, ...those.map((file, nth): Chosen => ({ key: next + nth, file, why: refusedByName(file.name) ?? (isTooLarge(file) ? 'too-large' : was.length + nth >= MOST_FILES ? 'too-many' : undefined) }))])
  }
  const then = async ({ item, to = '/', at }: Answer): Promise<Answer> => {
    let refused: Refusal | undefined
    if (its && !its.why) refused = await sendFile(its.file, { to: destinationOf(files, { code, item: item!, isDocument: true }), whose: form.on.whose })
    for (const { file, why } of chosen) if (!why) refused = (await sendFile(file, { to: destinationOf(files, { code, item: item! }), whose: form.on.whose })) ?? refused
    return { to: refused ? `${to}?${new URLSearchParams({ error: refused })}` : to, at }
  }
  return (
    <SendForm {...form} then={then}>
      {first}
      {document ? <DocumentField {...document} chosen={its} onChoose={setIts} /> : null}
      {children}
      <input type="hidden" name={FOLLOWS} value="" />
      <div className={styles.scripted}>
        <FileUpload
          label={<Locale.Attach />}
          description={<Locale.AttachNote />}
          browseLabel={<Locale.Choose />}
          dropLabel={<Locale.OrDrop />}
          accept={ACCEPTED}
          multiple
          onFiles={add}
          onReject={add}
        />
        {chosen.length > 0 ? (
          <FileList aria-label={label}>
            {chosen.map(({ key, file, why }) => (
              <FileListItem
                key={key}
                name={file.name}
                size={file.size}
                error={why && <Refused why={why} />}
                errorLabel={error}
                onRemove={() => setChosen((was) => was.filter((one) => one.key !== key))}
                removeLabel={<Locale.RemoveFile name={file.name} />}
              />
            ))}
          </FileList>
        ) : null}
      </div>
      <noscript>
        <p>
          <LocaleMeeting.AttachNext />
        </p>
      </noscript>
    </SendForm>
  )
}
