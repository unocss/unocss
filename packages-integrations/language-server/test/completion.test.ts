import type { UserConfig } from '@unocss/core'
import type { CompletionItem, CompletionList } from 'vscode-languageserver'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createGenerator } from '@unocss/core'
import { presetAttributify } from '@unocss/preset-attributify'
import { presetWind3 } from '@unocss/preset-wind3'
import { presetWind4 } from '@unocss/preset-wind4'
import { expect, it, vi } from 'vitest'
import { CompletionItemKind } from 'vscode-languageserver'
import { TextDocument } from 'vscode-languageserver-textdocument'
import { registerCompletion, resetAutoCompleteCache } from '../src/capabilities/completion'
import { defaultSettings } from '../src/types'

const uri = pathToFileURL(path.resolve('/workspace/view.html')).href

async function setup(config: UserConfig<any>, autocompleteMaxItems = defaultSettings.autocompleteMaxItems) {
  const uno = await createGenerator<any>(config)
  const generate = vi.spyOn(uno, 'generate')
  const ctx = {
    uno,
    filter: () => true,
  } as any
  let doc: TextDocument
  let onCompletion!: (params: unknown) => Promise<CompletionList | null>

  registerCompletion(
    {
      onCompletion: (handler: any) => onCompletion = handler,
      onCompletionResolve: () => {},
    } as any,
    {
      get: () => doc,
    } as any,
    () => ({
      isTarget: () => true,
      resolveClosestContext: async () => ctx,
    }) as any,
    () => ({ ...defaultSettings, autocompleteMaxItems }),
  )

  async function complete(input: string): Promise<CompletionItem[]> {
    const before = '<div class="'
    doc = TextDocument.create(uri, 'html', 1, `${before}${input}"></div>`)
    const result = await onCompletion({
      textDocument: { uri },
      position: doc.positionAt(before.length + input.length),
    })
    return result?.items ?? []
  }

  return {
    generate,
    complete,
    probeColor: async () => (await complete('probe')).find(item => item.label === 'probe')?.documentation,
    async reload(next: UserConfig<any>) {
      await uno.setConfig(next)
      resetAutoCompleteCache(ctx)
    },
  }
}

it.each<[string, () => UserConfig<any>]>([
  [
    'Wind3',
    () => ({
      presets: [
        presetWind3(),
      ],
    }),
  ],
  [
    'Wind3 with Attributify',
    () => ({
      presets: [
        presetAttributify(),
        presetWind3(),
      ],
    }),
  ],
  [
    'Wind4',
    () => ({
      presets: [
        presetWind4(),
      ],
    }),
  ],
  [
    'Wind4 with Attributify',
    () => ({
      presets: [
        presetAttributify(),
        presetWind4(),
      ],
    }),
  ],
  [
    'CSS layers without custom names',
    () => ({
      presets: [
        presetWind3(),
      ],
      outputToCssLayers: true,
    }),
  ],
])('returns the same items without generating CSS again: %s', async (_, config) => {
  const { complete, generate } = await setup(config())
  // A processor that changes nothing turns reuse off.
  const uncached = await setup({
    ...config(),
    processors: [
      {
        name: 'unchanged',
        process: css => css,
      },
    ],
  })

  for (const input of ['text-red-', 'font-b']) {
    const first = await complete(input)
    expect(first.length).toBeGreaterThan(0)
    expect(first).toEqual(await uncached.complete(input))

    generate.mockClear()
    expect(await complete(input)).toEqual(first)
    expect(generate).not.toHaveBeenCalled()
  }
})

it('uses the current processor output', async () => {
  let color = '#ff0000'
  const { probeColor } = await setup({
    rules: [
      [
        'probe',
        { color: 'inherit' },
      ],
    ],
    processors: [
      {
        name: 'dynamic',
        process: css => css.replace('inherit', color),
      },
    ],
  })

  expect(await probeColor()).toBe('#ff0000')
  color = '#0000ff'
  expect(await probeColor()).toBe('#0000ff')
})

it.each<[string, (sortLayers: (layers: string[]) => string[]) => UserConfig<any>]>([
  [
    'the config',
    sortLayers => ({ sortLayers }),
  ],
  [
    'a configResolved hook',
    sortLayers => ({
      configResolved: config => void (config.sortLayers = sortLayers),
    }),
  ],
])('uses the current layer order when sortLayers comes from %s', async (_, custom) => {
  let reverse = false
  const { probeColor } = await setup({
    presets: [
      { name: '@unocss/preset-attributify' },
    ],
    rules: [
      [
        'probe',
        { color: '#ff0000' },
        { layer: 'a' },
      ],
      [
        '[probe=""]',
        { color: '#0000ff' },
        { layer: 'b' },
      ],
    ],
    ...custom(layers => reverse
      ? layers.toReversed()
      : layers),
  })

  expect(await probeColor()).toBe('#ff0000')
  reverse = true
  expect(await probeColor()).toBe('#0000ff')
})

it('calls cssLayerName for each request', async () => {
  const cssLayerName = vi.fn((layer: string) => layer)
  const { probeColor } = await setup({
    rules: [
      [
        'probe',
        { color: '#ff0000' },
      ],
    ],
    outputToCssLayers: { cssLayerName },
  })

  expect(await probeColor()).toBe('#ff0000')
  cssLayerName.mockClear()
  expect(await probeColor()).toBe('#ff0000')
  expect(cssLayerName).toHaveBeenCalled()
})

it('uses the new colors after the config of a context changes', async () => {
  const { complete, probeColor, reload } = await setup({
    rules: [
      [
        'probe',
        { color: '#ff0000' },
      ],
    ],
  })
  expect(await probeColor()).toBe('#ff0000')

  await reload({
    rules: [
      [
        'probe',
        { color: '#0000ff' },
      ],
    ],
  })
  expect(await probeColor()).toBe('#0000ff')

  await reload({
    rules: [
      [
        'probe',
        { margin: '0' },
      ],
    ],
  })
  expect((await complete('probe'))[0]).toMatchObject({ label: 'probe', kind: CompletionItemKind.EnumMember })
  expect(await probeColor()).toBeUndefined()
})

it('generates an old suggestion again after many newer suggestions', async () => {
  const { complete, generate, probeColor } = await setup({
    rules: [
      [
        'probe',
        { color: '#ff0000' },
      ],
      ...Array.from({ length: 5000 }, (_, i) => [
        `many-${i}`,
        { order: `${i}` },
      ] as [string, Record<string, string>]),
    ],
  }, 5000)

  await probeColor()
  expect(await complete('many')).toHaveLength(5000)
  generate.mockClear()
  expect(await probeColor()).toBe('#ff0000')
  expect(generate).toHaveBeenCalledOnce()
})
