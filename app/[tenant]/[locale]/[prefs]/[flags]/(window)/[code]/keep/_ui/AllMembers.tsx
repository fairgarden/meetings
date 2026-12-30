import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { byAllMembers } from '@fairgarden/meetings/lib/live/comes'
import type { HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { SureOf, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { Do } from '../../../_live/Keeping'
import { LocaleKeep as Locale } from '../_locales'
import type { Kept } from './kept'

/**
 * Where a vote goes by how many members there are in all: how many that is as
 * this page counts them, and a box for how many are suspended. They are
 * members too, and the members service doesn't say everywhere how many they
 * are. Nothing at all where the documents don't ask for it.
 */
export async function AllMembers({ kept: { held, here }, motion }: { kept: Pick<Kept, 'held' | 'here'>; motion: HeldMotion }) {
  const all = await byAllMembers(here.site, held, motion)
  if (!all) return null
  const { members, suspended } = all
  const box = (
    <Do does="suspended" about={{ motion: motion.id }} submit={<Locale.SaveSuspended />}>
      <TextField name="suspended" label={<Locale.SuspendedCount />} numeric most={4} chars={6} defaultValue={suspended} />
      <SureOf name="suspended-sure">
        <Locale.SuspendedSure />
      </SureOf>
    </Do>
  )
  return suspended === null ? (
    <>
      <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={<Locale.ByAllMembers />} role="note">
        <Locale.SuspendedNotIn count={members} />
      </Alert>
      {box}
    </>
  ) : (
    <>
      <Note>
        <Locale.AllMembersAre count={members} suspended={suspended} />
      </Note>
      <Folded name={<Locale.FixSuspended />}>{box}</Folded>
    </>
  )
}
