import type { CheckResult, SmokeContext } from './smoke-production.ts'

// La regola `has: host` del vercel.json dei progetti mette noindex su ogni `*.vercel.app`, siteUrl compreso:
// lì deve esserci, e sul dominio vero toglierebbe il sito dagli indici senza nessun errore.
export const isVercelHost = (hostname: string): boolean => hostname.endsWith('.vercel.app')

const OUT_OF_INDEX = new Set(['noindex', 'none'])

export const keepsOutOfIndex = (robots: string): boolean =>
  robots.split(',').some((directive) => OUT_OF_INDEX.has(directive.trim().toLowerCase()))

export function checkRobotsTag(
  { baseUrl }: Pick<SmokeContext, 'baseUrl'>,
  url: string,
  robots: string | null,
): CheckResult {
  if (!isVercelHost(new URL(baseUrl).hostname)) {
    const check = 'nessun x-robots-tag sull’host di produzione'
    if (robots === null) return { check, status: 'pass' }
    return { check, status: 'fail', detail: `presente su ${url}: "${robots}"` }
  }
  const check = 'x-robots-tag noindex sull’indirizzo di Vercel'
  if (robots === null) return { check, status: 'fail', detail: `assente su ${url}` }
  if (keepsOutOfIndex(robots)) return { check, status: 'pass' }
  return { check, status: 'fail', detail: `senza noindex su ${url}: "${robots}"` }
}
