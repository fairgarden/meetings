'use client'

import { useEffect, useState } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import { LocaleMinutes as Locale } from '../_locales'

/** How much paper it takes: the server prints it once to count that, so it is said a moment later. Where there is no JavaScript it is not there. */
export function Sheets({ at }: { at: string }) {
  const [pages, setPages] = useState<number | null>()
  useEffect(() => {
    const stop = new AbortController()
    fetch(at, { signal: stop.signal })
      .then(async (answer) => {
        const said = answer.ok ? ((await answer.json()) as { pages?: unknown }).pages : null
        setPages(typeof said === 'number' && said > 0 ? said : null)
      })
      .catch(() => {
        if (!stop.signal.aborted) setPages(null)
      })
    return () => stop.abort()
  }, [at])
  return (
    <p role="status" className={type.typeSmall}>
      {pages === undefined ? <Locale.SheetsCounting /> : pages === null ? <Locale.SheetsUnknown /> : pages === 1 ? <Locale.SheetsOne /> : <Locale.Sheets count={pages} both={Math.ceil(pages / 2)} />}
    </p>
  )
}
