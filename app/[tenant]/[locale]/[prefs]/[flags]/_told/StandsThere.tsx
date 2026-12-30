import { Alert } from '@fairgarden/design/feedback/alert'
import { itemInWords, type Around } from '@fairgarden/meetings/lib/in-words'
import { standsThere } from '@fairgarden/meetings/lib/live/telling'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import type { Site } from '@fairgarden/meetings/lib/site'
import { Locale } from '../_locales'

/** For whoever keeps a meeting: that a vote was taken back at it, and what they voted on is in force all the same. */
export async function StandsThere({ site, code, items, around }: { site: Site; code: string; items: readonly Item[]; around: Around }) {
  const those = await standsThere(site.tenant, code)
  return Promise.all(
    items
      .filter(({ id }) => those.includes(id))
      .map(async (item) => (
        <Alert key={item.id} status="danger" statusLabel={<Locale.StatusError />} title={<Locale.StandsThere title={(await itemInWords(item, around)).title} />}>
          <Locale.StandsThereNote />
        </Alert>
      ))
  )
}
