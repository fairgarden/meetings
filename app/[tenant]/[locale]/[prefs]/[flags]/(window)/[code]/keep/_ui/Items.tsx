import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { AttachedList } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/_ui/Attached'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import { attachedTo, isEmptyReport } from '@fairgarden/meetings/lib/attached'
import { untoldOf } from '@fairgarden/meetings/lib/ballots/telling'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { href } from '@fairgarden/meetings/lib/href'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { isAtOnce, isTalk } from '@fairgarden/meetings/lib/kinds'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { inTheirWords, itemInWords, whoInSentence } from '@fairgarden/meetings/lib/in-words'
import { canBePut, openCorrections } from '@fairgarden/meetings/lib/live/doing'
import { farAwayNext } from '@fairgarden/meetings/lib/live/gap'
import { isAwaited } from '@fairgarden/meetings/lib/live/held'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { HEARD, isTaken, withWhatCame, type Corrected, type Correction } from '@fairgarden/meetings/lib/live/kinds'
import { isToAsk } from '@fairgarden/meetings/lib/live/purpose'
import { titlesFor, wasSentAsItIs } from '@fairgarden/meetings/lib/minutes/keeping'
import { ofCorrection } from '@fairgarden/meetings/lib/minutes/saying'
import { meetingAt, type Item } from '@fairgarden/meetings/lib/meetings'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { sentToNobody } from '@fairgarden/meetings/lib/referrals/heads'
import { recommendationInWords } from '@fairgarden/meetings/lib/referrals/in-words'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { RadioField, SureOf, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import { outcomeOf } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_outcome/outcomes'
import { Locale as LocaleBase } from '../../../../_locales'
import { HOW, MayServeAsked } from '../../../../_record/Record'
import { OtherWords } from '../../../../_referral/Says'
import { NobodyHeads } from '../../../../_told/NobodyHeads'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { ChangeNow } from './Change'
import { Changes } from './Changes'
import { AskedOfUs, Awaited, WorkDone, WorkForThem, WorkStands } from './Committee'
import { ElectionStep, Resigned } from './Election'
import { Head } from './Head'
import { Answers, Do, Press } from '../../../_live/Keeping'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import type { Kept } from './kept'
import { MoverField } from './Motion'
import { Notes } from './Notes'
import { DoesItBelong } from './Purpose'
import { Turn } from './Turn'
import styles from './keep.module.css'

/** Somebody moves something: from a template, or in their own words. It is there at every step, as anybody can at any. */
export const WasMade = ({ code, solid = false, children }: { code: string; solid?: boolean; /** What goes before it. */ children?: ReactNode }) => (
  <Stack row>
    {children}
    <Button variant={solid ? 'solid' : 'outline'} size="lg" nativeButton={false} render={<Link href={`/${code}/keep/motion`} />}>
      <Locale.MotionWasMade />
    </Button>
  </Stack>
)

export const ItemNotes = ({ kept: { here, held }, item }: { kept: Kept; item: Item }) => <Notes key={item.id} meeting={held.meeting.code} item={item.id} notes={item.notes ?? ''} path={href(`/api/v1alpha1/meetings/${held.meeting.code}/items/${item.id}/notes`, here.place)} />

const CORRECTED: Record<Corrected, ReactNode> = { agreed: <Locale.NoObjection />, voted: <Locale.CorrectionVoted />, rejected: <Locale.CorrectionRejected />, new: <Locale.CorrectionNew /> }

/** Whoever suggested it before the meeting, and why. */
async function SuggestedBy({ by, why, since, locale }: Pick<Correction, 'by' | 'why' | 'since'> & { locale: LanguageTag }) {
  if (!by) return null
  const someone = await LocaleApp.AMember.text()
  const names = new Intl.ListFormat(locale).format(by.map(({ name }) => name ?? someone))
  return (
    <Note>
      {since ? <Locale.CorrectionSince names={names} /> : <Locale.CorrectionBy names={ended(names)} />} {why ? <Locale.CorrectionWhy why={ended(why)} /> : null}
    </Note>
  )
}

/** What was put right before the meeting: the chair says so, and there is nothing to settle. */
const CorrectionDone = ({ one: { words, came, by, why }, locale }: { one: Correction; locale: LanguageTag }) => (
  <li>
    <Stack tight>
      <p>{withWhatCame({ words, came })}</p>
      <SuggestedBy by={by} why={why} locale={locale} />
      <WithGlyph status="success">
        <Locale.CorrectionIsDone />
      </WithGlyph>
    </Stack>
  </li>
)

/** One thing that was not right, which is settled by itself: nobody objects, or they vote on it, in other words where the meeting would have those. */
function CorrectionNow({ kept, item, title, one: { id, about, words, came, wordsFirst, end, right, by, why, count, since } }: { kept: Kept; item: Item; /** What it is about, where that is known. */ title: string | undefined; one: Correction }) {
  const its = { item: item.id, which: id }
  const isOpen = end === undefined && item.outcome === null
  // It changes what the apps go by, so that takes as many votes as the change did.
  const isOfWay = right?.of === 'way'
  const what = kept.screen.up?.decided?.find((one) => one.id === about)?.reads ?? title
  const comes = came ?? kept.screen.up?.corrections?.find((one) => one.id === id)?.comes ?? undefined
  return (
    <li>
      <Stack tight>
        {what ? <Note>{what}</Note> : null}
        <p>{withWhatCame({ words, came: comes })}</p>
        {wordsFirst ? (
          <Note>
            <Locale.CorrectionFirst words={wordsFirst} />
          </Note>
        ) : null}
        <SuggestedBy by={by} why={why} since={since} locale={kept.here.around.locale} />
        {end ? (
          <WithGlyph status={isTaken(end) ? 'success' : 'info'}>
            {CORRECTED[end]} {count ? <Locale.CorrectionCount yes={count.for} no={count.against} /> : null}
          </WithGlyph>
        ) : null}
        {end === 'new' ? (
          <Note>
            <Locale.CorrectionNewNote />
          </Note>
        ) : null}
        {isOpen ? (
          <Do does="settled" about={its}>
            {isOfWay ? (
              <>
                <Note>
                  <Locale.CorrectionTakes />
                </Note>
                <Stack row>
                  <TextField name="for" label={<Locale.CorrectionFor />} numeric chars={4} optional />
                  <TextField name="against" label={<Locale.CorrectionAgainst />} numeric chars={4} optional />
                </Stack>
              </>
            ) : null}
            {right?.of === 'motion' ? <RadioField name="method" label={<Locale.CorrectionHow />} items={HEARD.map((value) => ({ value, label: HOW[value] }))} beside canBeRefused /> : null}
            <div className={styles['small-row']}>
              <Answers name="end" value="agreed" solid>
                {CORRECTED.agreed}
              </Answers>
              <Answers name="end" value="voted">
                {CORRECTED.voted}
              </Answers>
              <Answers name="end" value="rejected">
                {CORRECTED.rejected}
              </Answers>
              {isOfWay ? (
                <Answers name="end" value="new">
                  <Locale.CorrectionIsNew />
                </Answers>
              ) : null}
            </div>
          </Do>
        ) : null}
        {/* What is so in the record by it is changed where that was filled in. */}
        {isOpen && right ? (
          <Stack row>
            <Button size="sm" nativeButton={false} render={<Link href={`/${kept.held.meeting.code}/keep/correct/${item.id}/${ofCorrection({ about, right })}/${id}`} />}>
              <Locale.ChangeCorrection />
            </Button>
          </Stack>
        ) : isOpen && !since ? (
          <Folded name={<Locale.ChangeCorrection />}>
            <Do key={words} does="recorrect" about={its} submit={<Locale.SaveCorrection />}>
              <TextField name="correction" label={<LocaleBase.CorrectWords />} lines={2} most={MOST.note} defaultValue={words} />
            </Do>
          </Folded>
        ) : null}
        {item.outcome === null && (end || !by) ? (
          <Stack row>
            {end ? (
              <Press does="settled" about={{ ...its, end: 'open' }} size="sm">
                <Locale.CorrectionOpen />
              </Press>
            ) : null}
            {by ? null : (
              <Press does="uncorrect" about={its} size="sm">
                <Locale.RemoveCorrection />
              </Press>
            )}
          </Stack>
        ) : null}
      </Stack>
    </li>
  )
}

/** The minutes of the last meeting: what was adopted there, and what was not right. They are approved by nobody objecting. */
async function Minutes({ kept, item, isNow }: { kept: Kept; item: Item; isNow: boolean }) {
  const { corrections, outcome } = item
  const isOver = outcome !== null
  const { site } = kept.here
  const isOpen = !isOver && item.minutesOf !== null
  const [isSent, titles, untold, theirs] = await Promise.all([isOpen ? wasSentAsItIs(site, item.minutesOf!) : undefined, titlesFor(site.tenant, [item]), isOpen ? untoldOf(site, item.minutesOf!) : [], isOpen && corrections.length > 0 ? heldAt(site.tenant, item.minutesOf!) : undefined])
  const elections = theirs ? theirs.elections.map(({ id }) => id).filter((id) => corrections.some(({ about, end }) => about === id && isTaken(end))) : []
  return (
    <>
      {isSent === undefined ? null : corrections.some(({ since }) => since) ? (
        <Note>
          <Locale.MinutesSince />
        </Note>
      ) : isSent === 'other' ? (
        <Note>
          <Locale.MinutesOther />
        </Note>
      ) : isSent === 'never' ? (
        <Note>
          <Locale.MinutesNever />
        </Note>
      ) : null}
      {untold.length > 0 ? (
        <Note>
          <Locale.MinutesUntold what={new Intl.ListFormat(kept.here.around.locale).format(untold)} />
        </Note>
      ) : null}
      {isOver ? (
        <p>
          <Locale.MinutesApproved />
        </p>
      ) : null}
      {!isNow || isOver ? null : openCorrections(item).length > 0 ? (
        <Note>
          <Locale.CorrectionsOpen />
        </Note>
      ) : (
        <Do does="approve-minutes" about={{ item: item.id }}>
          {theirs ? <MayServeAsked held={theirs} elections={elections} /> : null}
          <SureOf name="comes">
            <Locale.ApproveComesSure />
          </SureOf>
          <Stack row>
            <Answers solid size="lg">
              {corrections.filter(({ end }) => isTaken(end)).length > 0 ? <Locale.ApproveCorrected /> : <Locale.ApproveMinutes />}
            </Answers>
          </Stack>
        </Do>
      )}
      {corrections.length > 0 ? (
        <Section title={<Locale.Corrections />}>
          <ul className={styles.apart}>
            {corrections.filter(({ isDone }) => isDone).map((one) => <CorrectionDone key={one.id} one={one} locale={kept.here.around.locale} />)}
            {corrections.filter(({ isDone }) => !isDone).map((one) => (
              <CorrectionNow key={one.id} kept={kept} item={item} title={one.about === null ? undefined : titles.get(one.about)} one={one} />
            ))}
          </ul>
        </Section>
      ) : null}
      {isNow && !isOver ? (
        <Stack row>
          <Button size="lg" nativeButton={false} render={<Link href={`/${kept.held.meeting.code}/keep/correct/${item.id}`} />}>
            <Locale.Correct />
          </Button>
        </Stack>
      ) : null}
    </>
  )
}

/** Nobody ended the meeting whose minutes they are, or it was never held. */
const NotOver = ({ code }: { code: string }) => (
  <>
    <Note>
      <Locale.MinutesNotOver />
    </Note>
    <Stack row>
      <Button size="lg" nativeButton={false} render={<Link href={`/${code}`} />}>
        <Locale.MinutesGoThere />
      </Button>
    </Stack>
  </>
)

/** Something on the agenda, with nothing before the meeting yet. */
export async function ItemStep({ kept, item, isNow }: { kept: Kept; item: Item; isNow: boolean }) {
  const { here, held, screen } = kept
  const { code } = held.meeting
  const shown = screen.items.find(({ id }) => id === item.id)
  const { locale } = here.around
  const said = item.kind === 'minutes' ? undefined : await itemInWords(item, here.around)
  const attached = item.kind === 'minutes' ? undefined : await attachedTo(item, here.whole.files, here.around)
  const reads = screen.up?.item.id === item.id ? screen.up.reads : null
  const since = screen.up?.item.id === item.id ? screen.up.since : null
  const { kind, outcome } = item
  const isReport = kind === 'report'
  const saysItself = kind === 'amendment' || Boolean(item.motion ?? item.filled)
  const asks = isNow && isToAsk(held, item)
  // What another body asked, what one has yet to report on, and what goes to several are each dealt with in a way of its own.
  const isAsked = item.asks !== null && item.asks.what !== 'approval'
  const isAwaitedNow = outcome === null && isAwaited(item)
  const isWork = isAtOnce(item)
  const canPut = isNow && saysItself && canBePut(item) && !asks && !isAsked && !isAwaitedNow && !(isWork && outcome === null)
  const hasMover = Boolean(item.mover ?? item.moverName)
  const putIt = outcome === null ? <Locale.PutIt /> : <Locale.AgainNow />
  const theirs = kind === 'minutes' && outcome === null && item.minutesOf !== null ? await meetingAt(held.meeting.tenant, item.minutesOf) : undefined
  const notOver = theirs && theirs.state !== 'adjourned' ? theirs.code : undefined
  // Once, as it is there to be sent, and as it was.
  const nobody = isNow ? await sentToNobody(here.site, held.meeting, item) : []
  const next = item.year?.as === 'minutes' && outcome === null ? await farAwayNext(here.site, held.meeting) : undefined
  const lede: ReactNode = notOver ? null : kind === 'minutes' ? <Locale.MinutesNote /> : isTalk(item) ? <Locale.TalkNote /> : isReport && item.year?.as !== 'between' ? <Locale.ReportNote /> : null
  return (
    <>
      <Head over={shown?.section} title={shown?.title}>
        {(shown && outcomeOf(shown)) ?? lede}
      </Head>
      {since ? <Note>{since}</Note> : null}
      {next ? (
        <Note>
          <Locale.MinutesWhyOthers next={asDate(next)} />
        </Note>
      ) : null}
      {item.year?.from && !shown?.by && said?.from ? <Note>{said.from}</Note> : null}
      {said?.notes.map((one) => <Note key={one}>{one}</Note>)}
      {kind === 'minutes' || isReport ? null : <ChangeNow kept={kept} item={item} />}
      {notOver ? (
        <NotOver code={notOver} />
      ) : kind === 'minutes' ? (
        <Minutes kept={kept} item={item} isNow={isNow} />
      ) : isReport ? (
        <>
          {shown?.by ? (
            <p>
              <Locale.GivenBy /> {shown.by}
            </p>
          ) : null}
          {said?.parts.map(({ id, lines }) => <WorkDone key={id} title={<Locale.WhatWasDone />} tasks={lines.map(({ says }) => says)} />)}
          {item.report ? (
            <Section title={<Locale.ReadAloud />}>
              <Words>{item.report}</Words>
            </Section>
          ) : !isEmptyReport(item, here.whole.files) ? null : (
            <Note>
              <Locale.NoText />
            </Note>
          )}
          {isAsked && isNow ? <AskedOfUs kept={kept} item={item} /> : null}
          {said && said.tasks.length > 0 && !item.asks ? isNow ? <WorkStands kept={kept} item={item} /> : <WorkDone tasks={said.tasks} /> : null}
        </>
      ) : (
        <>
          {/* What goes to committees is listed for each of them. */}
          {reads && !(isWork && !asks) ? (
            <p className={type.typeLead}>
              <MotionWords pieces={reads} />
            </p>
          ) : null}
          {asks ? <DoesItBelong kept={kept} item={item} /> : null}
          {isAsked && isNow ? <AskedOfUs kept={kept} item={item} /> : null}
          {isAwaitedNow && isNow && !asks ? <Awaited kept={kept} item={item} /> : null}
          <NobodyHeads those={nobody} locale={locale} />
          {isWork && !asks ? <WorkForThem kept={kept} item={item} parts={said?.parts ?? []} isNow={isNow} /> : null}
          {item.asks?.what === 'approval' && isNow ? (
            <Note>
              <Locale.ApproveInProcedure />
            </Note>
          ) : null}
          {kind === 'election' && !asks ? <ElectionStep kept={kept} item={item} isNow={isNow} /> : null}
          {item.effect?.what === 'office' && item.effect.how === 'resigned' ? <Resigned item={item} isNow={isNow} /> : null}
          {canPut && !hasMover ? (
            <Do does="put" about={{ item: item.id }}>
              <MoverField kept={kept} label={<Locale.PutWho />} />
              <Stack row>
                <Answers solid={outcome === null} size="lg">
                  {putIt}
                </Answers>
              </Stack>
            </Do>
          ) : null}
          {!saysItself && kind === 'motion' && outcome === null && !isAsked ? (
            <Note>
              <Locale.NoMotionYet />
            </Note>
          ) : null}
          {isNow ? (
            <WasMade code={code} solid={!saysItself && kind === 'motion' && outcome === null && !asks && !isAsked}>
              {canPut && hasMover ? (
                <Press does="put" about={{ item: item.id }} variant={outcome === null ? 'solid' : 'outline'} size="lg">
                  {putIt}
                </Press>
              ) : null}
            </WasMade>
          ) : null}
          {saysItself ? <Changes kept={kept} item={item} /> : null}
          {(item.report || item.recommends) && (item.fromCommittee || item.asks) ? (
            <Section title={<LocaleBase.CommitteeSays committee={item.fromCommittee ? inTheirWords(item.fromCommittee, locale) : await whoInSentence(held.meeting, locale)} />}>
              {item.recommends && item.fromCommittee ? <p>{recommendationInWords(item.recommends, inTheirWords(item.fromCommittee, locale), locale)}</p> : null}
              <OtherWords words={said?.otherWords ?? null} />
              {item.report ? <Words>{item.report}</Words> : null}
            </Section>
          ) : null}
          {item.about ? (
            <Section title={<Locale.ReadAloud />}>
              <Words>{item.about}</Words>
            </Section>
          ) : null}
        </>
      )}
      {isNow && (kind === 'minutes' || isReport) ? <WasMade code={code} /> : null}
      {attached ? (
        <p>
          <AttachedList attached={attached} place={here.place} />
        </p>
      ) : null}
      {isNow ? <Turn kept={kept} /> : null}
    </>
  )
}
