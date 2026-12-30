'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** As long as somebody types on, and between two tries where nothing answers. */
const PAUSE_MS = 700
const AGAIN_MS = 4_000
/** As long as one is waited for: then it is one that nothing answered. */
const PATIENCE_MS = 8_000

export type SavedState = 'saved' | 'saving' | 'kept' | 'refused'

/** What is not saved yet, on this device: with what it was written on top of. */
interface Draft {
  from: string
  to: string
}
const draftAt = (name: string): Draft | undefined => {
  try {
    const kept = JSON.parse(localStorage.getItem(name) ?? 'null') as Partial<Draft> | null
    return typeof kept?.from === 'string' && typeof kept.to === 'string' ? { from: kept.from, to: kept.to } : undefined
  } catch {
    return undefined
  }
}
const keepDraft = (name: string, draft: Draft | null) => {
  try {
    if (draft) localStorage.setItem(name, JSON.stringify(draft))
    else localStorage.removeItem(name)
  } catch {
    // A browser that keeps nothing: then the page has it for as long as it is open.
  }
}

/** Send it to its address, by itself: an action would wait for whatever was pressed before, and hold up what is pressed next. */
const save = async (path: string, draft: Draft): Promise<{ text: string } | { refused: true }> => {
  const response = await fetch(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'Words', spec: draft }), signal: AbortSignal.timeout(PATIENCE_MS) })
  if (response.status >= 400 && response.status < 500) return { refused: true }
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return ((await response.json()) as { status: { text: string } }).status
}

/**
 * Text that is saved as it is typed. What can't be saved is kept on the device
 * until it can, under `name`, and what somebody else wrote meanwhile stays
 * beside it: `path` answers with all that is there. `text` is what is there now,
 * and a page that is drawn anew brings what others wrote.
 */
export function useSaved({ name, text: there, path, onSaved }: { name: string; text: string; /** Where it is sent. */ path: string; /** Something was saved, and nothing waits. */ onSaved?: () => void }): { text: string; state: SavedState; onType: (value: string) => void } {
  const [text, setText] = useState(there)
  const [state, setState] = useState<SavedState>('saved')
  const from = useRef(there)
  const now = useRef(there)
  const isSaving = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const sender = useRef<() => Promise<void>>(undefined)
  const saved = useRef(onSaved)
  useEffect(() => {
    saved.current = onSaved
  }, [onSaved])

  const show = useCallback((value: string) => {
    now.current = value
    setText(value)
  }, [])
  const send = useCallback(async () => {
    if (isSaving.current || now.current === from.current) return
    isSaving.current = true
    setState('saving')
    const [was, to] = [from.current, now.current]
    try {
      const answer = await save(path, { from: was, to })
      if ('refused' in answer) setState('refused')
      else {
        from.current = answer.text
        // Nobody typed on: what somebody else wrote is there too then.
        if (now.current === to) {
          if (answer.text !== to) show(answer.text)
          keepDraft(name, null)
          setState('saved')
          saved.current?.()
        } else {
          keepDraft(name, { from: from.current, to: now.current })
          timer.current = setTimeout(() => void sender.current?.(), PAUSE_MS)
        }
      }
    } catch {
      setState('kept')
      timer.current = setTimeout(() => void sender.current?.(), AGAIN_MS)
    } finally {
      isSaving.current = false
    }
  }, [name, path, show])
  useEffect(() => {
    sender.current = send
  }, [send])

  // What was not saved the last time this page was open.
  useEffect(() => {
    const draft = draftAt(name)
    if (!draft || draft.to === there) keepDraft(name, null)
    else {
      from.current = draft.from
      // eslint-disable-next-line react-hooks/set-state-in-effect -- It is only on this device, which the server knows nothing of.
      show(draft.to)
      void send()
    }
    const back = () => {
      clearTimeout(timer.current)
      void send()
    }
    window.addEventListener('online', back)
    return () => {
      window.removeEventListener('online', back)
      clearTimeout(timer.current)
    }
    // Once for each text: what comes from the server later is the next effect's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name])
  // Somebody else wrote something, and nothing here waits to be saved.
  useEffect(() => {
    if (now.current !== from.current || isSaving.current) return
    from.current = there
    show(there)
  }, [there, show])

  const onType = (value: string) => {
    show(value)
    setState((was) => (was === 'saved' ? 'saving' : was))
    keepDraft(name, { from: from.current, to: value })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void send(), PAUSE_MS)
  }
  return { text, state, onType }
}
