import type { ReactNode } from 'react'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { Reported, Task } from '@fairgarden/meetings/lib/kinds'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { taskInWords } from '@fairgarden/meetings/lib/referrals/in-words'
import type { SaysWhat } from '@fairgarden/meetings/lib/referrals/saying'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Difference } from '../(framed)/_difference/Difference'
import { Locale } from '../_locales'

/** What a committee says of what it was sent, and the boxes it is written in: the same at its own meeting, on its head's page, and at the meeting that has it back. */

const LABEL: Record<SaysWhat, ReactNode> = {
  adopt: <Locale.SaysAdopt />,
  'other-words': <Locale.SaysOtherWords />,
  not: <Locale.SaysNot />,
  'more-time': <Locale.SaysMoreTime />,
  only: <Locale.SaysOnly />,
}

export function SaysFields({ those, was, reads, isDraft = false }: { those: readonly SaysWhat[]; /** What is there already. */ was?: Pick<Reported, 'recommends' | 'report'>; /** How it reads now, after "that". */ reads: string | null; isDraft?: boolean }) {
  const { recommends = null, report = null } = was ?? {}
  const canReword = !isDraft && those.includes('other-words')
  return (
    <>
      {those.length > 1 ? (
        <RadioField name="recommends" label={<Locale.SaysWhat />} canBeRefused defaultValue={recommends?.what ?? (report && those.includes('only') ? 'only' : undefined)} items={those.map((value) => ({ value, label: LABEL[value], ...(value === 'other-words' && isDraft ? { note: <Locale.SaysOtherDraft /> } : {}) }))} />
      ) : null}
      {canReword ? <TextField name="instead" label={<Locale.SaysInstead />} note={<Locale.SaysInsteadNote />} optional goesOn lines={3} most={MOST.motion} defaultValue={recommends?.words ?? reads} /> : null}
      <TextField name="report" label={<Locale.SaysReport />} note={<Locale.SaysReportNote />} optional={those.length > 1} lines={5} most={MOST.report} defaultValue={report} />
    </>
  )
}

/** Each thing that a committee is to do, with a box for the day it was done on and one for what is in the way. */
export async function TaskFields({ tasks, locale }: { tasks: readonly Task[]; locale: LanguageTag }) {
  const named = await Promise.all(tasks.map(async (task) => ({ ...task, says: task.says ?? null, called: await taskInWords(task, locale) })))
  return (
    <Stack>
      {named.map(({ id, called, done, says }) => (
        <Section key={id} title={called} plain>
          <TextField name={`done:${id}`} type="date" label={<Locale.TaskDoneOn />} optional defaultValue={done} />
          <TextField name={`says:${id}`} label={<Locale.TaskInTheWay />} optional lines={2} most={MOST.note} defaultValue={says} />
        </Section>
      ))}
    </Stack>
  )
}

/** How it would read as the committee has it, beside how it does. */
export const OtherWords = ({ words }: { words: { before: string; after: string } | null }) => (words ? <Difference isWhole {...words} /> : null)

/** What can be wrong with all of that. */
export const wordsOfSaying = async (): Promise<Record<string, string>> => ({
  'needs-recommends': await Locale.NeedsRecommends.text(),
  'needs-report': await Locale.NeedsReport.text(),
  'needs-new-words': await Locale.NeedsOtherWords.text(),
  'same-words': await Locale.OtherWordsSame.text(),
  'not-a-day': await Locale.TaskNotADay.text(),
  'not-yet': await Locale.TaskNotYet.text(),
  'taken-back-there': await Locale.TakenBackThere.text(),
  'is-awaited': await Locale.IsAwaited.text(),
})
