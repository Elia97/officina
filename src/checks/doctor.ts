#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { type ProjectFiles, readManifest } from '../lib/alignment.ts'
import { cliOptions, exitCode, type Finding, printFindings } from '../lib/cli.ts'
import { findConfigFile, loadConfig } from '../lib/config.ts'
import { type Loaded, monorepoSections, singleSections } from '../lib/doctor-sections.ts'
import { trackedAndUntracked } from '../lib/git.ts'
import { packageVersion } from '../lib/versions.ts'
import { workspacePackages } from '../lib/workspace.ts'

function projectFiles(root: string): ProjectFiles {
  return {
    paths: trackedAndUntracked(),
    read: (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined),
  }
}

async function loadedConfig(root: string): Promise<Loaded> {
  if (findConfigFile(root) === undefined) return undefined
  try {
    return await loadConfig(root)
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error))
  }
}

export async function main(): Promise<number> {
  const root = process.cwd()
  const files = projectFiles(root)
  const manifest = readManifest(files)
  const version = packageVersion()
  const config = await loadedConfig(root)
  const packages = workspacePackages(root)

  const sections =
    packages.length === 0
      ? singleSections(root, files, manifest, config)
      : monorepoSections(files, manifest, config, packages)

  console.log(`\nofficina doctor ${version} — cosa manca al progetto per prendere tutto da fuori\n`)
  const findings: Finding[] = []
  for (const section of sections) {
    if ('off' in section) {
      console.log(`  · ${section.title} — ${section.off}`)
      continue
    }
    const { title, gaps } = section
    console.log(gaps.length === 0 ? `  ✓ ${title}` : `  ${title}: ${gaps.length}`)
    const sectionFindings = gaps.map((gap): Finding => ({ ...gap, severity: gap.severity ?? 'error' }))
    printFindings(sectionFindings, cliOptions([]).format)
    for (const note of section.notes ?? []) console.log(`    · ${note}`)
    findings.push(...sectionFindings)
  }
  console.log(
    findings.length === 0
      ? '\n  Il progetto è allineato: metodo, gate, generatori e verifiche arrivano da fuori.\n'
      : `\n  ${findings.length} da sistemare.\n`,
  )

  return exitCode(findings, false)
}

if (import.meta.main) process.exit(await main())
