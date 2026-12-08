import type { VariantObject } from '@unocss/core'
import { createGenerator, escapeSelector } from '@unocss/core'
import { describe, expect, it } from 'vitest'

it('basic variants', async () => {
  const uno = await createGenerator({
    rules: [
      ['text-red', { color: 'red' }],
      ['text-green', { color: 'green' }],
    ],
    variants: [
      {
        name: 'foo',
        multiPass: false,
        match: (matcher) => {
          if (matcher.startsWith('v-')) {
            return {
              matcher: matcher.slice(2),
            }
          }
        },
      },
    ],
  })

  const { css } = await uno.generate('v-text-red', { preflights: false })
  expect(css).toMatchInlineSnapshot(`
    "/* layer: default */
    .v-text-red{color:red;}"
  `)
})

it('variants with multiple returns', async () => {
  const uno = await createGenerator({
    rules: [
      ['text-red', { color: 'red' }],
      ['text-green', { color: 'green' }],
    ],
    variants: [
      {
        name: 'foo',
        multiPass: false,
        match: (matcher) => {
          if (matcher.startsWith('v-')) {
            return [
              {
                matcher: matcher.slice(2),
              },
              {
                matcher: matcher.slice(2).replace('red', 'green'),
              },
            ]
          }
        },
      },
    ],
  })

  const { css } = await uno.generate('v-text-red', { preflights: false })
  expect(css).toMatchInlineSnapshot(`
    "/* layer: default */
    .v-text-red{color:red;}
    .v-text-red{color:green;}"
  `)
})

it('variants with multiple returns with selector modifier', async () => {
  const uno = await createGenerator({
    rules: [
      ['text-red', { color: 'red' }],
      ['text-green', { color: 'green' }],
    ],
    variants: [
      {
        name: 'hover',
        match: (matcher) => {
          if (matcher.startsWith('hover:')) {
            return {
              matcher: matcher.slice(6),
              selector: input => `${input}:hover`,
            }
          }
        },
      },
      {
        name: 'foo',
        multiPass: false,
        match: (matcher) => {
          if (matcher.startsWith('v-')) {
            return [
              {
                matcher: matcher.slice(2),
              },
              {
                matcher: matcher.slice(2).replace('red', 'green'),
                selector: input => `${input}:foo`,
              },
            ]
          }
        },
      },
    ],
  })

  const { css } = await uno.generate('hover:v-text-red', { preflights: false })
  expect(css).toMatchInlineSnapshot(`
    "/* layer: default */
    .hover\\:v-text-red:hover{color:red;}
    .hover\\:v-text-red:foo:hover{color:green;}"
  `)
})

it('variants with multiple returns with partial match', async () => {
  const uno = await createGenerator({
    rules: [
      ['text-red', { color: 'red' }],
      ['text-green', { color: 'green' }],
    ],
    variants: [
      {
        name: 'hover',
        match: (matcher) => {
          if (matcher.startsWith('hover:')) {
            return {
              matcher: matcher.slice(6),
              selector: input => `${input}:hover`,
            }
          }
        },
      },
      {
        name: 'foo',
        multiPass: false,
        match: (matcher) => {
          if (matcher.startsWith('v-')) {
            return [
              {
                // use this variant to trigger another variant
                matcher: `hover:${matcher.slice(2)}`,
              },
              {
                matcher: `hover:${matcher.slice(2).replace('red', 'green')}`,
                selector: input => `${input}:foo`,
              },
              {
                // this doesn't match, but the rest should still work
                matcher: `hover:${matcher.slice(2).replace('red', 'blue')}`,
              },
            ]
          }
        },
      },
    ],
  })

  const { css } = await uno.generate('v-text-red', { preflights: false })
  expect(css).toMatchInlineSnapshot(`
    "/* layer: default */
    .v-text-red:hover{color:red;}
    .v-text-red:hover:foo{color:green;}"
  `)
})

describe('variant-dispatch with custom separators', () => {
  function createDispatchVariants(): VariantObject[] {
    return [
      {
        name: 'hover',
        matchHint: { prefix: 'hover', requiresSeparator: true },
        match: (matcher, ctx) => {
          for (const sep of ctx.generator.config.separators) {
            if (matcher.startsWith(`hover${sep}`)) {
              return {
                matcher: matcher.slice(5 + sep.length),
                selector: input => `${input}:hover`,
              }
            }
          }
        },
      },
      {
        name: 'lit',
        matchHint: { prefix: 'lit:' },
        match: (matcher) => {
          if (matcher.startsWith('lit:')) {
            return {
              matcher: matcher.slice(4),
              selector: input => `${input}[data-lit]`,
            }
          }
        },
      },
      {
        name: 'foo-bar',
        matchHint: { includesAny: ['foo-', 'bar-'] },
        match: (matcher) => {
          if (matcher.startsWith('foo-') || matcher.startsWith('bar-')) {
            return {
              matcher: matcher.slice(4),
              selector: input => `${input}[data-foobar]`,
            }
          }
        },
      },
      {
        name: 'sep',
        matchHint: { prefix: 'sep', requiresSeparator: true },
        match: (matcher, ctx) => {
          for (const sep of ctx.generator.config.separators) {
            if (matcher.startsWith(`sep${sep}`)) {
              return {
                matcher: matcher.slice(3 + sep.length),
                selector: input => `${input}[data-sep]`,
              }
            }
          }
        },
      },
      {
        name: 'dummy',
        matchHint: { prefix: 'dummy:' },
        match: () => undefined,
      },
    ]
  }

  it('dispatches literal-hinted and requiresSeparator variants under separators: [\'__\']', async () => {
    const uno = await createGenerator({
      mergeSelectors: false,
      rules: [
        ['text-red', { color: 'red' }],
      ],
      separators: ['__'],
      variants: createDispatchVariants(),
    })

    expect(uno.config.variants.length).toBeGreaterThan(4)

    const { css } = await uno.generate([
      'lit:text-red',
      'hover__lit:text-red',
      'sep__text-red',
      'sep:text-red',
      'sep-text-red',
      'hover:text-red',
    ], { preflights: false })

    expect(css).toContain(`.${escapeSelector('lit:text-red')}[data-lit]{color:red;}`)
    expect(css).toContain(`.${escapeSelector('hover__lit:text-red')}[data-lit]:hover{color:red;}`)
    expect(css).toContain(`.${escapeSelector('sep__text-red')}[data-sep]{color:red;}`)
    expect(css).not.toContain('sep\\:text-red')
    expect(css).not.toContain('sep-text-red')
    expect(css).not.toContain('hover\\:text-red')
  })

  it('dispatches includesAny variants without requiresSeparator and gates requiresSeparator variants under separators: [\':\']', async () => {
    const uno = await createGenerator({
      mergeSelectors: false,
      rules: [
        ['text-red', { color: 'red' }],
        ['text-green', { color: 'green' }],
      ],
      separators: [':'],
      variants: createDispatchVariants(),
    })

    expect(uno.config.variants.length).toBeGreaterThan(4)

    const { css } = await uno.generate([
      'foo-text-red',
      'bar-text-green',
      'hover:foo-text-red',
      'sep:text-red',
      'sep-text-red',
    ], { preflights: false })

    expect(css).toContain('.foo-text-red[data-foobar]{color:red;}')
    expect(css).toContain('.bar-text-green[data-foobar]{color:green;}')
    expect(css).toContain(`.${escapeSelector('hover:foo-text-red')}[data-foobar]:hover{color:red;}`)
    expect(css).toContain(`.${escapeSelector('sep:text-red')}[data-sep]{color:red;}`)
    expect(css).not.toContain('sep-text-red')
  })

  it('skips requiresSeparator: true variants in dispatch when no configured separator is present', async () => {
    let sepCalled = 0
    const variants: VariantObject[] = [
      ...createDispatchVariants().filter(v => v.name !== 'sep'),
      {
        name: 'sep',
        matchHint: { prefix: 'sep', requiresSeparator: true },
        match: (matcher) => {
          sepCalled++
          if (matcher.startsWith('sep:'))
            return { matcher: matcher.slice(4) }
        },
      },
    ]

    const uno = await createGenerator({
      rules: [['text-red', { color: 'red' }]],
      separators: ['__'],
      variants,
    })

    const res = await uno.generate('sep:text-red', { preflights: false })
    expect(res.css).toBe('')
    expect(sepCalled).toBe(0)
  })
})
