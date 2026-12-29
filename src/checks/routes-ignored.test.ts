import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { main as checkRoutes } from './routes.ts'

const original = process.cwd()
const roots: string[] = []

afterEach(() => {
  vi.restoreAllMocks()
  process.chdir(original)
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

const BUILT = 'apps/api/dist/vercel/index.js'

const write = (path: string, content: string) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

function monorepo(architecture: string): void {
  const root = mkdtempSync(join(tmpdir(), 'officina-routes-ignored-'))
  roots.push(root)
  process.chdir(root)
  write('.gitignore', 'dist/\n')
  write('pnpm-workspace.yaml', "packages:\n  - 'apps/*'\n")
  write('apps/api/package.json', '{}\n')
  write('apps/api/src/index.ts', 'export {}\n')
  write('docs/guides/seo.md', '# SEO\n\n## Titoli\n')
  write('docs/ARCHITECTURE.md', architecture)
  execFileSync('git', ['init', '--quiet'])
  execFileSync('git', ['add', '--all'])
}

function run(): { exitCode: number; errors: string[] } {
  const lines: string[] = []
  const spy = vi.spyOn(console, 'log').mockImplementation((line: string) => void lines.push(line))
  const exitCode = checkRoutes(['--format', 'text'])
  spy.mockRestore()
  return { exitCode, errors: lines.filter((line) => line.includes('✗')).map((line) => line.trim()) }
}

describe('check:routes su un file che nasce dalla build', () => {
  it.each([
    ['per percorso', `L'API parte da \`${BUILT}\`.\n`, BUILT],
    ['con un link', `Vedi [la build](../${BUILT}).\n`, BUILT],
    ['con un link alla cartella', 'Vedi [la build](../apps/api/dist/).\n', 'apps/api/dist/'],
  ])('dà lo stesso errore prima e dopo la build, citato %s', (_, architecture, target) => {
    monorepo(architecture)
    const before = run()
    write(BUILT, 'export {}\n')
    const after = run()

    expect(after).toEqual({
      exitCode: 1,
      errors: [`✗ docs/ARCHITECTURE.md:1: percorso che non è nel repository: ${target}`],
    })
    expect(after).toEqual(before)
  })

  it('segnala anche la sezione di un Markdown ignorato', () => {
    monorepo('Vedi `report.md` § Esito.\n')
    write('.gitignore', 'report.md\n')
    write('report.md', '# Report\n\n## Esito\n')

    expect(run().errors).toEqual(['✗ docs/ARCHITECTURE.md:1: sezione in un file che non è nel repository: report.md'])
  })

  it('non preferisce un file ignorato accanto a chi cita a quello tracciato con lo stesso nome', () => {
    monorepo('# Architettura\n')
    write('.gitignore', 'apps/api/docs/\n')
    write('apps/api/docs/guides/seo.md', '# Generato\n')
    write('apps/api/README.md', 'Vedi `docs/guides/seo.md` § Titoli.\n')

    expect(run()).toEqual({ exitCode: 0, errors: [] })
  })
})

describe('check:routes su ciò che è nel repository', () => {
  it('segue i file tracciati, le sezioni e le cartelle, anche la radice', () => {
    monorepo(
      '`apps/api/src/index.ts`, `docs/guides/seo.md` § Titoli, [guide](guides/), [guide](guides), [radice](..) e `./docs/guides/seo.md` § Titoli.\n',
    )

    expect(run()).toEqual({ exitCode: 0, errors: [] })
  })

  it('accetta un file nuovo non ancora aggiunto, e respinge uno tracciato e cancellato dal disco', () => {
    monorepo('`apps/api/src/new.ts` e `apps/api/src/index.ts`.\n')
    write('apps/api/src/new.ts', 'export {}\n')
    rmSync('apps/api/src/index.ts')

    expect(run().errors).toEqual(['✗ docs/ARCHITECTURE.md:1: percorso che non è nel repository: apps/api/src/index.ts'])
  })
})
