import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { Due, Task, WorkFor } from '@fairgarden/meetings/lib/kinds'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { boxesOf, monthsFor, monthsIn, newRows, NONE, UNSAID } from '@fairgarden/meetings/lib/referrals/work-boxes'
import { asMonth } from '@fairgarden/meetings/lib/times'
import { RadioField, SelectField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Locale as LocaleMeeting } from '../_locales'
import { WorkRow, type KnownWork, type Option } from './WorkRow'

/** The boxes for what a committee is to do, and when: as it is asked for, and as it is changed. */

interface Around {
  /** The day of the meeting: the months to choose from begin there. */
  day: string
  locale: LanguageTag
}
const monthsToChoose = async ({ day, locale }: Around, was: Due | null = null): Promise<Option[]> => {
  const { value, ...rest } = asMonth(day.slice(0, 7))
  const [named, inItsYear, all] = [new Intl.DateTimeFormat(locale, { ...rest, month: 'long', year: 'numeric' }), new Intl.DateTimeFormat(locale, { ...rest, month: 'long' }), new Intl.ListFormat(locale, { type: 'conjunction' })]
  /** Of several in one year, the last alone says which. */
  const called = (those: string[]) => all.format(those.map((month, nth) => (month.slice(0, 4) === those[nth + 1]?.slice(0, 4) ? inItsYear : named).format(asMonth(month).value)))
  return [{ value: NONE, label: await LocaleMeeting.WorkAnyTime.text() }, ...monthsFor(value.toISOString().slice(0, 10), was).map((those) => ({ value: those, label: called(monthsIn(those)) }))]
}

/** For one committee, which is chosen from those there are, or typed in where nobody knows of any. */
export async function NewWork({ committees, known, ...around }: Around & { committees: readonly { name: string }[]; known: readonly KnownWork[] }) {
  const [first, ...more] = newRows('')
  const months = await monthsToChoose(around)
  return (
    <>
      {committees.length > 0 ? <RadioField name="committee" label={<LocaleMeeting.WorkCommittee />} canBeRefused items={committees.map(({ name }) => ({ value: name, label: name }))} /> : <TextField name="committee" label={<LocaleMeeting.WorkCommittee />} most={MOST.name} />}
      <WorkRow id={first} most={MOST.title} months={months} known={known} isFirst />
      <Folded name={<LocaleMeeting.WorkMore />}>
        <Stack>
          {more.map((id) => (
            <WorkRow key={id} id={id} most={MOST.title} months={months} known={known} />
          ))}
        </Stack>
      </Folded>
    </>
  )
}

/** Whose one of them is, for whoever keeps the agenda to give it to others, or to nobody. */
async function Whose({ task, committee, committees }: { task: Task; committee: string; committees: readonly { name: string }[] }) {
  const { to, why } = boxesOf(task.id)
  const names = [...new Set([...(committee ? [committee] : []), ...committees.map(({ name }) => name)])]
  const which = <SelectField name={to} label={<LocaleMeeting.WorkWhose />} note={task.year ? <LocaleMeeting.WorkWhoseNote /> : undefined} items={[...(committee ? [] : [{ value: UNSAID, label: await LocaleMeeting.WorkForWhom.text() }]), ...names.map((name) => ({ value: name, label: name })), { value: NONE, label: await LocaleMeeting.WorkNobodys.text() }]} defaultValue={committee || UNSAID} />
  const reason = <TextField name={why} label={<LocaleMeeting.WorkWhy />} note={<LocaleMeeting.WorkWhyNote />} optional most={MOST.note} />
  // What is for nobody yet is for whoever reads this to give to somebody.
  return committee ? (
    <Folded name={<LocaleMeeting.WorkMove />}>
      <Stack>
        {which}
        {task.year ? reason : null}
      </Stack>
    </Folded>
  ) : (
    which
  )
}

/** All that goes to committees by one item, each with what is there, and with a box for one more thing. */
export const ChangeWork = async ({ work, committees, ...around }: Around & { work: readonly WorkFor[]; committees: readonly { name: string }[] }) => {
  const months = await monthsToChoose(around)
  const those = await Promise.all(work.map(async ({ committee, tasks }) => ({ committee, tasks: await Promise.all(tasks.map(async (task) => ({ task, months: await monthsToChoose(around, task.due) }))) })))
  return (
    <Stack>
      {those.map(({ committee, tasks }) => (
        <Section key={committee} title={committee || <LocaleMeeting.WorkForWhom />} plain>
          {tasks.map(({ task, months: its }) => (
            <Stack key={task.id}>
              <WorkRow id={task.id} most={MOST.title} months={its} was={{ title: task.title, due: task.due, policy: task.year?.policy?.title ?? null }} />
              <Whose task={task} committee={committee} committees={committees} />
            </Stack>
          ))}
          {committee ? (
            <Folded name={<LocaleMeeting.WorkMore />}>
              <WorkRow id={newRows(committee)[0]} most={MOST.title} months={months} />
            </Folded>
          ) : null}
        </Section>
      ))}
    </Stack>
  )
}
