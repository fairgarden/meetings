import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { openBlanks } from '@fairgarden/meetings/lib/blanks'
import { Link } from '@fairgarden/meetings/lib/link'
import { nowOf, pileOf, quorumOf, whyNotNow, type WhyNotNow } from '@fairgarden/meetings/lib/live/held'
import { tableAt } from '@fairgarden/meetings/lib/live/table'
import type { MotionKind } from '@fairgarden/meetings/lib/order/motions'
import { whatNow } from '@fairgarden/meetings/lib/order/pending'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { WHY } from '../../../_live/why'
import { KIND } from '../../../_live/words'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import type { Kept } from './kept'

/** What is moved at nearly every meeting, the most common first: about what is up, and with nothing up. */
const COMMON: readonly MotionKind[] = ['amend', 'refer', 'postpone', 'close-debate', 'table']
const ALWAYS: readonly MotionKind[] = ['point-of-order', 'inquiry', 'recess']
/** Each of these is something else than a thing to press: the vote itself taken again, a second motion's own button, and what ballots bring. */
const NOT_HERE: ReadonlySet<MotionKind> = new Set(['main', 'divide-assembly', 'withdraw', 'close-nominations'])

/** What there is to do in place of filling in a blank. */
const INSTEAD: ReadonlySet<MotionKind> = new Set(['refer', 'postpone', 'postpone-indefinitely'])

/** What can be moved as things are, and what can't, with why. */
export const movesNow = async ({ here, held }: Pick<Kept, 'here' | 'held'>): Promise<{ kind: MotionKind; why?: WhyNotNow }[]> => {
  const quorum = quorumOf(held)
  const table = await tableAt(here.site, held)
  const now = nowOf(held, { ...(quorum ? { quorum } : {}), onTable: table.length > 0 })
  return whatNow(now).map(({ kind }) => ({ kind, why: whyNotNow(held, kind, now) }))
}

const To = ({ code, kind }: { code: string; kind: MotionKind }) => (
  <Button nativeButton={false} render={<Link href={`/${code}/keep/motion/${kind}`} />}>
    {KIND[kind]}
  </Button>
)

/** Everything that is about how the meeting goes: the common ones at hand, the rest folded, and what can't be moved now with why. */
export async function Moves({ kept }: { kept: Kept }): Promise<ReactNode> {
  const { held } = kept
  const { code } = held.meeting
  const pile = pileOf(held.motions)
  const isPending = pile.length > 0
  // One with a blank that is open has these beside the blank.
  const { filled } = pile.at(-1) ?? {}
  const isThere = (kind: MotionKind) => filled != null && openBlanks(filled).length > 0 && INSTEAD.has(kind)
  const all = (await movesNow(kept)).filter(({ kind }) => !NOT_HERE.has(kind) && !isThere(kind))
  const canBe = all.filter(({ why }) => !why).map(({ kind }) => kind)
  const first = [...(isPending ? COMMON : []), ...ALWAYS].filter((kind) => canBe.includes(kind))
  const others = canBe.filter((kind) => !first.includes(kind))
  const not = all.filter((one): one is { kind: MotionKind; why: WhyNotNow } => one.why !== undefined)
  return (
    <Section title={isPending ? <Locale.AlsoMoved /> : <LocaleLive.AboutMeeting />}>
      <Stack row>
        {first.map((kind) => (
          <To key={kind} code={code} kind={kind} />
        ))}
      </Stack>
      {others.length > 0 ? (
        <Folded name={<Locale.MoreKinds />}>
          <Stack row>
            {others.map((kind) => (
              <To key={kind} code={code} kind={kind} />
            ))}
          </Stack>
        </Folded>
      ) : null}
      {not.length > 0 ? (
        <Folded name={<Locale.NotNowKinds />}>
          <ul className={type.typeBodyUi}>
            {not.map(({ kind, why }) => (
              <li key={kind}>
                <strong>{KIND[kind]}</strong>: {WHY[why]}
              </li>
            ))}
          </ul>
        </Folded>
      ) : null}
    </Section>
  )
}
