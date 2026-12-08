import type { CSSEntries } from '../types'
import { VirtualKey } from './object'

const DOLLAR = 36

/**
 * The order key of one utility: its property positions, its declaration count, and whether a
 * variant changed how it matches (`1`) or only what values it emits (`0`).
 */
export type SortKey = [order: number[], count: number, hasVariant: 0 | 1]

const EMPTY: number[] = []

/** for when only the variant part of the key is wanted */
export const NO_PROPERTIES = new Map<string, number>()

export function createPropertyIndex(properties: string[]) {
  const index = new Map<string, number>()
  for (let i = 0; i < properties.length; i++)
    index.set(properties[i], i)
  return index
}

/** positions of the properties an utility declares, in the order of `propertyOrder` */
export function readSortKey(entries: CSSEntries, index: Map<string, number>, hasVariant: 0 | 1): SortKey {
  const order: number[] = []
  let count = 0
  for (let i = 0; i < entries.length; i++) {
    const key = entries[i][0]
    const value = entries[i][1]
    // skip exactly what `entriesToCss` drops, plus inline bodies that carry no property name
    if (value == null || typeof value === 'function' || key === VirtualKey)
      continue
    if (key.charCodeAt(0) === DOLLAR && key.charCodeAt(1) === DOLLAR)
      continue
    count++
    const position = index.get(key)
    if (position !== undefined && !order.includes(position))
      order.push(position)
  }
  order.sort((a, b) => a - b)
  return [order, count, hasVariant]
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
