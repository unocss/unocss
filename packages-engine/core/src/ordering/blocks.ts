import type { StringifiedUtil } from '../types'
import type { SortKey } from './key'
import { compare } from '../utils/compare'
import { compareUtils, compareVariantPositions } from './key'

export type ParentAncestry = (number | undefined)[]

/** how many conditions an at-rule block nests, `a $$ b` being two of them */
export function parentDepth(parent: string | undefined) {
  return parent
    ? parent.split(' $$ ').length
    : 0
}

function compareParentAncestries(left: ParentAncestry, right: ParentAncestry) {
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const order = (left[i] ?? 0) - (right[i] ?? 0)
    if (order)
      return order
  }
  return 0
}

/**
 * What the layer order needs from the generator it orders. `sortRules` builds one over the same
 * accessors, so the ESLint `order` rule walks the levels the emitter writes.
 */
export interface OrderContext<Theme extends object> {
  variantOrder: boolean
  leftToRight: boolean
  getSortKey: (util: StringifiedUtil<Theme>) => SortKey | undefined
  getParentOrder: (parent: string) => number | undefined
  getParentAncestries: (util: StringifiedUtil<Theme>) => ParentAncestry[]
  getPropertyIndex: () => Map<string, number> | undefined
}

/**
 * The order of one layer: which at-rule block comes first, and where the flat rules sit between the
 * blocks. A layer with `variantOrder` off keeps the flat rules first and orders the blocks by their
 * explicit `parentOrder`; a preset that asks for the variant order interleaves the two levels the
 * way tailwind writes one flat list.
 */
export class LayerOrder<Theme extends object> {
  constructor(private readonly context: OrderContext<Theme>) {}

  /**
   * The position of every entry: the earliest variant position among the utilities inside it. In a
   * block without an explicit `parentOrder`, a utility the block holds without a variant
   * (`outline-hidden` carries a `@media (forced-colors)` rule of its own) adds no position, so it
   * cannot pull the block ahead of the utilities that gave the block its variant. A block with a
   * `parentOrder` (the colour fallback) keeps the unvariant position, so its fallback stays right
   * behind the plain rule it enhances.
   */
  private blockPositions(entries: readonly (readonly [string, readonly StringifiedUtil<Theme>[]])[]) {
    const { getSortKey, getParentOrder } = this.context
    const positions = new Map<string, SortKey[3] | undefined>()
    for (let i = 0; i < entries.length; i++) {
      const [parent, items] = entries[i]
      const ignorePlain = getParentOrder(parent) === undefined
      let earliest: SortKey[3] | undefined
      for (let j = 0; j < items.length; j++) {
        const position = getSortKey(items[j] as StringifiedUtil<Theme>)?.[3]
        if (ignorePlain && (position === undefined || (Array.isArray(position) && position.length === 0)))
          continue
        if (position !== undefined && (earliest === undefined || compareVariantPositions(position, earliest) < 0))
          earliest = position
      }
      positions.set(parent, earliest)
    }
    return positions
  }

  /** the ancestries of every block, and the buckets whose blocks disagree about theirs */
  private collectAncestries(entries: readonly (readonly [string, readonly StringifiedUtil<Theme>[]])[]) {
    const { getParentOrder, getParentAncestries } = this.context
    const ancestries = new Map<string, ParentAncestry>()
    const conflictingOrders = new Set<number>()
    for (let i = 0; i < entries.length; i++) {
      const [parent, items] = entries[i]
      for (let j = 0; j < items.length; j++) {
        const itemAncestries = getParentAncestries(items[j])
        for (let k = 0; k < itemAncestries.length; k++) {
          const orders = itemAncestries[k]
          const previous = ancestries.get(parent)
          if (!previous) {
            // merge into a copy so cached outputs keep their original metadata
            ancestries.set(parent, orders.slice())
            continue
          }
          for (let m = 0; m < orders.length; m++) {
            if (orders[m] == null)
              continue
            if (previous[m] != null && previous[m] !== orders[m])
              conflictingOrders.add(getParentOrder(parent) ?? 0)
            else
              previous[m] = orders[m]
          }
        }
      }
    }
    return { ancestries, conflictingOrders }
  }

  /**
   * Order the at-rule blocks the way the emitted CSS does: the variant position of the utilities
   * inside — the same position a flat rule carries — then an explicit `parentOrder` (the breakpoint
   * size order, `max-*` in front of its `min-*`), the ancestries, the nesting depth and the name.
   */
  sortBlocks(entries: Array<[parent: string, items: StringifiedUtil<Theme>[]]>) {
    if (entries.length < 2)
      return

    const { variantOrder, leftToRight, getParentOrder } = this.context
    const { ancestries, conflictingOrders } = this.collectAncestries(entries)
    const positions = variantOrder
      ? this.blockPositions(entries)
      : undefined

    entries.sort((a, b) => {
      const orderA = getParentOrder(a[0]) ?? 0
      if (positions) {
        const positionDiff = compareVariantPositions(positions.get(a[0]), positions.get(b[0]))
        if (positionDiff !== 0)
          return positionDiff
      }
      const orderDiff = orderA - (getParentOrder(b[0]) ?? 0)
      if (orderDiff !== 0)
        return orderDiff
      // falling back for the entire tied bucket keeps the comparator transitive
      const ancestryDiff = conflictingOrders.has(orderA)
        ? 0
        : compareParentAncestries(ancestries.get(a[0])!, ancestries.get(b[0])!)
      if (ancestryDiff !== 0)
        return ancestryDiff
      if (leftToRight) {
        const depthDiff = parentDepth(a[0]) - parentDepth(b[0])
        if (depthDiff !== 0)
          return depthDiff
      }
      return compare(a[0] || '', b[0] || '')
    })
  }

  /**
   * Merge the flat rules of a layer into the block sequence at the variant position they carry:
   * tailwind emits one flat list, so an at-rule block sits between the rules instead of behind all
   * of them. A block at the same position as a rule comes behind it — that is the colour fallback,
   * which enhances the rule that shares its variants.
   */
  interleave(entries: Array<[string, StringifiedUtil<Theme>[]]>) {
    const { variantOrder, getSortKey, getPropertyIndex } = this.context
    if (!variantOrder || entries.length < 2)
      return entries

    let flatIndex = -1
    for (let i = 0; i < entries.length; i++) {
      if (!entries[i][0]) {
        flatIndex = i
        break
      }
    }
    if (flatIndex < 0)
      return entries

    const positions = this.blockPositions(entries)
    const propertyIndex = getPropertyIndex()
    // the rules keep the order the per-entry sort gives them, so a run is a contiguous slice of it
    const rules = entries[flatIndex][1].slice().sort((a, b) => compareUtils(a, b, getSortKey(a), getSortKey(b), propertyIndex, true))
    const blocks = entries.filter((_, i) => i !== flatIndex)

    const merged: Array<[string, StringifiedUtil<Theme>[]]> = []
    let run: StringifiedUtil<Theme>[] = []
    let next = 0
    for (let i = 0; i < rules.length; i++) {
      const position = getSortKey(rules[i])?.[3]
      while (next < blocks.length && compareVariantPositions(positions.get(blocks[next][0]), position) < 0) {
        if (run.length) {
          merged.push(['', run])
          run = []
        }
        merged.push(blocks[next++])
      }
      run.push(rules[i])
    }
    if (run.length)
      merged.push(['', run])
    while (next < blocks.length)
      merged.push(blocks[next++])
    return merged
  }
}
