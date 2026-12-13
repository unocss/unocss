import { createGenerator, sortRules } from '@unocss/core'
import { it } from 'vitest'
import { orderingProfile, orderingTokens } from './performance-fixtures'

// The module exports are read once: a benchmark that touches a namespace getter on every iteration
// makes V8's bench mode warn, and the values never change.
const profile = orderingProfile
const tokens = orderingTokens
const content = tokens.join(' ')

// Generators are created once so the benchmarks measure generation — the token list is fixed, and
// `resetTokenProcessing` keeps every iteration cold.
const withOrder = await createGenerator(profile)
const propertiesOnly = await createGenerator({ ...profile, variantOrder: false })
const ruleOrder = await createGenerator({ ...profile, propertyOrder: [] })
const lint = await createGenerator(profile)

it('ordered generation', async ({ bench }) => {
  await bench('properties and variants', async () => {
    withOrder.resetTokenProcessing()
    await withOrder.generate(tokens, { preflights: false })
  }).run()

  await bench('properties only', async () => {
    propertiesOnly.resetTokenProcessing()
    await propertiesOnly.generate(tokens, { preflights: false })
  }).run()

  await bench('rule order', async () => {
    ruleOrder.resetTokenProcessing()
    await ruleOrder.generate(tokens, { preflights: false })
  }).run()
})

it('ordered lint', async ({ bench }) => {
  await bench('sortRules over the same tokens', async () => {
    await sortRules(content, lint)
  }).run()
})
