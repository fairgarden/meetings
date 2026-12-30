import { nameOfBody } from '@fairgarden/meetings/lib/bodies'
import type { Who } from '@fairgarden/meetings/lib/rights'

/** The committees somebody heads, by their names: they speak for each of them. */
export const headedBy = ({ seats }: Who): string[] => seats.chairs.flatMap((ref) => (ref.startsWith('committee:') ? (nameOfBody(ref, []) ?? []) : []))
