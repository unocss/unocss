import type { Extractor, UserConfig } from '@unocss/core'
import presetAttributify from '@unocss/preset-attributify'
import presetWind4 from '@unocss/preset-wind4'
import { describe, expect, it, vi } from 'vitest'
import { createContext } from '#integration/context'
import { markPureExtract } from '#integration/pure-extract'
import { createFileMatcher } from '../src/file-matcher'

async function setup(config: UserConfig<any>, watch = true) {
  const ctx = createContext<UserConfig<any>>({ ...config, configFile: false })
  await ctx.ready
  const matcher = createFileMatcher(ctx, watch)
  return {
    uno: ctx.uno,
    match: async (code: string, id = 'a.html') => [
      ...await matcher.match(id, code),
    ],
  }
}

const rules: UserConfig['rules'] = [
  [
    /^m-(\d+)$/,
    ([, d]) => ({ margin: d }),
  ],
]

describe('file matcher', () => {
  it.each([
    [true, 1],
    [false, 2],
  ])('extracts unchanged code again only without watch (watch: %s)', async (watch, calls) => {
    const { uno, match } = await setup({
      presets: [
        presetWind4(),
        presetAttributify(),
      ],
      safelist: ['p-1'],
    }, watch)
    const extract = vi.spyOn(uno, 'applyExtractors')
    const matched = await match('<div class="m-1 unknown" m="2">')
    expect(matched).toEqual(expect.arrayContaining(['m-1', '[m~="2"]', 'p-1']))
    expect(await match('<div class="m-1 unknown" m="2">')).toEqual(matched)
    expect(extract).toHaveBeenCalledTimes(calls)
  })

  it.each([true, false])('calls safelist functions for each file (watch: %s)', async (watch) => {
    let count = 0
    const { match } = await setup({
      rules,
      safelist: [
        () => `m-${++count}`,
      ],
    }, watch)
    expect([await match('a'), await match('a'), await match('a', 'b.html')]).toEqual([
      ['m-1'],
      ['m-2'],
      ['m-3'],
    ])
  })

  it('does not reuse a custom function in a copy of a built-in extractor', async () => {
    let count = 0
    const preset = presetWind4()
    const extractorDefault = {
      ...preset.extractorDefault as Extractor,
      extract: () => [`m-${++count}`],
    }
    const { match } = await setup({
      presets: [
        { ...preset, extractorDefault },
      ],
    })
    expect([await match('a'), await match('a')]).toEqual([
      ['m-1'],
      ['m-2'],
    ])
  })

  it.each<[string, (extractors: Extractor[], next: Extractor) => void]>([
    [
      'list',
      (extractors, next) => extractors.splice(0, 1, next),
    ],
    [
      'function',
      (extractors, next) => extractors[0].extract = next.extract,
    ],
  ])('extracts again after an in-place change of the extractor %s', async (_, change) => {
    const pure = (token: string): Extractor => ({
      name: 'pure',
      extract: markPureExtract(() => [token]),
    })
    const { uno, match } = await setup({
      rules,
      extractorDefault: pure('m-1'),
    })
    expect(await match('a')).toEqual(['m-1'])
    change(uno.config.extractors, pure('m-2'))
    expect(await match('a')).toEqual(['m-2'])
  })

  it('does not reuse a pending extraction of the old config', async () => {
    let finish!: () => void
    const pending = new Promise<void>(resolve => finish = resolve)
    const extract = markPureExtract(async () => {
      await pending
      return ['m-1']
    })
    const { uno, match } = await setup({
      rules,
      extractorDefault: { name: 'slow', extract },
    })
    const old = match('m-2')
    await uno.setConfig({ rules })
    await match('m-3', 'b.html')
    finish()
    await old
    expect(await match('m-2')).toEqual(['m-2'])
  })

  it('runs async handlers of invalidated tokens file by file', async () => {
    const log: string[] = []
    const { uno, match } = await setup({
      rules: [
        [
          /^m-(\d)$/,
          async ([token]) => {
            log.push(`start ${token}`)
            await new Promise(resolve => setTimeout(resolve))
            log.push(`end ${token}`)
            return { margin: 0 }
          },
        ],
      ],
    })
    const build = async () => {
      log.length = 0
      await match('m-1')
      await match('m-2', 'b.html')
      return [...log]
    }
    const first = await build()
    expect(first).toEqual([
      'start m-1',
      'end m-1',
      'start m-2',
      'end m-2',
    ])
    expect(await build()).toEqual([])
    uno.invalidateToken('m-1')
    uno.invalidateToken('m-2')
    expect(await build()).toEqual(first)
  })
})
