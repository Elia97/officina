import process from 'node:process'

import { panelOn } from './panel.mjs'

// `officina gen` legge `images` da officina.config.ts e la passa qui, come `OFFICINA_GENERATORS`.
const imageSource = () => (process.env.OFFICINA_IMAGES === 'cloudinary' ? 'cloudinary' : 'local')

// Il pannello carica le foto con lo schema del suo pacchetto, qualunque sia `images`.
export const sectionImageSource = () => (panelOn() ? 'pannello' : imageSource())

export function imageData(answers) {
  const image = answers.image === true
  const source = sectionImageSource()
  return {
    localImage: image && source === 'local',
    cloudinaryImage: image && source === 'cloudinary',
    panelImage: image && source === 'pannello',
  }
}
