import { Button } from '@fairgarden/design/email/button'
import { Section } from '@fairgarden/design/email/section'
import { Stack } from '@fairgarden/design/email/stack'
import { Text } from '@fairgarden/design/email/text'
import { MeetingsEmail, type MeetingsEmailProps } from './MeetingsEmail'

export interface LetterProps extends MeetingsEmailProps {
  heading: string
  paragraphs: readonly string[]
  link: { url: string; label: string }
  /** What becomes of an answer to it. */
  note: string
}

/** Something about a meeting, in a few words, that leads to the page with the rest of it. */
export function Letter({ heading, paragraphs, link, note, ...frame }: LetterProps) {
  return (
    <MeetingsEmail {...frame} title={heading}>
      <Section density="compact" gap={6}>
        <Text type="h2" as="h1">
          {heading}
        </Text>
        <Stack gap={4}>
          {paragraphs.map((paragraph, place) => (
            <Text key={place}>{paragraph}</Text>
          ))}
        </Stack>
        <Button variant="solid" size="lg" href={link.url}>
          {link.label}
        </Button>
        <Text type="small" muted>
          {note}
        </Text>
      </Section>
    </MeetingsEmail>
  )
}
