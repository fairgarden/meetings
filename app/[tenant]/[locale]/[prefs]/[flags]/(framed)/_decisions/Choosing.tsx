import type { ReactNode } from 'react'
import { IndexRow, IndexRowDek, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { amendmentsOf } from '@fairgarden/meetings/lib/amendments'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { actionAt, actionsFor, askedOf, howsAt, HOWS_OF, settingAt, type How, type Where } from '@fairgarden/meetings/lib/decisions/choosing'
import type { Doing, ServiceAction, Setting, Tie } from '@fairgarden/meetings/lib/decisions/kinds'
import { howIn, PEOPLE } from '@fairgarden/meetings/lib/decisions/people'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { addressOf, keyOf } from '@fairgarden/meetings/lib/decisions/ties'
import { valueOfSetting } from '@fairgarden/meetings/lib/decisions/words'
import { theirsOf } from '@fairgarden/meetings/lib/item-forms'
import type { Answer, OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { Effect } from '@fairgarden/meetings/lib/kinds'
import type { Site } from '@fairgarden/meetings/lib/site'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { RadioField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { Crumb } from '@fairgarden/meetings/lib/ui/Trail'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { wordsOfPicking } from '../../_ballot/words'
import { Locale } from '../../_locales'
import { wordsOfBlanks } from '../[code]/_item/blanks'
import { BeginsField, ValueFields, type Filling } from './Fields'
import { PEOPLE_TITLE, PeopleFields } from './People'

/**
 * Choosing what carries something out, a page at a time: which way, which of
 * those there are, and what that asks for. The same for a template, for a motion
 * before the vote, and for what was adopted.
 */

export interface Choosing {
  site: Site
  where: Where
  /** Who meets; null for a template, which any of them can use. */
  body: string | null
  /** The page it is chosen on, without what is after it: `/decisions/1f0c…/carry`. */
  base: string
  /** What is after it. */
  path: readonly string[]
  on: OnPage
  /** What the form of one is posted to. */
  send: (path: string) => (before: Answer, form: FormData) => Promise<Answer>
  /** What else can be in the way where it is chosen, in a sentence each. */
  says?: Readonly<Record<string, string>>
  filling: Filling
  /** What was chosen already. */
  had: readonly Tie[]
  /** The same of what a motion changes about who does what. One that does that changes nothing besides. Undefined where that is for somebody else to say. */
  effect?: Effect | null
  /** Whose it can be to do by hand, by what they are called. */
  doers?: readonly string[]
}

export interface Step {
  title: ReactNode
  /** The pages between the first of them and this one. */
  above: readonly Crumb[]
  body: ReactNode
}

const TITLE = (where: Where): Record<How, ReactNode> => ({
  people: <Locale.ChoosePeople />,
  service: <Locale.ChooseService />,
  setting: <Locale.ChooseSetting />,
  write: where === 'template' ? <Locale.ChooseWriteLater /> : <Locale.ChooseWrite />,
  draft: <Locale.ChooseDraft />,
  hand: <Locale.ChooseHand />,
  keep: where === 'template' ? <Locale.ChooseKeepLater /> : <Locale.ChooseKeep />,
})
const NOTE = (where: Where): Record<How, ReactNode> => ({
  people: <Locale.ChoosePeopleNote />,
  service: <Locale.ChooseServiceNote />,
  setting: <Locale.ChooseSettingNote />,
  write: where === 'template' ? <Locale.ChooseWriteLaterNote /> : <Locale.ChooseWriteNote />,
  draft: <Locale.ChooseDraftNote />,
  hand: <Locale.ChooseHandNote />,
  keep: <Locale.ChooseKeepNote />,
})
const BY: Record<Doing, ReactNode> = { members: <Locale.ChooseByMembers /> }

const Row = ({ to, title, level: Heading, children }: { to: string; title: ReactNode; level: 'h2' | 'h3'; children?: ReactNode }) => (
  <IndexRow>
    <IndexRowTitle render={<Heading />}>
      <RowLink href={to}>{title}</RowLink>
    </IndexRowTitle>
    {children ? <IndexRowDek>{children}</IndexRowDek> : null}
  </IndexRow>
)
const Rows = ({ children }: { children: ReactNode }) => (
  <IndexRows kind="article">
    <RowsList>{children}</RowsList>
  </IndexRows>
)
/** Something may be missing in what there is to choose from. */
const Unread = () => (
  <WithGlyph status="warning">
    <Locale.ChooseUnread />
  </WithGlyph>
)
const NoDocuments = () => (
  <p>
    <Locale.ChooseNoDocuments />
  </p>
)

async function Hows({ site, where, body, base, had, effect, filling: { locale } }: Choosing) {
  const { hows: all, isUnread } = await howsAt(site, where, body, locale)
  const hows = all.filter((how) => (how === 'people' ? effect !== undefined && had.length === 0 : !effect))
  const [title, note] = [TITLE(where), NOTE(where)]
  return (
    <Stack>
      {hows.length > 0 ? (
        <Rows>
          {hows.map((how) => (
            <Row key={how} to={`${base}/${how}`} title={title[how]} level="h2">
              {note[how]}
            </Row>
          ))}
        </Rows>
      ) : (
        <p>
          <Locale.ChooseNothing />
        </p>
      )}
      {isUnread ? <Unread /> : null}
    </Stack>
  )
}

/** So many that each policy opens by itself; fewer are there to look over at once. */
const MANY = 12
/** Every value in the documents, by the policy it is in. */
async function Settings({ site, base, filling: { locale } }: Choosing) {
  const all = await ifAtAll(settingsOf(site))
  if (!all) return <NoDocuments />
  if (all.length === 0) {
    return (
      <p>
        <Locale.ChooseNoSettings />
      </p>
    )
  }
  const titles = [...new Set(all.map(({ title }) => title))]
  return titles.map((title) => (
    <Folded key={title} name={title} isOpen={all.length <= MANY}>
      <Rows>
        {all
          .filter((one) => one.title === title)
          .map((one) => (
            <Row key={one.name} to={`${base}/${addressOf({ what: 'setting', setting: one })}`} title={one.label} level="h3">
              <Now setting={one} locale={locale} />
            </Row>
          ))}
      </Rows>
    </Folded>
  ))
}
const Now = async ({ setting, locale }: { setting: Setting; locale: Filling['locale'] }) => <Locale.ChooseNow value={await valueOfSetting(setting.value, setting, locale)} />

/** Everything a service can do for these. */
async function Actions({ site, body, base, filling: { locale } }: Choosing) {
  const { actions, isUnread } = await actionsFor(site, body, locale)
  return (
    <Stack>
      {actions.length > 0 ? (
        <Rows>
          {actions.map((one) => (
            <Row key={`${one.service} ${one.id}`} to={`${base}/${addressOf({ what: 'service', action: one })}`} title={one.title} level="h2">
              {BY[one.service]} {one.undo ? null : <Locale.ChooseForGood />}
            </Row>
          ))}
        </Rows>
      ) : isUnread ? null : (
        <p>
          <Locale.ChooseNoActions />
        </p>
      )}
      {isUnread ? <Unread /> : null}
    </Stack>
  )
}

/** Who joins or leaves a committee, and who holds a position: what of that is theirs to say. */
const People = ({ body, base, filling }: Choosing) => (
  <Rows>
    {theirsOf(body!, filling).hows.map((how) => (
      <Row key={how} to={`${base}/${PEOPLE}/${how}`} title={PEOPLE_TITLE[how]} level="h2" />
    ))}
  </Rows>
)

/** What can be wrong with what is chosen. */
export const wordsOfChoosing = async (): Promise<Record<string, string>> => ({
  ...(await wordsOfBlanks()),
  'needs-value': await Locale.ChooseNeedsValue.text(),
  'is-carried-out': await Locale.ChooseCarriedOut.text(),
  'not-time': await Locale.ChooseNotTime.text(),
  'needs-position': await Locale.ChooseNeedsPosition.text(),
  'needs-draft': await Locale.ChooseNeedsDraft.text(),
  'needs-who': await Locale.ChooseNeedsWho.text(),
  'not-theirs': await Locale.ChooseNotTheirs.text(),
  'needs-begins': await Locale.ChooseNeedsBegins.text(),
  'begins-before': await Locale.ChooseBeginsBefore.text(),
  'is-already': await Locale.ChooseIsAlready.text(),
  'not-taken-there': await Locale.ChooseNotTakenThere.text(),
  'not-whole': await Locale.ChooseNotWhole.text(),
  'not-asked': await Locale.ChooseNoDocuments.text(),
})

/** The form of one of them. */
const Form = async ({ on, send, says, base, path, children }: Pick<Choosing, 'on' | 'send' | 'says' | 'base' | 'path'> & { children?: ReactNode }) => (
  <SendForm action={send(path.join('/'))} on={{ ...on, page: [base, ...path.map(encodeURIComponent)].join('/') }} says={{ ...says, ...(await wordsOfChoosing()) }} submit={<Locale.ChooseThis />}>
    {children}
  </SendForm>
)

const wasOf = <What extends 'setting' | 'service'>(had: readonly Tie[], key: string): Extract<Tie, { what: What }> | undefined => had.find((tie) => keyOf(tie) === key) as Extract<Tie, { what: What }> | undefined

/** What the documents take for a number: "From 0 months to 24 months". Null where they don't say. */
const rangeOf = async (setting: Setting, locale: Filling['locale']): Promise<ReactNode> => {
  const { least, most } = setting
  const [from, to] = await Promise.all([least, most].map((is) => (is === undefined ? '' : valueOfSetting(is, setting, locale))))
  if (from && to) return <Locale.ChooseFromTo least={from} most={to} />
  return from ? <Locale.ChooseAtLeast least={from} /> : to ? <Locale.ChooseAtMost most={to} /> : null
}

async function OneSetting({ setting, ...its }: Choosing & { setting: Setting }) {
  const { had, filling } = its
  const was = wasOf<'setting'>(had, keyOf({ what: 'setting', setting }))
  const asked = askedOf({ setting })
  const range = await rangeOf(setting, filling.locale)
  return (
    <>
      <Facts>
        <Fact label={<Locale.ChooseIn />}>{setting.url ? <TextLink href={setting.url}>{setting.title}</TextLink> : setting.title}</Fact>
        <Fact label={<Locale.ChooseIsNow />}>{await valueOfSetting(setting.value, setting, filling.locale)}</Fact>
        {range ? <Fact label={<Locale.ChooseCanBe />}>{range}</Fact> : null}
      </Facts>
      {setting.bylaws ? (
        <WithGlyph status="info">
          <Locale.ChooseBylaws />
        </WithGlyph>
      ) : setting.wordForWord ? (
        <WithGlyph status="info">
          <Locale.ChooseWordForWord />
        </WithGlyph>
      ) : null}
      <Form {...its}>
        <ValueFields asked={asked} was={was && { [asked[0].name]: was.value }} filling={filling} />
        <BeginsField was={was?.begins} isChosen={was !== undefined} filling={filling} />
      </Form>
    </>
  )
}

function OneAction({ action, ...its }: Choosing & { action: ServiceAction }) {
  const { had, filling, where } = its
  const was = wasOf<'service'>(had, keyOf({ what: 'service', action }))
  return (
    <>
      <p>
        {BY[action.service]} {action.undo ? null : <Locale.ChooseForGood />}
      </p>
      <Form {...its}>
        <ValueFields asked={askedOf({ action })} was={was?.values} filling={filling} />
        <BeginsField was={was?.begins} isChosen={was !== undefined} filling={filling} />
        {where === 'template' ? (
          <Note>
            <Locale.ChooseLeftOpen />
          </Note>
        ) : null}
      </Form>
    </>
  )
}

async function Drafts(its: Choosing) {
  const drafts = await ifAtAll(amendmentsOf(its.site))
  if (!drafts) return <NoDocuments />
  if (drafts.length === 0) {
    return (
      <p>
        <Locale.ChooseNoDrafts />
      </p>
    )
  }
  const was = its.had.find((tie) => tie.what === 'draft')
  return (
    <Form {...its}>
      <RadioField name="draft" label={<Locale.ChooseWhichDraft />} note={<Locale.ChooseDraftDay />} canBeRefused defaultValue={was?.draft} items={drafts.map(({ draft, title }) => ({ value: draft, label: title }))} />
    </Form>
  )
}

/** What there is on one page of it. Undefined where there is no such page. */
export const stepOf = async (its: Choosing): Promise<Step | undefined> => {
  const { site, where, body, base, path, filling, doers = [] } = its
  const [how, ...rest] = path
  if (how === undefined) return { title: where === 'decision' ? <Locale.ChooseTitle /> : where === 'template' ? <Locale.ChooseWhenAdopted /> : <Locale.ChooseWhatChanges />, above: [], body: <Hows {...its} /> }
  const which = (HOWS_OF[where] as readonly How[]).find((one) => one === how)
  if (!which || (which === 'people' ? its.effect === undefined : its.effect)) return undefined
  const title = TITLE(where)[which]
  if (rest.length === 0) {
    if (which === 'people') return { title, above: [], body: <People {...its} /> }
    if (which === 'setting') return { title, above: [], body: <Settings {...its} /> }
    if (which === 'service') return { title, above: [], body: <Actions {...its} /> }
    if (which === 'draft') return { title, above: [], body: <Drafts {...its} /> }
    const note = NOTE(where)[which]
    return {
      title,
      above: [],
      body: (
        <Form {...its}>
          <p>{note}</p>
          {which === 'write' ? (
            <Note>
              <Locale.ChooseDraftDay />
            </Note>
          ) : null}
          {which === 'hand' ? <NameField name="who" label={<Locale.ChooseWho />} note={<Locale.ChooseWhoNote />} names={doers} words={await wordsOfPicking()} /> : null}
        </Form>
      ),
    }
  }
  const above: Crumb[] = [{ label: title, href: `${base}/${which}` }]
  if (which === 'people') {
    const one = rest.length === 1 ? howIn(rest[0]) : undefined
    if (!one || !theirsOf(body!, filling).hows.includes(one)) return undefined
    const fields = <PeopleFields body={body!} how={one} was={its.effect ?? null} there={filling} locale={filling.locale} />
    return { title: PEOPLE_TITLE[one], above, body: <Form {...its}>{fields}</Form> }
  }
  if (which === 'setting') {
    const setting = await ifAtAll(settingAt(site, rest))
    return setting && { title: setting.label, above, body: <OneSetting {...its} setting={setting} /> }
  }
  const action = which === 'service' ? await actionAt(site, body, rest, filling.locale) : undefined
  return action && { title: action.title, above, body: <OneAction {...its} action={action} /> }
}
