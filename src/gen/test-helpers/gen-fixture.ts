// I punti di aggancio vengono dal progetto di prova, che li copia da `vetrina`. Che il progetto
// vero li abbia ancora lo verifica `officina doctor`, non questi test.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { FIXTURE_ROOT } from '../../test-fixture.ts'

const HOOK_POINTS = [
  'src/lib/schemas/homepage/index.ts',
  'src/lib/homepage.ts',
  'src/pages/index.astro',
  'src/content.config.ts',
  'src/i18n/strings/it.ts',
] as const

const roots: string[] = []

function write(root: string, rel: string, content: string): void {
  const target = join(root, rel)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}

export function makeRoot(overrides: Record<string, string | null> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'gen-fixture-'))
  roots.push(root)
  for (const rel of HOOK_POINTS) {
    write(root, rel, readFileSync(join(FIXTURE_ROOT, rel), 'utf8'))
  }
  for (const [rel, content] of Object.entries(overrides)) {
    if (content === null) rmSync(join(root, rel), { force: true })
    else write(root, rel, content)
  }
  return root
}

export function read(root: string, rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

/** Da chiamare in afterEach: altrimenti gli alberi temporanei sopravvivono al processo. */
export function cleanupRoots(): void {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
}

// I due registri nella forma del README di @elia97/pannello.
export const PANEL_PAGES = 'src/lib/panel/pages.ts'
export const PANEL_COLLECTIONS = 'src/lib/panel/collections.ts'

export const panelRegistries = (): Record<string, string> => ({
  [PANEL_PAGES]: `import { definePanelPages } from '@elia97/pannello'

import { heroSectionSchema } from '@/lib/schemas/homepage/hero'

export const pages = definePanelPages({
  homepage: {
    title: 'Homepage',
    sections: {
      hero: { title: 'Hero', file: 'src/content/homepage/hero.yml', schema: heroSectionSchema() },
    },
  },
})
`,
  [PANEL_COLLECTIONS]: `import { definePanelCollections } from '@elia97/pannello'

export const collections = definePanelCollections({})
`,
})

export const names = (camel: string, kebab = camel) => ({
  camel,
  kebab,
  pascal: `${camel[0]?.toUpperCase()}${camel.slice(1)}`,
})
