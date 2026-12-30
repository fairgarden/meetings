import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Regular } from '@fairgarden/meetings/lib/times'

const documents = vi.hoisted(() => ({ regular: null as unknown }))
vi.mock('@fairgarden/meetings/lib/planning-rules', async (own) => ({ ...(await own<typeof import('@fairgarden/meetings/lib/planning-rules')>()), regularDayOf: async () => documents.regular as Regular | null }))
vi.mock('@fairgarden/meetings/lib/bodies', async (own) => ({ ...(await own<typeof import('@fairgarden/meetings/lib/bodies')>()), bodiesOf: async () => [{ ref: 'committee:tool', name: 'Tool Committee' }] }))

const { LocaleNew } = await import('@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/new/_locales')
const { askAboutSeason, regularFacts } = await import('@fairgarden/meetings/lib/season')

const site = { tenant: '11th.garden', baseUrl: 'https://11th.garden' } as never
const MONDAY: Regular = { often: 'monthly', week: 'second', day: 'monday', starts: '18:30' }
const MARCH_TO_OCTOBER = ['march', 'april', 'may', 'june', 'july', 'august', 'september', 'october'] as const
const words = { locale: 'en' } as const

beforeEach(() => {
  documents.regular = { ...MONDAY, months: MARCH_TO_OCTOBER }
})

describe('the day somebody meets, through a season', () => {
  const says = (more: Partial<Regular>) => LocaleNew.RegularDay.text(regularFacts({ ...MONDAY, ...more }, 'en'), words)
  const because = (more: Partial<Regular>) => LocaleNew.BecauseDocuments.text(regularFacts({ ...MONDAY, ...more }, 'en'), words)

  it('is said with its months, from the first to the last where they are in a row', async () => {
    expect(await Promise.all([says({}), says({ months: MARCH_TO_OCTOBER }), says({ months: ['march', 'may', 'july', 'september'] }), says({ often: 'quarterly', months: ['march', 'june', 'september'] }), says({ often: 'quarterly' })])).toEqual([
      'Meets on the second Monday of every month',
      'Meets on the second Monday of every month from March to October',
      'Meets on the second Monday of every other month from March to September',
      'Meets on the second Monday of March, June, and September',
      'Meets on the second Monday of January, April, July, and October',
    ])
    expect(await Promise.all([says({ often: 'weekly', week: null }), says({ often: 'weekly', week: null, months: MARCH_TO_OCTOBER }), says({ months: ['november', 'december', 'january', 'february'] }), says({ months: ['march', 'april'] })])).toEqual([
      'Meets every Monday',
      'Meets every Monday from March to October',
      'Meets on the second Monday of every month from November to February',
      'Meets on the second Monday of March and April',
    ])
  })

  it('is why a day is offered', async () => {
    expect(await Promise.all([because({}), because({ months: MARCH_TO_OCTOBER }), because({ often: 'weekly', week: null, months: MARCH_TO_OCTOBER }), because({ months: ['march', 'june'] })])).toEqual([
      'The second Monday, as in your documents.',
      'The second Monday of every month from March to October, as in your documents.',
      'Every Monday from March to October, as in your documents.',
      'The second Monday of March and June, as in your documents.',
    ])
  })
})

describe('a meeting in a month they do not meet in', () => {
  const asks = (more: Partial<Parameters<typeof askAboutSeason>[1]>) => askAboutSeason(site, { body: 'membership', kind: 'regular', day: '2027-12-13', ...more }, 'en')

  it('is asked about, and is not refused', async () => {
    expect(await asks({})).toBe('Your members meet from March to October. Hold this one all the same?')
    expect(await asks({ body: 'committee:tool' })).toBe('The Tool Committee meets from March to October. Hold this one all the same?')
    documents.regular = { ...MONDAY, months: ['march', 'june', 'september'] }
    expect(await asks({ kind: 'annual' })).toBe('Your members meet in March, June, and September. Hold this one all the same?')
  })

  it('is asked of no other month, of nobody without one, and of no meeting that is called for something', async () => {
    expect([await asks({ day: '2027-10-01' }), await asks({ kind: 'special' })]).toEqual([undefined, undefined])
    documents.regular = MONDAY
    expect(await asks({})).toBeUndefined()
    documents.regular = null
    expect(await asks({})).toBeUndefined()
  })
})
