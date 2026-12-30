import { SECONDS, secondsOf } from './how-long.ts'
import type { Part } from './ran.ts'

/** What is wrong with the parts, and what is only to be said: which file takes another time than `how-long.ts` has. */
export const looked = (parts: readonly Part[], files: readonly string[], seconds: Readonly<Record<string, number>> = SECONDS): { wrong: string[]; said: string[] } => {
  const wrong: string[] = []
  const of = parts[0]?.of ?? 0
  const those = parts.map(({ part }) => part).sort((one, other) => one - other)
  if (of === 0 || those.join() !== Array.from({ length: of }, (_, nth) => nth + 1).join() || parts.some((one) => one.of !== of)) wrong.push(`Of ${of} parts, there are ${those.join(', ') || 'none'}`)

  const all = new Set(parts.flatMap((one) => one.all))
  const ran = parts.flatMap((one) => one.ran.map((what) => ({ ...what, part: one.part })))
  for (const what of [...all].sort()) {
    const where = ran.filter((one) => one.what === what).map(({ part }) => part)
    if (where.length === 0) wrong.push(`${what}: ran in no part`)
    if (where.length > 1) wrong.push(`${what}: ran in parts ${where.join(' and ')}`)
  }
  for (const { what } of ran) if (!all.has(what)) wrong.push(`${what}: ran, and isn’t among those there are`)
  // The parts say themselves what there is: a file that none of them knows of is found by its name.
  for (const file of files) if (!ran.some((one) => one.file === file)) wrong.push(`${file}: is a test file that ran nowhere`)
  for (const file of Object.keys(seconds)) if (!files.includes(file.split(',')[0])) wrong.push(`${file}: is in how-long.ts, and is no test file`)

  const said = ran
    .map(({ what, file, day, seconds: took }) => ({ what, took, was: secondsOf(file, day, seconds) }))
    .filter(({ took, was }) => took > was * 2 + 10 || took < was / 3 - 5)
    .map(({ what, took, was }) => `${what}: took ${took} s, and counts as ${was} in how-long.ts`)
  return { wrong: [...new Set(wrong)], said }
}
