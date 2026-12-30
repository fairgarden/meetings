import { DEFAULT_LANGUAGE } from '@fairgarden/meetings/lib/languages'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import type { MotionSaid } from '@fairgarden/meetings/lib/minutes/came-of-it'
import { otherOfElection, otherOfMotion, otherOfPeople } from '@fairgarden/meetings/lib/minutes/in-record'
import type { PeoplePutRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { putFactsRight, type ToBeSure, type Wrong } from '@fairgarden/meetings/lib/minutes/putting-right'
import type { ElectionSaid } from '@fairgarden/meetings/lib/minutes/who-was-elected'
import type { Who } from '@fairgarden/meetings/lib/rights'
import type { Site } from '@fairgarden/meetings/lib/site'

/** The secretary puts something right that was written down, as the page does it, by what they say of it and not by a form. */

type Of<Which extends string> = Omit<Wrong, 'of'> & Record<Which, string>

export const putMotionsVoteRight = (site: Site, code: string, who: Who, { motion, about, why }: Of<'motion'>, saidOf: (record: Held) => MotionSaid, sure?: ToBeSure): Promise<void> =>
  putFactsRight(site, code, who, { of: `motion:${motion}`, about, why }, (record, sent) => otherOfMotion(record, motion, saidOf(record), DEFAULT_LANGUAGE, sent), sure)
export const putElectionsVoteRight = (site: Site, code: string, who: Who, { election, about, why }: Of<'election'>, saidOf: (record: Held) => ElectionSaid, sure?: ToBeSure): Promise<void> =>
  putFactsRight(site, code, who, { of: `election:${election}`, about, why }, (record, sent) => otherOfElection(record, election, saidOf(record), sent), sure)
export const putThoseThereRight = (site: Site, code: string, who: Who, why: string, saidOf: (record: Held) => PeoplePutRight): Promise<void> => putFactsRight(site, code, who, { of: 'people', about: null, why }, (record) => otherOfPeople(record, saidOf(record)))
