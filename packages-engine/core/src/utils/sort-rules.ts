import type { UnoGenerator } from '../generator'
import type { StringifiedUtil } from '../types'
import { LAYER_DEFAULT } from '../constants'
import { LayerOrder } from '../ordering/blocks'
import { compareUtils } from '../ordering/key'
import { compare } from './compare'
import { collapseVariantGroup, parseVariantGroup, splitVariantGroupBody } from './variant-group'

/**
 * Sort space-separated utilities in the order they appear in the generated CSS.
 *
 * The emitted CSS is ordered layer by layer; inside a layer the at-rule blocks and the flat rules
 * share one sequence, which `LayerOrder` walks for both this function and the emitter. A utility
 * that emits several rules — a colour also lands in the `@supports (color: color-mix(...))`
 * fallback — is placed by its selector rule in the default layer, since a class name has one
 * position in a flat list and the emitted CSS gives it two.
 *
 * Unknown utilities are kept at the front, in their original order.
 * Used by the ESLint `order` rule.
 */
export async function sortRules(rules: string, uno: UnoGenerator) {
  const unknown: string[] = []

  // enable details for variant handlers
  if (!uno.config.details)
    uno.config.details = true

  const expandedResult = parseVariantGroup(rules, undefined, undefined, { cssVarShorthand: uno.config.cssVarShorthand }) // todo read separators from config
  rules = expandedResult.expanded

  const parsed: Array<{ token: string, utils: StringifiedUtil[] }> = []
  const arr = splitVariantGroupBody(rules).map(item => item.value)
  for (const i of arr) {
    if (!i)
      continue
    const utils = await uno.parseToken(i)
    if (utils == null) {
      unknown.push(i)
      continue
    }
    parsed.push({ token: i, utils })
  }

  // the block of every emitted rule, ordered the way the emitter orders the blocks
  const byBlock = new Map<string, StringifiedUtil[]>()
  for (const { utils } of parsed) {
    for (const util of utils) {
      const parent = util[3] ?? ''
      const bucket = byBlock.get(parent)
      if (bucket)
        bucket.push(util)
      else
        byBlock.set(parent, [util])
    }
  }
  const blocks = [...byBlock] as Array<[string, StringifiedUtil[]]>
  // the emitter interleaves the flat rules with the blocks, so a utility is ranked by the entry it
  // lands in, not by its parent
  const ordering = new LayerOrder({
    variantOrder: !!uno.config.variantOrder,
    leftToRight: uno.config.variantApplyOrder === 'left-to-right',
    getSortKey: util => uno.getSortKey(util),
    getParentOrder: parent => uno.getParentOrder(parent),
    getParentAncestries: util => uno.getParentAncestries(util),
    getPropertyIndex: () => uno.getPropertyIndex(),
  })
  ordering.sortBlocks(blocks)
  const entries = ordering.interleave(blocks)
  const entryRank = new Map<StringifiedUtil, number>()
  for (let i = 0; i < entries.length; i++) {
    for (const util of entries[i][1])
      entryRank.set(util, i)
  }

  const layers = [...new Set(blocks.flatMap(([, utils]) => utils.map(util => util[4]?.layer || LAYER_DEFAULT)))]
  if (layers.length > 1) {
    layers.sort((a, b) => ((uno.config.layers[a] ?? 0) - (uno.config.layers[b] ?? 0)) || compare(a, b))
    layers.splice(0, layers.length, ...uno.config.sortLayers(layers))
  }
  const layerRank = new Map<string, number>()
  for (let i = 0; i < layers.length; i++)
    layerRank.set(layers[i], i)

  const rank = (util: StringifiedUtil) => ((layerRank.get(util[4]?.layer || LAYER_DEFAULT) ?? 0) << 20) + (entryRank.get(util) ?? 0)

  const propertyIndex = uno.getPropertyIndex()
  const variantOrder = !!uno.config.variantOrder
  // an utility may emit several rules: a colour or a gradient also registers its `@property` in
  // the `properties` layer, and a keyframes rule is raw CSS with no sort key. The position a
  // browser applies is the one of the selector rule in the default layer, so that is the rule a
  // class name maps to.
  const representative = (utils: StringifiedUtil[]) => {
    let first: StringifiedUtil | undefined
    for (const util of utils) {
      if ((util[4]?.layer || LAYER_DEFAULT) !== LAYER_DEFAULT)
        continue
      if (uno.getSortKey(util))
        return util
      first ??= util
    }
    return first ?? utils[0]
  }
  let sorted = parsed
    .map(({ token, utils }) => [representative(utils), token] as const)
    .sort((a, b) => {
      const rankDiff = rank(a[0]) - rank(b[0])
      if (rankDiff !== 0)
        return rankDiff
      return compareUtils(a[0], b[0], uno.getSortKey(a[0]), uno.getSortKey(b[0]), propertyIndex, variantOrder)
    })
    .map(i => i[1])
    .join(' ')

  if (expandedResult?.prefixes.length)
    sorted = collapseVariantGroup(sorted, expandedResult.prefixes)

  return [...unknown, sorted].join(' ').trim()
}
