import type { Seats } from '@fairgarden/meetings/lib/bodies'
import type { Who } from '@fairgarden/meetings/lib/rights'

/** The garden's people of `e2e/neighbors.ts`, with what they sit on, as `whoIs` has them. */

const seats = (more: Partial<Seats> = {}): Seats => ({ bodies: ['membership'], chairs: [], keepsMinutes: [], officer: false, ...more })
const WHOLE = ['membership', 'board', 'executive'] as const

export const ana: Who = { sub: 'ana', seats: seats({ bodies: [...WHOLE], chairs: [...WHOLE], officer: true }) }
export const ben: Who = { sub: 'ben', seats: seats({ bodies: [...WHOLE], keepsMinutes: [...WHOLE], officer: true }) }
export const dan: Who = { sub: 'dan', seats: seats({ bodies: ['membership', 'committee:tool'], chairs: ['committee:tool'] }) }
export const eva: Who = { sub: 'eva', seats: seats({ bodies: ['membership', 'committee:tool'] }) }
export const finn: Who = { sub: 'finn', seats: seats() }
/** The vice president, who books the places: see `withVera`. */
export const vera: Who = { sub: 'vera', seats: seats({ bodies: [...WHOLE], officer: true }) }
