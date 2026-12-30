import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import ts from 'typescript'
import { afterEach, expect, it } from 'vitest'

/*
 * What is only there in a browser is an error on the server, and one that shows
 * only once that part of a page is drawn: a hook, or whatever else a file with
 * `'use client'` exports, where it is called and not rendered. So every file
 * that is drawn on the server is looked through: those that Next begins with,
 * and all that they import, up to where a file says that it is for a browser.
 * It is found by its name, by that of all a file has (`link.useLocale()`), and
 * through files that only pass it on. One that is kept under another name first
 * is not, and neither is what a package has for a browser and is no hook.
 */
const ROOT = join(import.meta.dirname, '..')
const OURS = '@fairgarden/meetings/'
/** What Next draws or calls by itself. */
const BEGINS = /\/(page|layout|not-found|default|template|loading|route|instrumentation)\.tsx?$/
/** React has these on the server too. */
const ANYWHERE = ['useId', 'useMemo', 'useCallback', 'useDebugValue']

interface Imported {
  from: string
  name: string
}
interface Source {
  file: ts.SourceFile
  isClient: boolean
  isAction: boolean
  /** What is imported to be used, by the name it has here: from where, and `*` for all of it. */
  names: Map<string, Imported>
  /** What it passes on of another, by the name it has from here on. */
  passes: Map<string, Imported>
  /** Of what others it passes on everything. */
  all: string[]
  /** What it makes itself for others. */
  makes: Set<string>
  /** Every file it takes in. */
  from: string[]
}
const sources = new Map<string, Source>()
/** Files that are only here, to see that each way is found. */
const made = new Map<string, string>()
const sourceOf = (path: string): Source => {
  const known = sources.get(path)
  if (known) return known
  const text = made.get(path) ?? readFileSync(path, 'utf8')
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
  const says = (what: string) => file.statements.some((one) => ts.isExpressionStatement(one) && ts.isStringLiteral(one.expression) && one.expression.text === what)
  const [names, passes]: Source['names'][] = [new Map(), new Map()]
  const [from, all]: string[][] = [[], []]
  const makes = new Set<string>()
  const look = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause
      const [where, named] = [node.moduleSpecifier.text, clause?.namedBindings]
      const those = named && ts.isNamedImports(named) ? named.elements.filter(({ isTypeOnly }) => !isTypeOnly) : []
      const isType = clause?.phaseModifier === ts.SyntaxKind.TypeKeyword
      if (!isType && (!clause || clause.name || those.length > 0 || (named && ts.isNamespaceImport(named)))) from.push(where)
      if (isType) return
      if (clause?.name) names.set(clause.name.text, { from: where, name: 'default' })
      if (named && ts.isNamespaceImport(named)) names.set(named.name.text, { from: where, name: '*' })
      for (const one of those) names.set(one.name.text, { from: where, name: (one.propertyName ?? one.name).text })
    }
    if (ts.isExportDeclaration(node) && !node.isTypeOnly) {
      const where = node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : undefined
      if (where !== undefined) from.push(where)
      const those = node.exportClause
      if (those && ts.isNamedExports(those))
        for (const { name, propertyName } of those.elements) {
          const own = (propertyName ?? name).text
          const its = where === undefined ? names.get(own) : { from: where, name: own }
          if (its) passes.set(name.text, its)
          else makes.add(name.text)
        }
      else if (where !== undefined && those) passes.set(those.name.text, { from: where, name: '*' })
      else if (where !== undefined) all.push(where)
    }
    if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)) {
      if (ts.isVariableStatement(node)) for (const { name } of node.declarationList.declarations) makes.add(name.getText(file))
      else if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name) makes.add(node.name.text)
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(node.arguments[0])) from.push(node.arguments[0].text)
    ts.forEachChild(node, look)
  }
  look(file)
  const source: Source = { file, isClient: says('use client'), isAction: says('use server'), names, passes, all, makes, from }
  sources.set(path, source)
  return source
}

/** The file of ours that is meant, if it is one. */
const ourFile = (from: string, by: string): string | undefined => {
  const at = from.startsWith(OURS) ? join(ROOT, from.slice(OURS.length)) : from.startsWith('.') ? join(dirname(by), from) : undefined
  return at && [at, `${at}.ts`, `${at}.tsx`, join(at, 'index.ts'), join(at, 'index.tsx')].find((one) => /\.tsx?$/.test(one) && (made.has(one) || (existsSync(one) && statSync(one).isFile())))
}

/** Whether something that a file takes from another is only there in a browser: a package is only known by what a hook is called. */
const isOfBrowser = ({ from, name }: Imported, by: string): boolean => {
  const its = ourFile(from, by)
  if (!its) return /^use[A-Z]/.test(name) && !ANYWHERE.includes(name)
  const { isClient, passes, all, makes } = sourceOf(its)
  if (isClient) return true
  const passed = passes.get(name)
  if (passed) return isOfBrowser(passed, its)
  return !makes.has(name) && all.some((other) => {
    const further = ourFile(other, its)
    return (!further || sourceOf(further).makes.has(name) || sourceOf(further).passes.has(name) || sourceOf(further).all.length > 0) && isOfBrowser({ from: other, name }, its)
  })
}

/** What a file that is drawn on the server calls of what is only there in a browser, by its line. */
const callsOf = (path: string): string[] => {
  const { file, names } = sourceOf(path)
  const found: string[] = []
  /** By its name, or by one of all that a file or a package has. */
  const calledBy = (its: ts.Expression): Imported | undefined => {
    if (ts.isIdentifier(its)) return names.get(its.text)
    const of = ts.isPropertyAccessExpression(its) && ts.isIdentifier(its.expression) ? names.get(its.expression.text) : undefined
    // `React.useState()`, where that is all of it, or the one thing it is named by.
    return of && (of.name === '*' || (of.name === 'default' && !ourFile(of.from, path))) ? { from: of.from, name: (its as ts.PropertyAccessExpression).name.text } : undefined
  }
  const look = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const called = calledBy(node.expression)
      if (called && isOfBrowser(called, path)) found.push(`${relative(ROOT, path)}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1} ${node.expression.getText(file)}`)
    }
    ts.forEachChild(node, look)
  }
  look(file)
  return found
}

const filesOf = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name) && !name.endsWith('.d.ts'))
    .map((name) => join(ROOT, folder, name))

afterEach(() => made.clear())

it('finds it by its name, by that of all a file has, and through whatever passes it on', () => {
  const at = (name: string) => join(ROOT, 'lib', 'made-up', name)
  const files = {
    'client.ts': "'use client'\nexport const useIt = () => 1\nexport function plain() {}\n",
    'server.ts': 'export const useful = () => 1\nexport function plain() {}\n',
    'passes.ts': "import { useIt } from './client'\nexport { useIt }\nexport { plain as told } from './client'\nexport * as those from './client'\n",
    'passes-all.ts': "export * from './passes'\nexport * from './client'\nexport * from './server'\nexport const own = () => 1\n",
    'page.tsx': [
      "import * as React from 'react'",
      "import Whole, { useId, useState as state } from 'react'",
      "import * as client from './client'",
      "import { useIt, told } from './passes'",
      "import { useIt as further, useful, own } from './passes-all'",
      "import * as server from './server'",
      'React.useState(1)',
      'Whole.useEffect(() => {})',
      'state(1)',
      'client.useIt()',
      'useIt()',
      'told()',
      'further()',
      'React.useId(); useId(); server.useful(); server.plain(); useful(); own()',
    ].join('\n'),
  }
  for (const [name, text] of Object.entries(files)) made.set(at(name), text)
  expect(callsOf(at('page.tsx')).map((one) => one.split(' ')[1])).toEqual(['React.useState', 'Whole.useEffect', 'state', 'client.useIt', 'useIt', 'told', 'further'])
})

it('calls nothing on the server that is only there in a browser', () => {
  const begins = [...filesOf('app'), ...filesOf('lib')].filter((path) => (path.startsWith(join(ROOT, 'app')) && BEGINS.test(path)) || sourceOf(path).isAction)
  const drawn = new Set<string>()
  const next = [...begins]
  while (next.length > 0) {
    const path = next.pop()!
    if (drawn.has(path) || sourceOf(path).isClient) continue
    drawn.add(path)
    next.push(...sourceOf(path).from.flatMap((from) => ourFile(from, path) ?? []))
  }
  // The pages, and nearly all that is not for a browser alone.
  expect(drawn.size).toBeGreaterThan(300)
  expect([...drawn].flatMap(callsOf).sort()).toEqual([])
})
