import { gzipSync } from 'node:zlib'

import { type Budget, budgetFor, type Chunk, deferredClosure, staticClosure } from './bundle-budget.ts'
import type { PageEntries } from './bundle-ssr.ts'

export type MeasuredPage = {
  route: string
  gzip: number
  inlineGzip: number
  deferredGzip: number
  budget: Budget
  unknown: string[]
}

export const gz = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

export function measurePages(
  pages: readonly PageEntries[],
  chunks: Map<string, Chunk>,
  budgets: readonly Budget[],
): MeasuredPage[] {
  /* v8 ignore next -- staticClosure e deferredClosure raggiungono solo nomi che chunks conosce */
  const total = (names: Set<string>) => [...names].reduce((sum, name) => sum + (chunks.get(name)?.gzip ?? 0), 0)
  return pages
    .map(({ route, entries, inline }) => {
      const { reached, unknown } = staticClosure(entries, chunks)
      const inlineGzip = inline.reduce((sum, code) => sum + gzipSync(code).length, 0)
      return {
        route,
        gzip: total(reached) + inlineGzip,
        inlineGzip,
        deferredGzip: total(deferredClosure(reached, chunks)),
        budget: budgetFor(route, budgets),
        unknown: [...unknown].sort(),
      }
    })
    .sort((a, b) => b.gzip - a.gzip)
}

export function overBudgetFailures(pages: readonly MeasuredPage[]): string[] {
  return pages
    .filter((page) => page.gzip > page.budget.maxGzip)
    .map((page) => {
      const over = page.gzip - page.budget.maxGzip
      return `${page.route}: ${gz(page.gzip)} > ${gz(page.budget.maxGzip)} (+${gz(over)})`
    })
}

export function printPages(pages: readonly MeasuredPage[], width: number): void {
  console.log('\nBudget di bundle — JS del client per rotta (gzip, chiusura statica)\n')
  console.log(
    `${'ROTTA'.padEnd(width)}   ${'STATICO'.padStart(9)}   ${'BUDGET'.padStart(9)}   ${'INLINE'.padStart(9)}   ${'DIFFERITO'.padStart(9)}`,
  )
  const orDash = (bytes: number) => (bytes > 0 ? gz(bytes) : '—')
  for (const page of pages) {
    const weights = [gz(page.gzip), gz(page.budget.maxGzip), orDash(page.inlineGzip), orDash(page.deferredGzip)]
    const line = `${page.route.padEnd(width)}   ${weights.map((weight) => weight.padStart(9)).join('   ')}`
    console.log(page.gzip > page.budget.maxGzip ? `${line}  ✗` : line)
  }
  console.log('\nINLINE = script di modulo che Astro scrive nell’HTML, già compresi in STATICO.')
  console.log(
    'DIFFERITO = raggiungibile solo da `await import()` (caricato dopo il primo paint, dietro una guardia a runtime).',
  )
}
