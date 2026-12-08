import type { UnoGenerator } from '../generator'
import type { StringifiedUtil } from '../types'
import { compare } from './compare'
import { notNull } from './helpers'
import { comparePropertySort, compareVariantPresence } from './sort-key'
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

  const result: Array<[utility: StringifiedUtil, token: string] | undefined> = []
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
    result.push([token[0], i])
  }

  let sorted = result
    .filter(notNull)
    .sort((a, b) => {
      const aKey = uno.getSortKey(a[0])
      const bKey = uno.getSortKey(b[0])
      const variantDiff = compareVariantPresence(aKey, bKey)
      if (variantDiff !== 0)
        return variantDiff
      const propertyDiff = comparePropertySort(aKey, bKey)
      if (propertyDiff !== 0)
        return propertyDiff
      const indexDiff = a[0][0] - b[0][0]
      if (indexDiff !== 0)
        return indexDiff
      return compare(a[1], b[1])
    })
    .map(i => i[1])
    .join(' ')

  if (expandedResult?.prefixes.length)
    sorted = collapseVariantGroup(sorted, expandedResult.prefixes)

  return [...unknown, sorted].join(' ').trim()
}
