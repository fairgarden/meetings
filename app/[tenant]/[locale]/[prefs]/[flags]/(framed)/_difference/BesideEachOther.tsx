'use client'

import type { ReactNode } from 'react'
import { TextDiff } from '@fairgarden/design/content/text-diff'
import { compareTexts } from '@fairgarden/meetings/lib/compared'
import { Locale } from '../../_locales'

/** A text as it was and as it is, beside each other, each under its name. */
export const BesideEachOther = ({ before, after, beforeLabel, afterLabel }: { before: string; after: string; beforeLabel: ReactNode; afterLabel: ReactNode }) => (
  <TextDiff kind="split" rows={compareTexts(before, after)} beforeLabel={beforeLabel} afterLabel={afterLabel} deletedLabel={<Locale.Deleted />} insertedLabel={<Locale.Inserted />} />
)
