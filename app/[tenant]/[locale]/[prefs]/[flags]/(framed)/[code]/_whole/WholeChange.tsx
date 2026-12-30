import type { ReactNode } from 'react'
import { ScrollArea } from '@fairgarden/design/data/scroll-area'
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@fairgarden/design/data/table'
import type from '@fairgarden/design/utils/type.module.css'
import type { Time } from '@fairgarden/meetings/lib/decisions/meaning'
import type { Changed, Rule, RuleSide, Whole } from '@fairgarden/meetings/lib/decisions/whole'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Locale as LocaleBase } from '../../../_locales'
import { BesideEachOther } from '../../_difference/BesideEachOther'
import { Difference } from '../../_difference/Difference'
import { Locale } from '../_locales'

/** All of what a change does to the documents: every text it touches, whole, and what the apps go by from then on. */

/** What the two sides of it are called: before a vote they are what is, and what would be. */
interface Sides {
  before: ReactNode
  after: ReactNode
}
const SINCE: Sides = { before: <Locale.WholeBefore />, after: <Locale.WholeNow /> }
const ASKED: Sides = { before: <Locale.WholeNow />, after: <Locale.WholeIfAdopted /> }
/** Nobody reads what isn't in force yet as if it were. */
const sidesOf = (time: Time | 'asked', { effectiveOn, corrections }: Whole): Sides => {
  if (time === 'asked') return ASKED
  if (time === 'done') return corrections.some(({ isInForce }) => isInForce) ? { ...SINCE, after: <Locale.WholeAtFirst /> } : SINCE
  return { before: <Locale.WholeNow />, after: time === 'not' ? <Locale.WholeDecided /> : effectiveOn ? <LocaleBase.BeginsOn date={asDate(effectiveOn)} /> : <Locale.WholeAfter /> }
}

/** A file of rules, as it is written: a long line is scrolled to rather than broken. */
const Source = ({ side, label, title }: { side: RuleSide; label: ReactNode; title: string }) => (
  <Stack tight>
    <p className={type.typeFieldLabel}>{label}</p>
    <ScrollArea kind="wide" label={title}>
      <pre className={type.typeData} dir="ltr">
        {side.rego}
      </pre>
    </ScrollArea>
  </Stack>
)

interface Showing {
  sides: Sides
  /** With the rules in words alone. */
  onPaper: boolean
  /** Under a heading that is itself in a part with one. */
  deeper: boolean
}

function OneRule({ rule: { title, inWords, before, after, examples }, sides, onPaper, deeper }: Showing & { rule: Rule }) {
  const Heading = deeper ? 'h5' : 'h4'
  return (
    <Stack>
      <Stack tight>
        <Heading className={type.typeFieldLabel}>{title}</Heading>
        <BesideEachOther before={before?.words ?? ''} after={after?.words ?? ''} beforeLabel={sides.before} afterLabel={sides.after} />
        {inWords ? null : (
          <Note>
            <Locale.WholeLeftOut />
          </Note>
        )}
      </Stack>
      {examples.length > 0 ? (
        <Table aria-label={title}>
          <TableHead>
            <TableRow>
              <TableHeaderCell>
                <Locale.WholeExample />
              </TableHeaderCell>
              <TableHeaderCell>{sides.before}</TableHeaderCell>
              <TableHeaderCell>{sides.after}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {examples.map(({ situation, before: was, after: is }) => (
              <TableRow key={situation}>
                <TableHeaderCell scope="row">{situation}</TableHeaderCell>
                <TableCell label={sides.before}>{was ?? <Locale.WholeNoRule />}</TableCell>
                <TableCell label={sides.after}>{is ?? <Locale.WholeNoRule />}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      {!onPaper && (before?.rego || after?.rego) ? (
        <Folded name={<Locale.WholeRego />}>
          <Stack>
            {before?.rego ? <Source side={before} label={sides.before} title={title} /> : null}
            {after?.rego ? <Source side={after} label={sides.after} title={title} /> : null}
          </Stack>
        </Folded>
      ) : null}
    </Stack>
  )
}

function Rules({ rules, ...showing }: Showing & { rules: readonly Rule[] }) {
  if (rules.length === 0) return null
  const Heading = showing.deeper ? 'h4' : 'h3'
  return (
    <Stack>
      <Stack tight>
        <Heading className={type.typeSubhead}>
          <Locale.WholeGoBy />
        </Heading>
        <Note>
          <Locale.WholeGoByNote />
        </Note>
      </Stack>
      {rules.map((rule) => (
        <OneRule key={rule.policy} rule={rule} {...showing} />
      ))}
    </Stack>
  )
}

const Read = ({ change: { texts, rules }, ...showing }: Showing & { change: Changed }) => (
  <>
    {texts.map(({ title, reference, change, before, after }) => (
      <Stack tight key={`${title} ${reference}`}>
        <h3 className={type.typeItemhead}>{title}</h3>
        {reference || change !== 'changed' ? (
          <Note>
            {reference} {change === 'added' ? <LocaleBase.NewText /> : change === 'removed' ? <LocaleBase.GoesText /> : null}
          </Note>
        ) : null}
        <Difference isWhole before={before ?? ''} after={after ?? ''} />
      </Stack>
    ))}
    <Rules rules={rules} {...showing} />
  </>
)

/** `time` is whether it is so by now: "asked" where nobody has voted on it so far. */
export function WholeChange({ whole, time }: { whole: Whole | null; time: Time | 'asked' }) {
  if (whole === null) {
    return (
      <p>
        <LocaleBase.ChangeNotRead />
      </p>
    )
  }
  return (
    <Stack>
      <Read change={whole} sides={sidesOf(time, whole)} onPaper={false} deeper={false} />
      {whole.corrections.map((one, nth) => (
        <Stack key={nth}>
          <h3 className={type.typeItemhead}>
            <Locale.WholeCorrected date={asDate(one.heldOn)} />
          </h3>
          <Read change={one} sides={one.isInForce ? SINCE : { before: <Locale.WholeNow />, after: <Locale.WholeAfter /> }} onPaper={false} deeper={false} />
        </Stack>
      ))}
    </Stack>
  )
}

/** The rules alone, in words: for the printed agenda, which has the texts already. */
export const RulesOnPaper = ({ rules }: { rules: readonly Rule[] }) => <Rules rules={rules} sides={ASKED} onPaper deeper />
