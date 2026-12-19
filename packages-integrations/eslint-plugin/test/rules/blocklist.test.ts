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
    html`
      <template>
        <div class="m1 mx1 mr-1"></div>
      </template>
    `,
    html`
      <template>
        <MyComponent class-name="border" className="border bg-red-500" />
      </template>
    `,
  ],
  invalid: [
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
      code: html`
        <template>
          <Transition enter-active-class="border" move-class="bg-red-500"></Transition>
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
    parserOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      ecmaFeatures: {
        jsx: true,
      },
    },
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },
  valid: [
    html`
      <Transition enterActiveClass="m1 mx1 mr-1" />
    `,
  ],
  invalid: [
    {
      code: html`
        <Transition enterActiveClass="border" moveClass="bg-red-500" />
      `,
      errors: [
        {
          messageId: 'in-blocklist',
          data: {
            name: 'border',
            reason: '',
          },
        },
        {
          messageId: 'in-blocklist',
          data: {
            name: 'bg-red-500',
            reason: ': Use bg-red-600 instead',
          },
        },
      ],
    },
  ],
})
