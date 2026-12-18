import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '@unocss/config'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createContext } from '#integration/context'

const MISSING = '[@unocss/config] Config file not found'

describe('config discovery reporting', () => {
  let parent: string
  let root: string
  let originalCwd: string
  let stderr: string[]

  function captureStderr() {
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: any) => {
      stderr.push(String(chunk))
      return true
    })
  }

  beforeEach(async () => {
    originalCwd = process.cwd()
    parent = await mkdtemp(join(tmpdir(), 'unocss-root-'))
    root = join(parent, 'packages/app')
    await mkdir(root, { recursive: true })
    await writeFile(join(root, 'uno.config.ts'), `export default { rules: [] }`)
    process.chdir(parent)
    stderr = []
  })

  afterEach(async () => {
    process.chdir(originalCwd)
    vi.restoreAllMocks()
    await rm(parent, { recursive: true, force: true })
  })

  it('stays quiet when the root discovered later has a config', async () => {
    captureStderr()

    // Vite resolves its root long after the plugin is created, so the initial
    // discovery at the working directory has already finished.
    const ctx = createContext()
    await ctx.ready
    await ctx.updateRoot(root)

    expect(stderr.filter(line => line.includes(MISSING))).toEqual([])
    expect(ctx.getConfigFileList().some(file => file.endsWith('uno.config.ts'))).toBe(true)
  })

  it('still reports an explicitly requested directory without a config', async () => {
    captureStderr()

    await loadConfig(parent, parent)

    expect(stderr.filter(line => line.includes(MISSING))).toHaveLength(1)
  })
})
