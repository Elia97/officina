import { describe, expect, it, vi } from 'vitest'

import type { ProjectFiles } from './alignment.ts'
import { monorepoSections } from './doctor-sections.ts'
import { readRequiredChecks } from './required-checks.ts'

vi.mock('./required-checks.ts', async (original) => ({
  ...(await original<typeof import('./required-checks.ts')>()),
  readRequiredChecks: vi.fn(),
}))

const CI = 'jobs:\n  build:\n    runs-on: ubuntu-latest\n'
const FILES: ProjectFiles = {
  paths: ['.github/workflows/ci.yml'],
  read: (path) => (path === '.github/workflows/ci.yml' ? CI : undefined),
}

const workflows = () => {
  const found = monorepoSections(FILES, {}, undefined, ['apps/web']).find(({ title }) => title.startsWith('workflow'))
  if (found === undefined || 'off' in found) throw new Error('sezione dei workflow assente')
  return found
}

describe('la sezione dei workflow e il ruleset di main', () => {
  it('confronta i controlli che il ruleset chiede con i job dei workflow', () => {
    vi.mocked(readRequiredChecks).mockReturnValue({ contexts: ['ci'] })

    const { gaps, notes } = workflows()

    expect(gaps.map(({ message }) => message).join('\n')).toContain('chiede il controllo «ci»')
    expect(notes).toEqual([])
  })

  it('senza il ruleset salta il confronto e lo dice in una nota', () => {
    vi.mocked(readRequiredChecks).mockReturnValue({ error: 'gh non autenticato' })

    const { notes } = workflows()

    expect(notes).toEqual([
      'ruleset di `main` non letto, i controlli che chiede non si confrontano: gh non autenticato',
    ])
  })
})
