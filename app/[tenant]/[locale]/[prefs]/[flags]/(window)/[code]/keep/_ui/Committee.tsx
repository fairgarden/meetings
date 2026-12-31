import type { ReactNode } from 'react'
import { Alert } from '@fairgarden/design/feedback/alert'
import { bodiesOf, bodyCalled, isBodyRef } from '@fairgarden/meetings/lib/bodies'
import { inTheirWords, type Part } from '@fairgarden/meetings/lib/in-words'
import { forCommittees } from '@fairgarden/meetings/lib/kinds'
import type { HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { capital, withoutEnd } from '@fairgarden/meetings/lib/motion-words'
import { nextDaysOf, readyFor } from '@fairgarden/meetings/lib/referrals/days'
import { nobodyThere } from '@fairgarden/meetings/lib/referrals/heads'
import { workMoved } from '@fairgarden/meetings/lib/referrals/in-words'
import { ALL_OF_IT } from '@fairgarden/meetings/lib/referrals/work-boxes'
import { saysFor } from '@fairgarden/meetings/lib/referrals/saying'
import { db } from '@fairgarden/meetings/lib/db'
import { asDate } from '@fairgarden/meetings/lib/times'
import { ChecksField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale as LocalePages } from '../../../../_locales'
import { SaysFields, TaskFields } from '../../../../_referral/Says'
import { NobodyHeads } from '../../../../_told/NobodyHeads'
import { Answers, Do, Press } from '../../../_live/Keeping'
import { ReportsTo } from '../../../_live/MotionFields'
import { LocaleKeep as Locale } from '../_locales'
import type { Kept } from './kept'
import styles from './keep.module.css'
import { MoverField } from './Motion'

/** What one body sends another: to the committee it is on its own agenda, and it says there what it thinks of it; back at the meeting that sent it, that is there with it. */

interface Its {
  kept: Kept
  item: Item
}
const saysOf = ({ kept, item }: Its, isOwnMeeting: boolean) => {
  const reads = asText({ words: item.motion, filled: item.filled }, kept.here.around.locale) || null
  const isDraft = item.kind === 'amendment'
  return { reads, isDraft, those: saysFor({ hasMotion: isDraft || reads !== null, isOwnMeeting }) }
}

/** What this committee was sent: somebody moves what it says of that, and they vote on it as on anything. */
export async function AskedOfUs({ kept, item }: Its) {
  const { asks, outcome } = item
  if (!asks) return null
  if (asks.isBack)
    return (
      <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<LocalePages.TakenBackThere />} role="note" />
    )
  if (asks.what === 'work')
    return <WorkStands kept={kept} item={item} />
  if (asks.what !== 'report' || outcome !== null) return null
  return (
    <Do does="recommend" about={{ item: item.id }}>
      <SaysFields {...saysOf({ kept, item }, true)} />
      <MoverField kept={kept} />
      <Stack row>
        <Answers solid size="lg">
          <Locale.PutIt />
        </Answers>
      </Stack>
    </Do>
  )
}

/** What a committee was to report on, and hasn't: it can say it now, and the meeting can take it up without that, or leave it with them for longer. */
export async function Awaited({ kept, item }: Its) {
  const { here, held } = kept
  const { site, around } = here
  const committee = inTheirWords(item.fromCommittee!, around.locale)
  const ours = isBodyRef(held.meeting.body) ? await nextDaysOf(await db(), site, held.meeting.body, { after: held.meeting.startsAt, timeZone: around.timeZone, most: 3 }) : []
  const about = { item: item.id }
  return (
    <>
      <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.NotReported committee={capital(committee, around.locale)} />} role="note">
        <Locale.NotReportedNote />
      </Alert>
      <Folded name={<Locale.TheyReportNow />}>
        <Do does="reported" about={about} submit={<Locale.SaveReport />}>
          <SaysFields {...saysOf({ kept, item }, false)} />
        </Do>
      </Folded>
      <Folded name={<Locale.TakeUpAnyway />}>
        <Do does="take-up" about={about} submit={<Locale.PutIt />}>
          <Note>
            <Locale.TakeUpAnywayNote />
          </Note>
          <MoverField kept={kept} />
        </Do>
      </Folded>
      <Folded name={<Locale.GiveMoreTime />}>
        <Do does="more-time" about={about} submit={<Locale.PutIt />}>
          <ReportsTo ours={ours.map(({ day }) => day)} />
          <MoverField kept={kept} />
        </Do>
      </Folded>
    </>
  )
}

/** How the work stands that a committee was sent, for whoever speaks for it to say: at its own meeting, and at the one that sent it. */
export const WorkStands = ({ kept, item: { id, tasks } }: Its) => (
  <Section title={<Locale.WorkStands />}>
    <Do does="tasks" about={{ item: id }} submit={<Locale.SaveWork />}>
      <TaskFields tasks={tasks ?? []} locale={kept.here.around.locale} />
    </Do>
  </Section>
)
/** The same to read, while the meeting is at something else; and what was done for the members in the meantime. */
export const WorkDone = ({ tasks, title = <Locale.WorkStands /> }: { tasks: readonly string[]; title?: ReactNode }) => (
  <Section title={title}>
    <ul>
      {tasks.map((one) => (
        <li key={one}>{one}</li>
      ))}
    </ul>
  </Section>
)

/** How many things the chair reads out. More than that everybody can read, and hears nothing twice. */
const READ_OUT = 3
/** What goes to several committees, by one question of the chair's. Whatever of it somebody objects to, or asks about, is taken out, and the others go all the same. */
export async function WorkForThem({ kept, item, parts, isNow }: Its & { parts: readonly Part[]; isNow: boolean }) {
  const { locale } = kept.here.around
  const about = { item: item.id }
  const isOpen = item.outcome === null && isNow
  const each = parts.flatMap(({ lines }) => lines)
  const sent = forCommittees(item.work!)
  const called = (committee: string) => inTheirWords(committee, locale)
  // What was taken out of it, which nobody would know of but by a line at the foot.
  const apart = isOpen ? (kept.screen.up?.apart ?? null) : null
  return (
    <>
      {apart ? (
        <div data-came tabIndex={-1}>
          <WithGlyph status="info">{apart}</WithGlyph>
        </div>
      ) : null}
      {!isOpen || sent.length === 0 ? null : (
        <p>
          {sent.reduce((many, { tasks }) => many + tasks.length, 0) > READ_OUT ? (
            <Locale.AskForObjectionsScreen committees={new Intl.ListFormat(locale, { type: 'conjunction' }).format(sent.map(({ committee }) => called(committee)))} />
          ) : (
            <Locale.AskForObjections what={withoutEnd(await workMoved(sent, called, locale, 'goes'))} />
          )}
        </p>
      )}
      {parts.map(({ id, name, lines }) => (
        <Section key={id} title={name} plain>
          <ul>
            {lines.map((one) => (
              <li key={one.id}>{one.says}</li>
            ))}
          </ul>
        </Section>
      ))}
      {isOpen && sent.length === 0 ? (
        <Note>
          <Locale.NobodysWork />
        </Note>
      ) : isOpen ? (
        <>
          <Stack row>
            <Press does="no-objection" about={about} variant="solid" size="lg">
              <Locale.NoObjection />
            </Press>
            {each.length > 1 ? null : (
              <Press does="put" about={about} size="lg">
                <Locale.SomebodyObjects />
              </Press>
            )}
          </Stack>
          {each.length > 1 ? (
            // Closed again once something was taken out: the others are asked for next.
            <Folded key={apart} name={<Locale.SomebodyObjects />}>
              <Do does="by-itself" about={about}>
                <ChecksField name="task" label={<Locale.ObjectsTo />} note={<Locale.ObjectsToNote />} stacked items={each.map(({ id, says }) => ({ value: id, label: says }))} />
                <Stack row>
                  <Answers>
                    <Locale.ObjectsToButton />
                  </Answers>
                  <Answers name="task" value={ALL_OF_IT}>
                    <Locale.ObjectsToAll />
                  </Answers>
                </Stack>
              </Do>
            </Folded>
          ) : null}
        </>
      ) : null}
    </>
  )
}

/** When a committee that something is being sent to meets next, against the meeting it is to report to. */
export async function ReportsWhen({ kept, motion }: { kept: Kept; motion: HeldMotion }) {
  const { here, held } = kept
  const { site, around } = here
  if (motion.kind !== 'refer' || !motion.committee) return null
  const { locale, timeZone } = around
  const bodies = await bodiesOf(site)
  const ref = bodyCalled(motion.committee, bodies)
  const committee = capital(inTheirWords(motion.committee, locale), locale)
  const nobody = await nobodyThere(site, [{ name: motion.committee, body: ref }])
  if (nobody.some(({ why }) => why === 'no-committee')) return <NobodyHeads those={nobody} locale={locale} />
  const { theirs, ours, canBy } = (await readyFor(site, held.meeting, [ref], timeZone)).get(ref)!
  const day = motion.until ?? ours[0]
  if (!day) return <NobodyHeads those={nobody} locale={locale} />
  const isTooSoon = canBy !== null && canBy > day && (theirs === null || theirs >= day)
  const others = ours.filter((one) => one !== day && one !== canBy)
  const about = { motion: motion.id }
  const to = (one: string) => ({ ...about, until: one === ours[0] ? undefined : one })
  return (
    <Stack>
      <NobodyHeads those={nobody} locale={locale} />
      {isTooSoon ? (
        <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={theirs ? <Locale.MeetsLater committee={committee} by={asDate(day)} theirs={asDate(theirs)} /> : <Locale.MeetsNever committee={committee} by={asDate(day)} />} role="note">
          <Locale.CanReportOn date={asDate(canBy)} />
        </Alert>
      ) : (
        <Note>
          <Locale.ReportsOnDay committee={committee} date={asDate(day)} /> {theirs ? <Locale.MeetsOn date={asDate(theirs)} /> : null}
        </Note>
      )}
      <Stack row>
        {(canBy && canBy !== day ? [canBy, ...others] : others).map((one) => (
          <Press key={one} does="report-by" about={to(one)} size="sm" variant={isTooSoon && one === canBy ? 'solid' : 'outline'}>
            <Locale.ReportOnInstead date={asDate(one)} />
          </Press>
        ))}
      </Stack>
    </Stack>
  )
}
