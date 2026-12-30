import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { sentenceOf, startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { Locale as LocaleMeeting } from '../_locales'
import { MotionBox } from '../../_motion/MotionBox'
import styles from './item.module.css'

/** The boxes that something for the agenda is written in: the same as it is asked for, and as it is changed. */

type Was = Partial<Pick<Item, 'title' | 'motion' | 'about' | 'moverName' | 'minutes' | 'reporter' | 'report'>>

export const Takes = ({ was }: { was?: Was }) => <TextField name="minutes" label={<LocaleMeeting.Minutes />} optional numeric chars={5} suffix={<LocaleMeeting.MinutesUnit />} defaultValue={was?.minutes} />
export const Title = ({ was }: { was?: Was }) => <TextField name="title" label={<LocaleMeeting.Title />} note={<LocaleMeeting.TitleNote />} most={MOST.title} defaultValue={was?.title} />
export const About = ({ was, label = <LocaleMeeting.About />, note = <LocaleMeeting.AboutNote /> }: { was?: Was; label?: ReactNode; note?: ReactNode }) => (
  <TextField name="about" label={label} note={note} optional lines={6} most={MOST.about} defaultValue={was?.about} />
)
/** Of a change to the documents, which can be nobody's. */
export const Mover = ({ name }: { /** Who it is now. */ name?: string }) => <TextField name="mover" label={<LocaleMeeting.Mover />} note={<LocaleMeeting.MoverNobody />} optional most={MOST.name} defaultValue={name} />

export async function MotionFields({ was, by, name, isKept, locale }: { locale: LanguageTag; was?: Was; /** What to call whoever's it is. */ by: string; /** Their name, where they gave one: to change it to another. */ name?: string; /** Whoever keeps the meeting can put it in another name. */ isKept: boolean }) {
  return (
    <>
      <Title was={was} />
      <MotionBox
        label={<LocaleMeeting.Motion />}
        note={<LocaleMeeting.MotionNote />}
        sentence={await sentenceOf((its, words) => LocaleApp.Moves.text(its, words), locale)}
        by={by}
        starts={await startsIn(locale)}
        most={MOST.motion}
        was={was?.motion}
        mover={isKept ? { label: <LocaleMeeting.Mover />, note: was ? undefined : <LocaleMeeting.MoverNote />, was: name, most: MOST.name } : undefined}
      />
      <About was={was} />
    </>
  )
}

export const ReportFields = ({ was, reporter, code }: { was?: Was; /** What to begin with. */ reporter?: string; code: string }) => (
  <>
    <TextField name="reporter" label={<LocaleMeeting.Reporter />} note={<LocaleMeeting.ReporterNote />} most={MOST.name} defaultValue={was?.reporter ?? reporter} />
    <TextField name="title" label={<LocaleMeeting.Title />} note={<LocaleMeeting.ReportTitleNote />} optional most={MOST.title} defaultValue={was?.title} />
    <TextField name="report" label={<LocaleMeeting.ReportText />} note={<LocaleMeeting.ReportTextNote />} optional lines={10} most={MOST.report} defaultValue={was?.report} />
    <Note>
      <LocaleMeeting.ReportMotion /> <TextLink render={<Link href={`/${code}/add`} />}><LocaleMeeting.ReportAddMotion /></TextLink>
    </Note>
  </>
)
