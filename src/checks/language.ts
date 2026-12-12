#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import process from 'node:process'

import { findingsFor, isScanned } from '../lib/check-language.ts'
import { cliOptions, exitCode, type Finding, printFindings, scopedPaths } from '../lib/cli.ts'
import { workspaceNote, workspacePackages } from '../lib/workspace.ts'

// Esporta main ed esegue solo se lanciato direttamente: la coverage non segue i sottoprocessi,
// quindi un gate provato con `node scripts/...` risulterebbe non testato.
export function main(args?: string[]): number {
  const options = cliOptions(args)
  const packages = workspacePackages(process.cwd())
  const paths = scopedPaths(options, (path) => isScanned(path, packages))

  const findings: Finding[] = []
  for (const path of paths) {
    for (const f of findingsFor(path, readFileSync(path, 'utf8')))
      findings.push({
        path,
        line: f.line,
        message: f.message,
        severity: 'error',
      })
  }

  const scope = options.diff ? ' (solo file toccati dal branch)' : ''
  console.log(`\ncheck:language — ${paths.length} file con prosa${workspaceNote(packages)}${scope}\n`)

  printFindings(findings, options.format)

  if (findings.length === 0) {
    console.log('  Tutto in italiano.\n')
  } else {
    console.log('\n  Codice e identificatori in inglese, commenti e documentazione in italiano.')
    console.log('  Le fonti del cliente sotto docs/sources/ non vengono guardate.\n')
  }

  return exitCode(findings, options.strict)
}

if (import.meta.main) process.exit(main())
