import type { VariantHandler } from '../types'
import type { SortKey } from './key'

/**
 * The order key and the registry position of a variant ride on the objects they describe: a util is
 * an array and a variant handler an object, so a symbol property is a plain field read instead of a
 * weak map lookup, and both are read for every generated utility.
 */
export const SORT_KEY = Symbol('unocss.sortKey')
export const VARIANT_INDEX = Symbol('unocss.variantIndex')
/**
 * The position a variant handler gave a utility (`handler.sort`). It is kept apart from
 * `RuleMeta.sort`, which belongs to the rule itself: a handler position orders the utilities it
 * moved across rules, while a rule's own number only separates the utilities that rule emits.
 */
export const VARIANT_SORT = Symbol('unocss.variantSort')
export interface SortKeyCarrier { [SORT_KEY]?: SortKey }
export interface VariantIndexCarrier { [VARIANT_INDEX]?: number }
export interface VariantSortCarrier { [VARIANT_SORT]?: number }

/**
 * Whether a variant handler can move the utility to another selector, parent or prefix. A handler
 * that only rewrites the values — the negative `-` prefix, `!important` — leaves the utility where
 * the plain one is; a selector, a parent or a `handle` (which may set either) counts.
 */
export function isStructuralHandler(handler: VariantHandler) {
  return !!(handler.selector || handler.parent || handler.handle)
}
