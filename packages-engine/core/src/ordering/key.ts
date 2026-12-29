import type { CSSEntries, RuleMeta, StringifiedUtil } from '../types'
import type { VariantSortCarrier } from './symbols'
import { compare } from '../utils/compare'
import { VirtualKey } from '../utils/object'
import { VARIANT_SORT } from './symbols'

const DOLLAR = 36

/** Pseudo positions pack into the low digits; keep `PseudoClassesKeys` below this. */
export const VARIANT_SORT_SCALE = 1000

/** Single property orders and variant positions are stored unwrapped to avoid an array per utility. */
export type SortKey = [
  order: number | number[],
  count: number,
  raw: string,
  variants: VariantPosition | VariantPosition[],
]

export interface VariantValuePosition {
  base: number
  value: string
}

export type VariantPosition = number | VariantValuePosition

const EMPTY_ORDER: number[] = []
const EMPTY_VARIANTS: VariantPosition[] = []

export function createPropertyIndex(properties: string[]) {
  const index = new Map<string, number>()
  for (let i = 0; i < properties.length; i++)
    index.set(properties[i], i)
  return index
}

export function compareVariantPosition(a: VariantPosition, b: VariantPosition) {
  const ab = typeof a === 'number'
    ? a
    : a.base
  const bb = typeof b === 'number'
    ? b
    : b.base
  if (ab !== bb)
    return ab - bb
  const av = typeof a === 'number'
    ? ''
    : a.value
  const bv = typeof b === 'number'
    ? ''
    : b.value
  return av < bv
    ? -1
    : av > bv
      ? 1
      : 0
}

export function normalizePositions(positions: VariantPosition[]) {
  positions.sort((a, b) => compareVariantPosition(b, a))
  let write = 1
  for (let read = 1; read < positions.length; read++) {
    if (compareVariantPosition(positions[read], positions[write - 1]) !== 0)
      positions[write++] = positions[read]
  }
  if (write < positions.length)
    positions.length = write
  return positions
}

function variantKey(variants: VariantPosition[] | undefined): VariantPosition | VariantPosition[] {
  if (!variants?.length)
    return EMPTY_VARIANTS
  if (variants.length === 1)
    return variants[0]
  return normalizePositions(variants)
}

function orderAt(order: number | number[], index: number) {
  if (typeof order === 'number') {
    return index === 0
      ? order
      : Infinity
  }
  return order[index] ?? Infinity
}

function orderLength(order: number | number[]) {
  return typeof order === 'number'
    ? 1
    : order.length
}

function variantAt(variants: VariantPosition | VariantPosition[], index: number): VariantPosition | undefined {
  if (!Array.isArray(variants)) {
    return index === 0
      ? variants
      : undefined
  }
  return variants[index]
}

function variantLength(variants: VariantPosition | VariantPosition[]) {
  return Array.isArray(variants)
    ? variants.length
    : 1
}

function hasVariants(key: SortKey | undefined) {
  const variants = key?.[3]
  return variants !== undefined && variantLength(variants) > 0
}

export function readSortKey(
  entries: CSSEntries,
  propertyIndex: Map<string, number> | undefined,
  raw: string,
  variants: VariantPosition[] | undefined,
  anchor: string | undefined,
): SortKey {
  let count = 0
  let order: number[] | undefined
  let position: number | undefined
  const anchorPosition = anchor === undefined
    ? undefined
    : propertyIndex?.get(anchor)

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (!isDeclaration(entry))
      continue
    count++
    if (anchorPosition !== undefined)
      continue
    const found = propertyIndex?.get(entry[0])
    if (found === undefined)
      continue
    if (position === undefined) {
      position = found
      continue
    }
    if (found === position)
      continue
    if (order === undefined) {
      order = [position, found]
      continue
    }
    if (!order.includes(found))
      order.push(found)
  }

  const variantsKey = variantKey(variants)
  if (anchorPosition !== undefined) {
    return [
      anchorPosition,
      count + 1,
      raw,
      variantsKey,
    ]
  }
  if (order === undefined) {
    return [
      position ?? EMPTY_ORDER,
      count,
      raw,
      variantsKey,
    ]
  }

  order.sort((a, b) => a - b)
  return [order, count, raw, variantsKey]
}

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
  if (aOrder !== bOrder) {
    const length = Math.max(orderLength(aOrder), orderLength(bOrder))
    for (let i = 0; i < length; i++) {
      const diff = orderAt(aOrder, i) - orderAt(bOrder, i)
      if (diff)
        return diff
    }
  }
  // More declarations first so a group precedes the narrower utilities it contains.
  return (b ? b[1] : 0) - (a ? a[1] : 0)
}

/** Variant positions compare like a descending bitmask, so a stack lands after each member. */
export function compareVariantPositions(a: SortKey[3] | undefined, b: SortKey[3] | undefined) {
  const aVariants = a ?? EMPTY_VARIANTS
  const bVariants = b ?? EMPTY_VARIANTS
  if (aVariants === bVariants)
    return 0
  const length = Math.max(variantLength(aVariants), variantLength(bVariants))
  for (let i = 0; i < length; i++) {
    const av = variantAt(aVariants, i)
    const bv = variantAt(bVariants, i)
    if (av === undefined && bv === undefined)
      return 0
    if (av === undefined)
      return -1
    if (bv === undefined)
      return 1
    const diff = compareVariantPosition(av, bv)
    if (diff)
      return diff
  }
  return 0
}

export function compareVariantIndex(a: SortKey | undefined, b: SortKey | undefined) {
  return compareVariantPositions(a?.[3], b?.[3])
}

export function compareRaw(a: SortKey | undefined, b: SortKey | undefined) {
  const aRaw = a ? a[2] : ''
  const bRaw = b ? b[2] : ''
  return aRaw === bRaw
    ? 0
    : compare(aRaw, bRaw)
}

export function ruleSort(meta: RuleMeta | undefined) {
  return typeof meta?.sort === 'number'
    ? meta.sort
    : 0
}

export function variantSortOf<Theme extends object>(util: StringifiedUtil<Theme>) {
  return (util as VariantSortCarrier)[VARIANT_SORT]
}

/**
 * Full order of two utilities, shared with `sortRules`: variant positions, properties, handler
 * sort, token, rule index, rule sort, selector, body.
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
  // A variant carried in the key already positions the utility; handler sort applies otherwise.
  const aHasVariants = hasVariants(aKey)
  const bHasVariants = hasVariants(bKey)
  const variantSortDiff = (aHasVariants
    ? 0
    : variantSortOf(a) ?? 0)
  - (bHasVariants
    ? 0
    : variantSortOf(b) ?? 0)
  if (variantSortDiff !== 0)
    return variantSortDiff
  const rawDiff = compareRaw(aKey, bKey)
  if (rawDiff !== 0)
    return rawDiff
  const indexDiff = a[0] - b[0]
  if (indexDiff !== 0)
    return indexDiff
  // Rule sort only breaks ties within one rule; a handler position replaces it.
  const ruleDiff = (variantSortOf(a) !== undefined
    ? 0
    : ruleSort(a[4]))
  - (variantSortOf(b) !== undefined
    ? 0
    : ruleSort(b[4]))
  if (ruleDiff !== 0)
    return ruleDiff
  const selectorDiff = compare(a[1] || '', b[1] || '')
  if (selectorDiff !== 0)
    return selectorDiff
  return compare(a[2] || '', b[2] || '')
}
