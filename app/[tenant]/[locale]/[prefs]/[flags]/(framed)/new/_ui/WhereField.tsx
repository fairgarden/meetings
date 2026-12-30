import type { ReactNode } from 'react'
import { inLine } from '@fairgarden/meetings/lib/agenda-order'
import { isBodyRef } from '@fairgarden/meetings/lib/bodies'
import { db } from '@fairgarden/meetings/lib/db'
import type { MeetingKind } from '@fairgarden/meetings/lib/kinds'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { kindsOf } from '@fairgarden/meetings/lib/meeting-forms'
import { askForRoster, type Meeting } from '@fairgarden/meetings/lib/meetings'
import { MOST, ONLY_A_CALL, SOMEWHERE_ELSE } from '@fairgarden/meetings/lib/place-forms'
import { keptAtPlace, placesFor, placesOf } from '@fairgarden/meetings/lib/places'
import { asTold, invitedTo, type KnownPlace } from '@fairgarden/meetings/lib/placing'
import type { Who } from '@fairgarden/meetings/lib/rights'
import type { Site } from '@fairgarden/meetings/lib/site'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
import { ChecksField, TextField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { canBe, canOpen, toInvite, usable, type Invited } from '@fairgarden/meetings/lib/usable'
import { Locale } from '../../../_locales'
import { GETS_IN, HAS_RESTROOM } from '../../places/_ui/access'
import { whenUsed } from '../../places/_ui/when'
import { PlaceField } from './ByKind'
import styles from './new.module.css'

/** Under a place to choose: that it has to be asked for no more, and what it lacks for somebody. One that everybody can go to, and that is only to be asked, needs no line. */
const aboutOne = ({ listed, ours, wheelchair, restroom }: KnownPlace, until: string | undefined, when: readonly ReactNode[]): ReactNode => {
  const parts = [
    !listed && <Locale.WhichPlaceNow />,
    until && !ours && <Locale.WhichPlaceKept until={asDate(until)} />,
    wheelchair !== 'yes' && GETS_IN[wheelchair],
    (restroom === 'no' || restroom === 'unknown') && HAS_RESTROOM[restroom],
    ours && <Locale.NeedsNoBooking />,
    ...when,
  ].filter(Boolean)
  return parts.length > 0 ? <Dotted parts={parts} /> : undefined
}

/** Who is invited to it, or will be. It is only asked where a place goes by that. */
const invitedOf = async (site: Site, { sub }: Who, body: string, those: readonly KnownPlace[], now: Meeting | undefined): Promise<Invited> => {
  if (!those.some(({ openers }) => openers.length > 0)) return { people: [], isKnown: true }
  if (now) return invitedTo(await db(), now)
  return toInvite(isBodyRef(body) ? await askForRoster(site, body) : undefined, sub)
}

/**
 * The place of a meeting: one on the list, another that is typed in, or none.
 * `now` is a meeting that is changed, which stays where it is; and `last` the
 * one before a new one, whose people may only ever have met on a call.
 *
 * Only what the meeting can be at is there to pick. One that goes by the kind
 * of meeting, which is picked on the same form, is there for the kind it is for.
 */
export async function WhereField({ site, who, body, locale, now, last }: { site: Site; who: Who; body: string; locale: LanguageTag; now?: Meeting; last?: Meeting }) {
  const { tenant } = site
  const [known, kept] = await Promise.all([now ? placesFor(tenant, now) : placesOf(tenant), keptAtPlace(tenant)])
  const all = inLine(known).filter(({ id, listed }) => listed || id === now?.placeId)
  const [invited, { under, whyNot }] = await Promise.all([invitedOf(site, who, body, all, now), whenUsed(site, all, locale)])
  const kinds = now ? [now.kind] : kindsOf(body)
  const isAt = (one: KnownPlace, kind: MeetingKind) => usable(one, { kind, body }, invited)
  const isNow = ({ id }: KnownPlace) => id === now?.placeId
  const those = all.filter((one) => isNow(one) || kinds.some((kind) => canBe(isAt(one, kind))))
  // Of one that is for the meeting, it is who opens it.
  const others = all.filter((one) => !those.includes(one)).map((one) => ({ one, why: kinds.some((kind) => isAt(one, kind) === 'nobody-to-open-it') ? ('nobody-to-open-it' as const) : ('not-for-this' as const) }))
  const cannot = Object.fromEntries(kinds.map((kind) => [kind, those.filter((one) => !isNow(one) && !canBe(isAt(one, kind))).map(({ id }) => id)]))
  const keptFor = (place: string) => kept.find((one) => one.place === place && one.body === body)
  const isOnlyCall = (one: Meeting | undefined) => one !== undefined && one.placeIs === null && one.joinUrl !== null
  const free = those.filter(({ id }) => !cannot[kinds[0]].includes(id))
  const first = now ? (now.placeId ?? (isOnlyCall(now) ? ONLY_A_CALL : SOMEWHERE_ELSE)) : isOnlyCall(last) ? ONLY_A_CALL : (free.find(({ id }) => keptFor(id)) ?? free[0])?.id
  const opens = (one: KnownPlace) => {
    const is = one.openers.length === 0 ? 'yes' : canOpen(one, invited)
    return is === 'yes' ? null : is === 'not-checked' ? <Locale.WhichPlaceNotChecked /> : isNow(one) ? <Locale.WhichPlaceNobodyOpens /> : null
  }
  const items: Choice[] = [
    ...those.map((one) => ({ value: one.id, label: asTold(one), note: aboutOne(one, keptFor(one.id)?.until, [...under(one), opens(one)]) })),
    { value: SOMEWHERE_ELSE, label: those.length > 0 ? <Locale.WhichPlaceOther /> : <Locale.WhichPlaceAny />, note: <Locale.WhichPlaceOtherNote /> },
    { value: ONLY_A_CALL, label: <Locale.WhichPlaceCall /> },
  ]
  return (
    <>
      <PlaceField label={<Locale.WhichPlace />} items={items} defaultValue={first ?? SOMEWHERE_ELSE} cannot={cannot} note={now?.placeIs === 'booked' ? <Locale.WhichPlaceBooked /> : those.some(({ ours }) => !ours) ? <Locale.WhichPlaceAsked /> : undefined} />
      <div className={styles.elsewhere}>
        <TextField name="place-name" label={<Locale.PlaceName />} note={<Locale.PlaceNameNote />} optional most={MOST.name} />
        <TextField name="place-address" label={<Locale.PlaceAddress />} optional most={MOST.address} />
        <ChecksField
          name="place-is"
          label={<Locale.PlaceMore />}
          items={[
            { value: 'ours', label: <Locale.PlaceOurs /> },
            { value: 'listed', label: <Locale.PlaceKeep /> },
          ]}
        />
      </div>
      {others.length > 0 ? (
        <Folded name={<Locale.CannotUse count={others.length} />}>
          <Stack tight>
            {others.map(({ one, why }) => (
              <p key={one.id}>{whyNot(one, why, invited)}</p>
            ))}
          </Stack>
        </Folded>
      ) : null}
    </>
  )
}
