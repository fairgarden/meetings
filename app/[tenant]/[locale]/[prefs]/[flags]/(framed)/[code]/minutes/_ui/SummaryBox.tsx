'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Field, FieldDescription, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import type from '@fairgarden/design/utils/type.module.css'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { namesIn, putInstead, type Named } from '@fairgarden/meetings/lib/minutes/names'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm, type Action } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import scripted from '@fairgarden/meetings/lib/ui/scripted.module.css'
import { useSaved, type SavedState } from '@fairgarden/meetings/lib/ui/useSaved'
import { LocaleMinutes as Locale } from '../_locales'
import styles from './summary.module.css'

const SAYS: Record<SavedState, ReactNode> = { saved: <Locale.SummarySaved />, saving: <Locale.SummarySaving />, kept: <Locale.SummaryKept />, refused: <Locale.SummaryRefused /> }
/** What says enough of most things. It holds more. */
const ENOUGH = 280

/** The same text behind the box, with a line under each name: a box to type in marks nothing by itself. */
function Marks({ text, found, box }: { text: string; found: readonly { from: number; to: number }[]; box: HTMLTextAreaElement | null }) {
  const behind = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box) return
    const follow = () => {
      const layer = behind.current
      if (!layer) return
      // As wide and as high as what is seen of the text, which its scroll bar takes some of.
      layer.style.inlineSize = `${box.clientWidth}px`
      layer.style.blockSize = `${box.clientHeight}px`
      layer.scrollTop = box.scrollTop
    }
    follow()
    const sized = new ResizeObserver(follow)
    sized.observe(box)
    box.addEventListener('scroll', follow, { passive: true })
    return () => {
      sized.disconnect()
      box.removeEventListener('scroll', follow)
    }
  }, [box, text])
  const pieces: ReactNode[] = []
  let at = 0
  for (const { from, to } of found) {
    pieces.push(text.slice(at, from), <span key={from} className={styles.name}>{text.slice(from, to)}</span>)
    at = to
  }
  return (
    <div ref={behind} aria-hidden="true" className={`${type.typeBodyUi} ${styles.behind}`}>
      {pieces}
      {/* A last line with nothing on it has a height all the same. */}
      {`${text.slice(at)}\u200b`}
    </div>
  )
}

/**
 * What the minutes say of one thing, in somebody's own words, saved as they are
 * typed. The names of those who were there are marked, and one press puts in
 * what they are.
 */
export function SummaryBox({ code, item, of, summary, people, on, path, action }: { code: string; item: string; /** What it is about. */ of: string; summary: string; /** Whoever was there, each with what they are within a sentence, the most fitting first. */ people: readonly Named[]; on: OnPage; /** Where it is sent as it is typed. */ path: string; action: Action }) {
  const router = useRouter()
  const locale = useLocale()
  const again = useCallback(() => router.refresh(), [router])
  const { text, state, onType: write } = useSaved({ name: `meetings-summary-${code}-${item}`, text: summary, path, onSaved: again })
  // Of a box that nobody typed in there is nothing to say.
  const [isTyped, setIsTyped] = useState(false)
  const onType = (value: string) => {
    setIsTyped(true)
    write(value)
  }
  const [box, setBox] = useState<HTMLTextAreaElement | null>(null)
  const found = useMemo(() => namesIn(text, people), [text, people])
  const names = [...new Set(found.map(({ from, to }) => text.slice(from, to)))]
  return (
    <SendForm action={action} on={on} inline>
      <input type="hidden" name="from" value={summary} />
      <Field name="summary">
        <FieldLabel>
          <Locale.SummaryOf of={of} />
        </FieldLabel>
        <div className={styles.box}>
          <Marks text={text} found={found} box={box} />
          <Input ref={(node: HTMLElement | null) => setBox(node instanceof HTMLTextAreaElement ? node : null)} multiline rows={3} limit={ENOUGH} value={text} onValueChange={(value) => onType(String(value))} />
        </div>
        <FieldDescription>
          <Locale.SummaryNote />
        </FieldDescription>
      </Field>
      <div role="status">
        {names.length > 0 ? (
          <WithGlyph status="danger">
            <Locale.NamesSomebody names={new Intl.ListFormat(locale).format(names)} />
          </WithGlyph>
        ) : null}
      </div>
      {names.length > 0 ? (
        <div className={scripted.scripted}>
          <Stack row>
            {names.flatMap((name) => {
              const first = found.find(({ from, to }) => text.slice(from, to) === name)!
              // Where it can be more than one of them, only what all of those are.
              const what = first.who.length === 1 ? first.who[0].positions : first.who[0].positions.filter((one) => first.who.every(({ positions }) => positions.includes(one)))
              return what.map((one) => (
                <Button key={`${name} ${one}`} size="sm" onClick={() => onType(putInstead(text, first, one))}>
                  {names.length === 1 ? <Locale.PutIt with={one} /> : <Locale.PutInstead name={name} with={one} />}
                </Button>
              ))
            })}
          </Stack>
        </div>
      ) : null}
      <p role="status" className={`${type.typeCaption} ${scripted.scripted}`}>
        {isTyped || state !== 'saved' ? SAYS[state] : '\u00a0'}
      </p>
      <div className={scripted.unscripted}>
        <Button type="submit">
          <Locale.SaveSummary />
        </Button>
      </div>
    </SendForm>
  )
}
