import type { StringifiedUtil, UserConfig } from '../src/types'
import { describe, expect, it } from 'vitest'
import { createGenerator } from '../src'
import { LayerOrder } from '../src/ordering'

function util(body: string) {
  return [
    '0',
    '.x',
    body,
    undefined,
    {},
    undefined,
  ] as unknown as StringifiedUtil<object>
}

describe('layer order', () => {
  it('leaves the entries alone when the variant order is off', () => {
    const order = new LayerOrder<object>({
      variantOrder: false,
      leftToRight: false,
      getSortKey: () => undefined,
      getParentOrder: () => undefined,
      getParentAncestries: () => [[]],
      getPropertyIndex: () => undefined,
    })
    const entries: Array<[string, StringifiedUtil<object>[]]> = [
      [
        '',
        [
          util('a:1'),
        ],
      ],
      [
        '@media print',
        [
          util('a:2'),
        ],
      ],
    ]
    expect(order.interleave(entries)).toBe(entries)
  })

  it('interleaves the blocks only for a preset that asks for it', async () => {
    const config: UserConfig<object> = {
      rules: [
        [
          'p-1',
          { padding: '1px' },
        ],
      ],
      variants: [
        {
          name: 'sm',
          match: (m: string) => (m.startsWith('sm:')
            ? {
                matcher: m.slice(3),
                parent: '@media (min-width: 40rem)',
              }
            : undefined),
        },
        {
          name: 'hover',
          match: (m: string) => (m.startsWith('hover:')
            ? {
                matcher: m.slice(6),
                selector: (s: string) => `${s}:hover`,
              }
            : undefined),
        },
      ],
    }

    const plain = await createGenerator({ ...config })
    const ordered = await createGenerator({ ...config, variantOrder: true })
    const plainCss = (await plain.generate('sm:p-1 hover:p-1', { preflights: false })).css
    const orderedCss = (await ordered.generate('sm:p-1 hover:p-1', { preflights: false })).css

    // without the variant order the flat rule comes first and the block behind it
    expect(plainCss.indexOf(':hover')).toBeLessThan(plainCss.indexOf('@media'))
    // with it the block sits at its variant position, in front of the later flat rule
    expect(orderedCss.indexOf('@media')).toBeLessThan(orderedCss.indexOf(':hover'))
  })
})
