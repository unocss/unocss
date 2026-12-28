import { createGenerator } from '@unocss/core'
import { describe, expect, it } from 'vitest'
import { compare } from '../src/utils/compare'
import {
  cssSerializationProfile,
  cssSerializationTokens,
  customRuleProfile,
  customRuleToken,
  defaultProfile,
  markupExtractionSource,
  mixedAsyncProfile,
  mixedAsyncTokens,
  presetScaleProfile,
  presetScaleTokens,
  shortcutProfile,
  shortcutTokens,
  variantProfile,
  variantToken,
  workloads,
} from './performance-fixtures'

async function expectWorkloadResult(
  config: typeof defaultProfile,
  tokens: string[],
  expectedTokens: string[],
  rule: (token: string) => string,
) {
  const uno = await createGenerator(config)
  const result = await uno.generate(tokens, { preflights: false, safelist: false })

  expect([...result.matched]).toEqual(expectedTokens)
  expect(result.css).toBe([
    '/* layer: default */',
    ...expectedTokens
      .toSorted(compare)
      .map(rule),
  ].join('\n'))
}

describe('performance fixtures', () => {
  it('generates the expected default-profile output for each workload', async () => {
    for (const tokens of Object.values(workloads)) {
      const expectedTokens = tokens.filter(token => token.startsWith('matched-'))
      await expectWorkloadResult(
        defaultProfile,
        tokens,
        expectedTokens,
        token => `.${token}{--matched:${token.slice('matched-'.length)};}`,
      )
    }
  })

  it('generates the expected variant-profile output for each workload', async () => {
    for (const tokens of Object.values(workloads)) {
      const variantTokens = tokens.map(token => token.startsWith('matched-')
        ? `hover:${token}`
        : token)
      const expectedTokens = variantTokens.filter(token => token.startsWith('hover:matched-'))
      await expectWorkloadResult(
        variantProfile,
        variantTokens,
        expectedTokens,
        token => `.hover\\:${token.slice('hover:'.length)}:hover{--matched:${token.slice('hover:matched-'.length)};}`,
      )
    }
  })

  it('generates the expected custom-rule output for each workload', async () => {
    for (const tokens of Object.values(workloads)) {
      const customRuleTokens = tokens.map(token => token.startsWith('matched-')
        ? token.replace('matched-', 'value-')
        : token)
      const expectedTokens = customRuleTokens.filter(token => token.startsWith('value-'))
      await expectWorkloadResult(
        customRuleProfile,
        customRuleTokens,
        expectedTokens,
        token => `.${token}{--value:${token.slice('value-'.length)};}`,
      )
    }
  })

  it('generates the expected individual variant and custom rule output', async () => {
    const variantGenerator = await createGenerator(variantProfile)
    const variantResult = await variantGenerator.generate([variantToken], { preflights: false, safelist: false })
    expect([...variantResult.matched]).toEqual([variantToken])
    expect(variantResult.css).toBe('/* layer: default */\n.hover\\:matched-1:hover{--matched:1;}')

    const customRuleGenerator = await createGenerator(customRuleProfile)
    const customRuleResult = await customRuleGenerator.generate([customRuleToken], { preflights: false, safelist: false })
    expect([...customRuleResult.matched]).toEqual([customRuleToken])
    expect(customRuleResult.css).toBe('/* layer: default */\n.value-1{--value:1;}')
  })

  it('generates expected output for preset-scale, serialization, shortcut, and mixed-async fixtures', async () => {
    const presetUno = await createGenerator(presetScaleProfile)
    const presetResult = await presetUno.generate(presetScaleTokens, { preflights: false, safelist: false })
    // 300 static + 300 dynamic + 300 chained variants + (2 static shortcuts + 33 dynamic shortcuts) = 935 unique matched tokens
    expect(presetResult.matched.size).toBe(935)
    expect(presetResult.css).toContain('.btn{')

    const cssUno = await createGenerator(cssSerializationProfile)
    const cssResult = await cssUno.generate(cssSerializationTokens, { preflights: false, safelist: false })
    expect(cssResult.matched.size).toBe(cssSerializationTokens.length)
    expect(cssResult.layers).toEqual(['base', 'default', 'utilities'])
    expect(cssResult.css).toContain('@media (min-width: 768px)')

    const shortcutUno = await createGenerator(shortcutProfile)
    const shortcutResult = await shortcutUno.generate(shortcutTokens, { preflights: false, safelist: false })
    expect(shortcutResult.matched.size).toBe(403)
    expect(shortcutResult.css).toContain('.btn-primary,')

    const mixedUno = await createGenerator(mixedAsyncProfile)
    const mixedResult = await mixedUno.generate(mixedAsyncTokens, { preflights: false, safelist: false })
    expect(mixedResult.matched.size).toBe(200)
    expect(mixedResult.css).toContain('.async-150{--async:150;}')

    const extracted = await presetUno.applyExtractors(markupExtractionSource)
    expect(extracted.has('w-[342px]')).toBe(true)
    expect(extracted.has('hover:matched-1')).toBe(true)
  })
})
