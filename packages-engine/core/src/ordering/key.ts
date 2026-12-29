import type { CSSEntries, RuleMeta, StringifiedUtil } from '../types'
import type { VariantSortCarrier } from './symbols'
import { compare } from '../utils/compare'
import { VirtualKey } from '../utils/object'
import { VARIANT_SORT } from './symbols'

const DOLLAR = 36

/**
 * The room a variant position leaves for the pseudo position folded into it: a pseudo class carries
 * its place in the pseudo table in the low digits, so the key compares like Tailwind's variant
 * mask. `PseudoClassesKeys` has to stay well below this, which a test in `preset-wind4` asserts.
 */
export const VARIANT_SORT_SCALE = 1000

/**
 * The order key of one utility: its property positions, its declaration count, the token as
 * written, and the positions of the variants that moved it, newest first — a pseudo class folds its
 * place in the pseudo table into that position, and a functional variant carries its matched value
 * as a key beside it so two values of one variant order like Tailwind's parsed variants.
 *
 * A list that holds one entry is stored as that entry — 90% of the utilities declare one listed
 * property and 87% carry one variant — so the common case allocates no array at all.
 */
export type SortKey = [
  order: number | number[],
  count: number,
  raw: string,
  variants: VariantPosition | VariantPosition[],
]

/** a variant position with the value key of a functional variant, compared within its base position */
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

/** the two positions compare by their base position first, then by the value key */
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

/** the comparison mirrors a bitmask: newest first, duplicates collapsed */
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

/** the comparison mirrors a bitmask: duplicates collapse and the newest position comes first */
function variantKey(variants: VariantPosition[] | undefined): VariantPosition | VariantPosition[] {
  if (!variants?.length)
    return EMPTY_VARIANTS
  if (variants.length === 1)
    return variants[0]
  // the caller built the list for this key, so it is normalized in place instead of copied
  return normalizePositions(variants)
}

/** a position list holds its single entry directly; a missing entry sorts last */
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

/** a variant list holds its single entry directly; a missing entry sorts first (`-1`) */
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

/**
 * Positions of the properties a utility declares, in the order of `propertyOrder`. The arguments
 * are positional and nothing is allocated for the common case of one property, because this runs
 * once per generated utility.
 */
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
  if (aOrder !== bOrder) {
    const length = Math.max(orderLength(aOrder), orderLength(bOrder))
    for (let i = 0; i < length; i++) {
      const diff = orderAt(aOrder, i) - orderAt(bOrder, i)
      if (diff)
        return diff
    }
  }
  // more declarations first, so a group lands before the narrower ones it contains
  return (b ? b[1] : 0) - (a ? a[1] : 0)
}

/**
 * Order by the positions the variants left on a utility, the way Tailwind's variant mask does:
 * comparing the descending positions as a bitmask means a stacked set lands after any of its
 * members, and a utility without variants comes first.
 */
export function compareVariantPositions(a: SortKey[3] | undefined, b: SortKey[3] | undefined) {
  const aVariants = a ?? EMPTY_VARIANTS
  const bVariants = b ?? EMPTY_VARIANTS
  // most utilities carry no variant at all and share the empty list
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

/** the same comparison, on two whole keys */
export function compareVariantIndex(a: SortKey | undefined, b: SortKey | undefined) {
  return compareVariantPositions(a?.[3], b?.[3])
}

/** the token as written, so `-mt-4` and `!p-4` stay ahead of `mt-1` and `p-1` like their candidates */
export function compareRaw(a: SortKey | undefined, b: SortKey | undefined) {
  const aRaw = a ? a[2] : ''
  const bRaw = b ? b[2] : ''
  return aRaw === bRaw
    ? 0
    : compare(aRaw, bRaw)
}

/** the rule-level numeric value of `RuleMeta.sort`; a property anchor is neutral here */
export function ruleSort(meta: RuleMeta | undefined) {
  return typeof meta?.sort === 'number'
    ? meta.sort
    : 0
}

/** the position a variant handler gave a utility, kept apart from the rule's own `meta.sort` */
export function variantSortOf<Theme extends object>(util: StringifiedUtil<Theme>) {
  return (util as VariantSortCarrier)[VARIANT_SORT]
}

/**
 * The full order of two generated utilities — the chain the emitter sorts one layer block with:
 * the variant positions (`variantOrder`), the declared properties (`propertyOrder`), the position
 * a variant handler gave a utility whose key carries no moving variant, the token as written, the
 * rule index, the rule's own numeric sort (only within the same rule, and only when no handler
 * position replaced it), then the selector and the body. Every field is a value of one utility,
 * so the chain is a single lexicographic key and the order is transitive. It never reads the
 * debug-only `details` context, so turning `details` on cannot change the emitted order.
 * `sortRules` compares with the same function, so the ESLint `order` rule reports the emitted
 * order instead of an approximation of it.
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
  // a structural variant's position lives in its key's variant slot; one whose key carries no
  // moving variant keeps the position the handler gave it (the only ordering there is with both
  // options off, where no key is built)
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
  // the token as written separates utilities that declare the same properties, the way Tailwind
  // compares candidates: `block` before `flex` whatever order the rules were registered in. The
  // entries of one shortcut share it, so the rule index still decides between them.
  const rawDiff = compareRaw(aKey, bKey)
  if (rawDiff !== 0)
    return rawDiff
  const indexDiff = a[0] - b[0]
  if (indexDiff !== 0)
    return indexDiff
  // same rule from here on: a rule's own number only breaks ties left by the global keys. A
  // variant handler position replaces it for the utility it moved, as the handler used to
  // override `meta.sort` on that utility. A structural variant alone is not a handler position:
  // when the handler supplied no sort, the rule's number still breaks the tie.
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
