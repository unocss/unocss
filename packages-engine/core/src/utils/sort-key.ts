import type { CSSEntries, RuleMeta, StringifiedUtil } from '../types'
import { compare } from './compare'
import { VirtualKey } from './object'

const DOLLAR = 36

/**
 * The order key of one utility: its property positions, its declaration count, whether a variant
 * changed how it matches (`1`) or only what values it emits (`0`), the token as written, and the
 * registry indices of the variants that moved it, newest first.
 */
export type SortKey = [order: number[], count: number, hasVariant: 0 | 1, raw: string, variants: number[]]

const EMPTY_ORDER: number[] = []
const EMPTY_VARIANTS: number[] = []

export function createPropertyIndex(properties: string[]) {
  const index = new Map<string, number>()
  for (let i = 0; i < properties.length; i++)
    index.set(properties[i], i)
  return index
}

/** the comparison mirrors a bitmask: duplicates collapse and the newest registry entry comes first */
function variantList(variants: number[] | undefined) {
  if (!variants?.length)
    return EMPTY_VARIANTS
  if (variants.length === 1)
    return variants
  // the caller built the list for this key, so it is normalized in place instead of copied
  variants.sort((a, b) => b - a)
  let write = 1
  for (let read = 1; read < variants.length; read++) {
    if (variants[read] !== variants[write - 1])
      variants[write++] = variants[read]
  }
  if (write < variants.length)
    variants.length = write
  return variants
}

/**
 * Positions of the properties a utility declares, in the order of `propertyOrder`. The arguments
 * are positional and the position list is only allocated when something is listed, because this
 * runs once per generated utility.
 */
export function readSortKey(
  entries: CSSEntries,
  propertyIndex: Map<string, number> | undefined,
  hasVariant: 0 | 1,
  raw: string,
  variants: number[] | undefined,
  anchor: string | undefined,
): SortKey {
  let count = 0
  let order: number[] | undefined
  const anchorPosition = anchor === undefined ? undefined : propertyIndex?.get(anchor)

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (!isDeclaration(entry))
      continue
    count++
    if (anchorPosition !== undefined)
      continue
    const position = propertyIndex?.get(entry[0])
    if (position === undefined)
      continue
    if (order === undefined)
      order = [position]
    else if (!order.includes(position))
      order.push(position)
  }

  const variantsKey = variantList(variants)
  if (anchorPosition !== undefined)
    return [[anchorPosition], count, hasVariant, raw, variantsKey]
  if (order === undefined)
    return [EMPTY_ORDER, count, hasVariant, raw, variantsKey]

  order.sort((a, b) => a - b)
  return [order, count, hasVariant, raw, variantsKey]
}

/** whether an entry ends up as a declaration, skipping what `entriesToCss` drops */
function isDeclaration(entry: CSSEntries[number]) {
  const key = entry[0]
  const value = entry[1]
  if (value == null || typeof value === 'function' || key === VirtualKey)
    return false
  return !(key.charCodeAt(0) === DOLLAR && key.charCodeAt(1) === DOLLAR)
}

export function comparePropertySort(a: SortKey | undefined, b: SortKey | undefined) {
  const aOrder = a ? a[0] : EMPTY_ORDER
  const bOrder = b ? b[0] : EMPTY_ORDER
  const length = aOrder.length > bOrder.length ? aOrder.length : bOrder.length
  for (let i = 0; i < length; i++) {
    const diff = (aOrder[i] ?? Infinity) - (bOrder[i] ?? Infinity)
    if (diff)
      return diff
  }
  // more declarations first, so a group lands before the narrower ones it contains
  return (b ? b[1] : 0) - (a ? a[1] : 0)
}

/**
 * Order by the registry position of the variants that moved the utility, the way Tailwind's
 * variant mask does: comparing the descending indices as a bitmask means a stacked set lands after
 * any of its members, and a utility without variants comes first.
 */
export function compareVariantIndex(a: SortKey | undefined, b: SortKey | undefined) {
  const aVariants = a ? a[4] : EMPTY_VARIANTS
  const bVariants = b ? b[4] : EMPTY_VARIANTS
  // most utilities carry no variant at all and share the empty list
  if (aVariants === bVariants)
    return 0
  const length = aVariants.length > bVariants.length ? aVariants.length : bVariants.length
  for (let i = 0; i < length; i++) {
    const diff = (aVariants[i] ?? -1) - (bVariants[i] ?? -1)
    if (diff)
      return diff
  }
  return 0
}

/** the token as written, so `-mt-4` and `!p-4` stay ahead of `mt-1` and `p-1` like their candidates */
export function compareRaw(a: SortKey | undefined, b: SortKey | undefined) {
  const aRaw = a ? a[3] : ''
  const bRaw = b ? b[3] : ''
  return aRaw === bRaw ? 0 : compare(aRaw, bRaw)
}

/** `RuleMeta.sort` is a tiebreak when numeric and an order anchor when it names a property */
export function numericSort(meta: RuleMeta | undefined) {
  return typeof meta?.sort === 'number' ? meta.sort : 0
}

/**
 * The full order of two generated utilities — the chain the emitter sorts one layer block with:
 * the variants, the declared properties, the token as written, the rule index, `sort`, then the
 * selector and the body. `sortRules` compares with the same function, so the ESLint `order` rule
 * reports the emitted order instead of an approximation of it.
 */
export function compareUtils<Theme extends object>(
  a: StringifiedUtil<Theme>,
  b: StringifiedUtil<Theme>,
  aKey: SortKey | undefined,
  bKey: SortKey | undefined,
  propertyIndex: Map<string, number> | undefined,
  variantOrder: boolean,
) {
  if (variantOrder) {
    const variantDiff = compareVariantIndex(aKey, bKey)
    if (variantDiff !== 0)
      return variantDiff
  }
  if (propertyIndex) {
    const propertyDiff = comparePropertySort(aKey, bKey)
    if (propertyDiff !== 0)
      return propertyDiff
  }
  // `sort` is the position a variant or a rule declares explicitly (the pseudo table, `symbols.sort`)
  const sortDiff = numericSort(a[4]) - numericSort(b[4])
  if (sortDiff !== 0)
    return sortDiff
  // the token as written separates utilities that declare the same properties, the way Tailwind
  // compares candidates: `block` before `flex` whatever order the rules were registered in. The
  // entries of one shortcut share it, so the rule index still decides between them.
  const rawDiff = compareRaw(aKey, bKey)
  if (rawDiff !== 0)
    return rawDiff
  const indexDiff = a[0] - b[0]
  if (indexDiff !== 0)
    return indexDiff
  const currentSelectorDiff = compare(a[5]?.currentSelector ?? '', b[5]?.currentSelector ?? '')
  if (currentSelectorDiff !== 0)
    return currentSelectorDiff
  const selectorDiff = compare(a[1] || '', b[1] || '')
  if (selectorDiff !== 0)
    return selectorDiff
  return compare(a[2] || '', b[2] || '')
}
