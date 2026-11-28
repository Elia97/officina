import { ssrRoutes } from '../vercel-build.ts'
import type { ServerFile } from '../vercel-manifest.ts'

type RouteData = { type?: string; origin?: string; prerender?: boolean; route?: unknown; component?: unknown }

export const page = (
  route: string,
  component: string,
  extra: RouteData = {},
  scripts: object[] = [],
  styles: object[] = [],
) => ({
  scripts,
  styles,
  routeData: { type: 'page', origin: 'project', prerender: false, route, component, ...extra },
})

const PAGE_MAP = [
  'var _page0 = () => import("./chunks/home.mjs");',
  'var _page1 = () => import("./chunks/about.mjs");',
  'const pageMap = new Map([',
  '\t["src/pages/index.astro", _page0],',
  '\t["src/pages/about.astro", _page1],',
  '\t["src/pages/orphan.astro", _page9]',
  ']);',
].join('\n')

export const entry = (manifest: object): ServerFile => ({
  path: 'entry.mjs',
  source: `${PAGE_MAP}\nvar _manifest = deserializeManifest(${JSON.stringify(manifest)});\n`,
})

export const chunk = (name: string, source: string): ServerFile => ({ path: `chunks/${name}`, source })

export const MODULES = {
  '@/components/search': '_astro/search.A1.js',
  'src/components/header.astro?astro&type=script&index=0&lang.ts': '_astro/header.B2.js',
  'src/components/menu.astro?astro&type=script&index=0&lang.ts': '_astro/menu.C3.js',
  '@astrojs/react/client.js': '_astro/client.D4.js',
  'src/content/posts/uno.mdx': 'chunks/uno.mjs',
}

export const INLINED = [['src/components/menu.astro?astro&type=script&index=0&lang.ts', 'console.log("}{")']]

const SITE = [
  chunk('home.mjs', 'import { a } from "./layout.mjs";\nrender("@/components/search");\n'),
  chunk('about.mjs', 'import "./layout.mjs";\n'),
  chunk(
    'layout.mjs',
    [
      'import "./about.mjs";',
      'import "./missing.mjs";',
      'import "../entry.mjs";',
      'renderScript("src/components/header.astro?astro&type=script&index=0&lang.ts");',
      'renderScript("src/components/menu.astro?astro&type=script&index=0&lang.ts");',
    ].join('\n'),
  ),
]

export const routesOf = (routes: object[]) =>
  ssrRoutes([entry({ routes, entryModules: MODULES, inlinedScripts: INLINED }), ...SITE])
