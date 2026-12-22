import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it } from 'vitest'
import { parse } from 'yaml'

import { runs, type Step, started } from './test-helpers/action-ci-steps.ts'

const position = (wanted: (step: Step) => boolean): number => runs.steps.findIndex(wanted)
const last = ({ run }: Step) => run?.trim().split('\n').at(-1)

const SITE_ONLY = [
  position(({ name }) => name === 'Tipi generati di Astro'),
  position(({ run }) => run?.includes('check secrets --canaries') === true),
  position((step) => last(step) === 'pnpm run perf:bundle'),
  position((step) => last(step) === 'pnpm run check:links'),
  position(({ name }) => name === 'pnpm run check:secrets'),
]
const WORKSPACE = position(({ id }) => id === 'workspace')
const MONOREPO = { 'steps.workspace.outputs.monorepo': 'true' }
const PATHS = { 'steps.scope.outputs.docs-only': 'false', 'steps.scope.outputs.release-only': 'false' }

const { packageManager }: { packageManager: string } = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
)

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function project(packages: readonly string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'officina-workspace-'))
  roots.push(root)
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'radice', private: true, packageManager }))
  if (packages.length > 0) writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n')
  for (const name of packages) {
    mkdirSync(join(root, 'apps', name), { recursive: true })
    writeFileSync(join(root, 'apps', name, 'package.json'), `{ "name": "${name}" }\n`)
  }
  return root
}

function detect(script: string, root: string): { status: number | null; stdout: string; output: string } {
  const output = join(root, 'github-output')
  writeFileSync(output, '')
  const { status, stdout } = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    // Corepack scarica la versione di pnpm che non ha in cache: con la rete spenta esce subito con il motivo.
    env: { PATH: process.env.PATH, GITHUB_OUTPUT: output, COREPACK_ENABLE_NETWORK: '0' },
  })
  return { status, stdout, output: readFileSync(output, 'utf8') }
}

describe('actions/ci in un monorepo', () => {
  it.each([
    ['completo', 'false'],
    ['del gate', 'true'],
  ])('sul percorso %s salta i passi del sito alla radice e tiene il resto', (_, gate) => {
    const single = started({ ...PATHS, 'steps.scope.outputs.gate': gate })
    const monorepo = started({ ...PATHS, 'steps.scope.outputs.gate': gate, ...MONOREPO })

    expect(SITE_ONLY).not.toContain(-1)
    expect(monorepo).toEqual(single.filter((index) => !SITE_ONLY.includes(index)))
  })

  it('riconosce il monorepo dopo il titolo, solo sui percorsi che provano il codice', () => {
    expect(WORKSPACE).toBe(position(({ name }) => name === 'Titolo della PR') + 1)
    expect(started({ ...PATHS, 'steps.scope.outputs.docs-only': 'true' })).not.toContain(WORKSPACE)
    expect(started({ ...PATHS, 'steps.scope.outputs.release-only': 'true' })).not.toContain(WORKSPACE)
  })

  it('con i pacchetti nel workspace scrive monorepo=true e nomina i passi saltati', () => {
    const { status, stdout, output } = detect(runs.steps[WORKSPACE]?.run ?? '', project(['api', 'web']))

    expect(status).toBe(0)
    expect(output).toBe('monorepo=true\n')
    expect(stdout).toMatch(/^::notice::monorepo con 2 pacchetti: si saltano astro sync dalla radice, [^\n]+\n$/)
  })

  it('con un pacchetto solo non scrive niente', () => {
    const { status, stdout, output } = detect(runs.steps[WORKSPACE]?.run ?? '', project([]))

    expect(status).toBe(0)
    expect(output).toBe('')
    expect(stdout).toBe('')
  })
})

const review = (
  parse(readFileSync(new URL('../../actions/review/action.yml', import.meta.url), 'utf8')) as {
    runs: { steps: Step[] }
  }
).runs.steps

describe('actions/review in un monorepo', () => {
  const script = review.find(({ id }) => id === 'workspace')?.run ?? ''

  it('salta astro sync dalla radice', () => {
    expect(review.find(({ name }) => name === 'Tipi generati di Astro')?.if).toBe(
      `\${{ steps.workspace.outputs.monorepo != 'true' }}`,
    )
  })

  it.each([
    ['con i pacchetti scrive monorepo=true', ['web'], 'monorepo=true\n'],
    ['con un pacchetto solo non scrive niente, e il passo riesce', [], ''],
  ])('%s', (_, packages, expected) => {
    const { status, output } = detect(script, project(packages))

    expect(status).toBe(0)
    expect(output).toBe(expected)
  })
})
