import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { openAtHome } from '@fairgarden/meetings/lib/ballots/offered-at-home'
import { itemInWords, type Reading } from '@fairgarden/meetings/lib/in-words'
import type { Meeting } from '@fairgarden/meetings/lib/meetings'
import type { Site } from '@fairgarden/meetings/lib/site'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { Locale } from '../../../_locales'

/** After whether somebody comes: what they can vote on from home where they don't, and until when. Nothing where the documents don't have it. */
export async function OpenAtHome({ site, meeting, sub, reading }: { site: Site; meeting: Meeting; sub: string; reading: Reading }) {
  const those = await openAtHome(site, meeting, sub)
  if (those.length === 0) return null
  const titles = await Promise.all(those.map(async ({ item }) => (await itemInWords(item, { ...reading, dates: new Map(), names: new Map(), body: meeting.body })).title))
  return (
    <Stack tight>
      <p>
        <Locale.AtHome date={{ value: meeting.startsAt, timeZone: reading.timeZone }} />
      </p>
      <IndexRows kind="article">
        <RowsList>
          {those.map(({ item: { id }, isSent }, nth) => (
            <IndexRow key={id}>
              <IndexRowTitle render={<h3 />}>
                <RowLink href={`/${meeting.code}/items/${id}${isSent ? '' : '/ballot'}`}>{isSent ? titles[nth] : <Locale.AtHomeVote what={titles[nth]} />}</RowLink>
              </IndexRowTitle>
              {isSent ? (
                <IndexRowMeta>
                  <Locale.AtHomeSent />
                </IndexRowMeta>
              ) : null}
            </IndexRow>
          ))}
        </RowsList>
      </IndexRows>
    </Stack>
  )
}
