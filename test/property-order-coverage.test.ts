import { readFile } from 'node:fs/promises'
import { propertyOrder } from '@unocss/preset-wind4'
import { parse } from 'postcss'
import { describe, expect, it } from 'vitest'

// `[a:b]` and `[combinator:test-2]` in the targets fixture are arbitrary declarations: the
// caller names the property, so they have no position in the table.
const ARBITRARY_DECLARATIONS = new Set(['a', 'combinator'])

// Tailwind's order table leaves these out too: they add no position, so a utility declaring one
// sorts after every listed property (`ring-inset` lands last, after the outline utilities),
// which the preset mirrors. The mask `-stops` variables are the same: Tailwind's edge masks are
// ordered by `--tw-mask-top` etc., while the linear/radial/conic masks carry their own stops, so
// letting those variables add no position keeps a `mask-linear-*` after the edge masks.
const UNPOSITIONED = new Set([
  '--un-ring-inset',
  '--un-divide-x-reverse',
  '--un-mask-linear-stops',
  '--un-mask-radial-stops',
  '--un-mask-conic-stops',
])

describe('propertyOrder', () => {
  it('covers every property a wind4 utility declares', async () => {
    const css = await readFile('test/assets/output/preset-wind4-targets.css', 'utf8')
    const index = new Set(propertyOrder)
    const missing = new Set<string>()

    parse(css).walkRules((rule) => {
      if (!rule.selector.startsWith('.') && !rule.selector.startsWith('\\'))
        return
      for (const node of rule.nodes) {
        if (node.type !== 'decl')
          continue
        // arbitrary declarations carry the caller's own variable or property name
        if (node.prop.startsWith('--css-') || ARBITRARY_DECLARATIONS.has(node.prop) || UNPOSITIONED.has(node.prop))
          continue
        if (!index.has(node.prop))
          missing.add(node.prop)
      }
    })

    expect([...missing].sort()).toEqual([])
  })
})
