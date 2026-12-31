import type { ReactNode } from 'react'
import { fromElsewhere, type FromElsewhere } from '@fairgarden/meetings/lib/elsewhere'
import { MOST } from '@fairgarden/meetings/lib/meeting-forms'
import type { Site } from '@fairgarden/meetings/lib/site'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale } from '../../../_locales'

const AGAINST = { no: <Locale.ElsewhereNo />, call: <Locale.ElsewhereCall /> } as const

/** What there is to say of that before somebody puts a link there: nothing where the documents have it. */
function About({ said }: { said: FromElsewhere | undefined }): ReactNode {
  if (!said) {
    return (
      <WithGlyph status="warning">
        <Locale.ElsewhereUnread />
      </WithGlyph>
    )
  }
  const { how, says } = said
  if (how === 'yes') return null
  return (
    <>
      <WithGlyph status={how === 'no' ? 'warning' : 'info'}>{how === null ? <Locale.ElsewhereUnsaid /> : AGAINST[how]}</WithGlyph>
      {how !== null && says ? (
        <Folded name={<Locale.ElsewhereSays />}>
          <p>{says}</p>
        </Folded>
      ) : null}
    </>
  )
}

/** The link to a call, and what the documents say of taking part in a meeting of this body that way. */
export async function LinkField({ site, body, defaultValue }: { site: Site; body: string; defaultValue?: string | null }) {
  const said = await fromElsewhere(site, body)
  return (
    <Stack tight>
      <TextField name="link" label={<Locale.Link />} note={<Locale.LinkNote />} optional type="url" most={MOST.link} defaultValue={defaultValue} />
      <About said={said} />
    </Stack>
  )
}
