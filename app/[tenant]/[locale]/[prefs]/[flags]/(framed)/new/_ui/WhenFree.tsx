import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeaderCell, TableRow } from '@fairgarden/design/data/table'
import type { Week } from '@fairgarden/meetings/lib/scheduling'
import { asDate, asWeekday, DAYS } from '@fairgarden/meetings/lib/times'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { LocaleNew } from '../_locales'
import styles from './when-free.module.css'

const SHADES = [undefined, styles.some, styles.more, styles.many, styles.most]
/** How dark a time is, from none who are free to as many as there are at any: the last is the best there is. */
const shadeOf = (free: number, most: number) => SHADES[free <= 0 || most <= 0 ? 0 : Math.min(4, Math.ceil((4 * free) / most))]

/** When the people of a body are free, by the week: how many at each hour, and never who. */
export function WhenFree({ week, lasts, sayAt }: { week: Week; /** How long the meeting is, in words. */ lasts: string; /** Where somebody says when they are. */ sayAt: string | undefined }) {
  const saying = sayAt ? (
    <Note>
      <TextLink href={sayAt}>
        <LocaleNew.FreeSay />
      </TextLink>
    </Note>
  ) : null
  if ('why' in week) {
    return (
      <Stack tight>
        <p>{week.why === 'too-few' ? <LocaleNew.FreeTooFew /> : week.why === 'too-alike' ? <LocaleNew.FreeTooAlike /> : <LocaleNew.FreeNotAsked />}</p>
        {week.why === 'too-few' ? saying : null}
      </Stack>
    )
  }
  const { of, answered, hours, free, most } = week
  return (
    <Stack tight>
      <div className={styles.week}>
        <Table strategy="scroll" grid scrollCue={<LocaleNew.FreeScroll />} notes={<p><LocaleNew.FreeNote of={of} answered={answered} length={lasts} /></p>}>
          <TableCaption>
            <LocaleNew.FreeCaption />
          </TableCaption>
          <TableHead>
            <TableRow>
              <TableHeaderCell>
                <LocaleNew.FreeStarts />
              </TableHeaderCell>
              {DAYS.map((day) => (
                <TableHeaderCell key={day}>
                  <LocaleNew.FreeDay day={asWeekday(day)} />
                </TableHeaderCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {hours.map((starts) => (
              <TableRow key={starts}>
                <TableHeaderCell>
                  {starts.endsWith(':00') ? <LocaleNew.FreeHour at={asDate('2001-01-01', starts)} /> : <LocaleNew.FreeTime at={asDate('2001-01-01', starts)} />}
                </TableHeaderCell>
                {DAYS.map((day) => (
                  <TableCell key={day} className={shadeOf(free(day, starts), most)}>
                    {free(day, starts)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {saying}
    </Stack>
  )
}
