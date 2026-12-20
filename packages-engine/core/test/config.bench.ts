import type { DynamicRule } from '@unocss/core'
import { createGenerator, resolveConfig } from '@unocss/core'
import { it } from 'vitest'

it('resolve dynamic rules', async ({ bench }) => {
  for (const count of [500, 5_000]) {
    const rules: DynamicRule[] = Array.from({ length: count }, (_, index) => [
      new RegExp(`^r${index}-(\\d+)$`),
      ([, value]) => ({ order: value }),
    ])

    await bench(`resolve config with ${count} dynamic rules`, async () => {
      return (await resolveConfig({ rules })).rulesDynamic.length
    }).run()

    await bench(`resolve and first parse with ${count} dynamic rules`, async () => {
      const uno = await createGenerator({ rules })
      return (await uno.parseToken(`r${count - 1}-1`))?.length
    }).run()
  }
})
