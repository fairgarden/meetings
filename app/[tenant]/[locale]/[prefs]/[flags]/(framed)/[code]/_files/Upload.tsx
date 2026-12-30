'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { FileList, FileListItem, FileUpload } from '@fairgarden/design/forms/file-upload'
import { useText } from '@fairgarden/localization/locale'
import { ACCEPTED, refusedByName } from '@fairgarden/meetings/lib/file-kinds'
import { WHOSE } from '@fairgarden/meetings/lib/kept-form'
import { useScripted } from '@fairgarden/meetings/lib/ui/scripted'
import { Locale } from '../../../_locales'
import { DocumentUpload } from '../../_motion/Blanks'
import { Refused } from './Refused'
import { isTooLarge, sendFile, type Destination, type Refusal } from './send'
import styles from './files.module.css'

interface Going {
  key: number
  file: File
  /** How much of it has gone, from 0 to 100. */
  sent: number
  why?: Refusal
}

/** Put a file beside something that is on the agenda: sent as soon as it is picked. Without JavaScript one is picked, and a button sends it. `what` is the one document that a motion asks for. */
export function Upload({ to, whose, what }: Destination & { what?: string }) {
  const router = useRouter()
  const scripted = useScripted()
  const [going, setGoing] = useState<Going[]>([])
  const [next, setNext] = useState(0)
  const [, startTransition] = useTransition()
  const [label, error] = [useText(Locale.Chosen), useText(Locale.StatusError)]
  const add = (those: File[]) => {
    const added = those.map((file, nth): Going => ({ key: next + nth, file, sent: 0, why: refusedByName(file.name) ?? (isTooLarge(file) ? 'too-large' : undefined) }))
    setNext(next + those.length)
    setGoing((was) => [...was, ...added])
    startTransition(async () => {
      // One after another, so that they are there in the order they were picked.
      for (const { key, file, why } of added) {
        if (why) continue
        const came = await sendFile(file, { to, whose }, (sent) => setGoing((was) => was.map((one) => (one.key === key ? { ...one, sent } : one))))
        setGoing((was) => (came ? was.map((one) => (one.key === key ? { ...one, why: came } : one)) : was.filter((one) => one.key !== key)))
        if (!came) router.refresh()
      }
    })
  }
  return (
    <form action={to} method="post" encType="multipart/form-data" className={styles.stack}>
      <input type="hidden" name={WHOSE} value={whose} />
      {what ? (
        <DocumentUpload what={what} name="file" onFiles={add} />
      ) : (
        <FileUpload
          label={<Locale.Attach />}
          description={<Locale.AttachNote />}
          browseLabel={<Locale.Choose />}
          dropLabel={<Locale.OrDrop />}
          accept={ACCEPTED}
          // Without a script they come in one request, and it takes one.
          multiple={scripted}
          name="file"
          onFiles={add}
          onReject={add}
        />
      )}
      <div className={styles.unscripted}>
        <Button type="submit">
          <Locale.AddThis />
        </Button>
      </div>
      {going.length > 0 ? (
        <FileList aria-label={label}>
          {going.map(({ key, file, sent, why }) => (
            <FileListItem
              key={key}
              name={file.name}
              size={file.size}
              {...(why ? { error: <Refused why={why} />, errorLabel: error, onRemove: () => setGoing((was) => was.filter((one) => one.key !== key)), removeLabel: <Locale.RemoveFile name={file.name} /> } : { progress: sent, progressLabel: <Locale.Uploading /> })}
            />
          ))}
        </FileList>
      ) : null}
    </form>
  )
}
