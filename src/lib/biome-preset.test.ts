import { afterEach, describe, expect, it } from 'vitest'

import { biomeCi, biomeProject, presetPath, removeBiomeProjects } from './test-helpers/biome-project.ts'

const PRESET = presetPath('biome.base.json')

afterEach(removeBiomeProjects)

const project = (files: Record<string, string>) => biomeProject(PRESET, files)

const GENERATED = {
  'drizzle/meta/_journal.json': '{\n  "version": "7"\n}',
  'drizzle/0000_init.sql': 'CREATE TABLE "orders" ("id" serial PRIMARY KEY);\n',
}

describe('il preset di Biome con la versione installata', () => {
  it('si carica senza chiavi sconosciute', () => {
    const { status, output } = biomeCi(project({ 'src/index.ts': 'export const answer = 42\n' }))

    expect(output).not.toMatch(/deserialize|unknown key/i)
    expect(status).toBe(0)
  })

  it('non riformatta YAML e Markdown, che dalla 2.6 Biome formatta di default', () => {
    const { status, output } = biomeCi(
      project({ 'ci.yml': "on:\n  push:\n    tags: ['v*']\n", 'README.md': '| a | b |\n|---|---|\n| uno | due |\n' }),
    )

    expect(output).not.toContain('format')
    expect(status).toBe(0)
  })

  it.each([
    ['cn', "cn('px-2 flex')"],
    ['cva', "cva('px-2 flex')"],
  ])('chiede di ordinare le classi Tailwind dentro %s', (_, call) => {
    const source = `declare const cn: (...c: string[]) => string\ndeclare const cva: (c: string) => string\nexport const classes = ${call}\n`
    const { status, output } = biomeCi(project({ 'src/classes.ts': source }))

    expect(output).toContain('src/classes.ts:3:')
    expect(output).toContain('lint/nursery/useTailwindSortedClasses')
    expect(status).toBe(1)
  })
})

describe('il preset di Biome in un progetto con drizzle', () => {
  it("lascia fuori i file che drizzle-kit genera, anche i JSON senza l'a capo finale", () => {
    const { status, output } = biomeCi(project({ ...GENERATED, 'drizzle.config.ts': 'export default {}\n' }))

    expect(output).not.toContain('drizzle/')
    expect(status).toBe(0)
  })

  it('controlla drizzle.config.ts, che sta alla radice e non in drizzle/', () => {
    const { status, output } = biomeCi(project({ ...GENERATED, 'drizzle.config.ts': 'export default {  }' }))

    expect(status).toBe(1)
    expect(output).toContain('drizzle.config.ts')
  })
})

describe('il preset di Biome e il limite di righe per file', () => {
  const LONG = Array.from({ length: 201 }, (_, index) => `export const value${index} = ${index}\n`).join('')

  it.each(['pages', 'collections'])('non vale per il registro del pannello %s.ts', (name) => {
    const { status, output } = biomeCi(project({ [`src/lib/panel/${name}.ts`]: LONG }))

    expect(output).not.toContain('noExcessiveLinesPerFile')
    expect(status).toBe(0)
  })

  it('vale per gli altri file della stessa cartella', () => {
    const { status, output } = biomeCi(project({ 'src/lib/panel/image-url.ts': LONG }))

    expect(output).toContain('lint/style/noExcessiveLinesPerFile')
    expect(status).toBe(1)
  })
})
