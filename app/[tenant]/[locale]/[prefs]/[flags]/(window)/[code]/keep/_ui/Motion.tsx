import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Alert } from '@fairgarden/design/feedback/alert'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Upload } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/_files/Upload'
import { destinationOf } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/_files/send'
import { MotionBox } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionBox'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import { wordsOfPicking } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_ballot/words'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { decidesAmendments } from '@fairgarden/meetings/lib/amendments'
import { sentFromHome } from '@fairgarden/meetings/lib/ballots/absentee'
import { openBlanks } from '@fairgarden/meetings/lib/blanks'
import { href } from '@fairgarden/meetings/lib/href'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { Link } from '@fairgarden/meetings/lib/link'
import { countedAt, rollSeen, takesNow } from '@fairgarden/meetings/lib/live/comes'
import { saidFor } from '@fairgarden/meetings/lib/live/deeds'
import { lacksOf } from '@fairgarden/meetings/lib/live/doing'
import { answersTo, countOf, isMain, isSmall, isTold, rollOf, takesOf, topOf, wantsSecond, type HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { itemToAsk } from '@fairgarden/meetings/lib/live/purpose'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { saysMore, textOf } from '@fairgarden/meetings/lib/live/screen-pages'
import type { ShownMotion } from '@fairgarden/meetings/lib/live/screen-shape'
import type { WhatItTakes } from '@fairgarden/meetings/lib/live/rules'
import type { HeldTo } from '@fairgarden/meetings/lib/matters'
import { usualMethod, type Method } from '@fairgarden/meetings/lib/order/votes'
import { sentenceOf, startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import type { NotSent } from '@fairgarden/meetings/lib/live/kinds'
import { isOfBylaws, tiesOf } from '@fairgarden/meetings/lib/decisions/ties'
import { canStillChange } from '@fairgarden/meetings/lib/sent'
import { asDate } from '@fairgarden/meetings/lib/times'
import { NOT_SENT } from '../../../_live/why'
import { bookName, KIND, METHOD, needsInWords, takesInWords } from '../../../_live/words'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { Untold } from './Untold'
import { AllMembers } from './AllMembers'
import { AmendedWords } from '../../../_live/Shown'
import { BlankAsked } from './BlankAsked'
import { ChangeNow } from './Change'
import { Changes } from './Changes'
import { ReportsWhen } from './Committee'
import { Head } from './Head'
import { Answers, Do, Press } from '../../../_live/Keeping'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { knownHere, moversHere, type Kept } from './kept'
import { Moves } from './Moves'
import { DoesItBelong } from './Purpose'
import { Turn } from './Turn'
import { Unopened } from './Undecided'
import { Comes, CountedVote } from './Vote'
import styles from './keep.module.css'

/** What the two ways a vote can go are called: a ruling stands or not, and something is taken up or not. */
const waysOf = ({ takes, unmet }: Pick<ShownMotion, 'takes' | 'unmet'>): [ReactNode, ReactNode] => {
  if (takes === 'ruling-stands') return [<Locale.RulingStands key="y" />, <Locale.RulingFalls key="n" />]
  if (takes === 'considered') return [<Locale.TakeItUp key="y" />, <Locale.NotTakeItUp key="n" />]
  if (takes === 'unless-set-aside') return [<Locale.ToAgenda key="y" />, <Locale.NotToAgenda key="n" />]
  return [unmet.length > 0 ? <Locale.HasTheVotes key="y" /> : <Locale.Adopted key="y" />, <Locale.NotAdopted key="n" />]
}

const ALOUD: Record<Method, ReactNode> = {
  consent: <Locale.SayConsent />,
  voice: <Locale.SayVoice />,
  hands: <Locale.SayHands />,
  standing: <Locale.SayStanding />,
  counted: <Locale.SayCounted />,
  'roll-call': <Locale.SayRoll />,
  ballot: null,
}

/** The names of whoever is there, for a box that asks for one. */
export const MoverField = ({ kept, label, was }: { kept: Kept; label?: ReactNode; was?: string }) => <NameHere kept={kept} name="mover" label={label ?? <Locale.FromWhom />} optional was={was} />

/** Somebody at the meeting, by their name. `isAnybody` for a box where whoever is not there can be meant as well. */
export async function NameHere({ kept, name, label, was, optional = false, isAnybody = false }: { kept: Kept; name: string; label: ReactNode; was?: string; optional?: boolean; isAnybody?: boolean }) {
  return (
    <NameField
      name={name}
      label={label}
      optional={optional}
      names={isAnybody ? kept.held.attendees.flatMap((one) => (one.name ? [one.name] : [])) : moversHere(kept)}
      defaultValue={was}
      words={await wordsOfPicking()}
    />
  )
}

/** What the committee says of a motion that it was sent, for the chair to say before the vote: as it is on the screen. */
export const Advised = ({ shown }: { shown: ShownMotion | undefined }) => (shown?.advised ? <p>{shown.advised}</p> : null)

/** What is before the meeting now, and everything that can be done with it. */
export async function MotionNow({ kept }: { kept: Kept }) {
  const { held, screen } = kept
  const motion = topOf(held.motions)!
  const shown = screen.pile.at(-1)!
  const under = screen.pile.slice(0, -1).reverse()
  const isVoting = motion.state === 'voting'
  const its = held.items.find(({ id }) => motion.isItems && id === motion.item)
  return (
    <>
      <Head over={shown.kind !== 'main' ? KIND[shown.kind] : saysMore(shown.title, textOf(shown.reads)) ? shown.title : undefined} title={<MotionWords pieces={shown.reads} />}>
        <span className={styles.muted}>
          <Locale.InTheBook name={await bookName(shown.kind)} />
        </span>
      </Head>
      {shown.says ? <p>{shown.says}</p> : null}
      <Advised shown={shown} />
      {shown.words ? <AmendedWords words={shown.words} /> : null}
      <ReportsWhen kept={kept} motion={motion} />
      {its && shown.isChange ? <ChangeNow kept={kept} item={its} /> : null}
      {motion.kind === 'adjourn' ? <Unopened kept={kept} /> : null}
      {shown.kind === 'amend' ? null : <Turn kept={kept} />}
      {isVoting ? <Voting kept={kept} motion={motion} shown={shown} /> : <Pending kept={kept} motion={motion} shown={shown} />}
      {under.length > 0 ? (
        <Section title={<Locale.UnderIt />}>
          <Note>
            <Locale.UnderItNote />
          </Note>
          <ul>
            {under.map((one) => (
              <li key={one.id}>
                <MotionWords pieces={one.reads} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {isVoting ? null : <Moves kept={kept} />}
    </>
  )
}

async function Pending({ kept, motion, shown }: { kept: Kept; motion: HeldMotion; shown: ShownMotion }) {
  const { held } = kept
  const { id } = motion
  if (shown.takes === 'chair') return <ChairDecides motion={motion} />
  if (shown.takes === 'demand')
    return (
      <Do does="decide" about={{ motion: id }}>
        <Stack row>
          <Answers name="adopted" value="yes" solid size="lg">
            <Locale.Granted />
          </Answers>
        </Stack>
      </Do>
    )
  const asked = itemToAsk(held, motion)
  if (asked) return <DoesItBelong kept={kept} item={asked} />
  if (shown.notSent) return <NotToday kept={kept} motion={motion} why={shown.notSent} />
  const waits = wantsSecond(motion, isSmall(held))
  const lacks = lacksOf(motion, held)
  const [blank] = motion.filled ? openBlanks(motion.filled) : []
  const its = motion.isItems && isMain(motion.kind) ? held.items.find(({ id }) => id === motion.item) : undefined
  const takes = lacks || waits ? undefined : await takesNow(kept.here.site, held, motion)
  return (
    <>
      <WithGlyph status={waits ? 'info' : 'success'}>
        {waits ? <LocaleLive.NeedsSecond /> : motion.seconded ? <><LocaleLive.Seconded />.</> : <Locale.NoSecondNeeded />} {takesInWords({ ...shown, needs: takes?.needs })}
      </WithGlyph>
      {shown.letThrough ? (
        <Note>
          <LocaleLive.LetThrough why={shown.letThrough} />
        </Note>
      ) : null}
      {waits ? (
        <Stack row>
          <Press does="second" about={{ motion: id }} variant="solid" size="lg">
            <Locale.Seconded />
          </Press>
          <Press does="no-second" about={{ motion: id }} size="lg">
            <Locale.NoSecond />
          </Press>
        </Stack>
      ) : null}
      {lacks === 'open-blanks' && blank ? (
        <BlankNow kept={kept} motion={motion} name={blank.name} />
      ) : lacks === 'needs-words' ? (
        <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.NeedsWordsFirst />} role="note" />
      ) : lacks === 'needs-document' ? (
        <NeedsDocument kept={kept} motion={motion} />
      ) : lacks === 'needs-committee' ? (
        <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.NeedsCommitteeFirst />} role="note" />
      ) : waits ? null : (
        <PutToVote kept={kept} motion={motion} takes={takes} />
      )}
      {its ? <Changes kept={kept} item={its} /> : null}
      <Folded name={motion.recommends ? <Locale.ChangeMover /> : lacks === 'needs-words' ? <Locale.WriteWords /> : <Locale.ChangeWords />} isOpen={lacks === 'needs-words'}>
        <Words kept={kept} motion={motion} />
      </Folded>
      <Stack row>
        <Press does="withdraw" about={{ motion: id }}>
          <Locale.Withdrawn />
        </Press>
        {mayTouchBylaws(kept, motion) ? (
          <Press does="bylaws" about={{ motion: id, is: 'yes' }}>
            <Locale.ChangesBylaws />
          </Press>
        ) : null}
      </Stack>
    </>
  )
}

/** Whether nobody can tell but whoever hears it: a change to the documents says itself what it is, and what comes from a template that does. */
const mayTouchBylaws = ({ held }: Kept, motion: HeldMotion): boolean =>
  isMain(motion.kind) && !motion.recommends && motion.kind !== 'discharge-committee' && !motion.bylaws && motion.template === null && (motion.words !== null || motion.filled !== null) && !held.items.some(({ id, kind }) => motion.isItems && id === motion.item && kind !== 'motion')

/** Everybody has to have had these very words before anybody votes on them, and had not: it is for the next meeting, where the chair does not say otherwise. */
async function NotToday({ kept, motion, why }: { kept: Kept; motion: HeldMotion; why: NotSent }) {
  const about = { motion: motion.id }
  const item = motion.isItems ? kept.held.items.find(({ id }) => id === motion.item) : undefined
  const draft = item?.draft
  const can = why === 'changed' && draft ? await canStillChange(kept.here.site, draft) : 'ruled'
  return (
    <>
      <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<LocaleLive.NotToday />} role="note">
        {NOT_SENT[why]} {can === 'as-sent' ? <Locale.VotedAsSent /> : null} <Locale.BringNextNote />
      </Alert>
      <Stack row>
        <Press does="bring-next" about={about} variant="solid" size="lg">
          <Locale.BringNext />
        </Press>
        {motion.bylaws && !isOfBylaws(tiesOf(item ?? motion)) ? (
          <Press does="bylaws" about={{ ...about, is: 'no' }} size="lg">
            <Locale.ChangesNoBylaws />
          </Press>
        ) : null}
        <Press does="withdraw" about={about} size="lg">
          <Locale.Withdrawn />
        </Press>
      </Stack>
      {can === 'no-further' ? (
        <Folded name={<Locale.NoFurther />}>
          <Stack>
            <p>
              <Locale.NoFurtherNote />
            </p>
            <Press does="let-through" about={{ ...about, ruling: await Locale.NoFurtherRuling.text() }}>
              <Locale.LetThroughSubmit />
            </Press>
          </Stack>
        </Folded>
      ) : can === 'ruled' ? (
        <Folded name={<Locale.LetThrough />}>
          <Do does="let-through" about={about} submit={<Locale.LetThroughSubmit />}>
            <TextField name="ruling" label={<Locale.LetThroughWhy />} lines={2} most={MOST.note} />
          </Do>
        </Folded>
      ) : null}
      <Folded name={<Locale.ChangeWords />}>
        <Words kept={kept} motion={motion} />
      </Folded>
    </>
  )
}

/** What nobody votes on. */
function ChairDecides({ motion: { id, kind } }: { motion: HeldMotion }) {
  const [yes, no]: [ReactNode, ReactNode?] = kind === 'inquiry' ? [<Locale.Answered key="y" />] : kind === 'privilege' ? [<Locale.Granted key="y" />, <Locale.NotGranted key="n" />] : [<Locale.ChairAgrees key="y" />, <Locale.ChairNot key="n" />]
  return (
    <Do does="decide" about={{ motion: id }}>
      <Note>
        {kind === 'inquiry' ? <Locale.QuestionNote /> : <Locale.ChairDecides />}
      </Note>
      <TextField name="ruling" label={kind === 'inquiry' ? <Locale.QuestionAnswer /> : <Locale.Ruling />} optional lines={2} most={MOST.note} />
      <Stack row>
        <Answers name="adopted" value="yes" solid size="lg">
          {yes}
        </Answers>
        {no ? (
          <Answers name="adopted" value="no" size="lg">
            {no}
          </Answers>
        ) : null}
      </Stack>
    </Do>
  )
}

/** What a vote on it is held to, where that is a change to the documents and procedure has said it: from when it counts, and whether everybody has been told of it. */
const heldToIn = ({ items }: Kept['held'], { isItems, item }: HeldMotion): HeldTo | null | undefined => (isItems ? items.find(({ id }) => id === item)?.heldTo : undefined)

/** What it takes with those who are here, before anybody votes: how many votes, by whose rule, and what is asked besides. */
function ItTakes({ takes: { needs, says, unknown, untold, unread, unsure }, heldTo, locale }: { takes: WhatItTakes; heldTo: HeldTo | null | undefined; locale: string }) {
  const { votes, of, always, by, unmet, unsaid } = needs
  return (
    <>
      <p>
        {of === null ? null : votes === null ? <Locale.VotesNever of={of} /> : by ? null : always ? <Locale.VotesAlways votes={votes} /> : <Locale.VotesNow votes={votes} of={of} />} {of !== null && votes === null ? says.join(' ') : null} {unread ? <Locale.VotesUnread /> : unknown ? <><Locale.VotesUnknown /> <Untold those={untold} locale={locale} /></> : unsure ? <Locale.VotesUnsure /> : null}
      </p>
      {unmet ? (
        <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<Locale.NotYet />} role="note">
          {unmet.join(' ')} {heldTo?.voteFrom ? <Locale.NotYetFrom day={asDate(heldTo.voteFrom)} /> : heldTo?.isTelling ? <Locale.NotYetTold /> : null} <Locale.NotYetNote />
        </Alert>
      ) : null}
      {unsaid ? (
        <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.MakeSure />} role="note">
          {unsaid.join(' ')} <Locale.ChairSaysSo />
        </Alert>
      ) : null}
    </>
  )
}

/** How they vote: what is usual for one like it is chosen already. */
async function PutToVote({ kept: { held, here }, motion, takes }: { kept: Kept; motion: HeldMotion; takes: WhatItTakes | undefined }) {
  // What came from home was a vote on the item itself, and is in no other count.
  const isSent = motion.isItems && motion.item !== null && isMain(motion.kind) && (await sentFromHome(held.meeting.tenant, motion.item)).length > 0
  const isCounted = isTold(held, motion) || takes?.mustCount === true
  const usual = usualMethod(takesOf(held, motion), isSmall(held))
  // Where nobody objects everybody is for it. Of what doesn't count yet the chair can't say that it is adopted then.
  const byConsent: Method[] = isTold(held, motion) || takes?.needs.unmet ? [] : ['consent']
  const methods: Method[] = [...(isCounted ? [] : (['voice', 'hands', 'standing'] as const)), ...byConsent, 'counted', 'roll-call', 'ballot']
  const heldTo = heldToIn(held, motion)
  const { unreached, isTelling = false } = (decidesAmendments(held.meeting.body) && heldTo) || {}
  return (
    <>
      {takes ? <ItTakes takes={takes} heldTo={heldTo} locale={here.around.locale} /> : null}
      {isTelling && !takes?.needs.unmet ? (
        <WithGlyph status="warning">
          <Locale.ToldNotAll />
        </WithGlyph>
      ) : null}
      {unreached ? (
        <WithGlyph status="info">
          <LocalePages.Unreached count={unreached} />
        </WithGlyph>
      ) : null}
      <AllMembers kept={{ held, here }} motion={motion} />
      <Do does="put-to-vote" about={{ motion: motion.id }}>
        <RadioField name="method" label={<Locale.HowToVote />} beside defaultValue={isSent ? 'ballot' : isCounted ? 'counted' : usual} note={isSent ? <Locale.FromHomeBallot /> : isCounted ? <Locale.MustCount /> : undefined} items={methods.map((method) => ({ value: method, label: METHOD[method] }))} />
        <Stack row>
          <Answers solid size="lg">
            <Locale.PutToVote />
          </Answers>
        </Stack>
      </Do>
    </>
  )
}

/** What is written down of it: as it was said, and by whom. */
async function Words({ kept, motion }: { kept: Kept; motion: HeldMotion }) {
  const { around } = kept.here
  const text = asText(motion, around.locale)
  const isWritten = motion.kind === 'main' || motion.kind === 'amend' || motion.kind === 'rescind' || motion.kind === 'change-adopted' || motion.kind === 'discharge-committee'
  const itself = motion.isItems && kept.held.items.some(({ id, kind }) => id === motion.item && kind !== 'motion')
  const was = motion.moverName ?? (motion.mover ? (around.names.get(motion.mover) ?? '') : '')
  const isInWords = isWritten && !itself && !motion.recommends
  const isAmending = motion.kind === 'amend'
  return (
    <Do does="say" about={{ motion: motion.id }} submit={<Locale.SaveWords />}>
      {motion.recommends ? null : (
        <Note>
          <Locale.ChangeWordsNote />
        </Note>
      )}
      {isInWords ? (
        <MotionBox
          name="words"
          label={<Locale.WriteWords />}
          lead={isAmending ? <Locale.GoesOnThat /> : <Locale.GoesOnMovedThat />}
          // Of one that changes another, the words are how that would read.
          sentence={await sentenceOf((its, words) => (!isAmending ? LocaleApp.Moved.text(its, words) : its.as === 'to' ? Promise.resolve(its.what) : LocaleApp.ThatWords.text({ words: its.what }, words)), around.locale)}
          by={await LocaleApp.AMember.text()}
          starts={await startsIn(around.locale)}
          most={MOST.motion}
          was={text || null}
          movers={{ label: <Locale.Mover />, names: moversHere(kept), was, words: await wordsOfPicking() }}
        />
      ) : (
        <>
          {itself || motion.recommends ? null : <TextField name="words" label={<Locale.WriteWords />} lines={3} defaultValue={text} most={MOST.motion} optional />}
          <MoverField kept={kept} label={<Locale.Mover />} was={was} />
        </>
      )}
    </Do>
  )
}

/** A motion that can't be voted on yet, as something in it is open: what was said for that, one after another. */
async function BlankNow({ kept, motion, name }: { kept: Kept; motion: HeldMotion; name: string }) {
  const { code } = kept.held.meeting
  const { locale } = kept.here.around
  const blank = openBlanks(motion.filled!).find((one) => one.name === name)!
  const whole = motion.filled!.blanks.find((one) => one.name === name)
  const remove = await Locale.Remove.text()
  const said = await Promise.all(saidFor(motion, blank.name, locale).map(async (one) => ({ ...one, removes: `${remove}${await Locale.OfItem.text({ what: one.says })}` })))
  const now = said.find(({ isLost }) => !isLost)
  const { kind } = blank
  const committee = blank.waits?.for === 'committee' ? blank.waits.committee : null
  return (
    <>
      <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.BlankIs what={blank.name} />} role="note">
        <Locale.BlankNote /> {kind === 'money' || kind === 'number' ? <Locale.BlankFirstLargest /> : kind === 'date' ? <Locale.BlankFirstLatest /> : null}
      </Alert>
      {said.length > 0 ? (
        <Section title={<Locale.BlankSaid />}>
          <IndexRows kind="article">
            <RowsList>
              {said.map((one) => (
                <IndexRow key={one.id}>
                  <IndexRowTitle render={<h3 />}>{one.says}</IndexRowTitle>
                  <IndexRowMeta>
                    {one.by}
                    {one.by && (one.isLost || one === now) ? ' · ' : null}
                    {one.isLost ? <LocaleLive.BlankLost /> : one === now ? <Locale.VotingOnIt /> : null}
                  </IndexRowMeta>
                  {one === now ? (
                    <Do does="settle" about={{ motion: motion.id, which: one.id }}>
                      <div className={styles['small-row']}>
                        <Answers name="is-in" value="yes" solid>
                          {said.length === 1 ? <Locale.NoObjection /> : <Locale.ItIsIn />}
                        </Answers>
                        <Answers name="is-in" value="no">
                          <Locale.VotedDown />
                        </Answers>
                      </div>
                    </Do>
                  ) : null}
                  {one.isLost ? null : (
                    <Press does="unsuggest" about={{ motion: motion.id, which: one.id }} size="sm" variant="text" label={one.removes}>
                      <Locale.Remove />
                    </Press>
                  )}
                </IndexRow>
              ))}
            </RowsList>
          </IndexRows>
          {said.filter(({ isLost }) => !isLost).length > 1 ? (
            <Press does="turn" about={{ motion: motion.id, blank: blank.name }} size="sm">
              <Locale.TurnRound />
            </Press>
          ) : null}
        </Section>
      ) : null}
      {/* Each that was said is another, with somebody of its own. */}
      <Do key={said.length} does="suggest" about={{ motion: motion.id }} submit={<Locale.SayIt />}>
        <BlankAsked filled={{ ...motion.filled!, blanks: [{ ...(whole ?? blank), name: blank.name, kind, canWait: true, is: null, waits: blank.waits ?? { for: 'meeting' } } as NonNullable<typeof whole>] }} known={await knownHere(kept, [blank])} sentence={await sentenceOf((its, words) => LocaleApp.Moved.text(its, words), kept.here.around.locale)} />
        <MoverField kept={kept} label={<Locale.BlankBy />} />
      </Do>
      <Section title={<Locale.Instead />}>
        <Stack row>
          <Button nativeButton={false} render={<Link href={`/${code}/keep/motion/refer`} />}>
            <Locale.SendToCommittee />
          </Button>
          <Button nativeButton={false} render={<Link href={`/${code}/keep/motion/postpone`} />}>
            <Locale.PostponeIt />
          </Button>
          <Button nativeButton={false} render={<Link href={`/${code}/keep/motion/postpone-indefinitely`} />}>
            <Locale.DropIt />
          </Button>
        </Stack>
        {committee ? (
          <Note>
            <Locale.LeftTo committee={committee} />
          </Note>
        ) : null}
      </Section>
    </>
  )
}

/** A project without its document: it is added now, or it goes to a committee. */
function NeedsDocument({ kept: { held, here }, motion }: { kept: Kept; motion: HeldMotion }) {
  const { code } = held.meeting
  return (
    <>
      <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<Locale.NeedsDocumentFirst />} role="note" />
      {motion.item ? <Upload to={destinationOf(href('/files', here.place), { code, item: motion.item, isDocument: true })} whose={here.who.sub} what={motion.filled?.document?.name ?? ''} /> : null}
      <Stack row>
        <Button nativeButton={false} render={<Link href={`/${code}/keep/motion/refer`} />}>
          <Locale.SendToCommittee />
        </Button>
      </Stack>
    </>
  )
}

/** A vote as it is taken: what to say aloud, and what came of it. */
async function Voting({ kept, motion, shown }: { kept: Kept; motion: HeldMotion; shown: ShownMotion }) {
  const { here, held } = kept
  const method = motion.method ?? 'voice'
  const [yes, no] = waysOf(shown)
  const { place } = here
  const { code } = held.meeting
  return (
    <>
      <p>
        <Locale.ChairSays /> {ALOUD[method]}
      </p>
      <Note>
        {takesInWords(shown)} {needsInWords(shown)}
      </Note>
      {method === 'counted' || method === 'roll-call' ? <AllMembers kept={kept} motion={motion} /> : null}
      {method === 'counted' ? (
        <CountedVote motion={motion.id} asOf={held.meeting.suspended} path={href(`/api/v1alpha1/meetings/${code}/motions/${motion.id}/counts`, place)} yes={yes} no={no} />
      ) : method === 'roll-call' ? (
        <ByName kept={kept} motion={motion} yes={yes} no={no} />
      ) : method === 'consent' ? (
        <div className={styles.answers}>
          <Press does="decide" about={{ motion: motion.id, adopted: 'yes' }} variant="solid" size="lg">
            <Locale.NobodyObjects />
          </Press>
          <Press does="stop-vote" about={{ motion: motion.id }} size="lg">
            <Locale.SomebodyObjects />
          </Press>
        </div>
      ) : (
        <Do does="decide" about={{ motion: motion.id }}>
          <div className={styles.answers}>
            <Answers name="adopted" value="yes" solid size="lg">
              {yes}
            </Answers>
            <Answers name="adopted" value="no" size="lg">
              {no}
            </Answers>
          </div>
        </Do>
      )}
      {method === 'consent' ? null : (
        <Press does="stop-vote" about={{ motion: motion.id }}>
          <Locale.BackToDiscussion />
        </Press>
      )}
    </>
  )
}

/** A vote by name, as the roll is called: the chair last. */
async function ByName({ kept, motion, yes, no }: { kept: Kept; motion: HeldMotion; yes: ReactNode; no: ReactNode }) {
  const { held, here } = kept
  const roll = rollOf(held)
  const answers = answersTo(held, motion.id)
  const waiting = roll.filter(({ id }) => !answers.has(id))
  const called = waiting.find(({ id }) => id === held.meeting.calling) ?? waiting[0]
  const count = countOf(answers.values())
  const comes = called ? undefined : await countedAt({ site: here.site }, held, motion, count)
  const nameless = await LocaleApp.AMember.text()
  const SAID = { yes: <Locale.AnswerYes />, no: <Locale.AnswerNo />, abstain: <Locale.AnswerAbstain /> }
  return (
    <>
      {called ? (
        <>
          <p className={type.typeH2} aria-live="polite">
            {called.name ?? nameless}
          </p>
          <Do does="answer" about={{ motion: motion.id, person: called.id }}>
            <div className={styles.answers}>
              <Answers name="as" value="yes" size="lg" solid>
                <Locale.AnswerYes />
              </Answers>
              <Answers name="as" value="no" size="lg" solid>
                <Locale.AnswerNo />
              </Answers>
              <Answers name="as" value="abstain" size="lg">
                <Locale.AnswerAbstain />
              </Answers>
            </div>
          </Do>
        </>
      ) : (
        <Do does="decide" about={{ motion: motion.id, seen: rollSeen(held, motion.id) }}>
          {comes ? <Comes count={count} comes={comes} /> : null}
          <div className={styles.answers}>
            {comes?.adopted === false ? null : (
              <Answers name="adopted" value="yes" solid size="lg">
                {comes?.unmet ? <Locale.HasTheVotes /> : yes}
              </Answers>
            )}
            {comes?.adopted === true ? null : (
              <Answers name="adopted" value="no" solid={comes !== undefined} size="lg">
                {no}
              </Answers>
            )}
          </div>
        </Do>
      )}
      {answers.size > 0 ? (
        <Folded name={<Locale.Answers />} isOpen={!called}>
          <IndexRows kind="article">
            <RowsList>
              {roll
                .filter(({ id }) => answers.has(id))
                .map((one) => (
                  <IndexRow key={one.id}>
                    <IndexRowTitle render={<h3 />}>{one.name ?? nameless}</IndexRowTitle>
                    <IndexRowMeta>{SAID[answers.get(one.id)!]}</IndexRowMeta>
                    <Press does="answer" about={{ motion: motion.id, person: one.id, as: 'none' }} size="sm" variant="text">
                      <Locale.ChangeAnswer />
                    </Press>
                  </IndexRow>
                ))}
            </RowsList>
          </IndexRows>
        </Folded>
      ) : null}
    </>
  )
}
