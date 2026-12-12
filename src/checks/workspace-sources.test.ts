import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { main as checkComments } from './comments.ts'
import { main as checkLanguage } from './language.ts'

const original = process.cwd()
const roots: string[] = []

afterEach(() => {
  vi.restoreAllMocks()
  process.chdir(original)
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

const ENGLISH = 'The members are invited to the market, and they will open it with the others.'

function monorepo(): void {
  const root = mkdtempSync(join(tmpdir(), 'officina-workspace-sources-'))
  roots.push(root)
  const files: Record<string, string> = {
    'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - 'packages/*'\n",
    'apps/web/package.json': '{}\n',
    'apps/web/src/lib/market.ts': `// ${ENGLISH}\nexport const market = 1\n`,
    'apps/web/src/content/news/en/market.md': `---\ntitle: Market\n---\n\n${ENGLISH}\n`,
    'apps/web/src/i18n/strings/en.ts': `// ${ENGLISH}\nexport const en = {}\n`,
    'packages/ui/package.json': '{}\n',
    'packages/ui/src/button.ts':
      '// Il bottone eredita il colore dal tema.\n// Il bordo segue la pagina.\n// Il testo resta.\nexport const button = 1\n',
  }
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  // trackedAndUntracked (src/lib/git.ts) muore con «fatal: not a git repository» fuori da un repository.
  spawnSync('git', ['init', '--quiet'], { cwd: root })
  process.chdir(root)
}

function output(): string[] {
  const lines: string[] = []
  vi.spyOn(console, 'log').mockImplementation((line: string) => void lines.push(line))
  return lines
}

describe('i controlli dei sorgenti in un monorepo', () => {
  it('check:language legge il codice dei pacchetti, senza il copy e i dizionari di un pacchetto', () => {
    monorepo()
    const lines = output()

    expect(checkLanguage([])).toBe(1)
    const text = lines.join('\n')
    expect(text).toContain('alla radice e in 2 pacchetti del workspace')
    expect(text).toContain('apps/web/src/lib/market.ts')
    expect(text).not.toContain('src/content/')
    expect(text).not.toContain('src/i18n/')
  })

  it('check:comments guarda i sorgenti dei pacchetti', () => {
    monorepo()
    const lines = output()

    expect(checkComments(['--strict'])).toBe(1)
    expect(lines.join('\n')).toContain('packages/ui/src/button.ts:1: blocco di 3 righe di prosa')
  })
})
