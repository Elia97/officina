import { existsSync } from 'node:fs'

import { locate, workspaceDirs } from './workspace.ts'

const PATH_DIRS = ['docs', 'src', 'scripts', 'test', 'e2e', 'public', 'drizzle', '.claude', '.github']

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function pathReference(packages: readonly string[]): RegExp {
  const dirs = [...PATH_DIRS, ...workspaceDirs(packages)].map(escaped).join('|')
  return new RegExp(`\`((?:${dirs})/[A-Za-z0-9._/-]+\\.[a-z]+)\``, 'g')
}

const inWorkspaceDir = (cited: string, packages: readonly string[]) =>
  workspaceDirs(packages).some((dir) => cited.startsWith(`${dir}/`))

const firstExisting = (candidates: readonly string[]) => candidates.find((candidate) => existsSync(candidate))

export function resolveTarget(from: string, cited: string, packages: readonly string[] = []): string {
  const { base } = locate(from, packages)
  if (cited.includes('/')) {
    if (base === '' || inWorkspaceDir(cited, packages)) return cited
    return firstExisting([`${base}${cited}`, cited]) ?? `${base}${cited}`
  }
  const nearby = base === '' ? [] : [`${base}${cited}`, `${base}docs/${cited}`]
  const elsewhere = packages.map((dir) => `${dir}/${cited}`)
  const beside = `${from.slice(0, from.lastIndexOf('/') + 1)}${cited}`
  return firstExisting([beside, ...nearby, cited, `docs/${cited}`, ...elsewhere]) ?? cited
}
