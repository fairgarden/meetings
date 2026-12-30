import { randomInt } from 'node:crypto'

/**
 * What a meeting goes by: six letters and numbers, short enough to type from
 * the screen in the room. None of them is taken for another, so there is no 0
 * beside an o, and no 1 beside an l or an i. There is always a number, so that
 * none is the address of a page of this app's.
 */

const LETTERS = 'abcdefghjkmnpqrstuvwxyz'
const NUMBERS = '23456789'
const LENGTH = 6

const oneOf = (those: string) => those[randomInt(those.length)]

export const newCode = (): string => {
  const code = Array.from({ length: LENGTH }, () => oneOf(LETTERS + NUMBERS))
  if (!code.some((one) => NUMBERS.includes(one))) code[randomInt(LENGTH)] = oneOf(NUMBERS)
  return code.join('')
}

export const isCode = (value: unknown): value is string => typeof value === 'string' && new RegExp(`^(?=.*[${NUMBERS}])[${LETTERS}${NUMBERS}]{${LENGTH}}$`).test(value)
