import type { ProjectFiles } from './alignment.ts'
import type { ContractGap } from './contract.ts'
import { ghApi } from './github.ts'
import { isRecord } from './validate.ts'
import { jobsOf } from './workflows.ts'

const WORKFLOWS = /^\.github\/workflows\/[^/]+\.ya?ml$/
// L'id dell'app GitHub Actions: un contesto legato a un'altra app, come Vercel, non lo riporta un workflow.
const GITHUB_ACTIONS_APP = 15368

export type RequiredChecks = { contexts: string[] } | { error: string }

export function requiredContexts(rules: unknown): string[] {
  if (!Array.isArray(rules)) return []
  return rules
    .filter((rule) => isRecord(rule) && rule.type === 'required_status_checks' && isRecord(rule.parameters))
    .flatMap((rule) => {
      const checks = (rule.parameters as Record<string, unknown>).required_status_checks
      return Array.isArray(checks) ? checks : []
    })
    .filter(
      (check): check is { context: string; integration_id?: number } =>
        isRecord(check) && typeof check.context === 'string',
    )
    .filter(({ integration_id }) => integration_id === undefined || integration_id === GITHUB_ACTIONS_APP)
    .map(({ context }) => context)
}

// Su un errore HTTP gh scrive prima il corpo JSON della risposta e poi la riga `gh: …` che lo riassume.
const reason = (message: string): string => /^gh: (.*)$/m.exec(message)?.[1] ?? message.replace(/\n[\s\S]*$/, '')

/** L'endpoint `rules/branches/main` chiede solo il permesso Metadata. */
export function readRequiredChecks(): RequiredChecks {
  try {
    return { contexts: requiredContexts(JSON.parse(ghApi(['repos/{owner}/{repo}/rules/branches/main']))) }
  } catch (error) {
    return { error: reason((error as Error).message) }
  }
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// GitHub chiama il check di un job con matrix `nome (valori)`, e quello di un workflow riutilizzabile `nome / job`.
function jobPattern(key: string, job: Record<string, unknown>): RegExp {
  const name = typeof job.name === 'string' ? job.name : key
  const body = name
    .split(/\$\{\{.*?\}\}/)
    .map(escaped)
    .join('.*')
  const matrix = isRecord(job.strategy) && job.strategy.matrix !== undefined ? '( \\(.*\\))?' : ''
  const reusable = typeof job.uses === 'string' ? ' / .*' : ''
  return new RegExp(`^${body}${matrix}${reusable}$`)
}

function workflowJobs({ paths, read }: ProjectFiles): RegExp[] | undefined {
  const patterns: RegExp[] = []
  for (const path of paths.filter((candidate) => WORKFLOWS.test(candidate))) {
    const jobs = jobsOf(read(path) ?? '')
    if (typeof jobs === 'string') return undefined
    patterns.push(...jobs.map(([key, job]) => jobPattern(key, job)))
  }
  return patterns
}

export function requiredCheckGaps(files: ProjectFiles, contexts: readonly string[]): ContractGap[] {
  const patterns = workflowJobs(files)
  if (patterns === undefined) return []
  return contexts
    .filter((context) => !patterns.some((pattern) => pattern.test(context)))
    .map((context) => ({
      path: '.github/workflows',
      severity: 'warning',
      message: `il ruleset di \`main\` chiede il controllo «${context}», che nessun job dei workflow riporta: ogni PR resta ferma su «Expected — Waiting for status» finché non lo si toglie dal ruleset`,
    }))
}
