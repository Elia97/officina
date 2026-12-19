import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { CONTRACT } from '../contract.ts'

export const MANIFEST = 'package.json'

const roots: string[] = []

export function write(root: string, rel: string, content: string): void {
  const target = join(root, rel)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}

// Due ancoraggi possono chiedere lo stesso file: scriverlo la seconda volta perderebbe il primo.
function append(root: string, rel: string, content: string): void {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  appendFileSync(join(root, rel), content)
}

export function completeProject(extraDependencies: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'contract-'))
  roots.push(root)
  const scripts: Record<string, string> = {}
  const dependencies: Record<string, string> = { ...extraDependencies }
  for (const requirement of CONTRACT) {
    if (requirement.kind === 'script') scripts[requirement.name] = 'echo'
    else if (requirement.kind === 'dependency') dependencies[requirement.name] = '^1.0.0'
    else if (requirement.kind === 'directory') write(root, `${requirement.path}/example${requirement.extension}`, '')
    else if (requirement.kind === 'anchor') append(root, requirement.path, `${requirement.text} = {}\n`)
    else write(root, requirement.path, '')
  }
  write(root, MANIFEST, JSON.stringify({ scripts, dependencies }))
  return root
}

export function cleanupProjects(): void {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
}
