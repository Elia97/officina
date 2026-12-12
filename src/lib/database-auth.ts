import type { Manifest, ProjectFiles } from './alignment.ts'
import { DEPENDENCY_FEATURES, type DependencyFeature } from './config.ts'
import type { ContractGap } from './contract.ts'
import { type EnvField, envSchema } from './env-schema.ts'
import { type ActionInputs, actionInputGaps } from './workflows.ts'

const MANIFEST = 'package.json'
export const DRIZZLE_CONFIG = 'drizzle.config.ts'
const ASTRO_CONFIG = 'astro.config.mjs'

const SCRIPTS: readonly { name: string; reason: string }[] = [
  { name: 'db:generate', reason: 'le migrazioni si generano dallo schema con quel nome' },
  { name: 'db:migrate', reason: 'le migrazioni si applicano con quel nome, in CI e al deploy' },
]

const CI_INPUTS: ActionInputs = {
  workflow: '.github/workflows/ci.yml',
  action: 'ci',
  inputs: [
    { name: 'migrate', reason: 'il branch di test non si migra prima dei test' },
    {
      name: 'database-url',
      reason: 'i test di integrazione si saltano',
      notFrom: [
        { secret: 'PRODUCTION_DATABASE_URL', reason: 'la CI migrerebbe la produzione con le migrazioni delle PR' },
        {
          secret: 'TEST_DATABASE_URL',
          reason: 'le corse parallele migrerebbero lo stesso branch, invece di un branch Neon per corsa',
        },
      ],
    },
  ],
}

const DEPLOY_INPUTS: ActionInputs = {
  workflow: '.github/workflows/deploy.yml',
  action: 'deploy',
  inputs: [
    { name: 'migrate', reason: 'la produzione parte con lo schema di prima' },
    {
      name: 'database-url',
      reason: "le migrazioni del deploy non hanno l'indirizzo di produzione",
      notFrom: [
        {
          secret: 'TEST_DATABASE_URL',
          reason: 'le migrazioni girerebbero sul branch di test, e la produzione partirebbe con lo schema di prima',
        },
      ],
    },
  ],
}

const scriptGaps = ({ scripts = {} }: Manifest): ContractGap[] =>
  SCRIPTS.filter(({ name }) => scripts[name] === undefined).map(({ name, reason }) => ({
    path: MANIFEST,
    message: `script \`${name}\` assente: ${reason}`,
  }))

const drizzleConfigGaps = (files: ProjectFiles, paths: readonly string[]): ContractGap[] =>
  paths
    .filter((path) => files.read(path) === undefined)
    .map((path) => ({ path, message: 'manca: drizzle-kit legge da lì la sua configurazione' }))

const databaseGaps = (files: ProjectFiles, manifest: Manifest): ContractGap[] => [
  ...scriptGaps(manifest),
  ...drizzleConfigGaps(files, [DRIZZLE_CONFIG]),
  ...actionInputGaps(files, CI_INPUTS),
  ...actionInputGaps(files, DEPLOY_INPUTS),
]

export function workspaceDatabaseGaps(
  files: ProjectFiles,
  manifest: Manifest,
  drizzlePackages: readonly string[],
): ContractGap[] {
  const configs =
    drizzlePackages.length === 0
      ? [{ path: DRIZZLE_CONFIG, message: 'manca: nessun pacchetto del workspace dipende da `drizzle-orm`' }]
      : drizzleConfigGaps(
          files,
          drizzlePackages.map((dir) => `${dir}/${DRIZZLE_CONFIG}`),
        )
  return [...scriptGaps(manifest), ...configs, ...actionInputGaps(files, CI_INPUTS)]
}

function secretGap(key: string, field: EnvField | undefined): string | undefined {
  if (field === undefined) {
    return `\`${key}\` non è in \`env.schema\`: va dichiarata con \`context: 'server'\` e \`access: 'secret'\``
  }
  if (field.context === 'server' && field.access === 'secret') return undefined
  return `\`${key}\` in \`env.schema\` non è \`context: 'server'\` con \`access: 'secret'\`: una variabile pubblica Astro la scrive nel codice della build`
}

function secretGaps(source: string | undefined, keys: readonly string[]): ContractGap[] {
  if (keys.length === 0) return []
  if (source === undefined)
    return [{ path: ASTRO_CONFIG, message: 'manca: lo schema delle variabili, `env.schema`, sta lì' }]
  const { fields, unreadable } = envSchema(source)
  const byKey = new Map(fields.map((field) => [field.key, field]))
  const unreadableGaps = unreadable.map(({ entry, reason }) => ({
    path: ASTRO_CONFIG,
    message: `\`${entry}\` in \`env.schema\` non si legge dal sorgente: ${reason}`,
  }))
  const keyGaps = keys.flatMap((key) => {
    const field = byKey.get(key)
    if (field === undefined && unreadable.length > 0) return []
    const message = secretGap(key, field)
    return message === undefined ? [] : [{ path: ASTRO_CONFIG, message }]
  })
  return [...unreadableGaps, ...keyGaps]
}

export function databaseAuthGaps(
  files: ProjectFiles,
  manifest: Manifest,
  on: readonly DependencyFeature[],
): ContractGap[] {
  const database = on.includes('database') ? databaseGaps(files, manifest) : []
  const secrets = secretGaps(
    files.read(ASTRO_CONFIG),
    on.map((name) => DEPENDENCY_FEATURES[name].secret),
  )
  return [...database, ...secrets]
}
