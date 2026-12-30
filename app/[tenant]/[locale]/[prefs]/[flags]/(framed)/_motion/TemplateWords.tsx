import { begunFrom, piecesOf } from '@fairgarden/meetings/lib/blanks'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { sentenceOf } from '@fairgarden/meetings/lib/motion-sentences'
import { aroundWhat } from '@fairgarden/meetings/lib/motion-words'
import type { Template } from '@fairgarden/meetings/lib/templates'
import { Locale } from '../../_locales'
import { MotionWords, unsaid } from './MotionWords'

/** What a motion made from it asks for, with nobody's name on it: "Move that the organization hold ____ (what) on ____ (the date)." */
export async function TemplateWords({ template, locale }: { template: Template; locale: LanguageTag }) {
  const pieces = piecesOf(begunFrom(template), locale)
  const [before, after] = aroundWhat(await sentenceOf((its, words) => Locale.TemplateReads.text(its, words), locale), '', typeof pieces[0] === 'string' ? pieces[0] : '')
  return (
    <>
      {before}
      <MotionWords pieces={unsaid(pieces)} />
      {after}
    </>
  )
}
