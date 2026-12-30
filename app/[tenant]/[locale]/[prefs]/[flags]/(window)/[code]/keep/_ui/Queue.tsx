import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { fromPhones, type HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { writtenInWords } from '@fairgarden/meetings/lib/live/screen'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { AsMoved } from '../../../_live/AsMoved'
import { WHY } from '../../../_live/why'
import { KIND } from '../../../_live/words'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { Press } from '../../../_live/Keeping'
import type { Kept } from './kept'
import { movesNow } from './Moves'

/** Where the count at the foot leads. */
export const HANDS = 'hands'
/** Who has raised a hand, and what somebody wrote on their own page: in the order they did, at every step. */
export async function Queue({ kept }: { kept: Kept }) {
  const { held, here } = kept
  const { names } = here.around
  const nameless = await LocaleApp.AMember.text()
  const nameOf = (account: string | null) => (account ? (names.get(account) ?? nameless) : nameless)
  const { written, speaking } = fromPhones(held)
  if (written.length + speaking.length === 0) return null
  const now = written.length > 0 ? await movesNow(kept) : []
  const lines = [
    ...speaking.map((hand) => ({ at: hand.raisedAt, key: hand.account, hand, motion: undefined as HeldMotion | undefined })),
    ...written.map((motion) => ({ at: motion.madeAt, key: motion.id, hand: undefined, motion })),
  ].sort((one, other) => one.at.getTime() - other.at.getTime())
  return (
    <Section title={<Locale.Hands />} id={HANDS}>
      <IndexRows kind="article">
        <RowsList>
          {await Promise.all(
            lines.map(async ({ key, hand, motion }) => {
              if (hand)
                return (
                  <IndexRow key={key}>
                    <IndexRowTitle render={<h3 />}>
                      <Locale.WantsToSpeak name={nameOf(hand.account)} />
                    </IndexRowTitle>
                    <Press does="lower" about={{ account: hand.account, kind: 'speak' }}>
                      <Locale.HadTheFloor />
                    </Press>
                  </IndexRow>
                )
              const { id, kind } = motion!
              const why = now.find((one) => one.kind === kind)?.why
              const reads = await writtenInWords(held, motion!, here.around)
              return (
                <IndexRow key={key}>
                  <IndexRowTitle render={<h3 />}>
                    <Locale.HasMotion name={nameOf(motion!.mover)} />
                  </IndexRowTitle>
                  <IndexRowMeta>{motion!.title ?? KIND[kind]}</IndexRowMeta>
                  <IndexRowDek>
                    <AsMoved {...reads} />
                  </IndexRowDek>
                  <Note>{why ? WHY[why] : <LocaleLive.CanBeNow />}</Note>
                  <Stack row>
                    <Press does="floor" about={{ motion: id }} variant="solid" disabled={why !== undefined}>
                      <Locale.PutOnFloor />
                    </Press>
                    <Press does="not-now" about={{ motion: id }}>
                      <Locale.NotNow />
                    </Press>
                    {why ? (
                      <Press does="out-of-order" about={{ motion: id }}>
                        <Locale.OutOfOrder />
                      </Press>
                    ) : null}
                  </Stack>
                </IndexRow>
              )
            })
          )}
        </RowsList>
      </IndexRows>
      {written.length > 0 ? (
        <Note>
          <Locale.ReadIt />
        </Note>
      ) : null}
    </Section>
  )
}
