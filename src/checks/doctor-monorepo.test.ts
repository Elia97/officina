import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { packageVersion } from '../lib/versions.ts'
import { main as doctor } from './doctor.ts'

const original = process.cwd()
const roots: string[] = []

afterEach(() => {
  vi.restoreAllMocks()
  process.chdir(original)
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

async function doctorIn(files: Record<string, string>): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), 'officina-doctor-monorepo-'))
  roots.push(root)
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), source)
  }
  spawnSync('git', ['init', '--quiet'], { cwd: root })
  process.chdir(root)
  const lines: string[] = []
  vi.spyOn(console, 'log').mockImplementation((line: string) => void lines.push(line))
  await doctor()
  vi.restoreAllMocks()
  return lines.join('\n')
}

const json = (value: unknown) => JSON.stringify(value)
const WORKSPACE = { 'pnpm-workspace.yaml': 'packages:\n  - apps/*\n' }
const API = (dependencies: Record<string, string>) => ({ 'apps/api/package.json': json({ dependencies }) })
const WEB = { 'apps/web/package.json': json({ dependencies: { astro: '^6.0.0' } }) }
const DRIZZLE = { 'drizzle-orm': '^0.45.2' }

const section = (said: string, title: string): string => {
  const start = said.indexOf(title)
  const next = said.slice(start + title.length).search(/\n {2}[^ ✗·]/)
  return next === -1 ? said.slice(start) : said.slice(start, start + title.length + next)
}

describe('doctor in un monorepo', () => {
  it('spegne i generatori dicendo perché', async () => {
    const said = await doctorIn({ ...WORKSPACE, ...WEB })

    expect(said).toContain('· punti di aggancio dei generatori — spento nel monorepo')
    expect(said).toContain('· ancoraggi delle pagine a sezioni e dei dizionari — spento nel monorepo')
  })

  it('chiede alla radice solo gli script dei controlli dei sorgenti', async () => {
    const said = section(await doctorIn({ ...WORKSPACE, ...WEB }), 'script, dipendenze e strumenti')

    for (const script of ['check:comments', 'check:language', 'check:routes', 'check:roadmap', 'doctor']) {
      expect(said).toContain(`script \`${script}\` assente`)
    }
    expect(said).not.toMatch(/perf:bundle|smoke:prod|lhci|gen:section|check:links/)
  })

  it('chiede il preset di Biome del monorepo', async () => {
    const said = await doctorIn({ ...WORKSPACE, ...WEB, 'biome.json': json({ extends: ['@elia97/officina/biome'] }) })

    expect(said).toContain('biome.json: non estende `@elia97/officina/biome-monorepo`')
  })

  it('chiede ci.yml con ci e review, e non deploy.yml né lighthouse.yml', async () => {
    const ci = `jobs:\n  ci:\n    steps:\n      - uses: Elia97/officina/actions/ci@v${packageVersion()}\n`
    const said = await doctorIn({ ...WORKSPACE, ...WEB, '.github/workflows/ci.yml': ci })

    expect(said).toContain('ci.yml: non usa `Elia97/officina/actions/review`')
    expect(said).not.toMatch(/deploy\.yml|lighthouse\.yml/)
  })

  it('accetta il monorepo senza officina.config.ts', async () => {
    const said = await doctorIn({ ...WORKSPACE, ...WEB })

    expect(said).toContain('✓ officina.config.ts')
  })

  it('in officina.config.ts chiede soltanto la feature della roadmap', async () => {
    const said = section(
      await doctorIn({ ...WORKSPACE, ...WEB, 'officina.config.mjs': 'export default { features: {} }\n' }),
      'officina.config.ts:',
    )

    expect(said).toContain('`features.roadmap` non dichiarata')
    expect(said).not.toMatch(/siteUrl|icons|features\.(analytics|generators|botId|links)/)
  })

  it('dice quando officina.config.ts non si carica', async () => {
    const said = await doctorIn({ ...WORKSPACE, ...WEB, 'officina.config.mjs': 'export const nessuno = 1\n' })

    expect(said).toContain('officina.config.ts: non si carica')
  })
})

describe('doctor in un monorepo con un database', () => {
  it('segue le dipendenze dei pacchetti e cerca drizzle.config.ts nel pacchetto che dipende da drizzle-orm', async () => {
    const said = section(await doctorIn({ ...WORKSPACE, ...API(DRIZZLE), ...WEB }), 'database e autenticazione')

    expect(said).toContain('script `db:generate` assente')
    expect(said).toContain('apps/api/drizzle.config.ts: manca')
    expect(said).not.toMatch(/astro\.config\.mjs|deploy\.yml/)
  })

  it('con drizzle.config.ts nel pacchetto non lo chiede alla radice', async () => {
    const files = { ...WORKSPACE, ...API(DRIZZLE), 'apps/api/drizzle.config.ts': 'export default {}\n' }
    const said = section(await doctorIn(files), 'database e autenticazione')

    expect(said).not.toContain('drizzle.config.ts')
  })

  it('con il database dichiarato e nessun pacchetto che usa drizzle-orm lo dice', async () => {
    const files = {
      ...WORKSPACE,
      ...WEB,
      'officina.config.mjs': 'export default { features: { database: "required" } }\n',
    }
    const said = await doctorIn(files)

    expect(said).toContain('nessun pacchetto del workspace dipende da `drizzle-orm`')
  })

  it("con la sola autenticazione mostra la sezione senza chiedere niente: le variabili le valida l'API", async () => {
    const said = await doctorIn({ ...WORKSPACE, ...API({ 'better-auth': '^1.7.3' }) })

    expect(said).toContain('✓ database e autenticazione')
  })
})
