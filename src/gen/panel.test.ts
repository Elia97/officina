import { afterEach, describe, expect, it } from 'vitest'

import {
  assertPanelCollectionInjectable,
  assertPanelPageCreatable,
  assertPanelRegistries,
  assertPanelSectionInjectable,
  injectPanelCollection,
  injectPanelSection,
} from './panel.mjs'
import {
  cleanupRoots,
  makeRoot,
  names,
  PANEL_COLLECTIONS,
  PANEL_PAGES,
  panelRegistries,
  read,
} from './test-helpers/gen-fixture.ts'

const homepage = names('homepage')
const features = names('features')
const intro = names('intro')

const withRegistries = (overrides: Record<string, string | null> = {}) =>
  makeRoot({ ...panelRegistries(), ...overrides })

afterEach(cleanupRoots)

describe('gen:section nel registro delle pagine', () => {
  it('aggiunge la sezione alla sua pagina, con il file della lingua di default, lo schema e il componente', () => {
    const root = withRegistries()

    injectPanelSection({ root, collection: homepage, section: features, sectionTitle: 'Features', pageTitle: 'X' })

    const pages = read(root, PANEL_PAGES)
    expect(pages).toMatch(/import \{ featuresSectionSchema \} from ["']@\/lib\/schemas\/homepage\/features["']/)
    expect(pages).toMatch(/import Features from ["']@\/components\/homepage\/features\.astro["']/)
    expect(pages).toContain(
      "features: { title: 'Features', file: 'src/content/homepage/features.yml', schema: featuresSectionSchema(), component: Features }",
    )
    expect(pages).toContain("title: 'Homepage'")
  })

  it('apre la pagina che il registro non ha ancora', () => {
    const root = withRegistries()

    injectPanelSection({ root, collection: names('about'), section: intro, sectionTitle: 'Intro', pageTitle: 'About' })

    expect(read(root, PANEL_PAGES)).toMatch(/about: \{ title: 'About', sections: \{\s*intro: \{ title: 'Intro'/)
  })

  it('si ferma prima di scrivere su una sezione già registrata', () => {
    const root = withRegistries()

    expect(() => assertPanelSectionInjectable({ root, collection: homepage, section: names('hero') })).toThrow(
      'section "hero" is already registered on the page "homepage"',
    )
  })

  it('si ferma se il registro manca', () => {
    const root = withRegistries({ [PANEL_PAGES]: null })

    expect(() => assertPanelSectionInjectable({ root, collection: homepage, section: features })).toThrow(
      `${PANEL_PAGES}: missing — with @elia97/pannello among the dependencies`,
    )
  })
})

describe('i nomi già presi nel registro delle pagine', () => {
  it('mette la collection davanti allo schema e al componente di una sezione con lo stesso nome in un’altra pagina', () => {
    const root = withRegistries()

    injectPanelSection({
      root,
      collection: names('about'),
      section: names('hero'),
      sectionTitle: 'Hero',
      pageTitle: 'About',
    })

    const pages = read(root, PANEL_PAGES)
    expect(pages).toMatch(
      /import \{ heroSectionSchema as aboutHeroSectionSchema \} from ["']@\/lib\/schemas\/about\/hero["']/,
    )
    expect(pages).toContain('schema: aboutHeroSectionSchema(), component: AboutHero }')
    expect(pages).toMatch(/import AboutHero from ["']@\/components\/about\/hero\.astro["']/)
  })
})

describe('gen:collection a sezioni nel registro delle pagine', () => {
  it('si ferma su una pagina già registrata', () => {
    const root = withRegistries()

    expect(() => assertPanelPageCreatable({ root, collection: homepage, section: intro })).toThrow(
      'the page "homepage" is already registered',
    )
  })
})

describe('gen:collection nel registro delle collection', () => {
  it('registra una collection di dati con la sua cartella e il suo schema', () => {
    const root = withRegistries()

    injectPanelCollection({ root, collection: names('services'), title: 'Services', document: false })

    const collections = read(root, PANEL_COLLECTIONS)
    expect(collections).toMatch(/import \{ servicesSchema \} from ["']@\/lib\/schemas\/services["']/)
    expect(collections).toMatch(/import ServicesEntry from ["']@\/components\/services\/services-entry\.astro["']/)
    expect(collections).toContain(
      "services: { title: 'Services', folder: 'src/content/services', format: 'yaml', schema: servicesSchema, component: ServicesEntry }",
    )
  })

  it('registra i documenti come markdown, con la chiave fra apici se il nome ha un trattino', () => {
    const root = withRegistries()

    injectPanelCollection({
      root,
      collection: names('caseStudies', 'case-studies'),
      title: 'Case studies',
      document: true,
    })

    expect(read(root, PANEL_COLLECTIONS)).toContain(
      "'case-studies': { title: 'Case studies', folder: 'src/content/case-studies', format: 'markdown'",
    )
  })

  it('si ferma su una collection già registrata', () => {
    const root = withRegistries()
    injectPanelCollection({ root, collection: names('services'), title: 'Services', document: false })

    expect(() => assertPanelCollectionInjectable({ root, collection: names('services') })).toThrow(
      'a collection named "services" is already registered',
    )
  })
})

describe('la forma dei registri', () => {
  it('accetta i registri del README e quelli che non ci sono', () => {
    expect(() => assertPanelRegistries({ root: withRegistries() })).not.toThrow()
    expect(() => assertPanelRegistries({ root: makeRoot() })).not.toThrow()
  })

  it('rifiuta un registro non esportato, senza la funzione del pacchetto o con un argomento che non è un oggetto', () => {
    const shapes = {
      'const collections = definePanelCollections({})': 'no `export const collections`',
      'export const collections = {}': '`collections` is not initialized with `definePanelCollections(…)`',
      'export const collections = definePanelCollections(all)':
        'the argument of `definePanelCollections` is not an object literal',
    }
    for (const [source, problem] of Object.entries(shapes)) {
      const root = withRegistries({ [PANEL_COLLECTIONS]: source })
      expect(() => assertPanelRegistries({ root })).toThrow(problem)
    }
  })
})
