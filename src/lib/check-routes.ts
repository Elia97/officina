import { readFileSync } from 'node:fs'
import { posix } from 'node:path'

import type { Hit } from './cli.ts'
import { DRIZZLE_CONFIG } from './database-auth.ts'
import { blankFences, blankSpans, linkDestinations } from './markdown.ts'
import { type InRepository, repositoryFiles } from './repo-files.ts'
import { pathReference, resolveTarget } from './route-targets.ts'
import { locate } from './workspace.ts'

const SCANNED = /\.md$/
const ROADMAP = 'docs/ROADMAP.md'

const IGNORED = [
  // Scritti a runtime dai comandi, gitignored per costruzione.
  /^\.claude\/plans\//,
  // Un PDF in docs/ è generato dai .md accanto, mai tracciato.
  /\.pdf$/,
  /^docs\/sources\//,
]

const NAME_REFERENCE = /`([A-Za-z0-9._-]+)`/g
// La virgola non delimita: i titoli la contengono.
const SECTION_REFERENCE = /`([A-Za-z0-9._/-]+\.md)`\s*§\s*([^.·|)§]{1,80})/g
const LINK_TEXT = /\[[^[\]]*\]\(/g

const ROOT_DOCUMENT = /^[A-Z][A-Z0-9_-]*\.md$/
// I file tracciati alla radice di template/vetrina (git ls-files), Markdown esclusi.
const VETRINA_ROOT = [
  '.editorconfig',
  '.env.example',
  '.fallowrc.jsonc',
  '.gitignore',
  '.lighthouserc.json',
  '.npmrc',
  '.nvmrc',
  '.release-please-manifest.json',
  'astro.config.mjs',
  'biome.json',
  'commitlint.config.js',
  'lefthook.yml',
  'officina.config.ts',
  'package.json',
  'playwright.config.ts',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'release-please-config.json',
  'tsconfig.json',
  'vercel.json',
  'vitest.config.ts',
]
const ROOT_CONFIG: ReadonlySet<string> = new Set([...VETRINA_ROOT, DRIZZLE_CONFIG])
const CHANGELOG = /(?:^|\/)CHANGELOG\.md$/
const SITE_CONTENT = /^src\/content\//
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|#|\/)/i

interface Reference {
  index: number
  target: string
}

interface Project {
  packages: readonly string[]
  inRepository: InRepository
}

const isIgnored = (path: string, packages: readonly string[]) =>
  IGNORED.some((re) => re.test(locate(path, packages).local))

export const isScanned = (path: string, packages: readonly string[] = []): boolean =>
  SCANNED.test(path) && !isIgnored(path, packages)

export function normalizeTitle(raw: string): string {
  return (
    raw
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      // Il marcatore non fa parte del nome: «Come si lavora [HARD]» si cita «Come si lavora».
      .replace(/\s*\[[A-Z-]+\]\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
  )
}

export function headings(source: string): string[] {
  return source
    .split('\n')
    .filter((line) => /^#{2,4} /.test(line))
    .map((line) => normalizeTitle(line.replace(/^#+\s*/, '')))
}

const resolves = (titles: string[], cited: string) =>
  titles.some(
    (title) => cited === title || (cited.startsWith(title) && /^[^\p{L}\p{N}]/u.test(cited.slice(title.length))),
  )

const references = (text: string, pattern: RegExp): Reference[] =>
  [...text.matchAll(pattern)]
    .map((match) => ({ index: match.index, target: match[1] }))
    .filter((reference): reference is Reference => reference.target !== undefined)

const abbreviated = (target: string) => target.includes('*') || target.split('/').includes('...')

const pathReferences = (path: string, flat: string, { packages, inRepository }: Project): Reference[] =>
  references(flat, pathReference(packages))
    .filter(({ target }) => !abbreviated(target))
    .map(({ index, target }) => ({ index, target: resolveTarget(path, target, packages, inRepository) }))

function nameReferences(path: string, flat: string, { packages, inRepository }: Project): Reference[] {
  const { local } = locate(path, packages)
  if (local === ROADMAP || CHANGELOG.test(path) || SITE_CONTENT.test(local)) return []
  const labels = [...flat.matchAll(LINK_TEXT)].map(({ index, 0: text }) => ({ start: index, end: index + text.length }))
  const inLabel = (index: number) => labels.some(({ start, end }) => index > start && index < end)
  return references(flat, NAME_REFERENCE)
    .filter(({ index, target }) => (ROOT_DOCUMENT.test(target) || ROOT_CONFIG.has(target)) && !inLabel(index))
    .map(({ index, target }) => ({ index, target: resolveTarget(path, target, packages, inRepository) }))
}

const linkTarget = (from: string, destination: string): string | undefined =>
  EXTERNAL.test(destination)
    ? undefined
    : posix.normalize(posix.join(posix.dirname(from), destination.replace(/[#?].*$/, '')))

function linkReferences(path: string, code: string, packages: readonly string[]): Reference[] {
  if (SITE_CONTENT.test(locate(path, packages).local)) return []
  return linkDestinations(code).flatMap(({ index, destination }) => {
    const target = linkTarget(path, destination)
    return target === undefined ? [] : [{ index, target }]
  })
}

const escapes = (target: string) => target === '..' || target.startsWith('../')

const isMissing = (target: string, { packages, inRepository }: Project) =>
  !isIgnored(target, packages) && (escapes(target) || !inRepository(target))

interface Scan {
  path: string
  flat: string
  lineOf: (index: number) => number
  project: Project
}

function sectionFindings({ path, flat, lineOf, project }: Scan, missing: Set<string>): Hit[] {
  const { packages, inRepository } = project
  const findings: Hit[] = []
  for (const match of flat.matchAll(SECTION_REFERENCE)) {
    const [, file, title] = match
    /* v8 ignore next -- i due gruppi sono obbligatori nella regex, ma noUncheckedIndexedAccess pretende la guardia */
    if (!file || !title) continue
    const line = lineOf(match.index)
    const target = resolveTarget(path, file, packages, inRepository)
    if (isIgnored(target, packages) || missing.has(`${line}:${target}`)) continue
    if (!inRepository(target)) {
      findings.push({ line, message: `sezione in un file che non è nel repository: ${target}` })
      continue
    }
    const cited = normalizeTitle(title)
    if (!resolves(headings(readFileSync(target, 'utf8')), cited))
      findings.push({ line, message: `sezione che non esiste: ${target} § ${cited}` })
  }
  return findings
}

export function findingsFor(
  path: string,
  source: string,
  packages: readonly string[] = [],
  inRepository: InRepository = repositoryFiles(),
): Hit[] {
  const project = { packages, inRepository }
  const fenced = blankFences(source)
  // Un titolo va a capo come qualunque prosa: si cerca su testo continuo. La sostituzione è uno a
  // uno, quindi gli offset restano quelli del sorgente e la riga si conta da lì.
  const flat = fenced.replace(/\n/g, ' ')
  const lineOf = (index: number) => source.slice(0, index).split('\n').length
  const missing = new Map<string, { line: number; target: string }>()
  for (const { index, target } of [
    ...pathReferences(path, flat, project),
    ...nameReferences(path, flat, project),
    ...linkReferences(path, blankSpans(fenced), packages),
  ]) {
    const line = lineOf(index)
    if (isMissing(target, project)) missing.set(`${line}:${target}`, { line, target })
  }
  const paths = [...missing.values()].map(({ line, target }) => ({
    line,
    message: `percorso che non è nel repository: ${target}`,
  }))
  const sections = sectionFindings({ path, flat, lineOf, project }, new Set(missing.keys()))
  return [...paths, ...sections].sort((a, b) => a.line - b.line)
}
