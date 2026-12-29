import { existsSync } from 'node:fs'
import { posix } from 'node:path'

import { trackedAndUntracked } from './git.ts'

export type InRepository = (path: string) => boolean

// Il gate gira prima del commit, e il tree che annota (worktreeTree, src/lib/git.ts) ha già i file nuovi.
export function repositoryFiles(): InRepository {
  const known = new Set(['.'])
  for (const file of trackedAndUntracked())
    for (let path = file; !known.has(path); path = posix.dirname(path)) known.add(path)
  return (path) => existsSync(path) && known.has(posix.normalize(path).replace(/\/$/, ''))
}
