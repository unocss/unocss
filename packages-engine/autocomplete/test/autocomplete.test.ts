import { createAutocomplete, parseAutocomplete } from '@unocss/autocomplete'
import { createGenerator } from '@unocss/core'
import presetAttributify from '@unocss/preset-attributify'
import presetWind3 from '@unocss/preset-wind3'
import { describe, expect, it } from 'vitest'

describe('autocomplete', async () => {
  const uno = await createGenerator({
    presets: [
      presetAttributify(),
      presetWind3(),
    ],
    shortcuts: [
      {
        'foo': 'text-red',
        'foo-bar': 'text-red',
      },
      [
        /^bg-mode-(.+)$/,
        ([, mode]) => `bg-blend-${mode}`,
        {
          autocomplete: ['bg-mode-(color|normal)'],
        },
      ],
    ],
  })

  const ac = createAutocomplete(uno)

  async function enumerateSuggestions(inputs: string[]) {
    return Object.fromEntries(await Promise.all(inputs.map(async input => [
      input,
      (await ac.suggest(input)).slice(0, 10).join(' '),
    ])))
  }

  const fixture = `
<div bg="blue-500">
  <div border="~ b-
</div>
`

  it('should resolve autocomplete config', () => {
    expect(ac.templates.length).toBeGreaterThan(0)

    ac.templates.forEach((i) => {
      if (typeof i === 'string')
        parseAutocomplete(i, uno.config.theme, uno.config.autocomplete.shorthands)
    })
  })

  it('should work', async () => {
    expect((await ac.suggest('m-1'))[0])
      .toMatchInlineSnapshot(`"m-1"`)

    expect((await ac.suggest('invalid'))[0])
      .not
      .toBe('invalid')
  })

  it('should provide autocomplete', async () => {
    expect(
      await enumerateSuggestions([
        // sort this list in alphabetical order
        'align-',
        'aspect-',
        'auto-flow-', // grid-auto-flow
        'auto-rows-', // grid-auto-rows
        'bg-',
        'bg-gradient-',
        'bg-r',
        'border',
        'border-',
        'border-r',
        'border-spacing-',
        'columns-',
        'divide-',
        'fill-',
        'filter-',
        'fle',
        'font-',
        'grid-rows-',
        'grow-',
        'keyframes-',
        'leading-',
        'line-clamp-',
        'm-',
        'max-w-',
        'mx-',
        'object-',
        'origin-',
        'outline-',
        'outline-offset-',
        'placeholder-',
        'rows-', // grid-rows
        'scroll-',
        'scroll-m-',
        'shadow-',
        'space-',
        'text-r',
        'text-red-',
        'touch-',
        'transition-',
        'translate-',
        'translate-x-',
        'scale-',
        'scale-x-',
        'skew-x-',
        'transform-scale-z-',
        'transform-scale-x-',
        'transform-scale-',
        'transform-skew-x-',
        'transform-skew-y-',
        'v-',
        'w-',
        'z-',
      ]),
    ).toMatchSnapshot()
  })

  it('should not suggest blocked rules', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
      blocklist: [
        /[A-Z]/,
      ],
    })

    const ac = createAutocomplete(uno)

    expect((await ac.suggest('text-trueGray-')))
      .toMatchInlineSnapshot('[]')
  })

  it('should provide skip DEFAULT', async () => {
    expect((await ac.suggest('text-red-')))
      .toMatchSnapshot()
  })

  it('should provide variants', async () => {
    expect(await ac.suggest('lt-'))
      .toMatchInlineSnapshot(`
        [
          "lt-lg",
          "lt-md",
          "lt-sm",
          "lt-xl",
          "ltr:",
          "lt-2xl",
        ]
      `)
  })

  it('should accept variants', async () => {
    expect(await ac.suggest('dark:md:m-'))
      .toMatchSnapshot()
  })

  it('should support extractors', async () => {
    const res = await ac.suggestInFile(fixture, 40)

    expect(res?.suggestions.every(i => i[0].startsWith('border-'))).toBeTruthy()
    expect(res?.suggestions.some(i => i[1].startsWith('border-'))).toBeFalsy()

    const replacement = res?.resolveReplacement(res?.suggestions[0][0])
    expect(replacement).toMatchInlineSnapshot(`
      {
        "end": 40,
        "replacement": "b-amber",
        "start": 38,
      }
    `)

    expect(fixture.slice(0, replacement?.start) + replacement?.replacement + fixture.slice(replacement?.end))
      .toMatchInlineSnapshot(`
        "
        <div bg="blue-500">
          <div border="~ b-amber
        </div>
        "
      `)
  })

  it('should escape regex', async () => {
    expect((await ac.suggest('m-['))[0])
      .toMatchInlineSnapshot('undefined')
  })

  it('should suggest static shortcuts', async () => {
    expect(await ac.suggest('foo'))
      .toMatchInlineSnapshot(`
        [
          "foo",
          "foo-bar",
        ]
      `)
  })

  it('should suggest shortcuts with autocomplete key', async () => {
    expect(await ac.suggest('bg-mode-'))
      .toMatchInlineSnapshot(`
        [
          "bg-mode-color",
          "bg-mode-normal",
        ]
      `)
  })

  it('error on invalid template', async () => {
    const uno = await createGenerator({
      theme: {
        colors: {
          red: '#f00',
        },
      },
      autocomplete: {
        shorthands: {
          valid: `(foo|bar)`,
        },
        templates: [
          'bg-<invalid>',
          'bg-<valid>',
          'bg-$colors',
          'bg-$error',
        ],
      },
    })

    expect(() => createAutocomplete(uno as any)).toThrowErrorMatchingInlineSnapshot(`
      [Error: ⚠️ [@unocss/autocomplete]: Unknown template shorthand: <invalid>. Template: bg-<invalid>.
      ⚠️ [@unocss/autocomplete]: Invalid theme key: error. Template: bg-$error.]
    `)

    const ac = createAutocomplete(uno as any, { throwErrors: false })

    expect(await ac.suggest('bg-')).toMatchInlineSnapshot(`
      [
        "bg-bar",
        "bg-foo",
        "bg-red",
      ]
    `)
  })
})

describe('autocomplete with attributify prefix', async () => {
  const uno = await createGenerator({
    presets: [
      presetAttributify({
        prefix: 'u-',
      }),
      presetWind3(),
    ],
  })

  const ac = createAutocomplete(uno)

  async function enumerateSuggestions(inputs: string[]) {
    return Object.fromEntries(await Promise.all(inputs.map(async input => [
      input,
      (await ac.suggest(input)).slice(0, 10).join(' '),
    ])))
  }

  it('should provide autocomplete', async () => {
    expect(
      await enumerateSuggestions([
        // sort this list in alphabetical order
        'u-align-',
        'u-aspect-',
        'u-auto-flow-', // grid-auto-flow
        'u-auto-rows-', // grid-auto-rows
        'u-bg-',
        'u-bg-gradient-',
        'u-bg-r',
        'u-border',
        'u-border-',
        'u-border-r',
        'u-border-spacing-',
        'u-columns-',
        'u-divide-',
        'u-fill-',
        'u-filter-',
        'u-fle',
        'u-font-',
        'u-grid-rows-',
        'u-grow-',
        'u-keyframes-',
        'u-leading-',
        'u-line-clamp-',
        'u-m-',
        'u-max-w-',
        'u-mx-',
        'u-object-',
        'u-origin-',
        'u-outline-',
        'u-outline-offset-',
        'u-placeholder-',
        'u-rows-', // grid-rows
        'u-scroll-',
        'u-scroll-m-',
        'u-shadow-',
        'u-space-',
        'u-text-r',
        'u-text-red-',
        'u-touch-',
        'u-transition-',
        'u-translate-',
        'u-translate-x-',
        'u-scale-',
        'u-scale-x-',
        'u-skew-x-',
        'u-transform-scale-z-',
        'u-transform-scale-x-',
        'u-transform-scale-',
        'u-transform-skew-x-',
        'u-transform-skew-y-',
        'u-v-',
        'u-w-',
        'u-z-',
      ]),
    ).toMatchSnapshot()
  })

  it('should not suggest blocked rules', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
      ],
      blocklist: [
        /[A-Z]/,
      ],
    })

    const ac = createAutocomplete(uno)

    expect((await ac.suggest('u-text-trueGray-')))
      .toMatchInlineSnapshot('[]')
  })

  it('should provide skip DEFAULT', async () => {
    expect((await ac.suggest('u-text-red-')))
      .toMatchSnapshot()
  })

  it('should provide variants', async () => {
    expect(await ac.suggest('u-lt-'))
      .toMatchInlineSnapshot(`
        [
          "u-lt-lg",
          "u-lt-md",
          "u-lt-sm",
          "u-lt-xl",
          "u-ltr:",
          "u-lt-2xl",
        ]
      `)
  })

  it('should accept variants', async () => {
    expect((await ac.suggest('u-dark:md:m-')).slice(0, 20))
      .toMatchSnapshot()
  })

  it('should escape regex', async () => {
    expect((await ac.suggest('u-m-['))[0])
      .toMatchInlineSnapshot('undefined')
  })
})

describe('use uno cache', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
    shortcuts: [
      {
        'foo': 'text-red',
        'foo-bar': 'text-red',
      },
      [
        /^btn-(red|green)$/,
        m => `text-${m[1]}`,
      ],
    ],
  })

  const ac = createAutocomplete(uno)

  it('use cache', async () => {
    expect(await ac.suggest('btn'))
      .toMatchInlineSnapshot(`
        [
          "b-t-neutral",
          "b-t-none",
        ]
      `)
    await uno.generate('btn-red btn-green m-100', { preflights: false })
    ac.reset()

    expect(await ac.suggest('btn'))
      .toMatchInlineSnapshot(`
        [
          "b-t-neutral",
          "b-t-none",
          "btn-green",
          "btn-red",
        ]
      `)
    expect(await ac.suggest('m-1'))
      .toMatchInlineSnapshot(`
        [
          "m-1",
          "m-100",
        ]
      `)
  })
})

describe('autocomplete classAttributes', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
  })
  const code = '<Box classes="text-red-'

  it('ignores unknown attributes by default', async () => {
    const ac = createAutocomplete(uno)
    expect(await ac.suggestInFile(code, code.length)).toBeUndefined()
  })

  it('suggests inside configured attributes', async () => {
    const ac = createAutocomplete(uno, {
      classAttributes: ['classes'],
    })
    const res = await ac.suggestInFile(code, code.length)
    expect(res?.suggestions.map(i => i[0])).toContain('text-red-500')
    expect(res?.resolveReplacement('text-red-500')).toEqual({
      start: code.indexOf('text-red-'),
      end: code.length,
      replacement: 'text-red-500',
    })
  })

  it('takes precedence over the attributify extractor', async () => {
    const uno = await createGenerator({
      presets: [
        presetAttributify(),
        presetWind3(),
      ],
    })
    const ac = createAutocomplete(uno, {
      classAttributes: ['classes'],
    })

    const res = await ac.suggestInFile(code, code.length)
    expect(res?.suggestions.map(i => i[0])).toContain('text-red-500')
    expect(res?.resolveReplacement('text-red-500')).toEqual({
      start: code.indexOf('text-red-'),
      end: code.length,
      replacement: 'text-red-500',
    })

    // other attributes still go through attributify
    const other = '<Box text="red-'
    const attr = await ac.suggestInFile(other, other.length)
    expect(attr?.suggestions.map(i => i[1])).toContain('red-500')
  })
})
