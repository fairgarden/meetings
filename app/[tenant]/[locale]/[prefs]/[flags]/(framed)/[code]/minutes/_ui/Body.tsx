import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Figure, FigureCaption, FigureMedia } from '@fairgarden/design/data/figure'
import type from '@fairgarden/design/utils/type.module.css'
import { attachedTo, type Attached } from '@fairgarden/meetings/lib/attached'
import { href, type Place } from '@fairgarden/meetings/lib/href'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import type { Approved, Changes, ChangedText, Entry, Minutes } from '@fairgarden/meetings/lib/minutes/kinds'
import { writtenMinutes, type WrittenEntry } from '@fairgarden/meetings/lib/minutes/written'
import { NotOnPaper, Note } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import { Difference } from '../../../_difference/Difference'
import files from '../../_files/files.module.css'
import { Said } from '../../../_said/Said'
import { Locale as LocaleAll } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { AttachedList } from '../../_ui/Attached'
import { LocaleMinutes as Locale } from '../_locales'
import styles from './minutes.module.css'

export interface Showing {
  code: string
  place: Place
  locale: LanguageTag
  /** With nothing to press. */
  onPaper?: boolean
  /** Where all of it is on the web, as somebody types it in. */
  address?: string
  /** What was decided that has a page of how it was written down. */
  writtenDown?: ReadonlySet<string>
}
export interface Shown {
  minutes: Minutes
  changes: Changes
  approved?: Approved | null
}

/** What somebody wrote of it, each line a paragraph. */
export const Summary = ({ children }: { children: string }) =>
  children
    .split(/\n+/)
    .filter((line) => line.trim())
    .map((line, nth) => <p key={nth}>{line}</p>)

/** What goes with one is under its number, after the minutes. */
const placeOf = (nth: number) => `more-${nth}`
const attachedIn = async ({ id, called, report, change, documents, photos }: Entry, nth: number, { code, locale, onPaper = false }: Pick<Showing, 'code' | 'locale' | 'onPaper'>): Promise<Attached | undefined> => {
  const own = [...documents.map((one) => ({ ...one, item: id, kind: 'document' as const })), ...photos.map((one) => ({ ...one, item: id, kind: 'photo' as const }))]
  const attached = await attachedTo({ id, meeting: code, kind: called.kind, report, draft: change?.draft ?? null }, own, { locale, onPaper, isBelow: true })
  return attached && { ...attached, list: attached.list.map((one) => (one.isFile ? one : { ...one, to: `#${placeOf(nth)}` })) }
}

async function OneEntry({ entry: { nth, title, said, summary, entry }, corrections, showing }: { entry: WrittenEntry; corrections: Approved['corrections']; showing: Showing }) {
  const attached = await attachedIn(entry, nth, showing)
  return (
    <section className={styles.entry}>
      <h3 className={type.typeFieldLabel}>
        {nth}. {title}
      </h3>
      {said.map((one, at) => (
        <Said key={`${one.key} ${at}`} said={one}>
          {corrections
            .filter(({ motion }) => motion !== null && (motion === one.motion || (one.key === 'election' && motion === entry.id)))
            .map(({ words }, which) => (
              <WithGlyph key={which} status="info">
                <Locale.CorrectedHere words={words} />
              </WithGlyph>
            ))}
        </Said>
      ))}
      {summary ? <Summary>{summary}</Summary> : null}
      {showing.writtenDown?.has(entry.id) ? (
        <NotOnPaper>
          <p>
            <TextLink render={<Link href={`/${showing.code}/changes/${entry.id}`} />}>
              <LocaleAll.ChangeSee />
            </TextLink>
          </p>
        </NotOnPaper>
      ) : null}
      {attached ? (
        <p className={styles.attached}>
          <AttachedList attached={attached} place={showing.place} onPaper={showing.onPaper} />
        </p>
      ) : null}
    </section>
  )
}

const hasMore = ({ report, change, photos }: Entry): boolean => Boolean(report || change || photos.length > 0)

/** What a change to the documents says: what goes and what comes, all of it. */
const Changed = ({ texts }: { texts: readonly ChangedText[] | null | undefined }) =>
  texts ? (
    texts.map(({ title, before, after }) => (
      <div key={title} className={styles.said}>
        <h4 className={type.typeFieldLabel}>{title}</h4>
        {before === null || after === null ? <Note>{before === null ? <Locale.NewText /> : <Locale.GoneText />}</Note> : null}
        <Difference before={before ?? ''} after={after ?? ''} />
      </div>
    ))
  ) : (
    <p>
      <Locale.ChangeUnread />
    </p>
  )

/** Reports, changes in full, and photos, each under its number in the minutes. */
function More({ entries, changes, showing: { place, onPaper, address } }: { entries: readonly WrittenEntry[]; changes: Changes; showing: Showing }) {
  const hasFiles = entries.some(({ entry }) => entry.documents.length > 0)
  return (
    <section className={styles.part}>
      <h2 className={type.typeSubhead}>
        <Locale.More />
      </h2>
      <Note>
        <Locale.MoreNote /> {onPaper && hasFiles && address ? <Locale.MoreFiles address={address} /> : null}
      </Note>
      <div className={styles.entries}>
        {entries.map(({ nth, title, entry: { report, change, photos, id } }) => (
          <section key={id} id={placeOf(nth)} className={styles.entry}>
            <h3 className={type.typeFieldLabel}>
              {nth}. {title}
            </h3>
            {report ? <Words deeper>{report}</Words> : null}
            {change ? <Changed texts={changes[change.draft]} /> : null}
            {photos.length > 0 ? (
              <div className={files.photos}>
                {photos.map((photo) => (
                  <Figure key={photo.id}>
                    <FigureMedia>
                      {/* eslint-disable-next-line @next/next/no-img-element -- it is for whoever is signed in, and no larger than it is shown */}
                      <img src={href(`/files/${photo.id}`, place)} alt={photo.alt ?? photo.caption ?? photo.name} width={photo.width} height={photo.height} loading={onPaper ? 'eager' : 'lazy'} />
                    </FigureMedia>
                    {photo.caption ? <FigureCaption>{photo.caption}</FigureCaption> : null}
                  </Figure>
                ))}
              </div>
            ) : null}
          </section>
        ))}
      </div>
    </section>
  )
}

/** All of the minutes, from what met to when it was over, and what goes with them. */
export async function MinutesBody({ shown: { minutes, changes, approved }, showing }: { shown: Shown; showing: Showing }) {
  const { opening, first, parts, left, closing, chair, secretary } = await writtenMinutes(minutes, showing.locale)
  const corrections = approved?.corrections ?? []
  const all = parts.flatMap(({ entries }) => entries)
  const more = all.filter(({ entry }) => hasMore(entry))
  return (
    <div className={`${type.typeBody} ${styles.minutes}`}>
      {corrections.length > 0 ? (
        <section className={styles.part}>
          <h2 className={type.typeSubhead}>
            <Locale.Corrected />
          </h2>
          <ul className={styles.list}>
            {corrections.map(({ about, words }, nth) => (
              <li key={nth}>{about ? `${about}: ${words}` : words}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className={styles.said}>
        {opening.map((one, nth) => (
          <p key={nth}>{one}</p>
        ))}
      </div>
      {first.length > 0 ? (
        <div className={styles.entries}>
          {first.map((one) => (
            <Said key={one.key} said={one} />
          ))}
        </div>
      ) : null}
      {parts.map(({ section, entries }, at) => (
        <section key={at} className={styles.part}>
          {section ? <h2 className={type.typeSubhead}>{section}</h2> : null}
          <div className={styles.entries}>
            {entries.map((entry) => (
              <OneEntry key={entry.id} entry={entry} corrections={corrections} showing={showing} />
            ))}
          </div>
        </section>
      ))}
      {left ? (
        <section className={styles.part}>
          <h2 className={type.typeSubhead}>
            <Locale.NotReached />
          </h2>
          <div className={styles.said}>
            <p>{left.says}</p>
            <ul className={styles.list}>
              {left.titles.map((title, nth) => (
                <li key={nth}>{title}</li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
      <div className={styles.said}>
        {closing.map((one, nth) => (
          <p key={nth}>{one}</p>
        ))}
      </div>
      {onPaperSigns(secretary ?? chair)}
      {more.length > 0 ? <More entries={more} changes={changes} showing={showing} /> : null}
    </div>
  )
}

/** For an organization that has to file a signed copy. */
const onPaperSigns = (who: { name: string; position: string | null } | null) =>
  who ? (
    <div className={styles.onPaper}>
      <div className={styles.signs}>
        <div>
          <div className={styles.line} />
          <p>{who.position ? `${who.name}, ${who.position}` : who.name}</p>
        </div>
        <div>
          <div className={styles.line} />
          <p>
            <Locale.DateSigned />
          </p>
        </div>
      </div>
    </div>
  ) : null
