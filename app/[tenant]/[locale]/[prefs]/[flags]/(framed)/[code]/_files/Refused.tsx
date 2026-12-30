import type { ReactNode } from 'react'
import { Locale } from '../../../_locales'
import type { Refusal } from './send'

const SAYS: Record<Refusal, ReactNode> = {
  'too-large': <Locale.TooLarge />,
  words: <Locale.WordsFile />,
  table: <Locale.TableFile />,
  unknown: <Locale.UnknownFile />,
  'too-many': <Locale.TooMany />,
  gone: <Locale.Gone />,
  'not-yours': <Locale.NotYours />,
  begun: <Locale.FileBegun />,
  over: <Locale.Over />,
  'signed-out': <Locale.FileSignedOut />,
  'someone-else': <Locale.SomeoneElse />,
  failed: <Locale.FileFailed />,
}
/** Why a file was not taken, in a sentence. */
export const Refused = ({ why }: { why: Refusal }) => SAYS[why]
