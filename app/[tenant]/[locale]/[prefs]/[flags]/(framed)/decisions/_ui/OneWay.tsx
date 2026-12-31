import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import type from '@fairgarden/design/utils/type.module.css'
import { canAgree, canBeReplaced, canChange, canLeave, digestOfWay, isByVote, isTheirs, rightOfWay, asksForTwo } from '@fairgarden/meetings/lib/decisions/carrying'
import { doersFor } from '@fairgarden/meetings/lib/decisions/doers'
import { canTakeItsPlace, NONE_OF_THEM, tookItsPlace } from '@fairgarden/meetings/lib/decisions/later'
import type { Looking } from '@fairgarden/meetings/lib/decisions/looking'
import { changeOf } from '@fairgarden/meetings/lib/decisions/looking'
import type { StandingWay as Way } from '@fairgarden/meetings/lib/decisions/reading'
import { isOver, type Stands } from '@fairgarden/meetings/lib/decisions/standing'
import { addressOf } from '@fairgarden/meetings/lib/decisions/ties'
import { nameOfDoer, valueOfSetting } from '@fairgarden/meetings/lib/decisions/words'
import type { Place } from '@fairgarden/meetings/lib/href'
import { nameOfMeeting } from '@fairgarden/meetings/lib/in-words'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingAt } from '@fairgarden/meetings/lib/meetings'
import { nextToAsk } from '@fairgarden/meetings/lib/minutes/approved-where'
import { LATER_FIRST } from '@fairgarden/meetings/lib/decisions/kinds'
import { RIGHTS, type RightAs } from '@fairgarden/meetings/lib/minutes/kinds'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { keeps, type Who } from '@fairgarden/meetings/lib/rights'
import { serviceUrl } from '@fairgarden/meetings/lib/services'
import { daysIn, otherAmounts } from '@fairgarden/meetings/lib/decisions/noticing'
import type { Site } from '@fairgarden/meetings/lib/site'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { wordsOfPicking } from '../../../_ballot/words'
import { Locale as LocaleBase } from '../../../_locales'
import { HowItStands } from '../../_decisions/Stands'
import { MotionSays, Texts, WhenItBegins } from '../../_decisions/Texts'
import { LocaleDecisions as Locale } from '../_locales'
import { again, agreeTo, done, further, give, notOver, replaced, settled, takeOut, wont } from '../actions'
import styles from '../decisions.module.css'
import { wordsOfForms } from './says'

export interface About {
  site: Site
  place: Place
  who: Who
  roles: readonly string[]
  looking: Looking
  locale: LanguageTag
  timeZone: string
  today: string
  on: OnPage
}
type Its = About & { way: Way }

const isOf = ({ looking: { held }, who }: About) => keeps(who, held.meeting)

const nameOfWay = ({ does, says }: Way): ReactNode => {
  if (does.what === 'service') return does.action.title
  if (does.what === 'setting') return <Locale.WaySetting title={does.setting.title} />
  if (does.what === 'draft') return says?.draft?.title ?? does.title ?? <Locale.WayDraft />
  return { amendment: <Locale.WayAmendment />, hand: <Locale.WayHand />, kept: <Locale.WayKept /> }[does.what]
}

/** What somebody can do about it, by the word that the service has for why it said no. */
const HELP: Partial<Record<string, ReactNode>> = {
  NotTheirsToDecide: <Locale.HelpNotTheirs />,
  DocumentsSayNo: <Locale.HelpDocuments />,
  NotAllSaid: <Locale.HelpNotAllSaid />,
  VoteNotCounted: <Locale.HelpNotCounted />,
  NotCarried: <Locale.HelpNotCarried />,
  NotWaiting: <Locale.HelpNotWaiting />,
  StillChanging: <Locale.HelpStillChanging />,
  AddressUnproven: <Locale.HelpAddress />,
  NotAMember: <Locale.HelpNotAMember />,
  OnHold: <Locale.HelpOnHold />,
  Lapsed: <Locale.HelpLapsed />,
  ChangedSince: <Locale.HelpChangedSince />,
  CannotBeUndone: <Locale.HelpCannotBeUndone />,
  // Of procedure's.
  UnknownSetting: <Locale.HelpUnknownSetting />,
  Unfit: <Locale.HelpUnfit />,
  NothingInForce: <Locale.HelpNothingInForce />,
  NoSuchBody: <Locale.HelpNoSuchBody />,
  KeptElsewhere: <Locale.HelpKeptElsewhere />,
  NotFound: <Locale.HelpNoDraft />,
  WordForWord: <Locale.HelpWordForWord />,
  AnotherChange: <Locale.HelpOfItsOwn />,
  MinutesApproved: <Locale.HelpOfItsOwn />,
  Finished: <Locale.HelpOfItsOwn />,
  [LATER_FIRST]: <Locale.HelpLaterFirst />,
  NotInForce: <Locale.HelpOfItsOwn />,
}

/** What it does, in full: what a setting becomes, what a service is given, or how the documents change; and from which day. */
async function Whole({ site, way, locale, stands, looking: { decision } }: Its & { stands: Stands }) {
  const { does, says } = way
  const isLeft = !isOver(stands)
  // What was voted on as a value of its own is what it is.
  const said = isLeft && !isByVote(way) ? daysIn(decision.reads ?? '', locale) : []
  if (does.what === 'service') {
    const given = does.action.asks
      .filter(({ name }) => does.values[name])
      .map(({ name, title }) => (
        <Fact key={name} label={title}>
          {does.values[name].says}
        </Fact>
      ))
    return isLeft ? <WhenItBegins day={does.begins ?? null} before={given} said={said} /> : given.length > 0 ? <Facts>{given}</Facts> : null
  }
  if (does.what === 'hand' || does.what === 'kept') return null
  const change = await changeOf(site, way)
  const texts = change && change.texts
  const { draft, url, state } = says ?? {}
  // A draft that nobody has written has no day so far.
  const hasDay = isLeft && (does.what === 'setting' || Boolean(texts?.length))
  return (
    <>
      {/* Where its words can't be had, or it has none, the value alone says it. */}
      {does.what === 'setting' && !texts?.length && !says?.differs?.length ? (
        <Stack tight>
          <h4 className={type.typeFieldLabel}>{does.setting.label}</h4>
          <p>
            <Locale.FromTo from={await valueOfSetting(does.setting.value, does.setting, locale)} to={does.value.says} />
          </p>
        </Stack>
      ) : null}
      {/* Where they differ, both are there in full. */}
      {says?.differs?.length ? <Differs says={says} /> : texts === null && does.what === 'setting' ? null : <Texts texts={texts} />}
      {hasDay ? <WhenItBegins day={says?.effectiveOn ?? change?.effectiveOn ?? ('begins' in does ? (does.begins ?? null) : null)} said={does.what === 'setting' ? said : []} /> : null}
      {isLeft && !isByVote(way) && does.what === 'setting' && does.setting.type === 'money' ? <MotionSays those={otherAmounts(decision.reads ?? '', Number(does.value.is), locale)} /> : null}
      {draft || url ? (
        <p>
          <TextLink href={state === 'in-force' && url ? url : (draft?.editUrl ?? url!)} target="_blank" rel="noreferrer">
            {state === 'in-force' ? <Locale.ReadPolicy /> : <Locale.OpenDraft />}
          </TextLink>
        </p>
      ) : null}
    </>
  )
}

/** Where the documents, or the draft, say something else than what was decided: both, text by text. */
function Differs({ says }: Pick<Way, 'says'>) {
  if (!says?.differs?.length) return null
  // One is given up where somebody chose what is in force over it.
  const isInForce = says.state === 'something-else' || says.state === 'given-up'
  return (
    <Stack>
      {says.differs.map(({ title, decided, says: is }) => (
        <Stack tight key={title}>
          <h4 className={type.typeFieldLabel}>{title}</h4>
          <div className={styles.both}>
            <div className={styles.one}>
              <Note>
                <Locale.DecidedText />
              </Note>
              <p>{decided ?? <Locale.NoSuchText />}</p>
            </div>
            <div className={styles.one}>
              <Note>{isInForce ? <Locale.TextInForce /> : <Locale.TextInDraft />}</Note>
              <p>{is ?? <Locale.NoSuchText />}</p>
            </div>
          </div>
        </Stack>
      ))}
      <Note>
        <Locale.PutBackThere />
      </Note>
    </Stack>
  )
}

const AS: Record<RightAs, ReactNode> = { chair: <Locale.AgreeAsChair />, secretary: <Locale.AgreeAsSecretary /> }

/** The two of them look at what was adopted and at what is to come of it, side by side, and each says that the one is the other. */
async function Agree(its: Its & { stands: Stands }) {
  const { place, who, way, on, timeZone, looking } = its
  const { held, item, decision } = looking
  const right = rightOfWay(way, item)
  const theirs = canAgree(who, held, way, item)
  const mine = RIGHTS.some((as) => right[as]?.account === who.sub)
  const says = await wordsOfForms()
  return (
    <Stack>
      <div className={styles.both}>
        <div className={styles.one}>
          <h4 className={type.typeFieldLabel}>
            <Locale.AdoptedWords />
          </h4>
          <p>{decision.reads}</p>
        </div>
        <div className={styles.one}>
          <h4 className={type.typeFieldLabel}>
            <Locale.ChangesTo />
          </h4>
          <Whole {...its} />
        </div>
      </div>
      <Stack>
        <p className={type.typeFieldLabel}>
          <Locale.AgreeTitle />
        </p>
        <Note>
          <Locale.AgreeNote />
        </Note>
        {RIGHTS.map((as) => {
          const said = right[as]
          return (
            <Stack tight key={as}>
              <h4>{AS[as]}</h4>
              {said ? (
                <WithGlyph status="success">
                  <Locale.Agreed name={said.name ?? ''} date={{ value: new Date(said.at), timeZone }} />
                </WithGlyph>
              ) : theirs.includes(as) ? (
                <SendForm action={agreeTo.bind(null, place, item.id, way.id, as)} on={on} says={says} inline submit={theirs.length > 1 ? as === 'chair' ? <Locale.AgreeButtonChair /> : <Locale.AgreeButtonSecretary /> : <Locale.AgreeButton />}>
                  <input type="hidden" name="digest" value={digestOfWay(way, item)} />
                </SendForm>
              ) : (
                <WithGlyph status="info">{mine ? <Locale.AgreeOther /> : <Locale.NotAgreed />}</WithGlyph>
              )}
            </Stack>
          )
        })}
      </Stack>
    </Stack>
  )
}

/** Where what it changes is more than what was adopted: the next meeting of the same people votes on it. */
async function GoesFurther({ site, place, who, way, on, looking: { held, item, decision }, locale, timeZone }: Its) {
  const next = await nextToAsk(site.tenant, who, held.meeting)
  return (
    <Folded name={<Locale.FurtherTitle />}>
      {next ? (
        <SendForm action={further.bind(null, place, item.id, way.id)} on={on} says={await wordsOfForms()} submit={<Locale.FurtherButton />} button={{ variant: 'outline' }}>
          <Note>
            <Locale.FurtherNote /> <Locale.FurtherTo name={await nameOfMeeting(next, { locale })} date={{ value: next.startsAt, timeZone }} />
          </Note>
          <TextField name="title" label={<Locale.FurtherName />} most={MOST.title} defaultValue={decision.title} />
          <TextField name="motion" label={<Locale.FurtherMotion />} lines={3} most={MOST.motion} goesOn />
          <TextField name="about" label={<Locale.FurtherAbout />} lines={3} most={MOST.about} />
        </SendForm>
      ) : (
        <Note>
          <Locale.FurtherNoNext />
        </Note>
      )}
    </Folded>
  )
}

/** Something that somebody does by hand: whose it is, and that it is done, or won't be. */
async function ByHand({ site, place, way, on, who, roles, today, looking, stands, ...its }: Its & { stands: Stands }) {
  const { does, says, settled: was } = way
  if (does.what !== 'hand') return null
  const { held, item } = looking
  const isKept = isOf({ site, place, on, who, roles, today, looking, ...its })
  const isItsDoer = isTheirs(who, roles, does.doer)
  const against = says?.against ?? []
  const isBlocked = against.length > 0 && !was
  const isPast = stands === 'past'
  const forms = await wordsOfForms()
  const doers = isKept && !way.ended ? await doersFor(site, held) : []
  return (
    <Stack>
      {against.length > 0 ? (
        <Alert status={was ? 'info' : 'warning'} statusLabel={was ? <LocaleBase.StatusInformation /> : <LocaleBase.StatusWarning />} title={<Locale.AgainstTitle />} role="note">
          <ul className={styles.list}>
            {against.map(({ title, says: what }) => (
              <li key={`${title} ${what}`}>
                {title}: {what}
              </li>
            ))}
          </ul>
          {was ? <Locale.WasSettled why={ended(was.why)} /> : <Locale.AgainstNote />}
        </Alert>
      ) : null}
      {isBlocked && isKept ? (
        <Folded name={<Locale.Settled />}>
          <SendForm action={settled.bind(null, place, item.id, way.id)} on={on} says={forms} submit={<Locale.Settled />} button={{ variant: 'outline' }}>
            <TextField name="how" label={<Locale.SettledHow />} note={<Locale.SettledNote />} lines={3} most={MOST.note} />
          </SendForm>
        </Folded>
      ) : null}
      {isKept && !way.ended && !isPast ? (
        <Folded name={does.doer ? <Locale.GiveTo /> : <Locale.GiveToFirst />} isOpen={does.doer === null}>
          <SendForm action={give.bind(null, place, item.id, way.id)} on={on} says={forms} submit={<Locale.GiveSave />} button={{ variant: 'outline' }}>
            <NameField name="who" label={<Locale.GiveWho />} note={<Locale.GiveWhoNote />} names={[...new Set(doers.map(nameOfDoer))]} words={await wordsOfPicking()} />
          </SendForm>
        </Folded>
      ) : null}
      {(isKept || isItsDoer) && !isBlocked && does.doer ? (
        way.ended ? (
          <SendForm action={notOver.bind(null, place, item.id, way.id)} on={on} says={forms} inline submit={<Locale.TakeBack />} button={{ variant: 'outline' }} />
        ) : (
          <>
            <SendForm action={done.bind(null, place, item.id, way.id)} on={on} says={forms} inline submit={<Locale.ItsDone />}>
              <TextField name="on" type="date" label={<Locale.ItsDoneOn />} defaultValue={today} />
            </SendForm>
            <Folded name={<Locale.Wont />}>
              <SendForm action={wont.bind(null, place, item.id, way.id)} on={on} says={forms} submit={<Locale.WontButton />} button={{ variant: 'outline' }}>
                <TextField name="why" label={<Locale.WontWhy />} lines={3} most={MOST.note} />
              </SendForm>
            </Folded>
          </>
        )
      ) : null}
    </Stack>
  )
}

/** Something decided later is in force in its place, or will be: whoever kept the meeting says so, and which that was. */
async function Replaced({ site, place, who, way, on, looking: { held, item }, locale }: Its) {
  const { those, same } = await canTakeItsPlace(site, who, held.meeting, way, locale)
  return (
    <Folded name={<Locale.ReplacedTitle />}>
      <SendForm action={replaced.bind(null, place, item.id, way.id)} on={on} says={await wordsOfForms()} submit={<Locale.ReplacedButton />} button={{ variant: 'outline' }} ask={{ title: <Locale.ReplacedSure />, description: <Locale.ReplacedSureNote />, keep: <Locale.LeaveKeep /> }}>
        <Note>
          <Locale.ReplacedNote />
        </Note>
        {those.length > 0 ? (
          <RadioField name="later" label={<Locale.ReplacedWhich />} canBeRefused defaultValue={same} items={[...those.map(({ id, title, heldOn }) => ({ value: id, label: title, note: <Locale.ReplacedOn date={asDate(heldOn)} /> })), { value: NONE_OF_THEM, label: <Locale.ReplacedNone /> }]} />
        ) : null}
      </SendForm>
    </Folded>
  )
}

/** One of what carries a decision out: what it is, where it stands, and what there is to do about it for whoever is looking. */
export async function OneWay({ stands, ...its }: Its & { stands: Stands }) {
  const { site, place, way, who, on, looking, locale, timeZone } = its
  const { does, says, state, further: went } = way
  const { held, item, motion, decision } = looking
  const isKept = isOf(its)
  const isRefused = stands === 'refused'
  const isUnsaid = stands === 'unsaid' && isKept
  const isLaterFirst = way.problem === LATER_FIRST
  // It is done, or will be, and leaves nobody who can let people in: that is to be seen before anything else.
  const isAlone = says?.reason === 'NobodyLeft'
  const waitsForTwo = asksForTwo(way) && state === 'chosen' && !went && says?.state !== 'to-write'
  const to = went && (await meetingAt(site.tenant, went.meeting))
  const later = stands === 'replaced' || says?.later ? await tookItsPlace(site, who, held.meeting, way, locale) : undefined
  const there = does.what === 'service' && stands === 'done' ? serviceUrl(site, does.action.service) : undefined
  const change =
    canChange(way) && (does.what === 'setting' || does.what === 'service') ? (
      <Button variant="outline" nativeButton={false} render={<Link href={`/decisions/${item.id}/carry/${addressOf(does.what === 'setting' ? { what: 'setting', setting: does.setting } : { what: 'service', action: does.action })}`} />}>
        <Locale.ChangeThis />
      </Button>
    ) : null
  return (
    <Stack>
      <Stack tight>
        <h3 className={type.typeItemhead}>{nameOfWay(way)}</h3>
        <HowItStands stands={stands} way={way} locale={locale} />
        {later ? (
          <p>
            <TextLink render={<Link href={`/decisions/${later.id}`} />}>{way.until ? <Locale.LaterSince title={later.title} date={asDate(later.heldOn)} /> : <Locale.Later title={later.title} date={asDate(later.heldOn)} />}</TextLink>
          </p>
        ) : null}
        {isAlone ? null : (says?.missing ?? []).map((one) => <p key={one}>{one}</p>)}
        {isRefused && isKept ? <Note>{HELP[(state === 'refused' ? way.problem : says?.reason) ?? ''] ?? <Locale.HelpOtherwise />}</Note> : null}
        {isUnsaid ? <Note>{decision.approvedOn ? <Locale.HelpUnsaidApproved /> : <Locale.HelpUnsaid />}</Note> : null}
      </Stack>
      {isAlone && isKept ? (
        <Alert status="warning" statusLabel={<LocaleBase.StatusWarning />} role="note">
          {says?.missing?.join(' ')}
        </Alert>
      ) : null}
      {to ? (
        <p>
          <TextLink render={<Link href={`/${to.code}/items/${went.item}`} />}>
            <Locale.FurtherWent name={await nameOfMeeting(to, { locale })} date={{ value: to.startsAt, timeZone }} />
          </TextLink>
        </p>
      ) : null}
      {does.what === 'kept' ? (
        <p>
          <Locale.WayKeptNote />
        </p>
      ) : null}
      {waitsForTwo && isKept ? <Agree {...its} stands={stands} /> : <Whole {...its} stands={stands} />}
      <ByHand {...its} stands={stands} />
      {there ? (
        <p>
          <TextLink href={there}>
            <Locale.ReadThere />
          </TextLink>
        </p>
      ) : null}
      {isKept ? (
        <Stack>
          {isUnsaid && motion && !decision.approvedOn ? (
            <Stack row>
              <Button variant="outline" nativeButton={false} render={<Link href={`/${held.meeting.code}/minutes/correct/${motion.id}`} />}>
                <Locale.WriteHow />
              </Button>
            </Stack>
          ) : null}
          {isRefused ? (
            <Stack row>
              {isLaterFirst ? <SendForm action={replaced.bind(null, place, item.id, way.id)} on={on} inline submit={<Locale.ReplacedButton />} button={{ variant: 'outline' }} ask={{ title: <Locale.ReplacedSure />, description: <Locale.ReplacedNever />, keep: <Locale.LeaveKeep /> }} /> : null}
              <SendForm action={again.bind(null, place, item.id, way.id)} on={on} inline submit={<Locale.AskAgain />} button={{ variant: 'outline' }} />
            </Stack>
          ) : null}
          {waitsForTwo && held.meeting && canAgree(who, held, way, item).length > 0 && does.what !== 'service' ? <GoesFurther {...its} /> : null}
          {canLeave(way) && !isByVote(way) ? (
            <SendForm action={takeOut.bind(null, place, item.id, way.id)} on={on} inline="row" submit={<Locale.Leave />} button={{ variant: 'outline' }} ask={{ title: <Locale.LeaveSure />, description: <Locale.LeaveNote />, keep: <Locale.LeaveKeep /> }} besides={change} />
          ) : change ? (
            <Stack row>{change}</Stack>
          ) : null}
          {canBeReplaced(way) && !isLaterFirst ? <Replaced {...its} /> : null}
        </Stack>
      ) : null}
    </Stack>
  )
}
