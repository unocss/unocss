import { createGenerator, resolveConfig } from '@unocss/core'
import { it } from 'vitest'
import {
  cssSerializationProfile,
  cssSerializationTokens,
  customRuleProfile,
  customRuleToken,
  defaultProfile,
  extractionSource,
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

// Reuse generators so extraction, warm-token, and incremental benchmarks exclude setup costs.
const defaultGenerator = await createGenerator(defaultProfile)
const variantGenerator = await createGenerator(variantProfile)
await defaultGenerator.parseToken('matched-1')

const warmPresetScaleGenerator = await createGenerator(presetScaleProfile)
await warmPresetScaleGenerator.generate(presetScaleTokens, { preflights: false, safelist: false })

const warmCssGenerator = await createGenerator(cssSerializationProfile)
await warmCssGenerator.generate(cssSerializationTokens, { preflights: false, safelist: false })
const warmCssTokenSet = new Set(cssSerializationTokens)

it('configuration resolution', async ({ bench }) => {
  await bench('default profile', async () => {
    void (await resolveConfig(defaultProfile)).rulesSize
  }).run()

  await bench('variant-heavy profile', async () => {
    void (await resolveConfig(variantProfile)).rulesSize
  }).run()

  await bench('custom-rule profile', async () => {
    void (await resolveConfig(customRuleProfile)).rulesSize
  }).run()

  await bench('preset-scale profile', async () => {
    void (await resolveConfig(presetScaleProfile)).rulesSize
  }).run()
})

it('extraction', async ({ bench }) => {
  await bench('typical workload', async () => {
    void (await defaultGenerator.applyExtractors(extractionSource)).size
  }).run()

  await bench('markup workload', async () => {
    void (await defaultGenerator.applyExtractors(markupExtractionSource)).size
  }).run()
})

it('token parsing', async ({ bench }) => {
  await bench('cold generator and default token', async () => {
    const generator = await createGenerator(defaultProfile)
    void (await generator.parseToken('matched-1'))?.length
  }).run()

  await bench('warm default token', async () => {
    void (await defaultGenerator.parseToken('matched-1'))?.length
  }).run()

  await bench('variant-heavy token', async () => {
    const generator = await createGenerator(variantProfile)
    void (await generator.parseToken(variantToken))?.length
  }).run()

  await bench('custom-rule token', async () => {
    const generator = await createGenerator(customRuleProfile)
    void (await generator.parseToken(customRuleToken))?.length
  }).run()
})

it('variant matching', async ({ bench }) => {
  await bench('variant-heavy token', async () => {
    void (await variantGenerator.matchVariants(variantToken)).length
  }).run()
})

it('generation', async ({ bench }) => {
  for (const [name, tokens] of Object.entries(workloads)) {
    await bench(`default profile, ${name} workload`, async () => {
      const generator = await createGenerator(defaultProfile)
      const result = await generator.generate(tokens, { preflights: false, safelist: false })
      void result.matched.size
    }).run()

    await bench(`variant-heavy profile, ${name} workload`, async () => {
      const generator = await createGenerator(variantProfile)
      const result = await generator.generate(
        tokens.map(token => token.startsWith('matched-')
          ? `hover:${token}`
          : token),
        { preflights: false, safelist: false },
      )
      void result.matched.size
    }).run()

    await bench(`custom-rule profile, ${name} workload`, async () => {
      const generator = await createGenerator(customRuleProfile)
      const result = await generator.generate(
        tokens.map(token => token.startsWith('matched-')
          ? token.replace('matched-', 'value-')
          : token),
        { preflights: false, safelist: false },
      )
      void result.matched.size
    }).run()
  }

  await bench('preset-scale profile, cold', async () => {
    const generator = await createGenerator(presetScaleProfile)
    const result = await generator.generate(presetScaleTokens, { preflights: false, safelist: false })
    void result.matched.size
  }).run()

  let incrementalTick = 0
  await bench('preset-scale profile, incremental warm', async () => {
    const base = presetScaleTokens.slice(0, 3_800)
    const offset = (incrementalTick++) * 200
    for (let i = 0; i < 200; i++) {
      base.push(i < 40
        ? `d${i % 180}-${100_000 + offset + i}`
        : `freshProp_${offset + i}`)
    }
    const result = await warmPresetScaleGenerator.generate(base, { preflights: false, safelist: false })
    void result.matched.size
  }).run()

  await bench('shortcuts workload', async () => {
    const generator = await createGenerator(shortcutProfile)
    const result = await generator.generate(shortcutTokens, { preflights: false, safelist: false })
    void result.matched.size
  }).run()

  await bench('mixed sync/async workload', async () => {
    const generator = await createGenerator(mixedAsyncProfile)
    const result = await generator.generate(mixedAsyncTokens, { preflights: false, safelist: false })
    void result.matched.size
  }).run()
})

it('generation with css serialization', async ({ bench }) => {
  for (const [name, tokens] of Object.entries(workloads)) {
    await bench(name, async () => {
      const generator = await createGenerator(defaultProfile)
      const result = await generator.generate(tokens, { safelist: false })
      void result.css.length
    }).run()
  }

  await bench('warm css serialization (merge, parents, layers)', async () => {
    const result = await warmCssGenerator.generate(warmCssTokenSet, { preflights: false, safelist: false })
    void result.css.length
  }).run()
})
