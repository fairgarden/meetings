import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

/*
 * Only a page can ask which language it is in: in an action, and in whatever
 * an action calls, a message that isn't told a language has the whole form
 * answered with an error. So everything in `lib`, and every action, says it.
 */
const ROOT = join(import.meta.dirname, '..')
const filesOf = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => join(ROOT, folder, name))

/** The messages in a file that are read without a language, by their line. */
const withoutALanguage = (path: string): string[] => {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const look = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'text' && /^Locale/.test(node.expression.expression.getText(file)) && node.arguments.length < 2) {
      found.push(`${relative(ROOT, path)}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1} ${node.getText(file).slice(0, 80)}`)
    }
    ts.forEachChild(node, look)
  }
  look(file)
  return found
}

it('says which language it means wherever no page is there to say it', () => {
  const actions = filesOf('app').filter((path) => /^['"]use server['"]/m.test(readFileSync(path, 'utf8')))
  expect(actions.length).toBeGreaterThan(10)
  expect([...filesOf('lib'), ...actions].flatMap(withoutALanguage)).toEqual([])
})
