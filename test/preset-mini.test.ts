import { createGenerator, escapeSelector } from '@unocss/core'
import presetMini from '@unocss/preset-mini'
import parserCSS from 'prettier/parser-postcss'
import prettier from 'prettier/standalone'
import { describe, expect, it } from 'vitest'
import { presetMiniNonTargets, presetMiniTargets, specialPresetMiniTargets } from './assets/preset-mini-targets'
import { targets } from './assets/preset-wind3-targets'

const uno = await createGenerator({
  presets: [
    presetMini({
      dark: 'media',
    }),
  ],
  theme: {
    colors: {
      'custom': {
        a: 'var(--custom)',
        b: 'rgba(var(--custom), %alpha)',
      },
      'a': {
        b: {
          c: '#514543',
        },
        camelCase: '#234',
      },
      'with-hyphen': '#123456',
      'numbered-123': '#123',
      'numbered321': '#321',
    },
    spacing: {
      safe: 'max(env(safe-area-inset-left), env(safe-area-inset-right))',
      md: 'calc(var(--spacing-md))',
      lg: 'var(--spacing-lg)',
    },
  },
})

describe('preset-mini', () => {
  it('keeps the body transforms pipeline in `left-to-right` variant apply order', async () => {
    const uno = await createGenerator({
      mergeSelectors: false,
      presets: [
        presetMini(),
      ],
      variantApplyOrder: 'left-to-right',
    })
    const { css } = await uno.generate([
      '!-m-2',
      '-m-2!',
      '-m-[theme(spacing.sm)]',
      'hover:!-m-2',
      'group-hover:dark:m-2',
      'dark:group-hover:m-2',
      'dark:group-data-[x]:m-2',
      'scope-[.foo]:[&>*]:m-2',
      'group-hover:group-data-[x]:m-2',
      'md:starting:m-2',
    ], { preflights: false })

    // `theme()` substitution, then negation, then `!important`, regardless of the variant apply order
    expect(css).toContain(`.${escapeSelector('!-m-2')}{margin:-0.5rem !important;}`)
    expect(css).toContain(`.${escapeSelector('-m-2!')}{margin:-0.5rem !important;}`)
    expect(css).toContain(`.${escapeSelector('-m-[theme(spacing.sm)]')}{margin:-0.875rem;}`)
    expect(css).toContain(`.${escapeSelector('hover:!-m-2')}:hover{margin:-0.5rem !important;}`)
    // the prefixes keep the written ancestor order
    expect(css).toContain(`.group:hover .dark .${escapeSelector('group-hover:dark:m-2')}{`)
    expect(css).toContain(`.dark .group:hover .${escapeSelector('dark:group-hover:m-2')}{`)
    expect(css).toContain(`.dark .group[data-x] .${escapeSelector('dark:group-data-[x]:m-2')}{`)
    // the scope placeholder survives the replacement of `&`
    expect(css).toContain(`.foo .${escapeSelector('scope-[.foo]:[&>*]:m-2')}>*{`)
    expect(css).toContain(`.group:hover .group[data-x] .${escapeSelector('group-hover:group-data-[x]:m-2')}{`)
    // `starting:` keeps the preceding at-rules
    expect(css).toContain('@media (min-width: 768px){@starting-style{')
  })

  it('dark customizing selector', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini({
          dark: {
            dark: '[data-mode="dark"]',
            light: '[data-mode="light"]',
          },
        }),
      ],
    })

    const { css } = await uno.generate([
      'dark:bg-white',
      'dark:text-lg',
      'dark:hover:rounded',
      'light:bg-black',
      'light:text-sm',
      'light:disabled:w-full',
    ].join(' '), {
      preflights: false,
    })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-dark-customizing-selector.css')
  })

  it('targets', async () => {
    const code = presetMiniTargets.join(' ')
    const { css } = await uno.generate(code)
    const { css: css2 } = await uno.generate(code)

    const unmatched = []
    for (const i of presetMiniTargets) {
      if (!css.includes(escapeSelector(i)))
        unmatched.push(i)
    }
    expect(unmatched).toEqual([
      'supports-[backdrop-filter]:backdrop-blur',
      'group-aria-focus:p-4',
      'peer-aria-checked:bg-blue-500',
      'parent-aria-hover:text-center',
      'previous-aria-checked/label:bg-red-500',
      'group-aria-hover:font-10',
      'group-aria-hover/label:font-15',
    ])
    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-targets.css')
    expect(css).toEqual(css2)
  })

  it('specialPresetMiniTargets', async () => {
    const { css } = await uno.generate(specialPresetMiniTargets, { preflights: false })
    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-special-targets.css')
  })

  it('utils from preset-wind should be non-targets', async () => {
    const code = targets.join(' ')
    const { css, matched } = await uno.generate(code, { preflights: false })

    expect(Array.from(matched)).toEqual([
      'placeholder-opacity-10',
      'placeholder-op90',
      'hover:placeholder-op90',
      'supports-[display:grid]:grid',
      'supports-[not(display:grid)]:block',
      'supports-[not(container-type:inline-size)]:md:grid-cols-2',
      'supports-[(display:grid)_and_(display:flex)]:grid',
      'supports-[(display:grid)or(display:flex)]:grid',
      'supports-[(container-type:inline-size)and(not(display:grid))]:block',
      'h-svh',
      'h-dvh',
      'h-lvh',
      'min-h-dvh',
      'min-h-lvh',
      'min-h-svh',
      'max-h-dvh',
      'max-h-svh',
      'max-h-lvh',
      'data-[foo=x]:text-green-600',
      'data-[foo=x]:data-[bar=y]:text-green-600',
    ])
    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .h-dvh{height:100dvh;}
      .h-lvh{height:100lvh;}
      .h-svh{height:100svh;}
      .max-h-dvh{max-height:100dvh;}
      .max-h-lvh{max-height:100lvh;}
      .max-h-svh{max-height:100svh;}
      .min-h-dvh{min-height:100dvh;}
      .min-h-lvh{min-height:100lvh;}
      .min-h-svh{min-height:100svh;}
      .data-\\[foo\\=x\\]\\:data-\\[bar\\=y\\]\\:text-green-600[data-bar=y][data-foo=x],
      .data-\\[foo\\=x\\]\\:text-green-600[data-foo=x]{--un-text-opacity:1;color:rgb(22 163 74 / var(--un-text-opacity));}
      .hover\\:placeholder-op90:hover::placeholder{opacity:0.9;}
      .placeholder-op90::placeholder{opacity:0.9;}
      .placeholder-opacity-10::placeholder{opacity:0.1;}
      @supports (container-type:inline-size) and ( not (display:grid)){
      .supports-\\[\\(container-type\\:inline-size\\)and\\(not\\(display\\:grid\\)\\)\\]\\:block{display:block;}
      }
      @supports (display:grid){
      .supports-\\[display\\:grid\\]\\:grid{display:grid;}
      }
      @supports (display:grid) and (display:flex){
      .supports-\\[\\(display\\:grid\\)_and_\\(display\\:flex\\)\\]\\:grid{display:grid;}
      }
      @supports (display:grid) or (display:flex){
      .supports-\\[\\(display\\:grid\\)or\\(display\\:flex\\)\\]\\:grid{display:grid;}
      }
      @supports not (display:grid){
      .supports-\\[not\\(display\\:grid\\)\\]\\:block{display:block;}
      }
      @media (min-width: 768px){@supports not (container-type:inline-size){
      .supports-\\[not\\(container-type\\:inline-size\\)\\]\\:md\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr));}
      }}"
    `)
  })

  it('custom var prefix', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini({
          variablePrefix: 'hi-',
        }),
      ],
    })

    const { css } = await uno.generate([
      'text-opacity-50',
      'text-red',
      'scale-100',
    ].join(' '), { preflights: false })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-custom-var-prefix.css')
  })

  it('empty prefix', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini({
          variablePrefix: '',
        }),
      ],
    })

    const { css } = await uno.generate([
      'text-opacity-50',
      'text-red',
      'scale-100',
    ].join(' '), { preflights: false })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-empty-prefix.css')
  })

  it('nested theme colors', async () => {
    const { css, matched } = await uno.generate([
      'text-a-b-c',
      'text-a-camel-case',
      'bg-a-b-c',
    ], { preflights: false })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-nested-theme-colors.css')
    expect(matched.size).toBe(3)
  })

  it('non-nested theme colors with hyphens and/or numbers', async () => {
    const { css, matched } = await uno.generate([
      'text-with-hyphen',
      'bg-with-hyphen',
      'text-numbered-123',
      'bg-numbered321',
    ], { preflights: false })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-non-nested-theme-colors.css')
    expect(matched.size).toBe(4)
  })

  it('none targets', async () => {
    const { css, matched } = await uno.generate(new Set(presetMiniNonTargets), { minify: true, preflights: false })

    expect([...matched]).toEqual([])
    expect(css).toEqual('')
  })

  it('does not let values break out of the declaration (#5300)', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        colors: { custom: 'red;}body{background:red}' as any },
      },
    })
    const { css } = await uno.generate(['text-custom', 'w-[1px;}body{background:red}]'], { preflights: false })
    expect(css).not.toContain('body{background:red}')
  })

  it('fontSize theme', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        fontSize: {
          small: '1rem',
          medium: ['2rem', '1.5em'],
          xs: '2rem',
          lg: ['3rem', '1.5em'],
        },
      },
    })

    const { css } = await uno.generate([
      'text-small',
      'text-medium',
      'text-xs',
      'text-lg',
    ].join(' '), { preflights: false })

    // @ts-expect-error types
    expect(uno.config.theme.fontSize.lg).toEqual(['3rem', '1.5em'])
    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-font-size-theme.css')
  })

  it('fontWeight theme', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        fontWeight: {
          head: '900',
          foot: '100',
        },
      },
    })

    const { css } = await uno.generate([
      'font-head',
      'font-foot',
    ].join(' '), { preflights: false })

    // @ts-expect-error types
    expect(uno.config.theme.fontWeight.head).toEqual('900')
    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-font-weight-theme.css')
  })

  it('dark class', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
    })

    const { css } = await uno.generate([
      'dark:scope-[.hello]:text-1/2',
      'scope-[[world]]:light:text-1/3',
    ].join(' '), {
      preflights: false,
    })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-dark-class.css')
  })

  it('the :active pseudo is sorted and separated after other pseudo', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
    })

    const { css } = await uno.generate([
      'hover:bg-blue-3',
      'active:bg-blue-3',
      'focus:bg-blue-3',
    ].join(' '), {
      preflights: false,
    })

    await expect(css).toMatchFileSnapshot('./assets/output/preset-mini-active-pseudo.css')
  })

  it('css variable with `{` `}` will not generate css ', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
    })

    const { css } = await uno.generate([
      // eslint-disable-next-line no-template-curly-in-string
      'c-${variable}',
    ].join(' '), {
      preflights: false,
    })

    expect(css).toBe('')
  })

  it('define breakpoints with other unit', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        breakpoints: {
          md: '48rem',
          lg: '64rem',
          xl: '1000px',
        },
      },
    })

    const { css } = await uno.generate([
      'md:text-xl',
      '<lg:text-sm',
      '~md:text-base',
      '<xl:text-3xl',
    ], { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      @media (max-width: 999.9px){
      .\\<xl\\:text-3xl{font-size:1.875rem;line-height:2.25rem;}
      }
      @media (max-width: calc(64rem - 0.1px)){
      .\\<lg\\:text-sm{font-size:0.875rem;line-height:1.25rem;}
      }
      @media (min-width: 48rem){
      .md\\:text-xl{font-size:1.25rem;line-height:1.75rem;}
      }
      @media (min-width: 48rem) and (max-width: calc(64rem - 0.1px)){
      .\\~md\\:text-base{font-size:1rem;line-height:1.5rem;}
      }"
    `)
  })

  it('h-screen-* uses verticalBreakpoints', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        breakpoints: {
          sm: '640px',
          md: '768px',
        },
        verticalBreakpoints: {
          sm: '400px',
          md: '500px',
        },
      },
    })

    const { css } = await uno.generate([
      'h-screen-sm',
      'h-screen-md',
      'w-screen-sm',
    ], { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .h-screen-md{height:500px;}
      .h-screen-sm{height:400px;}
      .w-screen-sm{width:640px;}"
    `)
  })

  it('theme for zIndex', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        zIndex: {
          header: '500',
        },
      },
    })

    expect((await uno.generate('z-header', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .z-header{z-index:500;}"
      `)
  })

  it('theme font-size with letter-space', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        fontSize: {
          normal: '24px',
          ls: ['8rem', '1', '2.25rem'],
          obj: [
            '8rem',
            {
              'line-height': '2.25rem',
              'letter-spacing': '-0.02em',
              'font-weight': '700',
            },
          ],
        },
      },
    })

    expect((await uno.generate('text-sm text-normal text-ls text-obj', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .text-ls{font-size:8rem;line-height:1;letter-spacing:2.25rem;}
        .text-normal{font-size:24px;line-height:1;}
        .text-obj{font-size:8rem;line-height:2.25rem;letter-spacing:-0.02em;font-weight:700;}
        .text-sm{font-size:0.875rem;line-height:1.25rem;}"
      `)
  })

  it('override colors differently', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        colors: {
          blue: {
            400: 'rgb(0 0 400)',
          },
        },
        textColor: {
          blue: {
            400: 'rgb(0 0 700)',
          },
        },
      },
    })

    expect((await uno.generate('bg-blue-400 text-blue-400', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .bg-blue-400{--un-bg-opacity:1;background-color:rgb(0 0 400 / var(--un-bg-opacity));}
        .text-blue-400{--un-text-opacity:1;color:rgb(0 0 700 / var(--un-text-opacity));}"
      `)
  })

  it('account custom color for shadow theme', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        colors: {
          blackA7: 'hsla(0, 0%, 0%, 0.169)',
        },
      },
    })

    expect((await uno.generate('shadow-[0_2px_10px] shadow-blackA7', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .shadow-\\[0_2px_10px\\]{--un-shadow:0 2px 10px var(--un-shadow-color);box-shadow:var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow);}
        .shadow-blackA7{--un-shadow-opacity:0.169;--un-shadow-color:hsla(0, 0%, 0%, var(--un-shadow-opacity));}"
      `)
    expect((await uno.generate('shadow-[0_0_7.5rem_0_var(--shadow)]', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .shadow-\\[0_0_7\\.5rem_0_var\\(--shadow\\)\\]{--un-shadow:0 0 7.5rem 0 var(--un-shadow-color, var(--shadow));box-shadow:var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow);}"
      `)

    expect((await uno.generate('shadow-[0_0_7.5rem_0_#000]', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .shadow-\\[0_0_7\\.5rem_0_\\#000\\]{--un-shadow:0 0 7.5rem 0 var(--un-shadow-color, rgb(0 0 0));box-shadow:var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow);}"
      `)
  })

  it('support new color notation using css variables for compatibility', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        colors: {
          primary: 'var(--base-primary, oklch(var(--primary) / <alpha-value>))',
        },
      },
    })

    expect((await uno.generate('bg-primary bg-opacity-50 text-primary text-opacity-50', { preflights: false })).css)
      .toMatchInlineSnapshot(`
      "/* layer: default */
      .bg-primary{--un-bg-opacity:1;background-color:var(--base-primary, oklch(var(--primary) / var(--un-bg-opacity)));}
      .bg-opacity-50{--un-bg-opacity:0.5;}
      .text-primary{--un-text-opacity:1;color:var(--base-primary, oklch(var(--primary) / var(--un-text-opacity)));}
      .text-opacity-50{--un-text-opacity:0.5;}"
    `)

    expect((await uno.generate('bg-primary/50 ring-5 ring-primary ring-opacity-50', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .bg-primary\\/50{background-color:var(--base-primary, oklch(var(--primary) / 0.5));}
        .ring-5{--un-ring-width:5px;--un-ring-offset-shadow:var(--un-ring-inset) 0 0 0 var(--un-ring-offset-width) var(--un-ring-offset-color);--un-ring-shadow:var(--un-ring-inset) 0 0 0 calc(var(--un-ring-width) + var(--un-ring-offset-width)) var(--un-ring-color);box-shadow:var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow);}
        .ring-primary{--un-ring-opacity:1;--un-ring-color:var(--base-primary, oklch(var(--primary) / var(--un-ring-opacity)));}
        .ring-opacity-50{--un-ring-opacity:0.5;}"
      `)

    expect((await uno.generate('border-5 border-primary border-opacity-50', { preflights: false })).css)
      .toMatchInlineSnapshot(`
        "/* layer: default */
        .border-5{border-width:5px;}
        .border-primary{--un-border-opacity:1;border-color:var(--base-primary, oklch(var(--primary) / var(--un-border-opacity)));}
        .border-opacity-50{--un-border-opacity:0.5;}"
      `)
  })

  it('`containers` key of theme', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini(),
      ],
      theme: {
        containers: {
          tablet: '352px',
          desktop: '768px',
        },
      },
    })

    const { css } = await uno.generate([
      '@tablet:text-sm',
      '@desktop/name:text-lg',
    ], { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      @container (min-width: 352px){
      .\\@tablet\\:text-sm{font-size:0.875rem;line-height:1.25rem;}
      }
      @container name (min-width: 768px){
      .\\@desktop\\/name\\:text-lg{font-size:1.125rem;line-height:1.75rem;}
      }"
    `)
  })

  it('quotes attribute values that are not identifiers (#5449)', async () => {
    const { css } = await uno.generate([
      'data-[spacing=0]:ml-1',
      'data-[spacing=\'0\']:ml-2',
      'data-[state=open]:ml-3',
      'aria-[level=2]:ml-4',
      'group-data-[size^=1]:ml-5',
    ], { preflights: false })

    expect(css).toMatchInlineSnapshot(`
      "/* layer: default */
      .aria-\\[level\\=2\\]\\:ml-4[aria-level="2"]{margin-left:1rem;}
      .data-\\[spacing\\=\\'0\\'\\]\\:ml-2[data-spacing='0']{margin-left:0.5rem;}
      .data-\\[spacing\\=0\\]\\:ml-1[data-spacing="0"]{margin-left:0.25rem;}
      .data-\\[state\\=open\\]\\:ml-3[data-state=open]{margin-left:0.75rem;}
      .group[data-size^="1"] .group-data-\\[size\\^\\=1\\]\\:ml-5{margin-left:1.25rem;}"
    `)
  })

  it('nested tagged variants', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini({ preflight: false }),
      ],
    })

    const classes = [
      'group-data-[state=collapsed]:group-data-[variant=inset]:group-data-[label=open]:ml-2',
      'group-data-[state=collapsed]/x-y:group-data-[variant=inset]:group-data-[label=open]:ml-2',
      'group-data-[state=collapsed]:group-data-[variant=inset]/x-y:group-data-[label=open]:ml-2',
      'group-data-[state=collapsed]:group-data-[variant=inset]:group-data-[label=open]/x-y:ml-2',
      'group-data-[state=collapsed]/x-y:group-data-[variant=inset]/x-y:group-data-[label=open]:ml-2',
      'group-data-[state=collapsed]/x-y:group-data-[variant=inset]:group-data-[label=open]/x-y:ml-2',
      'group-data-[state=collapsed]:group-data-[variant=inset]/x-y:group-data-[label=open]/x-y:ml-2',
      'group-data-[state=collapsed]/x-y:group-data-[variant=inset]/x-y:group-data-[label=open]/x-y:ml-2',
    ]

    const { css } = await uno.generate(classes)

    const unmatched = classes.filter(cls => !css.includes(escapeSelector(cls)))
    expect(unmatched).toEqual([])

    const prettified = await prettier.format(css, {
      printWidth: 120,
      parser: 'css',
      plugins: [parserCSS],
    })

    expect(prettified).toMatchInlineSnapshot(`
      "/* layer: default */
      .group[data-state="collapsed"]
        .group\\/x-y[data-variant="inset"][data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\:group-data-\\[variant\\=inset\\]\\/x-y\\:group-data-\\[label\\=open\\]\\/x-y\\:ml-2,
      .group[data-state="collapsed"][data-variant="inset"]
        .group\\/x-y[data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\:group-data-\\[variant\\=inset\\]\\:group-data-\\[label\\=open\\]\\/x-y\\:ml-2,
      .group[data-state="collapsed"][data-variant="inset"][data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\:group-data-\\[variant\\=inset\\]\\:group-data-\\[label\\=open\\]\\:ml-2,
      .group[data-variant="inset"]
        .group\\/x-y[data-state="collapsed"][data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\/x-y\\:group-data-\\[variant\\=inset\\]\\:group-data-\\[label\\=open\\]\\/x-y\\:ml-2,
      .group\\/x-y[data-state="collapsed"]
        .group[data-variant="inset"][data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\/x-y\\:group-data-\\[variant\\=inset\\]\\:group-data-\\[label\\=open\\]\\:ml-2,
      .group\\/x-y[data-state="collapsed"][data-variant="inset"]
        .group[data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\/x-y\\:group-data-\\[variant\\=inset\\]\\/x-y\\:group-data-\\[label\\=open\\]\\:ml-2,
      .group\\/x-y[data-state="collapsed"][data-variant="inset"][data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\/x-y\\:group-data-\\[variant\\=inset\\]\\/x-y\\:group-data-\\[label\\=open\\]\\/x-y\\:ml-2,
      .group\\/x-y[data-variant="inset"]
        .group[data-state="collapsed"][data-label="open"]
        .group-data-\\[state\\=collapsed\\]\\:group-data-\\[variant\\=inset\\]\\/x-y\\:group-data-\\[label\\=open\\]\\:ml-2 {
        margin-left: 0.5rem;
      }
      "
    `)
  })

  // https://github.com/unocss/unocss/issues/4589
  it('nested multiple tagged variants', async () => {
    const uno = await createGenerator({
      presets: [
        presetMini({ preflight: false }),
      ],
    })

    /**
     * - [tw3](https://play.tailwindcss.com/csSNYuI8Bh)
     * - [tw4](https://play.tailwindcss.com/1uWuSBWmzQ)
     */
    const classes = [
      'group-aria-[label=open]:group-data-[variant=inset]:ml-2',
      'group-aria-[label=open]:peer-data-[variant=inset]:ml-2',
      'group-aria-[label=open]:parent-data-[variant=inset]:ml-2',
      'group-aria-[label=open]:previous-data-[variant=inset]:ml-2',
      'group-aria-[label=open]:has-data-[variant=inset]:ml-2',
      'peer-aria-[label=open]:group-data-[variant=inset]:ml-2',
      'peer-aria-[label=open]:peer-data-[variant=inset]:ml-2',
      'peer-aria-[label=open]:parent-data-[variant=inset]:ml-2',
      'peer-aria-[label=open]:previous-data-[variant=inset]:ml-2',
      'peer-aria-[label=open]:has-data-[variant=inset]:ml-2',
      'parent-aria-[label=open]:group-data-[variant=inset]:ml-2',
      'parent-aria-[label=open]:peer-data-[variant=inset]:ml-2',
      'parent-aria-[label=open]:parent-data-[variant=inset]:ml-2',
      'parent-aria-[label=open]:previous-data-[variant=inset]:ml-2',
      'parent-aria-[label=open]:has-data-[variant=inset]:ml-2',
      'previous-aria-[label=open]:group-data-[variant=inset]:ml-2',
      'previous-aria-[label=open]:peer-data-[variant=inset]:ml-2',
      'previous-aria-[label=open]:parent-data-[variant=inset]:ml-2',
      'previous-aria-[label=open]:previous-data-[variant=inset]:ml-2',
      'previous-aria-[label=open]:has-data-[variant=inset]:ml-2',
      'has-aria-[label=open]:group-data-[variant=inset]:ml-2',
      'has-aria-[label=open]:peer-data-[variant=inset]:ml-2',
      'has-aria-[label=open]:parent-data-[variant=inset]:ml-2',
      'has-aria-[label=open]:previous-data-[variant=inset]:ml-2',
      'has-aria-[label=open]:has-data-[variant=inset]:ml-2',
    ]

    const { css } = await uno.generate(classes)

    const unmatched = classes.filter(cls => !css.includes(escapeSelector(cls)))
    expect(unmatched).toEqual([])

    const prettified = await prettier.format(css, {
      printWidth: 120,
      parser: 'css',
      plugins: [parserCSS],
    })

    expect(prettified).toMatchInlineSnapshot(`
      "/* layer: default */
      .group[aria-label="open"] .group-aria-\\[label\\=open\\]\\:has-data-\\[variant\\=inset\\]\\:ml-2:has([data-variant="inset"]),
      .group[aria-label="open"]
        .parent[data-variant="inset"]
        > .group-aria-\\[label\\=open\\]\\:parent-data-\\[variant\\=inset\\]\\:ml-2,
      .group[aria-label="open"] .peer[data-variant="inset"] ~ .group-aria-\\[label\\=open\\]\\:peer-data-\\[variant\\=inset\\]\\:ml-2,
      .group[aria-label="open"]
        .previous[data-variant="inset"]
        + .group-aria-\\[label\\=open\\]\\:previous-data-\\[variant\\=inset\\]\\:ml-2,
      .group[aria-label="open"][data-variant="inset"] .group-aria-\\[label\\=open\\]\\:group-data-\\[variant\\=inset\\]\\:ml-2,
      .group[data-variant="inset"] .has-aria-\\[label\\=open\\]\\:group-data-\\[variant\\=inset\\]\\:ml-2:has([aria-label="open"]),
      .has-aria-\\[label\\=open\\]\\:has-data-\\[variant\\=inset\\]\\:ml-2:has([data-variant="inset"]):has([aria-label="open"]),
      .parent[aria-label="open"][data-variant="inset"] > .parent-aria-\\[label\\=open\\]\\:parent-data-\\[variant\\=inset\\]\\:ml-2,
      .parent[aria-label="open"]
        > .group[data-variant="inset"]
        .parent-aria-\\[label\\=open\\]\\:group-data-\\[variant\\=inset\\]\\:ml-2,
      .parent[aria-label="open"]
        > .parent-aria-\\[label\\=open\\]\\:has-data-\\[variant\\=inset\\]\\:ml-2:has([data-variant="inset"]),
      .parent[aria-label="open"]
        > .peer[data-variant="inset"]
        ~ .parent-aria-\\[label\\=open\\]\\:peer-data-\\[variant\\=inset\\]\\:ml-2,
      .parent[aria-label="open"]
        > .previous[data-variant="inset"]
        + .parent-aria-\\[label\\=open\\]\\:previous-data-\\[variant\\=inset\\]\\:ml-2,
      .parent[data-variant="inset"]
        > .has-aria-\\[label\\=open\\]\\:parent-data-\\[variant\\=inset\\]\\:ml-2:has([aria-label="open"]),
      .peer[aria-label="open"][data-variant="inset"] ~ .peer-aria-\\[label\\=open\\]\\:peer-data-\\[variant\\=inset\\]\\:ml-2,
      .peer[aria-label="open"] ~ .group[data-variant="inset"] .peer-aria-\\[label\\=open\\]\\:group-data-\\[variant\\=inset\\]\\:ml-2,
      .peer[aria-label="open"]
        ~ .parent[data-variant="inset"]
        > .peer-aria-\\[label\\=open\\]\\:parent-data-\\[variant\\=inset\\]\\:ml-2,
      .peer[aria-label="open"] ~ .peer-aria-\\[label\\=open\\]\\:has-data-\\[variant\\=inset\\]\\:ml-2:has([data-variant="inset"]),
      .peer[aria-label="open"]
        ~ .previous[data-variant="inset"]
        + .peer-aria-\\[label\\=open\\]\\:previous-data-\\[variant\\=inset\\]\\:ml-2,
      .peer[data-variant="inset"] ~ .has-aria-\\[label\\=open\\]\\:peer-data-\\[variant\\=inset\\]\\:ml-2:has([aria-label="open"]),
      .previous[aria-label="open"][data-variant="inset"]
        + .previous-aria-\\[label\\=open\\]\\:previous-data-\\[variant\\=inset\\]\\:ml-2,
      .previous[aria-label="open"]
        + .group[data-variant="inset"]
        .previous-aria-\\[label\\=open\\]\\:group-data-\\[variant\\=inset\\]\\:ml-2,
      .previous[aria-label="open"]
        + .parent[data-variant="inset"]
        > .previous-aria-\\[label\\=open\\]\\:parent-data-\\[variant\\=inset\\]\\:ml-2,
      .previous[aria-label="open"]
        + .peer[data-variant="inset"]
        ~ .previous-aria-\\[label\\=open\\]\\:peer-data-\\[variant\\=inset\\]\\:ml-2,
      .previous[aria-label="open"]
        + .previous-aria-\\[label\\=open\\]\\:has-data-\\[variant\\=inset\\]\\:ml-2:has([data-variant="inset"]),
      .previous[data-variant="inset"]
        + .has-aria-\\[label\\=open\\]\\:previous-data-\\[variant\\=inset\\]\\:ml-2:has([aria-label="open"]) {
        margin-left: 0.5rem;
      }
      "
    `)
  })

  it('respects variant order around `*` child combinator', async () => {
    const uno = await createGenerator({
      mergeSelectors: false,
      presets: [
        presetMini(),
      ],
      shortcuts: {
        'child-last': '*:last:p-2',
        'child-pad': '*:p-2',
      },
    })

    const { css } = await uno.generate([
      '*:last:p-2',
      'last:*:p-2',
      '*:hover:p-2',
      'hover:*:p-2',
      'hover:*:focus:p-2',
      '[@media(print)]:*:last:p-2',
      'dark:*:last:p-2',
      'dark:last:*:p-2',
      'hover:*:active:*:focus:p-2',
      '*:data-[avatar]:rounded',
      'data-[avatar]:*:rounded',
      'child-last',
      'hover:child-pad',
    ], { preflights: false })

    expect(css).toContain(`.${escapeSelector('*:last:p-2')} > *:last-child{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('last:*:p-2')}:last-child > *{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('*:hover:p-2')} > *:hover{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('hover:*:p-2')}:hover > *{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('hover:*:focus:p-2')}:hover > *:focus{padding:0.5rem;}`)
    expect(css).toContain(`@media(print){\n.${escapeSelector('[@media(print)]:*:last:p-2')} > *:last-child{padding:0.5rem;}\n}`)
    expect(css).toContain(`.dark .${escapeSelector('dark:*:last:p-2')} > *:last-child{padding:0.5rem;}`)
    expect(css).toContain(`.dark .${escapeSelector('dark:last:*:p-2')}:last-child > *{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('hover:*:active:*:focus:p-2')}:hover > *:active > *:focus{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('*:data-[avatar]:rounded')} > *[data-avatar]{border-radius:0.25rem;}`)
    expect(css).toContain(`.${escapeSelector('data-[avatar]:*:rounded')}[data-avatar] > *{border-radius:0.25rem;}`)
    expect(css).toContain(`.child-last > *:last-child{padding:0.5rem;}`)
    expect(css).toContain(`.hover\\:child-pad:hover > *{padding:0.5rem;}`)
  })

  it('respects variant order around `*` child combinator in `left-to-right` mode', async () => {
    const uno = await createGenerator({
      mergeSelectors: false,
      presets: [
        presetMini(),
      ],
      variantApplyOrder: 'left-to-right',
    })

    const { css } = await uno.generate([
      '*:last:p-2',
      'last:*:p-2',
      'hover:*:focus:p-2',
      '[@media(print)]:*:last:p-2',
    ], { preflights: false })

    expect(css).toContain(`.${escapeSelector('*:last:p-2')} > *:last-child{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('last:*:p-2')}:last-child > *{padding:0.5rem;}`)
    expect(css).toContain(`.${escapeSelector('hover:*:focus:p-2')}:hover > *:focus{padding:0.5rem;}`)
    expect(css).toContain(`@media(print){\n.${escapeSelector('[@media(print)]:*:last:p-2')} > *:last-child{padding:0.5rem;}\n}`)
  })

  describe('custom separators', () => {
    it('supports separators: [\'__\'] for literal colon variants and separator-dependent variants', async () => {
      const uno = await createGenerator({
        presets: [
          presetMini(),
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
        '[&_p]__text-red',
      ], { preflights: false })

      expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:opacity-0')}{opacity:0;}\n.${escapeSelector('hover__starting:opacity-0')}:hover{opacity:0;}\n}`)
      expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}\n.${escapeSelector('hover__min-[600px]:flex')}:hover{display:flex;}\n}`)
      expect(css).toContain(`@media (max-width: 600px){\n.${escapeSelector('max-[600px]:hidden')}{display:none;}\n}`)
      expect(css).toContain('@media (min-width: 640px){\n.sm__flex{display:flex;}\n}')
      expect(css).toContain(`.${escapeSelector('[&_p]__text-red')} p{`)

      const nonMatching = await uno.generate(['hover:p-4', 'sm:flex'], { preflights: false })
      expect(nonMatching.css).toBe('')
    })

    it('supports separators: [\'-\']', async () => {
      const uno = await createGenerator({
        presets: [
          presetMini(),
        ],
        separators: ['-'],
      })

      const { css } = await uno.generate([
        'starting:flex',
        'starting:opacity-0',
        'min-[600px]:flex',
      ], { preflights: false })

      expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:flex')}{display:flex;}\n.${escapeSelector('starting:opacity-0')}{opacity:0;}\n}`)
      expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}\n}`)
    })

    it('falls back to default separators when separators: []', async () => {
      const uno = await createGenerator({
        presets: [
          presetMini(),
        ],
        separators: [],
      })

      const { css } = await uno.generate([
        'starting:opacity-0',
        'min-[600px]:flex',
      ], { preflights: false })

      expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:opacity-0')}{opacity:0;}`)
      expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}`)
    })
  })
})

describe('preset-mini fraction utilities', () => {
  it('does not generate CSS for a malformed fraction', async () => {
    const { css } = await uno.generate(
      ['w-1/2', 'w-0/2', 'w-1/0', 'w-1/2/3'],
      { preflights: false },
    )

    expect(css).toContain(`.${escapeSelector('w-1/2')}{width:50%;}`)
    expect(css).toContain(`.${escapeSelector('w-0/2')}{width:0;}`)
    // a zero denominator used to emit `width:Infinity%`, and the extra
    // segment of `w-1/2/3` was silently dropped
    expect(css).not.toContain('Infinity')
    expect(css).not.toContain(escapeSelector('w-1/2/3'))
  })
})
