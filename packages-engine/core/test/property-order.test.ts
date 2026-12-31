import type { UserConfig } from '@unocss/core'
import { createGenerator, sortRules } from '@unocss/core'
import { describe, expect, it } from 'vitest'

async function generate(config: UserConfig<any>, tokens: string[]) {
  const uno = await createGenerator({ ...config, mergeSelectors: false })
  const { css } = await uno.generate(tokens, { preflights: false })
  return { css, uno }
}

function positions(css: string, selectors: string[]) {
  return selectors.map(selector => css.indexOf(selector))
}

describe('propertyOrder', () => {
  const rules: UserConfig<any>['rules'] = [
    [
      'pad',
      [
        ['padding', '1px'],
      ],
    ],
    [
      'disp',
      [
        ['display', 'block'],
      ],
    ],
  ]

  it('places utilities by the properties they declare', async () => {
    const { css } = await generate({
      presets: [],
      rules,
      propertyOrder: ['display', 'padding'],
    }, ['pad', 'disp'])
    const [pad, disp] = positions(css, ['.pad{', '.disp{'])
    expect(disp).toBeLessThan(pad)
  })

  it('follows the configured order in both directions', async () => {
    const { css } = await generate({
      presets: [],
      rules,
      propertyOrder: ['padding', 'display'],
    }, ['pad', 'disp'])
    const [pad, disp] = positions(css, ['.pad{', '.disp{'])
    expect(pad).toBeLessThan(disp)
  })

  it('orders one property by the token, not by the rule position', async () => {
    // registered `b` then `a`: the emitted order follows the tokens, as Tailwind's comparator does
    const sameProperty: UserConfig<any>['rules'] = [
      [
        'b',
        [
          ['display', 'flex'],
        ],
      ],
      [
        'a',
        [
          ['display', 'block'],
        ],
      ],
    ]
    const { css } = await generate({
      presets: [],
      rules: sameProperty,
      propertyOrder: ['display'],
    }, ['a', 'b'])
    expect(css.indexOf('.a{')).toBeLessThan(css.indexOf('.b{'))
  })

  it('puts utilities without a known property last', async () => {
    const unknownFirst: UserConfig<any>['rules'] = [
      [
        'mine',
        [
          ['unknown-prop', 'x'],
        ],
      ],
      [
        'disp',
        [
          ['display', 'block'],
        ],
      ],
    ]
    const { css } = await generate({
      presets: [],
      rules: unknownFirst,
      propertyOrder: ['display'],
    }, ['mine', 'disp'])
    expect(css.indexOf('.disp{')).toBeLessThan(css.indexOf('.mine{'))
  })

  it('prefers more declarations when the properties are the same', async () => {
    const rulesWithExtra: UserConfig<any>['rules'] = [
      [
        'one',
        [
          ['display', 'block'],
        ],
      ],
      [
        'two',
        [
          ['display', 'block'],
          ['unknown-prop', 'x'],
        ],
      ],
    ]
    const { css } = await generate({
      presets: [],
      rules: rulesWithExtra,
      propertyOrder: ['display'],
    }, ['one', 'two'])
    expect(css.indexOf('.two{')).toBeLessThan(css.indexOf('.one{'))
  })

  it('leaves the order alone without a propertyOrder', async () => {
    const { css } = await generate({ presets: [], rules }, ['pad', 'disp'])
    expect(css.indexOf('.pad{')).toBeLessThan(css.indexOf('.disp{'))
  })

  it('sorts rules with sortRules the same way as the emitted css', async () => {
    const { css, uno } = await generate({
      presets: [],
      rules,
      propertyOrder: ['display', 'padding'],
    }, ['pad', 'disp'])
    expect(css.indexOf('.disp{')).toBeLessThan(css.indexOf('.pad{'))
    expect(await sortRules('pad disp', uno)).toBe('disp pad')
  })

  it('keeps the blocks of one shortcut in variant order', async () => {
    const uno = await createGenerator({
      presets: [],
      rules: [
        [
          'pad',
          [
            ['padding', '1px'],
          ],
        ],
        [
          'pad-2',
          [
            ['padding', '2px'],
          ],
        ],
      ],
      variants: [
        {
          match: (matcher: string) => {
            if (!matcher.startsWith('hover:'))
              return
            return {
              matcher: matcher.slice(6),
              selector: (s: string) => `${s}:hover`,
            }
          },
        },
      ],
      shortcuts: { btn: 'pad hover:pad-2' },
      propertyOrder: ['padding'],
    })
    const { css } = await uno.generate('btn', { preflights: false })
    expect(css.indexOf('.btn{')).toBeGreaterThan(-1)
    expect(css.indexOf('.btn:hover{')).toBeGreaterThan(css.indexOf('.btn{'))
  })
})
