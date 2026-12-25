import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const script = (name: string) => fileURLToPath(new URL(`../sh/${name}`, import.meta.url))

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'officina-lighthouse-wsl-'))
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

function executable(name: string, body: string): string {
  const path = join(root, name)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`)
  chmodSync(path, 0o755)
  return path
}

function bash(args: string[], env: Record<string, string> = {}) {
  const { status, stdout, stderr } = spawnSync('bash', args, {
    encoding: 'utf8',
    env: { PATH: `${root}/bin:${process.env.PATH}`, HOME: root, ...env },
  })
  return { status, stdout, stderr }
}

const requireChrome = (env: Record<string, string> = {}, before = '') =>
  bash(['-c', `source '${script('chrome.sh')}'; ${before} require_chrome >&2; echo "$CHROME_PATH"`], env)

describe('il Chromium di Linux per Lighthouse', () => {
  const playwright = (build: string) => `.cache/ms-playwright/chromium-${build}/chrome-linux-arm64/chrome`

  it('è quello di Playwright più recente', () => {
    executable(playwright('999'), 'echo 1')
    const latest = executable(playwright('1255'), 'echo 1')
    expect(requireChrome().stdout.trim()).toBe(latest)
  })

  it('è quello di CHROME_PATH quando è impostato', () => {
    executable(playwright('1255'), 'echo 1')
    const chosen = executable('mio/chrome', 'echo 1')
    expect(requireChrome({ CHROME_PATH: chosen }).stdout.trim()).toBe(chosen)
  })

  it('non è mai il Chrome di Windows', () => {
    const linux = executable(playwright('1255'), 'echo 1')
    const windows = executable('windows/chrome.exe', 'echo 1')
    expect(requireChrome({ CHROME_PATH: windows }).stdout.trim()).toBe(linux)
  })

  it('se manca, il comando si ferma e lo dice', () => {
    const { status, stdout, stderr } = requireChrome({}, 'detect_chrome() { return 1; };')
    expect(status).toBe(1)
    expect(stdout).toBe('')
    expect(stderr).toContain('nessun Chrome/Chromium per Linux')
  })
})

describe('with-chrome.sh dopo la misura', () => {
  // chrome-launcher lancia Chrome in un gruppo di processi suo.
  const ABANDON = `setsid "$CHROME_PATH" --headless '--user-data-dir=C:\\AppData\\lighthouse.abc' &
until [[ -s "$HOME/avviato" ]]; do sleep 0.05; done
echo "$CHROME_PATH" >"$HOME/wrapper"
exit 3`

  function measure(windowsDir: string) {
    const chrome = executable(
      'mio/chrome',
      `[[ "$1" == --version ]] && exit 0
sleep 60 &
echo "$$ $! $TMPDIR $*" >"$HOME/avviato"
wait`,
    )
    executable('bin/wslpath', `echo '${windowsDir}'`)
    mkdirSync(windowsDir)
    const { status } = bash([script('with-chrome.sh'), executable('misura', ABANDON)], { CHROME_PATH: chrome })
    const [pid, child, chromeTmp, ...args] = readFileSync(join(root, 'avviato'), 'utf8').trim().split(' ')
    const profile = dirname(readFileSync(join(root, 'wrapper'), 'utf8').trim())
    return { status, pids: [Number(pid), Number(child)], chromeTmp, args, profile }
  }

  const alive = (pid: number) => {
    try {
      return process.kill(pid, 0)
    } catch {
      return false
    }
  }

  it("chiude Chrome e i suoi figli, cancella i profili e tiene l'esito del comando", () => {
    const windowsDir = join(root, 'lighthouse.abc')
    const { status, pids, chromeTmp, args, profile } = measure(windowsDir)
    expect(status).toBe(3)
    expect(args).toEqual(['--headless', '--user-data-dir=C:\\AppData\\lighthouse.abc'])
    expect(pids.map(alive)).toEqual([false, false])
    expect(chromeTmp).toBe(profile)
    expect(existsSync(profile)).toBe(false)
    expect(existsSync(windowsDir)).toBe(false)
  })

  it('non cancella una cartella che non è di chrome-launcher', () => {
    const windowsDir = join(root, 'documenti')
    measure(windowsDir)
    expect(existsSync(windowsDir)).toBe(true)
  })
})
