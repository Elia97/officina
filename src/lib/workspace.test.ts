import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { locate, workspaceDirs, workspaceNote, workspacePackages } from './workspace.ts'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function repository(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'officina-workspace-'))
  roots.push(root)
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  return root
}

const PACKAGE = '{ "name": "pacchetto" }\n'

describe('workspacePackages', () => {
  it('non trova pacchetti senza pnpm-workspace.yaml', () => {
    expect(workspacePackages(repository({ 'package.json': PACKAGE }))).toEqual([])
  })

  it('non trova pacchetti in un file con le sole impostazioni di pnpm, come quello di vetrina', () => {
    const root = repository({ 'pnpm-workspace.yaml': 'allowBuilds:\n  esbuild: true\n', 'src/package.json': PACKAGE })

    expect(workspacePackages(root)).toEqual([])
  })

  it('non trova pacchetti in un file vuoto o con `packages:` che non è un elenco', () => {
    expect(workspacePackages(repository({ 'pnpm-workspace.yaml': '' }))).toEqual([])
    expect(workspacePackages(repository({ 'pnpm-workspace.yaml': 'packages: apps/*\n' }))).toEqual([])
  })

  it('tiene le cartelle con un package.json, in ordine', () => {
    const root = repository({
      'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n  - 'apps/*'\n  - 42\n",
      'apps/web/package.json': PACKAGE,
      'apps/api/package.json': PACKAGE,
      'apps/bozze/note.md': '# Note\n',
      'apps/README.md': '# App\n',
      'packages/ui/package.json': PACKAGE,
    })

    expect(workspacePackages(root)).toEqual(['apps/api', 'apps/web', 'packages/ui'])
  })

  it('toglie le voci con il punto esclamativo, la radice e le dipendenze installate', () => {
    const root = repository({
      'pnpm-workspace.yaml': "packages:\n  - '.'\n  - 'packages/**'\n  - '!packages/prove/**'\n",
      'package.json': PACKAGE,
      'packages/ui/package.json': PACKAGE,
      'packages/ui/node_modules/react/package.json': PACKAGE,
      'packages/prove/uno/package.json': PACKAGE,
    })

    expect(workspacePackages(root)).toEqual(['packages/ui'])
  })

  it('non trova pacchetti quando ci sono solo esclusioni', () => {
    const root = repository({ 'pnpm-workspace.yaml': "packages:\n  - '!apps/*'\n", 'apps/web/package.json': PACKAGE })

    expect(workspacePackages(root)).toEqual([])
  })
})

describe('locate', () => {
  const packages = ['apps/api', 'packages/ui', 'packages/ui/icone']

  it('lascia alla radice un percorso fuori dai pacchetti', () => {
    expect(locate('docs/ARCHITECTURE.md', packages)).toEqual({ base: '', local: 'docs/ARCHITECTURE.md' })
    expect(locate('apps/api2/src/index.ts', packages)).toEqual({ base: '', local: 'apps/api2/src/index.ts' })
  })

  it('dà il pacchetto e il percorso dentro di lui', () => {
    expect(locate('apps/api/src/index.ts', packages)).toEqual({ base: 'apps/api/', local: 'src/index.ts' })
  })

  it('sceglie il pacchetto più interno, in qualunque ordine siano elencati', () => {
    const inner = { base: 'packages/ui/icone/', local: 'src/a.ts' }
    expect(locate('packages/ui/icone/src/a.ts', packages)).toEqual(inner)
    expect(locate('packages/ui/icone/src/a.ts', [...packages].reverse())).toEqual(inner)
  })
})

describe('workspaceDirs', () => {
  it('dà le cartelle in cima ai pacchetti, una volta sola', () => {
    expect(workspaceDirs(['apps/api', 'apps/web', 'packages/ui', 'tools'])).toEqual(['apps', 'packages', 'tools'])
  })
})

describe('workspaceNote', () => {
  it('tace in un progetto singolo', () => {
    expect(workspaceNote([])).toBe('')
  })

  it('conta i pacchetti', () => {
    expect(workspaceNote(['apps/api'])).toBe(', alla radice e in un pacchetto del workspace')
    expect(workspaceNote(['apps/api', 'apps/web'])).toBe(', alla radice e in 2 pacchetti del workspace')
  })
})
