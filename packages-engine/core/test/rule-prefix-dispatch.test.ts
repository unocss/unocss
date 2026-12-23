import type { DynamicRule } from '@unocss/core'
import { createGenerator } from '@unocss/core'
import { describe, expect, it } from 'vitest'

const fillers = Array.from({ length: 5 }, (_, i): DynamicRule => [
  new RegExp(`^filler${i}-(\\d+)$`),
  ([, d]) => ({ order: d }),
  { prefix: 'u-' },
])

// Rule sets of up to 4 rules and larger ones use different lookup tables.
describe.each([
  ['small rule set', []],
  ['large rule set', fillers],
])('prefixed dynamic rules: %s', (_, extraRules) => {
  async function setup(...rules: DynamicRule[]) {
    const uno = await createGenerator({
      rules: [
        ...rules,
        ...extraRules,
      ],
    })
    // Fill the token cache so that the lookup tables are in use.
    for (let i = 0; i < 5; i++)
      await uno.parseToken(`unmatched-${i}`)
    return {
      uno,
      matches: async (token: string) => !!(await uno.parseToken(token))?.length,
    }
  }

  const gap = (prefix: string | string[]): DynamicRule => [
    /^gap-(\d+)$/,
    ([, d]) => ({ gap: d }),
    { prefix },
  ]

  it('matches only tokens with the prefix', async () => {
    const { matches } = await setup(gap('u-'))
    expect(await matches('u-gap-1')).toBe(true)
    expect(await matches('gap-1')).toBe(false)
    expect(await matches('x-gap-1')).toBe(false)
    expect(await matches('u-gab-1')).toBe(false)
  })

  it('uses the first array prefix that matches the token', async () => {
    const { matches } = await setup(gap(['u-', 'u-x-', 'y-']))
    expect(await matches('u-gap-1')).toBe(true)
    expect(await matches('y-gap-1')).toBe(true)
    expect(await matches('u-x-gap-1')).toBe(false)
  })

  it('accepts an empty string in a prefix array', async () => {
    const { matches } = await setup(gap(['u-', '']))
    expect(await matches('u-gap-1')).toBe(true)
    expect(await matches('gap-1')).toBe(true)
  })

  it('follows in-place prefix edits with parseToken only', async () => {
    const prefixes = ['u-']
    const rule = gap(prefixes)
    const { matches } = await setup(rule)
    expect(await matches('u-gap-1')).toBe(true)

    prefixes[0] = 'v-'
    expect(await matches('v-gap-1')).toBe(true)
    expect(await matches('u-gap-2')).toBe(false)

    prefixes.push('w-')
    expect(await matches('w-gap-1')).toBe(true)

    rule[2]!.prefix = 'z-'
    expect(await matches('z-gap-1')).toBe(true)
    expect(await matches('v-gap-2')).toBe(false)

    rule[2]!.prefix = undefined
    expect(await matches('gap-3')).toBe(true)
  })

  it.each([
    ['alternation in a group', /^(?:z|zi)\d{1,3}$/, 'zi12'],
    ['top-level alternation', /^foo-\d$|^bar$/, 'bar'],
    ['optional group', /^[wh](?:-(\$.+))?$/, 'w'],
    ['optional character', /^gaps?-\d$/, 'gap-1'],
    ['zero-count quantifier', /^gapx{0,2}-\d$/, 'gap-1'],
    ['counted class', /^[a-z]{10,20}$/, 'abcdefghijkl'],
    ['no start anchor', /gap-\d$/, 'my-gap-1'],
    ['ignored case', /^gap-\d$/i, 'GAP-1'],
    ['multiline', /^gap-\d$/m, 'x\ngap-1'],
  ])('matches what the pattern matches: %s', async (_, matcher, body) => {
    const { matches } = await setup([
      matcher,
      () => ({ color: 'red' }),
      { prefix: 'u-' },
    ])
    expect(await matches(`u-${body}`)).toBe(true)
  })

  it('respects a RegExp subclass that overrides exec', async () => {
    class AliasRegExp extends RegExp {
      exec(input: string) {
        return super.exec(input.replace(/^spacing-/, 'gap-'))
      }
    }
    const { matches } = await setup([
      new AliasRegExp('^gap-(\\d+)$'),
      ([, d]) => ({ gap: d }),
      { prefix: 'u-' },
    ])
    expect(await matches('u-spacing-1')).toBe(true)
  })

  it('continues with the next rule after an async rule gives no result', async () => {
    const { uno } = await setup(
      gap('u-'),
      [
        /^gap-(.+)$/,
        async () => undefined,
        {
          prefix: ['x-', 'u-'],
        },
      ],
    )
    const { css } = await uno.generate('u-gap-1 x-gap-1', { preflights: false })
    expect(css).toContain('.u-gap-1{gap:1;}')
    expect(css).not.toContain('x-gap-1')
  })
})
