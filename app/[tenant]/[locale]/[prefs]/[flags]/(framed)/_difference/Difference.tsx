'use client'

import { TextDiff } from '@fairgarden/design/content/text-diff'
import { compareTexts } from '@fairgarden/meetings/lib/compared'
import { Locale } from '../../_locales'

/** A text as it is and as it would be, in one: what goes struck through, and what comes underlined. What stays the same is folded away, but for what is next to a change; or it is all there, for whoever is to read the whole of it. */
export const Difference = ({ before, after, isWhole = false }: { before: string; after: string; isWhole?: boolean }) => (
  <TextDiff rows={compareTexts(before, after)} context={isWhole ? undefined : 1} unchangedLabel={(count) => <Locale.Unchanged count={count} />} deletedLabel={<Locale.Deleted />} insertedLabel={<Locale.Inserted />} />
)
