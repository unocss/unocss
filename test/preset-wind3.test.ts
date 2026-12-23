import { createGenerator, escapeSelector } from '@unocss/core'
import presetWind3 from '@unocss/preset-wind3'
import { describe, expect, it } from 'vitest'
import { nonTargets, targets, targets2, targetsWithThemes } from './assets/preset-wind3-targets'

const uno = await createGenerator({
  presets: [
    presetWind3({
      dark: 'media',
    }),
  ],
  theme: {
    colors: {
      custom: {
        a: 'var(--custom)',
        b: 'rgba(var(--custom), %alpha)',
        c: 'rgba(var(--custom-c) / %alpha)',
        d: 'hsl(var(--custom-d), %alpha)',
        e: 'hsl(var(--custom-e) / <alpha-value>)',
        f: 'lch(var(--custom-f) / <alpha-value>)',
      },
      info: 'hsl(200.1, 100%, 54.3%)',
    },
    data: {
      dropdown: 'data-bs-toggle="dropdown"',
    },
    container: {
      center: true,
      padding: {
        'DEFAULT': '1rem',
        'sm': '2rem',
        'lg': '4rem',
        'xl': '5rem',
        '2xl': '6rem',
      },
    },
  },
})

it('targets', async () => {
  const code = [
    ...targets,
    ...targetsWithThemes,
  ].join(' ')
  const { css } = await uno.generate(code, { preflights: false })
  const { css: css2 } = await uno.generate(code, { preflights: false })

  const unmatched = []
  for (const i of targets) {
    if (!css.includes(escapeSelector(i)))
      unmatched.push(i)
  }
  expect(unmatched).toEqual([])
  await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-targets.css')
  expect(css).toEqual(css2)
})

it('targets 2', async () => {
  const code = targets2.join(' ')
  const { css } = await uno.generate(code, { preflights: false })
  const { css: css2 } = await uno.generate(code, { preflights: false })

  await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-targets-2.css')
  expect(css).toEqual(css2)
})

it('non-targets', async () => {
  const code = nonTargets.join(' ')
  const { css, matched } = await uno.generate(code, { preflights: false })

  expect(Array.from(matched)).toEqual([])
  expect(css).toBe('')
})

it('blend mode global keywords', async () => {
  const { css } = await uno.generate([
    'bg-blend-inherit',
    'bg-blend-unset',
    'mix-blend-revert',
    'mix-blend-unset',
  ].join(' '), { preflights: false })

  expect(css).toContain('background-blend-mode:inherit')
  expect(css).toContain('background-blend-mode:unset')
  expect(css).toContain('mix-blend-mode:revert')
  expect(css).toContain('mix-blend-mode:unset')
})

it('custom var prefix', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3({
        variablePrefix: 'hi-',
      }),
    ],
  })

  const { css } = await uno.generate([
    'text-opacity-50',
    'text-red',
    'scale-100',
  ].join(' '), { preflights: false })

  await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-custom-var-prefix.css')
})

it('empty prefix', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3({
        variablePrefix: '',
      }),
    ],
  })

  const { css } = await uno.generate([
    'text-opacity-50',
    'text-red',
    'scale-100',
  ].join(' '), { preflights: false })

  await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-empty-prefix.css')
})

it('define breakpoints with irregular sorting', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
    theme: {
      breakpoints: {
        'xxs': '320px',
        'sm': '640px',
        'xs': '480px',
        'xl': '1280px',
        '2xl': '1536px',
        'md': '768px',
        'lg': '1024px',
      },
      container: {
        center: true,
        padding: {
          'DEFAULT': '1rem',
          'xl': '5rem',
          '2xl': '6rem',
        },
      },
    },
  })

  expect((await uno.generate('2xl:container', { preflights: false })).css)
    .toMatchInlineSnapshot(`
      "/* layer: shortcuts */
      @media (min-width: 1536px){
      .\\32 xl\\:container{max-width:1536px;margin-left:auto;margin-right:auto;padding-left:6rem;padding-right:6rem;}
      }"
    `)
})

it('containers', async () => {
  const targets = [
    'container',
    'md:container',
    'lg:container',
  ]
  const nonTargets = [
    '__container',
  ]
  const { css, matched } = await uno.generate(new Set([
    ...targets,
    ...nonTargets,
  ]), { preflights: false })

  expect(matched).toEqual(new Set(targets))
  await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-containers.css')
})

it('centered containers', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
    theme: {
      container: {
        center: true,
      },
    },
  })

  const targets = [
    'container',
    'md:container',
    'lg:container',
  ]
  const { css, matched } = await uno.generate(new Set(targets), { preflights: false })

  expect(matched).toEqual(new Set(targets))
  await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-containers-centered.css')
})

it('containers with max width', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
    theme: {
      container: {
        maxWidth: {
          sm: '540px',
          md: '720px',
          lg: '960px',
          xl: '1140px',
          xxl: '1320px',
        },
      },
    },
  })

  const targets = [
    'container',
    'md:container',
    'lg:container',
  ]

  const { css, matched } = await uno.generate(new Set(targets), { preflights: false })

  expect(matched).toEqual(new Set(targets))
  await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-containers-max-width.css')
})

describe('important', () => {
  it('keeps the default output of `mix-*` stacked with `!`', async () => {
    const { css } = await uno.generate('mix-tint-50:!bg-red', { preflights: false })
    expect(css).toContain('background-color:rgb(248 113 113 / var(--un-bg-opacity)) !important')
  })

  it(`should add " !important" at the end when "true" unless it's already marked important`, async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3({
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

    await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-important-true.css')
  })

  it(`should prefix selector with provided important string and wrap the original selector in ":is()"`, async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3({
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

    await expect(css).toMatchFileSnapshot('./assets/output/preset-wind3-important-string.css')
  })
})

it('respects variant order around `*` child combinator', async () => {
  const uno = await createGenerator({
    mergeSelectors: false,
    presets: [
      presetWind3(),
    ],
  })

  const { css } = await uno.generate([
    '*:last:p-2',
    'last:*:p-2',
    'hover:*:focus:p-2',
    '[@media(print)]:*:last:p-2',
    'dark:*:last:p-2',
    'dark:last:*:p-2',
  ], { preflights: false })

  expect(css).toContain(`.${escapeSelector('*:last:p-2')} > *:last-child{padding:0.5rem;}`)
  expect(css).toContain(`.${escapeSelector('last:*:p-2')}:last-child > *{padding:0.5rem;}`)
  expect(css).toContain(`.${escapeSelector('hover:*:focus:p-2')}:hover > *:focus{padding:0.5rem;}`)
  expect(css).toContain(`@media(print){\n.${escapeSelector('[@media(print)]:*:last:p-2')} > *:last-child{padding:0.5rem;}\n}`)
  expect(css).toContain(`.dark .${escapeSelector('dark:*:last:p-2')} > *:last-child{padding:0.5rem;}`)
  expect(css).toContain(`.dark .${escapeSelector('dark:last:*:p-2')}:last-child > *{padding:0.5rem;}`)
})

describe('custom separators', () => {
  it('supports separators: [\':\'] for space, divide, and placeholder modifier', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
      separators: [':'],
    })

    const { css } = await uno.generate([
      'space-x-4',
      'divide-y',
      'hover:space-x-4',
    ], { preflights: false })

    expect(css).toContain('.space-x-4>:not([hidden])~:not([hidden]){')
    expect(css).toContain('.divide-y>:not([hidden])~:not([hidden]){')
    expect(css).toContain(`.${escapeSelector('hover:space-x-4')}:hover>:not([hidden])~:not([hidden]){`)

    const matched = await uno.matchVariants('placeholder-red-500')
    expect(matched[0][1]).toBe('placeholder-$ placeholder-red-500')
  })

  it('supports separators: [\'__\'] for literal colon variants and separator-dependent variants', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
      separators: ['__'],
    })

    const { css } = await uno.generate([
      'starting:opacity-0',
      'min-[600px]:flex',
      'max-[600px]:hidden',
      'hover__starting:opacity-0',
      'hover__min-[600px]:flex',
      'space-x-4',
      'divide-y',
      'sm__flex',
      'hover__p-4',
      'mix-tint-50__text-red',
      '[&_p]__text-red',
    ], { preflights: false })

    expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:opacity-0')}{opacity:0;}\n.${escapeSelector('hover__starting:opacity-0')}:hover{opacity:0;}\n}`)
    expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}\n.${escapeSelector('hover__min-[600px]:flex')}:hover{display:flex;}\n}`)
    expect(css).toContain(`@media (max-width: 600px){\n.${escapeSelector('max-[600px]:hidden')}{display:none;}\n}`)
    expect(css).toContain('.space-x-4>:not([hidden])~:not([hidden]){')
    expect(css).toContain('.divide-y>:not([hidden])~:not([hidden]){')
    expect(css).toContain('@media (min-width: 640px){\n.sm__flex{display:flex;}\n}')
    expect(css).toContain('.hover__p-4:hover{padding:1rem;}')
    expect(css).toContain('.mix-tint-50__text-red{')
    expect(css).toContain(`.${escapeSelector('[&_p]__text-red')} p{`)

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
        presetWind3(),
      ],
      separators,
    })

    const { css } = await uno.generate([
      'starting:flex',
      'starting:opacity-0',
      'min-[600px]:flex',
      'space-x-4',
      'divide-y',
      'placeholder-red-500',
      'placeholder-op90',
    ], { preflights: false })

    expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:flex')}{display:flex;}\n.${escapeSelector('starting:opacity-0')}{opacity:0;}\n}`)
    expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}\n}`)
    expect(css).toContain('.space-x-4>:not([hidden])~:not([hidden]){')
    expect(css).toContain('.divide-y>:not([hidden])~:not([hidden]){')
    expect(css).toContain('.placeholder-red-500::placeholder{')
    expect(css).toContain('.placeholder-op90::placeholder{--un-placeholder-opacity:0.9;}')
  })

  it('falls back to default separators when separators: []', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
      separators: [],
    })

    const { css } = await uno.generate([
      'space-x-4',
      'divide-y',
      'starting:opacity-0',
      'min-[600px]:flex',
      'placeholder-red-500',
    ], { preflights: false })

    expect(css).toContain('.space-x-4>:not([hidden])~:not([hidden]){')
    expect(css).toContain('.divide-y>:not([hidden])~:not([hidden]){')
    expect(css).toContain(`@starting-style{\n.${escapeSelector('starting:opacity-0')}{opacity:0;}`)
    expect(css).toContain(`@media (min-width: 600px){\n.${escapeSelector('min-[600px]:flex')}{display:flex;}`)
    expect(css).toContain('.placeholder-red-500::placeholder{')
  })
})

it('does not merge arbitrary vendor-prefixed pseudo selectors across engines (#4872)', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
  })

  const { css } = await uno.generate([
    '[&::-webkit-slider-runnable-track]:bg-slate-300',
    '[&::-webkit-slider-runnable-track]:h-full',
    '[&::-webkit-slider-thumb]:h-full',
    '[&::-moz-range-track]:bg-slate-300',
    '[&::-moz-range-track]:h-full',
    '[&::-moz-range-thumb]:h-full',
    'h-full',
  ], { preflights: false })

  expect(css).toContain('.h-full{height:100%;}')
  expect(css).toContain(`.${escapeSelector('[&::-webkit-slider-runnable-track]:h-full')}::-webkit-slider-runnable-track{height:100%;}`)
  expect(css).toContain(`.${escapeSelector('[&::-webkit-slider-thumb]:h-full')}::-webkit-slider-thumb{height:100%;}`)
  expect(css).toContain(`.${escapeSelector('[&::-moz-range-track]:h-full')}::-moz-range-track{height:100%;}`)
  expect(css).toContain(`.${escapeSelector('[&::-moz-range-thumb]:h-full')}::-moz-range-thumb{height:100%;}`)
  expect(css).toContain(`.${escapeSelector('[&::-webkit-slider-runnable-track]:bg-slate-300')}::-webkit-slider-runnable-track{`)
  expect(css).toContain(`.${escapeSelector('[&::-moz-range-track]:bg-slate-300')}::-moz-range-track{`)
  expect(css).not.toMatch(/::-moz-[^,{]+,/)
  expect(css).not.toMatch(/::-webkit-[^,{]+,/)
})
