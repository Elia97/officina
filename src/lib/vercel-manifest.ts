export type ServerFile = { path: string; source: string }

export type RawScript = { type?: string; value?: string }

export type RawStyle = { type?: string; src?: string }

export type RawRoute = {
  scripts?: RawScript[]
  styles?: RawStyle[]
  routeData?: {
    route?: unknown
    component?: unknown
    type?: string
    origin?: string
    prerender?: boolean
    pattern?: unknown
  }
}

export type RawManifest = {
  routes?: RawRoute[]
  entryModules?: Record<string, string>
  inlinedScripts?: [string, string][]
}

const MANIFEST_CALL = 'deserializeManifest({'

function objectLiteralAt(source: string, start: number): string | null {
  let depth = 0
  let quoted = false
  for (let i = start; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char === '\\') i++
      else if (char === '"') quoted = false
    } else if (char === '"') quoted = true
    else if (char === '{') depth++
    else if (char === '}' && --depth === 0) return source.slice(start, i + 1)
  }
  return null
}

function parseManifest(source: string): RawManifest | null {
  const call = source.indexOf(MANIFEST_CALL)
  const literal = call === -1 ? null : objectLiteralAt(source, call + MANIFEST_CALL.length - 1)
  if (literal === null) return null
  try {
    return JSON.parse(literal) as RawManifest
  } catch {
    return null
  }
}

export function firstManifest(files: readonly ServerFile[]): { host: ServerFile; manifest: RawManifest } | null {
  for (const host of files) {
    const manifest = parseManifest(host.source)
    if (manifest !== null) return { host, manifest }
  }
  return null
}
