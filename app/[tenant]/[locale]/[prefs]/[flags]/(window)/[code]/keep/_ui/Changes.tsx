import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Locale as LocaleBase } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { stepOf } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_decisions/Choosing'
import { PeopleSaid, PeopleTie } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_decisions/People'
import { Ties } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_decisions/Ties'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import { allAhead, daysOf } from '@fairgarden/meetings/lib/decisions/ahead'
import { tiesOf } from '@fairgarden/meetings/lib/decisions/ties'
import { tiesInWords } from '@fairgarden/meetings/lib/decisions/words'
import { effectOf } from '@fairgarden/meetings/lib/effects'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import { Link } from '@fairgarden/meetings/lib/link'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { peopleToName } from '@fairgarden/meetings/lib/naming'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { LocaleKeep as Locale } from '../_locales'
import { tie, untie } from '../actions'
import { Head } from './Head'
import type { Kept } from './kept'
import { saysHere } from './words'

const pageOfChanges = (code: string, item: string) => `/${code}/keep/changes/${item}`

/** One as it reads by now: what is moved about it goes before what was planned. */
const asMoved = ({ held }: Pick<Kept, 'held'>, item: Item): Item => {
  const motion = held.motions.findLast(({ isItems, item: of }) => isItems && of === item.id)
  return motion && (motion.words || motion.filled) ? { ...item, motion: motion.words, filled: motion.filled } : item
}
/** Whether it can still be said what one changes: a motion that nobody has voted on, and that doesn't say it by itself. What another body asks for is only recommended here, and changes nothing. */
const canBeSaid = ({ kind, filled, outcome, asks, work }: Item): boolean => kind === 'motion' && !filled?.people && !asks && !work && outcome === null

/** What a motion changes once it is adopted, as far as somebody has said so, and the way to where that is said. */
export async function Changes({ kept, item: its }: { kept: Kept; item: Item }) {
  const { site, around } = kept.here
  const item = asMoved(kept, its)
  const effect = item.outcome === null ? effectOf(item) : null
  const about = effect && item.kind === 'motion' ? (
    <Note>
      <PeopleSaid effect={effect} names={around.names} locale={around.locale} />
    </Note>
  ) : null
  if (!canBeSaid(its)) return about
  const lines = await tiesInWords(tiesOf(item), { filled: item.filled, days: await daysOf(site, [item]), locale: around.locale })
  return (
    <>
      {about}
      {lines.map((line) => (
        <Note key={line}>{line}</Note>
      ))}
      <Stack row>
        <Button nativeButton={false} render={<Link href={pageOfChanges(kept.held.meeting.code, item.id)} />}>
          <Locale.SayChanges />
        </Button>
      </Stack>
    </>
  )
}

/** The pages on which that is said: `path` is what comes after the first of them. */
export async function SayChanges({ kept, item: its, path }: { kept: Kept; item: Item; path: readonly string[] }) {
  const { site, place, around, on, whole } = kept.here
  const { code, body } = kept.held.meeting
  if (!canBeSaid(its)) return notFound()
  const item = asMoved(kept, its)
  const base = pageOfChanges(code, item.id)
  const words = await itemInWords(item, around)
  const step = await stepOf({
    site,
    where: 'motion',
    body,
    base,
    path,
    on,
    send: (which) => tie.bind(null, place, code, item.id, which),
    says: await saysHere(),
    filling: { ...(await changeableAt(site)), blanks: item.filled?.blanks ?? [], people: await peopleToName(site, whole.attendees), filled: item.filled, said: words.motion, locale: around.locale },
    had: tiesOf(item),
    effect: item.effect,
  })
  if (!step) return notFound()
  const changing = { base, on, remove: (key: string) => untie.bind(null, place, code, item.id, key) }
  const above = path.length > 0 ? (step.above.at(-1) ?? { label: <LocaleBase.ChooseWhatChanges />, href: base }) : undefined
  return (
    <>
      <Head over={above?.href ? <TextLink render={<Link href={above.href} />}>{above.label}</TextLink> : words.title} title={step.title}>
        {words.pieces ? <MotionWords pieces={words.pieces} /> : null}
      </Head>
      {path.length === 0 ? (
        <>
          {item.effect ? <PeopleTie effect={item.effect} names={around.names} locale={around.locale} changing={changing} /> : null}
          <Ties ties={tiesOf(item)} filled={item.filled} said={words.motion} locale={around.locale} ahead={await allAhead(site, tiesOf(item), { body, title: words.title, text: item.motion ?? words.title, filled: item.filled })} changing={changing} level="h2" />
          <Note>
            <LocaleBase.MotionThenDone />
          </Note>
        </>
      ) : null}
      {step.body}
    </>
  )
}
