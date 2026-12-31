import type { Rule, UserConfig } from '@unocss/core'
import { createGenerator, symbols } from '@unocss/core'
import { describe, expect, it } from 'vitest'

const rules: Rule<any>[] = [
  [
    'margin-one',
    [
      ['margin', '1px'],
    ],
  ],
  [
    'padding-two',
    [
      ['padding', '2px'],
    ],
  ],
  // declares margin, asks to be placed where padding is
  [
    /^anchored$/,
    () => ({ margin: '3px', [symbols.sort]: 'padding' }),
  ],
  // names a property the order does not know
  [
    /^anchored-unknown$/,
    () => ({ margin: '4px', [symbols.sort]: 'nope-nope' }),
  ],
]

async function generate(config: UserConfig<any>, tokens: string[]) {
  const uno = await createGenerator({ ...config, mergeSelectors: false })
  const { css } = await uno.generate(tokens, { preflights: false })
  return { css, uno }
}

describe('sort anchor', () => {
  it('places an anchored utility at the named property', async () => {
    const { css } = await generate({
      presets: [],
      rules,
      propertyOrder: ['margin', 'padding'],
    }, ['margin-one', 'padding-two', 'anchored'])
    const margin = css.indexOf('.margin-one{')
    const padding = css.indexOf('.padding-two{')
    const anchored = css.indexOf('.anchored{')
    expect(margin).toBeLessThan(padding)
    // declared margin, asked for padding: it sits in the padding group, ordered by its token there
    expect(margin).toBeLessThan(anchored)
    expect(anchored).toBeLessThan(padding)
  })

  it('falls back to the declared properties for an unknown anchor', async () => {
    const { css } = await generate({
      presets: [],
      rules,
      propertyOrder: ['margin', 'padding'],
    }, ['padding-two', 'anchored-unknown', 'margin-one'])
    // still a margin utility
    expect(css.indexOf('.anchored-unknown{')).toBeLessThan(css.indexOf('.padding-two{'))
  })

  it('needs a propertyOrder to anchor', async () => {
    const { css } = await generate({ presets: [], rules }, ['padding-two', 'anchored'])
    // no table: the rule index decides, so the anchor is inert
    expect(css.indexOf('.padding-two{')).toBeLessThan(css.indexOf('.anchored{'))
  })

  it('keeps the numeric form inside the rule position', async () => {
    const numeric: Rule<any>[] = [
      [
        /^a-(\d+)$/,
        ([_, d]) => ({ margin: `${d}px` }),
        { sort: 100 },
      ],
      [
        /^b-(\d+)$/,
        ([_, d]) => ({ padding: `${d}px` }),
        { sort: -100 },
      ],
    ]
    const { css } = await generate({
      presets: [],
      rules: numeric,
      propertyOrder: ['margin', 'padding'],
    }, ['b-1', 'a-1'])
    // a number cannot cross rules, only a property name can
    expect(css.indexOf('.a-1{')).toBeLessThan(css.indexOf('.b-1{'))
  })

  it('keeps a numeric sort inside its rule with every ordering option combination', async () => {
    const numeric: Rule<any>[] = [
      [
        'a',
        { display: 'flex' },
        { sort: 1 },
      ],
      [
        'b',
        { display: 'block' },
      ],
    ]
    for (const options of [
      {},
      {
        propertyOrder: ['display'],
      },
      { variantOrder: true },
      {
        propertyOrder: ['display'],
        variantOrder: true,
      },
      {
        propertyOrder: ['padding', 'display'],
        variantOrder: false,
      },
    ]) {
      const { css } = await generate({ presets: [], rules: numeric, ...options }, ['a', 'b'])
      expect(css.indexOf('.a{'), JSON.stringify(options)).toBeLessThan(css.indexOf('.b{'))
    }
  })

  it('uses a numeric sort only as a tiebreak after the global keys', async () => {
    const numeric: Rule<any>[] = [
      [
        /^x-(\d+)$/,
        ([_, d]) => ({ display: 'flex', order: d, [symbols.sort]: -Number(d) }),
      ],
    ]
    // with neither ordering option there is no raw token key, so the rule's own number still
    // separates its tokens after the shared rule index
    const legacy = await generate({ presets: [], rules: numeric }, ['x-1', 'x-2'])
    expect(legacy.css.indexOf('.x-2{')).toBeLessThan(legacy.css.indexOf('.x-1{'))

    // once a key carries the token, the token is a global key and comes before the rule number
    for (const options of [
      {
        propertyOrder: ['display'],
      },
      { variantOrder: true },
    ]) {
      const { css } = await generate({ presets: [], rules: numeric, ...options }, ['x-1', 'x-2'])
      expect(css.indexOf('.x-1{'), JSON.stringify(options)).toBeLessThan(css.indexOf('.x-2{'))
    }

    // same token: the global keys tie, so the rule number still decides between its outputs
    const tied: Rule<any>[] = [
      [
        /^color-red$/,
        function* () {
          yield {
            color: 'green',
            [symbols.selector]: () => '.a',
            [symbols.sort]: 2,
          }
          yield {
            color: 'red',
            [symbols.selector]: () => '.b',
            [symbols.sort]: 1,
          }
        },
      ],
    ]
    const keys = await generate({
      presets: [],
      rules: tied,
      propertyOrder: ['color'],
    }, ['color-red'])
    expect(keys.css.indexOf('.b{')).toBeLessThan(keys.css.indexOf('.a{'))
  })

  it('keeps the rule sort and the variant handler position apart', async () => {
    const uno = await createGenerator({
      presets: [],
      mergeSelectors: false,
      rules: [
        [
          /^foo-(\w)$/,
          ([_, a]) => ({
            color: `foo-${a}`,
            [symbols.sort]: a === 'a'
              ? 20
              : 10,
          }),
        ],
      ],
      variants: [
        {
          match: (matcher: string) => matcher.startsWith('hg:')
            ? {
                matcher: matcher.slice(3),
                selector: (s: string) => `${s}:hover`,
                sort: 5,
              }
            : undefined,
        },
      ],
    })

    // the handler position is stored on the util instead of overwriting the rule's meta.sort
    const utils = await uno.parseToken('hg:foo-a')
    expect(utils?.[0]?.[4]?.sort).toBe(20)

    // both utilities carry the same handler position (5), which replaces the rule numbers 20/10
    // for them; the selector decides foo-a before foo-b
    const { css } = await uno.generate('hg:foo-a hg:foo-b', { preflights: false })
    expect(css.indexOf('.hg\\:foo-a:hover{')).toBeLessThan(css.indexOf('.hg\\:foo-b:hover{'))
  })

  it('anchors a shortcut too', async () => {
    const config: UserConfig<any> = {
      presets: [],
      rules,
      shortcuts: [
        [
          'anchored-shortcut',
          'margin-one',
          { sort: 'padding' },
        ],
      ],
      propertyOrder: ['margin', 'padding'],
      mergeSelectors: false,
    }
    const { css } = await generate(config, ['anchored-shortcut', 'margin-one'])
    // without the anchor, `anchored-shortcut` sorts before `.margin-one` by name; with it, the
    // shortcut sits in the padding group, after every margin utility
    expect(css.indexOf('.margin-one{')).toBeLessThan(css.indexOf('.anchored-shortcut{'))
  })

  it('uses a numeric sort on a shortcut', async () => {
    const config = (sort: number): UserConfig<any> => ({
      presets: [],
      rules: [
        [
          'foo',
          { color: 'red' },
          { sort: 10 },
        ],
      ],
      shortcuts: [
        [
          's',
          'foo',
          { sort, layer: 'default' },
        ],
      ],
    })
    const after = await generate(config(20), ['foo', 's'])
    expect(after.css.indexOf('.foo{')).toBeLessThan(after.css.indexOf('.s{'))
    const before = await generate(config(-20), ['foo', 's'])
    expect(before.css.indexOf('.s{')).toBeLessThan(before.css.indexOf('.foo{'))
  })

  it('keeps a numeric shortcut sort overridden by a handler position', async () => {
    const { css } = await generate({
      presets: [],
      rules: [
        [
          'foo',
          { color: 'red' },
          { sort: 10 },
        ],
      ],
      shortcuts: [
        [
          's',
          'v:foo',
          { sort: 20, layer: 'default' },
        ],
      ],
      variants: [
        {
          match: (matcher: string) => matcher.startsWith('v:')
            ? {
                matcher: matcher.slice(2),
                selector: (s: string) => `${s}:v`,
                sort: -5,
              }
            : undefined,
        },
      ],
    }, ['foo', 's'])
    expect(css.indexOf('.s\\:v')).toBeLessThan(css.indexOf('.foo{'))
  })
})
