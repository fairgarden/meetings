import { Locale } from '@fairgarden/meetings/app/_locales'
import { nameOfMeeting } from '../in-words.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import type { Meeting } from '../meetings.ts'
import { wallAt } from '../times.ts'
import type { EditionKind } from './kinds.ts'

/** What the PDF of one is called where somebody keeps it: by its day first, so that a folder of them is in order. */
export const fileOfEdition = async ({ kind }: { kind: EditionKind }, { meeting, timeZone }: { meeting: Meeting; timeZone: string }): Promise<string> => {
  const words = { locale: DEFAULT_LANGUAGE } as const
  const said = await (kind === 'approved' ? Locale.MinutesFile : Locale.MinutesFileDraft).text({ day: wallAt(meeting.startedAt ?? meeting.startsAt, timeZone).day, name: await nameOfMeeting(meeting, words) }, words)
  // What no computer takes in the name of a file.
  return `${said.replace(/[\p{Cc}\p{Cf}/\\:*?"<>|]+/gu, ' ').replace(/ +/g, ' ').trim()}.pdf`
}
