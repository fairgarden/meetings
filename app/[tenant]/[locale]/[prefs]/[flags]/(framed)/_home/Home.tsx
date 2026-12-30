import type { ReactNode } from 'react'
import { after } from 'next/server'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowsHeader, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { RecordHeader, RecordHeaderFact } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { PART } from '@fairgarden/meetings/lib/attached'
import { waitsForBooker } from '@fairgarden/meetings/lib/booking'
import { pathToSchedule, type Place } from '@fairgarden/meetings/lib/href'
import { db } from '@fairgarden/meetings/lib/db'
import { waitingFor } from '@fairgarden/meetings/lib/decisions/left'
import { waitingSuggestions } from '@fairgarden/meetings/lib/minutes/suggesting'
import { inSentence, inTheirWords, itemInWords, nameOfMeeting, nameOfWho, whenOf, whoInSentence } from '@fairgarden/meetings/lib/in-words'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { logError } from '@fairgarden/meetings/lib/log'
import { answersOf, changedSince, howManyWait, meetingsToCome, timeZoneOf, whoIs, type Attendee, type Meeting } from '@fairgarden/meetings/lib/meetings'
import { isWithoutNotice } from '@fairgarden/meetings/lib/joined-since'
import { minutesDueOn, minutesRules } from '@fairgarden/meetings/lib/minutes/due'
import { waitsForTheirs, withoutMinutes } from '@fairgarden/meetings/lib/minutes/keeping'
import { capital } from '@fairgarden/meetings/lib/motion-words'
import { missingIn, toGoAgain } from '@fairgarden/meetings/lib/notices'
import type { Standing } from '@fairgarden/meetings/lib/people'
import { namesOfPlaces } from '@fairgarden/meetings/lib/placing'
import { noticeDueIs, noticeDueOn, type DueIs } from '@fairgarden/meetings/lib/planned-ahead'
import { asTheyHaveIt, waitingReferrals } from '@fairgarden/meetings/lib/referrals/asked'
import { taskInWords } from '@fairgarden/meetings/lib/referrals/in-words'
import { isAgendaOpen, isOpened, keeps, may, plansMeetings, seesYear, type Who } from '@fairgarden/meetings/lib/rights'
import { inOtherWordsAt, lookAtDrafts } from '@fairgarden/meetings/lib/sent'
import type { Site } from '@fairgarden/meetings/lib/site'
import { asDate, daysBetween, wallAt } from '@fairgarden/meetings/lib/times'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { unsentIn, type Unsent } from '@fairgarden/meetings/lib/unsent'
import { isWaiting } from '@fairgarden/meetings/lib/waiting-notice'
import { byMeeting, dueWithoutMeeting, wordsToWrite } from '@fairgarden/meetings/lib/year/waiting'
import { Locale } from '../../_locales'
import { AskedAtHome } from '../[code]/_election/AtHome'
import { OpenAtHome } from '../[code]/_election/OpenAtHome'
import { ComingAtHome, ICannot } from '../[code]/_ui/Coming'
import { Status } from '../[code]/_ui/Status'
import { Where } from '../[code]/_ui/Where'
import styles from './home.module.css'

interface Reading {
  locale: LanguageTag
  timeZone: string
}

async function Next({ site, meeting, mine, isTheirs, isWithout, unsent, who, place, reading }: { site: Site; meeting: Meeting; unsent: readonly Unsent[]; mine: Attendee | undefined; isTheirs: boolean; /** They joined after its notice went. */ isWithout: boolean; who: Who; place: Place; reading: Reading }) {
  const { code, joinUrl } = meeting
  const opened = isOpened(meeting)
  // One button is the one to press: where it is held, for whoever does that.
  const isHeld = opened && may('keep', who, meeting)
  const isExpected = mine !== undefined
  const isAsked = may('answer', who, meeting, { isExpected })
  const path = `/${code}`
  return (
    <Stack>
      <RecordHeader
        headingLevel={2}
        eyebrow={isTheirs ? <Locale.Next /> : <Locale.NextOfAll />}
        title={<TextLink render={<Link href={path} />}>{nameOfMeeting(meeting, reading)}</TextLink>}
        status={<Status meeting={meeting} unsent={unsent} />}
        facts={
          <>
            <RecordHeaderFact label={<Locale.When />}>
              <time dateTime={meeting.startsAt.toISOString()}>{whenOf(meeting, reading)}</time>
            </RecordHeaderFact>
            <RecordHeaderFact label={<Locale.Where />}><Where meeting={meeting} /></RecordHeaderFact>
          </>
        }
      />
      <Stack row>
        {isHeld ? (
          <Button variant="solid" render={<Link href={`${path}/keep`} />} nativeButton={false}>
            <Locale.HoldIt />
          </Button>
        ) : null}
        {opened ? (
          <Button variant={isHeld ? 'text' : 'solid'} render={<Link href={`${path}/live`} />} nativeButton={false}>
            <Locale.OpenMeeting />
          </Button>
        ) : (
          <Button variant="solid" render={<Link href={path} />} nativeButton={false}>
            <Locale.SeeMeeting />
          </Button>
        )}
        {may('ask', who, meeting, { isExpected }) && isAgendaOpen(meeting, new Date()) ? (
          <Button render={<Link href={`${path}/add`} />} nativeButton={false}>
            <Locale.AddToAgenda />
          </Button>
        ) : null}
        {joinUrl ? (
          <Button render={<a href={joinUrl} target="_blank" rel="noreferrer" />} nativeButton={false}>
            <Locale.Join />
          </Button>
        ) : null}
        {isAsked ? <ICannot mine={mine} /> : null}
      </Stack>
      {isWithout ? (
        <p>
          <Locale.JoinedSince />
        </p>
      ) : null}
      {opened ? null : (
        <Note>
          <Locale.Opens />
        </Note>
      )}
      {isAsked ? <ComingAtHome code={code} place={place} on={{ page: '/', whose: who.sub }} mine={mine} /> : null}
      {isAsked ? <OpenAtHome site={site} meeting={meeting} sub={who.sub} reading={reading} /> : null}
    </Stack>
  )
}

const aboutOf = async (meeting: Meeting, reading: Reading) => ({ name: await nameOfMeeting(meeting, reading), date: { value: meeting.startsAt, timeZone: reading.timeZone } })

/** Nobody gets in there: before all else, for whoever books it and whoever keeps the meeting. */
const nobodyOpens = async (meeting: Meeting, place: string | undefined, reading: Reading) => ({ key: `${meeting.code} opens`, isFirst: true, href: `/${meeting.code}/place`, says: <Locale.WaitsOpens place={inSentence(place ?? meeting.place ?? '', reading)} />, about: await aboutOf(meeting, reading) })

/** The minutes that are still to be sent, for whoever writes them: by when, where a document says so. */
const waitsToWrite = async (site: Site, who: Who, reading: Reading, today: string) => {
  const [those, { due }] = await Promise.all([withoutMinutes(site.tenant, who), minutesRules(site)])
  return Promise.all(
    those.map(async (meeting) => {
      const day = due === null ? null : minutesDueOn(meeting, due, reading.timeZone)
      const isTheirs = await waitsForTheirs(site, meeting.code, who)
      const says = isTheirs ? <Locale.WaitsMinutesRight /> : day === null ? <Locale.WaitsMinutesAny /> : day < today ? <Locale.WaitsMinutesLate by={asDate(day)} /> : <Locale.WaitsMinutes count={daysBetween(today, day)} />
      return { key: `${meeting.code} minutes`, isFirst: false, href: `/${meeting.code}/minutes/edit`, says, about: await aboutOf(meeting, reading) }
    })
  )
}

/** What was decided that still needs whoever kept the meeting, what they are to have an officer do, and what is somebody's to do by hand. */
const waitsToCarryOut = async (site: Site, who: Who, roles: readonly string[], reading: Reading) => {
  const { kept, forOfficer, theirs } = await waitingFor(site, who, roles, reading.locale)
  return Promise.all([
    ...kept.map(async ({ meeting, count }) => ({ key: `${meeting.code} decisions`, isFirst: false, href: `/${meeting.code}/decisions`, says: <Locale.WaitsDecisions count={count} />, about: await aboutOf(meeting, reading) })),
    ...forOfficer.map(async ({ meeting, count }) => ({ key: `${meeting.code} in force`, isFirst: false, href: `/${meeting.code}/decisions`, says: <Locale.WaitsForOfficer count={count} />, about: await aboutOf(meeting, reading) })),
    ...theirs.map(async ({ id, title, meeting }) => ({ key: `${id} by hand`, isFirst: false, href: `/decisions/${id}`, says: <Locale.WaitsDoing what={title} />, about: await aboutOf(meeting, reading) })),
  ])
}

/** What somebody suggested to put right in minutes they keep, for as long as it can be before the meeting that approves them. */
const waitsToPutRight = async (site: Site, who: Who, reading: Reading) =>
  Promise.all((await waitingSuggestions(site.tenant, who)).map(async ({ meeting, count }) => ({ key: `${meeting.code} suggested`, isFirst: false, href: `/${meeting.code}/minutes#suggested`, says: <Locale.WaitsSuggested count={count} />, about: await aboutOf(meeting, reading) })))

/** What a committee of theirs was sent, and has said nothing of; and what nobody could be told of, for whoever sent it. */
const waitsForThem = async (site: Site, who: Who, reading: Reading) =>
  Promise.all(
    (await waitingReferrals(site.tenant, who)).map(async ({ referral, item, from, why }) => {
      const { id, what, by, name, tasks, waits } = referral
      const { locale, timeZone } = reading
      const [first, ...more] = tasks?.filter(({ done }) => !done) ?? []
      const title = first ? (more.length > 0 ? await Locale.WaitsMore.text({ title: capital(first.title, locale), more: more.length }) : await taskInWords(first, locale)) : (await itemInWords(asTheyHaveIt(referral, item, from), { locale, timeZone, dates: new Map(), names: new Map(), body: from.body, bodyName: from.bodyName })).title
      const about = { name: await nameOfMeeting(from, reading), date: { value: from.startedAt ?? from.startsAt, timeZone } }
      if (why === 'nobody') return { key: `${id} nobody`, isFirst: true, href: `/${from.code}/items/${item.id}`, says: waits === 'no-head' ? <Locale.WaitsNoHead committee={inTheirWords(name, locale)} title={title} as={what} /> : <Locale.WaitsNoCommittee name={name} title={title} as={what} />, about }
      const facts = { who: await whoInSentence(from, locale), title }
      const until = { has: by ? ('yes' as const) : ('no' as const), by: asDate(by ?? '1970-01-01') }
      return { key: `${id} asked`, isFirst: false, href: `/asked/${id}`, says: what === 'work' ? <Locale.WaitsWork {...facts} /> : what === 'approval' ? <Locale.WaitsApproval {...facts} {...until} /> : <Locale.WaitsReport {...facts} {...until} />, about }
    })
  )

/** What there is to do for whoever books the places of meetings. */
const waitsToBook = (those: Awaited<ReturnType<typeof waitsForBooker>>, reading: Reading) =>
  Promise.all(
    those.map(async ({ meeting, what, place }) => {
      if (what === 'opens') return nobodyOpens(meeting, place, reading)
      const says = what === 'tell' ? <Locale.WaitsTell /> : meeting.state === 'noticed' || noticeDueIs(meeting, reading.timeZone) !== 'ahead' ? <Locale.WaitsPlaceLate /> : <Locale.WaitsPlace by={asDate(noticeDueOn(meeting, reading.timeZone))} />
      return { key: `${meeting.code} ${what}`, isFirst: false, href: `/${meeting.code}/place`, says, about: await aboutOf(meeting, reading) }
    })
  )

/** What somebody sent, and nobody has: before all else, as they think that it is seen to. */
const waitsToGo = async (kept: readonly Meeting[], unsent: ReadonlyMap<string, readonly Unsent[]>, reading: Reading) =>
  (
    await Promise.all(
      kept.map(async (meeting) => {
        const about = await aboutOf(meeting, reading)
        return (unsent.get(meeting.code) ?? []).flatMap(({ what, since, is }) => (is === 'printing' ? [] : [{ key: `${meeting.code} unsent ${what}`, isFirst: true, href: `/${meeting.code}/notice`, says: is === 'over' ? <Locale.WaitsNotSent what={what} /> : <Locale.WaitsUnsent what={what} since={{ value: since, timeZone: reading.timeZone }} />, about }]))
      })
    )
  ).flat()

/** What the year has on an agenda that they bring, and that has no words to vote on yet. */
const waitsForWords = async (site: Site, who: Who, reading: Reading) =>
  Promise.all((await wordsToWrite(site.tenant, who, reading.timeZone)).map(async ({ item: { id, title }, meeting, by }) => ({ key: `${id} words`, isFirst: false, href: `/${meeting.code}/items/${id}#${PART.words}`, says: <Locale.WaitsWords title={title ?? ''} by={asDate(by)} />, about: await aboutOf(meeting, reading) })))

/** What is due while nobody plans to meet, for whoever heads those whose it is. */
const waitsWithoutMeeting = async (site: Site, who: Who, { locale, timeZone }: Reading): Promise<Row[]> =>
  Promise.all(
    byMeeting(await dueWithoutMeeting(site, who, timeZone)).map(async (those) => {
      const [{ body, bodyName, isLate, isToDo, isWork }] = those
      const whose = await whoInSentence({ body, bodyName }, locale)
      const each = those.map(({ titles, month, ...one }) => {
        const facts = { what: new Intl.ListFormat(locale, { type: 'conjunction' }).format(titles), month: asDate(`${month}-01`) }
        return one.isToDo || one.isWork ? <Locale.WaitsToDo {...facts} /> : one.isLate ? <Locale.WaitsWasDue {...facts} /> : <Locale.WaitsDue {...facts} />
      })
      return {
        key: `${body} ${isToDo ? `to do ${those[0].month}` : 'to plan'}`,
        isFirst: false,
        ...(each.length > 1 ? { says: <Locale.WaitsMeeting who={whose} />, lines: each } : { says: each[0] }),
        note: each.length > 1 ? undefined : isToDo ? <Locale.WaitsToDoNote who={whose} /> : isWork ? <Locale.WaitsWorkNote who={whose} /> : isLate ? <Locale.WaitsWasDueNote who={whose} /> : <Locale.WaitsDueNote who={whose} />,
        ...(isToDo ? {} : { schedules: pathToSchedule(body) }),
      }
    })
  )

type By = ReturnType<typeof asDate>
const NOTICE: Record<DueIs, (by: By) => ReactNode> = { ahead: (by) => <Locale.WaitsNotice by={by} />, late: (by) => <Locale.WaitsNoticeLate by={by} />, 'past-usual': () => <Locale.WaitsNoticeAny /> }
const AGAIN: Record<DueIs, (by: By) => ReactNode> = { ahead: (by) => <Locale.WaitsAgain by={by} />, late: (by) => <Locale.WaitsAgainLate by={by} />, 'past-usual': () => <Locale.WaitsAgainAny /> }

/** What there is to do for whoever keeps a meeting: the notice with the day it is due, and what was asked for. */
const waitsFor = async ({ kept, asked, again, reworded, called, reading }: { kept: readonly Meeting[]; /** Those with a draft that everybody has in other words. */ reworded: ReadonlySet<string>; asked: ReadonlyMap<string, number>; /** Those whose notice was scheduled, and taken back. */ again: ReadonlySet<string>; /** What the places are called that nobody opens. */ called: ReadonlyMap<string, string>; reading: Reading }) =>
  (
    await Promise.all(
      kept.map(async (meeting) => {
        const { code, state } = meeting
        const about = await aboutOf(meeting, reading)
        const by = asDate(noticeDueOn(meeting, reading.timeZone))
        const due = noticeDueIs(meeting, reading.timeZone)
        const missing = missingIn({ meeting, items: [] })
        const count = asked.get(code) ?? 0
        const isShut = meeting.nobodyOpens !== null
        const each: { is: boolean; what: string; to: string; says: ReactNode }[] = [
          { is: again.has(code) && !isShut, what: 'again', to: 'notice', says: AGAIN[due](by) },
          { is: state === 'planned' && !isWaiting(meeting) && !again.has(code) && !isShut, what: 'notice', to: 'notice', says: NOTICE[due](by) },
          { is: missing.includes('where'), what: 'where', to: 'change', says: <Locale.WaitsWhere /> },
          { is: missing.includes('purpose'), what: 'purpose', to: 'change', says: <Locale.WaitsPurpose /> },
          { is: changedSince(meeting).length > 0 || (state === 'noticed' && reworded.has(code)), what: 'correction', to: 'notice', says: <Locale.WaitsCorrection /> },
          { is: count > 0, what: 'asked', to: 'agenda', says: <Locale.WaitsAsked count={count} /> },
        ]
        const rows = each.flatMap(({ is, what, to, says }) => (is ? [{ key: `${code} ${what}`, isFirst: what === 'again', href: `/${code}/${to}`, says, about }] : []))
        return isShut ? [await nobodyOpens(meeting, called.get(meeting.nobodyOpens!.place), reading), ...rows] : rows
      })
    )
  ).flat()
/** One thing to do: on the page it leads to, or by scheduling a meeting for it. */
interface Row {
  key: string
  isFirst: boolean
  says: ReactNode
  href?: string
  about?: Awaited<ReturnType<typeof aboutOf>>
  note?: ReactNode
  /** What it is for, thing by thing. */
  lines?: readonly ReactNode[]
  schedules?: string
}
function Waits({ rows }: { rows: readonly Row[] }) {
  return (
    <Section title={<Locale.Waits />}>
      <IndexRows kind="article">
        <RowsList>
          {rows.map(({ key, href, says, about, note, lines, schedules: to }) => (
            <IndexRow key={key}>
              <IndexRowTitle render={<h3 />}>{href ? <RowLink href={href}>{says}</RowLink> : says}</IndexRowTitle>
              {lines ? (
                <ul className={styles.lines}>
                  {lines.map((one, nth) => (
                    <li key={nth}>{one}</li>
                  ))}
                </ul>
              ) : (
                <IndexRowMeta>{about ? <Locale.WaitsFor {...about} /> : note}</IndexRowMeta>
              )}
              {to ? (
                <Stack row>
                  <Button render={<Link href={to} />} nativeButton={false}>
                    <Locale.Schedule />
                  </Button>
                </Stack>
              ) : null}
            </IndexRow>
          ))}
        </RowsList>
      </IndexRows>
    </Section>
  )
}

/** The rest of them, by the month. */
async function ComingUp({ meetings, reading }: { meetings: readonly Meeting[]; reading: Reading }) {
  const { timeZone, locale } = reading
  const monthOf = ({ startsAt }: Meeting) => wallAt(startsAt, timeZone).day.slice(0, 7)
  const months = [...new Set(meetings.map(monthOf))]
  const names = new Map(await Promise.all(meetings.map(async (one) => [one.code, { name: await nameOfMeeting(one, reading), of: await nameOfWho(one.body, one.bodyName, { locale }) }] as const)))
  return (
    <Section title={<Locale.ComingUp />}>
      {months.map((month) => (
        <IndexRows key={month} kind="event">
          <IndexRowsHeader>
            <p className={type.typeFieldLabel}>
              <Locale.Month date={asDate(`${month}-01`)} />
            </p>
          </IndexRowsHeader>
          <RowsList>
            {meetings
              .filter((one) => monthOf(one) === month)
              .map((one) => {
                const date = { value: one.startsAt, timeZone }
                return (
                  <IndexRow
                    key={one.code}
                    date={
                      <time dateTime={one.startsAt.toISOString()}>
                        <Locale.DayOf date={date} />
                      </time>
                    }
                  >
                    <IndexRowTitle render={<h3 />}>
                      <RowLink href={`/${one.code}`}>{names.get(one.code)!.name}</RowLink>
                    </IndexRowTitle>
                    <IndexRowMeta>
                      <Locale.At date={date} />
                      {one.place || one.placeIs === 'sought' ? (
                        <>
                          {' · '}
                          <Where meeting={one} />
                        </>
                      ) : null}
                      {one.state === 'cancelled' ? (
                        <>
                          {' '}
                          <Status meeting={one} />
                        </>
                      ) : null}
                    </IndexRowMeta>
                  </IndexRow>
                )
              })}
          </RowsList>
        </IndexRows>
      ))}
    </Section>
  )
}

/** The meetings there are to come, for somebody who is a member. */
export async function ToCome({ site, place, standing, locale }: { site: Site; place: Place; standing: Standing; locale: LanguageTag }) {
  const who = await whoIs(site, standing)
  const [all, timeZone] = await Promise.all([meetingsToCome(site.tenant, who), timeZoneOf(site.tenant)])
  const mine = await answersOf(site.tenant, who.sub, all.map(({ code }) => code))
  const held = all.filter(({ state }) => state !== 'cancelled')
  const theirs = held.find(({ code }) => mine.has(code))
  const next = theirs ?? held[0]
  // Once it was to begin there is nothing to do before it.
  const kept = held.filter((one) => (one.state === 'planned' || one.state === 'noticed') && one.startsAt > new Date() && keeps(who, one))
  const asked = await howManyWait(site.tenant, kept.map(({ code }) => code))
  const reading: Reading = { locale, timeZone: timeZone ?? 'UTC' }
  const today = wallAt(new Date(), reading.timeZone).day
  const again = await toGoAgain(site.tenant, kept)
  const reworded = await inOtherWordsAt(site.tenant, kept.map(({ code }) => code))
  after(() => lookAtDrafts(site, kept.map(({ code }) => code)).catch((error: unknown) => logError('[meetings] what a draft reads by now could not be asked', error)))
  const unsent = await unsentIn(site.tenant, all)
  // Before all else what somebody thinks is seen to.
  const called = await namesOfPlaces(await db(), site.tenant, kept.flatMap(({ nobodyOpens: at }) => (at ? [at.place] : [])))
  const booking = await waitsToBook(await waitsForBooker(site.tenant, who.sub), reading)
  const keeping = (await waitsFor({ kept, asked, again, reworded, called, reading })).filter(({ key }) => !booking.some((one) => one.key === key))
  const waits: Row[] = [...(await waitsToGo(all.filter((one) => keeps(who, one)), unsent, reading)), ...booking, ...keeping, ...(await waitsToWrite(site, who, reading, today)), ...(await waitsForThem(site, who, reading)), ...(await waitsForWords(site, who, reading)), ...(await waitsWithoutMeeting(site, who, reading)), ...(await waitsToPutRight(site, who, reading)), ...(await waitsToCarryOut(site, who, standing.roles, reading))].sort((one, other) => Number(other.isFirst) - Number(one.isFirst))
  const schedules = plansMeetings(who)
  const rest = all.filter((one) => one !== next)
  return (
    <>
      <AskedAtHome tenant={site.tenant} sub={who.sub} place={place} reading={reading} />
      {next ? (
        <Next site={site} meeting={next} unsent={unsent.get(next.code) ?? []} mine={mine.get(next.code)} isTheirs={theirs !== undefined} isWithout={next === theirs && (await isWithoutNotice(next, who.sub))} who={who} place={place} reading={reading} />
      ) : (
        <Empty title={<Locale.NoMeetings />}>
          <Locale.NoMeetingsNote />
        </Empty>
      )}
      {waits.length > 0 ? <Waits rows={waits} /> : null}
      {rest.length > 0 ? <ComingUp meetings={rest} reading={reading} /> : null}
      {seesYear(who) ? (
        <Stack row>
          {schedules ? (
            <Button variant={next ? 'outline' : 'solid'} render={<Link href="/new" />} nativeButton={false}>
              <Locale.Schedule />
            </Button>
          ) : null}
          <TextLink render={<Link href="/year" />}>
            <Locale.YearAhead />
          </TextLink>
        </Stack>
      ) : null}
    </>
  )
}
