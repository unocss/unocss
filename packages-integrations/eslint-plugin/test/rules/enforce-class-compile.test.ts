import { fileURLToPath } from 'node:url'
import { $ as html, run } from 'eslint-vitest-rule-tester'
import * as vueParser from 'vue-eslint-parser'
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
    html`
      <template><Transition :enter-active-class="getTransition('fade')" /></template>
    `,
    '<template><Transition :enter-active-class="" /></template>',
    html`
      <template><Transition :enter-active-class="''" :leave-to-class="\`\`" /></template>
    `,
    '<template><Transition name="fade" classname="mr-1" enter-active-class @enter-active-class="handle(\'mr-1\')" v-on:move-class="handle(\'ml-1\')" /></template>',
    '<template><Transition v-bind:[name]="\'mr-1\'" :enter-active-class="{ open: \'mr-1\' }[mode]" :leaveToClass="{ flex }[mode]" /></template>',
    '<template><Transition :leave-active-class="{ \'open\': \'mr-1\' }[mode]" :enterToClass="\':uno: mr-1\'" /></template>',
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
      options: [{ prefix: ':some:' }],
    },
    {
      code: html`
        <template>
          <div :class="':some: mr-1'"></div>
        </template>
      `,
      options: [{ prefix: ':some:' }],
    },
    {
      code: html`
        <template>
          <div :class="condition ? ':some: mr-1' : ':some: ml-1'"></div>
        </template>
      `,
      options: [{ prefix: ':some:' }],
    },
    {
      code: html`
        <template>
          <div :class="{':some: mr-1': condition}"></div>
        </template>
      `,
      options: [{ prefix: ':some:' }],
    },
    {
      code: html`
        <template>
          <div :class="\`:some: mr-1\`"></div>
        </template>
      `,
      options: [{ prefix: ':some:' }],
    },
  ],
  invalid: [
    {
      code: html`
        <template><Transition :enter-active-class="mode === 'open' && 'mr-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="mode === 'open' && ':uno: mr-1'" /></template>
      `,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: html`
        <template><Transition :enter-active-class="customClass || 'mr-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="customClass || ':uno: mr-1'" /></template>
      `,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: html`
        <template><Transition :enter-active-class="((open && 'mr-1') || fallback) ?? 'ml-1'" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="((open && ':uno: mr-1') || fallback) ?? ':uno: ml-1'" /></template>
      `,
      errors: [{ messageId: 'missing' }, { messageId: 'missing' }],
    },
    {
      code: html`
        <template><Transition :enter-active-class="\`\${base} mr-1\`" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="\`:uno: \${base} mr-1\`" /></template>
      `,
      errors: [{ messageId: 'missing' }],
    },
    {
      languageOptions: { parserOptions: { parser: '@typescript-eslint/parser' } },
      code: html`
        <template><Transition :enter-active-class="('mr-1' as const) satisfies ('mr-1' | ':uno: mr-1')" /></template>
      `,
      output: html`
        <template><Transition :enter-active-class="(':uno: mr-1' as const) satisfies ('mr-1' | ':uno: mr-1')" /></template>
      `,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: '<template><Transition appear-from-class="mr-1" appearToClass="ml-1" /></template>',
      output: '<template><Transition appear-from-class=":uno: mr-1" appearToClass=":uno: ml-1" /></template>',
      errors: [{ messageId: 'missing' }, { messageId: 'missing' }],
    },
    {
      code: '<template><Transition :enter-active-class="\'mr-1\'" :enterToClass="mode === \'open\' ? \'mr-1\' : \'ml-1\'" /></template>',
      output: '<template><Transition :enter-active-class="\':uno: mr-1\'" :enterToClass="mode === \'open\' ? \':uno: mr-1\' : \':uno: ml-1\'" /></template>',
      errors: [{ messageId: 'missing' }, { messageId: 'missing' }, { messageId: 'missing' }],
    },
    {
      code: html`
        <template><TransitionGroup v-bind:move-class="\`mr-1 \${more || 'flex'} ml-1\`" /></template>
      `,
      output: html`
        <template><TransitionGroup v-bind:move-class="\`:some: mr-1 \${more || 'flex'} ml-1\`" /></template>
      `,
      options: [{ prefix: ':some:' }],
      errors: [{ messageId: 'missing', data: { prefix: ':some:' } }],
    },
    {
      code: '<template><Transition :enterActiveClass="`mr-1`" /></template>',
      options: [{ enableFix: false }],
      output: null,
      errors: [{ messageId: 'missing', data: { prefix: ':uno:' } }],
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
      options: [{ prefix: ':some:' }],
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
      options: [{ enableFix: false }],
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
