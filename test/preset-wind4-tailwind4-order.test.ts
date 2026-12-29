import type { GenerateOptions } from './utils/wind4-tailwind4'
import { escapeSelector } from '@unocss/core'
import { describe, expect, it } from 'vitest'
import { generate } from './utils/wind4-tailwind4'

export const orderContracts: [family: string, candidates: string[], options?: GenerateOptions][] = [
  [
    'group-hover group-focus sorting',
    ['group-focus:flex', 'group-hover:flex'],
  ],
  [
    'sorting stacked min-* and max-* variants',
    ['min-[700px]:max-[900px]:flex', 'min-[500px]:max-[800px]:flex'],
  ],
  [
    'stacked min-* and max-* variants should come after unprefixed variants',
    ['min-[500px]:max-[900px]:flex', 'sm:flex', 'flex'],
  ],
  [
    'min, max and unprefixed breakpoints',
    ['min-[500px]:flex', 'max-[900px]:flex', 'sm:flex'],
  ],
  [
    'sorting `min` and `max` should sort by unit, then by value, then alphabetically',
    ['min-[50rem]:flex', 'min-[500px]:flex', 'min-[40rem]:flex'],
  ],
  [
    'variant order',
    [
      'disabled:flex',
      'focus:flex',
      'active:flex',
      'flex',
    ],
  ],
  [
    'variants with the same root are sorted deterministically',
    ['data-[state=open]:flex', 'data-[state=closed]:flex'],
  ],
  [
    'move modifier of compound variant to sub-variant if its also a compound variant',
    ['group-has-checked/menu:flex', 'group-has-focus/menu:flex'],
  ],

  // utilities are placed by the properties they declare, not by their position in the preset
  [
    'numeric values',
    ['p-10', 'p-2', 'p-[3px]', 'p-1'],
  ],
  [
    'ring and shadow',
    [
      'ring-2',
      'shadow-lg',
      'ring-1',
      'shadow',
    ],
  ],
  [
    'ring-inset after the outline utilities',
    [
      'ring-2',
      'inset-ring-2',
      'outline-2',
      'outline-offset-2',
      'ring-inset',
    ],
  ],
  [
    'border before its color',
    ['border-red-500', 'border-2', 'border'],
  ],
  [
    'divide style and color before border widths',
    [
      'border-2',
      'border-solid',
      'border-red-500',
      'divide-solid',
      'divide-red-500',
      'divide-x-2',
    ],
  ],
  [
    'gradient stops in from, via, to order',
    [
      'bg-linear-to-r',
      'from-green-500',
      'from-10%',
      'via-blue-500',
      'via-30%',
      'to-green-500',
      'to-90%',
    ],
  ],
  [
    'mask edges before the linear and conic masks',
    [
      'mask-y-to-90%',
      'mask-x-from-70%',
      'mask-linear-from-4',
      'mask-conic-from-55%',
      'mask-radial-from-75%',
    ],
  ],
  [
    'outline-hidden before the outline utilities',
    [
      'outline-hidden',
      'outline-2',
      'outline-none',
      'outline-solid',
    ],
  ],
  [
    'forced-colors block stays behind the breakpoints and print',
    [
      'outline-hidden',
      'md:!hidden',
      'print:block',
      'forced-colors:block',
    ],
  ],
  [
    'aria values order by value and stacked after single',
    [
      'aria-busy:p-1',
      'aria-hidden:p-1',
      'aria-busy:aria-pressed:p-1',
    ],
    { mergeSelectors: false },
  ],
  [
    'supports named values before arbitrary ones',
    [
      'supports-grid:block',
      'supports-[(display:grid)_and_(display:flex)]:grid',
      'supports-[display:grid]:grid',
      'supports-[not(display:grid)]:block',
    ],
    { mergeSelectors: false },
  ],
  [
    'arbitrary variants order by their selector',
    [
      '[&_&]:m-13',
      '[&>*]:m-11',
      '[&:nth-child(2)]:m-10',
      '[&[open]]:m-14',
      '[&[open]:readonly]:m-16',
      '[&[readonly][disabled]]:m-15',
    ],
    { mergeSelectors: false },
  ],
  [
    'compound not variants sort at the not root',
    [
      'not-aria-checked:flex',
      'not-data-[state=collapsed]:flex',
      'not-supports-[display:grid]:flex',
      'not-dark:text-xl',
      'group-has-placeholder-shown:text-4xl',
      'peer-not-placeholder-shown:text-2xl',
      'dark:text-xl',
      'aria-hidden:hidden',
      'data-[inline]:inline',
    ],
    { mergeSelectors: false },
  ],
  [
    'inset before its longhands',
    [
      'left-0',
      'top-0',
      'inset-0',
      'right-0',
    ],
  ],
  [
    'display',
    [
      'table-row',
      'inline-flex',
      'hidden',
      'grid',
      'flex',
      'contents',
      'block',
      'inline-grid',
      'inline',
      'table',
      'flow-root',
      'inline-block',
      'list-item',
      'table-cell',
      'inline-table',
    ],
  ],
  [
    'flex-direction',
    [
      'flex-row-reverse',
      'flex-col',
      'flex-row',
      'flex-col-reverse',
    ],
  ],
  [
    'align-items',
    [
      'items-stretch',
      'items-start',
      'items-end',
      'items-center',
      'items-baseline',
    ],
  ],
  [
    'justify-content',
    [
      'justify-start',
      'justify-center',
      'justify-between',
      'justify-end',
      'justify-around',
    ],
  ],
  [
    'object-fit',
    [
      'object-cover',
      'object-contain',
      'object-fill',
      'object-none',
      'object-scale-down',
    ],
  ],

  // a utility carrying a variant goes after the same utility without one
  [
    'arbitrary child variant vs the child utility',
    ['[&>*]:my-0', 'my-4'],
  ],
  [
    'child selector variant',
    ['*:p-1', 'p-10', 'p-2'],
  ],
  [
    'data attribute variant',
    [
      'data-[state=open]:flex',
      'block',
      'grid',
      'hidden',
    ],
  ],
  [
    'group variant',
    ['group-hover:opacity-100', 'opacity-50'],
  ],
  // `-` and `!` are variants in wind4 but modifiers in Tailwind: they keep their own selector
  [
    'negative value',
    ['-translate-x-1', 'translate-x-1'],
  ],
  [
    'important value',
    ['!p-1', 'p-1'],
  ],
  // the registration order of the variants, which the emitted order sorts by;
  // one value each, so that `mergeSelectors` cannot merge the rules into one selector list
  [
    'selector variant registration order',
    [
      '*:p-1',
      '**:p-2',
      'group-hover:p-3',
      'hover:p-4',
      'focus:p-5',
      'active:p-6',
      'disabled:p-7',
      'rtl:p-8',
      'dark:p-9',
    ],
  ],
  [
    'at-rule variant registration order',
    [
      'supports-[display:grid]:p-1',
      'motion-reduce:p-1',
      'sm:p-1',
      'md:p-1',
      'print:p-1',
    ],
  ],
  // a labelled variant sorts behind its unlabelled form, as tailwind emits `group-hover/menu`
  [
    'labelled variant behind its unlabelled form',
    [
      'group-hover:p-2',
      'group-hover/menu:p-1',
      'group-focus:p-3',
      'peer-focus:p-4',
      'peer-focus/menu:p-5',
    ],
    { mergeSelectors: false },
  ],
  // a stacked variant sorts by every position it carries, so the combination lands between the two
  // single ones, the way tailwind's variant mask does
  [
    'stacked variants of the same family',
    [
      'hover:p-1',
      'group-hover:hover:p-2',
      'focus:p-3',
      'focus:hover:p-4',
      'hover:focus:p-5',
    ],
    { mergeSelectors: false },
  ],
  // a block sits between the flat rules at the position of its variant: tailwind emits one list
  [
    'at-rule and parent blocks between the flat rules',
    [
      'p-1',
      'hover:p-1',
      'focus:p-1',
      'sm:p-1',
      'md:p-1',
      'portrait:p-1',
      'ltr:p-1',
      'rtl:p-1',
      'dark:p-1',
      'starting:p-1',
      'print:p-1',
      '[&>p]:p-1',
    ],
    {
      mergeSelectors: false,
      presetOptions: { dark: 'media' },
    },
  ],
  // the queries tailwind emits behind its width breakpoints
  [
    'at-rule order behind the breakpoints',
    [
      'motion-safe:p-1',
      'motion-reduce:p-2',
      'contrast-more:p-3',
      'contrast-less:p-4',
      'max-[900px]:p-5',
      'min-[500px]:p-6',
      'sm:p-7',
      'md:p-8',
      'lg:p-9',
      'portrait:p-10',
      'landscape:p-11',
      'starting:p-12',
      'print:p-13',
      'forced-colors:p-14',
      'inverted-colors:p-15',
      'pointer-coarse:p-16',
      'noscript:p-17',
    ],
    { mergeSelectors: false },
  ],
  // only the flat ones: the at-rule and parent-selector variants become blocks
  [
    'flat variant registration order',
    [
      '*:p-1',
      '**:p-1',
      'not-first:p-1',
      'group-hover:p-1',
      'peer-focus:p-1',
      'selection:p-1',
      'before:p-1',
      'after:p-1',
      'first:p-1',
      'placeholder-shown:p-1',
      'empty:p-1',
      'hover:p-1',
      'focus:p-1',
      'disabled:p-1',
      'has-[p]:p-1',
      'aria-[sort=ascending]:p-1',
      'data-[state=on]:p-1',
      'nth-3:p-1',
      'ltr:p-1',
      'rtl:p-1',
      'dark:p-1',
      '[&>p]:p-1',
    ],
    { mergeSelectors: false },
  ],
  // with the media colour scheme the dark block sits after the breakpoints and before `print`,
  // which is where Tailwind emits it
  [
    'media dark between the breakpoints and print',
    [
      'dark:p-2',
      'sm:p-4',
      'md:m-2',
      'lg:w-2',
      'print:p-2',
    ],
    {
      presetOptions: { dark: 'media' },
    },
  ],
  // a pseudo class sorts by its position in `PseudoClasses`, which follows Tailwind's order;
  // one utility for all of them, and no merging, so the rule index cannot decide the order
  [
    'pseudo class registration order',
    [
    // pseudo elements come first in Tailwind's registry
      'first-letter:flex',
      'first-line:flex',
      'marker:flex',
      'selection:flex',
      'file:flex',
      'placeholder:flex',
      'backdrop:flex',
      'details-content:flex',
      'before:flex',
      'after:flex',
      // tree-structural
      'first:flex',
      'last:flex',
      'only:flex',
      'odd:flex',
      'even:flex',
      'first-of-type:flex',
      'last-of-type:flex',
      'only-of-type:flex',
      // location
      'visited:flex',
      'target:flex',
      'open:flex',
      // forms
      'default:flex',
      'checked:flex',
      'indeterminate:flex',
      'placeholder-shown:flex',
      'autofill:flex',
      'optional:flex',
      'required:flex',
      'valid:flex',
      'invalid:flex',
      'user-valid:flex',
      'user-invalid:flex',
      'in-range:flex',
      'out-of-range:flex',
      'read-only:flex',
      'empty:flex',
      // interactions
      'focus-within:flex',
      'hover:flex',
      'focus:flex',
      'focus-visible:flex',
      'active:flex',
      'enabled:flex',
      'disabled:flex',
      // functional tree-structural
      'nth-[2n+1]:flex',
      'nth-last-[2n+1]:flex',
      'nth-of-type-[2n+1]:flex',
      'nth-last-of-type-[2n+1]:flex',
      'flex',
    ],
    { mergeSelectors: false },
  ],
]

describe.each(orderContracts)('variant ordering: %s', (_family, candidates, options) => {
  for (const engine of ['tailwind', 'wind'] as const) {
    it(`${engine}: candidate order is independent of input order`, async () => {
      const forward = await generate(candidates, options)
      const reversed = await generate([...candidates].reverse(), options)
      const orders: string[][] = []
      for (const root of [forward.tailwind, forward[engine], reversed[engine]]) {
        const css = root.toString()
        const positions = candidates.map(candidate => ({
          candidate,
          index: css.indexOf(`.${escapeSelector(candidate)}`),
        }))
        for (const position of positions)
          expect(position.index, position.candidate).toBeGreaterThanOrEqual(0)
        orders.push(positions.sort((a, b) => a.index - b.index).map(item => item.candidate))
      }
      expect(orders[1]).toEqual(orders[0])
      expect(orders[2]).toEqual(orders[0])
    })
  }
})
