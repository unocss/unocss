import { createGenerator } from '@unocss/core'
import { variantMatcher } from '@unocss/preset-mini/utils'
import { describe, expect, it } from 'vitest'

describe('selector', async () => {
  const uno = await createGenerator({
    rules: [
      [
        /^to-merge$/,
        () => [
          { merged: 1 },
        ],
      ],
      [
        /^merge-candidate$/,
        () => ({ merged: 1 }),
      ],
      [
        /^not-merged$/,
        () => ({ merged: 1 }),
        { noMerge: true },
      ],
    ],
  })

  it('rules split selector', async () => {
    const { css } = await uno.generate('to-merge merge-candidate not-merged')
    expect(css).toMatchSnapshot()
  })
})

describe('indexed selector merge', () => {
  it('merges a large selector set without changing scope, order, or noMerge output', async () => {
    const uno = await createGenerator({
      rules: [
        [
          /^merge-(\d+)$/,
          () => ({ color: 'red' }),
        ],
        [
          'not-merged',
          { color: 'red' },
          { noMerge: true },
        ],
      ],
    })
    const tokens = Array.from({ length: 250 }, (_, index) => `merge-${index}`)
    // emitted order is `compare` order: merge-0, merge-1, merge-2, ... merge-249, not lexicographic
    const expectedSelectors = tokens.map(token => `.scope .${token}`)

    for (const minify of [false, true]) {
      const { css } = await uno.generate([...tokens, 'not-merged'], { minify, preflights: false, scope: '.scope' })
      const [mergedSelectors] = css
        .replace('/* layer: default */\n', '')
        .split('{color:red;}')

      expect(mergedSelectors.split(minify ? ',' : ',\n')).toEqual(expectedSelectors)
      expect(css.match(/\{color:red;\}/g)).toHaveLength(2)
      expect(css).toContain('.scope .not-merged{color:red;}')
    }
  })
})

describe('variant', async () => {
  const uno = await createGenerator({
    shortcuts: [
      [
        /^m1-(.+)$/,
        ([, s]) => `moz:${s} webkit:${s}`,
      ],
      [
        /^m2-(.+)$/,
        ([, s]) => `moz:${s} merge-candidate`,
      ],
      [
        /^m3-(.+)$/,
        ([, s]) => `moz:${s} merge-candidate-early`,
      ],
    ],
    variants: [
      variantMatcher('moz', s => ({ pseudo: `${s.pseudo}::non-breaking` })),
      variantMatcher('webkit', s => ({ pseudo: `${s.pseudo}::breaking` })),
    ],
    rules: [
      [
        /^no-merge$/,
        () => ({ merged: 1 }),
        { noMerge: true },
      ],
      [
        'merge-candidate',
        { merged: 1 },
      ],

      [
        'merge-candidate-early',
        { late: 2 },
      ],
      [
        /^no-merge-ordered$/,
        () => ({ late: 2 }),
        { noMerge: true },
      ],
    ],
  })

  it('variant split selector', async () => {
    const { css } = await uno.generate('moz:no-merge webkit:no-merge')
    expect(css).toMatchSnapshot()
  })

  it('variant split shortcuts', async () => {
    const { css } = await uno.generate('m1-no-merge')
    expect(css).toMatchSnapshot()
  })

  it('variant shortcuts early', async () => {
    const { css } = await uno.generate('m2-no-merge')
    expect(css).toMatchSnapshot()
  })

  it('variant shortcuts late', async () => {
    const { css } = await uno.generate('m3-no-merge-ordered')
    expect(css).toMatchSnapshot()
  })
})

describe('vendor-prefixed pseudo selectors', () => {
  it('does not merge vendor-prefixed pseudo-elements or pseudo-classes with other selectors', async () => {
    const uno = await createGenerator({
      rules: [
        [
          'h-full',
          { height: '100%' },
        ],
        [
          'h-100p',
          { height: '100%' },
        ],
      ],
      variants: [
        (matcher) => {
          const match = matcher.match(/^\[([^\]]+)\]:(.*)$/)
          if (!match)
            return matcher
          return {
            matcher: match[2],
            selector: s => match[1].replace(/&/g, () => s),
          }
        },
      ],
      shortcuts: {
        'range-track': '[&::-webkit-slider-runnable-track]:h-full [&::-moz-range-track]:h-full',
      },
    })

    const { css } = await uno.generate([
      'h-full',
      'h-100p',
      '[&::-webkit-slider-runnable-track]:h-full',
      '[&::-webkit-slider-thumb]:h-full',
      '[&::-moz-range-track]:h-full',
      '[&:-moz-focusring]:h-full',
      '[&::-ms-expand]:h-full',
    ], { preflights: false })

    // Normal selectors still merge together, without being polluted by vendor pseudos
    expect(css).toContain('.h-100p,\n.h-full{height:100%;}')
    // Each vendor-prefixed pseudo selector is emitted as its own rule
    expect(css).toContain('.\\[\\&\\:\\:-webkit-slider-runnable-track\\]\\:h-full::-webkit-slider-runnable-track{height:100%;}')
    expect(css).toContain('.\\[\\&\\:\\:-webkit-slider-thumb\\]\\:h-full::-webkit-slider-thumb{height:100%;}')
    expect(css).toContain('.\\[\\&\\:\\:-moz-range-track\\]\\:h-full::-moz-range-track{height:100%;}')
    expect(css).toContain('.\\[\\&\\:-moz-focusring\\]\\:h-full:-moz-focusring{height:100%;}')
    expect(css).toContain('.\\[\\&\\:\\:-ms-expand\\]\\:h-full::-ms-expand{height:100%;}')

    // Shortcuts expanding to vendor-prefixed pseudo selectors also stay unmerged
    const { css: shortcutCss } = await uno.generate('range-track', { preflights: false })
    expect(shortcutCss).toContain('.range-track::-webkit-slider-runnable-track{height:100%;}')
    expect(shortcutCss).toContain('.range-track::-moz-range-track{height:100%;}')
    expect(shortcutCss).not.toContain('::-moz-range-track,\n')
    expect(shortcutCss).not.toContain('::-webkit-slider-runnable-track,\n')
  })

  it('still merges selectors when vendor-like text only appears escaped or inside quoted attribute values', async () => {
    const uno = await createGenerator({
      rules: [
        [
          'foo',
          { color: 'red' },
        ],
        [
          'bar',
          { color: 'red' },
        ],
      ],
      variants: [
        (matcher) => {
          if (matcher.startsWith('attr:')) {
            return {
              matcher: matcher.slice(5),
              selector: s => `${s}[data-test="::-moz-range-track"]`,
            }
          }
          if (matcher.startsWith('escaped-::-moz-fake:')) {
            return {
              matcher: matcher.slice('escaped-::-moz-fake:'.length),
            }
          }
          return matcher
        },
      ],
    })

    const { css } = await uno.generate('attr:foo attr:bar escaped-::-moz-fake:foo', { preflights: false })
    expect(css.match(/\{color:red;\}/g)).toHaveLength(1)
  })
})
