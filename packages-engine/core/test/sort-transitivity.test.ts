import type { Rule } from '@unocss/core'
import { createGenerator, sortRules, symbols } from '@unocss/core'
import { describe, expect, it } from 'vitest'

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1)
    return [items]
  return items.flatMap((item, i) =>
    permutations([
      ...items.slice(0, i),
      ...items.slice(i + 1),
    ]).map(rest => [item, ...rest]))
}

describe('transitive ordering', () => {
  it('does not cycle when a variant handler position meets a rule sort', async () => {
    const uno = await createGenerator({
      presets: [],
      mergeSelectors: false,
      rules: [
        [
          'foo',
          { color: 'red' },
          { sort: 50 },
        ],
        [
          'bar',
          { color: 'blue' },
        ],
      ],
      variants: [
        {
          match: (matcher: string) => matcher.startsWith('v:')
            ? {
                matcher: matcher.slice(2),
                selector: (s: string) => `${s}:hover`,
                sort: 10,
              }
            : undefined,
        },
      ],
    })
    const tokens = ['v:foo', 'foo', 'bar']
    const outputs = new Set<string>()
    for (const order of permutations(tokens)) {
      const { css } = await uno.generate(order.join(' '), { preflights: false })
      const lines = css.split('\n').filter(line => line && !line.startsWith('/*'))
      expect(lines).toEqual([
        '.foo{color:red;}',
        '.bar{color:blue;}',
        '.v\\:foo:hover{color:red;}',
      ])
      outputs.add(lines.join('\n'))
      expect(await sortRules(order.join(' '), uno)).toBe('foo bar v:foo')
    }
    expect(outputs.size).toBe(1)
  })

  it('does not cycle when token order crosses a rule sort', async () => {
    const rules: Rule<any>[] = [
      [
        /^r-(a|z)$/,
        ([_, c]) => ({
          display: 'flex',
          [symbols.sort]: c === 'z'
            ? 10
            : 20,
        }),
      ],
      [
        'r-m',
        { display: 'block' },
      ],
    ]
    const uno = await createGenerator({
      presets: [],
      mergeSelectors: false,
      propertyOrder: ['display'],
      rules,
    })
    const tokens = ['r-a', 'r-m', 'r-z']
    const outputs = new Set<string>()
    for (const order of permutations(tokens)) {
      const { css } = await uno.generate(order.join(' '), { preflights: false })
      const lines = css.split('\n').filter(line => line && !line.startsWith('/*'))
      expect(lines).toEqual([
        '.r-a{display:flex;}',
        '.r-m{display:block;}',
        '.r-z{display:flex;}',
      ])
      outputs.add(lines.join('\n'))
      expect(await sortRules(order.join(' '), uno)).toBe('r-a r-m r-z')
    }
    expect(outputs.size).toBe(1)
  })
})

describe('order determinism', () => {
  it('keeps emitted order and sortRules independent of details', async () => {
    const rules: Rule<any>[] = [
      [
        /^x-(\d+)$/,
        ([_, d]) => ({
          color: d === '1'
            ? 'red'
            : 'blue',
          [symbols.selector]: () => d === '1'
            ? '.z'
            : '.a',
        }),
      ],
    ]
    const make = (details: boolean) => createGenerator({
      presets: [],
      mergeSelectors: false,
      rules,
      details,
    })
    const [off, on] = await Promise.all([
      make(false),
      make(true),
    ])
    const options = { preflights: false }
    const cssOff = (await off.generate('x-1 x-2', options)).css
    const cssOn = (await on.generate('x-1 x-2', options)).css

    // details only exposes internal context; it must not change the emitted order
    expect(cssOn).toBe(cssOff)
    expect(cssOff.indexOf('.a{')).toBeLessThan(cssOff.indexOf('.z{'))

    // sortRules uses the same comparator and must not mutate the generator config
    expect(await sortRules('x-1 x-2', off)).toBe('x-2 x-1')
    expect(off.config.details).toBe(false)
    expect((await off.generate('x-1 x-2', options)).css).toBe(cssOff)
  })

  it('keeps an explicit zero handler position with multiple variants', async () => {
    const uno = await createGenerator({
      presets: [],
      mergeSelectors: false,
      rules: [
        [
          'foo',
          { color: 'red' },
          { sort: 50 },
        ],
      ],
      variants: [
        {
          match: (m: string) => m.startsWith('v:')
            ? {
                matcher: m.slice(2),
                selector: (s: string) => `${s}:v`,
                sort: 0,
              }
            : undefined,
        },
        {
          match: (m: string) => m.startsWith('w:')
            ? {
                matcher: m.slice(2),
                selector: (s: string) => `${s}:w`,
              }
            : undefined,
        },
      ],
    })
    const { css } = await uno.generate('foo v:foo v:w:foo w:v:foo', { preflights: false })
    expect(css.indexOf('.v\\:foo:v{')).toBeLessThan(css.indexOf('.foo{'))
    expect(css.indexOf('.v\\:w\\:foo:w:v{')).toBeLessThan(css.indexOf('.foo{'))
    expect(css.indexOf('.w\\:v\\:foo:v:w{')).toBeLessThan(css.indexOf('.foo{'))
  })

  it('keeps the rule sort tiebreak when a structural variant supplies no handler position', async () => {
    const uno = await createGenerator({
      presets: [],
      mergeSelectors: false,
      variantOrder: true,
      rules: [
        [
          /^foo$/,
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
      ],
      variants: [
        {
          match: (m: string) => m.startsWith('v:')
            ? {
                matcher: m.slice(2),
                selector: (s: string) => `${s}:v`,
              }
            : undefined,
        },
      ],
    })
    const { css } = await uno.generate('v:foo', { preflights: false })
    expect(css.indexOf('.b:v{')).toBeLessThan(css.indexOf('.a:v{'))
  })

  it('exposes the rule context only when details is enabled', async () => {
    const base = {
      presets: [],
      rules: [
        [
          'a',
          { color: 'red' },
        ],
        [
          'b',
          { color: 'blue' },
        ],
      ] as Rule<any>[],
      shortcuts: [
        ['ab', 'a b'],
      ] as [string, string][],
    }
    const off = await createGenerator({ ...base, details: false })
    const on = await createGenerator({ ...base, details: true })
    expect((await off.parseToken('a'))?.[0]?.[5]).toBeUndefined()
    expect((await off.parseToken('ab'))?.every(util => util[5] === undefined)).toBe(true)
    expect((await on.parseToken('ab'))?.every(util => util[5] !== undefined)).toBe(true)
  })
})
