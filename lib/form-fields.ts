/**
 * What is typed into a form, as it is kept: without what is around it, and
 * nothing where there is nothing.
 */

/** One line. */
export const lineIn = (form: FormData, name: string, most: number): string | null => {
  const value = form.get(name)
  return (typeof value === 'string' && value.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, most)) || null
}

/** Paragraphs, whatever a browser ends its lines with. */
export const wordsIn = (form: FormData, name: string, most: number): string | null => {
  const value = form.get(name)
  return (typeof value === 'string' && value.normalize('NFC').replace(/\r\n?/g, '\n').trim().slice(0, most)) || null
}

/** One of those there are. */
export const oneOf = <One extends string>(form: FormData, name: string, those: readonly One[]): One | undefined => those.find((one) => one === form.get(name))

/** A whole number from 1 on. Undefined for something else than that, and null for nothing. */
export const numberIn = (form: FormData, name: string, most: number): number | null | undefined => {
  const line = lineIn(form, name, 20)
  if (line === null) return null
  return /^\d+$/.test(line) && Number(line) >= 1 && Number(line) <= most ? Number(line) : undefined
}

/** The address of a call. Undefined where it is none. */
export const linkIn = (form: FormData, name: string): string | null | undefined => {
  const line = lineIn(form, name, 2000)
  if (line === null) return null
  // As it is copied from the bar of a browser, or read out over the phone.
  const whole = /^[a-z][a-z0-9+.-]*:/i.test(line) ? line : `https://${line}`
  if (!URL.canParse(whole)) return undefined
  const { protocol, hostname, username, href } = new URL(whole)
  return protocol === 'https:' && hostname.includes('.') && username === '' ? href : undefined
}
