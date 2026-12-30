import { LocaleKeep as Locale } from '../_locales'

const EXECUTIVE = ['executive-present', 'executive-size']
const OFFICERS = ['officers-present']
const MEMBERS = ['all-members']
const OURS = [...EXECUTIVE, ...OFFICERS, ...MEMBERS]

/** What the documents ask of who is here that nobody could tell them, and who can put that right. `those` by the names that the documents' standards have for it. */
export function Untold({ those = [], locale }: { those?: readonly string[]; /** Whoever draws it says it, as that is the server or the browser. */ locale: string }) {
  const has = (some: readonly string[]) => some.some((one) => those.includes(one))
  const others = those.filter((one) => !OURS.includes(one))
  return (
    <>
      {has(EXECUTIVE) ? <Locale.UntoldPositions which="executive" /> : null} {has(OFFICERS) ? <Locale.UntoldPositions which="officers" /> : null} {has(MEMBERS) ? <Locale.UntoldMembers /> : null} {others.length > 0 ? <Locale.UntoldOthers what={new Intl.ListFormat(locale).format(others.map((one) => `“${one.replaceAll('-', ' ')}”`))} /> : null}
    </>
  )
}
