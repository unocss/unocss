import type { Rule, UserConfig } from '@unocss/core'
import { createGenerator, symbols } from '@unocss/core'
import { describe, expect, it } from 'vitest'

const rules: Rule<any>[] = [
  ['margin-one', [['margin', '1px']]],
  ['padding-two', [['padding', '2px']]],
  // declares margin, asks to be placed where padding is
  [/^anchored$/, () => ({ margin: '3px', [symbols.sort]: 'padding' })],
  // names a property the order does not know
  [/^anchored-unknown$/, () => ({ margin: '4px', [symbols.sort]: 'nope-nope' })],
]

async function generate(config: UserConfig<any>, tokens: string[]) {
  const uno = await createGenerator({ ...config, mergeSelectors: false })
  const { css } = await uno.generate(tokens, { preflights: false })
  return { css, uno }
}

describe('sort anchor', () => {
  it('places an anchored utility at the named property', async () => {
    const { css } = await generate({ presets: [], rules, propertyOrder: ['margin', 'padding'] }, ['margin-one', 'padding-two', 'anchored'])
    const margin = css.indexOf('.margin-one{')
    const padding = css.indexOf('.padding-two{')
    const anchored = css.indexOf('.anchored{')
    expect(margin).toBeLessThan(padding)
    // declared margin, asked for padding: it sits in the padding group, ordered by its token there
    expect(margin).toBeLessThan(anchored)
    expect(anchored).toBeLessThan(padding)
  })

  it('falls back to the declared properties for an unknown anchor', async () => {
    const { css } = await generate({ presets: [], rules, propertyOrder: ['margin', 'padding'] }, ['padding-two', 'anchored-unknown', 'margin-one'])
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
      [/^a-(\d+)$/, ([_, d]) => ({ margin: `${d}px` }), { sort: 100 }],
      [/^b-(\d+)$/, ([_, d]) => ({ padding: `${d}px` }), { sort: -100 }],
    ]
    const { css } = await generate({ presets: [], rules: numeric, propertyOrder: ['margin', 'padding'] }, ['b-1', 'a-1'])
    // a number cannot cross rules, only a property name can
    expect(css.indexOf('.a-1{')).toBeLessThan(css.indexOf('.b-1{'))
  })

  it('anchors a shortcut too', async () => {
    const config: UserConfig<any> = {
      presets: [],
      rules,
      shortcuts: [['anchored-shortcut', 'margin-one', { sort: 'padding' }]],
      propertyOrder: ['margin', 'padding'],
      mergeSelectors: false,
    }
    const { css } = await generate(config, ['anchored-shortcut', 'margin-one'])
    // without the anchor, `anchored-shortcut` sorts before `.margin-one` by name; with it, the
    // shortcut sits in the padding group, after every margin utility
    expect(css.indexOf('.margin-one{')).toBeLessThan(css.indexOf('.anchored-shortcut{'))
  })
})
