import { describe, expect, it } from 'vitest'
import { attachedTo, isEmptyReport } from '@fairgarden/meetings/lib/attached'

/** What an item has attached, in the words every page, email and paper has for it. */

type Item = Parameters<typeof attachedTo>[0]
type File = Parameters<typeof attachedTo>[1][number]
const PAGE = '/k7m2qp/items/fence'
const item = (more: Partial<Item> = {}): Item => ({ id: 'fence', meeting: 'k7m2qp', kind: 'motion', report: null, draft: null, ...more })
const pdf = (name: string, of = 'fence'): File => ({ id: name.toLowerCase(), item: of, name: `${name}.pdf`, kind: 'document' })
const photos = (many: number): File[] => Array.from({ length: many }, (_, nth) => ({ id: `photo-${nth}`, item: 'fence', name: `${nth}.jpg`, kind: 'photo' }))
const attached = (files: File[], more: Partial<Item> = {}, onPaper = false) => attachedTo(item(more), files, { locale: 'en', onPaper, isBelow: onPaper })
/** The words of it, as a line. */
const line = async (...asked: Parameters<typeof attached>) => (await attached(...asked))?.list.map(({ after, name }) => after + name).join('')

describe('what an item has attached', () => {
  it('is nothing where nothing is, and never what belongs to another', async () => {
    expect(await attached([])).toBeUndefined()
    expect(await attached([pdf('Quotes', 'hoses')])).toBeUndefined()
  })

  it('is its documents by their names, and its photos by how many there are', async () => {
    expect([await line([pdf('Budget')]), await line(photos(1))]).toEqual(['Budget.pdf', '1\u00a0photo'])
    expect(await line([...photos(3), pdf('Budget'), pdf('Quotes')])).toBe('Budget.pdf, Quotes.pdf, 3\u00a0photos')
    expect((await attached([...photos(3), pdf('Budget'), pdf('Quotes')]))?.list.map(({ to, isFile }) => [to, isFile])).toEqual([['/files/budget', true], ['/files/quotes', true], [`${PAGE}#files`, false]])
  })

  it('names three documents, and counts the others', async () => {
    const [a, b, c, d, e] = ['A', 'B', 'C', 'D', 'E'].map((name) => pdf(name))
    expect(await line([a, b, c])).toBe('A.pdf, B.pdf, C.pdf')
    expect(await line([a, b, c, d])).toBe('A.pdf, B.pdf, C.pdf, and 1\u00a0more')
    expect(await line([a, b, c, d, e, ...photos(2)])).toBe('A.pdf, B.pdf, C.pdf, and 2\u00a0more, 2\u00a0photos')
    expect((await attached([a, b, c, d]))?.list.at(-1)?.to).toBe(`${PAGE}#files`)
  })

  it('names every one on paper, where there is nothing to press', async () => {
    const all = ['A', 'B', 'C', 'D', 'E'].map((name) => pdf(name))
    expect(await line([...all, ...photos(2)], {}, true)).toBe('A.pdf, B.pdf, C.pdf, D.pdf, E.pdf, 2\u00a0photos')
  })

  it('has a report that was written here, and what a draft changes, before the files', async () => {
    const report = { kind: 'report', report: 'We mended the fence.' } as const
    expect(await line([pdf('Budget')], report)).toBe('The report, Budget.pdf')
    expect((await attached([], report))?.list[0].to).toBe(`${PAGE}#report`)
    expect((await attached([], { kind: 'amendment', draft: 'plot-sizes' }))?.list).toMatchObject([{ name: 'The change', to: `${PAGE}/change` }])
    // On paper it is on the same paper.
    expect(await line([pdf('Budget')], report, true)).toBe('The report (below), Budget.pdf')
  })

  it('is counted where there is only room for that', async () => {
    const count = async (...asked: Parameters<typeof attached>) => (await attached(...asked))?.counts
    expect(await count([pdf('Budget'), pdf('Quotes'), ...photos(3)])).toEqual(['2\u00a0documents', '3\u00a0photos'])
    expect(await count([pdf('Budget')], { kind: 'report', report: 'We mended the fence.' })).toEqual(['2\u00a0documents'])
    expect([await count([pdf('Budget')]), await count(photos(1))]).toEqual([['1\u00a0document'], ['1\u00a0photo']])
  })
})

it('is an empty report that has neither words nor a file', () => {
  const report = { ...item({ kind: 'report' }), tasks: null }
  expect([isEmptyReport(report, []), isEmptyReport(report, [pdf('Quotes', 'hoses')])]).toEqual([true, true])
  expect([isEmptyReport({ ...report, report: 'We mended it.' }, []), isEmptyReport(report, [pdf('Budget')]), isEmptyReport({ ...item(), tasks: null }, [])]).toEqual([false, false, false])
  // What a committee is to do is told thing by thing.
  expect(isEmptyReport({ ...report, tasks: [{ title: 'Raking the leaves' }] as never }, [])).toBe(false)
})
