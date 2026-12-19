import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { missingInput } from '../lib/cli.ts'
import {
  type GeneratorsSetting,
  generatorsSetting,
  type ImageSource,
  imagesSetting,
  loadConfig,
} from '../lib/config.ts'
import { usesPanel } from '../lib/contract.ts'
import { refusedInMonorepo } from '../lib/monorepo.ts'
import { workspacePackages } from '../lib/workspace.ts'
import { PROJECT_GENERATORS } from './plopfile.mjs'

// plop risolve i template dalla cartella del plopfile e scrive in `--dest`: il plopfile sta nel
// pacchetto, la destinazione è il progetto da cui si lancia il comando.
export function plopCommand(args: string[], cwd: string): string[] {
  const require = createRequire(import.meta.url)
  const plopBin = join(dirname(require.resolve('plop/package.json')), 'bin', 'plop.js')
  const plopfile = fileURLToPath(new URL('./plopfile.mjs', import.meta.url))
  return [plopBin, '--plopfile', plopfile, '--dest', cwd, ...args]
}

export const plopEnv = (
  generators: GeneratorsSetting,
  images: ImageSource,
  base: NodeJS.ProcessEnv = process.env,
  panel = false,
): NodeJS.ProcessEnv => ({
  ...base,
  OFFICINA_IMAGES: images,
  ...(generators === 'project' ? { OFFICINA_GENERATORS: 'project' } : {}),
  ...(panel ? { OFFICINA_PANEL: '1' } : {}),
})

export async function main(args: string[] = []): Promise<number> {
  if (refusedInMonorepo(workspacePackages(process.cwd()))) return 1
  const config = await loadConfig(process.cwd())
  const setting = generatorsSetting(config)
  if (setting === false) {
    console.error(
      '\n✗ Il progetto ha spento i generatori con `features.generators: false`: quelli del pacchetto\n' +
        '  scriverebbero codice che qui non si incastra.\n',
    )
    return 1
  }
  if (setting === 'project' && missingInput(PROJECT_GENERATORS, "con `generators: 'project'` i generatori sono i suoi"))
    return 1

  const env = plopEnv(setting, imagesSetting(config), process.env, usesPanel(process.cwd()))
  const result = spawnSync(process.execPath, plopCommand(args, process.cwd()), { stdio: 'inherit', env })
  return result.status ?? 1
}
