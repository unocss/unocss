import type { VariantObject } from '@unocss/core'
import { createGenerator, escapeSelector } from '@unocss/core'
import { describe, expect, it } from 'vitest'

it('basic variants', async () => {
  const uno = await createGenerator({
    rules: [
      [
        'text-red',
        { color: 'red' },
      ],
      [
        'text-green',
        { color: 'green' },
      ],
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
      [
        'text-red',
        { color: 'red' },
      ],
      [
        'text-green',
        { color: 'green' },
      ],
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
      [
        'text-red',
        { color: 'red' },
      ],
      [
        'text-green',
        { color: 'green' },
      ],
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
      [
        'text-red',
        { color: 'red' },
      ],
      [
        'text-green',
        { color: 'green' },
      ],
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

it('distributes variants across comma-separated selector lists', async () => {
  const createMultiSelectorUno = (variantApplyOrder: 'right-to-left' | 'left-to-right') =>
    createGenerator({
      variantApplyOrder,
      rules: [
        [
          'text-red',
          { color: 'red' },
        ],
      ],
      variants: [
        {
          name: 'hover',
          multiPass: true,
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
          name: 'dark',
          match: (matcher) => {
            if (matcher.startsWith('dark:')) {
              return {
                matcher: matcher.slice(5),
                handle: (input, next) => next({
                  ...input,
                  prefix: `${input.prefix}.dark `,
                }),
              }
            }
          },
        },
        {
          name: 'before',
          match: (matcher) => {
            if (matcher.startsWith('before:')) {
              return {
                matcher: matcher.slice(7),
                handle: (input, next) => next({
                  ...input,
                  pseudo: `${input.pseudo}::before`,
                }),
              }
            }
          },
        },
        {
          name: 'in-parent',
          match: (matcher) => {
            if (matcher.startsWith('in-parent:')) {
              return {
                matcher: matcher.slice(10),
                handle: (input, next) => next({
                  ...input,
                  parent: input.selector,
                  selector: ':where(.active) &',
                }),
              }
            }
          },
        },
        {
          name: 'post-child',
          match: (matcher) => {
            if (matcher.startsWith('post-child:')) {
              return {
                matcher: matcher.slice(11),
                handle: (input, next) => {
                  const res = next(input)
                  return {
                    ...res,
                    selector: `${res.selector} > *`,
                  }
                },
              }
            }
          },
        },
        {
          name: 'arbitrary',
          multiPass: true,
          match: (matcher) => {
            if (!matcher.startsWith('['))
              return
            let depth = 0
            let end = -1
            for (let i = 0; i < matcher.length; i++) {
              if (matcher[i] === '[')
                depth++
              else if (matcher[i] === ']')
                depth--
              if (depth === 0) {
                end = i
                break
              }
            }
            if (end > 1 && matcher[end + 1] === ':') {
              const raw = matcher.slice(1, end).replace(/_/g, ' ')
              return {
                matcher: matcher.slice(end + 2),
                handle: (input, next) => next({
                  ...input,
                  selector: raw.replace(/&/g, () => input.selector),
                }),
              }
            }
          },
        },
      ],
    })

  const ltr = await createMultiSelectorUno('left-to-right')
  expect((await ltr.generate('[&>p,&>span]:hover:text-red', { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .\\[\\&\\>p\\,\\&\\>span\\]\\:hover\\:text-red>p:hover,.\\[\\&\\>p\\,\\&\\>span\\]\\:hover\\:text-red>span:hover{color:red;}"
  `)
  expect((await ltr.generate('[&>p,_&>span]:dark:before:text-red', { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .dark .\\[\\&\\>p\\,_\\&\\>span\\]\\:dark\\:before\\:text-red>p::before,.dark .\\[\\&\\>p\\,_\\&\\>span\\]\\:dark\\:before\\:text-red>span::before{color:red;}"
  `)
  // chained comma-separated arbitrary variants expand in order
  expect((await ltr.generate('[&>p,&>span]:[&_a,&_b]:hover:text-red', { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .\\[\\&\\>p\\,\\&\\>span\\]\\:\\[\\&_a\\,\\&_b\\]\\:hover\\:text-red>p a:hover,.\\[\\&\\>p\\,\\&\\>span\\]\\:\\[\\&_a\\,\\&_b\\]\\:hover\\:text-red>p b:hover,.\\[\\&\\>p\\,\\&\\>span\\]\\:\\[\\&_a\\,\\&_b\\]\\:hover\\:text-red>span a:hover,.\\[\\&\\>p\\,\\&\\>span\\]\\:\\[\\&_a\\,\\&_b\\]\\:hover\\:text-red>span b:hover{color:red;}"
  `)
  // commas inside functional pseudo-classes or quoted attributes are not top-level separators
  expect((await ltr.generate('[&:is(p,span)]:hover:text-red', { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .\\[\\&\\:is\\(p\\,span\\)\\]\\:hover\\:text-red:is(p,span):hover{color:red;}"
  `)
  expect((await ltr.generate(['[&[data-x="a,b"],&[data-y=\'c,d\']]:hover:text-red'], { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .\\[\\&\\[data-x\\=\\"a\\,b\\"\\]\\,\\&\\[data-y\\=\\'c\\,d\\'\\]\\]\\:hover\\:text-red[data-x="a,b"]:hover,.\\[\\&\\[data-x\\=\\"a\\,b\\"\\]\\,\\&\\[data-y\\=\\'c\\,d\\'\\]\\]\\:hover\\:text-red[data-y='c,d']:hover{color:red;}"
  `)
  // branches that produce distinct parents are preserved separately
  expect((await ltr.generate('[&>p,&>span]:in-parent:text-red', { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .\\[\\&\\>p\\,\\&\\>span\\]\\:in-parent\\:text-red>p{
    :where(.active) &{color:red;}
    }
    .\\[\\&\\>p\\,\\&\\>span\\]\\:in-parent\\:text-red>span{
    :where(.active) &{color:red;}
    }"
  `)
  // scope option applies to every selector in a comma-separated list
  expect((await ltr.generate('[&>p,&>span]:text-red', { preflights: false, scope: '.my-scope' })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .my-scope .\\[\\&\\>p\\,\\&\\>span\\]\\:text-red>p,.my-scope .\\[\\&\\>p\\,\\&\\>span\\]\\:text-red>span{color:red;}"
  `)

  const rtl = await createMultiSelectorUno('right-to-left')
  expect((await rtl.generate('hover:[&>p,&>span]:text-red', { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .hover\\:\\[\\&\\>p\\,\\&\\>span\\]\\:text-red>p:hover,.hover\\:\\[\\&\\>p\\,\\&\\>span\\]\\:text-red>span:hover{color:red;}"
  `)
  expect((await rtl.generate('[&>p,&>span]:post-child:text-red', { preflights: false })).css).toMatchInlineSnapshot(`
    "/* layer: default */
    .\\[\\&\\>p\\,\\&\\>span\\]\\:post-child\\:text-red>p > *,.\\[\\&\\>p\\,\\&\\>span\\]\\:post-child\\:text-red>span > *{color:red;}"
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
        matchHint: {
          includesAny: ['foo-', 'bar-'],
        },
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
        [
          'text-red',
          { color: 'red' },
        ],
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
        [
          'text-red',
          { color: 'red' },
        ],
        [
          'text-green',
          { color: 'green' },
        ],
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
          if (matcher.startsWith('sep:')) {
            return {
              matcher: matcher.slice(4),
            }
          }
        },
      },
    ]

    const uno = await createGenerator({
      rules: [
        [
          'text-red',
          { color: 'red' },
        ],
      ],
      separators: ['__'],
      variants,
    })

    const res = await uno.generate('sep:text-red', { preflights: false })
    expect(res.css).toBe('')
    expect(sepCalled).toBe(0)
  })
})
