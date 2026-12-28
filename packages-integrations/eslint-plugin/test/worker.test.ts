import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createGenerator } from '@unocss/core'
import { presetAttributify } from '@unocss/preset-attributify'
import { presetMini } from '@unocss/preset-mini'
import { presetWind3 } from '@unocss/preset-wind3'
import { describe, expect, it, vi } from 'vitest'
import { runAsync, setGenerator } from '../src/worker'

describe('worker', () => {
  it('retries config loading after a failed load', async () => {
    const root = await mkdtemp(join(tmpdir(), 'unocss-eslint-'))
    const id = join(root, 'index.ts')

    try {
      await expect(runAsync(undefined, 'sort', 'w-8', id)).rejects.toThrow('No config file found')
      await writeFile(join(root, 'uno.config.mjs'), 'export default {}')

      expect(await runAsync(undefined, 'sort', 'w-8', id)).toBe('w-8')
    }
    finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('keeps a generator set while a failing load is pending', async () => {
    const root = await mkdtemp(join(tmpdir(), 'unocss-eslint-'))
    const configPath = join(root, 'uno.config.mjs')
    const globals = globalThis as { __unoEslintStarted?: boolean, __unoEslintRelease?: Promise<void> }
    let release!: () => void
    globals.__unoEslintRelease = new Promise<void>(done => release = done)
    await writeFile(configPath, `globalThis.__unoEslintStarted = true
await globalThis.__unoEslintRelease
throw new Error('load failed')
`)

    try {
      const pending = expect(runAsync(configPath, 'attributify-prefix')).rejects.toThrow('load failed')
      await vi.waitFor(() => expect(globals.__unoEslintStarted).toBe(true))
      setGenerator(await createGenerator({
        presets: [
          presetAttributify({ prefix: 'set-' }),
        ],
      }), configPath)
      release()
      await pending

      expect(await runAsync(configPath, 'attributify-prefix')).toBe('set-')
    }
    finally {
      delete globals.__unoEslintStarted
      delete globals.__unoEslintRelease
      await rm(root, { recursive: true, force: true })
    }
  })

  it('uses the default attributify prefix when the preset is absent', async () => {
    setGenerator(await createGenerator())

    expect(await runAsync(undefined, 'attributify-prefix')).toBe('un-')
  })

  it.each([undefined, 'uno-', ''])('reads the attributify prefix %s from resolved presets', async (prefix) => {
    const uno = await createGenerator({
      presets: [
        async () => ({
          name: 'nested',
          presets: [
            presetAttributify({ prefix }),
          ],
        }),
      ],
    })
    setGenerator(uno)

    expect(await runAsync(undefined, 'attributify-prefix')).toBe(prefix ?? 'un-')
  })

  it('blocklist', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
      blocklist: [
        'block',
        [
          /^text-/,
          { message: 'foo' },
        ],
        i => i.includes('green'),
      ],
    })
    setGenerator(uno, undefined)
    const rs = await runAsync(undefined, 'blocklist', 'block !block w-3px bg-green-500 text-red-500')
    expect(rs).toEqual([
      ['block', undefined],
      ['bg-green-500', undefined],
      [
        'text-red-500',
        { message: 'foo' },
      ],
      ['!block', undefined],
    ])
  })
  it('sort', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
    })
    setGenerator(uno, undefined)
    const rs = await runAsync(undefined, 'sort', 'text-red-300 w-8')
    expect(rs).toMatchInlineSnapshot(`"w-8 text-red-300"`)
  })

  it('sort attributify', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
        presetAttributify(),
      ],
    })
    setGenerator(uno, undefined)

    expect(await runAsync(undefined, 'sort-attributify', 'text', 'lg center')).toBe('center lg')
    expect(await runAsync(undefined, 'sort-attributify', 'p', 'y-2 x-4')).toBe('x-4 y-2')
  })

  it('leaves non-attributify attributes untouched', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
        presetAttributify(),
      ],
    })
    setGenerator(uno, undefined)

    expect(await runAsync(undefined, 'sort-attributify', 'title', 'flex block')).toBeUndefined()
  })

  it('sort presetMini should be same as presetWind3', async () => {
    const uno1 = await createGenerator({
      presets: [
        presetMini(),
      ],
    })
    const uno2 = await createGenerator({
      presets: [
        presetWind3(),
      ],
    })

    const input = 'absolute left-1/2 top-1/2 h-100 w-100 flex items-center justify-center -translate-1/2'

    setGenerator(uno1, undefined)
    const rs1 = await runAsync(undefined, 'sort', input)

    setGenerator(uno2, undefined)
    const rs2 = await runAsync(undefined, 'sort', input)

    expect(rs1).toEqual(rs2)
  })
})
