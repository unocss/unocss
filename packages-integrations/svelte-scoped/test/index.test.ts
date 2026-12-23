import type { UnocssSveltePreprocessOptions } from '../src/preprocess'
import presetIcons from '@unocss/preset-icons'
import presetTypography from '@unocss/preset-typography'
import presetWind3 from '@unocss/preset-wind3'

import { format as prettier } from 'prettier'
import prettierSvelte from 'prettier-plugin-svelte'
import { preprocess } from 'svelte/compiler'
import { describe, expect, it } from 'vitest'
import UnocssSveltePreprocess from '../src/preprocess'

const defaultOptions: UnocssSveltePreprocessOptions = {
  configOrPath: {
    safelist: ['mb-7px'],
    presets: [
      presetWind3(),
      presetIcons({
        prefix: 'i-',
        extraProperties: {
          'display': 'inline-block',
          'vertical-align': 'middle',
        },
      }),
      presetTypography({
        selectorName: 'uno-prose',
        compatibility: {
          noColonIs: true,
        },
      }),
    ],
  },
}

describe('svelte-preprocessor', () => {
  async function preprocessSFC(code: string, filename = 'Foo.svelte', options: UnocssSveltePreprocessOptions = {}): Promise<string> {
    options = {
      ...defaultOptions,
      ...options,
    }
    const result = await preprocess(code, [
      UnocssSveltePreprocess(options),
    ], { filename })
    return await prettier(result.code, {
      parser: 'svelte',
      plugins: [prettierSvelte],
    })
  }

  const cases = import.meta.glob<string>('./cases/**/Input.svelte', { query: '?raw', import: 'default' })
  for (const [path, loadRaw] of Object.entries(cases)) {
    it(path.replace(/.\/cases\/(.+)\/Input.svelte/, '$1'), async () => {
      const dev = await preprocessSFC(await loadRaw(), path, { combine: false })
      await expect(dev).toMatchFileSnapshot(path.replace('Input.svelte', 'OutputDev.svelte'))
      const prod = await preprocessSFC(await loadRaw(), path)
      await expect(prod).toMatchFileSnapshot(path.replace('Input.svelte', 'OutputProd.svelte'))
    })
  }
})
