import { posix } from 'node:path'
import { routePattern } from './routes.ts'
import {
  firstManifest,
  type RawManifest,
  type RawRoute,
  type RawScript,
  type RawStyle,
  type ServerFile,
} from './vercel-manifest.ts'

export type SsrRoute = {
  route: string
  entries: string[]
  stylesheets: string[] | null
  inline: string[]
  unmapped: boolean
  unknownIslands: string[]
}

type SsrPage = { scripts: RawScript[]; styles: RawStyle[] | undefined; route: string; component: string }

const ASSET = /^(?:.*\/)?_astro\/([^/?#]+\.js)(?:[?#].*)?$/
const STYLESHEET = /^(?:.*\/)?_astro\/([^?#]+\.css)(?:[?#].*)?$/
const RENDERER_RUNTIME = /^@astrojs\/[\w-]+\/client\.js$/
const COMPONENT_SCRIPT = '?astro&type=script'
const PAGE_ROUTE = /\["(src\/pages\/[^"]+)", (_page\d+)\]/g
const PAGE_IMPORT = /(?:var|const|let) (_page\d+) = \(\) => import\("(\.{1,2}\/[^"]+\.mjs)"\)/g
const ISLAND_PATH = /"client:component-path":\s*"([^"]+)"/g
const SERVER_IMPORT = /(?<![\w$.])(?:from|import)\s*"(\.{1,2}\/[^"]+\.mjs)"/g

const resolve = (from: string, specifier: string): string => posix.join(posix.dirname(from), specifier)

function pageChunks(file: ServerFile): Map<string, string> {
  const chunkOf = new Map(
    [...file.source.matchAll(PAGE_IMPORT)].map(([, name, path]) => [name, resolve(file.path, path as string)]),
  )
  const pages = new Map<string, string>()
  for (const [, component, name] of file.source.matchAll(PAGE_ROUTE)) {
    const chunk = chunkOf.get(name)
    if (chunk !== undefined) pages.set(component as string, chunk)
  }
  return pages
}

// Il file del manifest nomina ogni modulo del sito: seguirlo attribuirebbe a ogni pagina tutte le isole.
function serverClosure(start: string, files: ReadonlyMap<string, string>, manifestFile: string): string[] {
  const reached = new Map<string, string>()
  const queue = [start]
  while (queue.length > 0) {
    const path = queue.pop() as string
    const source = files.get(path)
    if (path === manifestFile || reached.has(path) || source === undefined) continue
    reached.set(path, source)
    for (const [, specifier] of source.matchAll(SERVER_IMPORT)) queue.push(resolve(path, specifier as string))
  }
  return [...reached.values()]
}

const assetOf = (value: string | undefined, pattern = ASSET): string | undefined => value?.match(pattern)?.[1]

function clientModules(manifest: RawManifest): Map<string, string> {
  const inlined = new Set((manifest.inlinedScripts ?? []).map(([specifier]) => specifier))
  const modules = new Map<string, string>()
  for (const [specifier, value] of Object.entries(manifest.entryModules ?? {})) {
    const asset = assetOf(value)
    if (asset !== undefined && !inlined.has(specifier)) modules.set(specifier, asset)
  }
  return modules
}

function routeEntries(page: SsrPage, texts: readonly string[], modules: ReadonlyMap<string, string>): string[] {
  const used = [...modules].filter(
    ([specifier]) => !RENDERER_RUNTIME.test(specifier) && texts.some((text) => text.includes(`"${specifier}"`)),
  )
  const hasIsland = used.some(([specifier]) => !specifier.includes(COMPONENT_SCRIPT))
  const runtimes = hasIsland ? [...modules].filter(([specifier]) => RENDERER_RUNTIME.test(specifier)) : []
  const scripts = page.scripts.filter((script) => script.type === 'external').map((script) => assetOf(script.value))
  const names = [...scripts, ...[...used, ...runtimes].map(([, asset]) => asset)]
  return [...new Set(names.filter((name) => name !== undefined))].sort()
}

function routeInline(page: SsrPage, texts: readonly string[], inlined: readonly [string, string][]): string[] {
  const fromRoute = page.scripts.filter((script) => script.type === 'inline').map((script) => script.value)
  const rendered = inlined.filter(([specifier]) => texts.some((text) => text.includes(`"${specifier}"`)))
  return [...fromRoute.filter((code) => typeof code === 'string'), ...rendered.map(([, code]) => code)]
}

const unknownIslands = (texts: readonly string[], modules: ReadonlyMap<string, string>): string[] =>
  [...new Set(texts.flatMap((text) => [...text.matchAll(ISLAND_PATH)].map(([, path]) => path as string)))]
    .filter((path) => !modules.has(path))
    .sort()

const routeStylesheets = (styles: readonly RawStyle[] | null | undefined): string[] | null =>
  !Array.isArray(styles)
    ? null
    : [
        ...new Set(
          styles
            .filter((style) => style.type === 'external')
            .map((style) => assetOf(style.src, STYLESHEET))
            .filter((name) => name !== undefined),
        ),
      ].sort()

function ssrPage({ scripts = [], styles, routeData }: RawRoute): SsrPage[] {
  if (routeData?.type !== 'page' || routeData.origin !== 'project' || routeData.prerender !== false) return []
  const { route, component } = routeData
  return typeof route === 'string' && typeof component === 'string' ? [{ scripts, styles, route, component }] : []
}

export function ssrRoutes(files: readonly ServerFile[]): SsrRoute[] | null {
  const found = firstManifest(files)
  return found === null ? null : routesOf(found.host, found.manifest, files)
}

function astroPattern(route: string, pattern: unknown): RegExp {
  if (typeof pattern === 'string') {
    try {
      return new RegExp(pattern)
    } catch {}
  }
  return routePattern(route)
}

export function onDemandPatterns(files: readonly ServerFile[]): RegExp[] | null {
  const found = firstManifest(files)
  if (found === null) return null
  return (found.manifest.routes ?? []).flatMap(({ routeData }) =>
    routeData?.prerender === false && typeof routeData.route === 'string'
      ? [astroPattern(routeData.route, routeData.pattern)]
      : [],
  )
}

function routesOf(host: ServerFile, manifest: RawManifest, files: readonly ServerFile[]): SsrRoute[] {
  const sources = new Map(files.map((file) => [file.path, file.source]))
  const chunks = pageChunks(host)
  const modules = clientModules(manifest)
  return (manifest.routes ?? []).flatMap(ssrPage).map((page) => {
    const chunk = chunks.get(page.component)
    const texts = chunk === undefined ? [] : serverClosure(chunk, sources, host.path)
    return {
      route: page.route,
      entries: routeEntries(page, texts, modules),
      stylesheets: routeStylesheets(page.styles),
      inline: routeInline(page, texts, manifest.inlinedScripts ?? []),
      unmapped: chunk === undefined,
      unknownIslands: unknownIslands(texts, modules),
    }
  })
}
