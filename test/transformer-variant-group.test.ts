import type { Rule, UnocssPluginContext } from '@unocss/core'
import { readFile } from 'node:fs/promises'
import { createGenerator, expandVariantGroup } from '@unocss/core'
import presetWind4 from '@unocss/preset-wind4'
import transformerVariantGroup from '@unocss/transformer-variant-group'
import MagicString from 'magic-string'
import { describe, expect, it } from 'vitest'

const transformer = transformerVariantGroup()

describe('transformer-variant-group', () => {
  async function transform(code: string) {
    const s = new MagicString(code)
    const result = await transformer.transform(s, '', {} as UnocssPluginContext)
    return {
      transformed: s.toString(),
      annotations: result!.highlightAnnotations,
    }
  }

  it('filters source without variant groups', () => {
    expect(transformer.codeFilter?.('class="hover:text-red"', 'fixture.vue')).toBe(false)
    expect(transformer.codeFilter?.('class="hover:(text-red)"', 'fixture.vue')).toBe(true)

    const strictTransformer = transformerVariantGroup({
      separators: [':'],
    })
    expect(strictTransformer.codeFilter?.('class="hover-(text-red)"', 'fixture.vue')).toBe(false)
  })

  it('basic', async () => {
    const cases = [
      'a1 a2:(b1 b2:(c1 c2-(d1 d2) c3) b3) a3',
      'bg-white font-light sm:hover:(bg-gray-100 font-medium)',
      'lt-sm:hover:(p-1 p-2)',
      '<sm:hover:(p-1 p-2)',
      'sm:(p-1 p-2)',
      'dark:lg:(p-1 p-2)',
      'at-lg:(p-1 p-2)',
      'md:(w-40vw pr-4.5rem)',
      'lt-md:(grid grid-cols-[1fr,50%])',
      '<md:(grid grid-cols-[1fr,50%])',
      '!hover:(m-2 p-2)',
      'hover:(!m-2 p-2)',
      'md:(w-1/2 h-[calc(100%-4rem)])',
      'hover:(\n!m-2 \np-2\n)',
      '[&]:(w-4 h-4) [&]:(w-4 h-4)',
    ]

    for (const c of cases) {
      const result = await transform(c)
      expect(result).toMatchSnapshot(`"${c}"`)
    }
  })

  it('vue file with strict sep', async () => {
    async function transform(code: string) {
      const s = new MagicString(code)
      expandVariantGroup(s, [':'])
      return s.toString()
    }

    const file = await readFile('./test/assets/variant-group.vue', 'utf-8')
    const result = await transform(file)
    expect(result).toMatchInlineSnapshot(`
      "<script setup lang="ts">
      const a = 1
      const b = 2
      // eslint-disable-next-line style/space-infix-ops
      const _c = a-(b -a -b)
      </script>

      <template>
        <div class="bg-white font-light sm:hover:bg-gray-100 sm:hover:font-medium" />
        <div class="lt-sm:hover:p-1 lt-sm:hover:p-2" />
        <div class="<sm:p-1 <sm:p-2" />
        <div class="sm:p-1 sm:p-2" />
        <div class="dark:lg:p-1 dark:lg:p-2" />
        <div class="hover:bg-red hover:text-green hover:dark:bg-cyan hover:dark:text-pink" />
      </template>
      "
    `)
  })

  it('empty group', async () => {
    const result = await transform(
      'hover:()',
    )
    expect(result).toMatchInlineSnapshot(`
      {
        "annotations": [],
        "transformed": "hover:()",
      }
    `)
  })

  it('ignore arrow fn', async () => {
    const result = await transform(`
      {
        hover:(p6) => {
          console.log('ok')
        },
      }
    `)
    expect(result).toMatchInlineSnapshot(`
      {
        "annotations": [],
        "transformed": "
            {
              hover:(p6) => {
                console.log('ok')
              },
            }
          ",
      }
    `)
  })

  it('keeps tailwind v4 css variable shorthand with presetWind4', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const s = new MagicString('<div class="w-30 bg-(--primary) hover:(bg-(--accent) text-red)"></div>')
    await transformer.transform(s, '', { uno } as UnocssPluginContext)
    expect(s.toString()).toBe('<div class="w-30 bg-(--primary) hover:bg-(--accent) hover:text-red"></div>')
  })

  it('keeps tailwind v4 css variable shorthand inside a group with a named variant', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    const s = new MagicString('<div class="hover:(group-hover/card:bg-(--primary) underline)"></div>')
    await transformer.transform(s, '', { uno } as UnocssPluginContext)
    expect(s.toString()).toBe('<div class="hover:group-hover/card:bg-(--primary) hover:underline"></div>')
  })

  it('keeps tailwind v4 css variable shorthand when enabled explicitly', async () => {
    const s = new MagicString('<div class="bg-(--primary)"></div>')
    await transformerVariantGroup({ cssVarShorthand: true }).transform(s, '', {} as UnocssPluginContext)
    expect(s.toString()).toBe('<div class="bg-(--primary)"></div>')
  })

  it('reads css variable shorthand from the config, set by any preset', async () => {
    const uno = await createGenerator({
      presets: [
        { name: 'custom-preset', cssVarShorthand: true },
      ],
    })
    const s = new MagicString('<div class="bg-(--primary)"></div>')
    await transformer.transform(s, '', { uno } as UnocssPluginContext)
    expect(s.toString()).toBe('<div class="bg-(--primary)"></div>')
  })

  it('lets the user config disable css variable shorthand set by presetWind4', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
      cssVarShorthand: false,
    })
    const s = new MagicString('<div class="foo-(--bar)"></div>')
    await transformer.transform(s, '', { uno } as UnocssPluginContext)
    expect(s.toString()).toBe('<div class="foo---bar"></div>')
  })

  it('expands dash groups starting with `--` for custom rules without presetWind4', async () => {
    const rules: Rule[] = [
      [
        'foo---bar',
        { color: 'red' },
      ],
    ]
    const uno = await createGenerator({ rules })
    const s = new MagicString('<div class="foo-(--bar)"></div>')
    await transformer.transform(s, '', { uno } as UnocssPluginContext)
    expect(s.toString()).toBe('<div class="foo---bar"></div>')
    const { css } = await uno.generate(s.toString(), { preflights: false })
    expect(css).toContain('.foo---bar{color:red;}')
  })

  it('ignore regex', async () => {
    const result = await transform(`
      word.replace(/-(\w)/g)
    `)
    expect(result).toMatchInlineSnapshot(`
      {
        "annotations": [],
        "transformed": "
            word.replace(/-(w)/g)
          ",
      }
    `)
  })

  it('ignores minified ternaries in script and vue bindings while expanding variant groups (#4388)', async () => {
    const code = [
      '<script setup lang="ts">',
      'const result = cond ? successMsg:(errorMsg)',
      'let time = 0',
      'time=time?time:(new Date).getTime()',
      '</script>',
      '<template>',
      '  <div title="Are you sure?" class="hover:(text-red bg-blue)" />',
      '  <div :class="type === \'primary\' ? primary:(fallback)" />',
      '  <div :class="[cond ? active:(fallback), \'focus:(p-2 m-2)\']" />',
      '  <div class="{ok ? active:(fallback)} hover:(p-1 m-1)"></div>',
      '</template>',
    ].join('\n')
    const result = await transform(code)
    expect(result.transformed).toBe([
      '<script setup lang="ts">',
      'const result = cond ? successMsg:(errorMsg)',
      'let time = 0',
      'time=time?time:(new Date).getTime()',
      '</script>',
      '<template>',
      '  <div title="Are you sure?" class="hover:text-red hover:bg-blue" />',
      '  <div :class="type === \'primary\' ? primary:(fallback)" />',
      '  <div :class="[cond ? active:(fallback), \'focus:p-2 focus:m-2\']" />',
      '  <div class="{ok ? active:(fallback)} hover:p-1 hover:m-1"></div>',
      '</template>',
    ].join('\n'))
    expect(result.annotations?.map(a => a.className)).toEqual([
      'hover:text-red',
      'hover:bg-blue',
      'focus:p-2',
      'focus:m-2',
      'hover:p-1',
      'hover:m-1',
    ])
  })
})
