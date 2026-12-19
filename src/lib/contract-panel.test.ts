import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { contractGaps, usesPanel } from './contract.ts'
import { cleanupProjects, completeProject, MANIFEST, write } from './test-helpers/contract-project.ts'

const PANEL_IMAGE = 'src/components/ui/panel-image.astro'
const PAGES = 'src/lib/panel/pages.ts'
const COLLECTIONS = 'src/lib/panel/collections.ts'
const PANEL = { '@elia97/pannello': '^0.3.0' }

afterEach(cleanupProjects)

describe('i punti di aggancio del pannello', () => {
  it('senza il pacchetto non chiede né i registri né il componente della foto', () => {
    const root = completeProject()
    for (const path of [PANEL_IMAGE, PAGES, COLLECTIONS]) rmSync(join(root, path))

    expect(usesPanel(root)).toBe(false)
    expect(contractGaps(root)).toEqual([])
  })

  it('con il pacchetto chiede i due registri e il componente della foto', () => {
    const root = completeProject(PANEL)
    for (const path of [PANEL_IMAGE, PAGES]) rmSync(join(root, path))
    write(root, COLLECTIONS, 'export const collections = {}\n')

    expect(usesPanel(root)).toBe(true)
    expect(contractGaps(root)).toEqual([
      { path: PANEL_IMAGE, message: 'manca: una sezione con la foto del pannello la mostra con questo componente' },
      { path: PAGES, message: 'manca: gen:collection e gen:section registrano lì le pagine a sezioni del pannello' },
      {
        path: COLLECTIONS,
        message: "manca l'ancoraggio `definePanelCollections`: gen:collection registra lì le collection del pannello",
      },
    ])
  })

  it('con il pacchetto le foto sono le sue, e non chiede quelle di `images`', () => {
    const root = completeProject(PANEL)
    for (const path of ['src/assets/placeholder.jpg', 'src/components/ui/photo.astro']) rmSync(join(root, path))
    write(root, 'src/lib/schemas/common.ts', 'export const ctaSchema = {}\n')

    expect(contractGaps(root, 'local')).toEqual([])
    expect(contractGaps(root, 'cloudinary')).toEqual([])
  })

  it('riconosce il pacchetto anche fra le devDependencies', () => {
    const root = completeProject()
    write(root, MANIFEST, JSON.stringify({ devDependencies: PANEL }))

    expect(usesPanel(root)).toBe(true)
  })
})
