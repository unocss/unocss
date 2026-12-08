import type { UnoGenerator } from '../generator'
import type { StringifiedUtil } from '../types'
import { compare } from './compare'
import { notNull } from './helpers'
import { comparePropertySort } from './property-sort'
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

  const expandedResult = parseVariantGroup(rules, undefined, undefined, { cssVarShorthand: uno.config.cssVarShorthand }) // todo read separators from config
  rules = expandedResult.expanded

  const result: Array<[utility: StringifiedUtil, order: number, token: string] | undefined> = []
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
    result.push([token[0], order, i])
  }

  let sorted = result
    .filter(notNull)
    .sort((a, b) => {
      const propertyDiff = comparePropertySort(uno.getPropertySort(a[0]), uno.getPropertySort(b[0]))
      if (propertyDiff !== 0)
        return propertyDiff
      const orderDiff = a[1] - b[1]
      if (orderDiff !== 0)
        return orderDiff
      return compare(a[2], b[2])
    })
    .map(i => i[2])
    .join(' ')

  if (expandedResult?.prefixes.length)
    sorted = collapseVariantGroup(sorted, expandedResult.prefixes)

  return [...unknown, sorted].join(' ').trim()
}
