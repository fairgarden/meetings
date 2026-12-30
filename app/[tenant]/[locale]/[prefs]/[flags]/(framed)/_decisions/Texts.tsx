import type { ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import type { TextOf } from '@fairgarden/meetings/lib/decisions/kinds'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale } from '../../_locales'
import { Difference } from '../_difference/Difference'

/** The texts of the documents that something changes, as they are and as they would be; or that they can't be had just now. */
export function Texts({ texts }: { texts: readonly TextOf[] | null }) {
  if (texts === null) {
    return (
      <p>
        <Locale.ChangeNotRead />
      </p>
    )
  }
  return texts.map(({ title, before, after }) => (
    <Stack tight key={title}>
      <h4 className={type.typeFieldLabel}>{title}</h4>
      <Difference before={before ?? ''} after={after ?? ''} />
    </Stack>
  ))
}

/** What the motion has in its own words, and what was chosen for it hasn't: only so that somebody looks again. */
export const MotionSays = ({ those }: { those: readonly string[] }) =>
  those.map((words) => (
    <WithGlyph key={words} status="warning">
      <Locale.MotionSays words={words} />
    </WithGlyph>
  ))

/** From which day something holds. It is said also where that is as soon as it is adopted, with each day that the motion has in `said`: one that nobody took over is only seen there. `before` is what else there is to know. */
export const WhenItBegins = ({ day, before, said = [] }: { day: string | null; before?: ReactNode; said?: readonly string[] }) => (
  <>
    <Facts>
      {before}
      <Fact label={<Locale.BeginsLabel />}>{day ? <Locale.BeginsOn date={asDate(day)} /> : <Locale.BeginsAtOnce />}</Fact>
    </Facts>
    {day ? null : <MotionSays those={said} />}
  </>
)
