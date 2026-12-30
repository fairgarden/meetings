import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { amendmentAt, decidesAmendments } from '@fairgarden/meetings/lib/amendments'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import type { Site } from '@fairgarden/meetings/lib/site'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Locale } from '../../../_locales'
import { Difference } from '../../_difference/Difference'

/** What a draft of Procedure's changes, as it has it now: each text with what goes and what comes. */
export async function Draft({
  site,
  draft,
  body,
  leads = false,
  deeper = false,
}: {
  site: Site
  draft: string
  /** Whose meeting it is on the agenda of. */
  body: string
  /** With the way to it in Procedure. */
  leads?: boolean
  /** Under a heading that is itself in a part with one. */
  deeper?: boolean
}) {
  const Heading = deeper ? 'h4' : 'h3'
  const amendment = await ifAtAll(amendmentAt(site, draft))
  return (
    <Stack>
      {decidesAmendments(body) ? null : (
        <p>
          <Locale.AdoptsNothing />
        </p>
      )}
      {amendment?.effectiveOn ? (
        <p>
          <LocaleApp.TakesEffect date={asDate(amendment.effectiveOn)} />
        </p>
      ) : null}
      {amendment ? (
        amendment.texts.map(({ title, before, after }) => (
          <Stack tight key={title}>
            <Heading className={type.typeFieldLabel}>{title}</Heading>
            {before === null || after === null ? <Note>{before === null ? <Locale.NewText /> : <Locale.GoesText />}</Note> : null}
            <Difference before={before ?? ''} after={after ?? ''} />
          </Stack>
        ))
      ) : (
        <p>
          <Locale.DraftGone />
        </p>
      )}
      {amendment && leads ? (
        <Stack row>
          <Button render={<a href={amendment.editUrl} target="_blank" rel="noreferrer" />} nativeButton={false}>
            <Locale.OpenInProcedure />
          </Button>
        </Stack>
      ) : null}
    </Stack>
  )
}
