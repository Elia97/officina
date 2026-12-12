import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BIOME = fileURLToPath(new URL('../../../node_modules/.bin/biome', import.meta.url))

const roots: string[] = []

export const presetPath = (file: string) => fileURLToPath(new URL(`../../../presets/${file}`, import.meta.url))

export function removeBiomeProjects(): void {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
}

export function biomeProject(preset: string, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'officina-biome-'))
  roots.push(root)
  spawnSync('git', ['init', '-q'], { cwd: root })
  writeFileSync(join(root, 'biome.json'), `{ "extends": ["${preset}"] }\n`)
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  return root
}

export function biomeCi(cwd: string): { status: number | null; output: string } {
  const { status, stdout, stderr } = spawnSync(BIOME, ['ci', '--colors=off', '.'], { cwd, encoding: 'utf8' })
  return { status, output: `${stdout}${stderr}` }
}
