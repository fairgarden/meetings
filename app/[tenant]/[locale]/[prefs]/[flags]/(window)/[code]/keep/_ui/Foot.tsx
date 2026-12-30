import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import type from '@fairgarden/design/utils/type.module.css'
import { isFilledAlready } from '@fairgarden/meetings/lib/ballots/filled'
import { Link } from '@fairgarden/meetings/lib/link'
import { TAKEN_BACK, type TakenBack } from '@fairgarden/meetings/lib/live/deeds'
import { undeclared } from '@fairgarden/meetings/lib/live/electing'
import { calledOf, fromPhones, pileOf } from '@fairgarden/meetings/lib/live/held'
import { besideIn, itemOf } from '@fairgarden/meetings/lib/live/steps'
import { isToCome } from '@fairgarden/meetings/lib/kinds'
import { LocaleKeep as Locale } from '../_locales'
import type { Kept } from './kept'
import { Press } from '../../../_live/Keeping'
import { HANDS } from './Queue'
import { LAST } from './words'
import styles from './keep.module.css'

/** Whether there is something to do at a step before the meeting goes on. It can go on all the same. */
const isToDo = ({ held, here }: Kept): boolean => {
  const { meeting, items, elections } = held
  if (meeting.over?.what === 'recess') return true
  if (meeting.step === 'roll') return calledOf(held) !== undefined
  if (meeting.step === 'agenda') return meeting.agendaApprovedAt === null
  const item = items.find(({ id }) => id === itemOf(meeting.step))
  if (elections.some((one) => one.id === item?.id && isFilledAlready(one, here.whole.filled))) return false
  return item !== undefined && item.outcome === null && (item.kind === 'minutes' || item.kind === 'amendment' || item.kind === 'motion' || item.kind === 'election')
}

/** The way on, the way back, and what was done last, to undo: in the same place at every step. */
export async function Foot({ kept, names, isElsewhere, handsAt }: { kept: Kept; names: ReadonlyMap<string, string>; /** The page is of no step: of who is here, or of a motion that is written down. */ isElsewhere: boolean; /** The page that lists what came from people’s phones. */ handsAt: string }) {
  const { held, steps, at, looking, last } = kept
  const { meeting } = held
  if (isToCome(meeting.state)) return null
  const { before, after } = besideIn(steps, at)
  const isVoting = undeclared(held) !== undefined
  const isWaiting = isVoting || pileOf(held.motions).length > 0
  const what = last && (TAKEN_BACK as readonly string[]).includes(last.what) ? await LAST[last.what as TakenBack].text() : undefined
  const isOver = meeting.state === 'adjourned'
  const { written, speaking } = isOver ? { written: [], speaking: [] } : fromPhones(held)
  const waiting = written.length + speaking.length
  return (
    <div className={styles.foot}>
      <div className={styles.over}>
        <p className={`${type.typeCaption} ${styles.then}`}>
          {isElsewhere ? '\u00A0' : looking !== at ? (
            isOver || !isWaiting ? <Locale.Looking /> : isVoting ? <Locale.LookingWaitsBallot /> : <Locale.LookingWaits />
          ) : (
            <>
              {what && !isVoting ? <Locale.UndoWhat what={what} /> : isWaiting || after ? null : '\u00A0'}
              {what && !isVoting && (isWaiting || after) ? ' · ' : null}
              {isVoting ? <Locale.NextWaitsBallot /> : isWaiting ? <Locale.NextWaits /> : after ? <Locale.NextIs step={names.get(after) ?? ''} /> : null}
            </>
          )}
        </p>
        {/* The list of them is under all there is at a step, and somebody waits. */}
        <div aria-live="polite" className={type.typeCaption}>
          {waiting > 0 ? (
            <TextLink className={styles.hands} render={<Link href={`${handsAt}#${HANDS}`} />}>
              <Locale.HandsWaiting hands={speaking.length} motions={written.length} count={waiting} />
            </TextLink>
          ) : null}
        </div>
      </div>
      <div className={styles.ways}>
        {looking === at && !isElsewhere ? (
          <>
            {isOver ? null : (
              <Press does="step" about={{ step: before }} disabled={!before || isWaiting}>
                <Locale.Back />
              </Press>
            )}
            {last && what ? (
              <Press does="undo" about={{ revision: last.revision }} disabled={isVoting} icon="undo" label={await Locale.UndoWhat.text({ what })}>
                <Locale.Undo />
              </Press>
            ) : null}
            {after ? (
              <Press does="step" about={{ step: after }} variant={isToDo(kept) ? 'outline' : 'solid'} disabled={isWaiting}>
                <Locale.Next />
              </Press>
            ) : at === 'adjourn' ? (
              <Press does="adjourn" about={{ unopened: kept.unopened.length > 0 ? 'yes' : undefined }} variant="solid" disabled={isWaiting}>
                <Locale.Adjourn />
              </Press>
            ) : null}
          </>
        ) : (
          <>
            <Button nativeButton={false} render={<Link href={`/${meeting.code}/keep`} />}>
              <Locale.BackToMeeting />
            </Button>
            {isOver || isElsewhere ? null : (
              <Press does="step" about={{ step: looking }} variant="solid" disabled={isWaiting}>
                <Locale.GoHere />
              </Press>
            )}
          </>
        )}
      </div>
    </div>
  )
}
