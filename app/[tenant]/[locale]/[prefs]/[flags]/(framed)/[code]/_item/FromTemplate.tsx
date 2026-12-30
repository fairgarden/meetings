'use client'

import { useEffect, useRef, useState } from 'react'
import type { Value } from '@fairgarden/meetings/lib/blanks'
import { useLocale } from '@fairgarden/meetings/lib/link'
import type { TheySay } from '@fairgarden/meetings/lib/motion-rules'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { BlankFields, type BlanksProps } from '../../_motion/Blanks'
import { Locale as LocaleMeeting } from '../_locales'
import { Said } from './TheySay'
import styles from './item.module.css'

/** What they are asked with. */
export interface Asking {
  money: number | null
  date: string | null
}

/** As long as somebody types on. */
const PAUSE_MS = 500

const askingOf = (values: Readonly<Record<string, Value | null>>): Asking => {
  const all = Object.values(values)
  return { money: all.flatMap((is) => (is && 'money' in is ? [is.money] : []))[0] ?? null, date: all.flatMap((is) => (is && 'date' in is ? [is.date] : []))[0] ?? null }
}

/** The blanks of a motion from a template, with what the organization's documents say about one like it: asked again as an amount or a day is filled in. */
export function FromTemplate({ said: first, ask, ...blanks }: BlanksProps & { said?: TheySay; ask: (about: Asking) => Promise<TheySay | undefined> }) {
  const locale = useLocale()
  const [said, setSaid] = useState(first)
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const last = useRef(JSON.stringify(askingOf(Object.fromEntries(blanks.filled.blanks.map(({ name, is }) => [name, is])))))
  useEffect(() => () => clearTimeout(waiting.current), [])
  const onValues = (values: Readonly<Record<string, Value | null>>) => {
    const about = askingOf(values)
    const asked = JSON.stringify(about)
    if (asked === last.current) return
    last.current = asked
    clearTimeout(waiting.current)
    waiting.current = setTimeout(() => {
      // Not being told is no reason to stop anybody: it is on the page of the motion too.
      ask(about).then(
        (says) => {
          if (last.current === asked) setSaid(says)
        },
        () => {}
      )
    }, PAUSE_MS)
  }
  return (
    <>
      <BlankFields {...blanks} onValues={onValues} />
      <div role="status" className={styles.says}>
        {said ? (
          <Stack tight>
            <Note>
              <LocaleMeeting.TheySay />
            </Note>
            <Said said={said} locale={locale} />
          </Stack>
        ) : null}
      </div>
    </>
  )
}
