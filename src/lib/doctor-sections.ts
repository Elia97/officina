import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { PROJECT_GENERATORS } from '../gen/plopfile.mjs'
import {
  BIOME_MONOREPO_PRESET,
  BIOME_PRESET,
  CI_STEPS,
  dependencyGaps,
  leftoverGaps,
  type Manifest,
  type ProjectFiles,
  presetGaps,
  scriptGaps,
} from './alignment.ts'
import { anchorGaps } from './anchors.ts'
import {
  type DependencyFeature,
  featuresOffByChoice,
  featuresOn,
  generatorsSetting,
  imagesSetting,
  type OfficinaConfig,
} from './config.ts'
import { configGaps, monorepoConfigGaps, type RouteGaps } from './config-gaps.ts'
import { type ContractGap, contractGaps, usesPanel } from './contract.ts'
import { databaseAuthGaps, workspaceDatabaseGaps } from './database-auth.ts'
import { dependabotGaps } from './dependabot.ts'
import { MONOREPO_GENERATORS_OFF, workspaceManifests } from './monorepo.ts'
import { pullRequestGaps } from './pr-workflows.ts'
import { readRequiredChecks, requiredCheckGaps } from './required-checks.ts'
import { expectedRoutes, missingRepresentatives, readPageFiles, unknownDisabled } from './routes.ts'
import { toolingGaps } from './tooling.ts'
import { packageVersion } from './versions.ts'
import { ciTimeoutGaps, workflowGaps } from './workflows.ts'

const PAGES = 'src/pages'
export type Loaded = OfficinaConfig | Error | undefined

type Section = { title: string; gaps: ContractGap[]; notes?: readonly string[] } | { title: string; off: string }

const HOOK_POINTS = 'punti di aggancio dei generatori'
const ANCHORS = 'ancoraggi delle pagine a sezioni e dei dizionari'

const usable = (config: Loaded): OfficinaConfig => (config === undefined || config instanceof Error ? {} : config)

function generatorSections(root: string, config: OfficinaConfig): Section[] {
  const setting = generatorsSetting(config)
  if (setting === 'required') {
    return [
      { title: HOOK_POINTS, gaps: contractGaps(root, imagesSetting(config)) },
      { title: ANCHORS, gaps: anchorGaps(root, usesPanel(root)) },
    ]
  }
  const off = `spento da \`features.generators: ${setting === false ? 'false' : "'project'"}\``
  if (setting === false)
    return [
      { title: HOOK_POINTS, off },
      { title: ANCHORS, off },
    ]
  const missing = existsSync(join(root, PROJECT_GENERATORS))
    ? []
    : [{ path: PROJECT_GENERATORS, message: "manca: con `generators: 'project'` i generatori sono i suoi" }]
  return [
    { title: HOOK_POINTS, gaps: missing },
    { title: ANCHORS, off },
  ]
}

function routeGaps(root: string, config: Loaded): RouteGaps & { disabled: string[] } {
  if (config === undefined || config instanceof Error) return { disabled: [] }
  const pages = join(root, PAGES)
  const { representatives, disabled: declared } = config.routes ?? {}
  const expected = expectedRoutes(existsSync(pages) ? readPageFiles(pages) : [], pages, declared)
  return {
    missingRepresentatives: missingRepresentatives(expected, representatives),
    unknownDisabled: unknownDisabled(expected, declared),
    disabled: expected.disabled.map(({ label }) => label),
  }
}

function configSection(root: string, config: Loaded): Section {
  const { disabled, ...gaps } = routeGaps(root, config)
  const notes = disabled.length === 0 ? [] : [`spente da \`routes.disabled\`: ${disabled.join(', ')}`]
  return { title: 'officina.config.ts', gaps: configGaps(config, gaps), notes }
}

function workflowSection(files: ProjectFiles, version: string, monorepo: boolean): Section {
  const required = readRequiredChecks()
  return {
    title: 'workflow di GitHub e Dependabot',
    gaps: [
      ...workflowGaps(files, version, monorepo),
      ...ciTimeoutGaps(files),
      ...pullRequestGaps(files),
      ...dependabotGaps(files),
      ...('contexts' in required ? requiredCheckGaps(files, required.contexts) : []),
    ],
    notes:
      'error' in required
        ? [`ruleset di \`main\` non letto, i controlli che chiede non si confrontano: ${required.error}`]
        : [],
  }
}

const DATABASE_AUTH = 'database e autenticazione'
const SCRIPTS = 'script, dipendenze e strumenti di package.json'
const LEFTOVERS = 'residui di ciò che è uscito dal repository'
const PRESETS = 'preset di configurazione'

function databaseAuthSections(
  config: OfficinaConfig,
  manifest: Manifest,
  gapsFor: (on: DependencyFeature[]) => ContractGap[],
): Section[] {
  const on = featuresOn(config, manifest)
  const off = featuresOffByChoice(config, manifest).map((name) => `\`features.${name}: false\``)
  if (on.length === 0) return off.length === 0 ? [] : [{ title: DATABASE_AUTH, off: `spento da ${off.join(' e ')}` }]
  const notes = off.map((setting) => `spenta da ${setting}`)
  return [{ title: DATABASE_AUTH, gaps: gapsFor(on), notes }]
}

export function singleSections(root: string, files: ProjectFiles, manifest: Manifest, config: Loaded): Section[] {
  return [
    ...generatorSections(root, usable(config)),
    { title: SCRIPTS, gaps: [...scriptGaps(manifest), ...dependencyGaps(manifest), ...toolingGaps(manifest)] },
    { title: LEFTOVERS, gaps: leftoverGaps(files) },
    { title: PRESETS, gaps: presetGaps(files, BIOME_PRESET) },
    workflowSection(files, packageVersion(), false),
    configSection(root, config),
    ...databaseAuthSections(usable(config), manifest, (on) => databaseAuthGaps(files, manifest, on)),
  ]
}

export function monorepoSections(
  files: ProjectFiles,
  manifest: Manifest,
  config: Loaded,
  packages: string[],
): Section[] {
  const { merged, drizzlePackages } = workspaceManifests(files, manifest, packages)
  const database = (on: DependencyFeature[]) =>
    on.includes('database') ? workspaceDatabaseGaps(files, manifest, drizzlePackages) : []
  return [
    { title: HOOK_POINTS, off: MONOREPO_GENERATORS_OFF },
    { title: ANCHORS, off: MONOREPO_GENERATORS_OFF },
    {
      title: SCRIPTS,
      gaps: [...scriptGaps(manifest, CI_STEPS), ...dependencyGaps(manifest), ...toolingGaps(manifest)],
    },
    { title: LEFTOVERS, gaps: leftoverGaps(files) },
    { title: PRESETS, gaps: presetGaps(files, BIOME_MONOREPO_PRESET) },
    workflowSection(files, packageVersion(), true),
    { title: 'officina.config.ts', gaps: monorepoConfigGaps(config) },
    ...databaseAuthSections(usable(config), merged, database),
  ]
}
