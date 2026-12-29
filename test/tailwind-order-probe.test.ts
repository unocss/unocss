import type { Root } from 'postcss'
import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { generate } from './utils/wind4-tailwind4'

/**
 * The order the preset and `tailwindcss` emit a group of candidates in, compared as a sequence. The
 * groups cover the variant families one at a time: a candidate list mixing them is what exposed the
 * bugs the narrower contracts missed (a pseudo class and an at-rule block sharing one order, a
 * stacked variant against its members, a block against the rules around it).
 */
const groups: [name: string, candidates: string[], dark?: 'media'][] = [
  [
    'pseudo elements',
    [
      'first-letter:p-1',
      'first-line:p-1',
      'marker:p-1',
      'selection:p-1',
      'file:p-1',
      'placeholder:p-1',
      'details-content:p-1',
      'before:p-1',
      'after:p-1',
      'backdrop:p-1',
    ],
  ],
  [
    'tree and forms',
    [
      'first:p-1',
      'last:p-1',
      'only:p-1',
      'odd:p-1',
      'even:p-1',
      'first-of-type:p-1',
      'last-of-type:p-1',
      'only-of-type:p-1',
      'nth-3:p-1',
      'nth-last-3:p-1',
      'nth-of-type-3:p-1',
      'nth-last-of-type-3:p-1',
      'visited:p-1',
      'target:p-1',
      'open:p-1',
      'default:p-1',
      'checked:p-1',
      'indeterminate:p-1',
      'placeholder-shown:p-1',
      'autofill:p-1',
      'optional:p-1',
      'required:p-1',
      'valid:p-1',
      'invalid:p-1',
      'user-valid:p-1',
      'user-invalid:p-1',
      'in-range:p-1',
      'out-of-range:p-1',
      'read-only:p-1',
      'empty:p-1',
      'focus-within:p-1',
      'hover:p-1',
      'focus:p-1',
      'focus-visible:p-1',
      'active:p-1',
      'enabled:p-1',
      'disabled:p-1',
    ],
  ],
  [
    'functions and tagged',
    [
      'not-first:p-1',
      'has-[p]:p-1',
      'group-hover:p-1',
      'peer-focus:p-1',
      'group-hover/menu:p-1',
      'peer-focus/menu:p-1',
      'group-focus:p-1',
      'aria-[sort=ascending]:p-1',
      'data-[state=on]:p-1',
      'inert:p-1',
      'in-[.foo]:p-1',
      'supports-[display:grid]:p-1',
    ],
  ],
  [
    'media',
    [
      'motion-safe:p-1',
      'motion-reduce:p-1',
      'contrast-more:p-1',
      'contrast-less:p-1',
      'min-[500px]:p-1',
      'max-[900px]:p-1',
      'sm:p-1',
      'md:p-1',
      'lg:p-1',
      'portrait:p-1',
      'landscape:p-1',
      'ltr:p-1',
      'rtl:p-1',
      'dark:p-1',
      'starting:p-1',
      'print:p-1',
      'forced-colors:p-1',
      'inverted-colors:p-1',
      'pointer-coarse:p-1',
      'noscript:p-1',
    ],
    'media',
  ],
  [
    'named min and max breakpoints',
    [
      'max-sm:p-1',
      'max-md:p-1',
      'max-lg:p-1',
      'min-sm:p-1',
      'sm:p-1',
      'min-md:p-1',
      'md:p-1',
      'min-lg:p-1',
      'lg:p-1',
    ],
  ],
  [
    'aria and supports values',
    [
      'aria-busy:p-1',
      'aria-hidden:p-1',
      'aria-busy:aria-pressed:p-1',
      'supports-grid:p-1',
      'supports-[(display:grid)_and_(display:flex)]:p-1',
      'supports-[display:grid]:p-1',
      'supports-[not(display:grid)]:p-1',
    ],
  ],
  [
    'stacked',
    [
      'hover:p-1',
      'focus:p-1',
      'hover:focus:p-1',
      'focus:hover:p-1',
      'dark:hover:p-1',
      'sm:hover:p-1',
      'hover:sm:p-1',
      'group-hover:hover:p-1',
      '[&>p]:p-1',
      '*:p-1',
      '**:p-1',
    ],
  ],
  // both axes in one list: Tailwind anchors `space-*` to the gap slots and `divide-*` to the width
  // slots, crossed for space (`space-x` → row-gap, `space-y` → column-gap), so a single axis hides
  // whether the anchor is there at all
  [
    'space axes',
    [
      'space-x-2',
      'space-y-4',
      'space-x-4',
      'space-y-2',
      'space-x-reverse',
      'space-y-reverse',
      'gap-x-2',
      'gap-y-2',
    ],
  ],
  [
    'divide family',
    [
      'divide-x-2',
      'divide-y-2',
      'divide-y-reverse',
      'divide-x-reverse',
      'divide-dashed',
      'divide-solid',
      'divide-red-500',
      'divide-red-500/50',
      'border-2',
      'border-solid',
      'border-red-500',
    ],
  ],
]

const { version } = JSON.parse(await readFile(new URL('../node_modules/tailwindcss/package.json', import.meta.url), 'utf8'))

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** the candidates of a root, in the order their first rule appears */
function emittedOrder(root: Root, candidates: string[]) {
  const positions = new Map<string, number>()
  let index = 0
  root.walkRules((rule) => {
    const selector = rule.selector.replace(/\\(.)/g, '$1')
    for (const candidate of candidates) {
      if (positions.has(candidate))
        continue
      const pattern = new RegExp(`(^|[\\s,<>+~(|])\\.${escapeRegExp(candidate)}(?![\\w-])`)
      if (pattern.test(selector))
        positions.set(candidate, index)
    }
    index++
  })
  return [
    ...positions.entries(),
  ].sort((a, b) => a[1] - b[1]).map(([candidate]) => candidate)
}

describe('emitted order against tailwind', () => {
  // the contracts in `preset-wind4-tailwind4-order.test.ts` pin one pair at a time; these compare a
  // whole family, which is where an order shared between families shows up
  it.skipIf(version !== '4.3.3')('is the one tailwind emits, family by family', async () => {
    for (const [name, candidates, dark] of groups) {
      const { tailwind, wind } = await generate(candidates, {
        mergeSelectors: false,
        presetOptions: dark
          ? { dark }
          : undefined,
      })
      const windOrder = emittedOrder(wind, candidates)
      const tailwindOrder = emittedOrder(tailwind, candidates)
      expect(windOrder.length, name).toBe(candidates.length)
      expect(tailwindOrder.length, name).toBe(candidates.length)
      expect(windOrder, name).toEqual(tailwindOrder)
    }
  })
})
