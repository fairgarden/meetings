import { AddToCalendar, type CalendarEntry } from '@fairgarden/design/email/add-to-calendar'
import { Alert } from '@fairgarden/design/email/alert'
import { Button } from '@fairgarden/design/email/button'
import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowsHeader, IndexRowsList, IndexRowTitle } from '@fairgarden/design/email/index-rows'
import { Link } from '@fairgarden/design/email/link'
import { Section } from '@fairgarden/design/email/section'
import { SpecList, SpecListItem } from '@fairgarden/design/email/spec-list'
import { Stack } from '@fairgarden/design/email/stack'
import { Text } from '@fairgarden/design/email/text'
import { TextDiff } from '@fairgarden/design/email/text-diff'
import { MeetingsEmail, type MeetingsEmailProps } from './MeetingsEmail'

/** An item as an email has it: what it is, what is asked, and what is attached to it. */
export interface NoticeItem {
  /** Its number, where that is not its place among these. */
  nth?: number
  title: string
  motion?: string
  /** What there is to say of its blanks, or of its document: who might find out, or what a committee did; and of minutes each thing that was suggested about them. */
  blanks?: readonly string[]
  /** Who it is from, and whether it is from the last meeting. */
  notes: readonly string[]
  attached: readonly { name: string; /** What stands between it and the one before. */ after: string; url: string }[]
}

export interface NoticeProps extends MeetingsEmailProps {
  heading: string
  lede: readonly string[]
  /** What is different from what somebody was told before, in one sentence with the title. */
  changed?: { title: string; statusLabel: string; what: string }
  /** What reads otherwise than in the one before it, and what to say where that is too much for an email. */
  different?: { title: string; what: string; texts?: { before: string; after: string; deleted: string; inserted: string; unchanged: (count: number) => string } }
  /** When and where it is, each a label and what there is to say. */
  facts: readonly { label: string; value: string; href?: string }[]
  calendar?: { event: CalendarEntry; google: string; outlook: string; file: string; fileHref: string }
  agenda?: { label: string; parts: readonly { name?: string; /** What the meetings before it left undone, before all of it. */ left?: readonly string[]; items: readonly NoticeItem[] }[]; /** The same, where no part is for that. */ left?: readonly string[]; /** Before what an item has attached. */ attached: string; /** In place of an agenda with nothing on it. */ empty: string; note: string }
  link: { url: string; label: string }
  /** What else there is to say, under the button. */
  notes: readonly string[]
  /** For what somebody can turn off: how. */
  off?: { text: string; link: { url: string; label: string } }
  /** What becomes of an answer to it. */
  note: string
}

const Left = ({ lines = [] }: { lines?: readonly string[] }) =>
  lines.map((line) => (
    <Text key={line} type="small" muted>
      {line}
    </Text>
  ))

/** What everybody a meeting is of is sent about it: its notice, a correction, a reminder, or that it is called off. */
export function Notice({ heading, lede, changed, different, facts, calendar, agenda, link, notes, off, note, ...frame }: NoticeProps) {
  const parts = agenda?.parts.filter(({ items, left }) => items.length > 0 || left) ?? []
  // Counted through, as they are at the meeting.
  const before = parts.map((_, place) => parts.slice(0, place).reduce((many, { items }) => many + items.length, 0))
  return (
    <MeetingsEmail {...frame} title={heading}>
      <Section density="compact" gap={6}>
        <Text type="h2" as="h1">
          {heading}
        </Text>
        <Stack gap={4}>
          {lede.map((paragraph, place) => (
            <Text key={place}>{paragraph}</Text>
          ))}
        </Stack>
        {changed ? (
          <Alert status="warning" statusLabel={changed.statusLabel} title={changed.title}>
            {changed.what}
          </Alert>
        ) : null}
        {facts.length > 0 ? (
          <SpecList>
            {facts.map(({ label, value, href }) => (
              <SpecListItem key={label} label={label}>
                {href ? <Link href={href}>{value}</Link> : value}
              </SpecListItem>
            ))}
          </SpecList>
        ) : null}
        {calendar ? <AddToCalendar event={calendar.event} googleLabel={calendar.google} outlookLabel={calendar.outlook} fileHref={calendar.fileHref} fileLabel={calendar.file} /> : null}
        <Button variant="solid" size="lg" href={link.url}>
          {link.label}
        </Button>
      </Section>
      {different ? (
        <Section density="compact" padding="bottom" gap={5}>
          <Text type="subhead" as="h2">
            {different.title}
          </Text>
          <Text>{different.what}</Text>
          {different.texts ? <TextDiff before={different.texts.before} after={different.texts.after} deletedLabel={different.texts.deleted} insertedLabel={different.texts.inserted} context={0} unchangedLabel={different.texts.unchanged} /> : null}
        </Section>
      ) : null}
      {agenda ? (
        <Section density="compact" padding="bottom" gap={5}>
          <Text type="subhead" as="h2">
            {agenda.label}
          </Text>
          <Left lines={agenda.left} />
          {parts.length === 0 ? <Text>{agenda.empty}</Text> : null}
          {parts.map(({ name, left, items }, part) => (
            <IndexRows key={part} kind="ranked">
              {name ? (
                <IndexRowsHeader>
                  <Text type="fieldLabel" as="h3">
                    {name}
                  </Text>
                </IndexRowsHeader>
              ) : null}
              <Left lines={left} />
              {items.length > 0 ? (
                <IndexRowsList>
                  {items.map(({ nth, title, motion, blanks, notes: meta, attached }, place) => (
                    <IndexRow key={place} rank={String(nth ?? before[part] + place + 1)}>
                      <IndexRowTitle as="p">{title}</IndexRowTitle>
                      {meta.length > 0 ? <IndexRowMeta>{meta.join(' · ')}</IndexRowMeta> : null}
                      {motion ? <IndexRowDek>{motion}</IndexRowDek> : null}
                      {blanks?.map((one) => <IndexRowDek key={one}>{one}</IndexRowDek>)}
                      {attached.length > 0 ? (
                        <IndexRowDek>
                          {agenda.attached}:{' '}
                          {attached.map(({ name: called, after, url }) => (
                            <span key={url + called}>
                              {after}
                              <Link href={url}>{called}</Link>
                            </span>
                          ))}
                        </IndexRowDek>
                      ) : null}
                    </IndexRow>
                  ))}
                </IndexRowsList>
              ) : null}
            </IndexRows>
          ))}
          <Text type="small" muted>
            {agenda.note}
          </Text>
        </Section>
      ) : null}
      <Section density="compact" padding="bottom" gap={4}>
        {notes.map((one, place) => (
          <Text key={place}>{one}</Text>
        ))}
        {off ? (
          <Text type="small" muted>
            {off.text} <Link href={off.link.url}>{off.link.label}</Link>
          </Text>
        ) : null}
        <Text type="small" muted>
          {note}
        </Text>
      </Section>
    </MeetingsEmail>
  )
}
