import { inTheirWords } from '@fairgarden/meetings/lib/in-words'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import type { NobodyThere } from '@fairgarden/meetings/lib/referrals/heads'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale } from '../_locales'

/** Beside something that goes to committees: where nobody would hear of it yet. */
export const NobodyHeads = ({ those, locale }: { those: readonly NobodyThere[]; locale: LanguageTag }) =>
  those.map(({ name, why }) => (
    <WithGlyph key={name} status="warning">
      {why === 'no-head' ? <Locale.NobodyHeads committee={inTheirWords(name, locale)} /> : <Locale.NoSuchCommittee name={name} />}
    </WithGlyph>
  ))
