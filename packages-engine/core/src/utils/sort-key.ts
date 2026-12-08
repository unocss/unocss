import type { CSSEntries } from '../types'
import { compare } from './compare'
import { VirtualKey } from './object'

const DOLLAR = 36

/**
 * The order key of one utility: its property positions, its declaration count, whether a variant
 * changed how it matches (`1`) or only what values it emits (`0`), and the token as written.
 */
export type SortKey = [order: number[], count: number, hasVariant: 0 | 1, raw: string]

const EMPTY: number[] = []

/** for when only the variant part of the key is wanted */
export const NO_PROPERTIES = new Map<string, number>()

export function createPropertyIndex(properties: string[]) {
  const index = new Map<string, number>()
  for (let i = 0; i < properties.length; i++)
    index.set(properties[i], i)
  return index
}

/**
 * Positions of the properties an utility declares, in the order of `propertyOrder`.
 *
 * `anchor` is the property a rule asked to be placed at (`symbols.sort` with a name): it replaces the
 * derived positions, so the utility lands anywhere in the layer instead of next to its own rule.
 */
export function readSortKey(entries: CSSEntries, index: Map<string, number>, hasVariant: 0 | 1, raw: string, anchor?: string): SortKey {
  const anchorPosition = anchor === undefined ? undefined : index.get(anchor)
  if (anchorPosition !== undefined) {
    let count = 0
    for (let i = 0; i < entries.length; i++) {
      if (isDeclaration(entries[i]))
        count++
    }
    return [[anchorPosition], count, hasVariant, raw]
  }

  const order: number[] = []
  let count = 0
  for (let i = 0; i < entries.length; i++) {
    if (!isDeclaration(entries[i]))
      continue
    count++
    const position = index.get(entries[i][0])
    if (position !== undefined && !order.includes(position))
      order.push(position)
  }
  order.sort((a, b) => a - b)
  return [order, count, hasVariant, raw]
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
  const aOrder = a ? a[0] : EMPTY
  const bOrder = b ? b[0] : EMPTY
  const length = aOrder.length > bOrder.length ? aOrder.length : bOrder.length
  for (let i = 0; i < length; i++) {
    const diff = (aOrder[i] ?? Infinity) - (bOrder[i] ?? Infinity)
    if (diff)
      return diff
  }
  // more declarations first, so a group lands before the narrower ones it contains
  return (b ? b[1] : 0) - (a ? a[1] : 0)
}

/** an utility a variant moved to another selector or condition is emitted after the plain ones */
export function compareVariantPresence(a: SortKey | undefined, b: SortKey | undefined) {
  return (a ? a[2] : 0) - (b ? b[2] : 0)
}

/** the token as written, so `-mt-4` and `!p-4` stay ahead of `mt-1` and `p-1` like their candidates */
export function compareRaw(a: SortKey | undefined, b: SortKey | undefined) {
  return compare(a ? a[3] : '', b ? b[3] : '')
}
