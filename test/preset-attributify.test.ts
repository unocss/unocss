import { createGenerator, toEscapedSelector as e } from '@unocss/core'
import { autocompleteExtractorAttributify, extractorAttributify, presetAttributify, variantAttributify } from '@unocss/preset-attributify'
import presetWind3 from '@unocss/preset-wind3'
import presetWind4 from '@unocss/preset-wind4'
import { describe, expect, it } from 'vitest'

describe('attributify', async () => {
  const uno = await createGenerator({
    presets: [
      presetAttributify({ strict: true }),
      presetWind3({ attributifyPseudo: true }),
    ],
    rules: [
      [
        /^custom-(\d+)$/,
        ([_, value], { rawSelector }) => {
        // return a string instead of an object
          const selector = e(rawSelector)
          return `
  ${selector} {
    font-size: ${value}px;
  }
  /* you can have multiple rules */
  ${selector}::after {
    content: 'after';
  }
  .foo > ${selector} {
    color: red;
  }
  /* or media queries */
  @media (min-width: 680px) {
    ${selector} {
      font-size: 16px;
    }
  }
  `
        },
      ],
    ],
  })

  describe('cases', () => {
    const cases = import.meta.glob<string>('./cases/preset-attributify/*/input.html', { query: '?raw', import: 'default' })
    for (const [path, input] of Object.entries(cases)) {
      it(path, async () => {
        const { css, matched } = await uno.generate(await input(), { preflights: false })
        await expect(`${[...matched].join('\n')}\n`)
          .toMatchFileSnapshot(path.replace('input.html', 'matched.txt'))
        await expect(css)
          .toMatchFileSnapshot(path.replace('input.html', 'output.css'))
      })
    }
  })

  const fixture1 = (await import('./cases/preset-attributify/case-1/input.html?raw')).default

  it('variant', async () => {
    const variant = variantAttributify({
      prefix: 'un-',
      prefixedOnly: false,
      strict: true,
    })

    const promises = Array.from(await uno.applyExtractors(fixture1) || [])
      .map(async i => await variant.match(i, {} as any))

    expect((await Promise.all(promises))
      .flat()
      .map(r => typeof r === 'string'
        ? r
        : r ? r.matcher : r),
    )
      .toMatchSnapshot()
  })

  it('prefixedOnly', async () => {
    const uno = await createGenerator({
      presets: [
        presetAttributify({ strict: true, prefix: 'un-', prefixedOnly: true }),
        presetWind3({ attributifyPseudo: true }),
      ],
    })

    const { css } = await uno.generate(fixture1, { preflights: false })
    expect(css).toMatchSnapshot()
  })

  describe('autocomplete extractor', async () => {
    it('without prefix', async () => {
      const res = await autocompleteExtractorAttributify().extract({
        content: fixture1,
        cursor: 187,
      })

      expect(res).not.toBeNull()

      expect(res!.extracted).toMatchInlineSnapshot('"bg-blue-400"')
      expect(res!.transformSuggestions!([`${res!.extracted}1`, `${res!.extracted}2`]))
        .toMatchInlineSnapshot(`
          [
            "blue-4001",
            "blue-4002",
          ]
        `)

      const reversed = res!.resolveReplacement(`${res!.extracted}1`)
      expect(reversed).toMatchInlineSnapshot(`
        {
          "end": 192,
          "replacement": "blue-4001",
          "start": 184,
        }
      `)

      expect(fixture1.slice(reversed.start, reversed.end))
        .toMatchInlineSnapshot('"blue-400"')
    })

    it('with prefix', async () => {
      const fixtureWithPrefix = `
<div un-text-cent>
  <div un-text="cent
</div>
      `
      const res1 = await autocompleteExtractorAttributify({ prefix: 'un-' }).extract({
        content: fixtureWithPrefix,
        cursor: 18,
      })

      expect(res1).not.toBeNull()

      expect(res1!.extracted).toMatchInlineSnapshot('"text-cent"')

      const reversed1 = res1!.resolveReplacement(`${res1!.extracted}1`)
      expect(reversed1).toMatchInlineSnapshot(`
        {
          "end": 18,
          "replacement": "text-cent1",
          "start": 9,
        }
      `)

      expect(fixtureWithPrefix.slice(reversed1.start, reversed1.end))
        .toMatchInlineSnapshot('"text-cent"')

      const res2 = await autocompleteExtractorAttributify({ prefix: 'un-' }).extract({
        content: fixtureWithPrefix,
        cursor: 40,
      })

      expect(res2).not.toBeNull()

      expect(res2!.extracted).toMatchInlineSnapshot('"text-cent"')
      expect(res2!.transformSuggestions!([`${res2!.extracted}1`, `${res2!.extracted}2`]))
        .toMatchInlineSnapshot(`
          [
            "cent1",
            "cent2",
          ]
        `)

      const reversed2 = res2!.resolveReplacement(`${res2!.extracted}1`)
      expect(reversed2).toMatchInlineSnapshot(`
        {
          "end": 40,
          "replacement": "cent1",
          "start": 36,
        }
      `)

      expect(fixtureWithPrefix.slice(reversed2.start, reversed2.end))
        .toMatchInlineSnapshot('"cent"')
    })

    it('only prefix', async () => {
      const fixtureOnlyPrefix = `
<div text-cent>
  <div text="cent
</div>
      `
      const res1 = await autocompleteExtractorAttributify({ prefix: 'un-', prefixedOnly: true }).extract({
        content: fixtureOnlyPrefix,
        cursor: 15,
      })

      expect(res1).toBeNull()

      const res2 = await autocompleteExtractorAttributify({ prefix: 'un-', prefixedOnly: true }).extract({
        content: fixtureOnlyPrefix,
        cursor: 34,
      })

      expect(res2).toBeNull()
    })
  })

  it('with trueToNonValued', async () => {
    const uno = await createGenerator({
      presets: [
        presetAttributify({ trueToNonValued: true }),
        presetWind3(),
      ],
    })
    const { css } = await uno.generate(`
      <div flex="true"></div>
      <div grid="~ cols-2"></div>
    `, { preflights: false })
    expect(css).toMatchSnapshot()
  })

  it('with incomplete element', async () => {
    await uno.generate('<div class="w-fullllllllllllll"')
  }, 20)

  it('merge attribute name and value-only', async () => {
    const { css } = await uno.generate(`
      <div bg="[&:nth-child(3)]:[#123456]"></div>
      <div class="foo" bg="[&.foo]:[&:nth-child(3)]:[#123]"></div>
    `, { preflights: false })
    expect(css).toMatchSnapshot()
  })

  it('support inline arrow functions', async () => {
    const uno = await createGenerator({
      presets: [
        presetAttributify(),
        presetWind3(),
      ],
    })
    const { css: css1 } = await uno.generate('<div v-for="(v, i) of [0].map(() => 1)" h-1px />', { preflights: false })
    expect(css1).toMatchSnapshot()

    const { css: css2 } = await uno.generate(`
      <div
        h-1px
        v-for="(
          v, i
        ) of [0].map(() => 1)"
      />
    `, { preflights: false })
    expect(css2).toMatchSnapshot()

    const { css: css3 } = await uno.generate(`
      <div v-for="(
          v, i
        ) of [0].map(() => 1)"
        h-1px
      />
    `, { preflights: false })
    expect(css3).toMatchSnapshot()
  })

  it('ignores attributes bound with `:` or `v-bind:`', async () => {
    const code = `
      <input placeholder="msg" :placeholder="msg" v-bind:placeholder="msg" />
      <path fill="c" :fill="c" v-bind:fill="c" />
    `
    const extracted = await extractorAttributify().extract!({ code } as any)
    expect(Array.from(extracted ?? [])).toEqual([])

    const custom = await extractorAttributify({
      ignoreAttributes: ['text'],
    })
      .extract!({ code: '<a text="red" :text="red" v-bind:text="red" />' } as any)
    expect(Array.from(custom ?? [])).toEqual([])
  })

  it('#4818: extracts an attribute when a nearby line has an unbalanced backtick', async () => {
    // The JSX template-literal lines and the stray quote in `>"something"` used
    // to make the backtick alternative in `elementRE` span multiple lines,
    // swallowing the `c="red"` attribute in between.
    const tpl = (name: string) => `<div id={\`$\{${name}}\`}></div>`
    const code = [
      tpl('a'),
      '<div style="display:none">"something"</div>',
      '<div c="red">only works if one of the surrounding lines is removed</div>',
      tpl('b'),
    ].join('\n')

    const extracted = await extractorAttributify().extract!({ code } as any)
    expect(Array.from(extracted ?? [])).toContain('[c~="red"]')
  })

  it('#5535: keeps attribute values containing parentheses in one piece', async () => {
    const extracted = await extractorAttributify().extract!({
      code: '<div gap="var(--x, 14px)" grid-cols="[repeat(2, minmax(0, 1fr))]" p="y-2 x-4"></div>',
    } as any)
    const values = Array.from(extracted ?? [])

    expect(values).toHaveLength(4)
    expect(values).toEqual(expect.arrayContaining([
      '[gap="var(--x, 14px)"]',
      '[grid-cols="[repeat(2, minmax(0, 1fr))]"]',
      '[p~="y-2"]',
      '[p~="x-4"]',
    ]))
  })

  it('#5535: emits valid css for a var() with a fallback', async () => {
    const uno4 = await createGenerator({
      presets: [
        presetAttributify(),
        presetWind4({ reset: false }),
      ],
    })

    const { css } = await uno4.generate('<div gap="var(--x, 14px)"></div>', { preflights: false })

    expect(css).toContain('gap:var(--x, 14px)')
    expect(css).not.toContain('gap:var(--x,;')
  })

  it('#5535: uses an exact attribute selector so the rule matches the element', async () => {
    const uno4 = await createGenerator({
      presets: [
        presetAttributify(),
        presetWind4({ reset: false }),
      ],
    })

    const { css } = await uno4.generate('<div gap="var(--x, 14px)"></div>', { preflights: false })

    expect(css).toContain('[gap="var\\(--x\\,\\ 14px\\)"]{gap:var(--x, 14px);}')
    expect(css).not.toContain('[gap~=')
  })

  it('#5535: matches the element exactly and not a sibling that only contains the value', async () => {
    const uno4 = await createGenerator({
      presets: [
        presetAttributify(),
        presetWind4({ reset: false }),
      ],
    })

    const doc = '<div gap="var(--x, 14px)"></div><div gap="hover:var(--x, 14px)"></div>'
    const { css } = await uno4.generate(doc, { preflights: false })

    // The plain element matches the exact attribute; the declaration is valid.
    expect(css).toContain('[gap="var\\(--x\\,\\ 14px\\)"]{gap:var(--x, 14px);}')
    // The hover element carries the hover variant, and the base gap does not leak onto it.
    expect(css).toContain('[gap="hover\\:var\\(--x\\,\\ 14px\\)"]:hover{gap:var(--x, 14px);}')
    // A substring match would match `hover:var(--x, 14px)` too, so it must not be used.
    expect(css).not.toContain('*=')
  })

  it('#5535: still splits plain utilities out of the same attribute', async () => {
    const extracted = await extractorAttributify().extract!({
      code: '<div gap="var(--x, 14px) hover:4"></div>',
    } as any)

    expect(Array.from(extracted ?? [])).toEqual(['[gap="var(--x, 14px)"]', '[gap~="hover:4"]'])
  })

  it('#5535: drops attribute values with unbalanced brackets', async () => {
    const extracted = await extractorAttributify().extract!({
      code: '<div gap="var(--x, 14px"></div>',
    } as any)

    expect(Array.from(extracted ?? [])).toEqual([])
  })
})
