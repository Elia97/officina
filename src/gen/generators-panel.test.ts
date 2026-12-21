import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { contentFindings } from '../lib/check-placeholders.ts'
import collectionGenerator from './collection.mjs'
import sectionGenerator from './section.mjs'
import { actionsFor, functionSteps, promptNamed, registerWith, runAction } from './test-helpers/fake-plop.ts'
import {
  cleanupRoots,
  makeRoot,
  PANEL_COLLECTIONS,
  PANEL_PAGES,
  panelRegistries,
  read,
} from './test-helpers/gen-fixture.ts'
import { generate } from './test-helpers/render.ts'

const gallery = { collection: 'homepage', name: 'gallery', image: true }
const about = { name: 'about', sections: true, page: 'about-us', section: 'intro', image: false }
const services = { name: 'services', sections: false, document: false }

const COLLECTION_SCHEMA = 'src/lib/schemas/{{dashCase name}}.ts'

let original: string

const enter = (overrides: Record<string, string | null> = {}): string => {
  const root = makeRoot(overrides)
  process.chdir(root)
  return root
}

// Pre-volo e iniezione, senza il post-gen che lancerebbe `astro sync`.
function run(define: typeof sectionGenerator, name: string, answers: Record<string, string | boolean>): void {
  const { plop, config } = registerWith(define, name)
  const { preflight, inject } = functionSteps(actionsFor(config, answers))
  runAction(preflight, answers, plop)
  runAction(inject, answers, plop)
}

beforeEach(() => {
  original = process.cwd()
})

afterEach(() => {
  process.chdir(original)
  cleanupRoots()
  vi.unstubAllEnvs()
})

describe('le etichette dei campi', () => {
  it('ogni campo di una sezione e di una collection generata porta la sua etichetta', () => {
    enter()
    const section = generate(sectionGenerator, 'section', { ...gallery, image: false })[
      'src/lib/schemas/homepage/gallery.ts'
    ]
    const documents = generate(collectionGenerator, 'collection', { ...services, document: true })[COLLECTION_SCHEMA]

    expect(section).toContain("title: z.string().min(1).meta({ label: 'Titolo' }),")
    expect(section).toContain("body: z.string().optional().meta({ label: 'Testo', widget: 'textarea' }),")
    expect(section).toContain("buttons: z.array(ctaSchema).default([]).meta({ label: 'Pulsanti' }),")
    expect(documents).toContain("pubDate: z.coerce.date().meta({ label: 'Data di pubblicazione' }),")
    expect(documents).toContain("draft: z.boolean().default(false).meta({ label: 'Bozza' }),")
  })
})

describe('gen:section con il pannello', () => {
  beforeEach(() => {
    vi.stubEnv('OFFICINA_PANEL', '1')
    vi.stubEnv('OFFICINA_IMAGES', 'cloudinary')
  })

  it('la foto usa lo schema del pacchetto, qualunque sia `images`, e il componente del pannello', () => {
    enter()
    const files = generate(sectionGenerator, 'section', gallery)
    const schema = files['src/lib/schemas/homepage/gallery.ts']
    const component = files['src/components/homepage/gallery.astro']

    expect(schema).toContain("import { imageSchema } from '@elia97/pannello'")
    expect(schema).toContain("import { ctaSchema } from '../common'")
    expect(schema).toContain("    image: imageSchema().meta({ label: 'Foto' }),")
    expect(schema).not.toContain('SchemaContext')
    expect(component).toContain("import PanelImage from '@/components/ui/panel-image.astro'")
    expect(component).toContain('<PanelImage\n      src={image.src}\n      alt={image.alt}')
    expect(component).not.toContain('<Photo')
  })

  it('il contenuto parte da un percorso del sito che check placeholders ferma', () => {
    enter()
    const content = generate(sectionGenerator, 'section', gallery)['src/content/homepage/gallery.yml'] ?? ''

    expect(content).toContain("image:\n  src: '/<IMAGE_SRC>'\n  alt: '<IMAGE_ALT>'")
    expect(contentFindings(content).map(({ message }) => message)).toContain('segnaposto del template <IMAGE_SRC>')
  })

  it('la domanda sulla foto dice da dove parte il contenuto', () => {
    const { config } = registerWith(sectionGenerator, 'section')

    expect(promptNamed(config, 'image').message).toContain("src '/<IMAGE_SRC>'")
  })

  it('registra la sezione nella sua pagina, senza passarle il contesto di Astro', () => {
    const root = enter(panelRegistries())

    run(sectionGenerator, 'section', gallery)

    expect(read(root, PANEL_PAGES)).toContain(
      "gallery: { title: 'Gallery', file: 'src/content/homepage/gallery.yml', schema: gallerySectionSchema(), component: Gallery }",
    )
    expect(read(root, 'src/lib/schemas/homepage/index.ts')).toContain('gallerySectionSchema()')
  })

  it('si ferma prima di scrivere se il registro delle pagine manca', () => {
    const root = enter()

    expect(() => run(sectionGenerator, 'section', gallery)).toThrow(`${PANEL_PAGES}: missing`)
    expect(read(root, 'src/lib/schemas/homepage/index.ts')).not.toContain('gallerySectionSchema')
  })
})

describe('gen:collection con il pannello', () => {
  beforeEach(() => {
    vi.stubEnv('OFFICINA_PANEL', '1')
  })

  it('apre la pagina a sezioni con il titolo dal suo percorso e la prima sezione', () => {
    const root = enter(panelRegistries())

    run(collectionGenerator, 'collection', about)

    expect(read(root, PANEL_PAGES)).toMatch(
      /about: \{ title: 'About us', sections: \{\s*intro: \{ title: 'Intro', file: 'src\/content\/about\/intro\.yml', schema: introSectionSchema\(\), component: Intro \}/,
    )
  })

  it('registra una collection di dati nel registro delle collection', () => {
    const root = enter(panelRegistries())

    run(collectionGenerator, 'collection', services)

    expect(read(root, PANEL_COLLECTIONS)).toContain(
      "services: { title: 'Services', folder: 'src/content/services', format: 'yaml', schema: servicesSchema, component: ServicesEntry }",
    )
  })

  it('scrive il componente della voce, con il corpo in uno slot per i documenti', () => {
    enter()
    const path = 'src/components/case-studies/case-studies-entry.astro'
    const component = (document: boolean) =>
      generate(collectionGenerator, 'collection', { ...services, name: 'caseStudies', document })[path] ?? ''

    expect(component(false)).toContain("entry: { id: string; collection: 'case-studies'; data: CaseStudiesEntry }")
    expect(component(false)).not.toContain('<slot />')
    expect(component(true)).toContain('<div class="mt-8"><slot /></div>')
  })

  it('esporta dallo schema il tipo della voce, che il componente importa', () => {
    enter()
    const schema = generate(collectionGenerator, 'collection', services)[COLLECTION_SCHEMA]

    expect(schema).toContain('export type ServicesEntry = z.infer<typeof servicesSchema>')
  })
})

describe('senza il pannello', () => {
  it.each([false, true])('lo schema di una collection non esporta il tipo della voce (documenti: %s)', (document) => {
    enter()
    const schema = generate(collectionGenerator, 'collection', { ...services, document })[COLLECTION_SCHEMA]

    expect(schema).toContain('export const servicesSchema')
    expect(schema).not.toContain('export type')
  })

  it('i generatori non chiedono i registri e non li toccano', () => {
    const registries = panelRegistries()
    const root = enter(registries)

    run(sectionGenerator, 'section', { ...gallery, image: false })
    run(collectionGenerator, 'collection', services)

    expect(read(root, PANEL_PAGES)).toBe(registries[PANEL_PAGES])
    expect(read(root, PANEL_COLLECTIONS)).toBe(registries[PANEL_COLLECTIONS])
    expect(Object.keys(generate(collectionGenerator, 'collection', services))).toHaveLength(2)
  })
})
