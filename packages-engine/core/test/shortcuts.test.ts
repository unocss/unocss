import { createGenerator } from '@unocss/core'
import presetWind3 from '@unocss/preset-wind3'
import presetWind4 from '@unocss/preset-wind4'
import parserCSS from 'prettier/parser-postcss'
import prettier from 'prettier/standalone'
import { describe, expect, it } from 'vitest'

describe('shortcuts', async () => {
  const uno = await createGenerator({
    shortcuts: [
      {
        sh1: 'px-2 py-3 sh3',
        sh2: 'hover:text-lg text-sm text-lg',
        sh3: 'sm:m-2 m-3',
      },
      {
        btn: 'mr-10',
        btn1: 'ml-10 btn',
        btn2: 'sh1 btn1',
      },
      {
        btn: 'mr-8',
        primary: 'text-orange-800 bg-white',
        accent: 'text-cyan-800 bg-black',
        btn3: 'primary hover:(accent underline) focus:border',
      },
      [
        /^button-(\d)$/,
        ([, d]) => [`px${(+d) * 3}`, `py${(+d) * 2}`],
      ],
      ['bad-one', 'p2 unmatched'],
      ['transform-duplicated', 'translate-x-1 translate-y-2 scale-4 hover:scale-2 active:scale-x-4'],
      ['shortcut-hover-active-1', 'focus:bg-green-300 hover:bg-green-300 active:bg-green-300'],
      ['shortcut-hover-active-2', 'focus:bg-red-300 hover:bg-yellow-300 active:bg-blue-300'],
      ['loading', 'animate-spin duration-1000'],
      [
        'shortcut-inline-body',
        [
          'p2',
          { margin: '3px' },
        ],
      ],
      [
        'shortcut-only-inline-body',
        [
          { margin: '3px' },
          { padding: '0.5rem' },
        ],
      ],
      [
        'shortcut-inline-mutiple-body',
        [
          'p2 fw-normal',
          { margin: '3px' },
        ],
      ],
      [
        'shortcut-inline-mutiple-nest-body',
        [
          'p2 fw-normal btn',
          { margin: '3px' },
        ],
      ],
      [
        /^shortcut-inline-dynamic-(\d)$/,
        ([,d]) => [
          `p${d} text-${d}px`,
          { margin: `${d}px` },
        ],
      ],
      {
        'test': 'focus:text-green',
        'test-last': 'focus:text-blue',
      },
      {
        'space-default': 'space-y-2 dark:space-y-4',
        'divide-default': 'divide-[#000000] dark:divide-[#33334a]',
      },
      { 'test-inline-body-with-variant': 'dark:shortcut-only-inline-body text-red' },
    ],
    presets: [
      presetWind3(),
    ],
    rules: [
      [
        /^with-no-merge$/,
        (_, ctx) => [
          {
            'no-merge': 1,
            [ctx.symbols.shortcutsNoMerge]: true,
          },
          {
            merged: 1,
          },
        ],
      ],
      [
        'merge-candidate',
        { merged: 1 },
      ],
    ],
  })

  it('static', async () => {
    const { css } = await uno.generate('sh1 sh2 focus:sh2 sh3', { preflights: false })
    await expect(css).toMatchFileSnapshot('./assets/output/shortcuts-static.css')
  })

  it('nesting static', async () => {
    const { css } = await uno.generate('btn1 btn btn2', { preflights: false })
    await expect(css).toMatchFileSnapshot('./assets/output/shortcuts-nesting-static.css')
  })

  it('dynamic', async () => {
    const { css } = await uno.generate('button-1 button-2', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .button-1{padding-left:0.75rem;padding-right:0.75rem;padding-top:0.5rem;padding-bottom:0.5rem;}
      .button-2{padding-left:1.5rem;padding-right:1.5rem;padding-top:1rem;padding-bottom:1rem;}"
    `)
  })

  it('merge transform-duplicated', async () => {
    const { css } = await uno.generate('transform-duplicated', { preflights: false })
    const prettified = await prettier.format(css, {
      parser: 'css',
      plugins: [parserCSS],
    })
    await expect(prettified).toMatchFileSnapshot('./assets/output/shortcuts-transform-duplicated.css')
  })

  it('no-merge', async () => {
    const { css } = await uno.generate('with-no-merge merge-candidate', { preflights: false })
    await expect(css).toMatchFileSnapshot('./assets/output/shortcuts-no-merge.css')
  })

  it('variant order', async () => {
    const { css } = await uno.generate('shortcut-hover-active-1', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .shortcut-hover-active-1:hover{--un-bg-opacity:1;background-color:rgb(134 239 172 / var(--un-bg-opacity));}
      .shortcut-hover-active-1:focus{--un-bg-opacity:1;background-color:rgb(134 239 172 / var(--un-bg-opacity));}
      .shortcut-hover-active-1:active{--un-bg-opacity:1;background-color:rgb(134 239 172 / var(--un-bg-opacity));}"
    `)
  })

  it('variant order 1', async () => {
    const { css } = await uno.generate('shortcut-hover-active-2', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .shortcut-hover-active-2:hover{--un-bg-opacity:1;background-color:rgb(253 224 71 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:focus{--un-bg-opacity:1;background-color:rgb(252 165 165 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:active{--un-bg-opacity:1;background-color:rgb(147 197 253 / var(--un-bg-opacity));}"
    `)
  })

  it('variant order 2', async () => {
    const { css } = await uno.generate('shortcut-hover-active-2 uno-layer-shortcuts:bg-red-300', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .uno-layer-shortcuts\\:bg-red-300{--un-bg-opacity:1;background-color:rgb(252 165 165 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:hover{--un-bg-opacity:1;background-color:rgb(253 224 71 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:focus{--un-bg-opacity:1;background-color:rgb(252 165 165 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:active{--un-bg-opacity:1;background-color:rgb(147 197 253 / var(--un-bg-opacity));}"
    `)
  })

  it('variant order 3', async () => {
    const { css } = await uno.generate('shortcut-hover-active-2 uno-layer-shortcuts:bg-yellow-300', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .uno-layer-shortcuts\\:bg-yellow-300{--un-bg-opacity:1;background-color:rgb(253 224 71 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:hover{--un-bg-opacity:1;background-color:rgb(253 224 71 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:focus{--un-bg-opacity:1;background-color:rgb(252 165 165 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:active{--un-bg-opacity:1;background-color:rgb(147 197 253 / var(--un-bg-opacity));}"
    `)
  })

  it('variant order 4', async () => {
    const { css } = await uno.generate('shortcut-hover-active-2 uno-layer-shortcuts:bg-blue-300', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .uno-layer-shortcuts\\:bg-blue-300{--un-bg-opacity:1;background-color:rgb(147 197 253 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:hover{--un-bg-opacity:1;background-color:rgb(253 224 71 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:focus{--un-bg-opacity:1;background-color:rgb(252 165 165 / var(--un-bg-opacity));}
      .shortcut-hover-active-2:active{--un-bg-opacity:1;background-color:rgb(147 197 253 / var(--un-bg-opacity));}"
    `)
  })

  it('animate', async () => {
    const { css } = await uno.generate('loading', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .loading{animation:spin 1s linear infinite;transition-duration:1000ms;}
      /* layer: default */
      @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}"
    `)
  })

  it('shortcut of nested pseudo', async () => {
    const { css } = await uno.generate('btn3 focus:btn3 hover:btn3 focus:hover:btn3', { preflights: false })
    await expect(css).toMatchFileSnapshot('./assets/output/shortcuts-nested-pseudo.css')
  })

  it('shortcut with inline body', async () => {
    const { css } = await uno.generate(`
      shortcut-inline-body
      hover:shortcut-inline-body
      shortcut-inline-dynamic-1
      shortcut-inline-dynamic-2
    `, { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .shortcut-inline-body{padding:0.5rem;margin:3px;}
      .shortcut-inline-dynamic-1{padding:0.25rem;font-size:1px;margin:1px;}
      .shortcut-inline-dynamic-2{padding:0.5rem;font-size:2px;margin:2px;}
      .hover\\:shortcut-inline-body:hover{padding:0.5rem;margin:3px;}"
    `)
  })

  it('shortcut order', async () => {
    const { css } = await uno.generate('test test-last', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .test:focus{--un-text-opacity:1;color:rgb(74 222 128 / var(--un-text-opacity));}
      .test-last:focus{--un-text-opacity:1;color:rgb(96 165 250 / var(--un-text-opacity));}"
    `)
  })

  it('divide', async () => {
    const { css } = await uno.generate('divide-y divide-default', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .dark .divide-default>:not([hidden])~:not([hidden]){--un-divide-opacity:1;border-color:rgb(51 51 74 / var(--un-divide-opacity));}
      .divide-default>:not([hidden])~:not([hidden]){--un-divide-opacity:1;border-color:rgb(0 0 0 / var(--un-divide-opacity));}
      /* layer: default */
      .divide-y>:not([hidden])~:not([hidden]){--un-divide-y-reverse:0;border-top-width:calc(1px * calc(1 - var(--un-divide-y-reverse)));border-bottom-width:calc(1px * var(--un-divide-y-reverse));}"
    `)
  })

  it('space', async () => {
    const { css } = await uno.generate('space-x-2px space-default', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .dark .space-default>:not([hidden])~:not([hidden]){--un-space-y-reverse:0;margin-top:calc(1rem * calc(1 - var(--un-space-y-reverse)));margin-bottom:calc(1rem * var(--un-space-y-reverse));}
      .space-default>:not([hidden])~:not([hidden]){--un-space-y-reverse:0;margin-top:calc(0.5rem * calc(1 - var(--un-space-y-reverse)));margin-bottom:calc(0.5rem * var(--un-space-y-reverse));}
      /* layer: default */
      .space-x-2px>:not([hidden])~:not([hidden]){--un-space-x-reverse:0;margin-left:calc(2px * calc(1 - var(--un-space-x-reverse)));margin-right:calc(2px * var(--un-space-x-reverse));}"
    `)
  })

  it('layer', async () => {
    const { css } = await uno.generate('uno-layer-l1:sh1 sh2 focus:uno-layer-l2:sh2 uno-layer-l3:sh3', { preflights: false })
    await expect(css).toMatchFileSnapshot('./assets/output/shortcuts-layer.css')
  })

  it('inline multiple body', async () => {
    const { css } = await uno.generate('shortcut-inline-mutiple-body', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .shortcut-inline-mutiple-body{padding:0.5rem;font-weight:400;margin:3px;}"
    `)

    const { css: css2 } = await uno.generate('shortcut-inline-mutiple-nest-body', { preflights: false })
    expect(css2).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .shortcut-inline-mutiple-nest-body{margin-right:2rem;padding:0.5rem;font-weight:400;margin:3px;}"
    `)
  })

  it('nested shortcut keeps the class name used by an arbitrary variant', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
      shortcuts: {
        btn: 'mr-10',
        card: '[&_.btn]:btn',
      },
    })

    const { css } = await uno.generate(['card'], { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .card .btn{margin-right:2.5rem;}"
    `)
  })

  it('inline only body with variants', async () => {
    const { css } = await uno.generate('test-inline-body-with-variant', { preflights: false })
    expect(css).toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      .test-inline-body-with-variant{--un-text-opacity:1;color:rgb(248 113 113 / var(--un-text-opacity));}
      .dark .test-inline-body-with-variant{margin:3px;padding:0.5rem;}"
    `)
  })

  it.each([
    ['wind3', 'bg-gray-200 hover:bg-gray-300 active:bg-blue active:scale-95', presetWind3],
    ['wind3', 'bg-gray-200 hover:bg-gray-300 hover:text-white active:bg-blue', presetWind3],
    ['wind4', 'bg-gray-200 hover:bg-gray-300 active:bg-blue active:text-white', presetWind4],
    ['wind4', 'bg-gray-200 hover:bg-gray-300 hover:text-white active:bg-blue', presetWind4],
  ])('%s: a shortcut keeps base, hover, then active in variant order: %s', async (_, classes, preset) => {
    const uno = await createGenerator({
      presets: [
        preset() as any,
      ],
      shortcuts: { btn: classes },
    })
    const { css } = await uno.generate('btn', { preflights: false })
    const base = css.indexOf('.btn{')
    const hover = css.indexOf('.btn:hover{')
    const active = css.indexOf('.btn:active{')

    expect(base).toBeGreaterThan(-1)
    expect(hover).toBeGreaterThan(base)
    expect(active).toBeGreaterThan(hover)
  })

  it.each([
    ['[&[aria-selected=true]]:(bg-red/oklab text-blue/oklab)', '[&[aria-selected=true]]:bg-red/oklab [&[aria-selected=true]]:text-blue/oklab'],
    ['hover:([&[aria-selected=true]]:bg-red/oklab text-blue/oklab)', 'hover:[&[aria-selected=true]]:bg-red/oklab hover:text-blue/oklab'],
    ['[&[aria-selected=true]]:(bg-accent/9/oklab text-accent-strong/oklab)', '[&[aria-selected=true]]:bg-accent/9/oklab [&[aria-selected=true]]:text-accent-strong/oklab'],
  ])('attribute selector groups generate the expanded shortcut CSS: %s', async (grouped, expanded) => {
    const theme = {
      colors: {
        'accent': 'light-dark(#a65e2b, #c99076)',
        'accent-strong': 'light-dark(#a64f4f, #cb7676)',
      },
    }
    const uno = await createGenerator({
      presets: [
        presetWind4() as any,
      ],
      theme,
      shortcuts: { button: grouped },
    })
    const reference = await createGenerator({
      presets: [
        presetWind4() as any,
      ],
      theme,
      shortcuts: { button: expanded },
    })
    const { css } = await uno.generate('button', { preflights: false })
    const { css: expected } = await reference.generate('button', { preflights: false })
    expect(css).toBe(expected)
    expect(css).toContain('[aria-selected=true]')
    expect(css).toContain('background-color:color-mix(in oklab,')
    expect(css).toMatch(/[;{]color:color-mix\(in oklab,/)
    await prettier.format(css, {
      parser: 'css',
      plugins: [parserCSS],
    })
  })

  it('distributes shortcut variants across comma-separated arbitrary variant selectors', async () => {
    const unoWind4 = await createGenerator({
      presets: [
        presetWind4(),
      ],
      shortcuts: {
        someutil: 'bg-red hover:bg-blue',
        pseudoel: 'before:content-["a"]',
        darkutil: 'dark:bg-blue',
      },
    })

    const { css: cssHover } = await unoWind4.generate('[&>p,&>span]:someutil', { preflights: false })
    expect(cssHover).toContain('.\\[\\&\\>p\\,\\&\\>span\\]\\:someutil>p,.\\[\\&\\>p\\,\\&\\>span\\]\\:someutil>span{')
    expect(cssHover).toContain('.\\[\\&\\>p\\,\\&\\>span\\]\\:someutil>p:hover,.\\[\\&\\>p\\,\\&\\>span\\]\\:someutil>span:hover{')

    const { css: cssPseudo } = await unoWind4.generate('[&>p,&>span]:pseudoel', { preflights: false })
    expect(cssPseudo).toContain('.\\[\\&\\>p\\,\\&\\>span\\]\\:pseudoel>p::before,.\\[\\&\\>p\\,\\&\\>span\\]\\:pseudoel>span::before{')

    const { css: cssDark } = await unoWind4.generate('[&>p,&>span]:darkutil', { preflights: false })
    expect(cssDark).toContain('.dark .\\[\\&\\>p\\,\\&\\>span\\]\\:darkutil>p,.dark .\\[\\&\\>p\\,\\&\\>span\\]\\:darkutil>span{')

    const { css: cssGroup } = await unoWind4.generate('group-hover:[&>p,&>span]:group-focus:bg-blue', { preflights: false })
    expect(cssGroup).toContain('.group:hover:focus .group-hover\\:\\[\\&\\>p\\,\\&\\>span\\]\\:group-focus\\:bg-blue>p,.group:hover:focus .group-hover\\:\\[\\&\\>p\\,\\&\\>span\\]\\:group-focus\\:bg-blue>span{')

    const unoWind3 = await createGenerator({
      presets: [
        presetWind3(),
      ],
      shortcuts: {
        someutil: 'bg-red hover:bg-blue',
        pseudoel: 'before:content-["a"]',
        darkutil: 'dark:bg-blue',
        childutil: '*:bg-blue',
      },
    })

    const { css: cssWind3Hover } = await unoWind3.generate('[&>p,&>span]:someutil', { preflights: false })
    expect(cssWind3Hover).toContain('.\\[\\&\\>p\\,\\&\\>span\\]\\:someutil:hover>p,.\\[\\&\\>p\\,\\&\\>span\\]\\:someutil:hover>span{')

    const { css: cssWind3Pseudo } = await unoWind3.generate('[&>p,&>span]:pseudoel', { preflights: false })
    expect(cssWind3Pseudo).toContain('.\\[\\&\\>p\\,\\&\\>span\\]\\:pseudoel>p::before,.\\[\\&\\>p\\,\\&\\>span\\]\\:pseudoel>span::before{')

    const { css: cssWind3Dark } = await unoWind3.generate('[&>p,&>span]:darkutil', { preflights: false })
    expect(cssWind3Dark).toContain('.dark .\\[\\&\\>p\\,\\&\\>span\\]\\:darkutil>p,.dark .\\[\\&\\>p\\,\\&\\>span\\]\\:darkutil>span{')

    const { css: cssWind3Child } = await unoWind3.generate('[&>p,&>span]:childutil', { preflights: false })
    expect(cssWind3Child).toContain('.\\[\\&\\>p\\,\\&\\>span\\]\\:childutil>p > *,.\\[\\&\\>p\\,\\&\\>span\\]\\:childutil>span > *{')
  })

  it.each([
    ['wind3', presetWind3],
    ['wind4', presetWind4],
  ])('%s: hoists theme mode variants inside shortcuts to the top level (#4728)', async (_, preset) => {
    const uno = await createGenerator({
      presets: [
        preset() as any,
      ],
      shortcuts: {
        'custom-shortcut': 'text-lg text-red dark:text-blue light:text-green',
        'nested-shortcut': 'group-hover:custom-shortcut',
        'inline-dark': [
          { color: 'red' },
          'dark:inline-blue',
        ],
        'inline-blue': [
          { color: 'blue' },
        ],
      },
    })

    const { css: directCss } = await uno.generate('group-hover:custom-shortcut', { preflights: false })
    expect(directCss).toContain('.dark .group:hover .group-hover\\:custom-shortcut{')
    expect(directCss).toContain('.light .group:hover .group-hover\\:custom-shortcut{')
    expect(directCss).not.toContain('.group:hover .dark')
    expect(directCss).not.toContain('.group:hover .light')

    const { css: nestedCss } = await uno.generate('nested-shortcut group-hover:inline-dark', { preflights: false })
    expect(nestedCss).toContain('.dark .group:hover .nested-shortcut{')
    expect(nestedCss).toContain('.light .group:hover .nested-shortcut{')
    expect(nestedCss).toContain('.dark .group:hover .group-hover\\:inline-dark{')
    expect(nestedCss).not.toContain('.group:hover .dark')
  })
})
