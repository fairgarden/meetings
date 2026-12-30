import { inLine } from './agenda-order.ts'
import type { NoticeSaid } from './kinds.ts'
import { toldOf, type WholeMeeting } from './meetings.ts'
import { digestOf } from './services.ts'

/** What a notice of a meeting says as that is now: when, where, what about, and all that is on its agenda or read beside that. Not who runs it, or how to find the door: nobody has to be told anew of those. */
export const saidOf = ({ meeting, sections, items, files }: Pick<WholeMeeting, 'meeting' | 'sections' | 'items' | 'files'>): NoticeSaid => {
  const on = items.filter(({ state }) => state === 'on')
  const line = inLine([...sections, ...on]).map((one) => {
    if (!('kind' in one)) return [one.name]
    const { id, kind, title, motion, about, mover, moverName, reporter, report, draft, minutesOf, fromItem, fromOutcome, fromCommittee, minutes, effect, filled } = one
    const beside = files.filter(({ item }) => item === id).map(({ key, name, caption, alt }) => [key, name, caption, alt])
    return [id, kind, title, motion, about, mover, moverName, reporter, report, draft, minutesOf, fromItem, fromOutcome, fromCommittee, minutes, effect, beside, ...(filled ? [filled] : [])]
  })
  const { title, purpose } = meeting
  return { ...toldOf(meeting), title, purpose, agenda: digestOf(JSON.stringify(line)) }
}

/** Which of it is another by now. */
export const otherThan = (before: NoticeSaid, now: NoticeSaid): (keyof NoticeSaid)[] => (Object.keys(now) as (keyof NoticeSaid)[]).filter((which) => before[which] !== now[which])
