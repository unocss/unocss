import type { UserConfig } from '@unocss/core'
import type { CompletionItem, CompletionList } from 'vscode-languageserver'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createGenerator } from '@unocss/core'
import { presetAttributify } from '@unocss/preset-attributify'
import { presetWind3 } from '@unocss/preset-wind3'
import { presetWind4 } from '@unocss/preset-wind4'
import { describe, expect, it, vi } from 'vitest'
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

  async function completeInFile(filePath: string, languageId: string, text: string, offset = text.length): Promise<CompletionList | null> {
    const fileUri = pathToFileURL(path.resolve(filePath)).href
    doc = TextDocument.create(fileUri, languageId, 1, text)
    return await onCompletion({
      textDocument: { uri: fileUri },
      position: doc.positionAt(offset),
    })
  }

  return {
    uno,
    generate,
    complete,
    completeInFile,
    probeColor: async () => (await complete('probe')).find(item => item.label === 'probe')?.documentation,
    async reload(next: UserConfig<any>) {
      await uno.setConfig(next)
      resetAutoCompleteCache(ctx)
    },
  }
}

/** The rule reads `color` on each parse. Without a color, `probe` is suggested but does not match. */
async function setupProbe(initial: string | undefined, selector = 'probe') {
  const state = {
    color: initial,
    ready: Promise.resolve(),
  }
  const context = await setup({
    presets: [
      { name: '@unocss/preset-attributify' },
    ],
    rules: [
      [
        /^(?:probe|\[probe=""\])$/,
        async ([matched]) => {
          await state.ready
          return matched === selector && state.color
            ? { color: state.color }
            : undefined
        },
        { autocomplete: 'probe' },
      ],
    ],
  })
  return { ...context, state }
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

it('returns colors when outputToCssLayers is null', async () => {
  const { probeColor } = await setup({
    rules: [
      [
        'probe',
        { color: '#ff0000' },
      ],
    ],
    // A config file without type checks can contain `null`.
    outputToCssLayers: null as any,
  })

  expect(await probeColor()).toBe('#ff0000')
})

describe.each([
  'probe',
  '[probe=""]',
])('after the generator drops the result of %s', (selector) => {
  describe.each<[string, string | undefined, string | undefined]>([
    ['another color', '#ff0000', '#0000ff'],
    ['no match', '#ff0000', undefined],
    ['a match after a miss', undefined, '#0000ff'],
  ])('%s', (_, before, after) => {
    it.each([
      ['before CSS is generated again', false],
      ['after CSS is generated again', true],
    ])('uses the current color %s', async (_, regenerate) => {
      const { generate, probeColor, state, uno } = await setupProbe(before, selector)
      expect(await probeColor()).toBe(before)

      state.color = after
      uno.invalidateToken(selector)
      if (regenerate)
        await uno.generate(new Set([selector]), { preflights: false })
      expect(await probeColor()).toBe(after)

      generate.mockClear()
      expect(await probeColor()).toBe(after)
      expect(generate).not.toHaveBeenCalled()
    })
  })

  it('uses the current color after all token results are cleared', async () => {
    const { probeColor, state, uno } = await setupProbe('#ff0000', selector)
    expect(await probeColor()).toBe('#ff0000')

    state.color = '#0000ff'
    uno.resetTokenProcessing()
    expect(await probeColor()).toBe('#0000ff')
  })

  it('uses the current color after requests that ran during an async rule', async () => {
    const { probeColor, state, uno } = await setupProbe('#ff0000', selector)
    expect(await probeColor()).toBe('#ff0000')

    const gate = Promise.withResolvers<void>()
    state.color = '#0000ff'
    state.ready = gate.promise
    uno.invalidateToken(selector)
    const pending = [
      probeColor(),
      probeColor(),
    ]
    gate.resolve()

    expect(await Promise.all(pending)).toEqual(['#0000ff', '#0000ff'])
    expect(await probeColor()).toBe('#0000ff')
  })
})

it('does not reuse a color from a request that started before the config changed', async () => {
  const { probeColor, reload, state, uno } = await setupProbe('#ff0000')
  await probeColor()
  const gate = Promise.withResolvers<void>()
  state.ready = gate.promise
  uno.invalidateToken('probe')
  const pending = probeColor()

  await reload({
    rules: [
      [
        'probe',
        { color: '#0000ff' },
      ],
    ],
  })
  expect(await probeColor()).toBe('#0000ff')
  gate.resolve()

  await pending
  expect(await probeColor()).toBe('#0000ff')
})

describe('theme() function completion', () => {
  it('completes nested theme keys and values in CSS files', async () => {
    const { completeInFile } = await setup({
      theme: {
        colors: {
          red: {
            DEFAULT: '#ef4444',
            300: '#fca5a5',
          },
          blue: '#3b82f6',
        },
        spacing: {
          sm: '0.5rem',
        },
        fontSize: {
          base: ['1rem', '1.5rem'],
        },
      },
    })

    const top = await completeInFile('/workspace/style.css', 'css', '.a { color: theme(\'')
    expect(top?.isIncomplete).toBe(false)
    expect(top?.items.map(i => i.label)).toEqual(['colors', 'spacing', 'fontSize'])

    const nested = await completeInFile('/workspace/style.css', 'css', '.a { color: theme(\'colors.')
    expect(nested?.items).toEqual([
      expect.objectContaining({ label: 'red', kind: CompletionItemKind.Property, detail: '#ef4444' }),
      expect.objectContaining({
        label: 'blue',
        kind: CompletionItemKind.Color,
        detail: '#3b82f6',
        documentation: '#3b82f6',
      }),
    ])

    const shadeText = '.a { color: theme("colors.red.3") }'
    const shadeOffset = shadeText.indexOf('3"') + 1
    const shades = await completeInFile('/workspace/style.css', 'css', shadeText, shadeOffset)
    expect(shades?.items).toEqual([
      {
        label: '300',
        kind: CompletionItemKind.Color,
        detail: '#fca5a5',
        documentation: '#fca5a5',
        textEdit: {
          range: {
            start: { line: 0, character: shadeOffset - 1 },
            end: { line: 0, character: shadeOffset },
          },
          newText: '300',
        },
      },
    ])
    expect(shades?.items[0].data).toBeUndefined()

    const spacing = await completeInFile('/workspace/style.css', 'css', '.a { padding: theme(\'spacing.')
    expect(spacing?.items).toEqual([
      expect.objectContaining({ label: 'sm', kind: CompletionItemKind.Value, detail: '0.5rem' }),
    ])

    const fontSize = await completeInFile('/workspace/style.css', 'css', '.a { font-size: theme(\'fontSize.')
    expect(fontSize).toBeNull()
  })

  it('completes inside Vue <style> blocks and respects boundaries and guards', async () => {
    const { completeInFile } = await setup({
      theme: {
        colors: {
          red: { 300: '#fca5a5' },
          blue: '#3b82f6',
        },
      },
    }, 1)

    const limited = await completeInFile('/workspace/style.css', 'css', '.a { color: theme(\'colors.')
    expect(limited?.isIncomplete).toBe(true)
    expect(limited?.items).toHaveLength(1)

    const vueCss = '<template><div /></template>\n<style>\n.a { color: theme(\'colors.re\'); }\n</style>'
    const vueOffset = vueCss.indexOf('re\'') + 2
    const vueResult = await completeInFile('/workspace/App.vue', 'vue', vueCss, vueOffset)
    expect(vueResult?.items).toEqual([
      expect.objectContaining({
        label: 'red',
        textEdit: {
          range: {
            start: { line: 2, character: 26 },
            end: { line: 2, character: 28 },
          },
          newText: 'red',
        },
      }),
    ])

    const outsideStyle = await completeInFile('/workspace/App.vue', 'vue', '<template><div :x="theme(\'colors." /></template>')
    expect(outsideStyle?.items.some(i => i.label === 'red')).not.toBe(true)

    const inTs = await completeInFile('/workspace/app.ts', 'typescript', 'theme(\'colors.')
    expect(inTs?.items.some(i => i.label === 'red')).not.toBe(true)

    const alpha = await completeInFile('/workspace/style.css', 'css', '.a { color: theme(\'colors.red.300/5')
    expect(alpha?.items.some(i => i.label === '300')).not.toBe(true)

    const customFn = await completeInFile('/workspace/style.css', 'css', '.a { color: my-theme(\'colors.')
    expect(customFn?.items.some(i => i.label === 'red')).not.toBe(true)

    const proto = await completeInFile('/workspace/style.css', 'css', '.a { color: theme(\'__proto__.')
    expect(proto?.items ?? []).toEqual([])
  })
})
