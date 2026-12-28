import { rm } from 'node:fs/promises'
import { resolve } from 'pathe'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startCli } from '../src/cli-start'
import { getWatcher } from '../src/watcher'
import { outputFile, readFile } from './utils'

// `cli.test.ts` wipes the shared `_temp` dir, so use our own root.
const tempRoot = resolve('_temp-watch-reuse')
let testDir: string
let testId = 0

beforeEach(() => {
  testDir = resolve(tempRoot, `${process.pid}-${testId++}`)
})

afterEach(async () => {
  await (await getWatcher()).close()
})

afterAll(async () => {
  await rm(tempRoot, { recursive: true, force: true })
})

function config(extra = '') {
  return `
import { defineConfig, presetWind4, transformerCompileClass } from 'unocss'
export default defineConfig({ presets: [presetWind4()], transformers: [transformerCompileClass()], ${extra} })`
}

const write = (file: string, content: string) => outputFile(resolve(testDir, file), content)
function run(...args: string[]) {
  return startCli(testDir, [
    '',
    '',
    'views/**/*',
    '--preflights',
    'false',
    ...args,
  ])
}

async function waitForCss(contains: string[], excludes: string[] = []) {
  await vi.waitFor(async () => {
    const css = await readFile(testDir)
    contains.forEach(i => expect(css).toContain(i))
    excludes.forEach(i => expect(css).not.toContain(i))
  }, { timeout: 10_000, interval: 50 })
  // The watch output has to be the same as the output of a new build.
  await run('-o', resolve(testDir, 'fresh.css'))
  expect(await readFile(testDir)).toBe(await readFile(testDir, 'fresh.css'))
}

describe.skipIf(process.version.startsWith('v20'))('cli watch reuse', () => {
  it('keeps shared tokens and drops old tokens after a change and a deletion', async () => {
    await write('uno.config.ts', config())
    await write('views/a.html', '<div class="p-4 m-1"></div>')
    await write('views/b.html', '<div class="p-4 m-2"></div>')
    await run('-w')
    await waitForCss(['.p-4', '.m-1', '.m-2'])

    await write('views/b.html', '<div class="p-4 m-3"></div>')
    await waitForCss(['.p-4', '.m-1', '.m-3'], ['.m-2'])

    await rm(resolve(testDir, 'views/b.html'))
    await waitForCss(['.p-4', '.m-1'], ['.m-3'])
  })

  it('matches unchanged files again after a config reload', async () => {
    await write('uno.config.ts', config())
    await write('views/a.html', '<div class="m-1 box"></div>')
    await run('-w')
    await waitForCss(['.m-1'], ['.box'])

    await write('uno.config.ts', config(`shortcuts: { box: 'p-4' }`))
    await waitForCss(['.m-1', '.box'])
  })

  it('matches unchanged files again after a transformer adds a shortcut', async () => {
    await write('uno.config.ts', config())
    await write('views/a.html', '<div class="m-1 uno-card"></div>')
    await write('views/b.html', '<div class="m-2"></div>')
    await run('-w')
    await waitForCss(['.m-1', '.m-2'], ['.uno-card'])

    await write('views/b.html', '<div class=":uno-card: p-4"></div>')
    await waitForCss(['.m-1', '.uno-card'], ['.m-2'])
  })
})
