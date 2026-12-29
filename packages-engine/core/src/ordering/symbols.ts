import type { VariantHandler } from '../types'
import type { SortKey } from './key'

/** Ordering metadata sits on symbols for plain field reads on hot paths. */
export const SORT_KEY = Symbol('unocss.sortKey')
export const VARIANT_INDEX = Symbol('unocss.variantIndex')
/** Position a variant handler gave a utility, separate from `RuleMeta.sort`. */
export const VARIANT_SORT = Symbol('unocss.variantSort')
export interface SortKeyCarrier { [SORT_KEY]?: SortKey }
export interface VariantIndexCarrier { [VARIANT_INDEX]?: number }
export interface VariantSortCarrier { [VARIANT_SORT]?: number }

/** Whether a handler can move a utility to another selector, parent, or prefix. */
export function isStructuralHandler(handler: VariantHandler) {
  return !!(handler.selector || handler.parent || handler.handle)
}
