'use client'

import type { Filled } from '@fairgarden/meetings/lib/blanks'
import type { Sentence } from '@fairgarden/meetings/lib/motion-words'
import { BlankFields, type Known } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/Blanks'

/** The one box for the blank that is asked about: what somebody said should be in it. */
export const BlankAsked = ({ filled, known, sentence }: { filled: Filled; known: Known; sentence: Sentence }) => <BlankFields filled={filled} openOnly known={known} sentence={sentence} by="" reads={false} />
