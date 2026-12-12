import { type Manifest, type ProjectFiles, readManifest } from './alignment.ts'
import { DEPENDENCY_FEATURES } from './config.ts'

export const MONOREPO_GENERATORS_OFF =
  'spento nel monorepo: i generatori scrivono in un sito Astro con un pacchetto solo'

interface WorkspaceManifests {
  merged: Manifest
  drizzlePackages: string[]
}

const dependencies = ({ dependencies = {}, devDependencies = {} }: Manifest) => ({
  ...dependencies,
  ...devDependencies,
})

export function workspaceManifests(
  files: Pick<ProjectFiles, 'read'>,
  root: Manifest,
  packages: readonly string[],
): WorkspaceManifests {
  const manifests = packages.map((dir) => ({ dir, manifest: readManifest(files, `${dir}/package.json`) }))
  const merged = Object.assign({}, dependencies(root), ...manifests.map(({ manifest }) => dependencies(manifest)))
  const drizzle = DEPENDENCY_FEATURES.database.dependency
  return {
    merged: { dependencies: merged },
    drizzlePackages: manifests.filter(({ manifest }) => drizzle in dependencies(manifest)).map(({ dir }) => dir),
  }
}

export function refusedInMonorepo(packages: readonly string[]): boolean {
  if (packages.length === 0) return false
  console.error(
    '\n✗ Questo è un monorepo: i generatori scrivono in un sito Astro con un pacchetto solo, e qui\n' +
      '  finirebbero alla radice del workspace. Nel monorepo i generatori sono spenti.\n',
  )
  return true
}
