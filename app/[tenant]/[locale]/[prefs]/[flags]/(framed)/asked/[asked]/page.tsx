import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Motion } from '@fairgarden/design/content/motion'
import { Alert } from '@fairgarden/design/feedback/alert'
import { FileList, FileListItem } from '@fairgarden/design/forms/file-upload'
import { afterwards } from '@fairgarden/meetings/lib/afterwards'
import { MEMBERSHIP } from '@fairgarden/meetings/lib/bodies'
import { href } from '@fairgarden/meetings/lib/href'
import { inTheirWords, itemInWords, nameOfMeeting, type Around } from '@fairgarden/meetings/lib/in-words'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { timeZoneOf, whoIs } from '@fairgarden/meetings/lib/meetings'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { askedOf, asTheyHaveIt, type Asked } from '@fairgarden/meetings/lib/referrals/asked'
import { recommendationInWords } from '@fairgarden/meetings/lib/referrals/in-words'
import { speaksFor } from '@fairgarden/meetings/lib/referrals/reporting'
import { saysFor } from '@fairgarden/meetings/lib/referrals/saying'
import { keepsBody, may, seesItem } from '@fairgarden/meetings/lib/rights'
import type { Site } from '@fairgarden/meetings/lib/site'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import { memberOf, viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { OtherWords, SaysFields, TaskFields, wordsOfSaying } from '../../../_referral/Says'
import { Draft } from '../../[code]/_item/Draft'
import motionStyles from '../../_motion/motion.module.css'
import { MotionWords } from '../../_motion/MotionWords'
import { LocaleAsked } from '../_locales'
import { say, sayWork } from '../actions'

type Props = PageProps<{ asked: string }>

/** Once for the page and its title. */
const look = cache(async (segment: string, id: string, locale: string) => {
  const { site, session } = await viewerOf(segment)
  if (!session) return undefined
  const who = await whoIs(site, await standingOf(site.tenant, session.sub))
  const asked = await askedOf(site.tenant, who, id)
  if (!asked) return undefined
  const { referral, item, from, names } = asked
  const around: Around = { locale: locale as LanguageTag, timeZone: (await timeZoneOf(site.tenant)) ?? 'UTC', dates: new Map(), names, body: from.body, bodyName: from.bodyName }
  return { site, who, asked, around, words: await itemInWords(asTheyHaveIt(referral, item, from), around) }
})
type Looked = NonNullable<Awaited<ReturnType<typeof look>>>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant, asked, locale } = await params
  const found = await look(tenant, asked, locale)
  return found ? { title: `${found.words.title} | ${await Locale.Meetings.text()}` } : {}
}

/** The motion in its words, or what there is to do, and what was written about it. */
async function What({ looked: { site, asked, words }, said, tenant, locale }: { looked: Looked; /** What they recommend, which is under what they say. */ said: string | null; tenant: string; locale: string }) {
  const { item, files, referral, from } = asked
  const says = [words.atMeeting, ...words.notes].filter((one) => one !== null && one !== said)
  return (
    <Section title={<LocaleAsked.What />}>
      {words.tasks.length > 0 ? (
        <ul>
          {words.tasks.map((one) => (
            <li key={one}>{one}</li>
          ))}
        </ul>
      ) : null}
      {words.pieces ? (
        <Motion className={motionStyles.stated} headingLevel={3} title={<MotionWords pieces={words.pieces} />} status="pending" statusLabel={<LocaleAsked.Asked />}>
          {says.map((one) => (
            <p key={one}>{one}</p>
          ))}
        </Motion>
      ) : (
        says.map((one) => <p key={one}>{one}</p>)
      )}
      {item.about ? <Words>{item.about}</Words> : null}
      {files.length > 0 ? (
        <FileList>
          {files.map(({ id, name, size }) => (
            <FileListItem key={id} name={name} size={size} href={href(`/files/${id}`, { tenant, locale })} />
          ))}
        </FileList>
      ) : null}
      {item.draft && referral.what !== 'work' ? <Draft site={site} draft={item.draft} body={from.body === MEMBERSHIP ? MEMBERSHIP : referral.body} leads deeper /> : null}
    </Section>
  )
}

/** On which agenda of their own it is; or that there is none, for whoever can schedule one. */
function OnTheirs({ asked: { theirs, referral }, who, around: { timeZone } }: Pick<Looked, 'asked' | 'who' | 'around'>) {
  const { what, body } = referral
  return (
    <Section title={<LocaleAsked.Where />}>
      {theirs ? (
        <>
          <p>
            <TextLink render={<Link href={`/${theirs.meeting.code}/items/${theirs.item}`} />}>
              <LocaleAsked.OnTheirs date={{ value: theirs.meeting.startsAt, timeZone }} />
            </TextLink>
          </p>
          {what === 'approval' ? null : <Note>{what === 'work' ? <LocaleAsked.OnTheirsWork /> : <LocaleAsked.OnTheirsNote />}</Note>}
        </>
      ) : (
        <>
          <p>
            <LocaleAsked.OnNone />
          </p>
          <Note>{what === 'approval' ? <LocaleAsked.OnNoneApproval /> : <LocaleAsked.OnNoneNote />}</Note>
          {keepsBody(who, body) ? (
            <Stack row>
              <Button nativeButton={false} render={<Link href={`/new/${body.replace(':', '/')}`} />}>
                <LocaleAsked.Schedule />
              </Button>
            </Stack>
          ) : null}
        </>
      )}
    </Section>
  )
}

export default async function AskedPage(props: Props) {
  const { asked: id, tenant, locale } = await props.params
  const page = `/asked/${encodeURIComponent(id)}`
  const { site, place } = await memberOf(props, page)
  const looked = await look(tenant, id, locale)
  if (!looked) notFound()
  const { who, asked, around, words } = looked
  const { referral, item, from } = asked
  const { what, name, says, tasks, endedAt } = referral
  afterwards(site)
  const isMine = endedAt === null && speaksFor(who, referral)
  const on = { page, whose: who.sub }
  const recommended = says?.recommends ? await recommendationInWords(says.recommends, inTheirWords(name, around.locale), around.locale) : null
  const reads = asText({ words: item.motion, filled: item.filled }, around.locale) || null
  const isDraft = item.kind === 'amendment'
  const canSee = may('see', who, from, { isExpected: asked.names.has(who.sub) }) && seesItem(who, from, item)
  const when = { value: from.startedAt ?? from.startsAt, timeZone: around.timeZone }
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }]} eyebrow={<LocaleAsked.From name={await nameOfMeeting(from, around)} date={when} />} title={words.title} lede={words.since ? `${words.since}.` : undefined}>
      {endedAt ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleAsked.EndedTitle />} role="note">
          <LocaleAsked.EndedNote />
        </Alert>
      ) : null}
      <What looked={looked} said={recommended} tenant={tenant} locale={locale} />
      {canSee ? (
        <p>
          <TextLink render={<Link href={`/${from.code}/items/${item.id}`} />}>
            <LocaleAsked.SeeWithThem />
          </TextLink>
        </p>
      ) : null}
      {what === 'approval' ? (
        <Section title={<LocaleAsked.Draft />}>
          {says ? (
            <>
              <WithGlyph status="success">
                <LocaleAsked.Approved />
              </WithGlyph>
              <Note>
                <LocaleAsked.ApprovedNote />
              </Note>
            </>
          ) : (
            <Note>
              <LocaleAsked.DraftNote committee={inTheirWords(name, around.locale)} />
            </Note>
          )}
        </Section>
      ) : null}
      {what === 'report' ? (
        <Section title={<LocaleAsked.Say />}>
          {recommended ? <p>{recommended}</p> : null}
          <OtherWords words={words.otherWords} />
          {says?.report ? <Words>{says.report}</Words> : null}
          {says ? null : (
            <p>
              <LocaleAsked.SayNothing />
            </p>
          )}
          {isMine ? (
            <Folded name={says ? <LocaleAsked.Change /> : <LocaleAsked.Write />}>
              <SendForm action={say.bind(null, place, id)} on={on} says={await wordsOfSaying()} submit={<LocaleAsked.Save />} saved={await LocaleAsked.Saved.text()}>
                <Note>
                  <LocaleAsked.WriteNote />
                </Note>
                <SaysFields those={saysFor({ hasMotion: isDraft || reads !== null })} was={says ?? undefined} reads={reads} isDraft={isDraft} />
              </SendForm>
            </Folded>
          ) : null}
        </Section>
      ) : null}
      {what === 'work' && isMine ? (
        <Section title={<LocaleAsked.Work />}>
          <SendForm action={sayWork.bind(null, place, id)} on={on} says={await wordsOfSaying()} submit={<LocaleAsked.SayWork />} saved={await LocaleAsked.Saved.text()}>
            <TaskFields tasks={tasks ?? []} locale={around.locale} />
          </SendForm>
        </Section>
      ) : null}
      {endedAt ? null : <OnTheirs asked={asked} who={who} around={around} />}
    </Page>
  )
}
