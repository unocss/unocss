import type { VariantHandler } from '@unocss/core'
import { createGenerator, escapeSelector, symbols } from '@unocss/core'
import presetWind4 from '@unocss/preset-wind4'
import { createRemToPxProcessor } from '@unocss/preset-wind4/utils'
import parserCSS from 'prettier/parser-postcss'
import prettier from 'prettier/standalone'
import { describe, expect, it } from 'vitest'
import { presetWind4Targets } from './assets/preset-wind4-targets'

describe('preset-wind4', () => {
  it.each([
    ['skew-y-6', '--un-skew-y:skewY(6deg)'],
    ['rotate-x-45', '--un-rotate-x:rotateX(45deg)'],
    ['rotate-x-[0.25turn]', '--un-rotate-x:rotateX(0.25turn)'],
    ['skew-y-[0.1rad]', '--un-skew-y:skewY(0.1rad)'],
    ['rotate-z-[100grad]', '--un-rotate-z:rotateZ(100grad)'],
    ['-skew-y-6', '--un-skew-y:skewY(-6deg)'],
    ['-skew-x-12', '--un-skew-x:skewX(-12deg)'],
    ['-skew-6', '--un-skew-x:skewX(-6deg);--un-skew-y:skewY(-6deg)'],
    ['-rotate-x-45', '--un-rotate-x:rotateX(-45deg)'],
    ['-rotate-y-180', '--un-rotate-y:rotateY(-180deg)'],
    ['-rotate-z-90', '--un-rotate-z:rotateZ(-90deg)'],
    ['-skew-x-[10deg]', '--un-skew-x:skewX(-10deg)'],
    ['-rotate-x-[30deg]', '--un-rotate-x:rotateX(-30deg)'],
    ['-skew-y-0.5', '--un-skew-y:skewY(-0.5deg)'],
    ['-rotate-z-1.5deg', '--un-rotate-z:rotateZ(-1.5deg)'],
    ['-skew-x-[-6deg]', '--un-skew-x:skewX(6deg)'],
    ['-rotate-x-[-45deg]', '--un-rotate-x:rotateX(45deg)'],
    ['-transform-skew-x-6', '--un-skew-x:skewX(-6deg)'],
    ['-transform-rotate-y-45', '--un-rotate-y:rotateY(-45deg)'],
  ])('transform utility %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })

    expect(css).toContain(`.${escapeSelector(utility)}{${declaration};transform:var(--un-rotate-x) var(--un-rotate-y) var(--un-rotate-z) var(--un-skew-x) var(--un-skew-y);}`)
  })

  it.each([
    ['hover:-skew-x-6', '--un-skew-x:skewX(-6deg)'],
    ['hover:-rotate-x-[30deg]', '--un-rotate-x:rotateX(-30deg)'],
  ])('negative transform with variant %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })

    expect(css).toContain(`.${escapeSelector(utility)}:hover{${declaration};transform:var(--un-rotate-x) var(--un-rotate-y) var(--un-rotate-z) var(--un-skew-x) var(--un-skew-y);}`)
  })

  it('registers rotation and skew defaults for transform-gpu alone', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('transform-gpu', { preflights: false })

    expect(css).toContain('@property --un-rotate-x{syntax:"*";inherits:false;initial-value:rotateX(0);}')
    expect(css).toContain('@property --un-rotate-y{syntax:"*";inherits:false;initial-value:rotateY(0);}')
    expect(css).toContain('@property --un-rotate-z{syntax:"*";inherits:false;initial-value:rotateZ(0);}')
    expect(css).toContain('@property --un-skew-x{syntax:"*";inherits:false;initial-value:skewX(0);}')
    expect(css).toContain('@property --un-skew-y{syntax:"*";inherits:false;initial-value:skewY(0);}')
  })

  it.each(['-translate-3d', '-scale-3d'])('%s emits no utility rule', async (utility) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })

    expect(css).not.toContain(escapeSelector(utility))
  })

  it.each([
    ['translate-x-4', 'translate-3d'],
    ['scale-x-50', 'scale-3d'],
  ])('emits %s before %s so the three-axis value wins', async (axis, threeAxis) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(`${threeAxis} ${axis}`, { preflights: false })

    expect(css.indexOf(`.${axis}{`)).toBeGreaterThan(-1)
    expect(css.indexOf(`.${threeAxis}{`)).toBeGreaterThan(css.indexOf(`.${axis}{`))
  })

  it.each([
    ['scroll-ms-4', 'scroll-margin-inline-start'],
    ['scroll-me-4', 'scroll-margin-inline-end'],
    ['scroll-ps-4', 'scroll-padding-inline-start'],
    ['scroll-pe-4', 'scroll-padding-inline-end'],
    ['scroll-mis-4', 'scroll-margin-inline-start'],
    ['scroll-m-is-4', 'scroll-margin-inline-start'],
    ['scroll-mbs-4', 'scroll-margin-block-start'],
    ['scroll-pbe-4', 'scroll-padding-block-end'],
  ])('logical scroll utility %s', async (utility, property) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })

    expect(css).toContain(`.${escapeSelector(utility)}{${property}:calc(var(--spacing) * 4);}`)
  })

  it.each([
    '"rotateX(10deg)"',
    '"skewY(6deg)"',
    '"hue-rotate(90deg)"',
  ])('preserves string literals containing %s when negating a rule', async (content) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
      rules: [
        [
          'shift-label',
          { 'margin-left': '1rem', content },
        ],
      ],
    })
    const { css } = await uno.generate('-shift-label', { preflights: false })

    expect(css).toContain(`.-shift-label{margin-left:-1rem;content:${content};}`)
  })

  it.each([
    ['_hue-rotate(30deg)', 'hue-rotate(-30deg)'],
    ['_rotateX(45deg)', 'rotateX(-45deg)'],
    ['_skewY(6deg)', 'skewY(-6deg)'],
  ])('negates %s after leading whitespace', async (value, expected) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const utility = `-[--fx:${value}]`
    const { css } = await uno.generate(utility, { preflights: false })

    expect(css).toContain(`.${escapeSelector(utility)}{--fx:${expected};}`)
  })

  it.each([
    ['bg-position-[center_top_1rem]', 'background-position:center top 1rem'],
    ['bg-position-(--my-bg-position)', 'background-position:var(--my-bg-position)'],
    ['bg-pos-[center_top_1rem]', 'background-position:center top 1rem'],
    ['bg-pos-(--my-bg-position)', 'background-position:var(--my-bg-position)'],
    ['bg-pos-$my-bg-position', 'background-position:var(--my-bg-position)'],
    ['bg-position-center', 'background-position:center'],
    ['bg-pos-top-left', 'background-position:top left'],
    ['bg-size-cover', 'background-size:cover'],
    ['bg-size-contain', 'background-size:contain'],
    ['bg-size-auto', 'background-size:auto'],
  ])('background position utility %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })

    expect(css).toContain(`.${escapeSelector(utility)}{${declaration};}`)
  })

  it('targets', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const targets = presetWind4Targets
    const code = targets.join(' ')
    const { css } = await uno.generate(code)

    const unmatched = []
    for (const i of targets) {
      if (!css.includes(escapeSelector(i)))
        unmatched.push(i)
    }

    await expect(`${css}\n`).toMatchFileSnapshot('./assets/output/preset-wind4-targets.css')

    // The following is a list of safe differences, the expected behavior of `preset-wind4` is inconsistent with `preset-wind3`.
    expect(unmatched).toMatchInlineSnapshot(`
      [
        "outline-size-none",
        "outline-color-red-1",
        "outline-blue-2",
        "border-size-none",
        "border-red2",
        "color-blue-gray",
        "color-blue-gray-400",
        "color-bluegray",
        "color-bluegray-400",
        "color-blue-gray-400/10",
        "color-blue-gray/10",
        "color-bluegray-400/10",
        "color-bluegray/10",
        "text-red2",
        "ring-red2",
        "ring-red2/5",
        "ring-width-px",
        "ring-size-px",
        "ring-offset-red2",
        "ring-offset-red2/5",
        "decoration-size-none",
        "decoration-offset-none",
        "basis-none",
        "gap-none",
        "inset-none",
        "ring-none",
        "ring-offset-none",
        "ring-offset-green5",
        "shadow-inset",
        "p-ie-none",
        "m-inline-none",
        "pxy",
        "p-xy",
        "mxy",
        "m-xy",
        "-m-md",
        "m--md",
        "m-md",
        "stroke-size-none",
        "stroke-offset-none",
        "preserve-3d",
        "preserve-flat",
        "indent-1/2",
        "indent-lg",
        "-mt-safe",
        "-!mb-safe",
        "!-ms-safe",
        "placeholder-color-red-1",
        "hover:not-first:checked:bg-true-gray/10",
        "hover:is-first:checked:bg-true-gray/10",
        "group-aria-focus:p-4",
        "parent-aria-hover:text-center",
        "group-aria-hover:font-10",
        "group-aria-hover/label:font-15",
        "@container-inline-size",
        "@container/label-inline-size",
        "@container-size",
        "@container/label-size",
        "divide-block-4",
        "divide-inline-4",
        "divide-inline-reverse",
        "divide-x-none",
        "divide-inline-none",
        "line-clamp-unset",
        "scroll-m-none",
        "scroll-p-inline-none",
        "space-y-none",
        "space-inline-2",
        "space-block-4",
        "space-block-none",
        "space-inline-reverse",
        "space-inline-$space",
        "border-spacing-none",
        "divide-inline-$variable",
        "uno-layer-_pre:contrast-less:bg-gray-3",
        "mask-tb",
      ]
    `)
  })

  it('wind4 reset style', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4(),
      ],
    })

    const { css } = await uno.generate('')
    await expect(css).toMatchFileSnapshot('./assets/output/preset-wind4-reset.css')
  })

  it('blend mode global keywords', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate('bg-blend-inherit bg-blend-unset mix-blend-revert mix-blend-unset', { preflights: false })

    expect(css).toContain('background-blend-mode:inherit')
    expect(css).toContain('background-blend-mode:unset')
    expect(css).toContain('mix-blend-mode:revert')
    expect(css).toContain('mix-blend-mode:unset')
  })

  it('sorts max-width container queries before min-width ones, with theme keys largest first', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate('@lg:flex @sm:flex @max-sm:flex @min-md:flex @max-lg:flex @max-[500px]:flex', { preflights: false })

    const blocks = [
      '@container (width < 32rem){',
      '@container (width < 24rem){',
      '@container (width < 500px){',
      '@container (width >= 24rem){',
      '@container (width >= 28rem){',
      '@container (width >= 32rem){',
    ].map(block => css.indexOf(block))
    expect(blocks).not.toContain(-1)
    expect(blocks).toEqual([...blocks].sort((a, b) => a - b))
  })

  it('keeps the emitted order when variablePrefix changes', async () => {
    const tokens = [
      'ring-2',
      'shadow',
      'bg-red-500',
      'bg-opacity-45',
      'ring-1',
      'shadow-lg',
      'bg-opacity-20',
      'p-2',
      'translate-x-1',
      'border-2',
      'border-red-500',
    ]
    const generate = async (options: Parameters<typeof presetWind4>[0]) => {
      const uno = await createGenerator({
        presets: [
          presetWind4(options),
        ],
      })
      return (await uno.generate(tokens, { preflights: false })).css
    }

    const base = await generate({})
    // renaming the variables must not move anything: the order is decided from the declarations
    expect((await generate({ variablePrefix: 'x-' })).replace(/--x-/g, '--un-')).toBe(base)

    // an empty prefix turns `--un-bg-opacity` into `--bg-opacity`, which collides with references to
    // unprefixed theme variables (`var(--spacing)`), so compare the emitted rule order instead
    const selectors = (css: string) => [
      ...css.matchAll(/^\.[^{]+\{/gm),
    ].map(m => m[0])
    expect(selectors(await generate({ variablePrefix: '' }))).toEqual(selectors(base))
  })

  it('anchors a custom rule to a property of the wind4 order', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      // declares a margin, asks to be emitted where `box-shadow` is
      rules: [
        [
          /^my-shadow$/,
          () => ({ margin: '1px', [symbols.sort]: 'box-shadow' }),
        ],
      ],
    })

    const { css } = await uno.generate(['my-shadow', 'mt-1', 'p-2'], { preflights: false })
    const [mt, p, mine] = ['.mt-1{', '.p-2{', '.my-shadow{'].map(s => css.indexOf(s))
    expect(mine).toBeGreaterThan(-1)
    // the anchor takes it out of the margin group: both `mt-1` and `p-2` come before it
    expect(mt).toBeLessThan(mine)
    expect(p).toBeLessThan(mine)
  })

  it('keeps max-[...] as a media query when container queries are matched first', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate('max-[500px]:flex hover:max-[500px]:flex', { preflights: false })

    expect(css).toContain('@media (max-width: 500px){')
    expect(css).toContain(`.${escapeSelector('hover:max-[500px]:flex')}:hover{display:flex;}`)
    expect(css).not.toContain('@container')
  })

  it('scrollbar gutter utilities', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate('scrollbar-gutter-auto scrollbar-gutter-stable scrollbar-gutter-both md:scrollbar-gutter-stable', { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .scrollbar-gutter-auto{scrollbar-gutter:auto;}
      .scrollbar-gutter-both{scrollbar-gutter:stable both-edges;}
      .scrollbar-gutter-stable{scrollbar-gutter:stable;}
      @media (min-width: 48rem){
      .md\\:scrollbar-gutter-stable{scrollbar-gutter:stable;}
      }"
    `)
  })

  it('scrollbar width and color utilities', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false },
        }),
      ],
    })

    const { css } = await uno.generate('scrollbar-thin scrollbar-none scrollbar-thumb-current scrollbar-track-[#0088cc]')

    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))){*, ::before, ::after, ::backdrop{--un-scrollbar-thumb:#0000;--un-scrollbar-track:#0000;--un-scrollbar-track-opacity:100%;}}
      @property --un-scrollbar-thumb{syntax:"<color>";inherits:false;initial-value:#0000;}
      @property --un-scrollbar-track{syntax:"<color>";inherits:false;initial-value:#0000;}
      @property --un-scrollbar-track-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      /* layer: default */
      .scrollbar-none{scrollbar-width:none;}
      .scrollbar-thin{scrollbar-width:thin;}
      .scrollbar-thumb-current{--un-scrollbar-thumb:currentColor;scrollbar-color:var(--un-scrollbar-thumb) var(--un-scrollbar-track);}
      .scrollbar-track-\\[\\#0088cc\\]{--un-scrollbar-track:color-mix(in oklab, #0088cc var(--un-scrollbar-track-opacity), transparent);scrollbar-color:var(--un-scrollbar-thumb) var(--un-scrollbar-track);}"
    `)
  })

  it('scrollbar size utilities', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false },
        }),
      ],
    })

    const { css } = await uno.generate('scrollbar-w-2px scrollbar-w-4 scrollbar-h-[3rem] scrollbar-radius-sm scrollbar-radius-full scrollbar-thumb-radius-4px scrollbar-track-radius-$my-radius md:scrollbar-w-4')

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .scrollbar-h-\\[3rem\\]::-webkit-scrollbar{height:3rem;}
      .scrollbar-w-2px::-webkit-scrollbar{width:2px;}
      .scrollbar-w-4::-webkit-scrollbar{width:calc(var(--spacing) * 4);}
      .scrollbar-radius-full::-webkit-scrollbar-thumb{border-radius:calc(infinity * 1px);}
      .scrollbar-radius-full::-webkit-scrollbar-track{border-radius:calc(infinity * 1px);}
      .scrollbar-radius-sm::-webkit-scrollbar-thumb{border-radius:var(--radius-sm);}
      .scrollbar-radius-sm::-webkit-scrollbar-track{border-radius:var(--radius-sm);}
      .scrollbar-thumb-radius-4px::-webkit-scrollbar-thumb{border-radius:4px;}
      .scrollbar-track-radius-\\$my-radius::-webkit-scrollbar-track{border-radius:var(--my-radius);}
      @media (min-width: 48rem){
      .md\\:scrollbar-w-4::-webkit-scrollbar{width:calc(var(--spacing) * 4);}
      }"
    `)
  })

  it('scrollbar size utilities compose with variants and shortcuts', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false },
        }),
      ],
      shortcuts: { 'scrollbar-rounded': 'scrollbar-w-4 scrollbar-radius-sm' },
    })

    const { css } = await uno.generate([
      'hover:scrollbar-w-4',
      'focus:scrollbar-radius-sm',
      'children:scrollbar-w-4',
      '[&>div]:scrollbar-thumb-radius-4px',
      'scrollbar-w-4!',
      'hover:scrollbar-rounded',
    ], { preflights: false })

    expect(css).toContain('.hover\\:scrollbar-w-4:hover::-webkit-scrollbar{width:calc(var(--spacing) * 4);}')
    expect(css).toContain('.focus\\:scrollbar-radius-sm:focus::-webkit-scrollbar-thumb{border-radius:var(--radius-sm);}')
    expect(css).toContain('.focus\\:scrollbar-radius-sm:focus::-webkit-scrollbar-track{border-radius:var(--radius-sm);}')
    expect(css).toContain('.children\\:scrollbar-w-4>*::-webkit-scrollbar{width:calc(var(--spacing) * 4);}')
    expect(css).toContain('.\\[\\&\\>div\\]\\:scrollbar-thumb-radius-4px>div::-webkit-scrollbar-thumb{border-radius:4px;}')
    expect(css).toContain('.scrollbar-w-4\\!::-webkit-scrollbar{width:calc(var(--spacing) * 4) !important;}')
    expect(css).toContain('.hover\\:scrollbar-rounded:hover::-webkit-scrollbar{width:calc(var(--spacing) * 4);}')
    expect(css).toContain('.hover\\:scrollbar-rounded:hover::-webkit-scrollbar-thumb{border-radius:var(--radius-sm);}')
    expect(css).toContain('.hover\\:scrollbar-rounded:hover::-webkit-scrollbar-track{border-radius:var(--radius-sm);}')
  })

  it('fully theme prefight', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: {
            theme: true,
            reset: false,
          },
        }),
      ],
    })

    const { css } = await uno.generate('')
    await expect(css).toMatchFileSnapshot('./assets/output/preset-wind4-theme.css')
  })

  it('custom theme values with variable', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      theme: {
        colors: {
          // foo: 'var(--colors-bar)',
          // bar: 'var(--colors-baz-bcd, #000)',
          // baz: {
          //   bcd: 'var(--colors-test, #fff)',
          // },
          // ^^^ don't do this

          // issue #4994: Chaining CSS variables within a theme is strongly discouraged,
          // as it can cause browsers to fail to resolve variables to the correct values promptly during evaluation (or recalculation).
          // Furthermore, Uno does not perform in-depth analysis of the source of these references.
          primary: `var(--custom-css-variable, #123456)`,
          secondary: `calc(var(--another-css-variable, 10%) + 5%)`,
        },
      },
    })

    const { css } = await uno.generate('c-primary c-primary/50 c-secondary')
    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))){*, ::before, ::after, ::backdrop{--un-text-opacity:100%;}}
      @property --un-text-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      /* layer: default */
      .c-primary{color:color-mix(in srgb, var(--custom-css-variable, #123456) var(--un-text-opacity), transparent) /* var(--custom-css-variable, #123456) */;}
      .c-primary\\/50{color:color-mix(in srgb, var(--custom-css-variable, #123456) 50%, transparent) /* var(--custom-css-variable, #123456) */;}
      .c-secondary{color:color-mix(in srgb, calc(var(--another-css-variable, 10%) + 5%) var(--un-text-opacity), transparent) /* calc(var(--another-css-variable, 10%) + 5%) */;}"
    `)
  })

  it('custom theme vars', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: {
            reset: false,
            theme: {
              process: [
                (entry) => {
                  const [key] = entry
                  if (key.includes('colors')) {
                    entry[0] = key.replace('colors', 'ui')
                  }
                },
                createRemToPxProcessor(),
              ],
            },
          },
        }),
      ],
    })

    const { getLayer } = await uno.generate('c-red mr-4')
    const css = getLayer('theme')

    expect(css).toMatchInlineSnapshot(`
      "/* layer: theme */
      :root, :host {
      --ui-red-DEFAULT: oklch(70.4% 0.191 22.216);
      --spacing: 4px;
      }"
    `)
  })

  // the `@supports` block repeats the rule with a better colour function, so it has to be emitted
  // after it: a block position a variant could move would let the fallback win in the browsers that
  // support the enhancement
  it('emits the colour fallback after the rule it enhances', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
      mergeSelectors: false,
    })
    const { css } = await uno.generate(['text-red-500', 'p-4', 'hover:m-2'], { preflights: false })

    expect(css.indexOf('.text-red-500{')).toBeLessThan(css.indexOf('@supports (color: color-mix'))
  })

  // https://github.com/unocss/unocss/issues/5370
  // Arbitrary var() values are complete colors and must not be wrapped in
  // color-mix(). This matches preset-mini/preset-wind3 and Tailwind v4, where
  // bg-[var(--x)] emits background-color: var(--x).
  it('arbitrary css variables are not wrapped in color-mix', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate([
      'bg-[var(--h-btn-bg,color-mix(in_oklab,var(--h-info)_100%,transparent))]',
      'bg-[var(--some-var)]',
      'text-[var(--some-var)]',
      'bg-[var(--some-var)]/50',
    ].join(' '), { preflights: false })

    expect(css).toContain('background-color:var(--h-btn-bg,color-mix(in oklab,var(--h-info) 100%,transparent));')
    expect(css).toContain('background-color:var(--some-var);')
    expect(css).toContain('color:var(--some-var);')
    expect(css).not.toContain('color-mix(in oklab, var(--h-btn-bg')
    // an opacity modifier still has to use color-mix()
    expect(css).toContain('background-color:color-mix(in oklab, var(--some-var) 50%, transparent)')
  })

  // https://github.com/unocss/unocss/issues/5597
  // `---name` after an operand is a minus sign followed by `--name`.
  it('reads a variable that follows a minus sign inside arbitrary calc()', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate([
      'max-w-[calc(100%---spacing(50))]',
      'w-[calc(2rem---spacing(2))]',
      'w-[calc(var(--a)---b)]',
      'w-[---foo]',
      'w-[calc(100%-(---x))]',
    ].join(' '), { preflights: false })

    expect(css).toContain('max-width:calc(100% - calc(var(--spacing) * 50));')
    expect(css).toContain('width:calc(2rem - calc(var(--spacing) * 2));')
    expect(css).toContain('width:calc(var(--a) - var(--b));')
    // a custom property whose own name starts with a dash is unchanged
    expect(css).toContain('width:var(---foo);')
    expect(css).toContain('width:calc(100% - (var(---x)));')
  })

  it('emits the tracking variable for standalone word-spacing-wide', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })

    const { getLayer } = await uno.generate('word-spacing-wide')

    expect(getLayer('theme')).toContain('--tracking-wide: 0.025em;')
  })

  // Passing a var() through must not drop the on-demand theme dependency,
  // otherwise the utility references --colors-* while nothing defines it.
  it('keeps the theme dependency for arbitrary css variable colors', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4(),
      ],
      theme: {
        colors: {
          brand: { 500: '#123456' },
        },
      },
    })

    const { css } = await uno.generate('bg-[var(--colors-brand-500)] bg-$colors-brand-500', { preflights: true })

    expect(css).toContain('--colors-brand-500: #123456;')
    expect(css).toContain('background-color:var(--colors-brand-500);')
  })

  it('orders arbitrary breakpoints by value among named breakpoints', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const candidates = [
      'min-[1000px]:p-8',
      'max-[500px]:m-1',
      'min-[60rem]:p-2',
      'max-md:m-3',
      'md:p-1',
      'min-[500px]:p-4',
      'max-[60rem]:m-2',
    ]
    for (const input of [
      candidates,
      [...candidates].reverse(),
    ]) {
      const { css } = await uno.generate(input, { preflights: false })
      const order = candidates
        .map(candidate => ({
          candidate,
          index: css.indexOf(`.${escapeSelector(candidate)}`),
        }))
        .sort((a, b) => a.index - b.index)
        .map(item => item.candidate)
      expect(order).toEqual([
        'max-[60rem]:m-2',
        'max-md:m-3',
        'max-[500px]:m-1',
        'min-[500px]:p-4',
        'md:p-1',
        'min-[60rem]:p-2',
        'min-[1000px]:p-8',
      ])
    }
  })

  it('keeps the named breakpoint order for nested arbitrary breakpoints without a length', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const candidates = [
      'md:min-[50vw]:p-1',
      'lg:p-2',
      'md:p-3',
      'sm:p-4',
    ]
    const { css } = await uno.generate(candidates, { preflights: false })
    const order = candidates
      .map(candidate => ({
        candidate,
        index: css.indexOf(`.${escapeSelector(candidate)}`),
      }))
      .sort((a, b) => a.index - b.index)
      .map(item => item.candidate)
    expect(order).toEqual([
      'sm:p-4',
      'md:p-3',
      'md:min-[50vw]:p-1',
      'lg:p-2',
    ])
  })

  it('uses each trailing named color in comma-separated arbitrary shadows as its color fallback', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate([
      'shadow-[0_0_3px_black,0_0_5px_red]',
      'shadow-[inset_0_0_3px_black,0_0_5px_red]',
      'text-shadow-[0_0_3px_black,0_0_5px_red]',
      'drop-shadow-[0_0_3px_black,0_0_5px_red]',
      'shadow-[0_0_3px_blue,_0_0_5px_green]',
    ], { preflights: false })

    expect(css).toContain('--un-shadow:0 0 3px var(--un-shadow-color, black),0 0 5px var(--un-shadow-color, red);')
    expect(css).toContain('--un-shadow:inset 0 0 3px var(--un-shadow-color, black),0 0 5px var(--un-shadow-color, red);')
    expect(css).toContain('--un-text-shadow:0 0 3px var(--un-text-shadow-color, black),0 0 5px var(--un-text-shadow-color, red);')
    expect(css).toContain('--un-drop-shadow:drop-shadow(0 0 3px var(--un-drop-shadow-color, black)) drop-shadow(0 0 5px var(--un-drop-shadow-color, red));')
    expect(css).toContain('--un-shadow:0 0 3px var(--un-shadow-color, blue),0 0 5px var(--un-shadow-color, green);')
  })

  it('uses a trailing named color in arbitrary shadows as the color fallback', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate([
      'shadow-[0_0_3px_black]',
      'shadow-[inset_0_0_3px_black]',
      'shadow-[0_0_3px_currentColor]',
      'shadow-[0_0_3px_#fff]',
      'text-shadow-[0_0_3px_black]',
      'drop-shadow-[1px_2px_3px_black]',
    ], { preflights: false })

    expect(css).toContain('--un-shadow:0 0 3px var(--un-shadow-color, black);')
    expect(css).toContain('--un-shadow:inset 0 0 3px var(--un-shadow-color, black);')
    expect(css).toContain('--un-shadow:0 0 3px var(--un-shadow-color, currentColor);')
    expect(css).toContain('--un-shadow:0 0 3px var(--un-shadow-color, rgb(255 255 255));')
    expect(css).toContain('--un-text-shadow:0 0 3px var(--un-text-shadow-color, black);')
    expect(css).toContain('--un-drop-shadow:drop-shadow(1px 2px 3px var(--un-drop-shadow-color, black));')
  })

  it('unit resolve rem to px', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: {
            reset: false,
            theme: {
              process: createRemToPxProcessor(),
            },
          },
        }),
      ],
      postprocess: [
        createRemToPxProcessor(),
      ],
    })
    const { css } = await uno.generate('p-4 m-5rem')
    expect(css).toMatchInlineSnapshot(`
      "/* layer: theme */
      :root, :host {
      --spacing: 4px;
      }
      /* layer: default */
      .m-5rem{margin:80px;}
      .p-4{padding:calc(var(--spacing) * 4);}"
    `)
  })

  it('smarter theme parser', async () => {
    const uno = await createGenerator({
      envMode: 'dev',
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      theme: {
        colors: {
          'foo-bar': '#fff', // highest priority
          'foo': {
            '100': {
              bar: '#000',
            },
            'bar': '#0f0',
            'baz-qux': '#f00',
            'primary-1': {
              DEFAULT: 'red',
            },
            'primary-2': 'red',
            'primary-3': {
              'kebab-value': 'red',
            },
            'primary': {
              veryCool: {
                'kebab-value': {
                  test: 'red',
                },
              },
            },
          },
          'baz1': {
            DEFAULT: '#000',
            qux1: '#fff',
          },
          'qux': {
            2: '#000',
          },
          'quxx_1': '#000',
          'a2b': '#000',
        },
      },
    })

    const templates = [
      'text-foo-bar',
      'text-foo-100-bar',
      'text-foo-baz-qux',
      'text-foo-primary-1',
      'text-foo-primary-2',
      'text-foo-primary-3-kebab-value',
      'text-foo-primary-veryCool-kebab-value-test',
      'text-red',
      'text-baz1',
      'text-baz1-qux1',
      'text-qux2',
      'text-quxx_1',
      'text-a2b',
    ]

    const { css } = await uno.generate(templates)
    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))){*, ::before, ::after, ::backdrop{--un-text-opacity:100%;}}
      @property --un-text-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      /* layer: theme */
      :root, :host {
      --colors-a2b: #000;
      --colors-baz1-DEFAULT: #000;
      --colors-baz1-qux1: #fff;
      --colors-foo-100-bar: #000;
      --colors-foo-bar: #fff;
      --colors-foo-baz-qux: #f00;
      --colors-foo-primary-1-DEFAULT: red;
      --colors-foo-primary-2: red;
      --colors-foo-primary-3-kebab-value: red;
      --colors-foo-primary-veryCool-kebab-value-test: red;
      --colors-qux-2: #000;
      --colors-quxx_1: #000;
      --colors-red-DEFAULT: oklch(70.4% 0.191 22.216);
      }
      /* layer: default */
      .text-a2b{color:color-mix(in srgb, var(--colors-a2b) var(--un-text-opacity), transparent) /* #000 */;}
      .text-baz1{color:color-mix(in srgb, var(--colors-baz1-DEFAULT) var(--un-text-opacity), transparent) /* #000 */;}
      .text-baz1-qux1{color:color-mix(in srgb, var(--colors-baz1-qux1) var(--un-text-opacity), transparent) /* #fff */;}
      .text-foo-100-bar{color:color-mix(in srgb, var(--colors-foo-100-bar) var(--un-text-opacity), transparent) /* #000 */;}
      .text-foo-bar{color:color-mix(in srgb, var(--colors-foo-bar) var(--un-text-opacity), transparent) /* #fff */;}
      .text-foo-baz-qux{color:color-mix(in srgb, var(--colors-foo-baz-qux) var(--un-text-opacity), transparent) /* #f00 */;}
      .text-foo-primary-1{color:color-mix(in srgb, var(--colors-foo-primary-1-DEFAULT) var(--un-text-opacity), transparent) /* red */;}
      .text-foo-primary-2{color:color-mix(in srgb, var(--colors-foo-primary-2) var(--un-text-opacity), transparent) /* red */;}
      .text-foo-primary-3-kebab-value{color:color-mix(in srgb, var(--colors-foo-primary-3-kebab-value) var(--un-text-opacity), transparent) /* red */;}
      .text-foo-primary-veryCool-kebab-value-test{color:color-mix(in srgb, var(--colors-foo-primary-veryCool-kebab-value-test) var(--un-text-opacity), transparent) /* red */;}
      .text-qux2{color:color-mix(in srgb, var(--colors-qux-2) var(--un-text-opacity), transparent) /* #000 */;}
      .text-quxx_1{color:color-mix(in srgb, var(--colors-quxx_1) var(--un-text-opacity), transparent) /* #000 */;}
      .text-red{color:color-mix(in srgb, var(--colors-red-DEFAULT) var(--un-text-opacity), transparent) /* oklch(70.4% 0.191 22.216) */;}
      @supports (color: color-mix(in lab, red, red)){
      .text-a2b{color:color-mix(in oklab, var(--colors-a2b) var(--un-text-opacity), transparent) /* #000 */;}
      .text-baz1{color:color-mix(in oklab, var(--colors-baz1-DEFAULT) var(--un-text-opacity), transparent) /* #000 */;}
      .text-baz1-qux1{color:color-mix(in oklab, var(--colors-baz1-qux1) var(--un-text-opacity), transparent) /* #fff */;}
      .text-foo-100-bar{color:color-mix(in oklab, var(--colors-foo-100-bar) var(--un-text-opacity), transparent) /* #000 */;}
      .text-foo-bar{color:color-mix(in oklab, var(--colors-foo-bar) var(--un-text-opacity), transparent) /* #fff */;}
      .text-foo-baz-qux{color:color-mix(in oklab, var(--colors-foo-baz-qux) var(--un-text-opacity), transparent) /* #f00 */;}
      .text-foo-primary-1{color:color-mix(in oklab, var(--colors-foo-primary-1-DEFAULT) var(--un-text-opacity), transparent) /* red */;}
      .text-foo-primary-2{color:color-mix(in oklab, var(--colors-foo-primary-2) var(--un-text-opacity), transparent) /* red */;}
      .text-foo-primary-3-kebab-value{color:color-mix(in oklab, var(--colors-foo-primary-3-kebab-value) var(--un-text-opacity), transparent) /* red */;}
      .text-foo-primary-veryCool-kebab-value-test{color:color-mix(in oklab, var(--colors-foo-primary-veryCool-kebab-value-test) var(--un-text-opacity), transparent) /* red */;}
      .text-qux2{color:color-mix(in oklab, var(--colors-qux-2) var(--un-text-opacity), transparent) /* #000 */;}
      .text-quxx_1{color:color-mix(in oklab, var(--colors-quxx_1) var(--un-text-opacity), transparent) /* #000 */;}
      .text-red{color:color-mix(in oklab, var(--colors-red-DEFAULT) var(--un-text-opacity), transparent) /* oklch(70.4% 0.191 22.216) */;}
      }"
    `)
  })

  it('theme safelist', async () => {
    const uno = await createGenerator<object>({
      envMode: 'dev',
      theme: {
        custom: {
          foo: 'var(--custom-bar)',
          bar: 'var(--custom-baz-DEFAULT, inherit)',
          baz: {
            DEFAULT: 'inherit',
          },
        },
      },
      presets: [
        presetWind4({
          preflights: {
            reset: false,
          },
        }),
      ],
      safelist: [
        'spacing',
        'colors:red-100',
        'breakpoint:sm',
        ({ theme }) => {
          if ('custom' in theme) {
            return [
              'custom:foo',
            ]
          }
          return []
        },
      ],
    })

    const { getLayer } = await uno.generate('')
    const css = getLayer('theme')
    expect(css).toMatchInlineSnapshot(`
      "/* layer: theme */
      :root, :host {
      --breakpoint-sm: 40rem;
      --colors-red-100: oklch(93.6% 0.032 17.717);
      --custom-bar: var(--custom-baz-DEFAULT, inherit);
      --custom-baz-DEFAULT: inherit;
      --custom-foo: var(--custom-bar);
      --spacing: 0.25rem;
      }"
    `)
  })

  it('nested pseudo selectors', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate([
      'peer-data-[variant=inset]:peer-data-[state=collapsed]:b-1',
      'peer-aria-checked:has-aria-[level=3]:b-2',
      'has-aria-[hidden=false]:in-data-[state=collapsed]:b-3',
      'md:has-aria-[hidden=false]:peer-data-[dialog=open]:group-data-[vv=w]/accordion:b-4',
    ])

    const prettified = await prettier.format(css, {
      parser: 'css',
      plugins: [parserCSS],
    })

    expect(prettified).toMatchInlineSnapshot(`
      "/* layer: default */
      .peer-data-\\[variant\\=inset\\]\\:peer-data-\\[state\\=collapsed\\]\\:b-1 {
        &:is(:where(.peer)[data-variant="inset"] ~ *) {
          &:is(:where(.peer)[data-state="collapsed"] ~ *) {
            border-width: 1px;
          }
        }
      }
      .has-aria-\\[hidden\\=false\\]\\:in-data-\\[state\\=collapsed\\]\\:b-3 {
        &:has(*[aria-hidden="false"]) {
          :where(*[data-state="collapsed"]) & {
            border-width: 3px;
          }
        }
      }
      .peer-aria-checked\\:has-aria-\\[level\\=3\\]\\:b-2 {
        &:is(:where(.peer)[aria-checked="true"] ~ *) {
          &:has(*[aria-level="3"]) {
            border-width: 2px;
          }
        }
      }
      @media (min-width: 48rem) {
        .md\\:has-aria-\\[hidden\\=false\\]\\:peer-data-\\[dialog\\=open\\]\\:group-data-\\[vv\\=w\\]\\/accordion\\:b-4 {
          &:has(*[aria-hidden="false"]) {
            &:is(:where(.peer)[data-dialog="open"] ~ *) {
              &:is(:where(.group\\/accordion)[data-vv="w"] *) {
                border-width: 4px;
              }
            }
          }
        }
      }
      "
    `)
  })

  it('wraps the child selector in :is() like Tailwind', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      mergeSelectors: false,
    })

    const { css } = await uno.generate([
      '*:p-2',
      '**:p-2',
      '*:hover:p-2',
      '*:peer-focus:p-2',
      '*:*:p-2',
    ], { preflights: false })

    // the class and its child selector are one unit, as Tailwind writes them ...
    expect(css).toContain(':is(.\\*\\:p-2 > *){')
    expect(css).toContain(':is(.\\*\\*\\:p-2 *){')
    // ... so a variant that follows attaches to the child the unit selected ...
    expect(css).toContain(':is(.\\*\\:hover\\:p-2 > *):hover{')
    // ... and a sibling condition is bound to that child, not to the utility element
    expect(css).toContain('.peer:focus~:is(.\\*\\:peer-focus\\:p-2 > *){')
    // the same variant may repeat, as Tailwind allows: `*:*:` is a grandchild
    expect(css).toContain(':is(:is(.\\*\\:\\*\\:p-2 > *) > *){')
  })

  // https://github.com/unocss/unocss/issues/5043
  // https://github.com/unocss/unocss/issues/4726
  // https://github.com/unocss/unocss/issues/4962
  it('applies stacked variants left to right like Tailwind v4', async () => {
    const uno = await createGenerator({
      mergeSelectors: false,
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      rules: [
        // a rule cloning the handlers of its variants
        [
          /^copied$/,
          () => ({
            padding: '1px',
            [symbols.variants]: (variants: VariantHandler[]) => variants.map(v => ({ ...v })),
          }),
        ],
        // a rule providing the order of its parent
        [
          /^gridp$/,
          () => ({
            padding: '20px',
            [symbols.parent]: ['@supports (display: grid)', -1],
          }),
        ],
        // a rule providing the same order as the `md` breakpoint
        [
          /^gridp2$/,
          () => ({
            padding: '20px',
            [symbols.parent]: ['@supports (display: grid)', 3002],
          }),
        ],
        // a rule replacing the handlers of its variants
        [
          /^custom$/,
          () => ({
            color: 'red',
            [symbols.variants]: () => [
              {
                selector: () => '.target',
              },
            ],
          }),
        ],
        // a rule appending a handler
        [
          /^icon$/,
          () => ({
            color: 'red',
            [symbols.variants]: (variants: VariantHandler[]) => [
              ...variants,
              {
                selector: (s: string) => `${s} > .icon`,
              },
            ],
          }),
        ],
        // a rule appending a modified copy of a handler
        [
          /^micon$/,
          () => ({
            color: 'red',
            [symbols.variants]: (variants: VariantHandler[]) => [
              ...variants,
              {
                ...variants[0],
                handle: undefined,
                selector: (s: string) => `${s} > .icon`,
              },
            ],
          }),
        ],
        // a rule appending a copy of a handler with a property removed
        [
          /^dicon$/,
          () => ({
            color: 'red',
            [symbols.variants]: (variants: VariantHandler[]) => {
              const { handle: _, ...rest } = variants[0]
              return [
                ...variants,
                {
                  ...rest,
                  selector: (s: string) => `${s} > .icon`,
                },
              ]
            },
          }),
        ],
      ],
      shortcuts: [
        ['child-pad', '*:p-2'],
        ['fpad', 'group-focus:p-2'],
        ['card', 'group-hover:container'],
        ['copied-pad', '*:copied'],
        ['sc-target', 'hover:custom'],
        ['plain', 'icon'],
        ['strong', '!icon'],
        ['sc-micon', 'focus:micon'],
        ['sc-dicon', 'focus:dicon'],
        ['sc-alias', 'hover:icon'],
        ['red', 'uno-layer-inner:p-2'],
      ],
    })

    const result = await uno.generate([
      '*:last:p-2',
      'last:*:p-2',
      '*:data-[avatar]:rounded-full',
      'data-[avatar]:*:rounded-full',
      '[&>*]:hover:p-2',
      'hover:[&>*]:p-2',
      'dark:group-hover:opacity-50',
      'group-hover:dark:opacity-50',
      'md:starting:opacity-0',
      'md:outline-hidden',
      'md:text-red-500',
      'hover:space-x-4',
      'hover:child-pad',
      'group-hover:fpad',
      'card',
      'hover:copied-pad',
      'focus:sc-target',
      'hover:icon',
      'hover:plain',
      'hover:strong',
      'hover:sc-micon',
      'hover:sc-dicon',
      'sc-alias',
      'uno-layer-outer:red',
      'md:gridp',
      'md:lt-lg:gridp2',
      'p-2',
      '!-rotate-45',
      '-rotate-45!',
      '!outline-hidden',
      '!text-red-500',
      '-m-[theme(spacing.sm)]',
      'sm:p-4',
      'md:lt-lg:p-2',
      'contrast-more:p-2',
      '@dark:contrast-more:p-4',
      'scope-[.foo]:[&>*]:p-2',
    ])

    const { css } = result
    // the written order is the nesting order: leftmost variant is the outermost
    expect(css).toContain(`:is(.${escapeSelector('*:last:p-2')} > *):last-child{`)
    expect(css).toContain(`:is(.${escapeSelector('last:*:p-2')}:last-child > *){`)
    expect(css).toContain(`:is(.${escapeSelector('*:data-[avatar]:rounded-full')} > *)[data-avatar]{`)
    expect(css).toContain(`:is(.${escapeSelector('data-[avatar]:*:rounded-full')}[data-avatar] > *){`)
    expect(css).toContain(`.${escapeSelector('[&>*]:hover:p-2')}>*:hover{`)
    expect(css).toContain(`.${escapeSelector('hover:[&>*]:p-2')}:hover>*{`)
    // the scope placeholder survives the replacement of `&`
    expect(css).toContain(`.foo .${escapeSelector('scope-[.foo]:[&>*]:p-2')}>*{`)
    // prefix variants keep the written ancestor order
    expect(css).toContain(`.dark .group:hover .${escapeSelector('dark:group-hover:opacity-50')}{`)
    expect(css).toContain(`.group:hover .dark .${escapeSelector('group-hover:dark:opacity-50')}{`)
    // at-rules nest in the written order, the parents set by the rules stay outermost
    expect(css).toContain('@media (min-width: 48rem){@starting-style{')
    expect(css).toContain('@media (forced-colors: active){@media (min-width: 48rem){')
    expect(css).toContain('@supports (color: color-mix(in lab, red, red)){@media (min-width: 48rem){')
    // variants of a shortcut wrap the variants of its utilities
    expect(css).toContain(`:is(.${escapeSelector('hover:child-pad')}:hover > *){`)
    expect(css).toContain(`.group:hover:focus .${escapeSelector('group-hover:fpad')}{`)
    // the `container` rule probes the handlers with an empty context
    expect(css).toContain('.group:hover .card{')
    // handlers cloned by a rule keep being the variants of the utility
    expect(css).toContain(`:is(.${escapeSelector('hover:copied-pad')}:hover > *){`)
    // handlers replacing or appended to the ones of the utility are injected by the rule
    expect(css).toContain(`.target:focus{`)
    expect(css).toContain(`.${escapeSelector('hover:icon')}:hover > .icon{`)
    expect(css).toContain(`.${escapeSelector('hover:plain')} > .icon:hover{`)
    expect(css).toContain(`.${escapeSelector('hover:strong')} > .icon:hover{`)
    expect(css).toContain(`.${escapeSelector('hover:sc-micon')} > .icon:hover:focus{`)
    expect(css).toContain(`.${escapeSelector('hover:sc-dicon')} > .icon:hover:focus{`)
    // a shortcut without variants keeps the order of the utility
    expect(css).toContain('.sc-alias:hover > .icon{')
    // the leftmost variant decides the layer
    expect(result.getLayer('outer')).toContain(`.${escapeSelector('uno-layer-outer:red')}{`)
    // the `parentOrder` provided by a rule is a default, the breakpoint decides
    expect(css.indexOf('.p-2{')).toBeLessThan(css.indexOf(`.${escapeSelector('md:gridp')}{`))
    expect(css.indexOf('@media (min-width: 40rem){')).toBeLessThan(css.indexOf(`.${escapeSelector('md:lt-lg:gridp2')}{`))
    // body transforms keep their pipeline: theme() before negative before important
    expect(css).toContain(`.${escapeSelector('!-rotate-45')}{rotate:-45deg !important;}`)
    expect(css).toContain(`.${escapeSelector('-rotate-45!')}{rotate:-45deg !important;}`)
    expect(css).toContain(`.${escapeSelector('-m-[theme(spacing.sm)]')}{margin:-0.875rem;}`)
    expect(css).toContain('outline:2px solid transparent !important')
    expect(css).not.toContain(' !important){')
    // the leftmost breakpoint decides the position of the block: the `md`..`lg` range comes after `sm`
    expect(css.indexOf('@media (min-width: 40rem){')).toBeLessThan(css.indexOf('@media (min-width: 48rem){@media (max-width: calc(64rem - 0.1px)){'))
    // blocks with more conditions come after the ones with fewer, so `@dark:contrast-more:` wins over `contrast-more:`
    expect(css.indexOf(`.${escapeSelector('contrast-more:p-2')}{`)).toBeLessThan(css.indexOf(`.${escapeSelector('@dark:contrast-more:p-4')}{`))

    const prettified = await prettier.format(css, {
      parser: 'css',
      plugins: [parserCSS],
    })

    expect(prettified).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or
        ((-moz-orient: inline) and (not (color: rgb(from red r g b)))) {
        *,
        ::before,
        ::after,
        ::backdrop {
          --un-space-x-reverse: initial;
          --un-text-opacity: 100%;
        }
      }
      @property --un-space-x-reverse {
        syntax: "*";
        inherits: false;
        initial-value: 0;
      }
      @property --un-text-opacity {
        syntax: "<percentage>";
        inherits: false;
        initial-value: 100%;
      }
      /* layer: theme */
      :root,
      :host {
        --colors-red-500: oklch(63.7% 0.237 25.331);
        --spacing: 0.25rem;
      }
      /* layer: shortcuts */
      .group:hover:focus .group-hover\\:fpad {
        padding: calc(var(--spacing) * 2);
      }
      .hover\\:plain > .icon:hover {
        color: red;
      }
      .hover\\:strong > .icon:hover {
        color: red !important;
      }
      .sc-alias:hover > .icon {
        color: red;
      }
      :is(.hover\\:child-pad:hover > *) {
        padding: calc(var(--spacing) * 2);
      }
      :is(.hover\\:copied-pad:hover > *) {
        padding: 1px;
      }
      .target:focus {
        color: red;
      }
      .hover\\:sc-dicon > .icon:hover:focus {
        color: red;
      }
      .hover\\:sc-micon > .icon:hover:focus {
        color: red;
      }
      @media (min-width: 40rem) {
        .group:hover .card {
          max-width: 40rem;
        }
      }
      @media (min-width: 48rem) {
        .group:hover .card {
          max-width: 48rem;
        }
      }
      @media (min-width: 64rem) {
        .group:hover .card {
          max-width: 64rem;
        }
      }
      @media (min-width: 80rem) {
        .group:hover .card {
          max-width: 80rem;
        }
      }
      @media (min-width: 96rem) {
        .group:hover .card {
          max-width: 96rem;
        }
      }
      /* layer: default */
      .-m-\\[theme\\(spacing\\.sm\\)\\] {
        margin: -0.875rem;
      }
      .\\!-rotate-45 {
        rotate: -45deg !important;
      }
      .-rotate-45\\! {
        rotate: -45deg !important;
      }
      .p-2 {
        padding: calc(var(--spacing) * 2);
      }
      .\\!text-red-500 {
        color: color-mix(
          in srgb,
          var(--colors-red-500) var(--un-text-opacity),
          transparent
        ) !important;
      }
      .\\!outline-hidden {
        outline-style: none !important;
      }
      @media (forced-colors: active) {
        .\\!outline-hidden {
          outline: 2px solid transparent !important;
          outline-offset: 2px !important;
        }
      }
      @supports (color: color-mix(in lab, red, red)) {
        .\\!text-red-500 {
          color: color-mix(
            in oklab,
            var(--colors-red-500) var(--un-text-opacity),
            transparent
          ) !important;
        }
      }
      :is(.\\*\\:last\\:p-2 > *):last-child {
        padding: calc(var(--spacing) * 2);
      }
      :is(.last\\:\\*\\:p-2:last-child > *) {
        padding: calc(var(--spacing) * 2);
      }
      :where(.hover\\:space-x-4:hover > :not(:last-child)) {
        --un-space-x-reverse: 0;
        margin-inline-start: calc(
          calc(var(--spacing) * 4) * var(--un-space-x-reverse)
        );
        margin-inline-end: calc(
          calc(var(--spacing) * 4) * calc(1 - var(--un-space-x-reverse))
        );
      }
      .hover\\:icon:hover > .icon {
        color: red;
      }
      :is(.\\*\\:data-\\[avatar\\]\\:rounded-full > *)[data-avatar] {
        border-radius: calc(infinity * 1px);
      }
      :is(.data-\\[avatar\\]\\:\\*\\:rounded-full[data-avatar] > *) {
        border-radius: calc(infinity * 1px);
      }
      @media (prefers-contrast: more) {
        .contrast-more\\:p-2 {
          padding: calc(var(--spacing) * 2);
        }
      }
      @media (min-width: 40rem) {
        .sm\\:p-4 {
          padding: calc(var(--spacing) * 4);
        }
      }
      @media (min-width: 48rem) {
        .md\\:text-red-500 {
          color: color-mix(
            in srgb,
            var(--colors-red-500) var(--un-text-opacity),
            transparent
          );
        }
        .md\\:outline-hidden {
          outline-style: none;
        }
      }
      @media (forced-colors: active) {
        @media (min-width: 48rem) {
          .md\\:outline-hidden {
            outline: 2px solid transparent;
            outline-offset: 2px;
          }
        }
      }
      @supports (color: color-mix(in lab, red, red)) {
        @media (min-width: 48rem) {
          .md\\:text-red-500 {
            color: color-mix(
              in oklab,
              var(--colors-red-500) var(--un-text-opacity),
              transparent
            );
          }
        }
      }
      @supports (display: grid) {
        @media (min-width: 48rem) {
          .md\\:gridp {
            padding: 20px;
          }
        }
      }
      @media (min-width: 48rem) {
        @media (max-width: calc(64rem - 0.1px)) {
          .md\\:lt-lg\\:p-2 {
            padding: calc(var(--spacing) * 2);
          }
        }
      }
      @supports (display: grid) {
        @media (min-width: 48rem) {
          @media (max-width: calc(64rem - 0.1px)) {
            .md\\:lt-lg\\:gridp2 {
              padding: 20px;
            }
          }
        }
      }
      .dark .group:hover .dark\\:group-hover\\:opacity-50 {
        opacity: 50%;
      }
      .group:hover .dark .group-hover\\:dark\\:opacity-50 {
        opacity: 50%;
      }
      @media (prefers-color-scheme: dark) {
        @media (prefers-contrast: more) {
          .\\@dark\\:contrast-more\\:p-4 {
            padding: calc(var(--spacing) * 4);
          }
        }
      }
      @media (min-width: 48rem) {
        @starting-style {
          .md\\:starting\\:opacity-0 {
            opacity: 0%;
          }
        }
      }
      .\\[\\&\\>\\*\\]\\:hover\\:p-2 > *:hover {
        padding: calc(var(--spacing) * 2);
      }
      .hover\\:\\[\\&\\>\\*\\]\\:p-2:hover > * {
        padding: calc(var(--spacing) * 2);
      }
      .foo .scope-\\[\\.foo\\]\\:\\[\\&\\>\\*\\]\\:p-2 > * {
        padding: calc(var(--spacing) * 2);
      }
      /* layer: outer */
      .uno-layer-outer\\:red {
        padding: calc(var(--spacing) * 2);
      }
      "
    `)
  })

  it('negated data variants', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate([
      'not-data-[state=collapsed]:flex',
      'group-not-data-[state=collapsed]/sidebar:flex',
      'peer-not-data-[state=collapsed]/sidebar:flex',
      'group-not-data-[state=open]:b-1',
      'peer-not-data-[state=open]:b-2',
      'has-not-data-[state=open]:b-3',
      'in-not-data-[state=open]:b-4',
      'parent-not-data-[state=open]:b-5',
      'previous-not-data-[state=open]:b-6',
    ])

    const prettified = await prettier.format(css, {
      parser: 'css',
      plugins: [parserCSS],
    })

    expect(prettified).toMatchInlineSnapshot(`
      "/* layer: default */
      .not-data-\\[state\\=collapsed\\]\\:flex:not([data-state="collapsed"]) {
        display: flex;
      }
      .group-not-data-\\[state\\=collapsed\\]\\/sidebar\\:flex {
        &:is(:where(.group\\/sidebar):not([data-state="collapsed"]) *) {
          display: flex;
        }
      }
      .group-not-data-\\[state\\=open\\]\\:b-1 {
        &:is(:where(.group):not([data-state="open"]) *) {
          border-width: 1px;
        }
      }
      .peer-not-data-\\[state\\=collapsed\\]\\/sidebar\\:flex {
        &:is(:where(.peer\\/sidebar):not([data-state="collapsed"]) ~ *) {
          display: flex;
        }
      }
      .peer-not-data-\\[state\\=open\\]\\:b-2 {
        &:is(:where(.peer):not([data-state="open"]) ~ *) {
          border-width: 2px;
        }
      }
      .parent-not-data-\\[state\\=open\\]\\:b-5 {
        :where(*:not([data-state="open"]) > &) {
          border-width: 5px;
        }
      }
      .previous-not-data-\\[state\\=open\\]\\:b-6 {
        :where(*:not([data-state="open"]) + &) {
          border-width: 6px;
        }
      }
      .in-not-data-\\[state\\=open\\]\\:b-4 {
        :where(*:not([data-state="open"])) & {
          border-width: 4px;
        }
      }
      .has-not-data-\\[state\\=open\\]\\:b-3 {
        &:has(*:not([data-state="open"])) {
          border-width: 3px;
        }
      }
      "
    `)
  })

  it('peer variants on space and divide', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate([
      'peer-checked:space-x-8',
      'peer-hover:divide-x-4',
    ])

    const prettified = await prettier.format(css, {
      parser: 'css',
      plugins: [parserCSS],
    })

    expect(prettified).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or
        ((-moz-orient: inline) and (not (color: rgb(from red r g b)))) {
        *,
        ::before,
        ::after,
        ::backdrop {
          --un-border-style: solid;
          --un-divide-x-reverse: initial;
          --un-space-x-reverse: initial;
        }
      }
      @property --un-space-x-reverse {
        syntax: "*";
        inherits: false;
        initial-value: 0;
      }
      @property --un-border-style {
        syntax: "*";
        inherits: false;
        initial-value: solid;
      }
      @property --un-divide-x-reverse {
        syntax: "*";
        inherits: false;
        initial-value: 0;
      }
      /* layer: theme */
      :root,
      :host {
        --spacing: 0.25rem;
      }
      /* layer: default */
      :where(.peer:checked ~ .peer-checked\\:space-x-8 > :not(:last-child)) {
        --un-space-x-reverse: 0;
        margin-inline-start: calc(
          calc(var(--spacing) * 8) * var(--un-space-x-reverse)
        );
        margin-inline-end: calc(
          calc(var(--spacing) * 8) * calc(1 - var(--un-space-x-reverse))
        );
      }
      :where(.peer:hover ~ .peer-hover\\:divide-x-4 > :not(:last-child)) {
        --un-divide-x-reverse: 0;
        border-left-width: calc(4px * var(--un-divide-x-reverse));
        border-left-style: var(--un-border-style);
        border-right-width: calc(4px * calc(1 - var(--un-divide-x-reverse)));
        border-right-style: var(--un-border-style);
      }
      "
    `)
  })

  it('emits space and divide flat, without a specificity of their own', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      mergeSelectors: false,
    })

    const { css } = await uno.generate([
      'divide-neutral-200',
      'dark:divide-neutral-800',
      'dark:peer-checked:space-x-8',
    ], { preflights: false })

    // the utility and its child selector share one `:where()`, as Tailwind emits them, so the rule
    // keeps no specificity of its own ...
    expect(css).toContain(':where(.divide-neutral-200 > :not(:last-child))')
    // ... and a condition its variants added in front of the element keeps outranking the plain rule
    expect(css).toContain('.dark :where(.peer:checked~.dark\\:peer-checked\\:space-x-8 > :not(:last-child))')
    expect(css).toContain('.dark :where(.dark\\:divide-neutral-800 > :not(:last-child))')
    expect(css).not.toContain('.dark .dark\\:divide-neutral-800{')
  })

  it('quotes attribute values that are not identifiers (#5449)', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate([
      'data-[spacing=0]:flex',
      'data-[state=open]:flex',
      'aria-[level=2]:flex',
      'group-data-[spacing=0]:flex',
      'not-data-[spacing=0]:flex',
    ], { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .not-data-\\[spacing\\=0\\]\\:flex:not([data-spacing="0"]){display:flex;}
      .group-data-\\[spacing\\=0\\]\\:flex{
      &:is(:where(.group)[data-spacing="0"] *){display:flex;}
      }
      .aria-\\[level\\=2\\]\\:flex[aria-level="2"],
      .data-\\[spacing\\=0\\]\\:flex[data-spacing="0"],
      .data-\\[state\\=open\\]\\:flex[data-state=open]{display:flex;}"
    `)
  })

  it('basic variable prefix', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          variablePrefix: 'foo-',
          preflights: {
            reset: false,
            theme: false,
            property: true,
          },
        }),
      ],
    })
    const { css } = await uno.generate('bg-white')
    expect(css).toMatchInlineSnapshot(`
    "/* layer: properties */
    @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))){*, ::before, ::after, ::backdrop{--foo-bg-opacity:100%;}}
    @property --foo-bg-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
    /* layer: default */
    .bg-white{background-color:color-mix(in srgb, var(--colors-white) var(--foo-bg-opacity), transparent);}
    @supports (color: color-mix(in lab, red, red)){
    .bg-white{background-color:color-mix(in oklab, var(--colors-white) var(--foo-bg-opacity), transparent);}
    }"
  `)
  })

  it('keeps media parents outside divide and space child selectors', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          dark: 'media',
        }),
      ],
    })

    const { css } = await uno.generate('dark:divide-gray-700 dark:space-y-4', { preflights: false })

    expect(css).toContain('@media (prefers-color-scheme: dark){\n:where(.dark\\:divide-gray-700 > :not(:last-child)){border-color:')
    expect(css).toContain('@media (prefers-color-scheme: dark){\n:where(.dark\\:space-y-4 > :not(:last-child)){--un-space-y-reverse:0;')
    expect(css).not.toContain(':where(@media')
    expect(css).not.toContain('.dark\\:divide-gray-700{@media')
    expect(css).not.toContain('.dark\\:space-y-4{@media')
  })

  it('in-* resolves pseudo-class names against the ancestor', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
    })

    const { css } = await uno.generate('in-focus:block in-odd:block in-open:block in-div:block in-[.card]:block', { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .in-\\[\\.card\\]\\:block{
      :where(*:is(.card)) &{display:block;}
      }
      .in-div\\:block{
      :where(*:is(div)) &{display:block;}
      }
      .in-focus\\:block{
      :where(*:is(:focus)) &{display:block;}
      }
      .in-odd\\:block{
      :where(*:is(:nth-child(odd))) &{display:block;}
      }
      .in-open\\:block{
      :where(*:is(:is([open],:popover-open,:open))) &{display:block;}
      }"
    `)

    const { css: skipped } = await uno.generate('in-before:block in-nth:block', { preflights: false })
    expect(skipped).toContain(':where(*:is(before)) &')
    expect(skipped).toContain(':where(*:is(nth)) &')
  })

  it('h-screen-* uses verticalBreakpoint', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false },
        }),
      ],
      theme: {
        breakpoint: {
          sm: '640px',
          md: '768px',
        },
        verticalBreakpoint: {
          sm: '400px',
          md: '500px',
        },
      },
    })

    const { getLayer } = await uno.generate([
      'h-screen-sm',
      'h-screen-md',
      'w-screen-sm',
    ])

    expect(getLayer('default')).toMatchInlineSnapshot(`
      "/* layer: default */
      .h-screen-md{height:500px;}
      .h-screen-sm{height:400px;}
      .w-screen-sm{width:640px;}"
    `)
  })

  it('inline and block screen sizes follow the writing mode axes', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false, property: false },
        }),
      ],
    })

    const { css } = await uno.generate(
      'inline-screen min-inline-screen max-inline-screen block-screen min-block-screen max-block-screen',
      { preflights: false },
    )

    expect(css).toContain('.inline-screen{inline-size:100vw;}')
    expect(css).toContain('.min-inline-screen{min-inline-size:100vw;}')
    expect(css).toContain('.max-inline-screen{max-inline-size:100vw;}')
    expect(css).toContain('.block-screen{block-size:100vh;}')
    expect(css).toContain('.min-block-screen{min-block-size:100vh;}')
    expect(css).toContain('.max-block-screen{max-block-size:100vh;}')
  })

  it('transition-colors and transition animate outline-color like Tailwind', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false, property: false },
        }),
      ],
    })

    const { css } = await uno.generate('transition transition-colors', { preflights: false })

    expect(css).toContain('border-color,outline-color,text-decoration-color')
    expect(css.match(/outline-color/g)).toHaveLength(2)
  })

  it('resolves lh and numeric flex through the shared value handlers', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false, property: false },
        }),
      ],
    })

    const { css } = await uno.generate([
      'h-lh',
      'w-lh',
      'size-lh',
      'p-lh',
      'h-2lh',
      'flex-2',
      'flex-2.5',
      'flex-2/3',
      'flex-1',
      'flex-[1_1_0%]',
    ], { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .size-lh{width:1lh;height:1lh;}
      .h-2lh{height:2lh;}
      .h-lh{height:1lh;}
      .w-lh{width:1lh;}
      .flex-1{flex:1 1 0%;}
      .flex-2{flex:2;}
      .flex-2\\.5{flex:2.5;}
      .flex-2\\/3{flex:66.6666666667%;}
      .flex-\\[1_1_0\\%\\]{flex:1 1 0%;}
      .p-lh{padding:1lh;}"
    `)
  })

  it('gradient angles keep a single declaration terminator', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false, property: false },
        }),
      ],
    })

    const { getLayer } = await uno.generate([
      'bg-linear-45',
      'bg-conic-90/srgb',
      '!bg-linear-30',
    ])

    expect(getLayer('default')).toMatchInlineSnapshot(`
      "/* layer: default */
      .\\!bg-linear-30{--un-gradient-position:30deg in oklab !important;background-image:linear-gradient(var(--un-gradient-stops)) !important;}
      .bg-conic-90\\/srgb{--un-gradient-position:from 90deg in srgb;background-image:conic-gradient(var(--un-gradient-stops));}
      .bg-linear-45{--un-gradient-position:45deg in oklab;background-image:linear-gradient(var(--un-gradient-stops));}"
    `)
  })

  it('radial gradients take a bracket position, not an angle', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false, property: false },
        }),
      ],
    })

    const { matched, getLayer } = await uno.generate([
      'bg-radial-30',
      'bg-radial-45/srgb',
      '!bg-radial-30',
      'bg-radial',
      'bg-radial-[at_50%_75%]',
    ])

    expect([...matched].sort()).toEqual(['bg-radial', 'bg-radial-[at_50%_75%]'])
    expect(getLayer('default')).toMatchInlineSnapshot(`
      "/* layer: default */
      .bg-radial{--un-gradient-position: in oklab;background-image:radial-gradient(var(--un-gradient-stops));}
      .bg-radial-\\[at_50\\%_75\\%\\]{--un-gradient-position:at 50% 75%;background-image:radial-gradient(var(--un-gradient-stops, var(--un-gradient-position)));}"
    `)
  })

  it('touch-action utilities use empty fallbacks for custom properties', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false },
        }),
      ],
    })

    const { getLayer } = await uno.generate([
      'touch-pan-x',
      'touch-pan-left',
      'touch-pan-right',
      'touch-pan-y',
      'touch-pan-up',
      'touch-pan-down',
      'touch-pinch-zoom',
      '!touch-pan-x',
    ])

    expect(getLayer('properties')).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))){*, ::before, ::after, ::backdrop{--un-pan-x:initial;--un-pan-y:initial;--un-pinch-zoom:initial;}}
      @property --un-pan-x{syntax:"*";inherits:false;}
      @property --un-pan-y{syntax:"*";inherits:false;}
      @property --un-pinch-zoom{syntax:"*";inherits:false;}"
    `)

    expect(getLayer('default')).toMatchInlineSnapshot(`
      "/* layer: default */
      .\\!touch-pan-x{--un-pan-x:pan-x !important;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,) !important;}
      .touch-pan-left{--un-pan-x:pan-left;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,);}
      .touch-pan-right{--un-pan-x:pan-right;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,);}
      .touch-pan-x{--un-pan-x:pan-x;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,);}
      .touch-pan-down{--un-pan-y:pan-down;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,);}
      .touch-pan-up{--un-pan-y:pan-up;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,);}
      .touch-pan-y{--un-pan-y:pan-y;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,);}
      .touch-pinch-zoom{--un-pinch-zoom:pinch-zoom;touch-action:var(--un-pan-x,) var(--un-pan-y,) var(--un-pinch-zoom,);}"
    `)

    const staticUno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false },
        }),
      ],
    })

    const { css: staticCSS } = await staticUno.generate([
      'touch-auto',
      'touch-manipulation',
      'touch-none',
      'touch-inherit',
    ])

    expect(staticCSS).toMatchInlineSnapshot(`
      "/* layer: default */
      .touch-auto{touch-action:auto;}
      .touch-inherit{touch-action:inherit;}
      .touch-manipulation{touch-action:manipulation;}
      .touch-none{touch-action:none;}"
    `)

    const prefixedUno = await createGenerator({
      presets: [
        presetWind4({
          variablePrefix: 'custom-',
          preflights: { reset: false, theme: false },
        }),
      ],
    })

    const { css: prefixedCSS } = await prefixedUno.generate(['touch-pan-x'])
    expect(prefixedCSS).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))){*, ::before, ::after, ::backdrop{--custom-pan-x:initial;--custom-pan-y:initial;--custom-pinch-zoom:initial;}}
      @property --custom-pan-x{syntax:"*";inherits:false;}
      @property --custom-pan-y{syntax:"*";inherits:false;}
      @property --custom-pinch-zoom{syntax:"*";inherits:false;}
      /* layer: default */
      .touch-pan-x{--custom-pan-x:pan-x;touch-action:var(--custom-pan-x,) var(--custom-pan-y,) var(--custom-pinch-zoom,);}"
    `)
  })
})

describe('important', () => {
  it(`should add " !important" at the end when "true" unless it's already marked important`, async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          important: true,
        }),
      ],
    })

    const { css } = await uno.generate([
      'text-opacity-50',
      'text-red',
      'important:scale-100',
      'dark:bg-blue',
    ].join(' '), { preflights: false })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-wind4-important-true.css')
  })

  it(`should prefix selector with provided important string and wrap the original selector in ":is()"`, async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          important: '#app',
        }),
      ],
    })

    const { css } = await uno.generate([
      'text-opacity-50',
      'text-red',
      'important:scale-100',
      'dark:bg-blue',
      'after:m-4',
      'selection:bg-yellow',
    ].join(' '), { preflights: false })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-wind4-important-string.css')
  })

  it('shadow with opacity', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })

    const { css } = await uno.generate([
      'shadow',
      'shadow/50',
      'shadow-sm',
      'shadow-sm/50',
      'shadow-red-300',
      'shadow-red-300/30',
    ].join(' '), { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @property --un-shadow-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      @property --un-inset-ring-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000;}
      @property --un-inset-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000;}
      @property --un-ring-offset-color{syntax:"*";inherits:false;initial-value:#fff;}
      @property --un-ring-offset-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000;}
      @property --un-ring-offset-width{syntax:"<length>";inherits:false;initial-value:0px;}
      @property --un-ring-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000;}
      @property --un-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000;}
      @property --un-inset-ring-color{syntax:"*";inherits:false;}
      @property --un-inset-shadow-color{syntax:"*";inherits:false;}
      @property --un-ring-color{syntax:"*";inherits:false;}
      @property --un-ring-inset{syntax:"*";inherits:false;}
      @property --un-shadow-color{syntax:"*";inherits:false;}
      /* layer: default */
      .shadow-sm\\/50,
      .shadow\\/50{--un-shadow-opacity:50%;--un-shadow:0 1px 3px 0 var(--un-shadow-color, oklab(from rgb(0 0 0 / 0.1) l a b / 50%)),0 1px 2px -1px var(--un-shadow-color, oklab(from rgb(0 0 0 / 0.1) l a b / 50%));box-shadow:var(--un-inset-shadow), var(--un-inset-ring-shadow), var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow);}
      .shadow,
      .shadow-sm{--un-shadow:0 1px 3px 0 var(--un-shadow-color, rgb(0 0 0 / 0.1)),0 1px 2px -1px var(--un-shadow-color, rgb(0 0 0 / 0.1));box-shadow:var(--un-inset-shadow), var(--un-inset-ring-shadow), var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow);}
      .shadow-red-300{--un-shadow-color:color-mix(in srgb, var(--colors-red-300) var(--un-shadow-opacity), transparent);}
      .shadow-red-300\\/30{--un-shadow-color:color-mix(in srgb, var(--colors-red-300) 30%, transparent);}
      @supports (color: color-mix(in lab, red, red)){
      .shadow-red-300{--un-shadow-color:color-mix(in oklab, var(--colors-red-300) var(--un-shadow-opacity), transparent);}
      .shadow-red-300\\/30{--un-shadow-color:color-mix(in oklab, color-mix(in oklab, var(--colors-red-300) 30%, transparent) var(--un-shadow-opacity), transparent);}
      }"
    `)
  })

  it('text-shadow with opacity', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })

    const { css } = await uno.generate([
      'text-shadow-sm',
      'text-shadow-sm/50',
      'text-shadow-red-300',
      'text-shadow-red-300/30',
    ].join(' '), { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @property --un-text-shadow-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      /* layer: default */
      .text-shadow-sm\\/50{--un-text-shadow-opacity:50%;--un-text-shadow:0 1px 0 var(--un-text-shadow-color, oklab(from rgb(0 0 0 / 0.075) l a b / 50%)),0 1px 1px var(--un-text-shadow-color, oklab(from rgb(0 0 0 / 0.075) l a b / 50%)),0 2px 2px var(--un-text-shadow-color, oklab(from rgb(0 0 0 / 0.075) l a b / 50%));text-shadow:var(--un-text-shadow);}
      .text-shadow-sm{--un-text-shadow:0 1px 0 var(--un-text-shadow-color, rgb(0 0 0 / 0.075)),0 1px 1px var(--un-text-shadow-color, rgb(0 0 0 / 0.075)),0 2px 2px var(--un-text-shadow-color, rgb(0 0 0 / 0.075));text-shadow:var(--un-text-shadow);}
      .text-shadow-red-300{--un-text-shadow-color:color-mix(in srgb, var(--colors-red-300) var(--un-text-shadow-opacity), transparent);}
      .text-shadow-red-300\\/30{--un-text-shadow-color:color-mix(in srgb, var(--colors-red-300) 30%, transparent);}
      @supports (color: color-mix(in lab, red, red)){
      .text-shadow-red-300{--un-text-shadow-color:color-mix(in oklab, var(--colors-red-300) var(--un-text-shadow-opacity), transparent);}
      .text-shadow-red-300\\/30{--un-text-shadow-color:color-mix(in oklab, color-mix(in oklab, var(--colors-red-300) 30%, transparent) var(--un-text-shadow-opacity), transparent);}
      }"
    `)
  })

  it('drop-shadow with opacity', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })

    const { css } = await uno.generate([
      'drop-shadow',
      'drop-shadow/50',
      'drop-shadow-sm',
      'drop-shadow-sm/50',
      'drop-shadow-red-300',
      'drop-shadow-red-300/30',
    ].join(' '), { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @property --un-drop-shadow-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      @property --un-blur{syntax:"*";inherits:false;}
      @property --un-brightness{syntax:"*";inherits:false;}
      @property --un-contrast{syntax:"*";inherits:false;}
      @property --un-drop-shadow{syntax:"*";inherits:false;}
      @property --un-grayscale{syntax:"*";inherits:false;}
      @property --un-hue-rotate{syntax:"*";inherits:false;}
      @property --un-invert{syntax:"*";inherits:false;}
      @property --un-saturate{syntax:"*";inherits:false;}
      @property --un-sepia{syntax:"*";inherits:false;}
      /* layer: default */
      .drop-shadow-sm\\/50{--un-drop-shadow-opacity:50%;--un-drop-shadow:drop-shadow(0 1px 2px var(--un-drop-shadow-color, oklab(from rgb(0 0 0 / 0.15) l a b / 50%)));filter:var(--un-blur,) var(--un-brightness,) var(--un-contrast,) var(--un-grayscale,) var(--un-hue-rotate,) var(--un-invert,) var(--un-saturate,) var(--un-sepia,) var(--un-drop-shadow,);}
      .drop-shadow\\/50{--un-drop-shadow-opacity:50%;--un-drop-shadow:drop-shadow(0 1px 2px var(--un-drop-shadow-color, oklab(from rgb(0 0 0 / 0.1) l a b / 50%))) drop-shadow(0 1px 1px var(--un-drop-shadow-color, oklab(from rgb(0 0 0 / 0.06) l a b / 50%)));filter:var(--un-blur,) var(--un-brightness,) var(--un-contrast,) var(--un-grayscale,) var(--un-hue-rotate,) var(--un-invert,) var(--un-saturate,) var(--un-sepia,) var(--un-drop-shadow,);}
      .drop-shadow{--un-drop-shadow:drop-shadow(0 1px 2px var(--un-drop-shadow-color, rgb(0 0 0 / 0.1))) drop-shadow(0 1px 1px var(--un-drop-shadow-color, rgb(0 0 0 / 0.06)));filter:var(--un-blur,) var(--un-brightness,) var(--un-contrast,) var(--un-grayscale,) var(--un-hue-rotate,) var(--un-invert,) var(--un-saturate,) var(--un-sepia,) var(--un-drop-shadow,);}
      .drop-shadow-sm{--un-drop-shadow:drop-shadow(0 1px 2px var(--un-drop-shadow-color, rgb(0 0 0 / 0.15)));filter:var(--un-blur,) var(--un-brightness,) var(--un-contrast,) var(--un-grayscale,) var(--un-hue-rotate,) var(--un-invert,) var(--un-saturate,) var(--un-sepia,) var(--un-drop-shadow,);}
      .drop-shadow-red-300{--un-drop-shadow-color:color-mix(in srgb, var(--colors-red-300) var(--un-drop-shadow-opacity), transparent);}
      .drop-shadow-red-300\\/30{--un-drop-shadow-color:color-mix(in srgb, var(--colors-red-300) 30%, transparent);}
      @supports (color: color-mix(in lab, red, red)){
      .drop-shadow-red-300{--un-drop-shadow-color:color-mix(in oklab, var(--colors-red-300) var(--un-drop-shadow-opacity), transparent);}
      .drop-shadow-red-300\\/30{--un-drop-shadow-color:color-mix(in oklab, color-mix(in oklab, var(--colors-red-300) 30%, transparent) var(--un-drop-shadow-opacity), transparent);}
      }"
    `)
  })

  it('custom properties', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: {
            reset: false,
            property: {
              parent: false,
              selector: ':host',
            },
          },
        }),
      ],
    })

    const { css } = await uno.generate('text-red')

    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      :host{--un-text-opacity:100%;}
      @property --un-text-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      /* layer: theme */
      :root, :host { --colors-red-DEFAULT: oklch(70.4% 0.191 22.216); }
      /* layer: default */
      .text-red{color:color-mix(in srgb, var(--colors-red-DEFAULT) var(--un-text-opacity), transparent);}
      @supports (color: color-mix(in lab, red, red)){
      .text-red{color:color-mix(in oklab, var(--colors-red-DEFAULT) var(--un-text-opacity), transparent);}
      }"
    `)
  })

  it('with no-merge shortcuts', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      shortcuts: [
        ['btn', 'text-red dark:text-blue'],
      ],
    })

    const { css } = await uno.generate('hover:btn')
    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))){*, ::before, ::after, ::backdrop{--un-text-opacity:100%;}}
      @property --un-text-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      /* layer: theme */
      :root, :host { --colors-blue-DEFAULT: oklch(70.7% 0.165 254.624); --colors-red-DEFAULT: oklch(70.4% 0.191 22.216); }
      /* layer: shortcuts */
      .hover\\:btn:hover{color:color-mix(in srgb, var(--colors-red-DEFAULT) var(--un-text-opacity), transparent);}
      @supports (color: color-mix(in lab, red, red)){
      .hover\\:btn:hover{color:color-mix(in oklab, var(--colors-red-DEFAULT) var(--un-text-opacity), transparent);}
      .dark .hover\\:btn:hover{color:color-mix(in oklab, var(--colors-blue-DEFAULT) var(--un-text-opacity), transparent);}
      }
      .dark .hover\\:btn:hover{color:color-mix(in srgb, var(--colors-blue-DEFAULT) var(--un-text-opacity), transparent);}"
    `)
  })

  it('tailwind v4 parentheses css variable syntax', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      theme: {
        bar: '10px',
      } as any,
    })

    const { css } = await uno.generate([
      'text-(--primary)',
      'bg-(--brand-color)',
      'w-(--sidebar-width)',
      'text-(--primary)/50',
    ], { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: properties */
      @property --un-text-opacity{syntax:"<percentage>";inherits:false;initial-value:100%;}
      /* layer: default */
      .w-\\(--sidebar-width\\){width:var(--sidebar-width);}
      .bg-\\(--brand-color\\){background-color:var(--brand-color);}
      .text-\\(--primary\\){color:var(--primary);}
      .text-\\(--primary\\)\\/50{color:color-mix(in oklab, var(--primary) 50%, transparent);}"
    `)
  })

  it('h.bracket new syntax', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      theme: {
        bar: '10px',
      } as any,
    })

    const cases = [
      'm-[--spacing]',
      'm-[--spacing(2)]',
      'px-[--spacing.sm(2.5)]',
      'text-[--colors.blue,#000]',
      'text-[--colors.red.200,#fff]',
      '[--foo:--bar(8)]',
      `w-[calc(var(--sidebar-width-icon)+--spacing(8))]`,
      `w-[--sidebar-width-icon+--spacing(8)+2px)+var(--foo)+theme(spacing.sm)]`,
    ]

    const { getLayer } = await uno.generate(cases)

    expect(getLayer('default')).toMatchInlineSnapshot(`
      "/* layer: default */
      .m-\\[--spacing\\(2\\)\\]{margin:calc(var(--spacing) * 2);}
      .m-\\[--spacing\\]{margin:var(--spacing);}
      .w-\\[--sidebar-width-icon\\+--spacing\\(8\\)\\+2px\\)\\+var\\(--foo\\)\\+theme\\(spacing\\.sm\\)\\]{width:var(--sidebar-width-icon)+calc(var(--spacing) * 8) + 2px) + var(--foo) + 0.875rem;}
      .w-\\[calc\\(var\\(--sidebar-width-icon\\)\\+--spacing\\(8\\)\\)\\]{width:calc(var(--sidebar-width-icon) + calc(var(--spacing) * 8));}
      .px-\\[--spacing\\.sm\\(2\\.5\\)\\]{padding-inline:calc(var(--spacing-sm) * 2.5);}
      .text-\\[--colors\\.blue\\,\\#000\\]{color:var(--colors-blue-DEFAULT, #000);}
      .text-\\[--colors\\.red\\.200\\,\\#fff\\]{color:var(--colors-red-200, #fff);}
      .\\[--foo\\:--bar\\(8\\)\\]{--foo:calc(var(--bar) * 8);}"
    `)
  })
})

describe('cross-generator state', () => {
  const createUno = () => createGenerator({
    presets: [
      presetWind4({
        preflights: { reset: false },
      }),
    ],
  })

  it('keeps tracked theme keys when another generator resolves its config', async () => {
    const first = await createUno()
    expect((await first.generate('max-w-md', { preflights: true })).css).toContain('--container-md:')

    const second = await createUno()
    expect((await second.generate('text-red-500', { preflights: true })).css).not.toContain('--container-md:')

    expect((await first.generate('max-w-md', { preflights: true })).css).toContain('--container-md:')
  })

  it('keeps tracked properties when another generator resolves its config', async () => {
    const first = await createUno()
    expect((await first.generate('shadow', { preflights: true })).css).toContain('--un-shadow:0 0 #0000;')

    const second = await createUno()
    const secondCSS = (await second.generate('blur-sm', { preflights: true })).css
    expect(secondCSS).toContain('--un-blur:initial;')
    expect(secondCSS).not.toContain('--un-shadow:0 0 #0000;')

    expect((await first.generate('shadow', { preflights: true })).css).toContain('--un-shadow:0 0 #0000;')
  })
})

describe('theme preflight determinism', () => {
  it('emits a deterministic theme preflight regardless of token order', async () => {
    const tokens = [
      'text-red-500',
      'bg-blue-500',
      'm-2',
      'rounded-lg',
      'p-4',
      'border',
      'text-sm',
      'gap-4',
    ]

    const generate = async (list: string[]) => {
      const uno = await createGenerator({
        presets: [
          presetWind4(),
        ],
      })
      return (await uno.generate(new Set(list), { preflights: true })).css
    }

    const forward = await generate(tokens)
    const reversed = await generate(tokens.toReversed())
    const rotated = await generate([
      ...tokens.slice(4),
      ...tokens.slice(0, 4),
    ])

    expect(forward).toContain(':root, :host')
    expect(reversed).toBe(forward)
    expect(rotated).toBe(forward)
  })
})

describe('tailwind v4 min-<breakpoint> variants', () => {
  it.each([
    ['min-sm:flex', '@media (min-width: 40rem){'],
    ['min-2xl:flex', '@media (min-width: 96rem){'],
  ])('resolves %s like the plain breakpoint', async (variant, query) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(variant, { preflights: false })
    expect(css).toContain(query)
    expect(css).toContain(`.${escapeSelector(variant)}{display:flex;}`)
  })

  it('keeps the arbitrary min-[...] breakpoint working', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('min-[500px]:flex', { preflights: false })
    expect(css).toContain('@media (min-width: 500px){')
    expect(css).toContain(`.${escapeSelector('min-[500px]:flex')}{display:flex;}`)
  })

  it('prefers an explicit min-<name> breakpoint over stripping min-', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false, theme: false },
        }),
      ],
      theme: {
        breakpoint: {
          'sm': '40rem',
          'min-sm': '48rem',
        },
      },
    })
    const { css } = await uno.generate('min-sm:flex', { preflights: false })
    expect(css).toContain('@media (min-width: 48rem){')
    expect(css).toContain(`.${escapeSelector('min-sm:flex')}{display:flex;}`)
  })

  it('does not alias a min- variant that is not a plain breakpoint', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('min-max-sm:flex', { preflights: false })
    expect(css).not.toContain('@media')
  })

  it('sorts a min-<named> or max-<named> block with the breakpoint it aliases', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('max-lg:p-1 max-md:p-1 max-sm:p-1 min-lg:p-1 lg:p-1 min-md:p-1 md:p-1 min-sm:p-1 sm:p-1', { preflights: false })
    const blocks = [
      '@media (max-width: calc(64rem - 0.1px)){',
      '@media (max-width: calc(48rem - 0.1px)){',
      '@media (max-width: calc(40rem - 0.1px)){',
      '@media (min-width: 40rem){',
      '@media (min-width: 48rem){',
      '@media (min-width: 64rem){',
    ].map(block => css.indexOf(block))
    expect(blocks).not.toContain(-1)
    expect(blocks).toEqual([...blocks].sort((a, b) => a - b))
    // inside the shared block the plain breakpoint util leads, as Tailwind compares the candidates
    expect(css.indexOf('.md\\:p-1')).toBeLessThan(css.indexOf('.min-md\\:p-1'))
  })
})

describe('custom separators', () => {
  it('supports separators: [\':\'] for placeholder modifier dispatch', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      separators: [':'],
    })

    const matched = await uno.matchVariants('placeholder-red-500')
    expect(matched[0][1]).toBe('placeholder-$ placeholder-red-500')
  })

  it('supports separators: [\'__\'] for literal colon variants and separator-dependent variants', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      separators: ['__'],
    })

    const { css } = await uno.generate([
      'starting:opacity-0',
      'min-[600px]:flex',
      'max-[600px]:hidden',
      'hover__starting:opacity-0',
      'hover__min-[600px]:flex',
      'sm__flex',
      'hover__p-4',
    ], { preflights: false })

    expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:opacity-0')}{opacity:0%;}\n.${escapeSelector('hover__starting:opacity-0')}:hover{opacity:0%;}\n}`)
    expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}\n.${escapeSelector('hover__min-[600px]:flex')}:hover{display:flex;}\n}`)
    expect(css).toContain(`@media (max-width: 600px){\n.${escapeSelector('max-[600px]:hidden')}{display:none;}\n}`)
    expect(css).toContain('@media (min-width: 40rem){\n.sm__flex{display:flex;}\n}')
    expect(css).toContain('.hover__p-4:hover{padding:calc(var(--spacing) * 4);}')

    const matched = await uno.matchVariants('placeholder-red-500')
    expect(matched[0][1]).toBe('placeholder-$ placeholder-red-500')

    const nonMatching = await uno.generate(['hover:p-4', 'sm:flex'], { preflights: false })
    expect(nonMatching.css).toBe('')
  })

  it.each([
    [
      ['-'],
    ],
    [
      ['__', '-'],
    ],
  ])('supports separators: %j end-to-end', async (separators) => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      separators,
    })

    const { css } = await uno.generate([
      'starting:flex',
      'starting:opacity-0',
      'min-[600px]:flex',
      'placeholder-red-500',
      'placeholder-op90',
    ], { preflights: false })

    expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:flex')}{display:flex;}\n.${escapeSelector('starting:opacity-0')}{opacity:0%;}\n}`)
    expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}\n}`)
    expect(css).toContain('.placeholder-red-500::placeholder{')
    expect(css).toContain('.placeholder-op90::placeholder{--un-placeholder-opacity:90%;}')
  })

  it('falls back to default separators when separators: []', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      separators: [],
    })

    const { css } = await uno.generate([
      'starting:opacity-0',
      'min-[600px]:flex',
      'placeholder-red-500',
    ], { preflights: false })

    expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:opacity-0')}{opacity:0%;}\n}`)
    expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}`)
    expect(css).toContain('.placeholder-red-500::placeholder{')
  })

  it('wraps the child selector in :is() like Tailwind', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4({
          preflights: { reset: false },
        }),
      ],
      mergeSelectors: false,
    })

    const { css } = await uno.generate([
      '*:p-2',
      '**:p-2',
      '*:hover:p-2',
      '*:peer-focus:p-2',
      '*:*:p-2',
    ], { preflights: false })

    // the class and its child selector are one unit, as Tailwind writes them ...
    expect(css).toContain(':is(.\\*\\:p-2 > *){')
    expect(css).toContain(':is(.\\*\\*\\:p-2 *){')
    // ... so a variant that follows attaches to the child the unit selected ...
    expect(css).toContain(':is(.\\*\\:hover\\:p-2 > *):hover{')
    // ... and a sibling condition is bound to that child, not to the utility element
    expect(css).toContain('.peer:focus~:is(.\\*\\:peer-focus\\:p-2 > *){')
    // the same variant may repeat, as Tailwind allows: `*:*:` is a grandchild
    expect(css).toContain(':is(:is(.\\*\\:\\*\\:p-2 > *) > *){')
  })
})

describe('line-clamp', () => {
  it.each([
    ['line-clamp-[7]', '7'],
    ['line-clamp-(--lines)', 'var(--lines)'],
    ['line-clamp-$lines', 'var(--lines)'],
  ])('supports arbitrary value %s', async (utility, value) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(`.${escapeSelector(utility)}{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${value};}`)
  })
})

describe('tailwind v4 static values', () => {
  it.each([
    ['perspective-none', 'perspective:none;'],
    ['mix-blend-plus-darker', 'mix-blend-mode:plus-darker;'],
  ])('supports %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(`.${escapeSelector(utility)}{${declaration}}`)
  })
})

describe('custom property values', () => {
  it.each([
    ['transition-[var(--props)]', 'transition-property:var(--props);'],
    ['transition-(--props)', 'transition-property:var(--props);'],
    ['will-change-[var(--hint)]', 'will-change:var(--hint);'],
    ['will-change-(--hint)', 'will-change:var(--hint);'],
  ])('supports %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(declaration)
  })
})

describe('tailwind v4 static utilities', () => {
  it.each([
    ['duration-initial', '--un-duration:initial;transition-duration:initial;'],
    ['transition-duration-initial', '--un-duration:initial;transition-duration:initial;'],
    ['ease-initial', '--un-ease:initial;transition-timing-function:initial;'],
    ['transition-ease-initial', '--un-ease:initial;transition-timing-function:initial;'],
  ])('supports %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(`.${escapeSelector(utility)}{${declaration}}`)
  })
})

describe('inert variant', () => {
  it.each([
    ['group-inert:flex', '.group:is([inert],[inert] *) .group-inert\\:flex{display:flex;}'],
    ['peer-inert:flex', '.peer:is([inert],[inert] *)~.peer-inert\\:flex{display:flex;}'],
    ['not-inert:flex', '.not-inert\\:flex:not(:is([inert],[inert] *)){display:flex;}'],
  ])('supports %s', async (utility, expected) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(expected)
  })
})

describe('tailwind v4 not-aria variants', () => {
  it('negates the plain aria variant', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })

    const checked = await uno.generate('not-aria-checked:flex', { preflights: false })
    expect(checked.css).toContain(`.${escapeSelector('not-aria-checked:flex')}:not([aria-checked="true"]){display:flex;}`)

    const sort = await uno.generate('not-aria-[sort=ascending]:flex', { preflights: false })
    expect(sort.css).toContain(`.${escapeSelector('not-aria-[sort=ascending]:flex')}:not([aria-sort=ascending]){display:flex;}`)
  })

  it('negates tagged aria variants', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })

    const { css } = await uno.generate(['group-not-aria-checked:flex', 'peer-not-aria-checked:flex', 'group-not-aria-checked/foo:flex'], { preflights: false })

    expect(css).toContain('&:is(:where(.group):not([aria-checked="true"]) *){display:flex;}')
    expect(css).toContain('&:is(:where(.peer):not([aria-checked="true"]) ~ *){display:flex;}')
    expect(css).toContain('&:is(:where(.group\\/foo):not([aria-checked="true"]) *){display:flex;}')
  })
})

describe('mask radial', () => {
  it.each([
    ['mask-circle', '--un-mask-radial-shape:circle;'],
    ['mask-ellipse', '--un-mask-radial-shape:ellipse;'],
    ['mask-radial-at-[25%_75%]', '--un-mask-radial-position:25% 75%;'],
    ['mask-radial-at-(--pos)', '--un-mask-radial-position:var(--pos);'],
  ])('supports %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(`.${escapeSelector(utility)}{${declaration}}`)
  })
})

describe('transform arbitrary values', () => {
  it.each([
    ['transform-[rotate(-90deg)_translate(50%)]', 'transform:rotate(-90deg) translate(50%);'],
    ['transform-[scaleZ(2)_rotateY(45deg)]', 'transform:scaleZ(2) rotateY(45deg);'],
    ['transform-(--my-transform)', 'transform:var(--my-transform);'],
    ['transform-$my-transform', 'transform:var(--my-transform);'],
  ])('supports %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(`.${escapeSelector(utility)}{${declaration}}`)
  })

  it.each([
    ['transform-origin-[center]', 'transform-origin:center;'],
    ['transform-origin-$o', 'transform-origin:var(--o);'],
  ])('keeps named transform utilities ahead of the broad rule: %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(`.${escapeSelector(utility)}{${declaration}}`)
  })

  it('leaves unmatched transform tokens and named utilities unchanged', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(['transform-foo', 'transform-none', 'transform-gpu'], { preflights: false })
    expect(css).not.toContain('transform-foo')
    expect(css).toContain(`.${escapeSelector('transform-none')}{transform:none;}`)
    expect(css).toContain(`.${escapeSelector('transform-gpu')}{transform:translateZ(0) var(--un-rotate-x) var(--un-rotate-y) var(--un-rotate-z) var(--un-skew-x) var(--un-skew-y);}`)
  })
})

describe('list-style-type', () => {
  it.each([
    ['list-[upper-roman]', 'list-style-type:upper-roman;'],
    ['list-(--marker)', 'list-style-type:var(--marker);'],
    ['list-$marker', 'list-style-type:var(--marker);'],
    ['list-[upper-roman]-inside', 'list-style-position:inside;list-style-type:upper-roman;'],
  ])('supports arbitrary value %s', async (utility, declaration) => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate(utility, { preflights: false })
    expect(css).toContain(`.${escapeSelector(utility)}{${declaration}}`)
  })
})

describe('tailwind v4 not-supports variants', () => {
  it('negates a plain feature query with not-supports-', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('not-supports-[display:grid]:flex', { preflights: false })
    expect(css).toContain('@supports not (display:grid){')
    expect(css).toContain(`.${escapeSelector('not-supports-[display:grid]:flex')}{display:flex;}`)
  })

  it('keeps the plain supports- feature query working', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('supports-[display:grid]:flex', { preflights: false })
    expect(css).toContain('@supports (display:grid){')
    expect(css).toContain(`.${escapeSelector('supports-[display:grid]:flex')}{display:flex;}`)
  })

  it('wraps a compound feature query in parentheses when negated', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('not-supports-[(display:grid)_and_(display:flex)]:flex', { preflights: false })
    expect(css).toContain('@supports not ((display:grid) and (display:flex)){')
  })

  it('wraps an already negated feature query in parentheses', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('not-supports-[not(display:grid)]:flex', { preflights: false })
    expect(css).toContain('@supports not ( not (display:grid)){')
  })

  it('wraps a feature query whose strings contain parentheses', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const { css } = await uno.generate('not-supports-[(content:"(")_and_(content:")")]:flex', { preflights: false })
    expect(css).toContain('@supports not ((content:"(") and (content:")")){')
  })
})
