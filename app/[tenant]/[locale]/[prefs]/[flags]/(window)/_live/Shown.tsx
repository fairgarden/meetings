'use client'

import { Fragment, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { MotionTally, MotionTallyRow } from '@fairgarden/design/content/motion'
import { TextDiff, type TextDiffRow } from '@fairgarden/design/content/text-diff'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Meter } from '@fairgarden/design/feedback/meter'
import { Icon } from '@fairgarden/design/foundations/icon'
import type from '@fairgarden/design/utils/type.module.css'
import { StatusGlyph } from '@fairgarden/design/utils/StatusGlyph'
import { useText } from '@fairgarden/localization/locale'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import type { NotSent } from '@fairgarden/meetings/lib/live/kinds'
import { amendedRows, atOnce, atOnceWithCount, changePages, crowdOf, crowdOfAgenda, crowdOfWork, isLongByName, largeFor, largeForChange, linesBesideWork, linesOf, minutesPages, NAMES, namesAt, pagesOf, saysMore, takenIn, textOf, type Large, type Passage } from '@fairgarden/meetings/lib/live/screen-pages'
import type { Screen, ShownItem, ShownMotion } from '@fairgarden/meetings/lib/live/screen-shape'
import type { QrCode } from '@fairgarden/meetings/lib/qr'
import { Link, useHref } from '@fairgarden/meetings/lib/link'
import { Locale as LocalePages } from '../../_locales'
import { glyphOf, outcomeOf } from '../../_outcome/outcomes'
import { WhyNever } from '../../_told/WhyNever'
import { Locale } from '../_locales'
import { ByBallot, ElectedNow, Election } from './Elected'
import { Lead, Over, Say } from './saying'
import { BECAUSE, NOT_SENT } from './why'
import { ANSWER, HOW, KIND, meansOf, needsAlone, needsInWords, resultOf, ROLL, takesInWords } from './words'
import styles from './shown.module.css'

/**
 * What everybody at a meeting looks at, drawn from a `Screen` and from nothing
 * else: the same in the room, on a phone, and in the small picture that whoever
 * keeps the meeting has of it.
 */

/** What there is to read beside it, by how many. */
function Beside({ documents, photos }: Pick<ShownItem, 'documents' | 'photos'>) {
  if (documents + photos === 0) return null
  return (
    <span className={styles.beside}>
      <Icon name="attach_file" /> {documents > 0 ? <LocaleApp.CountDocuments count={documents} /> : null}
      {documents > 0 && photos > 0 ? ', ' : null}
      {photos > 0 ? <LocaleApp.CountPhotos count={photos} /> : null}
    </span>
  )
}

const timeIn = (at: string, timeZone: string) => ({ value: new Date(at), timeZone })

/** Where everybody follows the meeting on a device of their own, to point a camera at or to type. Black on white, whatever the screen is: that is what a camera looks for. */
export interface FollowAt extends QrCode {
  address: string
}
const Follow = ({ at: { address, across, path } }: { at: FollowAt }) => (
  <div className={styles.follow}>
    {/* The address is in words beside it: nothing to hear. */}
    <svg viewBox={`0 0 ${across} ${across}`} className={styles.code} aria-hidden="true" shapeRendering="crispEdges" data-qr>
      <rect width={across} height={across} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
    <div className={styles.called}>
      <p className={type.typeSubhead}>
        <Locale.FollowAlong />
      </p>
      <p className={`${type.typeLead} ${styles.text}`}>
        <bdi dir="ltr">{address}</bdi>
      </p>
    </div>
  </div>
)

function Welcome({ screen, organization, follow }: { screen: Screen; organization?: ReactNode; follow?: FollowAt }) {
  const { name, startsAt, timeZone, state, chair, secretary, now, purpose } = screen
  return (
    <div className={styles.middle}>
      {organization ? <div className={styles.brand}>{organization}</div> : null}
      <Say size="xl">
        <Locale.Welcome />
      </Say>
      <p className={type.typeH2}>{name}</p>
      {purpose ? <Lead>{purpose}</Lead> : null}
      <p className={type.typeLead}>{state !== 'inSession' && Date.parse(startsAt) > Date.parse(now) ? <Locale.BeginsAt time={timeIn(startsAt, timeZone)} /> : <Locale.BeginsSoon />}</p>
      <Runs chair={chair} secretary={secretary} />
      {follow ? <Follow at={follow} /> : null}
    </div>
  )
}
const Runs = ({ chair, secretary }: Pick<Screen, 'chair' | 'secretary'>) =>
  chair || secretary ? (
    <p className={`${type.typeSubhead} ${styles.muted}`}>
      {chair ? <Locale.ChairedBy name={chair} /> : null}
      {chair && secretary ? ' · ' : null}
      {secretary ? <Locale.KeptBy name={secretary} /> : null}
    </p>
  ) : null

const RULES = [Locale.RuleFloor, Locale.RuleOne, Locale.RuleShort, Locale.RuleQuestions, Locale.RuleMotion, Locale.RuleVote]
function Order() {
  return (
    <>
      <Say size="l">
        <Locale.CallToOrder />
      </Say>
      <ol className={`${type.typeLead} ${styles.rules}`}>
        {RULES.map((Rule, nth) => (
          <li key={nth}>
            <Rule />
          </li>
        ))}
      </ol>
    </>
  )
}

/** The agenda, or part of it, with the header of each section over what is in it. */
function Items({ items, sections = true, crowd = crowdOf(linesOf(items)) }: { items: readonly ShownItem[]; sections?: boolean; /** How large it is, where that isn't only for this one to say. */ crowd?: ReturnType<typeof crowdOf> }) {
  const became = items.map((item) => outcomeOf(item))
  return (
    <ol className={`${crowd === 'few' ? type.typeItemhead : crowd === 'some' ? type.typeLead : type.typeBodyUi} ${styles.items}`} data-crowd={crowd}>
      {items.map((item, nth) => (
        <li key={item.id} className={styles.item}>
          {sections && item.section && item.section !== items[nth - 1]?.section ? <span className={`${type.typeEyebrow} ${styles.section}`}>{item.section}</span> : null}
          <span className={styles.line}>
            {item.number === null ? null : <span className={styles.number}>{item.number}.</span>}
            <span>
              {item.title} <Beside {...item} />
              {became[nth] ? <span className={styles.muted}> · {became[nth]}</span> : null}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}

function Agenda({ screen: { items, asked, isAgendaApproved }, listed }: { screen: Screen; listed: boolean }) {
  // Where the whole of it is under this, with its links, only what waits is here.
  const crowd = crowdOfAgenda({ items: listed ? [] : items, asked })
  return (
    <>
      <Say size="l">
        <Locale.Agenda />
      </Say>
      {items.length === 0 ? (
        <Lead>
          <Locale.NothingOnAgenda />
        </Lead>
      ) : listed ? null : (
        <Items items={items} crowd={crowd} />
      )}
      {asked.length > 0 ? (
        <div className={styles.group}>
          <p className={`${type.typeEyebrow} ${styles.muted}`}>
            <Locale.WaitsForAgenda />
          </p>
          <Items items={asked} sections={false} crowd={crowd} />
        </div>
      ) : null}
      {isAgendaApproved ? (
        <p className={`${type.typeSubhead} ${styles.with}`}>
          <StatusGlyph status="success" /> <Locale.AgendaApproved />
        </p>
      ) : (
        <Lead muted>
          <Locale.AgendaChanges />
        </Lead>
      )}
    </>
  )
}

/** Whether enough are there, as a bar with a line across it at how many that is. */
function Quorum({ quorum }: { quorum: NonNullable<Screen['quorum']> }) {
  const { present, needed, enough, officers, isExecutive, outOfReach } = quorum
  const label = useText(Locale.Quorum)
  const said = useText(Locale.QuorumOf, { present, needed })
  if (outOfReach)
    return (
      <div className={styles.quorum}>
        <p className={`${type.typeSubhead} ${styles.with}`}>
          <StatusGlyph status="warning" /> <LocalePages.NeverTitle />
        </p>
        <p className={type.typeCaption}>
          <WhyNever {...outOfReach} />
        </p>
      </div>
    )
  return (
    <div className={styles.quorum}>
      <Meter
        value={present}
        max={Math.max(needed, present, 1)}
        threshold={needed}
        label={label}
        aria-label={label}
        formatValue={() => said}
        {...(enough === true ? { status: 'success' as const, statusText: <Locale.QuorumThere /> } : enough === false ? { status: 'warning' as const, statusText: <Locale.QuorumNotThere /> } : {})}
      />
      {officers && enough !== true ? (
        <p className={type.typeCaption}>
          {isExecutive ? <Locale.QuorumExecutive count={officers} /> : <Locale.QuorumOfficers count={officers} />}
        </p>
      ) : null}
    </div>
  )
}

const THERE = new Set(['here', 'online'])
function Roll({ screen: { roll, quorum }, listed }: { screen: Screen; listed: boolean }) {
  const called = roll.find(({ isCalled }) => isCalled)
  const { names, page, pages } = namesAt(roll, called ? roll.indexOf(called) : -1, listed ? Infinity : NAMES.roll)
  const crowd = crowdOf(names.length)
  return (
    <>
      <div className={styles.called}>
        <Over as={called ? 'p' : 'h1'}>
          <Locale.RollCall />
          {pages > 1 ? (
            <>
              {' '}
              · <Locale.PageOf page={page + 1} pages={pages} />
            </>
          ) : null}
        </Over>
        {called ? <Say size={largeFor(called.name.length * 2)}>{called.name}</Say> : null}
      </div>
      <ul className={`${crowd === 'few' || crowd === 'some' ? type.typeLead : type.typeBodyUi} ${styles.people}`} data-crowd={crowd}>
        {names.map(({ name, status, votes, isCalled }, nth) => (
          <li key={nth} className={styles.person} {...(isCalled ? { 'aria-current': 'true' as const } : {})}>
            <span className={styles.name}>
              {name}
              {votes ? null : (
                <span className={`${type.typeCaption} ${styles.muted}`}>
                  {' '}
                  (<Locale.NoVoteHere />)
                </span>
              )}
            </span>
            {status === 'waiting' ? null : (
              <span className={`${type.typeCaption} ${styles.status}`}>
                <StatusGlyph status={THERE.has(status) ? 'success' : 'info'} /> {ROLL[status]}
              </span>
            )}
          </li>
        ))}
      </ul>
      {quorum ? <Quorum quorum={quorum} /> : null}
    </>
  )
}

function Section({ screen: { section, items } }: { screen: Screen }) {
  const own = items.filter((item) => item.section === section)
  return (
    <>
      <Say size="xl">{section}</Say>
      <Items items={own} sections={false} />
    </>
  )
}

const STILL = '(prefers-reduced-motion: reduce)'
const onStill = (change: () => void) => {
  const still = matchMedia(STILL)
  still.addEventListener('change', change)
  return () => still.removeEventListener('change', change)
}

/** One photo at a time, as large as there is room for: the one the secretary has turned to, or each in turn. On somebody's own page they turn it themselves. */
const TURNS_MS = 10_000
function Photos({ photos, photo, listed }: ItsPhotos) {
  const toHref = useHref()
  const [turned, setTurned] = useState(0)
  const isStill = useSyncExternalStore(onStill, () => matchMedia(STILL).matches, () => true)
  const isTheirs = photo === null && photos.length > 1
  const turns = isTheirs && !listed && !isStill
  useEffect(() => {
    if (!turns) return
    const timer = setInterval(() => setTurned((now) => now + 1), TURNS_MS)
    return () => clearInterval(timer)
  }, [turns])
  const at = Math.min(photo ?? turned % photos.length, photos.length - 1)
  const { id, alt, caption, width, height } = photos[at]
  return (
    <figure className={styles.photo}>
      {/* It is kept by this service, at the size it is shown in. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={toHref(`/files/${id}`)} alt={alt ?? caption ?? ''} width={width} height={height} />
      {caption || photos.length > 1 ? (
        <figcaption className={`${type.typeCaption} ${styles.muted}`}>
          {caption} {photos.length > 1 ? <Locale.PageOf page={at + 1} pages={photos.length} /> : null}
        </figcaption>
      ) : null}
      {isTheirs && listed ? (
        <div>
          <Button size="sm" variant="outline" onClick={() => setTurned(at + 1)}>
            <Locale.NextPhoto />
          </Button>
        </div>
      ) : null}
    </figure>
  )
}

const PageOf = ({ page, pages }: { page: number; pages: number }) =>
  pages > 1 ? (
    <p className={`${type.typeCaption} ${styles.muted}`}>
      <Locale.PageOf page={page + 1} pages={pages} />
    </p>
  ) : null

function Minutes({ up }: { up: NonNullable<Screen['up']> }) {
  const { page, pages } = pagesOf(up)
  const lines = minutesPages(up)[page ?? 0]
  return (
    <>
      <Say size="m">{up.item.title}</Say>
      {up.item.outcome === 'adopted' ? (
        <p className={`${type.typeSubhead} ${styles.with}`}>
          <StatusGlyph status="success" /> {takenIn(up.corrections).length > 0 ? <Locale.ResultApprovedCorrected /> : <LocalePages.ResultApproved />}
        </p>
      ) : null}
      <p className={`${type.typeEyebrow} ${styles.muted}`}>
        <Locale.DecidedLastTime />
      </p>
      {lines.length === 0 ? (
        <Lead>
          <Locale.NothingDecidedLastTime />
        </Lead>
      ) : (
        <ul className={`${type.typeLead} ${styles.decided}`}>
          {lines.map((line, nth) =>
            'decided' in line ? (
              <li key={nth}>{line.decided}</li>
            ) : (
              <li key={nth} className={line.about === null ? undefined : styles.correction}>
                <Badge status="info">
                  <Locale.Correction />
                </Badge>{' '}
                {line.correction}
              </li>
            )
          )}
        </ul>
      )}
      <PageOf page={page ?? 0} pages={pages} />
    </>
  )
}

/** Words with what goes and what comes in them, as large as there is room for: they are what is decided. */
const Changed = ({ rows, size = largeForChange([{ rows }]) }: { rows: readonly TextDiffRow[]; size?: Large }) => (
  <div className={styles.changed} data-size={size}>
    <TextDiff rows={rows} deletedLabel={<Locale.Deleted />} insertedLabel={<Locale.Inserted />} />
  </div>
)

/** What became of something that is up, once it is dealt with. */
const Became = ({ item }: { item: ShownItem }) =>
  item.outcome ? (
    <p className={`${type.typeSubhead} ${styles.with}`}>
      <StatusGlyph status={glyphOf(item)} /> {outcomeOf(item)}
    </p>
  ) : null

const Where = ({ item: { number, section } }: { item: ShownItem }) =>
  number === null ? null : (
    <Over>
      {number}
      {section ? ` · ${section}` : null}
    </Over>
  )

interface UpNow {
  screen: Screen
  up: NonNullable<Screen['up']>
  /** The page has a link to all of it. */
  listed: boolean
}

/** The words of some texts that change, each under what it is called. */
const Texts = ({ texts, size = largeForChange(texts), children }: { texts: readonly Passage[]; size?: Large; /** Said after what the first is called. */ children?: ReactNode }) =>
  texts.map(({ title, rows }, nth) => (
    <Fragment key={nth}>
      <p className={`${type.typeEyebrow} ${styles.muted}`}>
        {title}
        {nth === 0 ? children : null}
      </p>
      <Changed rows={rows} size={size} />
    </Fragment>
  ))

/** More than this are not all there: the last line says how many there are besides. */
const MOST_TITLES = 8
/** Which texts a long change is about. */
function Touches({ change }: { change: readonly Passage[] }) {
  const said = change.length > MOST_TITLES ? change.slice(0, MOST_TITLES - 1) : change
  const isFew = change.length <= 4
  return (
    <div className={styles.group}>
      <p className={`${type.typeEyebrow} ${styles.muted}`}>
        <Locale.Touches />
      </p>
      <ul className={`${isFew ? type.typeLead : type.typeBodyUi} ${styles.items}`} data-crowd={isFew ? 'some' : 'many'}>
        {said.map(({ title }, nth) => (
          <li key={nth} className={styles.item}>
            {title}
          </li>
        ))}
        {said.length < change.length ? (
          <li className={`${styles.item} ${styles.muted}`}>
            <Locale.TouchesMore count={change.length - said.length} />
          </li>
        ) : null}
      </ul>
    </div>
  )
}

/**
 * A change to the documents. A short one is there with every word that goes and
 * comes, for as long as it is before the meeting. Of a long one the screen has
 * what it is about and where to read it, and a page of it once the secretary
 * turns to one. On somebody's own page, which they can scroll, all of it is
 * there. `motion` once somebody moved it.
 */
function Change({ screen: { meeting, address, ballot }, up, motion, listed }: UpNow & { motion?: ShownMotion }) {
  const { item, change, isAsSent, takesEffect } = up
  const { page, pages } = pagesOf(up)
  // What one is called says it all, where it is voted on as such. Any other motion is what it reads as.
  const reads = motion?.reads ?? (item.kind === 'amendment' ? null : up.reads)
  const said = reads ? <MotionWords pieces={reads} /> : item.title
  const isVoting = motion?.state === 'voting'
  const short = change?.length ? atOnce(change) : null
  const isBesideWords = !listed && (short !== null || page !== null)
  const comes = motion ? isVoting ? <Voting motion={motion} ballot={ballot} address={address} isBesideWords={isBesideWords} /> : <Stands motion={motion} /> : <Became item={item} />
  const where = motion ? null : <Where item={item} />
  if (!change?.length)
    return (
      <>
        {where}
        <Say size="l">{said}</Say>
        <Lead>
          <Locale.ChangeNotReached />
        </Lead>
        {comes}
      </>
    )

  const texts = short ?? (listed ? change : page === null ? null : [changePages(change)[page]])
  // Where that keeps it from being voted on, it says so itself.
  const isOtherwise = up.isOtherwise && !motion?.notSent
  const whole = (
    <p className={texts ? `${type.typeBodyUi} ${styles.muted}` : type.typeSubhead}>
      {takesEffect ? `${takesEffect} ` : null}
      {isAsSent ? <>{texts ? <Locale.AsSent /> : <Locale.AsSentWhole />} </> : isOtherwise ? <><Locale.NotSentChanged /> </> : null}
      {listed ? (
        <TextLink render={<Link href={`/${meeting}/items/${item.id}`} />}>
          <Locale.ReadWhole />
        </TextLink>
      ) : (
        <Locale.ReadWholeAt address={address} what={item.title} />
      )}
    </p>
  )
  const isByName = Boolean(isVoting && motion.roll)
  const words = texts ? (
    <div className={styles.group}>
      <Texts texts={texts} size={largeForChange(texts, { isByName })}>
        {short || listed || page === null ? null : (
          <>
            {' '}
            · <Locale.PageOf page={page + 1} pages={pages} />
          </>
        )}
      </Texts>
      {/* As the names are called there is no room for it beside them: it was there until then. */}
      {isByName && !listed ? null : whole}
    </div>
  ) : undefined
  if (motion && isVoting && motion.roll) return <ByName motion={motion} roll={motion.roll} words={words} listed={listed} />
  return (
    <>
      {where}
      <Say size={words ? 's' : (reads ? textOf(reads) : item.title).length <= 170 ? 'l' : 'm'} isLine={words !== undefined}>
        {said}
      </Say>
      {words ?? (
        <>
          <Touches change={change} />
          {whole}
        </>
      )}
      {comes}
    </>
  )
}

/** What a motion to change the words of another makes of them, on a page where it is not as large as on the screen. */
export const AmendedWords = ({ words }: { words: NonNullable<ShownMotion['words']> }) => (
  <div className={styles.diff}>
    <TextDiff rows={amendedRows(words, { isWhole: true })} deletedLabel={<Locale.Deleted />} insertedLabel={<Locale.Inserted />} />
  </div>
)

/** What a change to the documents does, on a page where it is not what is up: the words of a short one, and what a long one is about. */
export function ChangedWords({ screen: { meeting, pile }, up: { change, item, takesEffect, isOtherwise } }: { screen: Screen; up: NonNullable<Screen['up']> }) {
  const short = change?.length ? atOnce(change) : null
  return (
    <div className={styles.screen}>
      <div className={styles.group}>
        {short ? <Texts texts={short} size="s" /> : change?.length ? <Touches change={change} /> : null}
        {isOtherwise && !pile.some(({ notSent }) => notSent) ? (
          <p className={`${type.typeBodyUi} ${styles.with}`}>
            <StatusGlyph status="info" /> <Locale.NotSentChanged />
          </p>
        ) : null}
        <p className={type.typeBodyUi}>
          {takesEffect ? `${takesEffect} ` : null}
          <TextLink render={<Link href={`/${meeting}/items/${item.id}`} target="_blank" />}>
            <Locale.ReadWhole />
          </TextLink>
        </p>
      </div>
    </div>
  )
}

/** Something on the agenda before anybody has moved anything about it, and once it is dealt with. */
function Item({ screen, up, listed }: UpNow) {
  const { item, reads, since, photos } = up
  if (item.kind === 'minutes') return <Minutes up={up} />
  if (up.isChange) return <Change screen={screen} up={up} listed={listed} />
  if (screen.election) return <Election election={screen.election} ballot={screen.ballot} address={screen.address} section={<Where item={item} />} />
  const isReport = item.kind === 'report'
  const words = reads && !up.words && textOf(reads)
  return (
    <Halves photos={photos} photo={up.photo} listed={listed}>
      <Where item={item} />
      <Say size={largeFor(item.title.length)}>{item.title}</Say>
      {isReport && item.by ? <Lead>{item.by}</Lead> : null}
      {up.isAtOnce ? null : reads && words ? (
        <p className={words.length <= 260 ? type.typeLead : type.typeBodyUi}>
          <MotionWords pieces={reads} />
        </p>
      ) : null}
      {since ? <Lead muted>{since}</Lead> : null}
      {up.words ? <Changed rows={amendedRows(up.words, { isWhole: listed })} /> : null}
      {up.isAtOnce && item.outcome === null ? <Lead>{HOW.consent}</Lead> : null}
      {up.apart ? (
        <p className={`${type.typeLead} ${styles.with}`}>
          <StatusGlyph status="info" /> {up.apart}
        </p>
      ) : null}
      <Work work={up.work} beside={linesBesideWork(up)} />
      <Became item={item} />
      {item.documents + item.photos > 0 ? (
        <p className={type.typeSubhead}>
          <Beside {...item} />
        </p>
      ) : null}
    </Halves>
  )
}

/** What committees are to do, each under its name; or how what one is to do stands. */
function Work({ work, beside }: Pick<NonNullable<Screen['up']>, 'work'> & { /** How many lines there are besides. */ beside: number }) {
  const crowd = crowdOfWork(work, beside)
  return work.map(({ committee, tasks }, nth) => (
    <div key={nth} className={styles.group}>
      {committee ? <p className={`${type.typeEyebrow} ${styles.muted}`}>{committee}</p> : null}
      <ul className={`${crowd === 'few' || crowd === 'some' ? type.typeLead : type.typeBodyUi} ${styles.items}`} data-crowd={crowd}>
        {tasks.map((task, at) => (
          <li key={at} className={styles.item}>
            {task}
          </li>
        ))}
      </ul>
    </div>
  ))
}

type ItsPhotos = Pick<NonNullable<Screen['up']>, 'photos' | 'photo'> & { listed: boolean }
/** Photos beside what is said, where there are any. */
function Halves({ children, ...its }: ItsPhotos & { children: ReactNode }) {
  if (its.photos.length === 0) return <>{children}</>
  return (
    <div className={styles.halves}>
      <div className={styles.group}>{children}</div>
      <Photos {...its} />
    </div>
  )
}

/** What was said for a blank, in the order it is voted on: the first that nobody voted down is voted on now. */
function Blank({ blank: { name, said } }: { blank: NonNullable<ShownMotion['blank']> }) {
  const now = said.findIndex(({ isLost }) => !isLost)
  const what = name.charAt(0).toLocaleUpperCase() + name.slice(1)
  return (
    <div className={styles.group}>
      <p className={type.typeItemhead}>
        <Locale.BlankAsks what={what} />
      </p>
      {said.length === 0 ? null : (
        <ol className={`${type.typeLead} ${styles.said}`}>
          {said.map(({ says, by, isLost }, nth) => (
            <li key={nth} data-now={nth === now || undefined} data-lost={isLost || undefined}>
              <span className={styles.what}>{says}</span>
              {by || isLost ? (
                <span className={`${type.typeCaption} ${styles.muted}`}>
                  {' '}
                  {by}
                  {by && isLost ? ' · ' : null}
                  {isLost ? <Locale.BlankLost /> : null}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {said.length > 1 ? (
        <p className={`${type.typeCaption} ${styles.muted}`}>
          <Locale.BlankVotes />
        </p>
      ) : null}
    </div>
  )
}

const Count = ({ count, children }: { count: NonNullable<ShownMotion['count']>; children?: ReactNode }) => (
  <div className={styles.tally}>
    <MotionTally threshold={children}>
      <MotionTallyRow label={<Locale.VotesFor />} count={count.for} />
      <MotionTallyRow label={<Locale.VotesAgainst />} count={count.against} />
      {count.abstained ? <MotionTallyRow label={<Locale.VotesAbstained />} count={count.abstained} /> : null}
    </MotionTally>
  </div>
)

/** What is before the meeting: the words, and what comes of it next. */
function Moved({ screen, listed }: { screen: Screen; listed: boolean }) {
  const { pile, up, ballot, address } = screen
  const motion = pile.at(-1)!
  const under = pile.at(-2)
  // What is still open in it comes first: until then nobody can say what it changes.
  if (motion.isChange && up?.isChange && !(motion.blank && motion.state !== 'voting')) return <Change screen={screen} up={up} motion={motion} listed={listed} />
  const isVoting = motion.state === 'voting'
  // Of a motion to change another, it is the words that everybody decides on, and who moved it is a line over them.
  const changed = motion.kind === 'amend' && motion.words ? <Changed rows={amendedRows(motion.words, { isWhole: listed })} /> : undefined
  if (isVoting && motion.roll) return <ByName motion={motion} roll={motion.roll} words={changed} listed={listed} />
  if (changed)
    return (
      <>
        {under ? <Over>{under.title ?? textOf(under.reads)}</Over> : null}
        <Say size="s">
          <MotionWords pieces={motion.reads} />
        </Say>
        {changed}
        {isVoting ? <Voting motion={motion} ballot={ballot} address={address} isBesideWords={!listed} /> : <Stands motion={motion} />}
      </>
    )
  const words = textOf(motion.reads)
  const what = motion.kind === 'main' ? (saysMore(motion.title, words) ? motion.title : null) : KIND[motion.kind]
  const letters = words.length + (motion.words ? motion.words.after.length : 0) + (motion.blank ? 120 : 0) + (motion.says?.length ?? 0)
  return (
    <Halves photos={up?.photos ?? []} photo={up?.photo ?? null} listed={listed}>
      {what ? (
        <Over>
          {what}
          {/* What it is about has its name in the sentence, where that has one for it. */}
          {under && saysMore(under.title ?? textOf(under.reads), words) ? ` · ${under.title ?? textOf(under.reads)}` : null}
        </Over>
      ) : null}
      <Say size={largeFor(letters)}>
        <MotionWords pieces={motion.reads} />
      </Say>
      {motion.says ? <Lead>{motion.says}</Lead> : null}
      {motion.words ? <AmendedWords words={motion.words} /> : null}
      {motion.blank && !isVoting ? <Blank blank={motion.blank} /> : null}
      {isVoting ? <Voting motion={motion} ballot={ballot} address={address} /> : <Stands motion={motion} />}
    </Halves>
  )
}

/** A vote by name: who is called now, and beside that what everybody before them said, or the words that change, where it is about those. On somebody's own page there is room for both. */
function ByName({ motion, roll, words, listed }: { motion: ShownMotion; roll: NonNullable<ShownMotion['roll']>; words?: ReactNode; listed: boolean }) {
  const { method, count } = motion
  const { names, page, pages } = namesAt(roll.answers, roll.answers.findIndex(({ answer }) => answer === null), NAMES.vote)
  const called = roll.calling === null ? undefined : names.find(({ answer }) => answer === null)
  return (
    <>
      <Say size={isLongByName(textOf(motion.reads)) ? 'text' : 's'}>
        <MotionWords pieces={motion.reads} />
      </Say>
      <div className={`${styles.halves} ${styles.names}`}>
        <div className={styles.vote}>
          <VoteNow />
          {roll.calling ? (
            <Say size={largeFor(roll.calling.length * 3)} as="p">
              {roll.calling}
            </Say>
          ) : null}
          {/* The last has answered: nobody is asked any more. */}
          {method && roll.calling !== null ? <Lead>{HOW[method]}</Lead> : null}
          {count ? (
            <Count count={count}>
              {words && !listed ? (
                needsAlone(motion)
              ) : (
                <>
                  {takesInWords(motion)} {needsInWords(motion)}
                </>
              )}
            </Count>
          ) : null}
          <NotYet unmet={motion.unmet} />
        </div>
        <div className={styles.group}>
          {words}
          {words && !listed ? null : (
            <>
              <ul className={`${type.typeLead} ${styles.people} ${styles.answers}`} data-crowd={crowdOf(names.length)}>
                {names.map((one, nth) => (
                  <li key={nth} className={styles.person} {...(one === called ? { 'aria-current': 'true' as const } : {})}>
                    <span className={styles.name}>{one.name}</span>
                    {one.answer ? <strong>{ANSWER[one.answer]}</strong> : null}
                  </li>
                ))}
              </ul>
              <PageOf page={page} pages={pages} />
            </>
          )}
        </div>
      </div>
    </>
  )
}
const VoteNow = () => (
  <p className={`${type.typeKicker} ${styles.with}`}>
    <StatusGlyph status="info" /> <Locale.VoteNow />
  </p>
)

/** Why nobody votes on it today, before anybody does. */
const NotToday = ({ why }: { why: NotSent }) => (
  <div className={`${type.typeSubhead} ${styles.facts}`}>
    <p className={styles.with}>
      <StatusGlyph status="warning" /> <Locale.NotToday />
    </p>
    <p>{NOT_SENT[why]}</p>
  </div>
)

/** What the documents ask besides that isn't so yet: before anybody votes, as it does nothing then. */
export const NotYet = ({ unmet }: Pick<ShownMotion, 'unmet'>) =>
  unmet.length === 0 ? null : (
    <div className={`${type.typeSubhead} ${styles.facts}`}>
      <p className={styles.with}>
        <StatusGlyph status="warning" /> <Locale.NotYet />
      </p>
      <p>{unmet.join(' ')}</p>
    </div>
  )

function Stands({ motion }: { motion: ShownMotion }) {
  if (motion.notSent) return <NotToday why={motion.notSent} />
  return (
    <div className={`${type.typeSubhead} ${styles.facts}`}>
      {motion.second === 'waits' ? (
        <p className={styles.with}>
          <StatusGlyph status="info" /> <Locale.NeedsSecond />
        </p>
      ) : motion.second === 'seconded' ? (
        <p className={styles.with}>
          <StatusGlyph status="success" /> <Locale.Seconded />
        </p>
      ) : null}
      {motion.blank ? null : <p>{takesInWords(motion)}</p>}
      {motion.advised ? <p>{motion.advised}</p> : null}
      {motion.isAsSent ? (
        <p>
          <Locale.AsSent />
        </p>
      ) : null}
      {motion.letThrough ? (
        <p>
          <Locale.LetThrough why={motion.letThrough} />
        </p>
      ) : null}
      {motion.isClosed ? (
        <p>
          <Locale.DiscussionOver />
        </p>
      ) : null}
    </div>
  )
}

/** How they vote, and what it takes. On the screen the words that change have the room, so there it is only how many votes that is: what our documents ask was there until then. */
function Voting({ motion, ballot, address, isBesideWords = false }: { motion: ShownMotion; isBesideWords?: boolean } & Pick<Screen, 'ballot' | 'address'>) {
  const { method } = motion
  if (method === 'ballot' && ballot)
    return (
      <ByBallot ballot={ballot} address={address}>
        <p className={type.typeSubhead}>{takesInWords(motion)}</p>
        <NotYet unmet={motion.unmet} />
      </ByBallot>
    )
  return (
    <div className={styles.vote}>
      <VoteNow />
      {method ? <Lead>{HOW[method]}</Lead> : null}
      {method === 'consent' ? null : (
        <p className={type.typeSubhead}>
          {isBesideWords ? (
            needsAlone(motion)
          ) : (
            <>
              {takesInWords(motion)} {needsInWords(motion)}
            </>
          )}
        </p>
      )}
      <NotYet unmet={motion.unmet} />
      {motion.advised ? <p className={type.typeSubhead}>{motion.advised}</p> : null}
      {motion.isAsSent ? (
        <p className={type.typeSubhead}>
          <Locale.AsSent />
        </p>
      ) : null}
    </div>
  )
}

function Result({ motion, up }: { motion: ShownMotion; up: Screen['up'] }) {
  const isYes = motion.outcome === 'adopted'
  const means = meansOf(motion)
  const words = textOf(motion.reads)
  const changed = motion.isChange && up?.change?.length ? atOnceWithCount(up.change) : null
  return (
    <div className={styles.middle}>
      <div className={styles.mark}>
        <StatusGlyph status={isYes ? 'success' : 'info'} />
      </div>
      <Say size="xl">{resultOf(motion)}</Say>
      {means ? <p className={type.typeH2}>{means}</p> : null}
      <p className={words.length <= 260 ? type.typeLead : type.typeBodyUi}>
        <MotionWords pieces={motion.reads} />
      </p>
      {changed ? (
        <div className={styles.group}>
          <Texts texts={changed} size="m" />
        </div>
      ) : null}
      {motion.unmet.length > 0 ? <Lead>{motion.unmet.join(' ')}</Lead> : null}
      {motion.ruling ? <Lead>{motion.ruling}</Lead> : motion.why && motion.why !== 'no-second' ? <Lead>{BECAUSE[motion.why]}</Lead> : null}
      {motion.count ? <Count count={motion.count}>{takesInWords(motion)}</Count> : null}
    </div>
  )
}

function Break({ until, timeZone }: { until: string | null; timeZone: string }) {
  return (
    <div className={styles.middle}>
      <Say size="xl">
        <Locale.Recess />
      </Say>
      <p className={type.typeH2}>{until ? <Locale.RecessUntil time={timeIn(until, timeZone)} /> : <Locale.RecessOpen />}</p>
    </div>
  )
}

function Next({ screen: { next, timeZone } }: { screen: Screen }) {
  return (
    <>
      <Say size="l">
        <Locale.NextMeeting />
      </Say>
      {next ? (
        <>
          <p className={type.typeH2}>
            <Locale.NextAt at={timeIn(next.startsAt, timeZone)} />
          </p>
          {next.place ? <Lead>{next.place}</Lead> : null}
          <Lead>
            <Locale.NextAsks />
          </Lead>
        </>
      ) : (
        <Lead>
          <Locale.NextNotScheduled />
        </Lead>
      )}
    </>
  )
}

function Ends({ screen: { state, adjournedAt, next, timeZone } }: { screen: Screen }) {
  const isOver = state === 'adjourned'
  return (
    <div className={styles.middle}>
      <Say size="xl">{isOver ? <Locale.Adjourned /> : <Locale.AnythingElse />}</Say>
      {isOver && adjournedAt ? (
        <Lead>
          <Locale.AdjournedAt time={timeIn(adjournedAt, timeZone)} />
        </Lead>
      ) : null}
      {next ? (
        <Lead>
          <Locale.NextMeeting />: <Locale.NextAt at={timeIn(next.startsAt, timeZone)} />
          {next.place ? `, ${next.place}` : null}
        </Lead>
      ) : null}
    </div>
  )
}

const now = (screen: Screen, { listed, organization, follow }: { listed: boolean; organization?: ReactNode; follow?: FollowAt }): ReactNode => {
  const { over, step, up, pile, state } = screen
  if (state === 'adjourned') return <Ends screen={screen} />
  if (over?.what === 'recess') return <Break until={over.until} timeZone={screen.timeZone} />
  if (over?.what === 'result') return <Result motion={over.motion} up={up} />
  if (over?.what === 'elected') return <ElectedNow result={over} />
  if (pile.length > 0) return <Moved screen={screen} listed={listed} />
  if (up) return <Item screen={screen} up={up} listed={listed} />
  switch (step) {
    case 'order':
      return <Order />
    case 'agenda':
      return <Agenda screen={screen} listed={listed} />
    case 'roll':
      return <Roll screen={screen} listed={listed} />
    case 'next':
      return <Next screen={screen} />
    case 'adjourn':
    case 'closed':
      return <Ends screen={screen} />
    default:
      return step?.startsWith('section:') ? <Section screen={screen} /> : <Welcome screen={screen} organization={organization} follow={follow} />
  }
}

/** Whether the name of the meeting, and who has raised a hand, are around it: not where there is one thing alone to look at. */
const isPlain = ({ step, state, over }: Screen) => state === 'adjourned' || over !== null || step === null || step === 'welcome'

/** Everything that is on it. In the room it fills the window; on a page it is as high as what it says. */
export function Shown({ screen, inRoom = false, listed = false, organization, follow }: { screen: Screen; inRoom?: boolean; /** The page has the agenda under it, with links to what is attached. */ listed?: boolean; /** Whose meeting it is, over the welcome. */ organization?: ReactNode; /** Where to follow it, under that. */ follow?: FollowAt }) {
  const { name, quorum, hands, step } = screen
  const plain = isPlain(screen)
  return (
    <div className={styles.screen} data-in-room={inRoom || undefined}>
      {inRoom && !plain ? (
        <div className={`${type.typeSubhead} ${styles.top}`}>
          <p>{name}</p>
          {quorum && quorum.enough !== null && step !== 'roll' ? (
            <p className={styles.with}>
              <StatusGlyph status={quorum.enough ? 'success' : 'warning'} /> {quorum.outOfReach ? <LocalePages.NeverTitle /> : <Locale.QuorumOf present={quorum.present} needed={quorum.needed} />}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className={styles.main}>{now(screen, { listed, organization, follow })}</div>
      {!plain && hands.length > 0 ? (
        <p className={`${type.typeSubhead} ${styles.foot}`}>
          <Icon name="person" /> <Locale.HandsUp />{' '}
          <span>
            {hands.map((hand, nth) => (
              <Fragment key={nth}>
                {nth > 0 ? ', ' : null}
                {hand.name}
                {hand.kind === 'motion' ? (
                  <>
                    {' '}
                    (<Locale.HasMotion />)
                  </>
                ) : null}
              </Fragment>
            ))}
          </span>
        </p>
      ) : null}
    </div>
  )
}
