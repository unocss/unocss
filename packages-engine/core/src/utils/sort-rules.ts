import type { UnoGenerator } from '../generator'
import { notNull } from './helpers'
import { collapseVariantGroup, parseVariantGroup, splitVariantGroupBody } from './variant-group'

/**
 * Sort space-separated utilities in the order they appear in the generated CSS.
 * Unknown utilities are kept at the front, in their original order.
 * Used by the ESLint `order` rule.
 */
export async function sortRules(rules: string, uno: UnoGenerator) {
  const unknown: string[] = []

  // enable details for variant handlers
  if (!uno.config.details)
    uno.config.details = true

  // const hasAttributify = !!uno.config.presets.find(i => i.name === '@unocss/preset-attributify')
  // const hasVariantGroup = !!uno.config.transformers?.find(i => i.name === '@unocss/transformer-variant-group')

  // Keep the Tailwind v4 `bg-(--primary)` shorthand intact, as transformerVariantGroup does with presetWind4.
  const cssVarShorthand = uno.config.presets.some(preset => preset.name === '@unocss/preset-wind4')
  const expandedResult = parseVariantGroup(rules, undefined, undefined, { cssVarShorthand }) // todo read seperators from config
  rules = expandedResult.expanded

  const result: Array<[number, string] | undefined> = []
  const arr = splitVariantGroupBody(rules).map(item => item.value)
  for (const i of arr) {
    if (!i)
      continue
    const token = await uno.parseToken(i)
    if (token == null) {
      unknown.push(i)
      result.push(undefined)
      continue
    }
    const variantRank = (token[0][5]?.variantHandlers?.length || 0) * 100_000
    const order = token[0][0] + variantRank
    result.push([order, i])
  }

  let sorted = result
    .filter(notNull)
    .sort((a, b) => {
      let result = a[0] - b[0]
      if (result === 0)
        result = a[1].localeCompare(b[1])
      return result
    })
    .map(i => i[1])
    .join(' ')

  if (expandedResult?.prefixes.length)
    sorted = collapseVariantGroup(sorted, expandedResult.prefixes)

  return [...unknown, sorted].join(' ').trim()
}
