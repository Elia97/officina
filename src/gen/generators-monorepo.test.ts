import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { main as genIcons } from './icons.ts'
import { main as gen } from './run.ts'

const original = process.cwd()
const roots: string[] = []

afterEach(() => {
  vi.restoreAllMocks()
  process.chdir(original)
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function monorepo(): string {
  const root = mkdtempSync(join(tmpdir(), 'officina-gen-monorepo-'))
  roots.push(root)
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n')
  mkdirSync(join(root, 'apps/web'), { recursive: true })
  writeFileSync(join(root, 'apps/web/package.json'), '{}\n')
  return root
}

describe('i generatori in un monorepo', () => {
  it.each([
    ['gen', () => gen(['component', 'Card'])],
    ['gen icons', () => genIcons()],
  ])('%s si ferma prima di caricare la configurazione e di scrivere', async (_, command) => {
    const root = monorepo()
    writeFileSync(join(root, 'officina.config.mjs'), 'throw new Error("caricata")\n')
    process.chdir(root)
    const said: string[] = []
    vi.spyOn(console, 'error').mockImplementation((line: string) => void said.push(line))

    expect(await command()).toBe(1)
    expect(said.join('\n')).toContain('Questo è un monorepo')
  })
})
