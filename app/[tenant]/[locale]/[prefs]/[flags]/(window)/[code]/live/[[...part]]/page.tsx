import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Alert } from '@fairgarden/design/feedback/alert'
import type from '@fairgarden/design/utils/type.module.css'
import { knownAt, wordsOfBlanks } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/_item/blanks'
import { AttachedList } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/_ui/Attached'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { attachedTo } from '@fairgarden/meetings/lib/attached'
import { piecesOf } from '@fairgarden/meetings/lib/blanks'
import { href } from '@fairgarden/meetings/lib/href'
import { isToCome } from '@fairgarden/meetings/lib/kinds'
import { Link } from '@fairgarden/meetings/lib/link'
import { takesOfMade } from '@fairgarden/meetings/lib/live/asks-of'
import { inLine, isMain, isSmall, nowOf, quorumOf, type Held, type HeldMotion, whyNotNow, type WhyNotNow } from '@fairgarden/meetings/lib/live/held'
import type { OpenInWords } from '@fairgarden/meetings/lib/in-words'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { readsDraft } from '@fairgarden/meetings/lib/minutes/keeping'
import { madeOf, type Made } from '@fairgarden/meetings/lib/live/moving'
import { aloudInWords, writtenInWords } from '@fairgarden/meetings/lib/live/screen'
import type { Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { tableAt } from '@fairgarden/meetings/lib/live/table'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { sentenceOf } from '@fairgarden/meetings/lib/motion-sentences'
import { aroundWhat, ended, type Sentence } from '@fairgarden/meetings/lib/motion-words'
import { needsSecond, type MotionKind } from '@fairgarden/meetings/lib/order/motions'
import { whatNow } from '@fairgarden/meetings/lib/order/pending'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { AnewWithoutScript } from '../../../_live/Anew'
import { AsMoved } from '../../../_live/AsMoved'
import { Answers, Do, Keeping, Press } from '../../../_live/Keeping'
import { KindFields, ToPick } from '../../../_live/MotionFields'
import { OpenScreen } from '../../../_live/OpenScreen'
import { TemplateFields } from '../../../_live/TemplateFields'
import { bookName, KIND, takesInWords } from '../../../_live/words'
import { WHY } from '../../../_live/why'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { outcomeOf } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_outcome/outcomes'
import { Locale as LocaleShown } from '../../../_locales'
import { LocaleLive as Locale } from '../_locales'
import { take, write } from '../actions'
import { LiveFrame } from '../_ui/LiveFrame'
import { BallotHere, isToBePassed, NominateHere, NominationsHere, VoteHere } from '../_ui/Vote'
import styles from '../_ui/live.module.css'

type Props = PageProps<{ code: string; part?: string[] }>
interface Here {
  here: MeetingHere
  held: Held
  screen: Screen
}

export const generateMetadata = (props: Props) => titleOf(props, () => Locale.Live.text())

/** What somebody moves most often about how a meeting goes. */
const COMMON: readonly MotionKind[] = ['amend', 'refer', 'postpone', 'close-debate', 'point-of-order', 'inquiry', 'recess']
const NOT_HERE: ReadonlySet<MotionKind> = new Set(['main', 'divide-assembly', 'close-nominations'])

const nowHere = async ({ here, held }: Here) => {
  const quorum = quorumOf(held)
  return nowOf(held, { ...(quorum ? { quorum } : {}), onTable: (await tableAt(here.site, held)).length > 0 })
}

/** That they are there, as they said it and as the secretary has it. */
function BeingThere({ here }: Pick<Here, 'here'>) {
  const { mine } = here
  if (!mine) return null
  const { status, said, markedAt } = mine
  if (markedAt)
    return <WithGlyph status={status === 'here' || status === 'online' ? 'success' : 'warning'}>{status === 'here' ? <Locale.MarkedHere /> : status === 'online' ? <Locale.MarkedOnline /> : <Locale.MarkedOther />}</WithGlyph>
  const isSaid = said === 'here' || said === 'online'
  return (
    <Stack tight>
      {isSaid ? (
        <WithGlyph status="info">
          {said === 'here' ? <Locale.SaidHere /> : <Locale.SaidOnline />} <Locale.SaidWait />
        </WithGlyph>
      ) : null}
      <Do does="be">
        <Stack row>
          {said === 'here' ? null : (
            <Answers name="how" value="here" size={isSaid ? 'sm' : 'lg'} solid={!isSaid}>
              <Locale.ImHere />
            </Answers>
          )}
          {said === 'online' ? null : (
            <Answers name="how" value="online" size={isSaid ? 'sm' : 'lg'}>
              <Locale.ImOnline />
            </Answers>
          )}
        </Stack>
      </Do>
    </Stack>
  )
}

/** Their hand, and a motion of theirs. */
function Speaking({ here, held }: Here) {
  const { who, whole } = here
  const place = inLine(held).findIndex(({ account }) => account === who.sub)
  // One thing at a time: that they are here is what they say first.
  const isThere = here.mine?.markedAt !== null || here.mine.said === 'here' || here.mine.said === 'online'
  const isUp = held.hands.some(({ account, kind }) => account === who.sub && kind === 'speak')
  return (
    <Stack tight>
      {isUp ? (
        <WithGlyph status="info">
          <Locale.HandUp place={place + 1} /> <Locale.HandNote />
        </WithGlyph>
      ) : null}
      <Stack row>
        <Press does={isUp ? 'lower' : 'raise'} variant={isUp || !isThere ? 'outline' : 'solid'} size="lg">
          {isUp ? <Locale.Lower /> : <Locale.Raise />}
        </Press>
        {here.mine?.votes ? (
          <Button size="lg" nativeButton={false} render={<Link href={`/${whole.meeting.code}/live/motion`} />}>
            <Locale.Write />
          </Button>
        ) : null}
      </Stack>
    </Stack>
  )
}

const BECAME: ReadonlySet<HeldMotion['state']> = new Set(['declined', 'pending', 'voting'])

/** What somebody says to make a motion of theirs: "I move that the organization buy two hoses." */
function Aloud({ pieces, sentence }: { pieces: readonly (string | OpenInWords)[]; sentence: Sentence }) {
  const [before, after] = aroundWhat(sentence, '', typeof pieces[0] === 'string' ? pieces[0] : '')
  return (
    <>
      {before}
      <MotionWords pieces={pieces} />
      {after}
    </>
  )
}

/** What they wrote: what waits, with what to say once they are called on, or what became of the rest. */
async function Yours({ at, held, waits = false }: { at: Here; held: Held; waits?: boolean }) {
  const { here } = at
  const { locale } = here.around
  const mine = held.motions.filter(({ mover, state }) => mover === here.who.sub && (waits ? state === 'written' : BECAME.has(state)))
  if (mine.length === 0) return null
  const iMove = await sentenceOf((its, words) => Locale.IMove.text(its, words), locale)
  const aloud = (motion: HeldMotion) => (motion.filled ? piecesOf(motion.filled, locale).map((piece) => (typeof piece === 'string' ? piece : { name: piece.name, says: piece.name })) : [motion.words ? ended(motion.words) : ''])
  return (
    <Section title={waits ? <Locale.Yours /> : <Locale.Became />}>
      <IndexRows kind="article">
        <RowsList>
          {await Promise.all(
            mine.reverse().map(async (motion) => (
              <IndexRow key={motion.id}>
                <IndexRowTitle render={<h3 />}>{motion.title ?? KIND[motion.kind]}</IndexRowTitle>
                <IndexRowMeta>{motion.state === 'written' ? <Locale.Waits /> : motion.state !== 'declined' ? <Locale.Pending /> : motion.why === 'over' ? <Locale.OverNow /> : motion.why ? <Locale.OutOfOrder /> : <Locale.NotTakenUp />}</IndexRowMeta>
                <IndexRowDek>
                  {motion.state === 'declined' && motion.why && motion.why in WHY ? (
                    WHY[motion.why as WhyNotNow]
                  ) : motion.state === 'written' && isMain(motion.kind) ? (
                    <Aloud pieces={aloud(motion)} sentence={iMove} />
                  ) : motion.state === 'written' ? (
                    await aloudInWords(held, motion, here.around)
                  ) : (
                    <AsMoved {...await writtenInWords(held, motion, here.around)} />
                  )}
                </IndexRowDek>
                {motion.state === 'written' ? (
                  <Press does="unwrite" about={{ motion: motion.id }}>
                    <Locale.TakeBack />
                  </Press>
                ) : null}
              </IndexRow>
            ))
          )}
        </RowsList>
      </IndexRows>
    </Section>
  )
}

/** The agenda, with where it is, and what there is to read. */
async function AgendaHere({ here, screen }: Here) {
  const { whole, place, around } = here
  const attached = await Promise.all(screen.items.map(({ id, kind }) => (kind === 'minutes' ? undefined : attachedTo(whole.items.find((one) => one.id === id)!, whole.files, around))))
  return (
    <Section title={screen.step === 'agenda' && screen.pile.length === 0 && !screen.over ? undefined : <Locale.Agenda />}>
      {screen.items.length === 0 ? (
        <Note>
          <Locale.NothingHere />
        </Note>
      ) : (
        <IndexRows kind="article">
          <RowsList>
            {screen.items.map((item, nth) => {
              const isNow = screen.step === `item:${item.id}`
              const became = outcomeOf(item)
              return (
                <IndexRow key={item.id} {...(isNow ? { 'aria-current': 'step' as const } : {})}>
                  <IndexRowTitle render={<h3 />}>
                    {item.number}. {item.title}
                  </IndexRowTitle>
                  {isNow || became || item.by ? (
                    <IndexRowMeta>
                      {isNow ? (
                        <strong>
                          <Locale.HereNow />
                        </strong>
                      ) : (
                        (became ?? item.by)
                      )}
                    </IndexRowMeta>
                  ) : null}
                  {attached[nth] ? (
                    <IndexRowDek>
                      <AttachedList attached={attached[nth]} place={place} />
                    </IndexRowDek>
                  ) : null}
                </IndexRow>
              )
            })}
          </RowsList>
        </IndexRows>
      )}
    </Section>
  )
}

/** Everything there is at a meeting for somebody who is at it. */
async function Whole(at: Here) {
  const { here, held, screen } = at
  const { can, mine, whole, name } = here
  const { meeting } = whole
  const isOver = meeting.state === 'adjourned' || meeting.state === 'cancelled'
  const canJoin = can('join') && mine !== undefined
  return {
    over: (
      <>
        <AnewWithoutScript />
        <header className={styles.head}>
          <p className={`${type.typeSubhead} ${styles.muted}`}>{name}</p>
          <div className={styles.line}>
            {can('keep') ? (
              <Button size="sm" nativeButton={false} render={<Link href={`/${meeting.code}/keep`} />}>
                <Locale.KeepIt />
              </Button>
            ) : null}
            <OpenScreen code={meeting.code}>
              <LocaleShown.OpenScreen />
            </OpenScreen>
            <Button size="sm" variant="text" nativeButton={false} render={<Link href={`/${meeting.code}`} />}>
              <Locale.ToMeeting />
            </Button>
          </div>
        </header>
        {meeting.state === 'adjourned' && readsDraft(here.who, held) ? (
          <Stack row>
            <Button variant="solid" nativeButton={false} render={<Link href={`/${meeting.code}/minutes`} />}>
              <LocaleShown.ToMinutes />
            </Button>
          </Stack>
        ) : null}
        {isOver ? null : canJoin ? (
          <>
            <BeingThere here={here} />
            {isToCome(meeting.state) ? null : (
              <>
                <BallotHere {...at} />
                <NominationsHere {...at} />
                <Speaking here={here} held={held} screen={screen} />
              </>
            )}
            <Yours at={at} held={held} waits />
            {mine.votes ? null : (
              <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.NoVote />} role="note" />
            )}
          </>
        ) : (
          <Note>{mine ? <Locale.NotOpenYet /> : <Locale.NotOnList />}</Note>
        )}
      </>
    ),
    under: (
      <>
        <Yours at={at} held={held} />
        <AgendaHere {...at} />
      </>
    ),
  }
}

const Back = ({ code }: { code: string }) => (
  <Stack row>
    <Button nativeButton={false} render={<Link href={`/${code}/live`} />}>
      <Locale.Back />
    </Button>
  </Stack>
)

/** What they can write a motion of: templates first, then what is about how the meeting goes, in plain words. */
async function PickMotion(at: Here) {
  const { here } = at
  const { code } = here.whole.meeting
  const now = await nowHere(at)
  const all = whatNow(now)
    .filter(({ kind }) => !NOT_HERE.has(kind))
    .map(({ kind }) => ({ kind, why: whyNotNow(at.held, kind, now) }))
  const canBe = all.filter(({ why }) => !why).map(({ kind }) => kind)
  const takes = new Map(await Promise.all(canBe.map(async (kind) => [kind, takesInWords(await takesOfMade(here.site, at.held, { kind }))] as const)))
  const first = COMMON.filter((kind) => canBe.includes(kind))
  const line = (kind: MotionKind, why?: WhyNotNow) => (
    <IndexRow key={kind}>
      <IndexRowTitle render={<h3 />}>
        <Link href={`/${code}/live/motion/${kind}`}>{KIND[kind]}</Link>
      </IndexRowTitle>
      <IndexRowMeta>{why ? WHY[why] : takes.get(kind)}</IndexRowMeta>
    </IndexRow>
  )
  return (
    <>
      <header className={styles.head}>
        <h1 className={type.typeH2}>
          <Locale.WriteTitle />
        </h1>
        <p>
          <Locale.WriteLede />
        </p>
      </header>
      <ToPick site={here.site} body={here.whole.meeting.body} locale={here.around.locale} to={(made) => `/${code}/live/motion/${encodeURIComponent(made)}`} />
      <Section title={<LocaleShown.AboutMeeting />}>
        <IndexRows kind="article">
          <RowsList>{first.map((kind) => line(kind))}</RowsList>
        </IndexRows>
        <Folded name={<Locale.More />}>
          <IndexRows kind="article">
            <RowsList>{all.filter(({ kind }) => !first.includes(kind)).map(({ kind, why }) => line(kind, why))}</RowsList>
          </IndexRows>
        </Folded>
      </Section>
      <Back code={code} />
    </>
  )
}

async function WriteMotion({ at, made }: { at: Here; made: Made }) {
  const { here, held, screen } = at
  const { site, place, around, whole, who } = here
  const { code } = whole.meeting
  const kind = 'kind' in made ? made.kind : 'main'
  const id = 'kind' in made ? made.kind : made.template.id
  const why = whyNotNow(held, kind, await nowHere(at))
  const known = await knownAt(site, held.attendees, 'template' in made ? made.template.blanks : [], around.locale)
  const own = { sentence: await sentenceOf((its, words) => LocaleApp.Moves.text(its, words), around.locale), by: around.names.get(who.sub) ?? (await LocaleApp.AMember.text()) }
  const says = {
    ...(await wordsOfBlanks()),
    'needs-motion': await LocaleShown.NeedsMotion.text(),
    'needs-new-words': await LocaleShown.NeedsNewWords.text(),
    'same-words': await Locale.SameWords.text(),
    'needs-committee': await Locale.NeedsCommittee.text(),
    'not-minutes': await LocaleShown.NotMinutes.text(),
    'needs-which': await LocaleShown.NeedsWhich.text(),
    'no-vote': await Locale.NoVoteNoMotion.text(),
    'too-far': await Locale.TooMany.text(),
    'too-early': await LocaleShown.TooEarly.text(),
    'next-too-far': await LocaleShown.NextTooFar.text(),
  }
  return (
    <>
      <header className={styles.head}>
        <p className={`${type.typeEyebrow} ${styles.muted}`}>{'kind' in made && kind !== 'main' ? await bookName(kind) : <Locale.WriteTitle />}</p>
        <h1 className={type.typeH2}>{'template' in made ? made.template.name : kind === 'main' ? <LocaleShown.SomethingElse /> : KIND[kind]}</h1>
        <p>
          {needsSecond(kind, { small: isSmall(held) }) ? <Locale.NeedsSecond /> : <Locale.NoSecond />} {takesInWords(await takesOfMade(site, held, made))} {why ? <>{WHY[why]} {why === 'never-enough' ? null : <Locale.CantYet />}</> : <LocaleShown.CanBeNow />}
        </p>
      </header>
      <SendForm action={write.bind(null, place, code, id)} on={here.on} says={says} submit={<Locale.Send />}>
        {'template' in made ? <TemplateFields template={made.template} known={known} {...own} /> : <KindFields kind={kind} site={site} held={held} screen={screen} known={known} locale={around.locale} timeZone={around.timeZone} own={own} />}
      </SendForm>
      <Back code={code} />
    </>
  )
}

/** Somebody's own page at a meeting: what is on the screen, and what there is for them to do. */
export default async function LivePage(props: Props) {
  const { code, part = [] } = await props.params
  const [first, made, ...rest] = part.map(decodeURIComponent)
  const isAlone = first === 'ballot' || first === 'nominate'
  if ((first !== undefined && first !== 'motion' && !isAlone) || (isAlone && made !== undefined) || rest.length > 0) notFound()
  const here = await meetingHere(props, `/live${part.length > 0 ? `/${part.join('/')}` : ''}`)
  const { site, place, whole, around, can, mine } = here
  const held = await heldAt(site.tenant, code)
  const screen = held && (await screenAt(site, code, held.meeting.revision, around.locale))
  if (!held || !screen) notFound()
  const at = { here, held, screen }
  const path = href(`/api/v1alpha1/meetings/${code}/screen`, place)
  if (first === 'motion') {
    if (!can('join') || !mine?.votes || isToCome(held.meeting.state)) notFound()
    const what = made === undefined ? undefined : await madeOf(site, held.meeting.body, made, around.locale)
    if (made !== undefined && !what) notFound()
    return (
      <LiveFrame first={screen} path={path} page={here.on.page} isShown={false}>
        {what ? <WriteMotion key={made} at={at} made={what} /> : <PickMotion {...at} />}
      </LiveFrame>
    )
  }
  if (isAlone) {
    if (!can('join') || !mine || isToCome(held.meeting.state)) notFound()
    return (
      <LiveFrame first={screen} path={path} page={here.on.page} isShown={false}>
        {first === 'ballot' ? <VoteHere {...at} /> : <NominateHere {...at} />}
      </LiveFrame>
    )
  }
  const { over, under } = await Whole(at)
  return (
    <Keeping press={take.bind(null, place, code, '/live')} on={here.on} says={{ 'nominations-closed': await Locale.NominationsClosed.text(), 'no-vote': await Locale.NoVoteNoName.text(), 'ballot-open': await Locale.NominationsClosed.text() }}>
      <LiveFrame first={screen} path={path} page={here.on.page} over={over} awaits={isToBePassed(at)}>
        {under}
      </LiveFrame>
    </Keeping>
  )
}
