import type { Typed } from '../kept-form'

/** What somebody typed in a form that nothing answered, for as long as it takes to load its page again: in this window alone, and given back once. */

export interface KeptTyped {
  typed: Typed
  /** The number it was sent with: see `lib/live/pressed.ts`. */
  press?: string
}

const KEPT_MS = 10 * 60 * 1000
const nameOf = (form: string) => `meetings-typed ${form}`

export const keepTyped = (form: string, kept: KeptTyped | null): void => {
  try {
    if (kept) sessionStorage.setItem(nameOf(form), JSON.stringify({ ...kept, at: Date.now() }))
    else sessionStorage.removeItem(nameOf(form))
  } catch {
    // A browser that keeps nothing: then it is on the page for as long as that is open.
  }
}
export const givenBack = (form: string): KeptTyped | undefined => {
  try {
    const kept = JSON.parse(sessionStorage.getItem(nameOf(form)) ?? 'null') as (KeptTyped & { at: number }) | null
    if (!kept) return undefined
    sessionStorage.removeItem(nameOf(form))
    return Date.now() - kept.at < KEPT_MS && typeof kept.typed === 'object' ? kept : undefined
  } catch {
    return undefined
  }
}
