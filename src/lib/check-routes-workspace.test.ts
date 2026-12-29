import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findingsFor, isScanned } from './check-routes.ts'

const PACKAGES = ['apps/api', 'apps/web', 'packages/ui']

const FILES: Record<string, string> = {
  'docs/ARCHITECTURE.md': '# Architettura\n',
  'apps/api/package.json': '{}\n',
  'apps/api/drizzle.config.ts': 'export default {}\n',
  'apps/api/src/index.ts': 'export {}\n',
  'apps/api/docs/GUIDA.md': '# Guida\n',
  'packages/ui/package.json': '{}\n',
  'packages/ui/src/index.ts': 'export {}\n',
  'packages/ui/README.md': '# ui\n\n## Uso\n',
}

const original = process.cwd()
let root = ''

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'officina-routes-'))
  spawnSync('git', ['init', '--quiet'], { cwd: root })
  for (const [path, content] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  process.chdir(root)
})

afterAll(() => {
  process.chdir(original)
  rmSync(root, { recursive: true, force: true })
})

const messages = (path: string, source: string, packages: readonly string[] = PACKAGES) =>
  findingsFor(path, source, packages).map(({ message }) => message)

describe('check:routes in un monorepo', () => {
  it('verifica dalla radice i percorsi del workspace e cerca i nomi nei pacchetti', () => {
    const source = [
      '`apps/api/src/index.ts` e `apps/api/src/gone.ts`, configurate da `drizzle.config.ts`.',
      '`packages/ui/README.md` § Uso. Non `packages/ui/README.md` § Assente.',
    ].join('\n')

    expect(messages('docs/ARCHITECTURE.md', source)).toEqual([
      'percorso che non è nel repository: apps/api/src/gone.ts',
      'sezione che non esiste: packages/ui/README.md § assente',
    ])
  })

  it('senza pacchetti i percorsi del workspace non si riconoscono e i nomi si cercano solo alla radice', () => {
    const source = '`apps/api/src/gone.ts`, configurate da `drizzle.config.ts`.'

    expect(messages('docs/ARCHITECTURE.md', source, [])).toEqual([
      'percorso che non è nel repository: drizzle.config.ts',
    ])
  })

  it('risolve dalla radice del pacchetto un percorso scritto dentro il pacchetto, e se lì manca dalla radice', () => {
    const source = '`src/index.ts`, `src/missing.ts`, `docs/ARCHITECTURE.md` e `apps/api/src/index.ts`.'

    expect(messages('packages/ui/README.md', source)).toEqual([
      'percorso che non è nel repository: packages/ui/src/missing.ts',
    ])
  })

  it('cerca un nome anche nei documenti del pacchetto di chi cita', () => {
    expect(messages('apps/api/README.md', 'Vedi `GUIDA.md` e `ASSENTE.md`.')).toEqual([
      'percorso che non è nel repository: ASSENTE.md',
    ])
  })

  it('lascia fuori un percorso abbreviato con un segmento `...`, che non nomina un file', () => {
    expect(messages('docs/ARCHITECTURE.md', 'Lo schema sta in `apps/api/.../http/routes.ts`.')).toEqual([])
    expect(messages('docs/ARCHITECTURE.md', 'Le pagine stanno in `src/.../pages/index.astro`.', [])).toEqual([])
  })

  it('lascia stare nomi e link nel contenuto del sito di un pacchetto', () => {
    expect(messages('apps/web/src/content/en/post.md', 'See [the guide](./missing.md) and `GUIDE.md`.')).toEqual([])
  })

  it('lascia fuori le fonti del cliente di un pacchetto, come documento e come destinazione', () => {
    expect(isScanned('apps/web/docs/sources/brief.md', PACKAGES)).toBe(false)
    expect(isScanned('apps/web/README.md', PACKAGES)).toBe(true)
    expect(messages('docs/ARCHITECTURE.md', 'Il brief sta in `apps/web/docs/sources/brief.md`.')).toEqual([])
  })
})
