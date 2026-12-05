import { afterEach, describe, expect, it } from 'vitest'

import type { ProjectFiles } from './alignment.ts'
import { readRequiredChecks, requiredCheckGaps, requiredContexts } from './required-checks.ts'
import { cleanFakeGh, useFakeGh } from './test-helpers/fake-gh.ts'

afterEach(cleanFakeGh)

const files = (workflows: Record<string, string>): ProjectFiles => ({
  paths: ['package.json', ...Object.keys(workflows)],
  read: (path) => workflows[path],
})

const CI = `
jobs:
  ci:
    runs-on: ubuntu-latest
  e2e:
    name: Playwright
    strategy:
      matrix:
        browser: [chromium, webkit]
  release:
    name: Release \${{ github.ref_name }}
  shared:
    uses: ./.github/workflows/shared.yml
`

const statusChecks = (checks: unknown[]) => [
  { type: 'deletion' },
  { type: 'required_status_checks', parameters: { required_status_checks: checks } },
]

describe('requiredContexts', () => {
  it('prende i contesti di required_status_checks, lasciando quelli di altre app', () => {
    const rules = statusChecks([
      { context: 'ci' },
      { context: 'Validate PR title', integration_id: 15368 },
      { context: 'Vercel', integration_id: 8329 },
    ])
    expect(requiredContexts(rules)).toEqual(['ci', 'Validate PR title'])
  })

  it('una risposta che non è un elenco di regole non chiede niente', () => {
    expect(requiredContexts({ message: 'Not Found' })).toEqual([])
    expect(requiredContexts([{ type: 'required_status_checks', parameters: {} }])).toEqual([])
  })
})

describe('readRequiredChecks', () => {
  it('legge le regole attive su main', () => {
    const calls = useFakeGh({ FAKE_GH_RULES: JSON.stringify(statusChecks([{ context: 'ci' }])) })
    expect(readRequiredChecks()).toEqual({ contexts: ['ci'] })
    expect(calls()).toEqual(['api repos/{owner}/{repo}/rules/branches/main'])
  })

  it('senza credenziali porta il motivo, non un elenco vuoto', () => {
    useFakeGh({ FAKE_GH_EXIT: '4', FAKE_GH_STDERR: 'To get started with GitHub CLI, please run:  gh auth login' })
    expect(readRequiredChecks()).toEqual({
      error: 'To get started with GitHub CLI, please run:  gh auth login',
    })
  })

  it('su un errore HTTP porta la riga di gh, non il corpo JSON', () => {
    useFakeGh({
      FAKE_GH_EXIT: '1',
      FAKE_GH_STDERR: '{"message":"Upgrade to GitHub Pro","status":"403"}\ngh: Upgrade to GitHub Pro (HTTP 403)',
    })
    expect(readRequiredChecks()).toEqual({ error: 'Upgrade to GitHub Pro (HTTP 403)' })
  })
})

describe('requiredCheckGaps', () => {
  const project = files({ '.github/workflows/ci.yml': CI })

  it('accetta la chiave, il name:, la matrix, le espressioni e i workflow riutilizzabili', () => {
    const contexts = ['ci', 'Playwright (chromium)', 'Playwright', 'Release v1.2.0', 'shared / build']
    expect(requiredCheckGaps(project, contexts)).toEqual([])
  })

  it('avvisa per il contesto che nessun job riporta', () => {
    const gaps = requiredCheckGaps(project, ['ci', 'Validate PR title', 'e2e'])
    expect(gaps.map(({ message }) => message)).toEqual([
      expect.stringContaining('«Validate PR title», che nessun job dei workflow riporta'),
      expect.stringContaining('«e2e»'),
    ])
    expect(gaps.every(({ severity }) => severity === 'warning')).toBe(true)
  })

  it('con un workflow che non si legge come YAML non avvisa', () => {
    const broken = files({ '.github/workflows/ci.yml': CI, '.github/workflows/rotto.yml': 'jobs: [' })
    expect(requiredCheckGaps(broken, ['Validate PR title'])).toEqual([])
  })

  it('un workflow tracciato che non si legge più non ha job', () => {
    const missing: ProjectFiles = { paths: ['.github/workflows/ci.yml'], read: () => undefined }
    expect(requiredCheckGaps(missing, ['ci'])).toHaveLength(1)
  })

  it('non conta i file fuori da .github/workflows', () => {
    const elsewhere = files({ 'actions/ci/ci.yml': CI })
    expect(requiredCheckGaps(elsewhere, ['ci'])).toHaveLength(1)
  })
})
