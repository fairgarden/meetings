import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { inSections } from '@fairgarden/meetings/lib/agenda-order'
import { leftInWords } from '@fairgarden/meetings/lib/decisions/left'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import { isToAsk } from '@fairgarden/meetings/lib/live/purpose'
import type { ShownItem } from '@fairgarden/meetings/lib/live/screen-shape'
import { unfinishedOf } from '@fairgarden/meetings/lib/section-names'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note, Section } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { outcomeOf } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_outcome/outcomes'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { Head } from './Head'
import { Do, Press } from '../../../_live/Keeping'
import { pageOf, type Kept } from './kept'
import { DoesItBelong } from './Purpose'
import styles from './keep.module.css'

const what = async (does: { text: () => Promise<string> }, title: string) => `${await does.text()}${await Locale.OfItem.text({ what: title })}`

/** Something on the agenda, with where else it could go. */
async function Line({ item, code }: { item: ShownItem; code: string }) {
  const became = outcomeOf(item)
  const ways = { up: await what(Locale.MoveUp, item.title), down: await what(Locale.MoveDown, item.title), off: await what(Locale.TakeOff, item.title) }
  return (
    <IndexRow rank={item.number}>
      <div className={styles.entry}>
        <div>
          <IndexRowTitle render={<h3 />}>
            <RowLink href={pageOf(code, `item:${item.id}`)}>{item.title}</RowLink>
          </IndexRowTitle>
          {item.by || became ? (
            <IndexRowMeta>
              {item.by}
              {item.by && became ? ' · ' : null}
              {became}
            </IndexRowMeta>
          ) : null}
        </div>
        {item.outcome ? null : (
          <div className={styles['small-row']}>
            {(['up', 'down'] as const).map((way) => (
              <Press key={way} does="move" about={{ item: item.id, way }} size="sm" label={ways[way]}>
                {way === 'up' ? <Locale.MoveUp /> : <Locale.MoveDown />}
              </Press>
            ))}
            <Press does="take-off" about={{ item: item.id }} size="sm" label={ways.off}>
              <Locale.TakeOff />
            </Press>
          </div>
        )}
      </div>
    </IndexRow>
  )
}

/** A section as it begins: what the last meetings left undone is said under unfinished business. */
export async function SectionStep({ kept: { here, held }, section }: { kept: Kept; section: Held['sections'][number] | undefined }) {
  const left = section && section === unfinishedOf(held.sections) ? await leftInWords(here.site, held.meeting, here.around) : []
  return <Head title={section?.name}>{left.length > 0 ? left.join(' ') : null}</Head>
}

/** The agenda, as the meeting makes it its own: added to, put in another order, and approved. */
export async function Agenda({ kept, isNow }: { kept: Kept; isNow: boolean }) {
  const { held, screen, here } = kept
  const { code, agendaApprovedAt } = held.meeting
  const left = await leftInWords(here.site, held.meeting, here.around)
  const parts = inSections(held.sections, held.items.filter(({ state }) => state === 'on'))
  const waiting = await Promise.all(held.items.filter(({ state }) => state === 'waits').map(async (item) => ({ id: item.id, title: (await itemInWords(item, here.around)).title })))
  const itsLine = (id: string) => screen.items.find((one) => one.id === id)
  return (
    <>
      <Head title={<LocaleLive.Agenda />}>{agendaApprovedAt ? <Locale.AgendaApproved /> : <Locale.AgendaNote />}</Head>
      {isNow && !agendaApprovedAt ? (
        <Press does="approve-agenda" variant="solid" size="lg">
          <Locale.ApproveAgenda />
        </Press>
      ) : null}
      {left.map((line) => (
        <Note key={line}>{line}</Note>
      ))}
      {isNow ? held.items.filter((item) => isToAsk(held, item)).map((item) => <DoesItBelong key={item.id} kept={kept} item={item} title={itsLine(item.id)?.title} />) : null}
      {screen.asked.length > 0 ? (
        <Section title={<Locale.AskedLate />}>
          <Note>
            <Locale.AskedLateNote />
          </Note>
          <IndexRows kind="article">
            <RowsList>
              {await Promise.all(
                screen.asked.map(async (item) => (
                  <IndexRow key={item.id}>
                    <IndexRowTitle render={<h3 />}>{item.title}</IndexRowTitle>
                    {item.by ? <IndexRowMeta>{item.by}</IndexRowMeta> : null}
                    <Press does="take-on" about={{ item: item.id }} size="sm" label={await what(Locale.TakeOn, item.title)}>
                      <Locale.TakeOn />
                    </Press>
                  </IndexRow>
                ))
              )}
            </RowsList>
          </IndexRows>
        </Section>
      ) : null}
      {waiting.length > 0 ? (
        <Section title={<Locale.NotApproved />}>
          <Note>
            <Locale.NotApprovedNote />
          </Note>
          <IndexRows kind="article">
            <RowsList>
              {await Promise.all(
                waiting.map(async ({ id, title }) => (
                  <IndexRow key={id}>
                    <IndexRowTitle render={<h3 />}>{title}</IndexRowTitle>
                    <Press does="take-on" about={{ item: id }} size="sm" label={await what(Locale.TakeOn, title)}>
                      <Locale.TakeOn />
                    </Press>
                  </IndexRow>
                ))
              )}
            </RowsList>
          </IndexRows>
        </Section>
      ) : null}
      <Folded name={<Locale.Add />}>
        <Do does="add" submit={<Locale.AddIt />}>
          <TextField name="title" label={<Locale.AddTitle />} most={MOST.title} />
          <RadioField
            name="kind"
            label={<Locale.AddKind />}
            defaultValue="motion"
            beside
            items={[
              { value: 'motion', label: <Locale.AddDecide /> },
              { value: 'report', label: <Locale.AddReport /> },
            ]}
          />
          <TextField name="mover" label={<Locale.AddBy />} optional most={MOST.name} />
        </Do>
      </Folded>
      {parts
        .filter(({ items }) => items.length > 0)
        .map(({ section, items }) => (
          <Section key={section?.id ?? ''} title={section?.name}>
            <IndexRows kind="ranked">
              <RowsList>
                {items.map(({ id }) => {
                  const item = itsLine(id)
                  return item ? <Line key={id} item={item} code={code} /> : null
                })}
              </RowsList>
            </IndexRows>
          </Section>
        ))}
    </>
  )
}
