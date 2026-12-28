import type { UnocssPluginContext } from '@unocss/core'
import { fileURLToPath } from 'node:url'
import { createGenerator } from '@unocss/core'
import { presetWind3 } from '@unocss/preset-wind3'
import transformerCompileClass from '@unocss/transformer-compile-class'
import { Linter } from 'eslint'
import { $ as html, run } from 'eslint-vitest-rule-tester'
import MagicString from 'magic-string'
import { expect, it } from 'vitest'
import * as vueParser from 'vue-eslint-parser'
import flatConfig from '../../src/configs/flat'
import rule from '../../src/rules/enforce-class-compile'

run({
  name: 'enforce-class-compile',
  rule,
  languageOptions: {
    parser: vueParser,
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },

  valid: [
    '<template><Transition enter-active-class="   " :leave-to-class="`   `" /></template>',
    '<template><Transition enter-active-class=":uno-card: mr-1" leave-to-class=":uno:\nmr-1" /></template>',
    html`
      <template><Transition :enter-active-class="' :uno: mr-1'" /></template>
    `,
    html`
      <template><Transition v-custom:enter-active-class="'mr-1'" /></template>
    `,
    {
      code: '<template><Transition enter-active-class="  :some:\nmr-1" /></template>',
      options: [
        { prefix: ':some:' },
      ],
    },
    html`
      <template><Transition :enter-active-class="getTransition('fade')" /></template>
    `,
    '<template><Transition :enter-active-class="" /></template>',
    html`
      <template><Transition :enter-active-class="''" :leave-to-class="\`\`" /></template>
    `,
    html`
      <template><Transition :enter-active-class="\`\${base} mr-1\`" /></template>
    `,
    {
      code: html`
        <template><TransitionGroup v-bind:move-class="\`mr-1 \${more || 'flex'} ml-1\`" /></template>
      `,
      options: [
        { prefix: ':some:' },
      ],
    },
    html`
      <template><Transition :enter-active-class="\`mr-1 \${open ? flex : grid} ml-1\`" /></template>
    `,
    '<template><Transition name="fade" classname="mr-1" enter-active-class leave-to-class="" /></template>',
    '<template><MyComponent className="mr-1" class-name="ml-1" /></template>',
    html`
      <template><Transition @enter-active-class="'mr-1'" v-on:move-class="handle('ml-1')" /></template>
    `,
    html`
      <template><div v-on:class="handle('mr-1')" /></template>
    `,
    html`
      <template><Transition v-bind:[name]="'mr-1'" :enter-active-class="{ open: 'mr-1' }[mode]" :leaveToClass="{ flex }[mode]" /></template>
    `,
    html`
      <template><Transition :leave-active-class="{ 'open': 'mr-1' }[mode]" :enterToClass="':uno: mr-1'" /></template>
    `,
    html`
      <template>
        <div class=":uno: mr-1"></div>
      </template>
    `,
    html`
      <template>
        <div :class="':uno: mr-1'"></div>
      </template>
    `,
    html`
      <template>
        <div :class="condition ? ':uno: mr-1' : ':uno: ml-1'"></div>
      </template>
    `,
    html`
      <template>
        <div :class="{':uno: mr-1': condition}"></div>
      </template>
    `,
    html`
      <template>
        <div :class="\`:uno: mr-1\`"></div>
      </template>
    `,

    {
      code: html`
        <template>
          <div class=":some: mr-1"></div>
        </template>
      `,
      options: [
        { prefix: ':some:' },
      ],
    },
    {
      code: html`
        <template>
          <div :class="':some: mr-1'"></div>
        </template>
      `,
      options: [
        { prefix: ':some:' },
      ],
    },
    {
      code: html`
        <template>
          <div :class="condition ? ':some: mr-1' : ':some: ml-1'"></div>
        </template>
      `,
      options: [
        { prefix: ':some:' },
      ],
    },
    {
      code: html`
        <template>
          <div :class="{':some: mr-1': condition}"></div>
        </template>
      `,
      options: [
        { prefix: ':some:' },
      ],
    },
    {
      code: html`
        <template>
          <div :class="\`:some: mr-1\`"></div>
        </template>
      `,
      options: [
        { prefix: ':some:' },
      ],
    },
  ],
  invalid: [
    {
      code: html`
        <template><Transition :enter-active-class="'flag' && 'mr-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="'flag' && ':uno: mr-1'" /></template>
      `,
      errors: ['missing'],
    },
    {
      code: html`
        <template><Transition :enter-active-class="(open ? '   ' : 'ml-1') || 'mr-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="(open ? '   ' : ':uno: ml-1') || ':uno: mr-1'" /></template>
      `,
      errors: ['missing', 'missing'],
    },
    {
      code: html`
        <template><Transition :enter-active-class="mode === 'open' && 'mr-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="mode === 'open' && ':uno: mr-1'" /></template>
      `,
      errors: [
        { messageId: 'missing' },
      ],
    },
    {
      code: html`
        <template><Transition :enter-active-class="customClass || 'mr-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="customClass || ':uno: mr-1'" /></template>
      `,
      errors: [
        { messageId: 'missing' },
      ],
    },
    {
      code: html`
        <template><Transition :enter-active-class="((open && 'mr-1') || fallback) ?? 'ml-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="((open && ':uno: mr-1') || fallback) ?? ':uno: ml-1'" /></template>
      `,
      errors: [
        { messageId: 'missing' },
        { messageId: 'missing' },
      ],
    },
    {
      code: html`
        <template><Transition :enter-active-class="open ? \`mr-1 \${open ? flex : grid} ml-1\` : 'ml-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="open ? \`mr-1 \${open ? flex : grid} ml-1\` : ':uno: ml-1'" /></template>
      `,
      errors: [
        { messageId: 'missing' },
      ],
    },
    ...['string', '(\'mr-1\' | \':uno: mr-1\')'].map(type => ({
      languageOptions: {
        parserOptions: { parser: '@typescript-eslint/parser' },
      },
      code: `<template><Transition :enter-active-class="('mr-1' as const) satisfies ${type}" /></template>`,
      output: `<template><Transition :enter-active-class="(':uno: mr-1' as const) satisfies ${type}" /></template>`,
      errors: ['missing'],
    })),
    ...[
      html`
        <template><Transition :enter-active-class="'mr-1' satisfies 'mr-1'" /></template>
      `,
      html`
        <template><Transition :enter-active-class="('mr-1' as const) satisfies ('mr-1' | 'ml-1')" /></template>
      `,
      html`
        <template><Transition :enter-active-class="'mr-1' as 'mr-1'" /></template>
      `,
      html`
        <template><Transition :enter-active-class="(open ? 'mr-1' : null) satisfies ('mr-1' | null)" /></template>
      `,
      html`
        <template><Transition :enter-active-class="('mr-1' satisfies 'mr-1') as string" /></template>
      `,
    ].map(code => ({
      languageOptions: {
        parserOptions: { parser: '@typescript-eslint/parser' },
      },
      code,
      output: null,
      errors: ['missing'],
    })),
    {
      code: '<template><Transition appear-from-class="mr-1" appearToClass="ml-1" /></template>',
      output: '<template><Transition appear-from-class=":uno: mr-1" appearToClass=":uno: ml-1" /></template>',
      errors: [
        { messageId: 'missing' },
        { messageId: 'missing' },
      ],
    },
    {
      code: html`
        <template><Transition :enter-active-class="'mr-1'" :enterToClass="mode === 'open' ? 'mr-1' : 'ml-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="':uno: mr-1'" :enterToClass="mode === 'open' ? ':uno: mr-1' : ':uno: ml-1'" /></template>
      `,
      errors: [
        { messageId: 'missing' },
        { messageId: 'missing' },
        { messageId: 'missing' },
      ],
    },
    {
      code: String.raw`<template><Transition :leave-from-class="'mr-1\tml-1'" /></template>`,
      output: String.raw`<template><Transition :leave-from-class="':uno: mr-1\tml-1'" /></template>`,
      errors: [
        { messageId: 'missing' },
      ],
    },
    {
      code: html`
        <template><TransitionGroup v-bind:move-class="\`mr-1 ml-1\`" /></template>
      `,
      output: html`
        <template><TransitionGroup v-bind:move-class="\`:some: mr-1 ml-1\`" /></template>
      `,
      options: [
        { prefix: ':some:' },
      ],
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':some:' },
        },
      ],
    },
    {
      code: '<template><Transition :enterActiveClass="`mr-1`" /></template>',
      options: [
        { enableFix: false },
      ],
      output: null,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
    },
    {
      code: html`
        <template>
          <div class="mr-1"></div>
        </template>
      `,
      output: html`
        <template>
          <div class=":uno: mr-1"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
          line: 2,
          column: 14,
          endLine: 2,
          endColumn: 20,
        },
      ],
    },
    {
      code: html`
        <template>
          <div :class="'mr-1'"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
      output: html`
        <template>
          <div :class="':uno: mr-1'"></div>
        </template>
      `,
    },
    {
      code: html`
        <template>
          <div :class="condition ? 'mr-1' : 'ml-1'"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
      output: html`
        <template>
          <div :class="condition ? ':uno: mr-1' : ':uno: ml-1'"></div>
        </template>
      `,
    },
    {
      code: html`
        <template>
          <div :class="{'mr-1': condition}"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
      output: html`
        <template>
          <div :class="{':uno: mr-1': condition}"></div>
        </template>
      `,
    },
    {
      code: html`
        <template>
          <div :class="{flex}"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
      output: html`
        <template>
          <div :class="{':uno: flex': flex}"></div>
        </template>
      `,
    },
    {
      code: html`
        <template>
          <div :class="{flex: condition}"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
      output: html`
        <template>
          <div :class="{':uno: flex': condition}"></div>
        </template>
      `,
    },
    {
      code: html`
        <template>
          <div :class="\`mr-1\`"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
      output: html`
        <template>
          <div :class="\`:uno: mr-1\`"></div>
        </template>
      `,
    },

    {
      code: html`
        <template>
          <div :class="\`mr-1\`"></div>
        </template>
      `,
      options: [
        { prefix: ':some:' },
      ],
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':some:' },
        },
      ],
      output: html`
        <template>
          <div :class="\`:some: mr-1\`"></div>
        </template>
      `,
    },

    {
      code: html`
        <template>
          <div class="mr-1"></div>
        </template>
      `,
      options: [
        { enableFix: false },
      ],
      errors: [
        {
          messageId: 'missing',
          data: { prefix: ':uno:' },
        },
      ],
      output: null,
    },
  ],
})

const filename = 'test.vue'

function fix(code: string, prefix = ':uno:') {
  return new Linter().verifyAndFix(code, {
    files: ['**/*.vue'],
    languageOptions: { parser: vueParser },
    plugins: flatConfig.plugins,
    rules: {
      'unocss/enforce-class-compile': [
        'error',
        { prefix },
      ],
    },
  }, filename)
}

it.each<{ input: string, output: string | null, prefix?: string }>([
  { input: 'enter-active-class=mr-1', output: 'enter-active-class=":uno: mr-1"' },
  { input: 'enter-active-class=a', output: 'enter-active-class=":uno: a"' },
  {
    input: 'enter-active-class="before:content-[&quot;a&quot;]"',
    output: 'enter-active-class=":uno: before:content-[&quot;a&quot;]"',
  },
  ...['&quot;', '&#39;', '&#96;'].map(quote => ({
    input: `:enter-active-class="${quote}mr-1${quote}"`,
    output: null,
  })),
  ...[' :some:', '', '  ', ':a+b?:'].map(prefix => ({
    prefix,
    input: 'enter-active-class="mr-1"',
    output: `enter-active-class="${prefix} mr-1"`,
  })),
  { prefix: ':it\'s:', input: 'enter-active-class="mr-1"', output: 'enter-active-class=":it\'s: mr-1"' },
  { prefix: ':a"b:', input: 'enter-active-class=mr-1', output: 'enter-active-class=\':a"b: mr-1\'' },
  { prefix: ':a"b:', input: 'enter-active-class="mr-1"', output: null },
  { prefix: ':a"b\'c:', input: 'enter-active-class=mr-1', output: null },
  ...[':it\'s:', ':a"b:', ':a\\b:', ':a\nb:'].map(prefix => ({
    prefix,
    input: ':enter-active-class="\'mr-1\'"',
    output: null,
  })),
  ...[':`:', ':${:'].map(prefix => ({
    prefix,
    input: ':enter-active-class="`mr-1`"',
    output: null,
  })),
])('preserves Vue attribute boundaries for $input with prefix $prefix', ({ input, output, prefix }) => {
  const template = (attr: string) => `<template><Transition ${attr}></Transition></template>`
  const result = fix(template(input), prefix)
  expect(result.fixed).toBe(output !== null)
  expect(result.output).toBe(template(output ?? input))
  expect(result.messages.map(message => message.messageId)).toEqual(output === null
    ? ['missing']
    : [])
  expect(vueParser.parse(result.output, { filePath: filename }).templateBody?.errors).toEqual([])
  expect(fix(result.output, prefix)).toEqual({ ...result, fixed: false })
})

it('preserves named and interpolated transition classes when compiling ESLint fixes', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
  })
  const transformer = transformerCompileClass()
  const transition = (expression: string) => `<template><Transition :enter-active-class="${expression}"></Transition></template>`

  async function compile(code: string) {
    const { output, messages } = fix(code)
    expect(messages).toEqual([])

    const source = new MagicString(output)
    await transformer.transform(source, filename, {
      uno,
      tokens: new Set<string>(),
      invalidate: () => {},
    } as UnocssPluginContext)
    const result = source.toString()
    expect(vueParser.parse(result, { filePath: filename }).templateBody?.errors, result).toEqual([])
    return result
  }

  const interpolated = `\`mr-1 \${open ? flex : grid} ml-1\``
  const dynamic = transition(interpolated)
  expect(await compile(dynamic)).toBe(dynamic)
  expect(await compile(transition('`mr-1 ml-1`'))).toMatch(/:enter-active-class="`uno-\w+`"/)

  const mixed = await compile(transition(`open ? ${interpolated} : 'ml-1'`))
  expect(mixed).toContain(`open ? ${interpolated} : `)
  expect(mixed).toMatch(/: 'uno-\w+'"/)

  const named = '<template><Transition enter-active-class=":uno-card: mr-1"></Transition></template>'
  expect(await compile(named)).toBe(named.replace(':uno-card: mr-1', 'uno-card'))
})
