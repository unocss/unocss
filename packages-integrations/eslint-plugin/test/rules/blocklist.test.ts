import { fileURLToPath } from 'node:url'
import { $ as html, run } from 'eslint-vitest-rule-tester'
import * as vueParser from 'vue-eslint-parser'
import rule from '../../src/rules/blocklist'

run({
  name: 'blocklist',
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
    '<template><Transition class enter-active-class name="border" className="border" :leave-to-class="\'border\'" /></template>',
    html`
      <template>
        <div class="m1 mx1 mr-1"></div>
      </template>
    `,
  ],
  invalid: [
    {
      code: '<template><TransitionGroup move-class="border" leaveActiveClass="bg-red-500" /></template>',
      errors: [
        { messageId: 'in-blocklist', data: { name: 'border', reason: '' } },
        { messageId: 'in-blocklist', data: { name: 'bg-red-500', reason: ': Use bg-red-600 instead' } },
      ],
    },
    {
      code: html`
        <template>
          <div class="border"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'in-blocklist',
          data: {
            name: 'border',
            reason: '',
          },
        },
      ],
    },
    {
      description: 'with message',
      code: html`
        <template>
          <div class="bg-red-500"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'in-blocklist',
          data: {
            name: 'bg-red-500',
            reason: ': Use bg-red-600 instead',
          },
        },
      ],
    },
    {
      description: 'dynamic blocklist with message',
      code: html`
        <template>
          <div class="text-red"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'in-blocklist',
          data: {
            name: 'text-red',
            reason: ': Use color-* instead',
          },
        },
      ],
    },
    {
      description: 'dynamic blocklist with dynamic message',
      code: html`
        <template>
          <div class="h-auto"></div>
        </template>
      `,
      errors: [
        {
          messageId: 'in-blocklist',
          data: {
            name: 'h-auto',
            reason: ': Use h-a instead',
          },
        },
      ],
    },
  ],
})

run({
  name: 'blocklist-jsx',
  rule,
  languageOptions: {
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },
  valid: ['<Transition name="border" enterFromClass />'],
  invalid: [
    {
      code: '<Transition enterFromClass="border" enter-to-class="border" />',
      errors: [{ messageId: 'in-blocklist' }, { messageId: 'in-blocklist' }],
    },
  ],
})
