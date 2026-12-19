import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

import { type Answers, actionsFor, addActions, type FakePlop, registerWith } from './fake-plop.ts'

// plop non riesporta handlebars: i template li rende quello di node-plop, una sua dipendenza.
const fromPlop = createRequire(createRequire(import.meta.url).resolve('plop/package.json'))
const handlebars = createRequire(fromPlop.resolve('node-plop/package.json'))('handlebars')

const HELPERS = ['camelCase', 'dashCase', 'pascalCase'] as const

export function generate(define: (plop: FakePlop) => void, name: string, answers: Answers): Record<string, string> {
  const { plop, config } = registerWith(define, name)
  const engine = handlebars.create()
  for (const helper of HELPERS) engine.registerHelper(helper, plop.getHelper(helper))
  return Object.fromEntries(
    addActions(actionsFor(config, answers)).map(({ path, templateFile, data }) => {
      const source = readFileSync(new URL(`../${templateFile}`, import.meta.url), 'utf8')
      return [path, engine.compile(source)({ ...data, ...answers }) as string]
    }),
  )
}
