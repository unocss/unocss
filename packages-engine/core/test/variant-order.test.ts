import type { UserConfig } from '@unocss/core'
import { createGenerator, sortRules } from '@unocss/core'
import { describe, expect, it } from 'vitest'

const rules: UserConfig<any>['rules'] = [
  [
    'child',
    [
      ['margin-block', '0'],
    ],
  ],
  [
    'four',
    [
      ['margin-block', '1rem'],
    ],
  ],
  [
    'ring',
    [
      ['box-shadow', '0 0 0 1px red'],
    ],
  ],
  [
    'shadow',
    [
      ['box-shadow', '0 0 0 2px blue'],
    ],
  ],
]

const variants: UserConfig<any>['variants'] = [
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
  {
    match: (matcher: string) => {
      if (!matcher.startsWith('parent-'))
        return
      return {
        matcher: matcher.slice(7),
        selector: (s: string) => `.parent ${s}`,
      }
    },
  },
  {
    match: (matcher: string) => {
      if (!matcher.startsWith('focus:'))
        return
      return {
        matcher: matcher.slice(6),
        selector: (s: string) => `${s}:focus`,
      }
    },
  },
]

async function generate(config: UserConfig<any>, tokens: string[]) {
  const uno = await createGenerator({
    ...config,
    rules,
    variants,
    mergeSelectors: false,
  })
  const { css } = await uno.generate(tokens, { preflights: false })
  return { css, uno }
}

describe('variantOrder', () => {
  it('emits a utility carrying a variant after the same utility without one', async () => {
    const { css } = await generate({ presets: [], variantOrder: true }, ['four', 'parent-child'])
    expect(css.indexOf('.four{')).toBeLessThan(css.indexOf('.parent .parent-child{'))
  })

  it('leaves the order alone without the option', async () => {
    // `parent-` sorts before `four` by selector, so nothing is pushed around
    const { css } = await generate({ presets: [] }, ['four', 'parent-child'])
    expect(css.indexOf('.parent .parent-child{')).toBeLessThan(css.indexOf('.four{'))
  })

  it('moves a variant utility last even when the properties differ', async () => {
    const { css } = await generate({ presets: [], variantOrder: true }, ['shadow', 'parent-child'])
    // `child` is declared before `shadow`, so only carrying a variant can put it at the end
    expect(css.indexOf('.shadow{')).toBeLessThan(css.indexOf('.parent .parent-child{'))
  })

  it('stacks with the property order', async () => {
    const { css } = await generate(
      {
        presets: [],
        variantOrder: true,
        propertyOrder: ['box-shadow', 'margin-block'],
      },
      ['parent-child', 'shadow', 'four'],
    )
    const [shadow, four, parent] = ['.shadow{', '.four{', '.parent .parent-child{'].map(s => css.indexOf(s))
    expect(shadow).toBeLessThan(four)
    expect(four).toBeLessThan(parent)
  })

  it('keeps the emitted order in sortRules', async () => {
    const { css, uno } = await generate({ presets: [], variantOrder: true }, ['four', 'parent-child'])
    expect(css.indexOf('.four{')).toBeLessThan(css.indexOf('.parent .parent-child{'))
    expect(await sortRules('parent-child four', uno)).toBe('four parent-child')
  })

  it('does not count a variant that only changes the values', async () => {
    // `-four` keeps its own selector, so it is emitted where the selector puts it (before `.four`),
    // even though preset-wind4 implements the sign as a variant
    const negative: UserConfig<any>['variants'] = [
      {
        match: (matcher: string) => {
          if (!matcher.startsWith('-'))
            return
          return {
            matcher: matcher.slice(1),
            body: (body: any) => body.map(([prop, value]: any) => [
              prop,
              typeof value === 'string'
                ? `-${value}`
                : value,
            ]),
          }
        },
      },
    ]
    const uno = await createGenerator({
      presets: [],
      rules,
      variants: [
        ...variants,
        ...negative,
      ],
      variantOrder: true,
      mergeSelectors: false,
    })
    const { css } = await uno.generate(['four', '-four'], { preflights: false })
    expect(css.indexOf('.-four{')).toBeGreaterThan(-1)
    expect(css.indexOf('.-four{')).toBeLessThan(css.indexOf('.four{'))
  })

  it('orders two different variants by their registration position', async () => {
    // `focus` is registered after `hover`, so it is emitted after it, although its name sorts first
    const indexed = await generate({ presets: [], variantOrder: true }, ['focus:four', 'hover:four'])
    expect(indexed.css.indexOf('.hover\\:four:hover{')).toBeLessThan(indexed.css.indexOf('.focus\\:four:focus{'))

    const alphabetical = await generate({ presets: [] }, ['focus:four', 'hover:four'])
    expect(alphabetical.css.indexOf('.focus\\:four:focus{')).toBeLessThan(alphabetical.css.indexOf('.hover\\:four:hover{'))
  })

  it('does not move utilities that carry no variant', async () => {
    const { css } = await generate({ presets: [], variantOrder: true }, ['four', 'hover:four', 'shadow'])
    const [four, hoverFour, shadow] = ['.four{', '.hover\\:four:hover{', '.shadow{'].map(s => css.indexOf(s))
    expect(four).toBeLessThan(hoverFour)
    expect(four).toBeLessThan(shadow)
  })

  it('can be turned off over a preset that enables it', async () => {
    const enabling = { name: 'test', variantOrder: true }
    const enabled = await generate({
      presets: [enabling],
    }, ['four', 'parent-child'])
    expect(enabled.css.indexOf('.four{')).toBeLessThan(enabled.css.indexOf('.parent .parent-child{'))

    const disabled = await generate({
      presets: [enabling],
      variantOrder: false,
    }, ['four', 'parent-child'])
    // `parent-` sorts before `four` by selector once the variant no longer moves it
    expect(disabled.css.indexOf('.parent .parent-child{')).toBeLessThan(disabled.css.indexOf('.four{'))
  })
})
