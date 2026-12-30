import type { ReactNode } from 'react'
import { ActivityFeed, ActivityItem } from '@fairgarden/design/content/activity'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import type { ChangeDetails, What } from '@fairgarden/meetings/lib/changes'
import { itemInWords, type Around } from '@fairgarden/meetings/lib/in-words'
import type { Change } from '@fairgarden/meetings/lib/meetings'
import { Locale as LocaleMeeting } from '../_locales'

/** Each by its name, however many the documents have at once. */
const named = (titles: readonly string[]) => titles.map((title) => `“${title}”`).join(', ')

type Said = { [Of in What]: (detail: ChangeDetails[Of], title: string, timeZone: string) => ReactNode }
const at = (value: string, timeZone: string) => ({ value: new Date(value), timeZone })

const LIST = { time: <LocaleMeeting.ChangedTime />, place: <LocaleMeeting.ChangedPlace />, link: <LocaleMeeting.ChangedLink />, title: <LocaleMeeting.ChangedTitle />, purpose: <LocaleMeeting.ChangedPurpose />, closes: <LocaleMeeting.ChangedCloses /> }

const SAID: Said = {
  scheduled: () => <LocaleMeeting.ChangedScheduled />,
  changed: ({ which }) =>
    which.map((one, at) => (
      <span key={one}>
        {at > 0 ? ', ' : null}
        {LIST[one]}
      </span>
    )),
  handed: ({ part, to }) => (part === 'chair' ? to ? <LocaleMeeting.ChangedChair name={to} /> : <LocaleMeeting.ChangedChairNobody /> : to ? <LocaleMeeting.ChangedSecretary name={to} /> : <LocaleMeeting.ChangedSecretaryNobody />),
  answered: ({ coming }) => (coming ? <LocaleMeeting.ChangedComing /> : <LocaleMeeting.ChangedNotComing />),
  'person-added': ({ name }) => <LocaleMeeting.ChangedPersonAdded name={name} />,
  'person-removed': ({ name }) => <LocaleMeeting.ChangedPersonRemoved name={name} />,
  'item-added': (_, title) => <LocaleMeeting.ChangedItemAdded title={title} />,
  'item-changed': (_, title) => <LocaleMeeting.ChangedItemChanged title={title} />,
  'item-filled': ({ which }, title) => <LocaleMeeting.ChangedItemFilled title={title} what={which.join(', ')} />,
  'item-moved': (_, title) => <LocaleMeeting.ChangedItemMoved title={title} />,
  'item-set-aside': (_, title) => <LocaleMeeting.ChangedItemAside title={title} />,
  'item-put-back': (_, title) => <LocaleMeeting.ChangedItemBack title={title} />,
  'item-approved': (_, title) => <LocaleMeeting.ChangedItemApproved title={title} />,
  'item-waits': (_, title) => <LocaleMeeting.ChangedItemWaits title={title} />,
  'item-taken-back': (_, title) => <LocaleMeeting.ChangedItemTakenBack title={title} />,
  'section-added': ({ name }) => <LocaleMeeting.ChangedSectionAdded name={name} />,
  'section-renamed': ({ name }) => <LocaleMeeting.ChangedSectionRenamed name={name} />,
  'section-moved': ({ name }) => <LocaleMeeting.ChangedSectionMoved name={name} />,
  'section-removed': ({ name }) => <LocaleMeeting.ChangedSectionRemoved name={name} />,
  'file-added': ({ name }) => <LocaleMeeting.ChangedFileAdded name={name} />,
  'file-described': ({ name }) => <LocaleMeeting.ChangedFileDescribed name={name} />,
  'file-removed': ({ name }) => <LocaleMeeting.ChangedFileRemoved name={name} />,
  'place-asked': ({ place }) => <LocaleMeeting.ChangedPlaceAsked place={place} />,
  'place-booked': ({ place }) => <LocaleMeeting.ChangedPlaceBooked place={place} />,
  'place-refused': ({ place }) => <LocaleMeeting.ChangedPlaceRefused place={place} />,
  'place-lost': ({ place }) => <LocaleMeeting.ChangedPlaceLost place={place} />,
  'place-picked': ({ place }) => <LocaleMeeting.ChangedPlacePicked place={place} />,
  'place-told': ({ place }) => <LocaleMeeting.ChangedPlaceTold place={place} />,
  noticed: ({ to }) => <LocaleMeeting.ChangedNoticed count={to} />,
  'notice-scheduled': ({ at: goes, to }, _, timeZone) => <LocaleMeeting.ChangedNoticeScheduled at={at(goes, timeZone)} count={to} />,
  'notice-moved': ({ at: goes }, _, timeZone) => <LocaleMeeting.ChangedNoticeMoved at={at(goes, timeZone)} />,
  'notice-taken-back': () => <LocaleMeeting.ChangedNoticeTakenBack />,
  'notice-besides': ({ to }) => <LocaleMeeting.ChangedNoticeBesides count={to} />,
  'year-brought': ({ titles }) => <LocaleMeeting.ChangedYearBrought titles={named(titles)} />,
  'year-gone': ({ titles }) => <LocaleMeeting.ChangedYearGone titles={named(titles)} />,
  corrected: ({ to }) => <LocaleMeeting.ChangedCorrected count={to} />,
  cancelled: () => <LocaleMeeting.ChangedCancelled />,
  opened: () => <LocaleMeeting.ChangedOpened />,
  'called-to-order': () => <LocaleMeeting.ChangedCalledToOrder />,
  adjourned: () => <LocaleMeeting.ChangedAdjourned />,
  'record-corrected': ({ about, why }) => (about ? <LocaleMeeting.ChangedRecord about={about} why={why} /> : <LocaleMeeting.ChangedRecordPeople why={why} />),
  'minutes-sent': ({ to }) => <LocaleMeeting.ChangedMinutesSent count={to} />,
}

/** What an item was called as it was changed: by its title, or by what it is. */
const titleIn = async (detail: Change['detail'], around: Around): Promise<string> => {
  const { kind, title, reporter } = detail as Partial<ChangeDetails['item-added']>
  return kind ? (await itemInWords({ kind, title: title ?? null, reporter: reporter ?? null, motion: null, mover: null, moverName: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null }, around)).title : ''
}

/** Who changed what about a meeting, and when, the last first. */
export async function Changes({ changes, around, names }: { changes: readonly Change[]; around: Around; /** What to call whoever did it, by their account. */ names: ReadonlyMap<string, string> }) {
  const titles = await Promise.all(changes.map(({ detail }) => titleIn(detail, around)))
  const { timeZone } = around
  return (
    <ActivityFeed>
      {changes.map(({ revision, by, what, detail, at: when }, nth) => (
        <ActivityItem
          key={revision}
          actor={by === '' ? <LocaleMeeting.TheYear /> : (names.get(by) ?? <LocaleApp.AMember />)}
          time={
            <time dateTime={when.toISOString()}>
              <LocaleMeeting.At at={{ value: when, timeZone }} />
            </time>
          }
        >
          {(SAID[what as What] as (detail: unknown, title: string, timeZone: string) => ReactNode)(detail, titles[nth], timeZone)}
        </ActivityItem>
      ))}
    </ActivityFeed>
  )
}
