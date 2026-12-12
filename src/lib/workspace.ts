import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'

import { isRecord } from './validate.ts'

const MANIFEST = 'pnpm-workspace.yaml'

function patterns(root: string): string[] {
  const path = join(root, MANIFEST)
  if (!existsSync(path)) return []
  const manifest: unknown = parse(readFileSync(path, 'utf8'))
  if (!isRecord(manifest) || !Array.isArray(manifest.packages)) return []
  return manifest.packages.filter((pattern): pattern is string => typeof pattern === 'string')
}

// pnpm 11 tiene le sue impostazioni in pnpm-workspace.yaml anche in un progetto con un pacchetto solo:
// è un monorepo soltanto il file che elenca dei `packages:`.
export function workspacePackages(root: string): string[] {
  const all = patterns(root)
  const included = all.filter((pattern) => !pattern.startsWith('!'))
  if (included.length === 0) return []
  const excluded = [
    ...all.filter((pattern) => pattern.startsWith('!')).map((pattern) => pattern.slice(1)),
    '**/node_modules/**',
  ]
  return globSync(included, { cwd: root, exclude: excluded })
    .filter((dir) => dir !== '.' && existsSync(join(root, dir, 'package.json')))
    .sort()
}

export interface Located {
  base: string
  local: string
}

export function locate(path: string, packages: readonly string[]): Located {
  const owner = packages
    .filter((dir) => path.startsWith(`${dir}/`))
    .reduce((longest, dir) => (dir.length > longest.length ? dir : longest), '')
  return owner === '' ? { base: '', local: path } : { base: `${owner}/`, local: path.slice(owner.length + 1) }
}

export const workspaceDirs = (packages: readonly string[]): string[] => [
  ...new Set(packages.map((dir) => dir.replace(/\/.*$/, ''))),
]

export function workspaceNote(packages: readonly string[]): string {
  if (packages.length === 0) return ''
  const count = packages.length === 1 ? 'un pacchetto' : `${packages.length} pacchetti`
  return `, alla radice e in ${count} del workspace`
}
