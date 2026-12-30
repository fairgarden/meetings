import { Button } from '@fairgarden/design/actions/button'
import { amendmentAt } from '@fairgarden/meetings/lib/amendments'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { tiesOf } from '@fairgarden/meetings/lib/decisions/ties'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { ChangedWords } from '../../../_live/Shown'
import { LocaleKeep as Locale } from '../_locales'
import type { Kept } from './kept'

/** The change to the documents that is up: its words as the screen has them, and the way to where they are changed as long as they can be. */
export async function ChangeNow({ kept: { here, screen }, item }: { kept: Kept; item: Item }) {
  const { up } = screen
  if (!up?.isChange || up.item.id !== item.id) return null
  const draft = item.draft ?? tiesOf(item).flatMap((tie) => (tie.what === 'draft' ? [tie.draft] : []))[0]
  const amendment = draft && item.outcome === null ? await ifAtAll(amendmentAt(here.site, draft)) : undefined
  // Where everybody votes on the very words that they were sent, there is nothing to change by now.
  const canChange = amendment && !(up.isAsSent || (amendment.wordForWord && !amendment.within))
  return (
    <>
      <ChangedWords screen={screen} up={up} />
      {canChange ? (
        <Stack tight>
          <Stack row>
            <Button nativeButton={false} render={<a href={amendment.editUrl} target="_blank" rel="noreferrer" />}>
              <Locale.EditThere />
            </Button>
          </Stack>
          <Note>
            <Locale.EditThereNote />
          </Note>
        </Stack>
      ) : null}
    </>
  )
}
