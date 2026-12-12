import { afterEach, describe, expect, it } from 'vitest'

import { biomeCi, biomeProject, presetPath, removeBiomeProjects } from './test-helpers/biome-project.ts'

const PRESET = presetPath('biome.monorepo.json')

afterEach(removeBiomeProjects)

const project = (files: Record<string, string>) => biomeProject(PRESET, files)

const ORDERS = 'apps/api/src/modules/orders'

describe('il preset di Biome del monorepo con la versione installata', () => {
  it('si carica senza chiavi sconosciute, con base.json risolto accanto a sé', () => {
    const { status, output } = biomeCi(project({ 'apps/api/src/index.ts': 'export const answer = 42\n' }))

    expect(output).not.toMatch(/deserialize|unknown key|extends/i)
    expect(status).toBe(0)
  })

  it('lascia fuori i file generati dentro ogni pacchetto', () => {
    const { status, output } = biomeCi(
      project({
        'apps/api/drizzle/meta/_journal.json': '{\n  "version": "7"\n}',
        'apps/api/dist/index.js': 'export const a={  }',
        'apps/backoffice/src/routeTree.gen.ts': 'export const routeTree={  }',
      }),
    )

    expect(output).not.toMatch(/drizzle|dist|routeTree/)
    expect(status).toBe(0)
  })

  it('tiene la regola di base sui file .astro, che non segnala gli import del frontmatter', () => {
    const astro = "---\nimport Card from './card.astro'\n---\n<p>ciao</p>\n"
    const { output } = biomeCi(project({ 'apps/web/src/pages/index.astro': astro }))

    expect(output).not.toContain('noUnusedImports')
  })
})

describe('i gruppi degli import nel monorepo', () => {
  const imports = (lines: string[]) => `${lines.join('\n')}\n\nexport const all = [a, b, c, d]\n`

  it('accetta pacchetti, alias e percorsi in tre gruppi', () => {
    const source = imports([
      "import { a } from 'hono'",
      '',
      "import { b } from '#modules/orders'",
      "import { c } from '@/lib/c'",
      '',
      "import { d } from './d'",
    ])
    const { status, output } = biomeCi(project({ 'apps/api/src/index.ts': source }))

    expect(output).not.toContain('organizeImports')
    expect(status).toBe(0)
  })

  it('chiede di spostare un alias messo prima dei pacchetti', () => {
    const source = imports([
      "import { c } from '@/lib/c'",
      '',
      "import { a } from 'hono'",
      "import { b } from '#modules/orders'",
      "import { d } from './d'",
    ])
    const { status, output } = biomeCi(project({ 'apps/web/src/index.ts': source }))

    expect(output).toContain('assist/source/organizeImports')
    expect(status).toBe(1)
  })
})

describe("i confini dei moduli dell'API", () => {
  const restricted = (path: string, from: string) =>
    biomeCi(project({ [path]: `import { x } from '${from}'\n\nexport const y = x\n` }))

  it('accetta un modulo importato dalla sua porta', () => {
    expect(restricted(`${ORDERS}/application/place-order.ts`, '#modules/catalog').status).toBe(0)
  })

  it.each([
    ['un file interno di un altro modulo', '#modules/catalog/domain/product', "'#modules/<nome>'"],
    ['un percorso che risale di due livelli', '../../catalog/index', 'Due livelli su'],
  ])('rifiuta %s', (_, from, message) => {
    const { status, output } = restricted(`${ORDERS}/application/place-order.ts`, from)

    expect(output).toContain('lint/style/noRestrictedImports')
    expect(output).toContain(message)
    expect(status).toBe(1)
  })

  it('rifiuta un modulo importato da shared, che è il kernel', () => {
    const { status, output } = restricted('apps/api/src/modules/shared/clock.ts', '#modules/orders')

    expect(output).toContain('shared è il kernel')
    expect(status).toBe(1)
  })

  it('in shared tiene anche le regole di tutti i moduli', () => {
    const { status, output } = restricted('apps/api/src/modules/shared/clock.ts', '#modules/orders/domain/order')

    expect(output).toContain("'#modules/<nome>'")
    expect(status).toBe(1)
  })
})
