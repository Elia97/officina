import { afterEach, describe, expect, it } from 'vitest'

import { assertPanelCollectionInjectable, assertPanelSectionInjectable } from './panel.mjs'
import {
  cleanupRoots,
  makeRoot,
  names,
  PANEL_COLLECTIONS,
  PANEL_PAGES,
  panelRegistries,
} from './test-helpers/gen-fixture.ts'

const homepage = names('homepage')
const features = names('features')
const intro = names('intro')

const withRegistries = (overrides: Record<string, string | null>) => makeRoot({ ...panelRegistries(), ...overrides })

afterEach(cleanupRoots)

describe('i registri che il pre-volo rifiuta', () => {
  it('una pagina senza un oggetto sections', () => {
    const root = withRegistries({
      [PANEL_PAGES]: "export const pages = definePanelPages({ homepage: { title: 'Homepage', sections } })\n",
    })

    expect(() => assertPanelSectionInjectable({ root, collection: homepage, section: features })).toThrow(
      'the page "homepage" has no `sections: { … }` object literal',
    )
  })

  it('lo schema di una sezione con il nome e l’alias già presi', () => {
    const imports =
      "import { introSectionSchema } from '@/lib/schemas/homepage/intro'\n" +
      "import { aboutIntroSectionSchema } from '@/lib/schemas/other'\n"
    const root = withRegistries({ [PANEL_PAGES]: `${imports}export const pages = definePanelPages({})\n` })

    expect(() => assertPanelSectionInjectable({ root, collection: names('about'), section: intro })).toThrow(
      'both `introSectionSchema` and the prefixed `aboutIntroSectionSchema` are already taken',
    )
  })

  it('il componente di una sezione con il nome e l’alias già presi', () => {
    const imports =
      "import Intro from '@/components/homepage/intro.astro'\nimport AboutIntro from '@/components/other.astro'\n"
    const root = withRegistries({ [PANEL_PAGES]: `${imports}export const pages = definePanelPages({})\n` })

    expect(() => assertPanelSectionInjectable({ root, collection: names('about'), section: intro })).toThrow(
      'both `Intro` and the prefixed `AboutIntro` are already taken',
    )
  })

  it.each([
    ['servicesSchema', "import { servicesSchema } from '@/lib/other'"],
    ['ServicesEntry', "import ServicesEntry from '@/components/other.astro'"],
  ])('una collection con il nome %s già preso', (name, statement) => {
    const root = withRegistries({
      [PANEL_COLLECTIONS]: `${statement}\nexport const collections = definePanelCollections({})\n`,
    })

    expect(() => assertPanelCollectionInjectable({ root, collection: names('services') })).toThrow(
      `the identifier \`${name}\` is already taken`,
    )
  })
})
