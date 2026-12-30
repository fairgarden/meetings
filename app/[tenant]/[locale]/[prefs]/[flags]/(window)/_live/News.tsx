'use client'

import type { ReactNode } from 'react'
import hidden from '@fairgarden/design/utils/visually-hidden.module.css'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import type { Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { Locale } from '../_locales'
import { electionInWords } from './Elected'
import { HOW, meansOf, resultOf } from './words'

const STEP: Record<string, ReactNode> = {
  welcome: <Locale.Welcome />,
  order: <Locale.CallToOrder />,
  agenda: <Locale.Agenda />,
  roll: <Locale.RollCall />,
  next: <Locale.NextMeeting />,
  adjourn: <Locale.AnythingElse />,
  closed: <Locale.Adjourned />,
}

/** What is on the screen, in one sentence. */
export const whatIsOn = (screen: Screen): ReactNode => {
  const { state, over, pile, up, step, section } = screen
  if (state === 'adjourned') return STEP.closed
  if (over?.what === 'recess') return <Locale.Recess />
  if (over?.what === 'result')
    return (
      <>
        {resultOf(over.motion)}. {meansOf(over.motion)}
      </>
    )
  const election = electionInWords(screen)
  if (election) return election
  const motion = pile.at(-1)
  if (motion?.state === 'voting')
    return (
      <>
        <Locale.VoteNow />. {motion.method ? HOW[motion.method] : null}
      </>
    )
  if (motion) return <MotionWords pieces={motion.reads} />
  if (up) return up.apart ? <>{up.item.title}. {up.apart}</> : up.item.title
  // One that is not open yet is at no step.
  return STEP[step ?? 'welcome'] ?? section
}

/** What is new on the screen, in one sentence, for somebody who listens to the page: said once, and not over what they are at. */
export const News = ({ screen }: { screen: Screen }) => (
  <p role="status" className={hidden.hidden}>
    {whatIsOn(screen)}
  </p>
)
