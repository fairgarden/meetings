import { positionInSentence } from '@fairgarden/meetings/lib/in-words'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import { wasThere } from '@fairgarden/meetings/lib/minutes/drafting'
import { namesIn, type Named } from '@fairgarden/meetings/lib/minutes/names'
import type { WrittenEntry } from '@fairgarden/meetings/lib/minutes/written'
import { LocaleMinutes as Locale } from '../_locales'

/** Everybody who was there, each with what they are within a sentence: "the treasurer", and "a member". */
export const namedAt = async ({ attendees }: Pick<Held, 'attendees'>, locale: LanguageTag): Promise<Named[]> => {
  const [member, guest] = await Promise.all([Locale.AMember.text(), Locale.AGuest.text()])
  return Promise.all(
    attendees.filter(wasThere).flatMap(({ name, positions, votes }) =>
      name === null
        ? []
        : [
            Promise.all(positions.map((position) => Locale.ThePosition.text({ position: positionInSentence(position, { locale }) }))).then((those) => ({ name, positions: [...those, votes ? member : guest] })),
          ]
    )
  )
}

/** What the summaries that name somebody are about. */
export const whereNamed = (entries: readonly Pick<WrittenEntry, 'title' | 'summary'>[], people: readonly Named[]): string[] => entries.flatMap(({ title, summary }) => (summary && namesIn(summary, people).length > 0 ? [title] : []))
