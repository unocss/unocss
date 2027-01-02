import type { UserConfig } from '@unocss/core'
import { mkdtemp, realpath, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, normalize } from 'node:path'
import { escapeSelector } from '@unocss/core'
import postcssPlugin from '@unocss/postcss'
import presetWind from '@unocss/preset-wind'
import presetWind4 from '@unocss/preset-wind4'
import postcss from 'postcss'
import { describe, expect, it, vi } from 'vitest'
import { targets } from './assets/preset-wind3-targets'

const config: UserConfig = {
  content: {
    filesystem: [
      './test/assets/preset-wind-targets.ts',
    ],
    inline: [
      {
        code: targets.join(' '),
        id: 'targets.html',
      },
    ],
  },
  presets: [
    presetWind({
      dark: 'media',
    }),
  ],
  theme: {
    colors: {
      custom: {
        a: 'var(--custom)',
        b: 'rgba(var(--custom), %alpha)',
      },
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
}

function pcss() {
  return postcss(
    postcssPlugin({
      content: [
        './test/assets/preset-wind-targets.ts',
        {
          raw: targets.join(' '),
          extension: 'html',
        },
      ],
      configOrPath: config,
    }),
  )
}

function pcssLite() {
  return postcss(
    postcssPlugin({
      configOrPath: {
        content: {
          filesystem: [],
          inline: [
            {
              code: '<div class="relative p4 test example">',
              id: 'inline.html',
            },
          ],
        },
        presets: [
          presetWind(),
          {
            rules: [
              [
                'example',
                { color: 'red' },
                { layer: 'my-layer' },
              ],
            ],
          },
        ],
        shortcuts: {
          test: 'p5',
        },
      } as UserConfig,
    }),
  )
}

function pcssScreen(config: UserConfig, directiveName = 'screen') {
  return postcss(
    postcssPlugin({
      directiveMap: { screen: directiveName },
      configOrPath: {
        content: { filesystem: [], inline: [] },
        ...config,
      },
    }),
  )
}

const file = 'style.css'
const processOptions = { from: file, to: file }

describe('postcss', () => {
  it('@unocss', async () => {
    const { css } = await pcss().process('@unocss;', processOptions)

    const unmatched = []
    for (const i of targets) {
      if (!css.includes(escapeSelector(i)))
        unmatched.push(i)
    }
    expect(unmatched).toEqual([])
    expect(css).toMatchSnapshot()
  })

  it('@unocss layers', async () => {
    const { css } = await pcssLite().process('@unocss shortcuts, default;@unocss preflights;@unocss;', processOptions)

    expect(css).toMatchSnapshot()
  })

  it('@unocss all layers', async () => {
    const { css } = await pcssLite().process('@unocss preflights;@unocss all;', processOptions)

    expect(css).toMatchSnapshot()
  })

  it('@unocss exclude layer', async () => {
    const { css } = await pcssLite().process('@unocss !preflights;', processOptions)

    expect(css).toMatchSnapshot()
  })

  describe('@apply', () => {
    it('basic', async () => {
      const { css } = await pcssLite().process('div{@apply bg-red hover:text-white dark:hover:[&>:focus]:text-[20px];}', processOptions)

      expect(css).toMatchSnapshot()
    })

    it('media', async () => {
      const { css } = await pcssLite().process('div{@apply sm:bg-red lg:bg-pink xl:bg-white md:bg-blue}', processOptions)
      expect(css).toMatchSnapshot()
    })

    it('order', async () => {
      const { css } = await pcssLite().process('.test {@apply bg-red; @supports (color: color-mix(in oklab, black, black)) {background: green;} }', processOptions)
      expect(css).toMatchSnapshot()
    })

    describe('wind4', () => {
      function pcssWind4() {
        return postcss(postcssPlugin({
          configOrPath: {
            content: { filesystem: [], inline: [] },
            presets: [
              presetWind4(),
            ],
          },
        }))
      }

      it('registers @property at the root', async () => {
        const { css } = await pcssWind4().process(`@import "foo.css";
.a { @apply border-1 border-solid border-black; }
.b { @apply border-red; }`, processOptions)

        expect(css.replace(/@property[^{]*\{[^}]*\}/g, '')).not.toContain('syntax:')
        expect(css.match(/@property --un-border-opacity/g)).toHaveLength(1)
        expect(css.indexOf('@import')).toBeLessThan(css.indexOf('@property'))
        expect(css).toMatchSnapshot()

        const { css: layered } = await pcssWind4().process(`@layer base;
@import "foo.css";
.a { @apply border-black; }`, processOptions)

        expect(layered.indexOf('@layer base;')).toBeLessThan(layered.indexOf('@import'))
        expect(layered.indexOf('@import')).toBeLessThan(layered.indexOf('@property'))
      })

      it('gives the hoisted @property declarations a source', async () => {
        const root = (await pcssWind4().process(`.a { @apply border-black; }`, processOptions)).root

        root.walkAtRules('property', (rule) => {
          rule.walkDecls((declaration) => {
            expect(declaration.source?.input.file).toBe(root.source?.input.file)
          })
        })
        expect(root.source?.input.file).toBeDefined()
        expect(root.toString()).toContain('@property')
      })

      it('keeps a registration already in the file', async () => {
        const { css } = await pcssWind4().process(`@property --un-border-opacity{syntax:"<percentage>";inherits:false;initial-value:100%}
.a { @apply border-black; }`, processOptions)

        expect(css.match(/@property --un-border-opacity/g)).toHaveLength(1)
      })

      it('applies space-y and divide to the children of the rule', async () => {
        const { css } = await pcssWind4().process(`.a { @apply space-y-2; }
.b { @apply divide-y; }`, processOptions)

        expect(css).not.toContain('.\\-')
        expect(css.replace(/@property[^{]*\{[^}]*\}/g, '')).not.toContain('syntax:')
        expect(css).toMatchSnapshot()
      })
    })
  })

  it('theme()', async () => {
    const { css } = await pcssLite().process('div{color:theme(\'colors.red.600\');background-color:theme(\'colors.red.600 / 50%\')}', processOptions)

    expect(css).toMatchSnapshot()
  })

  it('theme() in at-rule prelude', async () => {
    const { css } = await pcssLite().process(`@media (min-width: theme('breakpoints.md')) {
      div{color:theme('colors.red.600')}
    }
    @container (min-width: theme('breakpoints.lg')) {
      span{color:red}
    }`, processOptions)

    expect(css).toMatchInlineSnapshot(`
      "@media (min-width: 768px) {
            div{color:#dc2626}
          }
          @container (min-width: 1024px) {
            span{color:red}
          }"
    `)
  })

  it('@screen', async () => {
    const { css } = await pcssLite().process(`@screen at-md {
      div{@apply bg-red hover:text-white dark:hover:[&>:focus]:text-[20px];}
      div{color:theme(\'colors.red.600\')}
    }`, processOptions)

    expect(css).toMatchSnapshot()
  })

  it('@screen rejects unknown breakpoints', async () => {
    await expect(
      pcssScreen({
        presets: [
          presetWind(),
        ],
      }).process('@screen missing { .test { color: red } }', processOptions),
    ).rejects.toThrow('breakpoint missing not found')
  })

  it('@screen preserves Wind3 breakpoint variants', async () => {
    const { css } = await pcssScreen({
      presets: [
        presetWind(),
      ],
    }).process(`
      @screen sm { .sm { color: red } }
      @screen lt-md { .lt { color: red } }
      @screen at-md { .at { color: red } }
    `, processOptions)

    expect(css).toContain('@media (min-width: 640px)')
    expect(css).toContain('@media (max-width: 767.9px)')
    expect(css).toContain('@media (min-width: 768px) and (max-width: 1023.9px)')
  })

  it('@screen preserves configured directives and Wind4 breakpoints', async () => {
    const { css } = await pcssScreen({
      presets: [
        presetWind4(),
      ],
    }, 'custom-screen').process(`
      @custom-screen sm { .sm { color: red } }
      @custom-screen lt-md { .lt { color: red } }
      @custom-screen at-md { .at { color: red } }
    `, processOptions)

    expect(css).toContain('@media (min-width: 40rem)')
    expect(css).toContain('@media (max-width: calc(48rem - 0.1px))')
    expect(css).toContain('@media (min-width: 48rem) and (max-width: calc(64rem - 0.1px))')
  })

  it('@screen resolves breakpoints from a renamed Wind4 preset', async () => {
    const { css } = await pcssScreen({
      presets: [
        {
          ...presetWind4(),
          name: 'custom-wind4',
        },
      ],
    }).process(`
      @screen sm { .sm { color: red } }
    `, processOptions)

    expect(css).toContain('@media (min-width: 40rem)')
  })

  it('inline media node type', async () => {
    const { root, css } = await pcssLite().process(`.test { @apply bg-green [@media(hover:hover)]:bg-red; }`, processOptions)
    expect(css).toMatchSnapshot()
    expect(root.nodes.every(({ type }) => ['atrule', 'comment', 'decl', 'rule'].includes(type))).toBeTruthy()
  })
})

describe('postcss config reload', () => {
  const configSource = (color: string) => `globalThis.__unoPostcssConfigLoads = (globalThis.__unoPostcssConfigLoads ?? 0) + 1
export default {
  content: { filesystem: ['*.html'] },
  rules: [['probe', { color: '${color}' }]],
}
`

  it('applies a config edit made before the first target file', async () => {
    const cwd = await realpath(await mkdtemp(join(tmpdir(), 'unocss-postcss-')))
    const configFile = join(cwd, 'uno.config.ts')
    await writeFile(configFile, configSource('red'))
    await writeFile(join(cwd, 'index.html'), '<div class="probe"></div>')
    const globals = globalThis as { __unoPostcssConfigLoads?: number }
    delete globals.__unoPostcssConfigLoads
    const processor = postcss(postcssPlugin({ cwd }))

    try {
      await processor.process('a{color:black}', {
        from: join(cwd, 'plain.css'),
      })
      await vi.waitFor(() => expect(globals.__unoPostcssConfigLoads).toBe(1))
      await writeFile(configFile, configSource('blue'))
      const future = new Date(Date.now() + 60_000)
      await utimes(configFile, future, future)

      expect((await processor.process('@unocss;', {
        from: join(cwd, 'style.css'),
      })).css).toContain('.probe{color:blue;}')
    }
    finally {
      delete globals.__unoPostcssConfigLoads
      await rm(cwd, { recursive: true, force: true })
    }
  })

  it('reloads from the configured cwd only when the config changes', async () => {
    const cwd = await realpath(await mkdtemp(join(tmpdir(), 'unocss-postcss-')))
    const configFile = join(cwd, 'uno.config.ts')
    const from = join(cwd, 'style.css')
    await writeFile(configFile, configSource('red'))
    const past = new Date(Date.now() - 60_000)
    await utimes(configFile, past, past)
    await writeFile(join(cwd, 'index.html'), '<div class="probe"></div>')
    const globals = globalThis as { __unoPostcssConfigLoads?: number }
    delete globals.__unoPostcssConfigLoads
    const processor = postcss(postcssPlugin({ cwd }))

    try {
      expect((await processor.process('@unocss;', { from })).css).toContain('.probe{color:red;}')
      expect((await processor.process('@unocss;', { from })).css).toContain('.probe{color:red;}')
      expect(globals.__unoPostcssConfigLoads).toBe(1)

      await writeFile(configFile, configSource('blue'))
      const future = new Date(Date.now() + 60_000)
      await utimes(configFile, future, future)

      expect((await processor.process('@unocss;', { from })).css).toContain('.probe{color:blue;}')
    }
    finally {
      delete globals.__unoPostcssConfigLoads
      await rm(cwd, { recursive: true, force: true })
    }
  })

  it('emits dir-dependency messages for filesystem globs and dependency for config sources', async () => {
    const cwd = await realpath(await mkdtemp(join(tmpdir(), 'unocss-postcss-deps-')))
    const configFile = join(cwd, 'uno.config.ts')
    const from = join(cwd, 'style.css')
    await writeFile(configFile, configSource('red'))
    await writeFile(join(cwd, 'index.html'), '<div class="probe"></div>')
    const processor = postcss(postcssPlugin({ cwd }))

    try {
      const result = await processor.process('@unocss;', { from })
      expect(result.messages).toContainEqual({
        type: 'dir-dependency',
        plugin: 'unocss',
        dir: normalize(cwd),
        glob: '*.html',
        parent: from,
      })
      expect(result.messages).toContainEqual({
        type: 'dependency',
        plugin: 'unocss',
        file: normalize(configFile),
        parent: from,
      })
    }
    finally {
      delete (globalThis as { __unoPostcssConfigLoads?: number }).__unoPostcssConfigLoads
      await rm(cwd, { recursive: true, force: true })
    }
  })
})
